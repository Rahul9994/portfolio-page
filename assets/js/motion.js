/* ==========================================================================
   Motion graphics
   1. playOpening   a drone scans the name out of a point cloud, then the name
                    and its frame travel into the hero (they ARE the hero)
   2. heroTerrain   the slow point-cloud landscape under the hero
   3. titleSequence the scroll-scrubbed flight around the name

   The opening and the title sequence are pure functions of time / scroll, so
   any frame can be drawn on request and scrolling up rewinds exactly.
   ========================================================================== */
window.RPMotion = (function () {
  "use strict";

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));

  /* ---------- Maths ---------- */
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const lerp = (a, b, t) => a + (b - a) * t;
  const out3 = (t) => 1 - Math.pow(1 - t, 3);
  const in3 = (t) => t * t * t;
  const io3 = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const ioSine = (t) => (1 - Math.cos(Math.PI * t)) / 2;
  const ioSineInv = (v) => Math.acos(1 - 2 * clamp(v, 0, 1)) / Math.PI;
  // seeded noise: the same index always gives the same value
  const rnd = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  // colours live in the stylesheet as "r,g,b" so canvas and CSS never drift apart
  function palette(el) {
    const cs = getComputedStyle(el);
    const v = (n) => cs.getPropertyValue(n).trim();
    return { bg: v("--rgb-bg"), text: v("--rgb-text"), data: v("--rgb-data"), mark: v("--rgb-mark") };
  }

  function fitCanvas(canvas, W, H, maxDpr) {
    const dpr = Math.min(devicePixelRatio || 1, maxDpr);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  // strokes the first p (0–1) of a polyline, measured by length
  function polyline(ctx, pts, p) {
    if (p <= 0) return;
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    let left = total * Math.min(1, p);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length && left > 0; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      const d = Math.hypot(bx - ax, by - ay);
      const k = d ? Math.min(1, left / d) : 1;
      ctx.lineTo(lerp(ax, bx, k), lerp(ay, by, k));
      left -= d;
    }
    ctx.stroke();
  }
  const arcPts = (cx, cy, r, a0, a1, n = 40) =>
    Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
  const quadPts = (a, c, b, n = 14) =>
    Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n, u = 1 - t;
      return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
    });
  const dot = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); };

  /* ---------- Point-cloud terrain ----------
     Rows are fixed in the world and slide toward the camera as `travel` grows. */
  const ground = (x, row) =>
    (0.5 * Math.sin(x * 0.9 + row * 0.21) + 0.34 * Math.sin(x * 0.37 - row * 0.33 + 1.7) + 0.2 * Math.sin(x * 1.9 + row * 0.13)) *
    (0.22 + 0.78 * Math.min(1, Math.abs(x) / 4.5)); // a shallow valley down the middle
  function terrain(ctx, W, H, pal, o) {
    const dz = 0.26, dx = 0.17, near = 2.7;
    const f = Math.max(H, 640) * 0.9;
    const base = Math.floor(o.travel);
    const cols = Math.ceil(W / ((f / (near + o.rows * dz)) * dx)) + 2;
    for (let r = o.rows; r >= 1; r--) {
      const row = base + r;
      const d = row - o.travel;
      const k = f / (near + d * dz);
      const fade = Math.min(1, d * 0.5) * Math.pow(1 - d / (o.rows + 1), 0.8) * o.alpha;
      if (fade <= 0.01) continue;
      const size = clamp(k * 0.0085, 1, 2.6);
      const high = [];
      ctx.fillStyle = `rgba(${pal.data},${fade.toFixed(3)})`;
      for (let c = 0; c < cols; c++) {
        const x = (c - (cols - 1) / 2) * dx;
        const sx = W / 2 + x * k;
        if (sx < -4 || sx > W + 4) continue;
        const h = ground(x, row) * o.rise;
        const sy = o.horizon + (1 - h * 0.42) * k * o.lift;
        if (sy > H + 4) continue;
        if (h > 0.5) high.push(sx, sy); else ctx.fillRect(sx, sy, size, size);
      }
      if (high.length) {
        ctx.fillStyle = `rgba(${pal.mark},${fade.toFixed(3)})`;
        for (let i = 0; i < high.length; i += 2) ctx.fillRect(high[i], high[i + 1], size, size);
      }
    }
  }

  /* ---------- Quadcopter ----------
     Built from 3D points, so it can yaw and bank. x right, y down, z to viewer. */
  function drone(ctx, x, y, size, yaw, roll, pal, alpha = 1) {
    if (alpha <= 0 || size <= 0.5) return;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll);
    const ct = Math.cos(0.36), st = Math.sin(0.36); // camera looks slightly down
    const P = (px, py, pz) => {
      const X = px * cy + pz * sy, Z = pz * cy - px * sy;
      const X2 = X * cr - py * sr, Y2 = X * sr + py * cr;
      return [x + X2 * size, y + (Y2 * ct + Z * st) * size];
    };
    const path = (pts, close) => {
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      if (close) ctx.closePath();
    };
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.strokeStyle = `rgb(${pal.text})`;
    const lw = clamp(size * 0.03, 0.8, 2.4);

    // landing skids
    ctx.lineWidth = lw * 0.8;
    [-1, 1].forEach((s) => {
      path([P(s * 0.2, 0.1, 0.12), P(s * 0.36, 0.4, 0.14)]); ctx.stroke();
      path([P(s * 0.2, 0.1, -0.12), P(s * 0.36, 0.4, -0.14)]); ctx.stroke();
      path([P(s * 0.36, 0.4, 0.34), P(s * 0.36, 0.4, -0.34)]); ctx.stroke();
    });
    // arms, motors and rotor discs (far pair first)
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => {
      ctx.lineWidth = lw * 1.7;
      path([P(a * 0.2, 0, b * 0.14), P(a * 0.86, -0.06, b * 0.62)]); ctx.stroke();
      ctx.lineWidth = lw * 1.4;
      path([P(a * 0.86, 0.02, b * 0.62), P(a * 0.86, -0.17, b * 0.62)]); ctx.stroke();
      const disc = Array.from({ length: 22 }, (_, i) => { const t = (i / 22) * TAU; return P(a * 0.86 + Math.cos(t) * 0.46, -0.18, b * 0.62 + Math.sin(t) * 0.46); });
      path(disc, true);
      ctx.fillStyle = `rgba(${pal.data},0.2)`; ctx.fill();
      ctx.lineWidth = lw * 0.6; ctx.stroke();
    });
    // hull
    const top = [P(-0.3, -0.12, -0.2), P(0.3, -0.12, -0.2), P(0.34, -0.1, 0.22), P(-0.34, -0.1, 0.22)];
    const front = [P(-0.34, -0.1, 0.22), P(0.34, -0.1, 0.22), P(0.24, 0.13, 0.2), P(-0.24, 0.13, 0.2)];
    ctx.lineWidth = lw;
    ctx.fillStyle = `rgb(${pal.bg})`;
    path(top, true); ctx.fill(); ctx.stroke();
    path(front, true); ctx.fill(); ctx.stroke();
    // camera
    const eye = P(0, 0.17, 0.26);
    ctx.fillStyle = `rgb(${pal.mark})`;
    dot(ctx, eye[0], eye[1], size * 0.085);
    ctx.restore();
  }

  function brackets(ctx, r, pal, alpha, len = 22) {
    if (alpha <= 0) return;
    ctx.strokeStyle = `rgba(${pal.mark},${alpha.toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.lineCap = "butt"; ctx.lineJoin = "miter";
    const x0 = r.x + 1, y0 = r.y + 1, x1 = r.x + r.w - 1, y1 = r.y + r.h - 1;
    [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]].forEach(([x, y, dx, dy]) => {
      ctx.beginPath();
      ctx.moveTo(x + dx * len, y); ctx.lineTo(x, y); ctx.lineTo(x, y + dy * len);
      ctx.stroke();
    });
  }

  /* ---------- Four small instruments, one per discipline ----------
     p draws the graphic on; t keeps it alive afterwards. Drawn around 0,0. */
  const INSTRUMENTS = [
    { label: "AI and machine learning", draw(ctx, R, p, t, pal) {
      const layers = [3, 4, 2];
      const at = (l, i) => [(l - 1) * 0.86 * R, (i - (layers[l] - 1) / 2) * 0.52 * R];
      ctx.lineWidth = 1.2;
      let e = 0;
      for (let l = 0; l < 2; l++) for (let a = 0; a < layers[l]; a++) for (let b = 0; b < layers[l + 1]; b++) {
        const q = seg(p, 0.12 + l * 0.3, 0.5 + l * 0.3), A = at(l, a), B = at(l + 1, b);
        ctx.strokeStyle = `rgba(${pal.data},0.5)`;
        polyline(ctx, [A, B], q);
        if (q >= 1 && rnd(++e * 3.1) > 0.62) {
          const f = (t * 0.8 + rnd(e)) % 1;
          ctx.fillStyle = `rgb(${pal.mark})`;
          dot(ctx, lerp(A[0], B[0], f), lerp(A[1], B[1], f), 2);
        }
      }
      layers.forEach((n, l) => {
        const q = out3(seg(p, l * 0.3, 0.25 + l * 0.3));
        for (let i = 0; i < n && q > 0; i++) {
          const [x, y] = at(l, i);
          ctx.fillStyle = `rgb(${pal.bg})`; ctx.strokeStyle = `rgb(${pal.text})`; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.arc(x, y, 0.105 * R * q, 0, TAU); ctx.fill(); ctx.stroke();
        }
      });
    } },
    { label: "Computer vision", draw(ctx, R, p, t, pal) {
      const L = [-R, 0], Q = [R, 0];
      ctx.lineWidth = 1.6; ctx.strokeStyle = `rgb(${pal.text})`;
      polyline(ctx, quadPts(L, [0, -1.25 * R], Q), seg(p, 0, 0.5));
      polyline(ctx, quadPts(Q, [0, 1.25 * R], L), seg(p, 0.15, 0.65));
      ctx.lineWidth = 1.2; ctx.strokeStyle = `rgba(${pal.data},0.8)`;
      polyline(ctx, arcPts(0, 0, 0.38 * R, -Math.PI / 2, 1.5 * Math.PI), seg(p, 0.35, 0.85));
      const turn = t * 0.7;
      for (let i = 0; i < 8; i++) {
        const q = seg(p, 0.55 + i * 0.03, 0.75 + i * 0.03), a = turn + (i / 8) * TAU;
        polyline(ctx, [[Math.cos(a) * 0.22 * R, Math.sin(a) * 0.22 * R], [Math.cos(a + 0.5) * 0.36 * R, Math.sin(a + 0.5) * 0.36 * R]], q);
      }
      ctx.fillStyle = `rgb(${pal.mark})`;
      const q = out3(seg(p, 0.6, 0.9));
      if (q > 0) dot(ctx, 0, 0, 0.11 * R * q);
    } },
    { label: "Cybersecurity", draw(ctx, R, p, t, pal) {
      const half = (s) => [[0, -0.95 * R], [s * 0.74 * R, -0.64 * R], [s * 0.74 * R, 0], ...quadPts([s * 0.74 * R, 0], [s * 0.7 * R, 0.62 * R], [0, 0.96 * R])];
      ctx.lineWidth = 1.6; ctx.strokeStyle = `rgb(${pal.text})`;
      polyline(ctx, half(1), seg(p, 0, 0.6));
      polyline(ctx, half(-1), seg(p, 0, 0.6));
      ctx.lineWidth = 1.2; ctx.strokeStyle = `rgba(${pal.data},0.75)`;
      const a = t * 0.9;
      polyline(ctx, arcPts(0, -0.04 * R, 0.46 * R, a, a + 1.7), seg(p, 0.4, 0.9));
      polyline(ctx, arcPts(0, -0.04 * R, 0.46 * R, a + Math.PI, a + Math.PI + 1.7), seg(p, 0.4, 0.9));
      ctx.lineWidth = 2.4; ctx.strokeStyle = `rgb(${pal.mark})`;
      polyline(ctx, [[-0.2 * R, -0.04 * R], [-0.04 * R, 0.13 * R], [0.24 * R, -0.2 * R]], seg(p, 0.65, 1));
    } },
    { label: "Embedded systems", draw(ctx, R, p, t, pal) {
      const s = 0.5 * R, k = 0.24 * R;
      ctx.lineWidth = 1.6; ctx.strokeStyle = `rgb(${pal.text})`;
      polyline(ctx, [[-s, -s], [s, -s], [s, s], [-s, s], [-s, -s]], seg(p, 0, 0.55));
      ctx.lineWidth = 1.2;
      polyline(ctx, [[-k, -k], [k, -k], [k, k], [-k, k], [-k, -k]], seg(p, 0.3, 0.7));
      let n = 0;
      [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([dx, dy]) => [-1, 0, 1].forEach((i) => {
        const off = i * 0.3 * R, ax = dx * s + dy * off, ay = dy * s + dx * off;
        const bx = dx * 0.96 * R + dy * off, by = dy * 0.96 * R + dx * off;
        const q = seg(p, 0.4 + n * 0.025, 0.65 + n * 0.025);
        ctx.strokeStyle = `rgba(${pal.data},0.75)`;
        polyline(ctx, [[ax, ay], [bx, by]], q);
        if (q >= 1 && rnd(n * 7.7 + 2) > 0.45) {
          const f = (t * 0.9 + rnd(n)) % 1;
          ctx.fillStyle = `rgb(${pal.mark})`;
          dot(ctx, lerp(ax, bx, f), lerp(ay, by, f), 2);
        }
        n++;
      }));
      ctx.fillStyle = `rgb(${pal.mark})`;
      const q = seg(p, 0.7, 0.95);
      if (q > 0) dot(ctx, 0, 0, 0.07 * R * q);
    } },
  ];

  /* ==========================================================================
     1. Opening
     ========================================================================== */
  const SCAN = [0.5, 2.05];   // seconds: the drone crosses the name
  const LOCK = 2.0;           // the frame closes
  const TRAVEL = 1.05;        // length of the move into the hero

  function playOpening({ full = true, lite = false, onLand, onDone } = {}) {
    const boot = $("#boot");
    const canvas = $("canvas", boot);
    const nameEl = $(".boot-name", boot);
    const title = $(".hero-title");
    const photo = $(".portrait-photo");
    const skip = $(".boot-skip", boot);
    const pal = palette(document.documentElement);
    const land = full ? 3.75 : 2.5; // when the name leaves for the hero
    let t = full ? 0 : 1.98;
    let ctx, L, points, landed = false, done = false, last = 0;

    function layout() {
      const W = boot.clientWidth, H = boot.clientHeight;
      ctx = fitCanvas(canvas, W, H, lite ? 1.5 : 2);
      const tall = H > W;
      const heroFs = parseFloat(getComputedStyle(title).fontSize);
      // size the name so the instruments always have room beside (or above and below) it
      nameEl.style.transform = nameEl.style.clipPath = "none";
      nameEl.style.fontSize = "100px";
      const em = nameEl.offsetWidth / 100;
      const fs = tall ? (W * 0.84) / em : Math.min((W * 0.56) / em, H * 0.2);
      nameEl.style.fontSize = fs.toFixed(2) + "px";
      const w = nameEl.offsetWidth, h = nameEl.offsetHeight;
      const x = (W - w) / 2, y = (H - h) / 2 + (tall ? 0 : H * 0.02);
      const tr = title.getBoundingClientRect(), pr = photo.getBoundingClientRect();
      const pad = tall ? 16 : 26;
      const out = 12; // the hero photo's frame sits 12px outside it
      L = {
        W, H, tall, fs, x, y, w, h,
        tx: tr.left, ty: tr.top, ts: heroFs / fs,
        frame: { x: x - pad, y: y - pad * 0.7, w: w + pad * 2, h: h + pad * 1.4 },
        photo: { x: pr.left - out, y: pr.top - out, w: pr.width + out * 2, h: pr.height + out * 2 },
        scanX0: x - fs * 0.25, scanX1: x + w + fs * 0.12,
        size: clamp(fs * 0.42, 26, 62),
      };
      L.droneY = L.frame.y - L.size * (tall ? 1.15 : 1.25);
      const R = clamp(Math.min(W, H) * 0.066, 28, 58);
      const mx = tall ? W * 0.27 : Math.max(L.frame.x / 2, R + 60);
      const dy = tall ? h / 2 + H * 0.2 : H * 0.17;
      const my = y + h / 2 - (tall ? 0 : R * 0.2);
      L.R = R;
      L.spots = [[mx, my - dy], [W - mx, my - dy], [mx, my + dy], [W - mx, my + dy]];
      points = samplePoints();
    }

    // read the letterforms back from a canvas, at exactly the DOM text's position
    function samplePoints() {
      const off = document.createElement("canvas");
      off.width = Math.ceil(L.w) + 2; off.height = Math.ceil(L.h) + 2;
      const o = off.getContext("2d", { willReadFrequently: true });
      o.font = `700 expanded ${L.fs}px Archivo, sans-serif`;
      const ascent = o.measureText("R").fontBoundingBoxAscent || L.fs * 0.88;
      nameEl.style.transform = `translate(0px, 0px)`;
      const box = nameEl.getBoundingClientRect();
      $$("span", nameEl).forEach((line) => {
        const node = line.firstChild;
        for (let i = 0; i < node.length; i++) {
          const r = document.createRange();
          r.setStart(node, i); r.setEnd(node, i + 1);
          const b = r.getBoundingClientRect();
          o.fillText(node.data[i], b.left - box.left, b.top - box.top + ascent);
        }
      });
      const data = o.getImageData(0, 0, off.width, off.height).data;
      const step = Math.max(2.6, Math.sqrt((L.w * L.h * 0.34) / (lite ? 620 : 1500)));
      const list = [];
      let n = 0;
      for (let py = step / 2; py < off.height; py += step) for (let px = step / 2; px < off.width; px += step) {
        if (data[(((py | 0) * off.width + (px | 0)) << 2) + 3] < 120) continue;
        n++;
        const ang = rnd(n) * TAU, reach = 0.15 + rnd(n + 0.37);
        const tx = L.x + px, ty = L.y + py;
        list.push({
          tx, ty,
          ox: tx + Math.cos(ang) * reach * L.W * 0.16, oy: ty + Math.sin(ang) * reach * L.H * 0.26,
          at: lerp(SCAN[0], SCAN[1], ioSineInv((tx - L.scanX0) / (L.scanX1 - L.scanX0))),
          r1: rnd(n + 0.71), r2: rnd(n + 0.19),
        });
      }
      return list;
    }

    const scanX = (s) => lerp(L.scanX0, L.scanX1, ioSine(seg(s, SCAN[0], SCAN[1])));
    // arrive → scan → settle into the empty notch beside "Rahul"
    const settle = (s) => ioSine(seg(s, SCAN[1], SCAN[1] + 0.75));
    const droneX = (s) => (s < SCAN[0]
      ? lerp(-L.W * 0.14, L.scanX0, out3(seg(s, 0, SCAN[0])))
      : lerp(scanX(s), L.x + L.w * 0.78, settle(s)));

    function render(s) {
      const { W, H } = L;
      ctx.clearRect(0, 0, W, H);
      const go = io3(seg(s, land, land + TRAVEL));
      const clear = 1 - seg(s, land - 0.05, land + 0.3); // side graphics leave as the name moves
      const sx = scanX(s);

      // the point cloud
      if (s < SCAN[1] + 0.6) {
        for (const p of points) {
          const q = io3(seg(s, p.at - 0.55, p.at));
          const a = seg(s, p.r1 * 0.35, 0.35 + p.r1 * 0.35) * (0.4 + 0.6 * q) * (1 - seg(s, p.at + 0.04, p.at + 0.4));
          if (a <= 0.01) continue;
          const drift = (1 - q) * 9;
          const x = lerp(p.ox, p.tx, q) + Math.sin(s * 1.1 + p.r1 * TAU) * drift;
          const y = lerp(p.oy, p.ty, q) + Math.cos(s * 0.9 + p.r2 * TAU) * drift;
          const d = 1.3 + p.r2 * 0.9 + q * 0.4;
          ctx.fillStyle = `rgba(${q > 0.75 ? pal.mark : pal.data},${a.toFixed(3)})`;
          ctx.fillRect(x - d / 2, y - d / 2, d, d);
        }
      }

      // solid letters appear behind the scan line
      const k = (sx - L.x) / L.w;
      nameEl.style.clipPath = s < SCAN[1] ? `inset(-20% ${((1 - k) * 100).toFixed(2)}% -20% -20%)` : "none";
      nameEl.style.transform = `translate(${lerp(L.x, L.tx, go).toFixed(2)}px, ${lerp(L.y, L.ty, go).toFixed(2)}px) scale(${lerp(1, L.ts, go).toFixed(5)})`;

      // drone and its beam
      const leave = in3(seg(s, land - 0.35, land + 0.7));
      const bob = Math.sin(s * 3.1) * L.size * 0.05;
      const dX = droneX(s) + leave * W * 0.4;
      const dY = lerp(lerp(L.droneY - H * 0.12, L.droneY, out3(seg(s, 0, SCAN[0]))), L.y + L.h * 0.24, settle(s)) + bob - leave * H * 0.6;
      const v = (droneX(s + 0.02) - droneX(s - 0.02)) / 0.04 / W;
      const roll = clamp(v * 0.42, -0.4, 0.4) + leave * 0.35;
      const beam = seg(s, SCAN[0] - 0.12, SCAN[0] + 0.12) * (1 - seg(s, SCAN[1] - 0.1, SCAN[1] + 0.12));
      if (beam > 0) {
        const y0 = dY + L.size * 0.24, y1 = L.frame.y + L.frame.h;
        const half = L.fs * 0.3;
        const g = ctx.createLinearGradient(0, y0, 0, y1);
        g.addColorStop(0, `rgba(${pal.mark},${0.42 * beam})`);
        g.addColorStop(1, `rgba(${pal.mark},${0.05 * beam})`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.moveTo(dX, y0); ctx.lineTo(sx - half, y1); ctx.lineTo(sx + half, y1); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = `rgba(${pal.mark},${0.9 * beam})`; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(sx, L.frame.y); ctx.lineTo(sx, y1); ctx.stroke();
      }
      drone(ctx, dX, dY, L.size, 0.5 + roll * 0.6, roll, pal, 1 - seg(s, land + 0.45, land + 0.7));

      // the frame closes on the name, then travels to the photo
      const lock = out3(seg(s, LOCK, LOCK + 0.42));
      if (lock > 0) {
        const grow = (1 - lock) * L.fs * 0.7, a = L.frame, b = L.photo;
        brackets(ctx, {
          x: lerp(a.x - grow, b.x, go), y: lerp(a.y - grow, b.y, go),
          w: lerp(a.w + grow * 2, b.w, go), h: lerp(a.h + grow * 2, b.h, go),
        }, pal, lock);
      }

      // four instruments wired to the frame's corners
      if (full && clear > 0) INSTRUMENTS.forEach((ins, i) => {
        const p = seg(s, 2.2 + i * 0.13, 2.95 + i * 0.13) * clear;
        if (p <= 0) return;
        const [cx, cy] = L.spots[i], R = L.R;
        const right = i % 2, low = i > 1;
        const fx = right ? L.frame.x + L.frame.w : L.frame.x, fy = low ? L.frame.y + L.frame.h : L.frame.y;
        ctx.save();
        ctx.globalAlpha = Math.min(1, clear * 1.4);
        // elbow wire: corner → level with the instrument → instrument
        const wire = L.tall
          ? [[lerp(fx, cx, 0.35), fy], [lerp(fx, cx, 0.35), lerp(fy, cy, 0.3)], [cx, lerp(fy, cy, 0.45)], [cx, cy + (low ? -1 : 1) * R * (low ? 1.25 : 2.1)]]
          : [[fx, fy], [lerp(fx, cx + (right ? -1 : 1) * R * 1.3, 0.55), cy], [cx + (right ? -1 : 1) * R * 1.3, cy]];
        ctx.strokeStyle = `rgba(${pal.data},0.6)`; ctx.lineWidth = 1;
        polyline(ctx, wire, seg(p, 0, 0.4));
        ctx.translate(cx, cy);
        ctx.lineCap = ctx.lineJoin = "round";
        ins.draw(ctx, R, seg(p, 0.15, 1), s, pal);
        ctx.fillStyle = `rgba(${pal.text},${seg(p, 0.5, 0.9)})`;
        ctx.font = `500 ${L.tall ? 13 : 15}px Archivo, sans-serif`;
        ctx.textAlign = "center"; ctx.textBaseline = "top";
        ctx.fillText(ins.label, 0, R + 16);
        ctx.restore();
      });
    }

    function finish() {
      if (done) return;
      done = true;
      if (!landed) { landed = true; onLand && onLand(); }
      removeEventListener("keydown", onKey);
      removeEventListener("resize", layout);
      skip.removeEventListener("click", jump);
      clearTimeout(guard);
      onDone && onDone();
    }
    const jump = () => { t = Math.max(t, land); };
    const onKey = (e) => { if (e.key === "Escape" || e.key === "Enter" || e.key === " ") { e.preventDefault(); jump(); } };

    function frame(now) {
      if (done) return;
      // cap the step so a slow first frame delays the film instead of skipping it
      t += Math.min(0.12, (now - (last || now)) / 1000);
      last = now;
      if (t >= land && !landed) { landed = true; skip.hidden = true; onLand && onLand(); }
      if (t >= land + TRAVEL) { render(land + TRAVEL); return finish(); }
      render(t);
      requestAnimationFrame(frame);
    }

    skip.hidden = false;
    addEventListener("keydown", onKey);
    addEventListener("resize", layout);
    skip.addEventListener("click", jump);
    const guard = setTimeout(finish, 11000); // background tabs pause animation frames

    const font = document.fonts ? Promise.race([document.fonts.load("700 100px Archivo", "Rahul Penugonda"), new Promise((r) => setTimeout(r, 1500))]) : Promise.resolve();
    return font.catch(() => {}).then(() => {
      if (done) return null;
      layout();
      render(t);
      requestAnimationFrame(frame);
      return { seek: (s) => render(s), land, end: land + TRAVEL };
    });
  }

  /* ==========================================================================
     2. Hero terrain
     ========================================================================== */
  function heroTerrain({ lite, still }) {
    const canvas = $(".hero-terrain");
    if (!canvas) return { repaint() {} };
    let W = 0, H = 0, ctx, pal = palette(document.documentElement), visible = true, last = 0;
    const draw = (t) => {
      ctx.clearRect(0, 0, W, H);
      terrain(ctx, W, H, pal, { travel: 40 + t * 0.00028, rows: lite ? 26 : 42, alpha: 0.85, rise: 1, lift: 1.05, horizon: H * 0.06 });
    };
    const resize = () => {
      if (canvas.clientWidth === W && Math.abs(canvas.clientHeight - H) < 2) return;
      W = canvas.clientWidth; H = canvas.clientHeight;
      ctx = fitCanvas(canvas, W, H, lite ? 1.5 : 2);
      draw(last);
    };
    resize();
    addEventListener("resize", resize);
    if (!still) {
      new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(canvas);
      (function loop(now) {
        requestAnimationFrame(loop);
        if (!visible || document.hidden || now - last < 33) return; // 30fps is plenty for a slow drift
        last = now;
        draw(now);
      })(0);
    }
    return { repaint() { pal = palette(document.documentElement); draw(last); } };
  }

  /* ==========================================================================
     3. Title sequence (scroll-scrubbed)
     ========================================================================== */
  // smooth curve through points, addressed by distance travelled
  function flightPath(pts, n = 260) {
    const P = (i) => {
      if (i >= 0 && i < pts.length) return pts[i];
      const [e, n] = i < 0 ? [pts[0], pts[1]] : [pts[pts.length - 1], pts[pts.length - 2]];
      return e.map((v, k) => 2 * v - n[k]); // mirror past the ends
    };
    // centripetal Catmull-Rom: never overshoots between far-apart waypoints
    const knot = (a, b) => Math.max(1e-3, Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])));
    const cr = (a, b, c, d, t) => {
      const t1 = knot(a, b), t2 = t1 + knot(b, c), t3 = t2 + knot(c, d), s = lerp(t1, t2, t);
      const mix = (p, q, u, v) => p.map((m, i) => ((v - s) * m + (s - u) * q[i]) / (v - u));
      const A1 = mix(a, b, 0, t1), A2 = mix(b, c, t1, t2), A3 = mix(c, d, t2, t3);
      return mix(mix(A1, A2, 0, t2), mix(A2, A3, t1, t3), t1, t2);
    };
    const lut = [];
    let len = 0;
    for (let k = 0; k <= n; k++) {
      const g = (k / n) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(g)), t = g - i;
      const [x, y, z] = cr(P(i - 1), P(i), P(i + 1), P(i + 2), t);
      const q = { x, y, z, g };
      if (k) len += Math.hypot(q.x - lut[k - 1].x, q.y - lut[k - 1].y);
      q.l = len;
      lut.push(q);
    }
    const at = (u) => {
      const target = clamp(u, 0, 1) * len;
      let lo = 0, hi = n;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (lut[m].l <= target) lo = m; else hi = m; }
      const A = lut[lo], B = lut[hi], k = B.l > A.l ? (target - A.l) / (B.l - A.l) : 0;
      return { x: lerp(A.x, B.x, k), y: lerp(A.y, B.y, k), z: lerp(A.z, B.z, k) };
    };
    return { lut, len, at, uAt: (i) => lut.find((q) => q.g >= i - 1e-6).l / len };
  }

  function titleSequence({ lite, still }) {
    const sec = $("#sequence");
    if (!sec) return;
    const stage = $(".mg-stage", sec);
    const dim = $(".mg-dim", sec);
    const name = $(".mg-name", sec);
    const hint = $(".mg-hint", sec);
    const calls = $$(".mg-call", sec);
    const backEl = $(".mg-back", sec), frontEl = $(".mg-front", sec);
    const l2 = $(".mg-l2", sec);
    let back, front, pal, geo = null;

    const build = (line, withFill) => {
      const text = line.dataset.text;
      line.innerHTML = [...text].map((c) => `<span class="mg-ch">${c}</span>`).join("") + (withFill ? `<span class="mg-fill">${text}</span>` : "");
      return $$(".mg-ch", line);
    };
    const L1 = build($(".mg-l1", sec), false), L2 = build(l2, true);
    const fill = $(".mg-fill", l2);

    // measured with offset*, which ignores transforms, so it is stable mid-zoom
    function measure() {
      pal = palette(stage);
      const W = stage.clientWidth, H = stage.clientHeight, tall = H > W;
      back = fitCanvas(backEl, W, H, lite ? 1.5 : 2);
      front = fitCanvas(frontEl, W, H, lite ? 1.5 : 2);
      const fs = parseFloat(getComputedStyle(name).fontSize);

      // the camera flies through the optical centre of the "O"
      const O = L2[5];
      const m = document.createElement("canvas").getContext("2d");
      m.font = `700 expanded ${fs}px Archivo, sans-serif`;
      const b = m.measureText("O");
      const asc = b.fontBoundingBoxAscent || fs * 0.88, desc = b.fontBoundingBoxDescent || fs * 0.21;
      const mid = (O.offsetHeight - (asc + desc)) / 2 + asc - (b.actualBoundingBoxAscent - b.actualBoundingBoxDescent) / 2;
      const ox = l2.offsetLeft + O.offsetLeft + O.offsetWidth / 2, oy = l2.offsetTop + O.offsetTop + mid;
      name.style.transformOrigin = `${ox.toFixed(1)}px ${oy.toFixed(1)}px`;

      const x = name.offsetLeft, y = name.offsetTop, w = name.offsetWidth, h = name.offsetHeight;
      const lane = tall ? H * 0.055 : clamp(H * 0.062, 34, 62); // gap between the name and the flight path
      const inset = tall ? w * 0.1 : w * 0.06;
      // z < 0 flies behind the letters, z > 0 in front
      const stops = [
        [-W * 0.12, y + h * 0.45, -0.9],
        [x - W * (tall ? 0 : 0.045), y + h * 0.16, -0.7],
        [x + inset, y - lane, -0.45],
        [x + w / 2, y - lane - 5, -0.5],
        [x + w - inset, y - lane, -0.4],
        [x + w + W * (tall ? 0.02 : 0.045), y + h * 0.5, 0.35],
        [x + w - inset, y + h + lane, 0.8],
        [x + w / 2, y + h + lane + 5, 0.9],
        [x + inset, y + h + lane, 0.9],
        [x + w * 0.24, y + h * 0.62, 0.8],
        [x + ox, y + oy, 0.4],
      ];
      const path = flightPath(stops);
      const way = [2, 4, 6, 8].map((i) => ({ x: stops[i][0], y: stops[i][1], u: path.uAt(i) }));
      geo = { W, H, tall, fs, path, way, size: clamp(fs * 0.36, 24, 58), rows: lite ? 26 : 44 };

      // each callout hangs off its waypoint: two above the name, two below
      calls.forEach((el, i) => {
        const p = way[i], right = i === 1 || i === 2, low = i > 1;
        const side = `${(tall ? Math.max(20, x) : x + inset).toFixed(1)}px`; // the name is centred, so both sides match
        el.style.left = right ? "auto" : side;
        el.style.right = right ? side : "auto";
        el.style.top = low ? `${(p.y + geo.size * 0.75 + 14).toFixed(1)}px` : "auto";
        el.style.bottom = low ? "auto" : `${(H - p.y + geo.size * 0.75 + 14).toFixed(1)}px`;
      });
    }

    function letter(el, t, transform) {
      if (el._t === t) return;
      el._t = t;
      el.style.opacity = t.toFixed(3);
      el.style.transform = t >= 1 ? "" : transform;
    }

    function drawFlight(u, alpha, reached) {
      const { path, way, size } = geo;
      if (u <= 0 || alpha <= 0) return;
      const reach = u * path.len, tail = path.len * 0.13;
      [back, front].forEach((c) => { c.lineCap = "round"; });
      for (let k = 1; k < path.lut.length; k++) {
        const a = path.lut[k - 1], b = path.lut[k];
        if (a.l >= reach) break;
        const c = b.z < 0 ? back : front;
        const heat = clamp(1 - (reach - b.l) / tail, 0, 1);
        const f = Math.min(1, (reach - a.l) / Math.max(0.001, b.l - a.l));
        c.strokeStyle = heat > 0 ? `rgba(${pal.mark},${(alpha * (0.35 + 0.65 * heat)).toFixed(3)})` : `rgba(${pal.data},${(alpha * 0.42).toFixed(3)})`;
        c.lineWidth = 1 + heat * 1.4;
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(lerp(a.x, b.x, f), lerp(a.y, b.y, f)); c.stroke();
      }
      way.forEach((p, i) => {
        const q = reached[i] * alpha;
        if (q <= 0) return;
        const dir = i > 1 ? 1 : -1;
        front.strokeStyle = front.fillStyle = `rgba(${pal.mark},${q.toFixed(3)})`;
        front.fillRect(p.x - 3.5, p.y - 3.5, 7, 7);
        front.lineWidth = 1;
        front.beginPath(); front.moveTo(p.x, p.y); front.lineTo(p.x, p.y + dir * (size * 0.75 + 6) * q); front.stroke();
      });
      const d = path.at(u), a = path.at(u - 0.01), b = path.at(u + 0.01);
      const step = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const dir = (b.x - a.x) / step;
      const into = seg(u, lerp(way[3].u, 1, 0.3), 1); // it shrinks into the O, leading the camera
      drone(d.z < 0 ? back : front, d.x, d.y - size * 0.2 * (1 - into), size * (1 + d.z * 0.28) * (1 - into * 0.94), 0.45 + dir * 0.5, dir * 0.3, pal, alpha * (1 - seg(u, 0.97, 1)));
    }

    function render(raw) {
      if (!geo) measure();
      const { W, H } = geo;
      const p = clamp(raw, 0, 1);

      // lights go down as the section arrives and come back up on the way out
      const on = seg(raw, -0.14, 0.04);
      dim.style.opacity = (on * (1 - seg(p, 0.9, 1))).toFixed(3);
      hint.style.opacity = (on * (1 - seg(p, 0.015, 0.06))).toFixed(3);

      back.clearRect(0, 0, W, H);
      front.clearRect(0, 0, W, H);
      const ground = seg(p, 0, 0.16) * (1 - seg(p, 0.84, 0.94));
      if (ground > 0) terrain(back, W, H, pal, { travel: 8 + p * 30, rows: geo.rows, alpha: ground * 0.85, rise: out3(seg(p, 0.02, 0.3)), lift: 1.1, horizon: H * 0.56 });

      L1.forEach((el, i) => {
        const t = out3(seg(p, 0.05 + i * 0.025, 0.18 + i * 0.025));
        letter(el, t, `translate3d(0, ${(1.05 * (1 - t)).toFixed(3)}em, 0) rotateX(${(-70 * (1 - t)).toFixed(1)}deg)`);
      });
      L2.forEach((el, i) => {
        const t = out3(seg(p, 0.13 + i * 0.014, 0.27 + i * 0.014));
        letter(el, t, `translate3d(0, ${(0.3 * (1 - t)).toFixed(3)}em, 0) scale(${(1.35 - 0.35 * t).toFixed(3)})`);
      });
      fill.style.clipPath = `inset(-20% ${((1 - io3(seg(p, 0.34, 0.54))) * 100).toFixed(2)}% -20% 0)`;

      // tour the four waypoints, hover at the last so it can be read, then dive into the "O"
      const last = geo.way[3].u, dive = seg(p, 0.75, 0.87);
      const u = p < 0.75 ? last * seg(p, 0.13, 0.6) : lerp(last, 1, dive * dive);
      const reached = geo.way.map((w) => { const a = 0.13 + (0.47 * w.u) / last; return out3(seg(p, a - 0.005, a + 0.045)); });
      drawFlight(u, 1 - seg(p, 0.87, 0.9), reached);
      calls.forEach((el, i) => {
        const q = reached[i] * (1 - seg(p, 0.8, 0.86));
        el.style.opacity = q.toFixed(3);
        el.style.transform = `translate3d(0, ${((1 - q) * (i > 1 ? -10 : 10)).toFixed(1)}px, 0)`;
      });

      const z = in3(seg(p, 0.8, 1));
      name.style.transform = z > 0 ? `scale(${(1 + z * 64).toFixed(3)})` : "";
      name.style.opacity = (1 - seg(p, 0.95, 1)).toFixed(3);
    }

    const ready = document.fonts ? document.fonts.load("700 100px Archivo", "RAHUL PENUGONDA").catch(() => {}) : Promise.resolve();
    if (still) {
      sec.classList.add("is-static");
      const paint = () => { geo = null; render(0.74); };
      paint(); ready.then(paint); addEventListener("resize", paint);
      return;
    }

    // scroll → progress. The timeline ends while 60vh of the section remains,
    // which is where the next section (pulled up by CSS) starts rising in.
    let raw = 0, cur = null, raf = 0, visible = false, active = false;
    const read = () => {
      const r = sec.getBoundingClientRect(), total = r.height - innerHeight * 1.6;
      return total > 0 ? -r.top / total : 0;
    };
    function frame() {
      raf = 0;
      cur += (raw - cur) * (lite ? 1 : 0.32);
      if (Math.abs(raw - cur) < 0.0004) cur = raw;
      render(cur);
      const now = cur > -0.03 && cur < 0.97;
      if (now !== active) { active = now; document.body.classList.toggle("mg-active", now); }
      if (cur !== raw) raf = requestAnimationFrame(frame);
    }
    const update = () => {
      if (!visible) return;
      raw = read();
      if (cur === null) cur = raw;
      if (!raf) raf = requestAnimationFrame(frame);
    };
    new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible) update();
      else if (active) { active = false; document.body.classList.remove("mg-active"); }
    }, { rootMargin: "60% 0px" }).observe(sec);
    addEventListener("scroll", update, { passive: true });
    let lastW = innerWidth, lastH = innerHeight;
    addEventListener("resize", () => {
      // phones resize when the URL bar slides; ignore that so scrolling stays smooth
      if (innerWidth === lastW && Math.abs(innerHeight - lastH) < 160 && lite) return;
      lastW = innerWidth; lastH = innerHeight;
      geo = null; update();
    });
    ready.then(() => { geo = null; update(); });
  }

  // kit: the maths and the drone, shared with scenes.js
  return { playOpening, heroTerrain, titleSequence, kit: { TAU, clamp, seg, lerp, out3, io3, rnd, dot, drone } };
})();
