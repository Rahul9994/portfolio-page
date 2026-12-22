/* ==========================================================================
   Living project boxes
   Every box in "Selected projects" is a small film: a camera moves over the
   real screenshot, and a canvas on top moves the things that move in the real
   product (the face scan, the shared cursors, the reactor …).

   - A scene is picked with `scene: "name"` in data.js. Without one, a box still
     gets the camera, so a new project moves from day one.
   - Scenes draw in a fixed 1000 × 625 space that matches the screenshots, and
     are pure functions of time.
   - Only boxes on screen run. Reduced motion gets one still frame.
   ========================================================================== */
(function () {
  "use strict";

  const { TAU, clamp, seg, lerp, out3, io3, rnd, dot, drone } = RPMotion.kit;
  const W = 1000, H = 625;
  const SANS = 'Archivo, "Helvetica Neue", Arial, sans-serif';
  const MONO = '"JetBrains Mono", ui-monospace, Consolas, "Roboto Mono", monospace';

  /* ---------- Drawing helpers ---------- */
  const rgba = (rgb, a) => `rgba(${rgb},${clamp(a, 0, 1).toFixed(3)})`;
  const wave = (t, speed = 1, shift = 0) => (1 + Math.sin(t * speed + shift)) / 2;
  const during = (u, a, b, ease = 0.35) => seg(u, a, a + ease) * (1 - seg(u, b - ease, b)); // fades in at a, out by b
  function glow(c, x, y, r, rgb, a) {
    if (a <= 0) return;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(rgb, a)); g.addColorStop(0.35, rgba(rgb, a * 0.45)); g.addColorStop(1, rgba(rgb, 0));
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function box(c, x, y, w, h, r = 0) { c.beginPath(); r && c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }
  function arc(c, x, y, r, a0, a1) { c.beginPath(); c.arc(x, y, r, a0, a1); c.stroke(); }
  function line(c, ...p) { c.beginPath(); for (let i = 0; i < p.length; i += 2) i ? c.lineTo(p[i], p[i + 1]) : c.moveTo(p[i], p[i + 1]); c.stroke(); }
  function pen(c, rgb, a, width = 1) { c.strokeStyle = rgba(rgb, a); c.lineWidth = width; }
  function say(c, text, x, y, font, fill, align = "left") { c.font = font; c.fillStyle = fill; c.textAlign = align; c.textBaseline = "alphabetic"; c.fillText(text, x, y); }
  // light passing over a button; p runs 0–1
  function sheen(c, x, y, w, h, r, p, a = 0.45) {
    if (p <= 0 || p >= 1) return;
    c.save(); box(c, x, y, w, h, r); c.clip();
    const cx = lerp(x - w * 0.3, x + w * 1.3, p), g = c.createLinearGradient(cx - w * 0.2, y, cx + w * 0.2, y + h * 0.5);
    g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, rgba("255,255,255", a)); g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g; c.fillRect(x, y, w, h); c.restore();
  }
  // a bright head with a tail, running along an arc
  function comet(c, x, y, r, head, len, rgb, width) {
    for (let i = 0; i < 12; i++) { pen(c, rgb, 0.9 * (1 - i / 12), width); arc(c, x, y, r, head - (len * (i + 1)) / 12, head - (len * i) / 12 + 0.01); }
  }
  // re-draws part of the screenshot, moved, turned and scaled around a point
  function lift(c, s, x, y, scale, turn, clip) {
    c.save(); c.translate(x, y); c.rotate(turn); c.scale(scale, scale); c.translate(-x, -y);
    clip(); c.clip(); s.shot(c); c.restore();
  }

  /* ---------- Scenes ----------
     cam: [time, x, y, zoom] stops, looped. draw(c, t, u, s): t runs on, u is the time within the loop. */
  const WIDE = [500, 312, 1.06];
  const SCENES = {
    // the detector finds the face, confirms it, and tells the Arduino
    face: {
      loop: 12, still: 4, cam: [[0, ...WIDE], [2, 400, 290, 1.38], [6, 400, 290, 1.44], [7.6, 745, 300, 1.42], [10, 745, 320, 1.38], [12, ...WIDE]],
      draw(c, t, u) {
        const PINK = "255,40,205", GREEN = "46,230,130";
        // camera feed: a slow rolling band
        c.save(); box(c, 191, 181, 374, 263); c.clip();
        const by = 120 + ((t * 75) % 330), g = c.createLinearGradient(0, by, 0, by + 60);
        g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,.13)"); g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g; c.fillRect(191, by, 374, 60); c.restore();
        // corners close in on the face
        const x0 = 333, y0 = 222.5, x1 = 462.5, y1 = 352.5, out = 4 + (1 - out3(seg(u, 1.2, 2.4))) * 46 + wave(t, 5) * 1.6;
        pen(c, PINK, 0.95 * during(u, 0.9, 11.6), 3);
        [[x0 - out, y0 - out, 1, 1], [x1 + out, y0 - out, -1, 1], [x1 + out, y1 + out, -1, -1], [x0 - out, y1 + out, 1, -1]].forEach(([x, y, a, b]) => line(c, x + a * 20, y, x, y, x, y + b * 20));
        // two scan passes, then a tick to the hardware
        if (u > 2.3 && u < 6.3) {
          const y = lerp(y0 + 4, y1 - 4, (1 - Math.cos(((u - 2.3) / 4) * TAU * 1.5)) / 2), down = Math.sin(((u - 2.3) / 4) * TAU * 1.5) > 0 ? -1 : 1;
          const s = c.createLinearGradient(0, y, 0, y + down * 38); s.addColorStop(0, rgba(PINK, 0.24)); s.addColorStop(1, rgba(PINK, 0));
          c.save(); box(c, x0, y0, x1 - x0, y1 - y0); c.clip(); c.fillStyle = s; c.fillRect(x0, Math.min(y, y + down * 38), x1 - x0, 38);
          pen(c, "255,190,245", 0.95, 1.6); line(c, x0, y, x1, y); c.restore();
        }
        const go = seg(u, 6.3, 7.1);
        if (go > 0 && go < 1) { const x = lerp(565, 659, io3(go)); pen(c, GREEN, 0.8, 2); line(c, Math.max(565, x - 34), 182, x, 182); glow(c, x, 182, 16, GREEN, 0.9); }
        const known = during(u, 7.05, 10.6);
        if (known > 0) { box(c, 659, 168.5, 177.5, 26, 3); c.fillStyle = rgba(GREEN, known * (0.2 + 0.16 * wave(t, 7))); c.fill(); pen(c, GREEN, known, 1.6); c.stroke(); box(c, 131, 551.5, 485, 11); c.fillStyle = rgba(GREEN, known * 0.2); c.fill(); }
        // the screenshot says "blinking @ 500ms", so it does
        if (Math.floor(t * 2) % 2) { const d = c.createRadialGradient(747.5, 385, 8, 747.5, 385, 25); d.addColorStop(0, "rgba(30,42,50,.93)"); d.addColorStop(0.35, "rgba(9,19,24,.9)"); d.addColorStop(1, "rgba(9,19,24,0)"); c.fillStyle = d; c.fillRect(720, 360, 55, 50); }
        else glow(c, 747.5, 385, 46, "225,240,255", 0.5);
        glow(c, 829, 80.6, 12, GREEN, 0.9 * wave(t, 4));
        c.fillStyle = "#02090b"; c.fillRect(901, 74, 40, 13);
        const clock = `22:${String(29 + Math.floor((51 + t) / 60)).padStart(2, "0")}:${String(Math.floor(51 + t) % 60).padStart(2, "0")}`;
        [...clock].forEach((ch, i) => say(c, ch, 906 + i * 4.4, 84, `500 8px ${MONO}`, "#7fa6bd", "center"));
      },
    },

    // the site's own floating cards run: graph search, a trick question, growth curves, a scheduler
    interview: {
      loop: 14, still: 6, cam: [[0, ...WIDE], [2.4, 200, 235, 1.44], [6.6, 200, 255, 1.46], [8.6, 800, 300, 1.44], [12, 800, 340, 1.44], [14, ...WIDE]],
      draw(c, t, u) {
        const BLUE = "124,157,255", N = [[65.6, 148], [102.5, 133.2], [102.5, 163.3], [140, 133.2], [140, 163.3]], E = [[0, 1], [0, 2], [1, 3], [1, 4]];
        for (let i = 0; i < 34; i++) { const y = H - ((t * (5 + rnd(i) * 9) + rnd(i + 50) * H) % H); c.fillStyle = rgba("165,185,255", 0.5 * wave(t, 1 + rnd(i), i)); dot(c, rnd(i + 9) * W, y, 0.8 + rnd(i + 3) * 1.2); }
        const hold = 1 - seg(u, 7, 7.6), at = (i) => 2 + i * 0.7;
        E.forEach(([a, b]) => { const p = seg(u, at(b) - 0.55, at(b)); if (p > 0 && hold > 0) { pen(c, BLUE, hold, 2); line(c, N[a][0], N[a][1], lerp(N[a][0], N[b][0], p), lerp(N[a][1], N[b][1], p)); } });
        N.forEach(([x, y], i) => {
          const p = out3(seg(u, at(i), at(i) + 0.35)) * hold; if (p <= 0) return;
          glow(c, x, y, 20, BLUE, 0.7 * p); c.fillStyle = rgba(BLUE, p); dot(c, x, y, 7.6); say(c, i + 1, x, y + 2.7, `700 7.5px ${SANS}`, rgba("8,12,32", p), "center");
          const ring = seg(u, at(i), at(i) + 0.7); if (ring < 1) { pen(c, BLUE, 1 - ring, 1.2); arc(c, x, y, 8 + ring * 13, 0, TAU); }
        });
        const answer = "[2, 2, 2]".slice(0, Math.floor(seg(u, 5, 6) * 9)), shown = 1 - seg(u, 12.4, 13);
        if (u > 4.6) { say(c, answer, 104, 344.5, `600 8.5px ${MONO}`, rgba("110,231,168", shown)); if (u < 7 && wave(t, 9) > 0.4) { c.fillStyle = rgba("110,231,168", 1); c.fillRect(105 + answer.length * 5.1, 337, 1.4, 9); } }
        // curves race: n², n log n, n, log n
        const p = io3(seg(u, 7.6, 10.4)), fade = 1 - seg(u, 13, 13.7);
        if (p > 0) [[941, 283, 0.82, 1], [958.5, 295, 0.72, 0.92], [958.5, 307.5, 0.62, 0.85], [958.5, 325, 0.1, 0.7]].forEach(([x1, y1, bend, a], i) => {
          const pt = (k) => { const x = lerp(852.5, x1, k), e = i === 3 ? Math.pow(k, 0.35) : Math.pow(k, 1 + bend * 1.4); return [x, lerp(336, y1, e)]; };
          pen(c, BLUE, a * fade, 1.8); c.beginPath(); for (let k = 0; k <= 24; k++) { const q = pt((k / 24) * p); k ? c.lineTo(...q) : c.moveTo(...q); } c.stroke();
          const h = pt(p); glow(c, h[0], h[1], 9, "200,214,255", fade); c.fillStyle = rgba("235,240,255", fade); dot(c, h[0], h[1], 2);
        });
        const S = [821, 851.5, 874.5, 898.5, 958.8], x = lerp(S[0], S[4], (t * 0.22) % 1), k = S.findIndex((v, i) => x >= v && x < S[i + 1]);
        c.fillStyle = "rgba(255,255,255,.34)"; c.fillRect(S[k], 513, S[k + 1] - S[k], 19); c.fillStyle = "#fff"; c.fillRect(x - 0.8, 509, 1.8, 27);
        sheen(c, 369, 488.5, 126.6, 38, 9, (t * 0.32) % 1.6);
        glow(c, 366, 84, 10, BLUE, wave(t, 4));
        const badge = during(u, 10.6, 13); if (badge > 0) { pen(c, BLUE, badge * (0.5 + 0.5 * wave(t, 6)), 2); box(c, 832, 102, 33, 33, 8); c.stroke(); glow(c, 848, 119, 34, BLUE, 0.5 * badge); }
      },
    },

    // a teammate writes the function while the owner selects text elsewhere
    devsync: {
      loop: 17, still: 12, cam: [[0, ...WIDE], [1.8, 440, 330, 1.46], [10.6, 440, 345, 1.52], [12.4, 800, 190, 1.42], [15, 800, 190, 1.42], [17, ...WIDE]],
      code: [
        [["    dist, queue ", "w"], ["= ", "w"], ["{", "y"], ["start: ", "w"], ["0", "o"], ["}", "y"], [", ", "w"], ["[", "y"], ["start", "w"], ["]", "y"]],
        [["    for ", "p"], ["node ", "w"], ["in ", "p"], ["queue:", "w"]],
        [["        for ", "p"], ["n ", "w"], ["in ", "p"], ["set", "v"], ["(", "y"], ["graph[node]", "w"], [")", "y"], [" - dist.keys", "w"], ["()", "y"], [":", "w"]],
        [["            dist[n] = dist[node] + ", "w"], ["1", "o"]],
        [["            queue.append", "w"], ["(", "y"], ["n", "w"], [")", "y"]],
        [["    return ", "p"], ["dist", "w"]],
      ],
      draw(c, t, u) {
        const INK = { w: "#e4e6f1", p: "#b79bff", y: "#f3c64b", o: "#ffb86b", v: "#8ab4ff" }, CW = 5.83, X = 228, base = (n) => 356.4 + n * 13.2;
        const total = this.code.flat().reduce((n, [s]) => n + s.length, 0), fade = 1 - seg(u, 16, 16.7);
        let left = Math.floor(seg(u, 1.2, 10.8) * total), cx = 415, cy = 0;
        c.fillStyle = "#090a11"; c.fillRect(413.4, 335, 55, 26);
        this.code.forEach((row, i) => {
          if (left <= 0) return;
          let col = 0;
          say(c, 21 + i, 209.6, base(i + 1), `400 9.7px ${MONO}`, rgba("88,92,112", fade), "right");
          c.globalAlpha = fade;
          for (const [s, ink] of row) for (const ch of s) { if (left-- <= 0) break; if (ch !== " ") say(c, ch, X + col * CW, base(i + 1), `500 9.7px ${MONO}`, INK[ink]); col++; }
          c.globalAlpha = 1;
          cx = X + col * CW + 1; cy = i + 1;
        });
        if (fade < 0.5) { cx = 415; cy = 0; }
        const y = base(cy);
        c.fillStyle = "#fbbf24"; c.fillRect(cx, y - 10, 1.6, 13); box(c, cx, y - 9.6, 51, 11, 2); c.fill();
        say(c, "Jordan Blake", cx + 26, y - 1.4, `600 7.4px ${SANS}`, "#191204", "center");
        // the owner, in violet
        const pick = seg(u, 4.4, 5.2), sel = during(u, 4.4, 11);
        if (sel > 0) { c.fillStyle = rgba("139,92,246", 0.38 * sel); c.fillRect(251, 240.5, 41 * pick, 13.4); c.fillStyle = rgba("196,181,253", sel); c.fillRect(251 + 41 * pick, 240.5, 1.6, 13.4); }
        // chat
        const typing = during(u, 0.8, 11.2);
        if (typing > 0) { say(c, "Jordan Blake is typing", 795, 133, `500 9px ${SANS}`, rgba("150,154,176", typing)); for (let i = 0; i < 3; i++) { c.fillStyle = rgba("183,155,255", typing); dot(c, 893 + i * 6, 130 - 3 * Math.max(0, Math.sin(t * 6 - i * 0.8)), 1.7); } }
        const sent = during(u, 11.6, 16.6);
        if (sent > 0) { const dy = (1 - out3(seg(u, 11.6, 12.1))) * 8; say(c, "Done. It returns the distance", 795, 133 + dy, `400 10px ${SANS}`, rgba("228,230,241", sent)); say(c, "to every node it can reach.", 795, 147 + dy, `400 10px ${SANS}`, rgba("228,230,241", sent)); }
        [[241, 17.6], [193, 450], [230.5, 450]].forEach(([x, y2]) => glow(c, x, y2, 11, "52,211,153", 0.9 * wave(t, 3.5)));
        sheen(c, 906, 8, 56.5, 20.5, 5, (t * 0.3) % 2);
      },
    },

    // the simulated flight: rows of plants slide past, each one is judged as the beam crosses it
    drone: {
      loop: 16, still: 5, cam: [[0, ...WIDE], [5, 440, 262, 1.16], [11, 560, 280, 1.2], [16, ...WIDE]],
      pal: { bg: "8,24,24", text: "234,241,239", data: "99,199,194", mark: "244,179,82" },
      names: ["Healthy", "Early blight", "Healthy", "Leaf mold", "Healthy", "Septoria leaf spot", "Healthy", "Late blight"],
      draw(c, t) {
        const sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, "#071a1c"); sky.addColorStop(0.32, "#10372f"); sky.addColorStop(0.36, "#123a2c"); sky.addColorStop(1, "#0a2019");
        c.fillStyle = sky; c.fillRect(0, 0, W, H);
        const F = 560, HZ = 205, TALL = 1.3, SPEED = 0.95, GAP = 0.62, BEAM = 3.05;
        const px = (time) => Math.sin(time * 0.55) * 1.15 + Math.sin(time * 0.23) * 0.35, X = (x, z) => 500 + (x * F) / z, Y = (z) => HZ + (TALL * F) / z;
        const travel = t * SPEED, first = Math.floor(travel / GAP), dx = X(px(t), BEAM), gy = Y(BEAM), dy = 118 + Math.sin(t * 1.7) * 7;
        // beam under the plants, so they light up inside it
        const b = c.createLinearGradient(0, dy, 0, gy); b.addColorStop(0, "rgba(244,179,82,.6)"); b.addColorStop(1, "rgba(244,179,82,.1)");
        c.fillStyle = b; c.beginPath(); c.moveTo(dx - 5, dy + 22); c.lineTo(dx + 5, dy + 22); c.lineTo(dx + 128, gy); c.lineTo(dx - 128, gy); c.fill();
        c.fillStyle = "rgba(244,179,82,.2)"; c.beginPath(); c.ellipse(dx, gy, 128, 30, 0, 0, TAU); c.fill();
        const sw = Math.sin(t * 2.6), half = Math.sqrt(1 - sw * sw) * 128; pen(c, "255,214,140", 0.9, 2); line(c, dx - half, gy + sw * 30, dx + half, gy + sw * 30);
        let focus = null;
        for (let r = 26; r >= 1; r--) {
          const row = first + r, z = 1.35 + row * GAP - travel; if (z < 1.45) continue;
          const y = Y(z), size = 46 / z, haze = Math.pow(clamp(1 - (z - 1.4) / 16, 0, 1), 1.4), seen = z < BEAM + 0.25, passX = px(t - (BEAM - z) / SPEED);
          for (let k = -9; k <= 9; k++) {
            const wx = k * 0.66 + (rnd(row * 7.3 + k) - 0.5) * 0.16, x = X(wx, z); if (x < -30 || x > W + 30) continue;
            const id = Math.floor(rnd(row * 13.7 + k * 5.1) * 8), hit = seen && Math.abs(wx - passX) < 0.62, sick = id % 2 === 1;
            const ink = hit ? (sick ? "250,170,70" : "120,240,150") : "74,142,104", a = hit ? 1 : 0.2 + 0.65 * haze, sway = Math.sin(t * 1.6 + wx * 3 + row) * 0.12;
            c.fillStyle = rgba(ink, a);
            if (size < 5) c.fillRect(x - 1.4, y - 2, 2.8, 2.8);
            else for (const s of [-1, 1]) { c.beginPath(); c.ellipse(x + s * size * 0.42, y - size * 0.42, size * 0.5, size * 0.2, s * (-0.55 + sway), 0, TAU); c.fill(); }
            if (hit && Math.abs(z - BEAM) < 0.34) { const d = Math.abs(wx - px(t)); if (!focus || d < focus.d) focus = { d, x, y, size, sick, name: this.names[id] }; }
          }
        }
        drone(c, dx, dy, 78, 0.45 + Math.cos(t * 0.55) * 0.3, Math.cos(t * 0.55) * 0.16, this.pal);
        for (const s of [-1, 1]) glow(c, dx + s * 66, dy - 8, 13, "99,199,194", 0.5 * wave(t, 34, s)); // rotor shimmer
        if (focus) {
          const { x, y, size, sick, name } = focus, w = size * 1.5, ink = sick ? "250,170,70" : "120,240,150";
          pen(c, ink, 1, 2.6); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, e]) => { const X0 = x + a * w, Y0 = y - size * 0.4 + e * w * 0.8; line(c, X0 - a * 9, Y0, X0, Y0, X0, Y0 - e * 9); });
          c.font = `600 21px ${SANS}`; const tw = c.measureText(name).width + 22, lx = x + w + tw > W - 170 ? x - w - 12 - tw : x + w + 12; // stay clear of the right edge
          box(c, lx, y - 30, tw, 32, 5); c.fillStyle = "rgba(6,20,20,.86)"; c.fill(); say(c, name, lx + 11, y - 7, `600 21px ${SANS}`, rgba(ink, 1));
        }
      },
    },

    // the middle phone steps forward; rings, orbs and the voice meter live
    android: {
      loop: 12, still: 4, cam: [[0, ...WIDE], [2.6, 330, 265, 1.42], [5.6, 330, 290, 1.42], [7.6, 520, 420, 1.44], [10, 520, 430, 1.44], [12, ...WIDE]],
      draw(c, t, u, s) {
        const MINT = "110,250,170", LILAC = "190,160,255";
        for (let i = 0; i < 26; i++) { const y = H - ((t * (8 + rnd(i) * 14) + rnd(i + 20) * H) % H), x = rnd(i + 70) * W; if (y < 40 || y > 592 || x < 28 || x > 972) { c.fillStyle = rgba("205,185,255", 0.7 * wave(t, 1.5, i)); dot(c, x, y, 1.6); } }
        // protein ring: the logged part keeps being drawn
        const a = lerp(-Math.PI / 2, -0.24, io3(seg(u % 4, 0.2, 2))); c.lineCap = "round"; pen(c, "235,255,244", 0.75 * (1 - seg(u % 4, 2.6, 3.4)), 3.4); arc(c, 127.5, 279, 48, -Math.PI / 2, a);
        glow(c, 127.5 + Math.cos(a) * 48, 279 + Math.sin(a) * 48, 17, MINT, 0.95 * (1 - seg(u % 4, 2.6, 3.4)));
        // Aura breathes and turns
        for (let i = 0; i < 3; i++) { const p = (t * 0.3 + i / 3) % 1; pen(c, LILAC, 0.55 * (1 - p), 1.4); arc(c, 313.5, 243.7, 34 + p * 26, 0, TAU); }
        const orb = (x, y, r, k) => lift(c, s, x, y, 1.04 + 0.1 * wave(t, 2.1, k), Math.sin(t * 0.9 + k) * 0.5, () => { c.beginPath(); c.ellipse(x, y, r * (1 + 0.04 * Math.sin(t * 3)), r, 0, 0, TAU); });
        glow(c, 313.5, 243.7, 62, "150,110,255", 0.34 * wave(t, 2.1)); orb(313.5, 243.7, 31, 0);
        comet(c, 260.6, 427, 26.5, t * 2.2, 1.5, "190,255,120", 3); comet(c, 820, 322, 24, -Math.PI + ((t * 1.6) % Math.PI) * 1.05, 0.9, "150,235,255", 3);
        // "Speaking"
        c.fillStyle = "#0b0f19"; c.fillRect(619, 474, 17, 15);
        for (let i = 0; i < 5; i++) { const h = 2 + 10 * Math.abs(Math.sin(t * 5.2 + i * 1.3) * Math.cos(t * 1.9 + i)); c.fillStyle = "#7fe3e6"; c.fillRect(620.5 + i * 3.2, 481 - h / 2, 1.8, h); }
        [[800, 215, 13, MINT], [809, 243.5, 9, "90,220,240"]].forEach(([x, y, r, ink], i) => glow(c, x, y, r * 2.4, ink, 0.6 * wave(t, 2.4, i * 2)));
        // the middle phone, with a tap on its button
        const near = 1.012 + 0.03 * wave(t, 0.9), phone = () => box(c, 382, 55, 236, 527, 23);
        c.save(); c.translate(500, 318); c.scale(near, near); c.translate(-500, -318);
        c.fillStyle = "rgba(4,4,16,.34)"; box(c, 374, 58, 252, 534, 28); c.fill();
        c.save(); phone(); c.clip(); s.shot(c); c.restore();
        orb(420, 316, 13, 1.4); sheen(c, 401, 479.5, 198.5, 32.5, 16, (t * 0.36) % 1.5, 0.7);
        const tap = seg(u, 8.4, 9.2); if (tap > 0 && tap < 1) { c.save(); box(c, 401, 479.5, 198.5, 32.5, 16); c.clip(); c.fillStyle = rgba("255,255,255", 0.5 * (1 - tap)); dot(c, 500, 496, 110 * out3(tap)); c.restore(); }
        c.restore();
      },
    },

    // the reactor spins, thoughts cross the note galaxy, and it speaks
    jarvis: {
      loop: 14, still: 5, cam: [[0, ...WIDE], [3, 500, 215, 1.6], [6.4, 500, 250, 1.62], [10, 500, 430, 1.46], [14, ...WIDE]],
      nodes: [[731, 373], [819, 384], [904, 409], [773, 419], [862, 428], [801, 440], [684, 452], [721, 452], [886, 475], [945, 480], [806, 468], [778, 486], [860, 498], [926, 498], [674, 526], [704, 521], [765, 525], [691, 541], [812, 537], [832, 541], [920, 557], [755, 575], [811, 585], [848, 592], [717, 604], [761, 631]].map(([x, y]) => [x / 1.6, y / 1.6]),
      inks: ["150,220,60", "90,220,210", "255,150,70", "240,80,130", "90,200,250", "190,140,240"],
      draw(c, t) {
        const ICE = "120,215,255", N = this.nodes, cx = 500, cy = 178.5;
        for (let i = 0; i < 110; i++) { // the galaxy turns
          const r = 90 + rnd(i) * 470, a = rnd(i + 200) * TAU + t * (0.05 + 9 / r), d = 0.55 + 0.45 * Math.sin(a);
          c.fillStyle = rgba(i % 9 ? "150,205,245" : "255,190,120", 0.75 * d * (0.4 + 0.6 * wave(t, 1.4, i))); dot(c, 500 + Math.cos(a) * r, 312 + Math.sin(a) * r * 0.5, 0.7 + rnd(i + 7) * 1.3);
        }
        const E = this.links || (this.links = N.flatMap((p, i) => N.map((q, j) => [Math.hypot(p[0] - q[0], p[1] - q[1]), j]).filter(([, j]) => j > i).sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, j]) => [i, j])));
        E.forEach(([a, b], i) => {
          const f = (t * 0.55 + rnd(i) * 3) % 3; if (f > 1) return;
          const A = N[a], B = N[b], x = lerp(A[0], B[0], f), y = lerp(A[1], B[1], f);
          pen(c, ICE, 0.4 * Math.sin(f * Math.PI), 0.9); line(c, ...A, ...B); glow(c, x, y, 5, "205,238,255", 0.85);
        });
        N.forEach(([x, y], i) => glow(c, x, y, 7 + 4 * wave(t, 2.2, i * 1.7), this.inks[i % 6], 0.6 * wave(t, 2.2, i * 1.7)));
        // reactor: hide the still arcs, then turn new ones
        const g = c.createRadialGradient(cx, cy, 21, cx, cy, 51); g.addColorStop(0, "rgba(19,38,60,0)"); g.addColorStop(0.16, "rgba(19,38,60,1)"); g.addColorStop(0.86, "rgba(16,34,54,1)"); g.addColorStop(1, "rgba(16,34,54,0)");
        c.fillStyle = g; dot(c, cx, cy, 51);
        c.save(); c.translate(cx, cy); c.lineCap = "round";
        c.save(); c.rotate(t * 0.5); c.setLineDash([3.6, 3.4]); pen(c, ICE, 0.75, 1.3); arc(c, 0, 0, 44, 0, TAU); c.restore();
        c.save(); c.rotate(-t * 1.5); pen(c, "165,230,255", 1, 1.9); arc(c, 0, 0, 32, -0.95, 0.6); arc(c, 0, 0, 32, 2.2, 3.75); c.restore();
        c.save(); c.rotate(t * 2.3); pen(c, ICE, 0.7, 1.2); arc(c, 0, 0, 25.5, 0, 1.1); arc(c, 0, 0, 25.5, 2.1, 3.2); arc(c, 0, 0, 25.5, 4.2, 5.3); c.restore();
        comet(c, 0, 0, 58, t * 1.1, 1.7, "205,242,255", 2.2); c.restore();
        glow(c, cx, cy, 40 + 9 * wave(t, 3), "170,235,255", 0.85);
        for (let i = 0; i < 2; i++) { const p = (t * 0.42 + i / 2) % 1; pen(c, ICE, 0.5 * (1 - p), 1.4); arc(c, cx, cy, 58 + p * 46, 0, TAU); }
        // voice
        for (let i = 0; i < 41; i++) { const k = i - 20, h = 2 + 26 * Math.exp((-k * k) / 95) * Math.abs(Math.sin(t * 6 + i * 0.7) * Math.sin(t * 2.3 + i * 0.31)); c.fillStyle = rgba(ICE, 0.9 - Math.abs(k) * 0.03); c.fillRect(499 + k * 5, 545 - h / 2, 2.4, h); }
        const e = (t * 0.5) % 1; pen(c, ICE, 0.7 * (1 - e), 1.6); box(c, 448 - e * 16, 448.5 - e * 11, 104 + e * 32, 38 + e * 22, 19 + e * 11); c.stroke();
        if (wave(t, 7) > 0.5) { c.fillStyle = "#8fdcff"; c.fillRect(631, 413, 4.5, 9); }
      },
    },

    // its four windows run: binary search, an in-order walk, the terminal and the query
    rapid: {
      loop: 14, still: 6.4, cam: [[0, ...WIDE], [2.6, 210, 440, 1.58], [7, 210, 440, 1.6], [9.4, 800, 440, 1.5], [12, 800, 430, 1.5], [14, ...WIDE]],
      draw(c, t, u) {
        const GOLD = "226,184,104", P = Array.from({ length: 34 }, (_, i) => [((rnd(i) * 1100 + t * (6 + rnd(i + 5) * 12)) % 1100) - 50, rnd(i + 31) * H + Math.sin(t * 0.5 + i) * 16]);
        P.forEach((p, i) => { for (let j = i + 1; j < P.length; j++) { const d = Math.hypot(p[0] - P[j][0], p[1] - P[j][1]); if (d < 105) { pen(c, "225,220,205", 0.3 * (1 - d / 105), 1); line(c, ...p, ...P[j]); } } c.fillStyle = rgba("240,235,220", 0.75); dot(c, ...p, 1.6); });
        // the caret in the name
        if (wave(t, 5) < 0.42) { c.fillStyle = "#181410"; c.fillRect(395.5, 279.5, 43.5, 11); } else glow(c, 417, 285, 44, GOLD, 0.4);
        // binary search: the running line
        const path = [0, 1, 2, 3, 4, 6, 7, 2, 3, 4, 5], row = path[Math.floor(t * 1.7) % path.length];
        c.save(); c.translate(107, 108 + row * 11.8); c.rotate(-0.038); c.fillStyle = rgba(GOLD, 0.2); c.fillRect(-84, -6.5, 172, 12.4); c.fillStyle = rgba(GOLD, 1); c.fillRect(-84, -6.5, 2.4, 12.4); c.restore();
        // in-order walk
        const T = { 8: [125.6, 469.2], 4: [90.4, 495.6], 12: [159.2, 497.6], 2: [71.6, 522.4], 6: [107.2, 523.8], 10: [140, 525.2], 14: [176, 526] }, order = [2, 4, 6, 8, 10, 12, 14], step = (u - 2.2) / 0.72;
        c.fillStyle = "#151410"; dot(c, 107.2, 523.8, 12.4);
        pen(c, "120,112,92", 0.8, 1); line(c, 94.6, 502.6, 102.6, 516.6);
        order.forEach((n, i) => {
          const [x, y] = T[n], on = step >= i && u < 13, now = on && step < i + 1;
          c.fillStyle = now ? rgba(GOLD, 1) : on ? "#3a3122" : "#1b1a15"; dot(c, x, y, 8.4); pen(c, on ? GOLD : "110,104,88", 1, 1.4); arc(c, x, y, 8.4, 0, TAU);
          if (now) { const r = step - i; pen(c, GOLD, 1 - r, 1.6); arc(c, x, y, 8.4 + r * 11, 0, TAU); glow(c, x, y, 26, GOLD, 0.5); }
          say(c, n, x, y + 2.9, `700 8px ${SANS}`, now ? "#1a150c" : "#efeadd", "center");
        });
        c.save(); c.translate(94.8, 545); c.rotate(0.03); c.fillStyle = "#151410"; c.fillRect(-4, -7.5, 72, 10);
        [0, 8.8, 17.2, 25.6, 36, 48.4, 60.8].forEach((x, i) => say(c, order[i], x, 0, `700 7px ${MONO}`, step >= i && u < 13 ? "#f3e3bd" : "#5d594d", "center")); c.restore();
        // the query's bars grow
        const grow = io3(seg(u, 8.6, 10.6)) || (u < 8.4 ? 1 : 0);
        [[501, 932], [520.6, 900], [540, 891]].forEach(([y, x1], i) => {
          const w = (x1 - 839) * clamp(grow * 1.25 - i * 0.12, 0, 1); c.fillStyle = "#262621"; box(c, 838, y - 3, 95, 6, 3); c.fill(); if (w < 3) return;
          const g = c.createLinearGradient(839, 0, 932, 0); g.addColorStop(0, "#e2b868"); g.addColorStop(1, "#8fc3dc"); c.fillStyle = g; box(c, 839, y - 2.4, w, 4.8, 2.4); c.fill(); glow(c, 839 + w, y, 10, "190,225,240", 0.8 * wave(t, 5, i));
        });
        if (wave(t, 6) > 0.45) { c.fillStyle = rgba(GOLD, 1); c.fillRect(904, 152, 4.4, 8.5); }
        sheen(c, 365, 397, 123.5, 35, 17, (t * 0.34) % 1.7, 0.6);
      },
    },

    // one prompt goes to four models at once; each answers at its own speed
    llm: {
      loop: 12, still: 6, cam: [[0, ...WIDE], [1.4, 300, 420, 1.42], [3.2, 400, 260, 1.4], [6.4, 420, 300, 1.4], [8, 500, 500, 1.42], [10.4, 500, 500, 1.42], [12, ...WIDE]],
      models: [[316.5, 193, 181, 21, 2.2, 5.9], [131.5, 244, 180.5, 21.5, 2.3, 4.9], [316.5, 244, 181, 21.5, 2.4, 4.3], [502.5, 244, 180, 21.5, 2.5, 6.4]],
      draw(c, t, u) {
        const TEAL = "45,245,215", AMBER = "255,190,60";
        // spinner
        const g = c.createRadialGradient(152.8, 94.4, 13, 152.8, 94.4, 20); g.addColorStop(0, "#041a26"); g.addColorStop(0.65, "#041a26"); g.addColorStop(1, "rgba(4,26,38,0)"); c.fillStyle = g; dot(c, 152.8, 94.4, 20);
        const busy = u > 1.2 && u < 6.6 ? 5 : 1.6; this.spin = (this.spin || 0) + (t - (this.last || t)) * busy; this.last = t; c.lineCap = "round";
        pen(c, TEAL, 1, 1.9); arc(c, 152.8, 94.4, 14.4, this.spin, this.spin + 3.4); pen(c, AMBER, 1, 1.9); arc(c, 152.8, 94.4, 14.4, this.spin + 3.8, this.spin + 5.1);
        // run
        const press = during(u, 0.9, 2, 0.2); if (press > 0) { c.fillStyle = rgba(AMBER, 0.35 * press); c.fillRect(131, 446, 150, 27); } sheen(c, 131, 446, 150, 27, 0, seg(u, 0.7, 1.5), 0.5);
        const from = [206, 446], cards = [[201, 538], [396, 538], [590, 538], [788, 538]];
        const packet = (A, B, p, ink) => { if (p <= 0 || p >= 1) return; const at = (k) => [lerp(A[0], B[0], k), lerp(A[1], B[1], k * k * (3 - 2 * k))]; for (let i = 0; i < 9; i++) { const q = at(Math.max(0, p - i * 0.022)); c.fillStyle = rgba(ink, 0.95 - i * 0.1); dot(c, ...q, 3.2 - i * 0.25); } glow(c, ...at(p), 18, ink, 0.8); };
        this.models.forEach(([x, y, w, h, a, b], i) => {
          packet(from, [x + 14, y + h / 2], seg(u, a - 0.9, a), AMBER);
          const p = seg(u, a, b), fade = 1 - seg(u, 10.6, 11.4); if (p <= 0) return;
          c.fillStyle = rgba(TEAL, 0.24 * fade); c.fillRect(x, y, w * p, h); pen(c, TEAL, fade * (p < 1 ? 0.55 + 0.45 * wave(t, 12, i) : 0.9), 1.4); c.strokeRect(x, y, w, h);
          if (p < 1) { c.fillStyle = rgba(TEAL, 1); c.fillRect(x + w * p - 1.5, y, 2.4, h); glow(c, x + w * p, y + h / 2, 20, TEAL, 0.7); }
          packet([x + w / 2, y + h], cards[i], seg(u, b, b + 0.9), TEAL);
        });
        // results count up to the figures in the screenshot
        const n = u < 1.6 ? 1 : out3(seg(u, 5.2, 8));
        [[187, 29, 911, 0, "45,245,235", "ms"], [366, 59, 224.2, 1, "60,235,140"], [570, 40, 442, 0, "255,195,60"], [770, 36, 100, 0, "185,120,255"]].forEach(([x, w, v, d, ink]) => {
          c.fillStyle = "#031620"; c.fillRect(x - 1, 528, w, 19); c.save(); c.font = `700 18px ${SANS}`; c.fontStretch = "expanded"; const s = (v * n).toFixed(d);
          c.fillStyle = rgba(ink, 1); c.textAlign = "right"; c.textBaseline = "alphabetic"; c.fillText(s, x + w - 2.5, 545, w - 2); c.restore();
          if (n > 0 && n < 1) glow(c, x + w / 2, 538, 40, ink, 0.4);
        });
      },
    },

    // someone is always searching
    prompts: {
      loop: 12.8, still: 2, cam: [[0, ...WIDE], [3, 500, 390, 1.46], [8.6, 510, 400, 1.5], [12.8, ...WIDE]],
      words: ["code review checklist", "logo for a coffee shop", "study plan for DSA", "cold email that gets replies"],
      draw(c, t, u) {
        // the nebula drifts
        [[110, 110, 210, "88,70,255"], [890, 120, 240, "30,120,255"], [930, 330, 190, "50,110,230"], [60, 320, 160, "90,50,220"]].forEach(([x, y, r, ink], i) => glow(c, x + Math.sin(t * 0.5 + i * 2) * 60, y + Math.cos(t * 0.42 + i) * 42, r * (1 + 0.16 * Math.sin(t * 0.7 + i)), ink, 0.34));
        for (let i = 0; i < 24; i++) { const x = 235 + ((i * 61) % 560), y = ((t * (110 + rnd(i) * 150) + rnd(i + 3) * 800) % 800) - 120, g = c.createLinearGradient(0, y, 0, y + 70); g.addColorStop(0, "rgba(150,190,255,0)"); g.addColorStop(1, rgba("170,205,255", 0.42 * (1 - seg(y, 60, 180)))); c.fillStyle = g; c.fillRect(x, y, 1.2, 70); }
        // typing in the search box
        const v = u % 3.2, word = this.words[Math.floor(u / 3.2) % 4], n = Math.floor(seg(v, 0.15, 1.5) * word.length), ask = during(v, 1.8, 3.1, 0.25);
        c.fillStyle = "#070a15"; c.fillRect(290, 410, 150, 22); c.fillRect(638, 411, 22, 20);
        c.letterSpacing = "0.35px"; say(c, word.slice(0, n), 292.5, 425, `400 12.4px ${SANS}`, "#eef1ff"); const w = c.measureText(word.slice(0, n)).width; c.letterSpacing = "0px"; if (v < 1.6 || wave(t, 8) > 0.5) { c.fillStyle = "#7aa2ff"; c.fillRect(294 + w, 413, 1.6, 15); }
        if (ask > 0) { pen(c, "255,255,255", 0.9 * ask, 1.6); box(c, 661, 403, 76, 36, 11); c.stroke(); glow(c, 699, 421, 70, "150,120,255", 0.6 * ask); } sheen(c, 662.5, 404, 73.5, 34, 10, seg(v, 1.8, 2.5), 0.75);
        // light runs round the search box and under the notice
        const edge = (t * 0.28) % 1, ex = lerp(270, 730, edge); let g = c.createLinearGradient(ex - 80, 0, ex + 80, 0); g.addColorStop(0, "rgba(90,130,255,0)"); g.addColorStop(0.5, "#8fb0ff"); g.addColorStop(1, "rgba(255,150,80,0)");
        c.save(); box(c, 257, 398.5, 485, 45, 14); c.strokeStyle = g; c.lineWidth = 1.8; c.stroke(); c.restore();
        const nx = lerp(420, 580, wave(t, 1.3)); g = c.createLinearGradient(nx - 45, 0, nx + 45, 0); g.addColorStop(0, "rgba(255,140,70,0)"); g.addColorStop(0.5, "#ffb27a"); g.addColorStop(1, "rgba(110,150,255,0)"); c.fillStyle = g; c.fillRect(nx - 45, 147, 90, 1.8);
        glow(c, 622, 469.5, 11, "60,220,120", 0.9 * wave(t, 3.4));
      },
    },

    // the study's method: rows arrive mixed, and each client lands whole on one side of the split
    search: {
      loop: 14, still: 8, cam: [[0, ...WIDE], [2.6, 420, 220, 1.22], [5.6, 640, 270, 1.28], [9.6, 660, 290, 1.28], [11.6, 520, 420, 1.2], [14, ...WIDE]],
      clients: [["49,83,209", 805, 175], ["14,148,136", 868, 215], ["217,119,6", 925, 165], ["124,58,237", 838, 268], ["219,39,119", 832, 432], ["71,85,105", 905, 450]],
      draw(c, t, u, s) {
        // marker over the finding
        const mark = (x, y, w, h, p) => { if (p <= 0) return; c.save(); box(c, x, y, w * p, h, 3); c.clip(); s.shot(c); c.globalCompositeOperation = "multiply"; c.fillStyle = "#ffe07a"; c.fillRect(x, y, w, h); c.restore(); };
        const off = 1 - seg(u, 13, 13.6); c.globalAlpha = off; mark(251, 91, 243, 27, io3(seg(u, 1, 2.2))); mark(251, 125, 402, 29, io3(seg(u, 2.2, 3.6))); c.globalAlpha = 1;
        // the two sides
        const show = seg(u, 3.2, 4) * off;
        [["Train", 770, 118, 196, 210], ["Test", 770, 384, 196, 112]].forEach(([name, x, y, w, h]) => { box(c, x, y, w, h, 8); c.fillStyle = rgba("255,255,255", 0.75 * show); c.fill(); pen(c, "49,83,209", 0.5 * show, 1.4); c.setLineDash([5, 4]); c.stroke(); c.setLineDash([]); say(c, name, x + 10, y - 7, `600 14px ${SANS}`, rgba("30,41,79", show)); });
        for (let i = 0; i < 150; i++) {
          const [ink, tx, ty] = this.clients[i % 6], hx = 28 + rnd(i) * 190, hy = (rnd(i + 400) * 660 + t * (14 + rnd(i + 9) * 16)) % 660 - 15; // rows drifting in, mixed
          const p = io3(seg(u, 4 + rnd(i + 77) * 2.2, 6 + rnd(i + 77) * 2.6)) * (1 - io3(seg(u, 12.2, 13.6))), a = rnd(i + 55) * TAU + t * 0.5, r = Math.sqrt(rnd(i + 88)) * 25;
          const x = lerp(hx, tx + Math.cos(a) * r, p), y = lerp(hy, ty + Math.sin(a) * r, p) - Math.sin(p * Math.PI) * 60;
          c.fillStyle = rgba(ink, x > 245 && x < 755 ? 0.3 : 0.85); dot(c, x, y, 2.7);
        }
        // rows analysed: counts up to the figure in the report
        const n = u < 0.6 ? 0 : Math.round(2414248 * io3(seg(u, 0.6, 5))); c.fillStyle = "#f6f8fa"; c.fillRect(672, 294, 56, 13); say(c, n.toLocaleString("en-US"), 673.5, 303.8, `400 8.9px ${MONO}`, "#4b5563");
        if (u > 0.6 && u < 5.2) { c.fillStyle = "rgba(49,83,209,.9)"; c.fillRect(673.5, 308, 49 * seg(u, 0.6, 5), 1.6); }
      },
    },

    // the paused hero film plays: 15 seconds, 60 frames a second, five chapters
    film: {
      loop: 15, still: 9, cam: [[0, ...WIDE], [4, 640, 280, 1.42], [9, 660, 300, 1.46], [12, 480, 470, 1.3], [15, ...WIDE]],
      draw(c, t, u, s) {
        const GOLD = "240,200,120", CX = 676, CY = 287, R = 188, n = s.lite ? 420 : 760, tilt = 0.42, turn = t * 0.34, breathe = 1 + 0.025 * Math.sin(t * 1.1);
        glow(c, CX, CY, 250, "190,140,60", 0.16 + 0.1 * wave(t, 1.1));
        for (let i = 0; i < n; i++) { // a turning sphere of sparks
          const y0 = 1 - (2 * (i + 0.5)) / n, r0 = Math.sqrt(1 - y0 * y0), a = i * 2.39996 + turn, x = Math.cos(a) * r0, z = Math.sin(a) * r0, y = y0 * Math.cos(tilt) - z * Math.sin(tilt), d = y0 * Math.sin(tilt) + z * Math.cos(tilt), k = R * breathe * (1 + 0.05 * Math.sin(i * 1.7 + t * 2));
          c.fillStyle = rgba(i % 5 ? GOLD : "255,240,205", (0.22 + 0.6 * (d + 1) / 2) * (0.55 + 0.45 * Math.sin(i + t * 3))); const q = 0.9 + (d + 1) * 0.75; c.fillRect(CX + x * k, CY + y * k, q, q);
        }
        comet(c, CX, CY, R, t * 0.8, 1.9, "255,226,160", 2.4); comet(c, CX, CY, R, t * 0.8 + Math.PI, 1.2, GOLD, 1.6); glow(c, CX + Math.cos(t * 0.8) * R, CY + Math.sin(t * 0.8) * R, 24, "255,235,190", 1);
        const fy = 275 + Math.sin(t * 0.6) * 5, f = c.createLinearGradient(360, 0, W, 0); f.addColorStop(0, "rgba(240,190,100,0)"); f.addColorStop(0.55, rgba("250,205,125", 0.2 + 0.2 * wave(t, 1.7))); f.addColorStop(1, "rgba(240,190,100,0)"); c.fillStyle = f; c.fillRect(360, fy - 1.4, W - 360, 2.8);
        // timeline and timecode
        c.fillStyle = "#060606"; c.fillRect(150, 603, 772, 11); pen(c, "120,108,84", 0.5, 1.2); line(c, 156.8, 608, 840, 608);
        const x = lerp(156.8, 840, u / 15); pen(c, "226,190,120", 1, 1.6); line(c, 156.8, 608, x, 608);
        [156.8, 254.8, 428.7, 612, 767].forEach((d) => { const hit = clamp(1 - Math.abs(x - d) / 20, 0, 1); c.fillStyle = x >= d ? "#efcf8f" : "#6d6350"; dot(c, d, 608, 2.2 + hit * 2); glow(c, d, 608, 18, GOLD, hit); }); glow(c, x, 608, 15, "255,235,190", 1); c.fillStyle = "#fff3d6"; dot(c, x, 608, 2.5);
        const two = (v) => String(Math.floor(v)).padStart(2, "0"); [...`00:00:${two(u)}:${two((u % 1) * 60)}`].forEach((ch, i) => say(c, ch, 864 + i * 5.25, 611.2, `600 8.4px ${SANS}`, "#b8b0a0", "center"));
        sheen(c, 80.5, 497.5, 165, 37, 18, (t * 0.3) % 1.6, 0.6);
      },
    },
  };

  /* ---------- Camera ----------
     Eases between a scene's stops and always drifts a little, so no box ever sits still. */
  const DRIFT = { loop: 18, cam: [[0, ...WIDE], [6, 380, 250, 1.24], [12, 620, 360, 1.24], [18, ...WIDE]] };
  function aim(el, scene, t, small) {
    const u = t % scene.loop, i = scene.cam.findIndex((k, j) => scene.cam[j + 1] && u < scene.cam[j + 1][0]);
    const a = scene.cam[i], b = scene.cam[i + 1], p = (1 - Math.cos(Math.PI * seg(u, a[0], b[0]))) / 2;
    const z = 1 + (lerp(a[3], b[3], p) - 1) * (small ? 1.6 : 1) + 0.018 * (1 + Math.sin(t * 0.43)), x = lerp(a[1], b[1], p) + 15 * Math.sin(t * 0.5), y = lerp(a[2], b[2], p) + 10 * Math.cos(t * 0.38);
    const tx = clamp(W / 2 - x * z, W - W * z, 0), ty = clamp(H / 2 - y * z, H - H * z, 0); // never past the edge of the picture
    el.style.transform = `translate3d(${(tx / 10).toFixed(3)}%, ${(ty / 6.25).toFixed(3)}%, 0) scale(${z.toFixed(4)})`;
  }

  /* ---------- Runner ---------- */
  RPMotion.projects = function ({ lite, still }) {
    const GAP = 1000 / 31; // canvases at 30 fps, the camera at full rate
    const boxes = Array.from(document.querySelectorAll(".feat-cam"), (cam) => {
      const scene = SCENES[cam.dataset.scene] || DRIFT, img = cam.querySelector("img"), canvas = cam.querySelector("canvas");
      const shot = (c) => { // the screenshot as CSS shows it: cover, from the top
        const k = Math.max(W / img.naturalWidth, H / img.naturalHeight), w = img.naturalWidth * k; c.drawImage(img, (W - w) / 2, 0, w, img.naturalHeight * k);
      };
      return { cam, scene, img, canvas, tools: { shot, lite }, t: 0, drawn: -1e9, on: false, width: 0 };
    });
    const loaded = (b) => !b.img || (b.img.complete && b.img.naturalWidth > 0);
    function draw(b, t) {
      if (!b.scene.draw || !loaded(b)) return;
      const dpr = Math.min(devicePixelRatio || 1, lite ? 1.5 : 2), w = Math.round(Math.min(b.width * dpr * 1.25, lite ? 800 : 1400));
      if (!w) return;
      if (b.canvas.width !== w) { b.canvas.width = w; b.canvas.height = Math.round((w * H) / W); b.ctx = b.canvas.getContext("2d"); }
      b.ctx.setTransform(w / W, 0, 0, w / W, 0, 0);
      b.ctx.clearRect(0, 0, W, H);
      b.ctx.save(); b.scene.draw(b.ctx, t, t % b.scene.loop, b.tools); b.ctx.restore();
    }
    const size = new ResizeObserver((list) => list.forEach((en) => {
      const b = boxes.find((x) => x.cam === en.target); b.width = en.contentRect.width;
      if (still) draw(b, b.scene.still || 0);
    }));
    boxes.forEach((b) => size.observe(b.cam));
    if (still) { boxes.forEach((b) => b.img && b.img.addEventListener("load", () => draw(b, b.scene.still || 0))); return; }

    let raf = 0, last = 0;
    function tick(now) {
      const dt = Math.min(0.1, (now - last) / 1000); last = now; raf = 0;
      let live = false;
      for (const b of boxes) {
        if (!b.on) continue;
        live = true; b.t += dt; aim(b.cam, b.scene, b.t, b.width < 480);
        if (now - b.drawn >= GAP) { b.drawn = now; draw(b, b.t); }
      }
      if (live) raf = requestAnimationFrame(tick);
    }
    const seen = new IntersectionObserver((list) => {
      list.forEach((en) => { const b = boxes.find((x) => x.cam.parentElement === en.target); b.on = en.isIntersecting; b.cam.classList.toggle("is-live", b.on); });
      if (!raf && boxes.some((b) => b.on)) { last = performance.now(); raf = requestAnimationFrame(tick); }
    });
    boxes.forEach((b) => { aim(b.cam, b.scene, 0); seen.observe(b.cam.parentElement); });
  };
})();
