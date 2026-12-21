/* ==========================================================================
   Rahul Penugonda — Portfolio interactions
   (the opening, hero terrain and title sequence live in motion.js)
   ========================================================================== */
(function () {
  "use strict";

  const D = window.PORTFOLIO;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const root = document.documentElement;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const LITE = root.dataset.perf === "lite"; // phones & low-power devices (decided in <head>)
  const isSmall = () => innerWidth < 720;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    sget(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    sset(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} },
  };

  /* ------------------------------------------------------------------------
     Icons
     ------------------------------------------------------------------------ */
  const FILLED = {
    github: '<path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.1.79-.25.79-.56v-2c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/>',
    linkedin: '<path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0Z"/>',
  };
  const STROKE = {
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    brain: '<path d="M9 4a3 3 0 0 0-3 3v.2A3 3 0 0 0 4 10a3 3 0 0 0 1 2.2A3 3 0 0 0 6 17a3 3 0 0 0 3 3 3 3 0 0 0 3-3V7a3 3 0 0 0-3-3Z"/><path d="M15 4a3 3 0 0 1 3 3v.2a3 3 0 0 1 2 2.8 3 3 0 0 1-1 2.2 3 3 0 0 1-1 4.8 3 3 0 0 1-3 3 3 3 0 0 1-3-3"/><path d="M12 7a3 3 0 0 1 3-3"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-4"/>',
    chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    code: '<path d="m8 8-5 4 5 4M16 8l5 4-5 4M14 4l-4 16"/>',
    cloud: '<path d="M7 18a5 5 0 1 1 .9-9.9A6 6 0 0 1 19 9.5 4.5 4.5 0 0 1 17.5 18H7Z"/>',
    terminal: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="m7 9 3 3-3 3M13 15h4"/>',
    network: '<rect x="9" y="2.5" width="6" height="5" rx="1"/><rect x="2.5" y="16.5" width="6" height="5" rx="1"/><rect x="15.5" y="16.5" width="6" height="5" rx="1"/><path d="M12 7.5v4.5M5.5 16.5V14h13v2.5"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5Z"/><path d="M4 19a2 2 0 0 1 2-2h13"/>',
    fork: '<circle cx="6" cy="5" r="2"/><circle cx="18" cy="5" r="2"/><circle cx="12" cy="19" r="2"/><path d="M6 7v1a3 3 0 0 0 3 3h6a3 3 0 0 0 3-3V7M12 11v6"/>',
    robot: '<rect x="4.5" y="8" width="15" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9.5 16.5h5M2 12v3M22 12v3"/><circle cx="12" cy="3" r="1"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  };
  function icon(name, cls = "") {
    if (FILLED[name]) return `<svg viewBox="0 0 24 24" class="${cls}" fill="currentColor" aria-hidden="true">${FILLED[name]}</svg>`;
    return `<svg viewBox="0 0 24 24" class="${cls}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${STROKE[name] || ""}</svg>`;
  }

  function hydrateIcons(scope = document) {
    $$("[data-icon]", scope).forEach((el) => { el.innerHTML = icon(el.dataset.icon); });
    $$("[data-social]", scope).forEach((el) => {
      el.innerHTML = [
        ["github", D.links.github, "GitHub"],
        ["linkedin", D.links.linkedin, "LinkedIn"],
        ["mail", "mailto:" + D.links.email, "Email"],
      ].map(([ic, href, label]) =>
        `<a class="icon-btn" href="${href}" ${href.startsWith("http") ? 'target="_blank" rel="noopener"' : ""} aria-label="${label}">${icon(ic)}</a>`
      ).join("");
    });
  }

  /* ------------------------------------------------------------------------
     Smooth scroll (Lenis)
     ------------------------------------------------------------------------ */
  let lenis = null;
  function initSmoothScroll() {
    // phones already scroll natively and smoothly; JS-driven scrolling only adds latency there
    if (window.Lenis && !reduceMotion && !LITE) {
      lenis = new window.Lenis({
        duration: 1.05,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
      });
      const raf = (time) => { lenis.raf(time); requestAnimationFrame(raf); };
      requestAnimationFrame(raf);
    }
  }
  const lockScroll = (on) => {
    if (lenis) on ? lenis.stop() : lenis.start();
    document.body.style.overflow = on ? "hidden" : "";
  };
  function scrollToTarget(target, instant = false) {
    if (lenis && !instant) return lenis.scrollTo(target, { offset: target === 0 ? 0 : -60, duration: 1.2 });
    const top = target === 0 ? 0 : target.getBoundingClientRect().top + scrollY - 60;
    scrollTo({ top, behavior: instant || reduceMotion ? "instant" : "smooth" });
  }

  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute("href");
    if (id.length < 2) return;
    const target = id === "#home" ? 0 : $(id);
    if (target === null) return;
    e.preventDefault();
    closeMenu();
    scrollToTarget(target);
    history.replaceState(null, "", id === "#home" ? location.pathname : id);
  });

  /* ------------------------------------------------------------------------
     Opening
     Full once per browser session, short on later visits to the top of the
     page. Skipped for deep links, reloads further down, and reduced motion.
     ------------------------------------------------------------------------ */
  const body = document.body;
  function openPage() {
    const deepLink = location.hash.length > 1 && location.hash !== "#home" && $(location.hash);
    const midPage = scrollY > 40 || +(store.sget("rp-y") || 0) > 40;
    addEventListener("pagehide", () => store.sset("rp-y", Math.round(scrollY)));
    if (reduceMotion || deepLink || midPage) {
      body.classList.remove("is-booting");
      if (deepLink) {
        const jump = () => scrollToTarget(deepLink, true);
        jump();
        // late fonts can move the section; correct once, unless the visitor has scrolled on
        const y = scrollY;
        addEventListener("load", () => { if (Math.abs(scrollY - y) < 4) jump(); }, { once: true });
      }
      return;
    }
    playOpening(store.sget("rp-booted") !== "1");
  }
  function playOpening(full) {
    body.classList.add("is-booting");
    if (lenis) lenis.stop();
    RPMotion.playOpening({
      full,
      lite: LITE,
      onLand() { // the name has left for the hero; bring the rest of the page in with it
        body.classList.add("is-landing");
        body.classList.remove("is-booting");
      },
      onDone() {
        store.sset("rp-booted", "1");
        body.classList.remove("is-landing");
        if (lenis) lenis.start();
      },
    });
  }
  $("#replayIntro").addEventListener("click", () => {
    if (reduceMotion) return scrollToTarget(0);
    scrollToTarget(0, true);
    // let the nav and hero settle at the top before measuring them
    requestAnimationFrame(() => requestAnimationFrame(() => playOpening(true)));
  });

  /* ------------------------------------------------------------------------
     Theme
     ------------------------------------------------------------------------ */
  let terrain = null;
  function applyTheme(t) {
    root.dataset.theme = t;
    store.set("rp-theme", t);
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = t === "light" ? "#ecf2f1" : "#0a171b";
    if (terrain) terrain.repaint();
  }
  function toggleTheme() {
    const next = root.dataset.theme === "light" ? "dark" : "light";
    if (!document.startViewTransition || reduceMotion || LITE) return applyTheme(next);
    const r = $("#themeToggle").getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const vt = document.startViewTransition(() => applyTheme(next));
    vt.ready.then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
        { duration: 650, easing: "cubic-bezier(.65,0,.35,1)", pseudoElement: "::view-transition-new(root)" }
      );
    }).catch(() => {});
  }
  $("#themeToggle").addEventListener("click", toggleTheme);
  addEventListener("keydown", (e) => {
    if (!/^t$/i.test(e.key) || e.ctrlKey || e.metaKey || e.altKey || /input|textarea/i.test(e.target.tagName)) return;
    if (!body.classList.contains("is-booting") && !body.classList.contains("is-landing")) toggleTheme();
  });

  /* ------------------------------------------------------------------------
     Navigation, mobile menu, scroll-driven UI
     ------------------------------------------------------------------------ */
  const nav = $("#nav");
  const menuBtn = $("#menuToggle");
  function closeMenu() {
    if (!body.classList.contains("menu-open")) return;
    body.classList.remove("menu-open");
    menuBtn.setAttribute("aria-expanded", "false");
    menuBtn.setAttribute("aria-label", "Open menu");
    $("#mobileMenu").setAttribute("aria-hidden", "true");
    lockScroll(false);
  }
  menuBtn.addEventListener("click", () => {
    if (body.classList.contains("menu-open")) return closeMenu();
    body.classList.add("menu-open");
    menuBtn.setAttribute("aria-expanded", "true");
    menuBtn.setAttribute("aria-label", "Close menu");
    $("#mobileMenu").setAttribute("aria-hidden", "false");
    lockScroll(true);
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });
  matchMedia("(min-width: 1081px)").addEventListener("change", closeMenu);

  function initNavSpy() {
    const links = $$(".nav-links a");
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) links.forEach((a) => a.classList.toggle("is-active", a.getAttribute("href") === "#" + en.target.id));
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    $$("main section[id]").forEach((s) => io.observe(s));
  }

  function initScrollUI() {
    const bar = $(".scroll-progress span");
    let lastY = scrollY, ticking = false;
    function update() {
      ticking = false;
      const y = scrollY, max = root.scrollHeight - innerHeight;
      bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
      nav.classList.toggle("is-scrolled", y > 30);
      nav.classList.toggle("is-hidden", y > lastY && y > innerHeight * 0.8 && !body.classList.contains("menu-open"));
      lastY = y;
    }
    addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  }

  /* ------------------------------------------------------------------------
     Section headings rise word by word, once
     ------------------------------------------------------------------------ */
  function splitWords(el) {
    let i = 0;
    const wrap = (node) => {
      const w = document.createElement("span");
      w.className = "w";
      const inner = document.createElement("span");
      inner.style.setProperty("--i", i++);
      inner.appendChild(node);
      w.appendChild(inner);
      return w;
    };
    Array.from(el.childNodes).forEach((node) => {
      if (node.nodeType === 3) {
        const frag = document.createDocumentFragment();
        node.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) frag.appendChild(document.createTextNode(" "));
          else frag.appendChild(wrap(document.createTextNode(part)));
        });
        el.replaceChild(frag, node);
      } else if (node.nodeType === 1) {
        el.replaceChild(wrap(node.cloneNode(true)), node);
      }
    });
  }

  function initHeadings() {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); } });
    });
    $$("[data-split]").forEach((el) => { splitWords(el); io.observe(el); });
  }

  /* ------------------------------------------------------------------------
     Hero: "I build …" line and the skill caption under the photo
     ------------------------------------------------------------------------ */
  // stacks the items in one spot and shows them in turn, only while visible
  function cycle(host, items, ms) {
    host.innerHTML = items.map((h) => `<span>${h}</span>`).join("");
    const els = Array.from(host.children);
    let i = 0, visible = true;
    els[0].classList.add("is-on");
    if (reduceMotion || els.length < 2) return;
    new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(host);
    setInterval(() => {
      if (!visible || document.hidden) return;
      const prev = els[i];
      i = (i + 1) % els.length;
      els.forEach((el) => el.classList.remove("is-out"));
      prev.classList.replace("is-on", "is-out");
      els[i].classList.add("is-on");
    }, ms);
  }
  function initHero() {
    cycle($("#rotator"), [
      "intelligent vision systems.",
      "LLM-powered web apps.",
      "robots that see and decide.",
      "secure, cloud-ready software.",
      "embedded IoT security rigs.",
    ], 3000);
    const [a, b] = D.heroChips;
    const sets = a.flatMap((s, i) => (b[i] ? [s, b[i]] : [s]));
    cycle($("#focus"), sets.map((s) => `<b>${esc(s.label)}</b>${s.skills.map(esc).join(", ")}`), 3400);
  }

  /* ------------------------------------------------------------------------
     Projects: the first three lead, the rest form an index
     ------------------------------------------------------------------------ */
  const DRONE_VISUAL = `<div class="vis vis-drone" role="img" aria-label="Illustration of a drone scanning a crop field">
      <div class="field"></div><div class="beam"></div>
      <svg viewBox="0 0 90 44" aria-hidden="true">
        <path d="M14 13 36 22M76 13 54 22M36 20h18l-3 10H39zM40 30l-5 9M50 30l5 9M30 39h10M50 39h10M14 13v-3M76 13v-3"/>
        <ellipse cx="14" cy="9" rx="13" ry="2.4"/><ellipse cx="76" cy="9" rx="13" ry="2.4"/>
        <circle cx="45" cy="33" r="2.6" fill="#f4b352" stroke="none"/></svg>
      <p>Ten-class leaf scan, simulated in Webots</p>
    </div>`;
  function renderFeatured() {
    const ext = 'target="_blank" rel="noopener"';
    $("#featured").innerHTML = D.featured.map((p, i) => {
      const lead = i < 3;
      return `
      <article class="feat ${lead ? "feat-lead" : ""}">
        <div class="feat-media">${p.img ? `<img src="${p.img}" alt="${esc(p.title)} screenshot" loading="lazy" decoding="async" />` : DRONE_VISUAL}</div>
        <div class="feat-body">
          <p class="feat-kicker">${esc(p.kicker.split(" · ").join(", "))}</p>
          <h3 class="feat-title">${esc(p.title)}</h3>
          <p class="feat-desc">${esc(p.desc)}</p>
          <dl class="feat-metrics">${p.metrics.map(([v, l]) => `<div><dt>${esc(l)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
          <p class="feat-tags">${p.tags.map(esc).join(", ")}</p>
          <div class="feat-links">
            ${p.live ? `<a class="btn btn-sm ${lead ? "btn-primary" : "btn-quiet"}" href="${p.live}" ${ext}>Live demo</a>` : ""}
            ${p.private
              ? `<span class="feat-private" title="The source code is in a private repository">${icon("lock", "ic")}Private repository</span>`
              : `<a class="btn btn-sm btn-quiet" href="https://github.com/${D.github}/${p.repo}" ${ext}>${icon("github", "ic")}Source code</a>`}
          </div>
        </div>
      </article>`;
    }).join("");
  }

  /* ------------------------------------------------------------------------
     Repositories
     ------------------------------------------------------------------------ */
  const CAT_ICON = { ai: "brain", vision: "robot", web: "code", systems: "terminal", learn: "book", fork: "fork" };
  const fmtDate = (d) => { const t = new Date(d); return isNaN(t) ? "" : t.toLocaleDateString("en-US", { month: "short", year: "numeric" }); };
  const prettify = (name) => name.replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim().replace(/\b\w/g, (c) => c.toUpperCase());

  let repos = D.repos.slice();
  let repoFilter = "all";
  let repoQuery = "";
  let repoExpanded = false;

  function guessCat(r) {
    if (r.fork) return "fork";
    const l = (r.language || "").toLowerCase();
    if (/python|jupyter/.test(l)) return "ai";
    if (/html|javascript|typescript|css/.test(l)) return "web";
    return "systems";
  }

  function repoRow(r) {
    const lang = r.lang || "Docs";
    const search = [r.name, r.title, r.desc, lang, (r.tags || []).join(" "), D.repoCats[r.cat]].join(" ").toLowerCase();
    const ext = 'target="_blank" rel="noopener"';
    return `
      <li class="repo" data-cat="${r.cat}" data-search="${esc(search)}">
        <span class="repo-thumb">${r.img ? `<img src="${r.img}" alt="" loading="lazy" decoding="async" />` : icon(CAT_ICON[r.cat] || "code")}</span>
        <div>
          <h3>${esc(r.title)}${r.fork ? "<small>Fork</small>" : ""}${r.stars ? `<small>${r.stars} ${r.stars === 1 ? "star" : "stars"}</small>` : ""}</h3>
          <p class="repo-desc">${esc(r.desc)}</p>
        </div>
        <p class="repo-meta" style="margin:0">${esc(lang)}<small>${fmtDate(r.updated)}</small></p>
        <div class="repo-links">
          ${r.live ? `<a class="link" href="${esc(r.live)}" ${ext} aria-label="Open ${esc(r.title)} live">Live</a>` : ""}
          ${r.private
            ? `<span title="The source code is in a private repository">${icon("lock", "ic")}Private</span>`
            : `<a class="link" href="https://github.com/${D.github}/${r.name}" ${ext} aria-label="View ${esc(r.title)} on GitHub">Code</a>`}
        </div>
      </li>`;
  }

  const chips = (opts, active) => opts.map(([k, label, n]) =>
    `<button class="chip-btn ${k === active ? "is-active" : ""}" type="button" aria-pressed="${k === active}" data-filter="${k}">${esc(label)} <small>${n}</small></button>`
  ).join("");
  const pickChip = (host, b) => $$(".chip-btn", host).forEach((c) => { c.classList.toggle("is-active", c === b); c.setAttribute("aria-pressed", c === b); });
  const countBy = (list) => list.reduce((m, x) => ((m[x.cat] = (m[x.cat] || 0) + 1), m), {});

  function renderRepos() {
    // written up in data.js first, then ones found on GitHub, then forks; newest first in each
    const rank = (r) => (r.fork ? 2 : r.auto ? 1 : 0);
    repos.sort((a, b) => rank(a) - rank(b) || (b.updated || "").localeCompare(a.updated || ""));
    $("#repoGrid").innerHTML = repos.map(repoRow).join("");
    const counts = countBy(repos);
    $("#repoFilters").innerHTML = chips([["all", "All", repos.length], ...Object.keys(D.repoCats).filter((k) => counts[k]).map((k) => [k, D.repoCats[k], counts[k]])], repoFilter);
    applyRepoFilter();
    // the counters say "public", so private projects listed here don't count
    const n = repos.filter((r) => !r.private).length;
    $$("[data-repo-count]").forEach((el) => { el.textContent = n; });
  }

  function applyRepoFilter() {
    const limit = isSmall() ? 6 : 8;
    const filtering = repoFilter !== "all" || repoQuery;
    let matched = 0;
    $$("#repoGrid .repo").forEach((row) => {
      const match = (repoFilter === "all" || row.dataset.cat === repoFilter) && (!repoQuery || row.dataset.search.includes(repoQuery));
      if (match) matched++;
      row.hidden = !(match && (filtering || repoExpanded || matched <= limit));
    });
    $("#repoEmpty").hidden = matched > 0;
    const more = $("#repoMore");
    more.hidden = !!filtering || matched <= limit;
    more.textContent = repoExpanded ? "Show fewer" : `Show all ${matched} repositories`;
  }

  function initRepos() {
    renderRepos();
    $("#repoFilters").addEventListener("click", (e) => {
      const b = e.target.closest("[data-filter]");
      if (!b) return;
      repoFilter = b.dataset.filter;
      pickChip($("#repoFilters"), b);
      applyRepoFilter();
    });
    let qT;
    $("#repoSearch").addEventListener("input", (e) => {
      clearTimeout(qT);
      qT = setTimeout(() => { repoQuery = e.target.value.trim().toLowerCase(); applyRepoFilter(); }, 120);
    });
    $("#repoMore").addEventListener("click", () => {
      repoExpanded = !repoExpanded;
      applyRepoFilter();
      if (!repoExpanded) scrollToTarget($("#repos"));
    });
    fetchLiveRepos();
  }

  // Pull the live repo list so new repos appear without editing the site.
  async function fetchLiveRepos() {
    const KEY = "rp-gh-cache";
    let data = null;
    try {
      const cached = JSON.parse(store.get(KEY) || "null");
      if (cached && Date.now() - cached.t < 60 * 60 * 1000) data = cached.d;
    } catch (e) {}
    if (!data) {
      try {
        const res = await fetch(`https://api.github.com/users/${D.github}/repos?per_page=100&sort=updated`, { headers: { Accept: "application/vnd.github+json" } });
        if (!res.ok) return;
        const json = await res.json();
        data = json.map((r) => ({ name: r.name, description: r.description, language: r.language, fork: r.fork, stars: r.stargazers_count, updated: r.pushed_at || r.updated_at, homepage: r.homepage, has_pages: r.has_pages }));
        store.set(KEY, JSON.stringify({ t: Date.now(), d: data }));
      } catch (e) { return; }
    }
    if (!Array.isArray(data) || !data.length) return;
    const known = new Map(repos.map((r) => [r.name, r]));
    data.forEach((g) => {
      const r = known.get(g.name);
      if (r) {
        r.stars = g.stars;
        if (g.updated && g.updated.slice(0, 10) > (r.updated || "")) r.updated = g.updated.slice(0, 10);
      } else {
        repos.push({
          name: g.name,
          auto: true,
          title: prettify(g.name),
          desc: g.description || "New on GitHub. A write-up is coming.",
          cat: guessCat(g),
          lang: g.language,
          updated: (g.updated || "").slice(0, 10),
          fork: g.fork,
          stars: g.stars,
          tags: [],
          live: g.homepage || (g.has_pages ? `https://${D.github.toLowerCase()}.github.io/${g.name}/` : undefined),
        });
      }
    });
    renderRepos();
  }

  /* ------------------------------------------------------------------------
     Skills
     ------------------------------------------------------------------------ */
  function renderSkills() {
    $("#skillsGrid").innerHTML = D.skills.map((s) =>
      `<div><dt>${esc(s.title)}<small>${esc(s.sub)}</small></dt><dd>${s.items.map(esc).join(", ")}</dd></div>`).join("");
  }

  /* ------------------------------------------------------------------------
     Certificates & badges
     ------------------------------------------------------------------------ */
  let certFilter = "all";
  let certExpanded = false;
  const certImg = (c) => ({ thumb: `assets/img/certs/${c.file}_thumb.webp`, full: `assets/img/certs/${c.file}.webp` });
  // featured first, then the order in data.js
  const certList = () => [...D.certs.filter((c) => c.featured), ...D.certs.filter((c) => !c.featured)].filter((c) => certFilter === "all" || c.cat === certFilter);

  function renderBadges() {
    $("#badgeRow").innerHTML = D.badges.map((b, i) => `
      <button class="badge" type="button" data-badge="${i}" aria-label="View badge: ${esc(b.title)}">
        <img src="assets/img/badges/${b.file}.webp" alt="" loading="lazy" decoding="async" />
        <b>${esc(b.title)}</b><small>${esc(b.sub.split(" · ").join(", "))}</small>
      </button>`).join("");
    $("#badgeRow").addEventListener("click", (e) => {
      const b = e.target.closest("[data-badge]");
      if (!b) return;
      Lightbox.open(D.badges.map((x) => ({ src: `assets/img/badges/${x.file}.webp`, title: x.title, sub: x.sub.split(" · ").join(", "), verify: x.verify })), +b.dataset.badge, b);
    });
  }

  function renderCerts() {
    const list = certList();
    const limit = isSmall() ? 6 : 8;
    const shown = certExpanded || certFilter !== "all" ? list : list.slice(0, limit);
    $("#certGrid").innerHTML = shown.map((c, i) => `
      <button class="cert" type="button" data-cert="${i}" aria-label="View certificate: ${esc(c.title)}">
        <span class="cert-thumb"><img src="${certImg(c).thumb}" alt="" loading="lazy" decoding="async" /></span>
        <span class="cert-title">${esc(c.title)}</span>
        <small>${esc([c.issuer, c.date.replace(" · ", ", ")].filter(Boolean).join(", "))}</small>
      </button>`).join("");
    const more = $("#certMore");
    more.hidden = certFilter !== "all" || list.length <= limit;
    more.textContent = certExpanded ? "Show fewer" : `Show all ${list.length} certificates`;
  }

  function initCerts() {
    renderBadges();
    renderCerts();
    $("#certStat").textContent = D.certs.length;
    const counts = countBy(D.certs);
    $("#certFilters").innerHTML = chips([["all", "All", D.certs.length], ...Object.entries(D.certCats).map(([k, v]) => [k, v, counts[k] || 0])], certFilter);
    $("#certFilters").addEventListener("click", (e) => {
      const b = e.target.closest("[data-filter]");
      if (!b || b.dataset.filter === certFilter) return;
      certFilter = b.dataset.filter;
      pickChip($("#certFilters"), b);
      renderCerts();
    });
    $("#certMore").addEventListener("click", () => {
      certExpanded = !certExpanded;
      renderCerts();
      if (!certExpanded) scrollToTarget($("#certificates"));
    });
    $("#certGrid").addEventListener("click", (e) => {
      const b = e.target.closest("[data-cert]");
      if (!b) return;
      Lightbox.open(certList().map((c) => ({ src: certImg(c).full, title: c.title, sub: [c.issuer, c.date.replace(" · ", ", ")].filter(Boolean).join(", "), verify: c.verify })), +b.dataset.cert, b);
    });
  }

  /* ------------------------------------------------------------------------
     Lightbox
     ------------------------------------------------------------------------ */
  const Lightbox = (() => {
    const lb = $("#lightbox");
    const img = $("img", lb);
    const title = $("figcaption b", lb);
    const sub = $("figcaption span", lb);
    const verifyLink = $(".lb-verify", lb);
    let items = [], idx = 0, opener = null;

    function show(i) {
      idx = (i + items.length) % items.length;
      const it = items[idx];
      img.style.opacity = "0";
      const pre = new Image();
      pre.onload = pre.onerror = () => { img.src = it.src; img.alt = it.title; img.style.opacity = "1"; };
      pre.src = it.src;
      title.textContent = it.title;
      sub.textContent = `${it.sub} (${idx + 1} of ${items.length})`;
      verifyLink.hidden = !it.verify;
      if (it.verify) verifyLink.href = it.verify;
      $$(".lb-nav", lb).forEach((b) => (b.hidden = items.length < 2));
    }
    function open(list, i, from) {
      items = list; opener = from;
      lb.hidden = false;
      requestAnimationFrame(() => lb.classList.add("is-open"));
      show(i);
      lockScroll(true);
      $(".lb-close", lb).focus({ preventScroll: true });
    }
    function close() {
      lb.classList.remove("is-open");
      setTimeout(() => { lb.hidden = true; img.removeAttribute("src"); }, 350);
      lockScroll(false);
      if (opener) opener.focus({ preventScroll: true });
    }
    $(".lb-close", lb).addEventListener("click", close);
    $(".lb-nav.prev", lb).addEventListener("click", () => show(idx - 1));
    $(".lb-nav.next", lb).addEventListener("click", () => show(idx + 1));
    lb.addEventListener("click", (e) => { if (e.target === lb) close(); });
    addEventListener("keydown", (e) => {
      if (lb.hidden) return;
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft") show(idx - 1);
      else if (e.key === "ArrowRight") show(idx + 1);
      else if (e.key === "Tab") {
        const f = $$("button:not([hidden]), a:not([hidden])", lb);
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    let sx = 0, sy = 0;
    lb.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    lb.addEventListener("touchend", (e) => {
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) show(idx + (dx < 0 ? 1 : -1));
      else if (dy > 90) close();
    }, { passive: true });
    return { open };
  })();

  /* ------------------------------------------------------------------------
     Misc
     ------------------------------------------------------------------------ */
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("is-show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("is-show"), 2200);
  }
  $("#copyEmail").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(D.links.email); toast("Email copied"); }
    catch (e) { toast(D.links.email); }
  });
  $("#year").textContent = new Date().getFullYear();

  /* ------------------------------------------------------------------------
     Start
     ------------------------------------------------------------------------ */
  hydrateIcons();
  renderFeatured();
  renderSkills();
  initRepos();
  initCerts();
  initHero();
  initSmoothScroll();
  initHeadings();
  initNavSpy();
  initScrollUI();
  terrain = RPMotion.heroTerrain({ lite: LITE, still: reduceMotion });
  RPMotion.titleSequence({ lite: LITE, still: reduceMotion });
  openPage();
})();
