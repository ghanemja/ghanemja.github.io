// The ink ribbon: one pastel cloud ribbon, outlined in ink, that flows down the page as you scroll.
// It borrows the language of Janelle's inspo reel rather than a pen line:
//  - a thick band in layers, like the reel's cloud ribbons: an ink edge, a paper rim, a periwinkle
//    body and a pink core inside a hairline of ink, with a thin red thread down the middle;
//  - it pours out from under the hero and unrolls as you scroll; at each seam between sections it
//    sweeps across the open sky in a wave and throws off cloud curls that unroll as it passes,
//    then runs down the margin, alternating sides;
//  - where it turns out of a margin a drop of ink gathers, falls on a thread and pools into a blot;
//  - everything sways a little, all the time, like the tendrils in the reel;
//  - it ends in one large curl over the night footer.
// One fixed, screen-sized canvas above the section skies and under their content (.wrap is z 2),
// so cards hide it and it shows in the open sky. Under prefers-reduced-motion it is drawn whole and
// still, with the blots already pooled.
import { reducedMotion, isPhone } from './util.js';

const INK = '30, 32, 51';
const PAPER = '#FCF7F4', PERI = '#A9B7E6', PINK = '#F3B9C8', CORAL = 'rgba(194, 70, 58, .6)';
const MAIN = { body: PERI, core: PINK }, ALT = { body: PINK, core: PERI };
const TIP = 0.62;          // the ribbon's head follows this point of the screen
const TAU = Math.PI * 2;

let canvas, ctx, home, dpr = 1, raf = 0, still = false;
let M = null;              // the main ribbon: x, y, s, key, h, a, nx, ny, my (running max y), sy (suffix min y)
let spirals = [], drips = [];
let total = 0, drawn = 0, target = 0, maxTip = 0, lastT = 0, lastPaint = 0, lastScroll = -1;
// scratch buffers for the band being drawn
let ox = new Float32Array(4096), oy = new Float32Array(4096), oh = new Float32Array(4096);
let onx = new Float32Array(4096), ony = new Float32Array(4096);

export function initInkRibbon() {
  home = document.getElementById('home');
  if (!home || canvas) return;
  still = reducedMotion();
  canvas = document.createElement('canvas');
  canvas.className = 'ink-ribbon';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  ctx = canvas.getContext('2d');
  size();
  build(true);
  let tm = 0;
  const later = () => { clearTimeout(tm); tm = setTimeout(() => { build(false); wake(); }, 140); };
  new ResizeObserver(later).observe(home);
  new MutationObserver(() => { later(); wake(); }).observe(home, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  addEventListener('resize', () => { size(); later(); wake(); });
  addEventListener('scroll', wake, { passive: true });
  wake();
}

function size() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
  lastScroll = -1;
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => v * v * (3 - 2 * v);
function rng(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }

// A curl like the heads of the clouds in the reel: a spiral whose curvature grows along its length,
// so the coils never cross. Unit length, starting at the origin heading +x and curling toward +y.
function curlShape(turns) {
  const n = 120, T = turns * TAU, k0 = 1.5, p = 2.2;
  const k1 = k0 + (T - k0) * (p + 1);
  const xs = [0], ys = [0];
  let x = 0, y = 0, th = 0;
  for (let i = 1; i <= n; i++) {
    const u = (i - 0.5) / n;
    th += (k0 + (k1 - k0) * Math.pow(u, p)) / n;
    x += Math.cos(th) / n; y += Math.sin(th) / n;
    xs.push(x); ys.push(y);
  }
  let x0 = Infinity, x1 = -Infinity, y1 = 0;
  xs.forEach((v, i) => { x0 = Math.min(x0, v); x1 = Math.max(x1, v); y1 = Math.max(y1, ys[i]); });
  return { xs, ys, w: x1 - x0, h: y1 };
}

// ---------- the route ----------
function build(first) {
  const kids = [...home.children].filter((e) => e.offsetHeight > 0);
  const hero = kids.find((e) => e.id === 'hero');
  const secs = kids.filter((e) => e !== hero && (e.classList.contains('sec') || e.classList.contains('night')));
  if (!hero || !secs.length || home.hidden) { M = null; return; }
  const phone = isPhone();
  const docTop = (el) => el.getBoundingClientRect().top + scrollY;
  const wrap = secs[0].querySelector(':scope > .wrap');
  const wr = wrap ? wrap.getBoundingClientRect() : { left: 16, right: innerWidth - 16 };
  const tree = document.querySelector('.tree');
  const treeR = !phone && tree ? Math.max(0, tree.getBoundingClientRect().right) : 0;
  const viewR = document.documentElement.clientWidth;
  const margin = (x0, x1) => {
    const room = x1 - x0, hm = Math.max(phone ? 4.5 : 6, Math.min(11, (room - 6) / 2));
    return { x: (x0 + x1) / 2, hm, wob: Math.max(0, Math.min(6, room / 2 - hm - 3)) };
  };
  const sides = [margin(treeR, wr.left), margin(wr.right, viewR)];
  const hs = phone ? 9 : 17;                       // half-width of the ribbon in the open sky
  const r = rng(11);

  // the open sky between one section's content and the next
  const ext = secs.map((sec) => {
    const T = docTop(sec), B = T + sec.offsetHeight;
    let c0 = Infinity, c1 = -Infinity;
    // the top-level blocks, plus any heading tucked inside one (on phones the flight path's heading lives in its chart)
    for (const e of sec.querySelectorAll(':scope > .wrap > *, :scope .eyebrow, :scope .h2')) {
      if (!e.offsetHeight) continue;
      const b = e.getBoundingClientRect();
      c0 = Math.min(c0, b.top + scrollY); c1 = Math.max(c1, b.bottom + scrollY);
    }
    if (!Number.isFinite(c0)) { c0 = T + 80; c1 = B - 80; }
    return { T, B, c0, c1, night: sec.classList.contains('night') };
  });

  const X = [], Y = [], Q = [], HM = [], AM = [], TP = [];
  const ramps = [];                                // [i0, i1, key0, key1]: stretches whose scroll key runs evenly along them
  let px = 0, py = 0, side = sides[0];
  const push = (x, y, q, tp = 1) => { X.push(x); Y.push(y); Q.push(q); HM.push(side.hm); AM.push(side.wob * 0.5); TP.push(tp); };
  const cubic = (c1x, c1y, c2x, c2y, x, y, q0, q1) => {
    const len = Math.hypot(c1x - px, c1y - py) + Math.hypot(c2x - c1x, c2y - c1y) + Math.hypot(x - c2x, y - c2y);
    const n = Math.max(2, Math.ceil(len / 3));
    for (let i = 1; i <= n; i++) {
      const t = i / n, u = 1 - t;
      push(u * u * u * px + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * x,
        u * u * u * py + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * y, q0 + (q1 - q0) * t);
    }
    px = x; py = y;
  };
  const K = 0.5523;
  const turnOut = (dir, rad, q0, q1) => cubic(px, py + rad * K, px + dir * rad * (1 - K), py + rad, px + dir * rad, py + rad, q0, q1);
  const turnDown = (dir, rad, q0, q1) => cubic(px + dir * rad * K, py, px + dir * rad, py + rad * (1 - K), px + dir * rad, py + rad, q0, q1);
  const runDown = (x, y) => {
    if (y <= py + 4) return;
    const steps = Math.max(1, Math.round((y - py) / (phone ? 240 : 300)));
    const y0 = py;
    for (let i = 1; i <= steps; i++) {
      const yy = y0 + ((y - y0) * i) / steps, xx = x + (i === steps ? 0 : (i % 2 ? side.wob : -side.wob));
      const dy = yy - py;
      cubic(px, py + dy * 0.45, xx, yy - dy * 0.45, xx, yy, 0, 0);
    }
  };
  // a wave across the seam, from the pen (heading sideways) to xEnd, about the line yc; returns the crests and troughs
  const sweep = (xEnd, yc, amp, nExt) => {
    const x0 = px, span = xEnd - x0, out = [];
    for (let k = 1; k <= nExt + 1; k++) {
      const x = x0 + (span * k) / (nExt + 1), y = k > nExt ? yc : yc + (k % 2 ? -amp : amp);
      const d = (x - px) * 0.5;
      cubic(px + d, py, x - d, y, x, y, 1, 1);
      if (k <= nExt) out.push({ i: X.length - 1, up: k % 2 === 1 });
    }
    return out;
  };

  spirals = []; drips = [];
  const maxKey = document.documentElement.scrollHeight - innerHeight * (1 - TIP) - 4;
  const addSpiral = (at, dir, up, budgetH, budgetW, k) => {
    if (budgetH < (phone ? 18 : 26)) return;
    const shape = curlShape(budgetH > (phone ? 44 : 70) ? 1.3 : 1.1);
    const sc = Math.min(budgetH / shape.h, budgetW / shape.w);
    const flat = 1.18;                             // a little wider than tall, like the reel's cloud heads
    const n = shape.xs.length, lx = new Float32Array(n), ly = new Float32Array(n), lh = new Float32Array(n), ls = new Float32Array(n);
    const h0 = hs * 0.62, h1 = hs * 0.26;
    for (let j = 0; j < n; j++) {
      lx[j] = dir * shape.xs[j] * sc * flat; ly[j] = (up ? -1 : 1) * shape.ys[j] * sc;
      lh[j] = h0 + (h1 - h0) * Math.pow(j / (n - 1), 0.8);
      if (j) ls[j] = ls[j - 1] + Math.hypot(lx[j] - lx[j - 1], ly[j] - ly[j - 1]);
    }
    spirals.push({ i: at.i, x: X[at.i], y: Y[at.i], lx, ly, lh, ls, len: ls[n - 1], up, scheme: k % 2 ? MAIN : ALT, seed: r() * 10,
      y0: Y[at.i] + (up ? -budgetH - h0 : -h0), y1: Y[at.i] + (up ? h0 : budgetH + h0) });
  };

  let nightTop = Infinity;
  ext.forEach((e, k) => {
    const prev = k ? ext[k - 1] : null;
    const A = side, B = e.night ? side : sides[k % 2];
    // the seam's open sky; the first one rises from under the hero, so only its lower half shows
    const g0 = prev ? prev.c1 : e.T, g1 = e.c0;
    const first = k === 0;
    const half = (g1 - g0) / 2;
    const amp = first ? (phone ? 16 : 30) : Math.min(phone ? 10 : 16, half * 0.25);
    const yc = first ? e.T + (phone ? 4 : 10) : (g0 + g1) / 2;
    const rad = first ? (phone ? 30 : 60) : Math.max(phone ? 16 : 24, Math.min(phone ? 30 : 64, half * 0.7));
    const xa = first ? (phone ? innerWidth * 0.66 : wr.left + (wr.right - wr.left) * 0.62) : A.x;
    if (first) { px = xa; py = e.T - 160; }
    // down to the turn
    runDown(xa, yc - rad);
    if (e.night) {
      // the last seam: sweep toward the middle and end in one large curl over the night sky
      nightTop = e.T;
      const dir = A.x < innerWidth / 2 ? 1 : -1;
      const i0 = X.length;
      turnOut(dir, rad, 0, 1);
      const xEnd = phone ? innerWidth * 0.5 : wr.left + (wr.right - wr.left) * 0.45;
      sweep(xEnd, yc, amp, Math.max(1, Math.round(Math.abs(xEnd - px) / (phone ? 150 : 260))));
      const room = Math.max(40, e.c0 - yc - hs - 10);
      const shape = curlShape(1.45), sc = Math.min(room / shape.h, (phone ? 150 : 300) / shape.w);
      const sx = px, sy = py, n = shape.xs.length;
      for (let j = 1; j < n; j++) push(sx + dir * shape.xs[j] * sc * 1.15, sy + shape.ys[j] * sc, 1, 1 - 0.68 * Math.pow(j / (n - 1), 0.8));
      px = X[X.length - 1]; py = Y[Y.length - 1];
      ramps.push([i0, X.length - 1, yc - rad, Math.min(maxKey, yc + 120)]);
      return;
    }
    const dir = Math.sign(B.x - xa) || 1;
    const i0 = X.length;
    const drop = !first ? { x: xa, y: yc - rad + Math.sqrt(2 * rad * ((A.hm + hs) / 2) + ((A.hm + hs) / 2) ** 2), i: X.length } : null;
    turnOut(dir, rad, 0, 1);
    const xEnd = B.x - dir * rad;
    const span = Math.abs(xEnd - px);
    const nExt = Math.max(1, Math.round(span / (phone ? 150 : 250)));
    const crests = sweep(xEnd, yc, amp, nExt);
    side = B;
    turnDown(dir, rad, 1, 0);
    ramps.push([i0, X.length - 1, yc - rad, yc + rad + (phone ? 50 : 80)]);
    // curls off the crests (up) and troughs (down), each kept inside the open sky
    crests.forEach((c, j) => {
      if (first && c.up) return;                   // the hero covers anything above the first seam
      const room = c.up ? (Y[c.i] - hs - 6) - g0 : g1 - (Y[c.i] + hs + 6);
      const big = j % 2 === 0;
      addSpiral(c, dir, c.up, Math.min(room, (phone ? 56 : 92) * (big ? 1 : 0.78)), (phone ? 120 : 230) * (big ? 1 : 0.8), k + j);
    });
    if (drop) {
      // on a phone the margin is thin and text runs close to it, so the drop lands in the open sky above the heading
      const fall = phone ? g1 - 16 - drop.y : Math.min(250, e.c1 - drop.y - 40);
      if (fall > (phone ? 34 : 60)) drips.push({ x: drop.x, y0: drop.y, y1: drop.y + fall, i: drop.i, t0: 0, seed: r() * 10, R: phone ? 5.5 : 8, d: phone ? 3.2 : 4.4 });
    }
  });

  // flatten into typed arrays
  const n = X.length;
  const x = Float32Array.from(X), y = Float32Array.from(Y), s = new Float32Array(n), key = new Float32Array(n);
  const h = new Float32Array(n), a = new Float32Array(n), nx = new Float32Array(n), ny = new Float32Array(n);
  const my = new Float32Array(n), sy = new Float32Array(n);
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
  for (let i = 0; i < n; i++) {
    key[i] = y[i];
    const q = smooth(Q[i]);
    h[i] = (HM[i] + (hs - HM[i]) * q) * (0.88 + 0.12 * Math.sin(s[i] / 140)) * TP[i];
    a[i] = (AM[i] + ((phone ? 3 : 5) - AM[i]) * q) * TP[i];
    const i0 = Math.max(0, i - 2), i1 = Math.min(n - 1, i + 2);
    const tx = x[i1] - x[i0], ty = y[i1] - y[i0], tl = Math.hypot(tx, ty) || 1;
    nx[i] = -ty / tl; ny[i] = tx / tl;
  }
  for (const [i0, i1, k0, k1] of ramps) {
    const L = s[i1] - s[i0] || 1;
    for (let i = i0; i <= i1; i++) key[i] = k0 + ((k1 - k0) * (s[i] - s[i0])) / L;
  }
  for (let i = 0; i < n; i++) { key[i] = Math.min(maxKey, i ? Math.max(key[i], key[i - 1]) : key[i]); my[i] = i ? Math.max(my[i - 1], y[i]) : y[i]; }
  for (let i = n - 1; i >= 0; i--) sy[i] = i < n - 1 ? Math.min(sy[i + 1], y[i]) : y[i];
  M = { x, y, s, key, h, a, nx, ny, my, sy, n, nightTop };
  if (n > ox.length) { const m = n + 512; ox = new Float32Array(m); oy = new Float32Array(m); oh = new Float32Array(m); onx = new Float32Array(m); ony = new Float32Array(m); }
  spirals.forEach((sp) => { sp.s0 = s[sp.i]; });
  drips.forEach((d) => { d.s = s[d.i] + 40; });
  total = s[n - 1];
  maxTip = Math.max(maxTip, scrollY + innerHeight * TIP);
  target = still ? total : targetFor(maxTip);
  if (still || first || drawn > total) drawn = still ? total : target;
}

// how much ribbon is out when the head follows the screen point tipY
function targetFor(tipY) {
  if (!M) return 0;
  const { key, s, n } = M;
  if (key[0] > tipY) return 0;
  let lo = 0, hi = n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (key[m] <= tipY) lo = m; else hi = m - 1; }
  return s[lo];
}

// ---------- drawing ----------
function wake() { if (!raf) raf = requestAnimationFrame(frame); }

function frame(now) {
  raf = 0;
  const show = !!M && !home.hidden;
  canvas.style.display = show ? 'block' : 'none';
  if (!show) { lastT = 0; return; }
  const dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016; lastT = now;
  const scrolled = scrollY !== lastScroll;
  let busy = false;
  if (!still) {
    maxTip = Math.max(maxTip, scrollY + innerHeight * TIP);
    target = Math.max(target, targetFor(maxTip));            // ink, once out, stays out
    // after a jump (the tree, the end key) skip ahead, so only the last stretch flows in
    if (target - drawn > 1800) drawn = target - 1800;
    const gap = target - drawn;
    if (gap > 0.5) { drawn += Math.min(gap, Math.min(2400, Math.max(320, gap * 5)) * dt); busy = true; }
    for (const d of drips) {
      if (!d.t0 && drawn >= d.s && d.y0 > scrollY - 40 && d.y0 < scrollY + innerHeight) d.t0 = now;
      if (d.t0 && now - d.t0 < 2600) busy = true;
    }
  }
  // the ribbon sways all the time, so keep painting; at a calmer rate when nothing else moves
  if (scrolled || busy || still || now - lastPaint > 33) { paint(now); lastPaint = now; lastScroll = scrollY; }
  if (!still) wake(); else lastT = 0;
}

function paint(now) {
  const c = ctx, top = scrollY, bottom = scrollY + innerHeight, t = still ? 0 : now / 1000;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, innerWidth, innerHeight);
  c.translate(0, -top);
  // curls first, so the main ribbon covers their roots
  for (const sp of spirals) {
    if (sp.y1 < top - 20 || sp.y0 > bottom + 20) continue;
    const g = still ? 1 : clamp01((drawn - sp.s0) / (sp.len * 0.95));
    if (g > 0.02) drawSpiral(c, sp, g, t);
  }
  drawMain(c, t, top - 120, bottom + 120);
  for (const d of drips) if (d.y0 < bottom + 20 && d.y1 > top - 30) drawDrip(c, d, now);
}

function drawMain(c, t, top, bottom) {
  const { x, y, s, h, a, nx, ny, my, sy, n } = M;
  // the window of samples that can be on screen
  let lo = 0, hi = n - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (my[m] < top) lo = m + 1; else hi = m; }
  const i0 = lo;
  lo = i0; hi = n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (sy[m] <= bottom) lo = m; else hi = m - 1; }
  let i1 = lo;
  // clip to the ink that is out
  lo = i0; hi = i1;
  if (s[i0] > drawn) return;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m] <= drawn) lo = m; else hi = m - 1; }
  i1 = lo;
  if (i1 - i0 < 1) return;
  const growing = !still && drawn < total - 1;
  const m = i1 - i0 + 1;
  for (let i = i0, j = 0; i <= i1; i++, j++) {
    let u = a[i] * (0.65 * Math.sin(s[i] / 88 - t * 1.2) + 0.35 * Math.sin(s[i] / 31 + t * 0.75));
    let hh = h[i];
    if (growing) {
      const dd = drawn - s[i];
      if (dd < 70) u += (1 - dd / 70) * h[i] * 0.3 * Math.sin(t * 4.2);
      if (dd < 46) hh *= 0.62 + 0.38 * (dd / 46);
    }
    if (s[i] < 30) hh *= 0.5 + 0.5 * (s[i] / 30);
    ox[j] = x[i] + nx[i] * u; oy[j] = y[i] + ny[i] * u; oh[j] = hh;
  }
  normals(m);
  layers(c, m, MAIN, true, i0 === 0);
}

function drawSpiral(c, sp, g, t) {
  const n = sp.lx.length, end = sp.len * g;
  const phi = still ? 0 : 0.07 * Math.sin(t * 0.8 + sp.seed) + 0.03 * Math.sin(t * 1.9 + sp.seed * 2);
  let m = 0;
  for (let j = 0; j < n && sp.ls[j] <= end; j++, m++) {
    const f = Math.pow(j / (n - 1), 1.3), ang = phi * f * (sp.up ? 1 : -1), ca = Math.cos(ang), sa = Math.sin(ang);
    ox[m] = sp.x + sp.lx[j] * ca - sp.ly[j] * sa; oy[m] = sp.y + sp.lx[j] * sa + sp.ly[j] * ca;
    oh[m] = sp.lh[j] * (g < 1 ? Math.min(1, 0.6 + 0.4 * ((end - sp.ls[j]) / 30)) : 1);
  }
  if (m < 2) return;
  normals(m);
  layers(c, m, sp.scheme, true, false);
}

function normals(m) {
  for (let j = 0; j < m; j++) {
    const a = Math.max(0, j - 2), b = Math.min(m - 1, j + 2);
    const tx = ox[b] - ox[a], ty = oy[b] - oy[a], tl = Math.hypot(tx, ty) || 1;
    onx[j] = -ty / tl; ony[j] = tx / tl;
  }
}

// the ribbon's layers, outside in: ink edge, paper rim, body, a hairline of ink, the core, a red thread
const LAYERS = [
  [(h) => h + 1.4, () => `rgba(${INK}, .88)`],
  [(h) => h, () => PAPER],
  [(h) => Math.max(0, h - 2.2), (sc) => sc.body],
  [(h) => (h >= 7 ? Math.min(h - 3.2, h * 0.48 + 0.7) : 0), () => `rgba(${INK}, .42)`],
  [(h) => (h >= 7 ? Math.min(h - 4.2, h * 0.48 - 0.35) : 0), (sc) => sc.core],
  [(h) => (h > 9 ? 0.85 : 0), () => CORAL],
];
function layers(c, m, scheme, head, tail) {
  for (const [f, col] of LAYERS) band(c, m, f, col(scheme), head, tail);
}

function band(c, m, f, fill, head, tail) {
  let any = false;
  for (let j = 0; j < m; j += 6) if (f(oh[j]) > 0.15) { any = true; break; }
  if (!any) return;
  c.fillStyle = fill;
  c.beginPath();
  let hw = f(oh[0]);
  c.moveTo(ox[0] + onx[0] * hw, oy[0] + ony[0] * hw);
  for (let j = 1; j < m; j++) { hw = f(oh[j]); c.lineTo(ox[j] + onx[j] * hw, oy[j] + ony[j] * hw); }
  const e = m - 1;
  hw = f(oh[e]);
  if (head && hw > 0.15) { const an = Math.atan2(ony[e], onx[e]); c.arc(ox[e], oy[e], hw, an, an - Math.PI, true); }
  for (let j = e; j >= 0; j--) { hw = f(oh[j]); c.lineTo(ox[j] - onx[j] * hw, oy[j] - ony[j] * hw); }
  hw = f(oh[0]);
  if (tail && hw > 0.15) { const an = Math.atan2(ony[0], onx[0]); c.arc(ox[0], oy[0], hw, an + Math.PI, an, true); }
  c.closePath();
  c.fill();
}

// ---------- ink drops ----------
// A drop gathers under the turn, falls on a thread, pools into a blot with a few splashes,
// and the thread draws back up. Under reduced motion only the pooled blot is drawn.
function drawDrip(c, d, now) {
  const fall = d.y1 - d.y0, G = 2200;
  const tg = 520, tf = Math.sqrt((2 * fall) / G) * 1000, tl = tg + tf;
  const T = still ? 1e9 : d.t0 ? now - d.t0 : -1;
  if (T < 0) return;
  const ink = `rgba(${INK}, .92)`;
  c.fillStyle = ink;
  // the bead at the top
  if (T < tl + 650) {
    const grow = clamp01(T / tg), shrink = T > tl ? clamp01((T - tl) / 650) : 0;
    const rb = d.d * smooth(grow) * (1 - shrink * 0.85);
    if (rb > 0.3) { c.beginPath(); c.ellipse(d.x, d.y0 + rb * 0.7, rb * 0.9, rb * 1.15, 0, 0, TAU); c.fill(); }
  }
  // falling, on a thread
  if (T >= tg && T < tl + 650) {
    const fy = T < tl ? d.y0 + 0.5 * G * ((T - tg) / 1000) ** 2 : d.y1;
    let th = d.y0;                                  // after landing the thread draws back up
    let bot = fy;
    if (T >= tl) { const k = clamp01((T - tl) / 600); bot = d.y1 - (d.y1 - d.y0) * k * k; }
    const brk = T < tl ? Math.max(0, (T - tg) / tf - 0.55) / 0.45 : 1;   // the thread breaks into beads near the end
    const solidTo = bot - (bot - th) * 0.32 * brk;
    const w0 = 1.3, w1 = 0.75;
    if (solidTo > th + 1) {
      c.beginPath();
      c.moveTo(d.x - w0, th); c.lineTo(d.x + w0, th); c.lineTo(d.x + w1, solidTo); c.lineTo(d.x - w1, solidTo); c.closePath(); c.fill();
    }
    if (brk > 0) {
      for (let k = 1; k <= 3; k++) {
        const yy = solidTo + ((bot - solidTo) * k) / 4;
        c.beginPath(); c.arc(d.x, yy, 1.1 + 0.25 * k, 0, TAU); c.fill();
      }
    }
    if (T < tl) {                                   // the falling drop
      const sp = 1 + Math.min(0.6, (T - tg) / tf);
      c.beginPath(); c.ellipse(d.x, fy, d.d * 0.82, d.d * 0.82 * sp, 0, 0, TAU); c.fill();
    }
  }
  // the blot: a round pool that bleeds a little into the paper, with two small splashes
  if (T >= tl) {
    const k = clamp01((T - tl) / 560), e = 1 - Math.pow(1 - k, 3) * (1 - 1.6 * k * (1 - k));
    const R = d.R * Math.min(1.06, e);
    blob(c, d.x, d.y1, R * 1.7, d.seed + 2, `rgba(${INK}, ${(0.1 * Math.min(1, k * 1.5)).toFixed(3)})`);
    blob(c, d.x, d.y1, R, d.seed, ink);
    c.fillStyle = ink;
    const a0 = d.seed * 2.3;
    for (let j = 0; j < 2; j++) {
      const ang = a0 + j * 0.5, dist = R * (1.55 + j * 0.5) * Math.min(1, k * 1.6), rad = (j ? 0.9 : 1.3) * (d.R / 8 + 0.4);
      c.beginPath(); c.arc(d.x + Math.cos(ang) * dist, d.y1 + Math.sin(ang) * dist, rad * Math.min(1, k * 2), 0, TAU); c.fill();
    }
  }
}

function blob(c, x, y, rad, seed, fill) {
  c.fillStyle = fill; c.beginPath();
  for (let k = 0; k <= 28; k++) {
    const a = (k / 28) * TAU;
    const rr = rad * (1 + 0.07 * Math.sin(a * 3 + seed) + 0.04 * Math.sin(a * 7 + seed * 1.7));
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (k) c.lineTo(px, py); else c.moveTo(px, py);
  }
  c.fill();
}

// For tests: read-only state.
window.__inkRibbon = () => ({
  on: !!M && canvas.style.display !== 'none', total: Math.round(total), drawn: Math.round(drawn), target: Math.round(target),
  spirals: spirals.length, drips: drips.length, fallen: drips.filter((d) => d.t0).length,
});
