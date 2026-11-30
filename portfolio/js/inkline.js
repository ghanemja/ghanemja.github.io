// One ink line that draws itself down the page as you scroll, like a pen following you.
// It starts under the hero, draws a cloud of scalloped humps across each seam between sections,
// runs down the margin (alternating sides) through each section, and ends in a curl above the
// footer. The pen tip follows a point just below the middle of the screen; ink that has been
// drawn stays drawn. A fixed, screen-sized canvas sits under the section content (.wrap is
// z-index 2) and over the section skies, so cards hide the line and it shows in the open sky.
import { reducedMotion, isPhone } from './util.js';

const INK = '30, 32, 51', PAPER = '243, 230, 234';
const TIP = 0.6;                       // where the pen sits, as a fraction of the screen height
let canvas, ctx, home, dpr = 1, raf = 0, still = false;
let S = null;                          // samples: x, y, s (arc length), w (width), maxY (running max of y)
let total = 0, drawn = 0, target = 0, lastT = 0, nightTop = Infinity;
let blots = [];

export function initInkLine() {
  home = document.getElementById('home');
  if (!home || canvas) return;
  still = reducedMotion();
  canvas = document.createElement('canvas');
  canvas.className = 'ink-line';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  ctx = canvas.getContext('2d');
  size();
  build(true);
  let t = 0;
  const later = () => { clearTimeout(t); t = setTimeout(() => { build(false); wake(); }, 120); };
  new ResizeObserver(later).observe(home);
  new MutationObserver(() => { later(); wake(); }).observe(home, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  addEventListener('resize', () => { size(); later(); });
  addEventListener('scroll', wake, { passive: true });
  wake();
}

function size() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
}

// ---------- the route ----------
function rng(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }

function build(first) {
  const kids = [...home.children].filter((e) => e.offsetHeight > 0);
  const hero = kids.find((e) => e.id === 'hero');
  const secs = kids.filter((e) => e !== hero && (e.classList.contains('sec') || e.classList.contains('night')));
  if (!hero || !secs.length) { S = null; return; }
  const phone = isPhone();
  const top = (el) => el.getBoundingClientRect().top + scrollY;
  const wrap = secs[0].querySelector(':scope > .wrap');
  const wr = wrap ? wrap.getBoundingClientRect() : { left: 16, right: innerWidth - 16 };
  const tree = document.querySelector('.tree');
  const treeR = !phone && tree ? tree.getBoundingClientRect().right : 0;
  const xL = phone ? 7 : Math.max(wr.left - 24, treeR + 14);
  const xR = phone ? innerWidth - 7 : Math.min(wr.right + 24, innerWidth - 14);
  const r = rng(7);
  const segs = [];               // [x0,y0, c1x,c1y, c2x,c2y, x1,y1]
  let px = phone ? innerWidth * 0.62 : Math.min(xR - 60, wr.left + (wr.right - wr.left) * 0.53), py = top(hero) + hero.offsetHeight - 6;
  const line = (x, y) => { segs.push([px, py, px + (x - px) / 3, py + (y - py) / 3, px + (x - px) * 2 / 3, py + (y - py) * 2 / 3, x, y]); px = x; py = y; };
  const curve = (c1x, c1y, c2x, c2y, x, y) => { segs.push([px, py, c1x, c1y, c2x, c2y, x, y]); px = x; py = y; };
  // a small ink curl, like the spirals in the ink clouds
  const curl = (rad, dir) => {
    const cx = px + rad * dir, cy = py;
    for (let k = 0; k < 7; k++) {
      const a0 = Math.PI + (k * Math.PI) / 2 * dir, a1 = a0 + (Math.PI / 2) * dir, rr = rad * (1 - k * 0.11), rr1 = rad * (1 - (k + 1) * 0.11);
      const p0 = [cx + Math.cos(a0) * rr, cy + Math.sin(a0) * rr], p1 = [cx + Math.cos(a1) * rr1, cy + Math.sin(a1) * rr1];
      const kk = 0.552 * (rr + rr1) / 2;
      curve(p0[0] - Math.sin(a0) * kk * dir, p0[1] + Math.cos(a0) * kk * dir, p1[0] + Math.sin(a1) * kk * dir, p1[1] - Math.cos(a1) * kk * dir, p1[0], p1[1]);
    }
  };
  // humps of a cloud from px to xb along the base line y
  const cloud = (xb, y, maxH = Infinity) => {
    const dir = Math.sign(xb - px) || 1, span = Math.abs(xb - px);
    const n = Math.max(3, Math.round(span / (phone ? 62 : 128)));
    const ws = Array.from({ length: n }, (_, i) => 0.7 + r() * 0.6 + 0.5 * Math.sin((Math.PI * (i + 0.5)) / n));
    const sum = ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < n; i++) {
      const w = (ws[i] / sum) * span, h = Math.min(maxH, w * (0.48 + r() * 0.2) * (phone ? 0.85 : 1));
      const x0 = px, x1 = px + w * dir;
      curve(x0 - w * 0.04 * dir, y - h * 1.32, x1 + w * 0.04 * dir, y - h * 1.32, x1, y);
    }
  };
  blots = [];
  const blot = () => blots.push({ x: px, y: py, s: -1, at: 0, rad: (phone ? 4 : 6) + r() * 3, seed: r() * 100 });
  secs.forEach((sec, k) => {
    const T = top(sec), B = T + sec.offsetHeight;
    const night = sec.classList.contains('night');
    const runX = k % 2 === 0 ? xL : xR;
    // the first cloud sits below the hero (which covers anything above its edge), in the gap above the heading
    const base = T + (k === 0 ? (phone ? 62 : 100) : (phone ? 34 : 52));
    const maxH = k === 0 ? base - T - 12 : Infinity;
    // into the seam
    curve(px, py + (base - py) * 0.5, px, base - 10, px, base);
    if (night) { nightTop = T; curl(phone ? 10 : 14, runX > innerWidth / 2 ? 1 : -1); blot(); return; }
    blot();
    curl(phone ? 7 : 10, Math.sign(runX - px) || 1);
    cloud(runX, py, maxH);
    // down the margin, with a slight waver and one loop part-way
    const end = B - (phone ? 46 : 80), steps = Math.max(2, Math.round((end - py) / (phone ? 260 : 320)));
    const loopAt = Math.floor(steps / 2);
    for (let i = 1; i <= steps; i++) {
      const y = py + (end - py) / (steps - i + 1);
      const wob = (r() - 0.5) * (phone ? 4 : 10);
      curve(px + wob, py + (y - py) * 0.4, runX - wob, py + (y - py) * 0.6, runX, y);
      if (i === loopAt && !phone) curl(9, runX > innerWidth / 2 ? -1 : 1);
    }
  });
  if (!Number.isFinite(nightTop)) nightTop = Infinity;
  // flatten
  const xs = [], ys = [], ss = [], ws = [], my = [];
  let s = 0, mx = -Infinity, lx = segs.length ? segs[0][0] : 0, ly = segs.length ? segs[0][1] : 0;
  for (const g of segs) {
    const len = Math.hypot(g[2] - g[0], g[3] - g[1]) + Math.hypot(g[4] - g[2], g[5] - g[3]) + Math.hypot(g[6] - g[4], g[7] - g[5]);
    const n = Math.max(2, Math.ceil(len / 3));
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t;
      const x = u * u * u * g[0] + 3 * u * u * t * g[2] + 3 * u * t * t * g[4] + t * t * t * g[6];
      const y = u * u * u * g[1] + 3 * u * u * t * g[3] + 3 * u * t * t * g[5] + t * t * t * g[7];
      s += Math.hypot(x - lx, y - ly); lx = x; ly = y;
      mx = Math.max(mx, y);
      xs.push(x); ys.push(y); ss.push(s); my.push(mx);
      // pen pressure: a slow swell along the line, thinner on fast curves
      ws.push((phone ? 1.25 : 1.6) * (0.72 + 0.42 * (0.5 + 0.5 * Math.sin(s / 170)) + 0.2 * Math.sin(s / 41)));
    }
  }
  S = { xs, ys, ss, ws, my, n: xs.length };
  total = s;
  blots.forEach((b) => { let best = 0, bd = Infinity; for (let i = 0; i < xs.length; i += 4) { const d = Math.abs(xs[i] - b.x) + Math.abs(ys[i] - b.y); if (d < bd) { bd = d; best = i; } } b.s = ss[best]; });
  target = still ? total : targetFor(scrollY + innerHeight * TIP);
  if (still) drawn = total;                       // reduced motion: always the whole line
  else if (first || drawn > total) drawn = target;
}

function targetFor(tipY) {
  if (!S) return 0;
  let lo = 0, hi = S.n - 1;
  if (S.my[0] > tipY) return 0;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S.my[m] <= tipY) lo = m; else hi = m - 1; }
  return S.ss[lo];
}

// ---------- drawing ----------
function wake() { if (!raf) raf = requestAnimationFrame(frame); }

function frame(now) {
  raf = 0;
  const show = S && !home.hidden;
  canvas.style.display = show ? 'block' : 'none';
  if (!show) return;
  const dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016; lastT = now;
  if (!still) {
    target = Math.max(target, targetFor(scrollY + innerHeight * TIP));   // ink, once drawn, stays
    const gap = target - drawn;
    drawn += Math.sign(gap) * Math.min(Math.abs(gap), Math.max(260, Math.abs(gap) * 7) * dt);
  }
  paint(now);
  const moving = Math.abs(target - drawn) > 0.5 || blots.some((b) => b.at && now - b.at < 900);
  if (moving) wake(); else lastT = 0;
}

function paint(now) {
  const c = ctx, top = scrollY, bottom = scrollY + innerHeight;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, innerWidth, innerHeight);
  c.translate(0, -top);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const { xs, ys, ss, ws, my } = S;
  // first sample that can be on screen (clouds rise above their base, so allow a margin)
  let i0 = 0, lo = 0, hi = S.n - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (my[m] < top - 220) lo = m + 1; else hi = m; }
  i0 = Math.max(1, lo);
  // the wet wash: a soft, wide trail behind the pen that dries out
  const wet = 900;
  for (let i = i0, k = 0; i < S.n && ss[i] <= drawn; i++) {
    if (ys[i] > bottom + 40 && my[i] > bottom + 40) break;
    const age = drawn - ss[i];
    if (age > wet) continue;
    const a = 0.1 * (1 - age / wet);
    c.strokeStyle = `rgba(${ys[i] >= nightTop ? PAPER : INK}, ${a.toFixed(3)})`;
    c.lineWidth = ws[i] * (3.6 + 2.2 * (1 - age / wet));
    c.beginPath(); c.moveTo(xs[i - 1], ys[i - 1]); c.lineTo(xs[i], ys[i]); c.stroke();
    k++;
  }
  // the line itself, in short runs of near-equal width
  let i = i0;
  while (i < S.n && ss[i] <= drawn) {
    if (ys[i] > bottom + 40 && my[i] > bottom + 40) break;
    const j = Math.min(S.n - 1, i + 10);
    const w = ws[i];
    c.strokeStyle = `rgba(${ys[i] >= nightTop ? PAPER : INK}, .86)`;
    c.lineWidth = w;
    c.beginPath(); c.moveTo(xs[i - 1], ys[i - 1]);
    let e = i;
    for (; e <= j && ss[e] <= drawn; e++) c.lineTo(xs[e], ys[e]);
    c.stroke();
    i = e;
  }
  // blots bloom where the pen paused to start a cloud
  for (const b of blots) {
    if (b.s > drawn || b.y < top - 40 || b.y > bottom + 40) continue;
    if (!b.at) b.at = still ? now - 2000 : now;
    const t = Math.min(1, (now - b.at) / 650), e = 1 - Math.pow(1 - t, 3);
    blob(c, b.x, b.y, b.rad * (0.35 + 0.65 * e), b.seed, `rgba(${b.y >= nightTop ? PAPER : INK}, .82)`);
    blob(c, b.x, b.y, b.rad * (1.2 + 1.6 * e), b.seed + 3, `rgba(${b.y >= nightTop ? PAPER : INK}, ${(0.12 * (1 - 0.4 * e)).toFixed(3)})`);
  }
  // the pen tip
  if (!still && drawn < total - 1) {
    let k = lo; while (k < S.n - 1 && ss[k] < drawn) k++;
    const wob = Math.sin(now / 140) * 0.4;
    c.fillStyle = `rgba(${ys[k] >= nightTop ? PAPER : INK}, .9)`;
    c.beginPath(); c.arc(xs[k], ys[k], ws[k] * 1.5 + wob, 0, Math.PI * 2); c.fill();
    c.fillStyle = `rgba(${ys[k] >= nightTop ? PAPER : INK}, .1)`;
    c.beginPath(); c.arc(xs[k], ys[k], ws[k] * 5, 0, Math.PI * 2); c.fill();
  }
}

// an irregular ink drop
function blob(c, x, y, rad, seed, fill) {
  c.fillStyle = fill; c.beginPath();
  for (let k = 0; k <= 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const rr = rad * (1 + 0.16 * Math.sin(a * 3 + seed) + 0.09 * Math.sin(a * 7 + seed * 1.7));
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (k) c.lineTo(px, py); else c.moveTo(px, py);
  }
  c.fill();
}

// For tests: read-only state.
window.__inkLine = () => ({ on: !!S && canvas.style.display !== 'none', total: Math.round(total), drawn: Math.round(drawn), target: Math.round(target), blots: blots.length });
