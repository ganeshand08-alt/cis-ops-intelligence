/* ═══════════════════════════════════════════════════════════
   SHARED ENGINE — identical across all four style mockups.
   Everything here is style-agnostic: routing, motion primitives,
   number animation, icon set. Each mockup supplies only its own
   CSS and its own render() functions.

   This split IS the design-system argument: swap the skin, keep
   the behaviour. Motion tokens below become the real tokens.
   ═══════════════════════════════════════════════════════════ */

const D  = window.CIS_DATA;
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (t, c, h) => { const n = document.createElement(t); if (c) n.className = c; if (h != null) n.innerHTML = h; return n; };
const nf = n => n.toLocaleString('en-US');
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ── Motion tokens (mirrored in CSS custom props per style) ── */
const M = {
  fast: 220, base: 520, slow: 900,
  out:    'cubic-bezier(.16,1,.3,1)',      // decelerate — entrances
  spring: 'cubic-bezier(.34,1.56,.64,1)',  // overshoot — playful pops
  io:     'cubic-bezier(.65,0,.35,1)',     // in-out — exits & ambience
  stagger: 55,
};

/* ── Icon set (24px, currentColor stroke) ── */
const ICONS = {
  server:'<path d="M3 5h18v6H3zM3 13h18v6H3z"/><circle cx="7" cy="8" r=".7" fill="currentColor"/><circle cx="7" cy="16" r=".7" fill="currentColor"/>',
  database:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  network:'<circle cx="12" cy="5" r="2.4"/><circle cx="5" cy="18" r="2.4"/><circle cx="19" cy="18" r="2.4"/><path d="M12 7.4v4.2M12 11.6 6.4 16M12 11.6 17.6 16"/>',
  key:'<circle cx="8" cy="12" r="3.6"/><path d="M11.6 12H21M18 12v3.4M15 12v2.4"/>',
  terminal:'<rect x="2.5" y="4" width="19" height="16" rx="2"/><path d="m7 9 3 3-3 3M13 15h4"/>',
  shield:'<path d="M12 2.5 20 6v6c0 4.6-3.3 8.6-8 9.5-4.7-.9-8-4.9-8-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
  archive:'<rect x="2.5" y="4" width="19" height="4.5" rx="1"/><path d="M4.5 8.5V19a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V8.5M10 13h4"/>',
  lock:'<rect x="4" y="10.5" width="16" height="10" rx="2"/><path d="M8 10.5V7a4 4 0 0 1 8 0v3.5"/>',
  badge:'<circle cx="12" cy="9" r="5.5"/><path d="m8.5 13.6-1 7.4 4.5-2.6 4.5 2.6-1-7.4"/>',
  alert:'<path d="M12 3.5 21.5 20h-19z"/><path d="M12 10v4M12 17.2v.1"/>',
  zap:'<path d="M13.5 2.5 4 14h7l-.5 7.5L20 10h-7z"/>',
  table:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10"/>',
  activity:'<path d="M2.5 12h4l3-8 5 16 3-8h4"/>',
  coin:'<circle cx="12" cy="12" r="9"/><path d="M14.5 9a2.6 2.6 0 0 0-2.5-1.5c-1.4 0-2.5.8-2.5 2s1 1.8 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2A2.6 2.6 0 0 1 9.5 15M12 6v12"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5.5-5.5 2 2-5.5z"/>',
};
const svg = (k, w = 1.7) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}"
    stroke-linecap="round" stroke-linejoin="round">${ICONS[k] || ICONS.server}</svg>`;

/* ── Hyperscaler glyphs ── */
const GLYPH = {
  aws:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10.5c0-1.4 1.1-2.5 2.6-2.5.9 0 1.7.5 2.1 1.2M4 10.5c0 1.4 1.1 2.5 2.6 2.5"/><path d="M3 17.5c3 1.8 6 2.6 9 2.6s6-.8 9-2.6"/><path d="M9.5 13V8l2.5 4 2.5-4v5M17 8c1.6 0 2.6.7 2.6 1.8s-1 1.5-2.4 1.7-2.2.6-2.2 1.4.9 1.6 2.4 1.6"/></svg>',
  azure:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m9 3 6.5 13.5L21 19H3l4.2-6h4.4L9 3z"/></svg>',
  gcp:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5 18 7v7l-6 3.5L6 14V7z"/><circle cx="12" cy="10.5" r="2.6"/></svg>',
  private:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="6" rx="1.6"/><rect x="3" y="14" width="18" height="6" rx="1.6"/><path d="M7 7h.01M7 17h.01"/></svg>',
};

/* ═══ Motion primitives ═══════════════════════════════════ */

/** Ease-out-cubic count-up. */
function countUp(node, to, dur = 1500, fmt = nf) {
  if (RM || !node) { if (node) node.textContent = fmt(to); return; }
  const t0 = performance.now();
  (function tick(t) {
    const p = Math.min(1, (t - t0) / dur);
    node.textContent = fmt(Math.round(to * (1 - Math.pow(1 - p, 3))));
    if (p < 1) requestAnimationFrame(tick);
  })(t0);
}

/** Staggered scroll reveal. Elements opt in with [data-r]. */
function reveal(root, step = M.stagger) {
  const items = $$('[data-r]', root);
  const io = new IntersectionObserver(es => {
    es.forEach(e => {
      if (!e.isIntersecting) return;
      const i = items.indexOf(e.target);
      e.target.style.transitionDelay = Math.min(i, 14) * step + 'ms';
      e.target.classList.add('in');
      io.unobserve(e.target);
      e.target.dispatchEvent(new CustomEvent('revealed'));
    });
  }, { threshold: .12, rootMargin: '0px 0px -6% 0px' });
  items.forEach(n => io.observe(n));
}

/** Split a headline on `|` into mask-and-slide lines. */
function lines(text, delay = 0, cls = 'line') {
  return text.split('|').map((l, i) =>
    `<span class="${cls}"><span style="animation-delay:${delay + i * 105}ms">${l}</span></span>`).join('');
}

/** Character-scramble text-in. */
function scramble(node, text, dur = 900) {
  if (RM) { node.textContent = text; return; }
  const chars = '▓▒░#@%&*<>/\\|=+-';
  const t0 = performance.now();
  (function tick(t) {
    const p = Math.min(1, (t - t0) / dur);
    const cut = Math.floor(text.length * p);
    node.textContent = text.slice(0, cut) + text.slice(cut).replace(/\S/g,
      () => chars[(Math.random() * chars.length) | 0]);
    if (p < 1) requestAnimationFrame(tick); else node.textContent = text;
  })(t0);
}

/** Pointer-tracked sheen — sets --mx/--my on the element. */
function trackPointer(nodes) {
  nodes.forEach(n => n.addEventListener('pointermove', e => {
    const r = n.getBoundingClientRect();
    n.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    n.style.setProperty('--my', (e.clientY - r.top) + 'px');
    n.style.setProperty('--mxp', ((e.clientX - r.left) / r.width * 100) + '%');
    n.style.setProperty('--myp', ((e.clientY - r.top) / r.height * 100) + '%');
  }));
}

/** 3D tilt on hover. */
function tilt(node, max = 8) {
  if (RM) return;
  node.addEventListener('pointermove', e => {
    const r = node.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - .5;
    const py = (e.clientY - r.top) / r.height - .5;
    node.style.transform = `perspective(900px) rotateY(${px * max}deg) rotateX(${-py * max}deg) translateZ(14px)`;
  });
  node.addEventListener('pointerleave', () => { node.style.transform = ''; });
}

/** Animate a bar/track fill after a beat. */
function fill(node, pct, delay = 200) { setTimeout(() => { if (node) node.style.width = pct + '%'; }, delay); }

/* ═══ Router ══════════════════════════════════════════════ */
/* Three views, exit-then-enter. `renderers` is [_, v1, v2, v3]. */
const S = { view: 1, hs: null, area: null };
let RENDER = [];

function initRouter(renderers) { RENDER = renderers; }

function go(n, opts = {}) {
  const cur = $('#v' + S.view), next = $('#v' + n);
  Object.assign(S, opts);
  const paint = () => {
    cur.classList.remove('out'); cur.hidden = true;
    next.hidden = false; next.scrollTop = 0;
    S.view = n; RENDER[n](); buildCrumbs();
  };
  if (RM) { paint(); return; }
  cur.classList.add('out');
  setTimeout(paint, 300);
}

/** Breadcrumb trail — the persistent "where am I" thread. */
function buildCrumbs() {
  const c = $('#crumbs'); if (!c) return;
  const parts = [{ t: 'All clouds', go: () => go(1, { hs: null, area: null }) }];
  if (S.hs) parts.push({ t: S.hs.short, go: () => go(2, { area: null }) });
  if (S.area) parts.push({ t: S.area.name, go: null });
  c.innerHTML = '';
  parts.forEach((p, i) => {
    if (i) c.appendChild(el('span', 'crumb-sep', '›'));
    const b = el('span', 'crumb crumb-enter' + (i === parts.length - 1 ? ' on' : ''), p.t);
    b.style.animationDelay = i * 70 + 'ms';
    if (p.go) b.onclick = p.go;
    c.appendChild(b);
  });
}

/* ═══ Ambient backdrops (opt-in per style) ════════════════ */

/** Twinkling starfield onto a <canvas>. */
function starfield(canvas, density = 13000, tint = '200,215,255') {
  const x = canvas.getContext('2d');
  let stars = [], w, h;
  const size = () => {
    w = canvas.width = innerWidth; h = canvas.height = innerHeight;
    stars = Array.from({ length: Math.min(160, Math.round(w * h / density)) }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      r: Math.random() * 1.25 + .25, a: Math.random(), s: Math.random() * .011 + .003 }));
  };
  size(); addEventListener('resize', size);
  if (RM) return;
  (function loop() {
    x.clearRect(0, 0, w, h);
    for (const s of stars) {
      s.a += s.s;
      x.beginPath(); x.arc(s.x, s.y, s.r, 0, 6.284);
      x.fillStyle = `rgba(${tint},${(Math.sin(s.a) + 1) / 2 * .72 + .06})`; x.fill();
    }
    requestAnimationFrame(loop);
  })();
}

/** Drifting particle mesh with proximity links. */
function particleMesh(canvas, opts = {}) {
  const { count = 46, link = 148, dot = 'rgba(255,255,255,.55)', line = 'rgba(255,255,255,.10)' } = opts;
  const x = canvas.getContext('2d');
  let p = [], w, h;
  const size = () => {
    w = canvas.width = canvas.offsetWidth; h = canvas.height = canvas.offsetHeight;
    p = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - .5) * .32, vy: (Math.random() - .5) * .32,
      r: Math.random() * 1.8 + .6 }));
  };
  size(); addEventListener('resize', size);
  if (RM) return;
  (function loop() {
    x.clearRect(0, 0, w, h);
    for (const a of p) {
      a.x += a.vx; a.y += a.vy;
      if (a.x < 0 || a.x > w) a.vx *= -1;
      if (a.y < 0 || a.y > h) a.vy *= -1;
      x.beginPath(); x.arc(a.x, a.y, a.r, 0, 6.284); x.fillStyle = dot; x.fill();
    }
    for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
      const dx = p[i].x - p[j].x, dy = p[i].y - p[j].y, d = Math.hypot(dx, dy);
      if (d < link) {
        x.beginPath(); x.moveTo(p[i].x, p[i].y); x.lineTo(p[j].x, p[j].y);
        x.strokeStyle = line.replace(/[\d.]+\)$/, (1 - d / link) * .34 + ')');
        x.lineWidth = .8; x.stroke();
      }
    }
    requestAnimationFrame(loop);
  })();
}

/** Cursor spotlight follower. */
function spotlight(node) {
  if (RM) { node.style.display = 'none'; return; }
  addEventListener('pointermove', e => { node.style.left = e.clientX + 'px'; node.style.top = e.clientY + 'px'; });
}
