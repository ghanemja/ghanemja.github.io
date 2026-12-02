// The ink ribbon: one cloud ribbon that flows down the page as you scroll, drawn to the tastebook
// (TASTEBOOK.md, extracted from Janelle's inspo reel; colours and tempo come from css/tastebook.css):
//  - the main ribbon is the reel's grey cloud ribbon: a flat cloud-grey body inside an ink hairline,
//    with contour lines that follow the flow, hug one edge and break off (one of them vermilion),
//    and a fine pale speckle like mineral pigment;
//  - it pours out from under the hero and unrolls steadily as you scroll; at each seam between sections
//    it sweeps across the open sky in a wave and throws off curls (blush or marbled blue, each inside a
//    pale halo and a hairline) that unroll as it passes, then runs down the margin, alternating sides;
//  - where it turns out of a margin a drop of ink gathers, pours on a thread and pools into a blot,
//    on the reel's timing;
//  - the ribbon and its curls sway all the time, slowly, a wave travelling along their length;
//  - it ends in one large curl over the night footer.
// One fixed, screen-sized canvas above the section skies and under their content (.wrap is z 2),
// so cards hide it and it shows in the open sky. Under prefers-reduced-motion it is drawn whole and
// still, with the blots already pooled.
import { reducedMotion, isPhone } from './util.js';
import { setFlight, flightByInk, flightGlide } from './home.js';

// the tastebook's palette; read from css/tastebook.css when the ribbon is built (these are the fallbacks)
const C = { ink: '#0B0D0F', paper: '#F7F1EC', cloud: '#AAB0BE', mist: '#D0D4E5', blush: '#F3D3D1', marble: '#7481AD', vermilion: '#A9483B' };
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`; };
function readPalette() {
  const cs = getComputedStyle(document.documentElement);
  for (const [k, v] of Object.entries({ ink: '--tb-ink', paper: '--tb-paper-solid', cloud: '--tb-cloud', mist: '--tb-mist', blush: '--tb-blush', marble: '--tb-marble', vermilion: '--tb-vermilion' })) {
    const val = cs.getPropertyValue(v).trim();
    if (/^#[0-9a-f]{6}$/i.test(val)) C[k] = val;
  }
}
const TIP = 0.62;          // the ribbon's head follows this point of the screen
const TAU = Math.PI * 2;

let canvas, ctx, home, dpr = 1, raf = 0, still = false;
let M = null;              // the main ribbon: x, y, s, key, h, a, nx, ny, my (running max y), sy (suffix min y)
let spirals = [], drips = [];
let flightRange = null, flightSent = 0;   // the stretch of ink that runs along the Timeline's contrail
let total = 0, drawn = 0, target = 0, maxTip = 0, lastT = 0, lastPaint = 0, lastScroll = -1;
// scratch buffers for the band being drawn
let ox = new Float32Array(4096), oy = new Float32Array(4096), oh = new Float32Array(4096);
let onx = new Float32Array(4096), ony = new Float32Array(4096), os = new Float32Array(4096);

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
  addEventListener('flightlayout', later);
  wake();
}

// The Timeline's contrail, in page coordinates, sampled every 3px (null where there is none: phones).
function flightGeom() {
  const path = document.getElementById('trail-reveal');
  const svg = document.getElementById('contrail');
  const flight = document.getElementById('flight');
  if (!path || !svg || !flight) return null;
  const r = svg.getBoundingClientRect();
  if (!r.width) return null;
  const L = path.getTotalLength();
  if (!(L > 100)) return null;
  const pts = [];
  for (let s = 0; s <= L; s += 3) { const p = path.getPointAtLength(s); pts.push([r.left + p.x, r.top + scrollY + p.y]); }
  return { pts, top: flight.getBoundingClientRect().top + scrollY };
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
  readPalette();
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

  spirals = []; drips = []; flightRange = null;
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
    spirals.push({ i: at.i, x: X[at.i], y: Y[at.i], lx, ly, lh, ls, len: ls[n - 1], up, look: k % 3 === 2 ? 'marble' : 'blush', seed: r() * 10,
      y0: Y[at.i] + (up ? -budgetH - h0 : -h0), y1: Y[at.i] + (up ? h0 : budgetH + h0) });
  };

  let nightTop = Infinity;
  ext.forEach((e, k) => {
    const prev = k ? ext[k - 1] : null;
    // through the Timeline the ink starts on the left, so it can run along the flight path to the plane
    const fl = !phone && !still && !e.night && secs[k].id === 'path' ? flightGeom() : null;
    const A = side, B = e.night ? side : fl || k === 0 ? sides[0] : (A === sides[0] ? sides[1] : sides[0]);
    // the seam's open sky. The first one is just under the hero: the ink flows in there from the right
    // edge of the screen, and its crests stay clear of the hero's bottom edge, which sits above the ink
    // and would cut it off in a straight line.
    const g0 = prev ? prev.c1 : e.T, g1 = e.c0;
    const first = k === 0;
    const half = (g1 - g0) / 2;
    const amp = first ? (phone ? 8 : 14) : Math.min(phone ? 10 : 16, half * 0.25);
    const yc = first ? e.T + amp + hs + (phone ? 14 : 22) : (g0 + g1) / 2;
    const rad = first ? (phone ? 30 : 60) : Math.max(phone ? 16 : 24, Math.min(phone ? 30 : 64, half * 0.7));
    const xa = first ? viewR + hs * 3 : A.x;
    if (first) { px = xa; py = yc; push(px, py, 1); }
    else runDown(xa, yc - rad);                    // down to the turn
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
    // The Timeline: down the left margin to where the contrail starts, along the contrail (the plane rides
    // the ink's head, js/home.js setFlight), then after the launch out to the right margin and down it.
    // The contrail stretch is scroll-linked while the flight block crosses the screen, from 80% to 30%.
    const flightRoute = (prevKey) => {
      const Lm = sides[0], Rm = sides[1], P0 = fl.pts, vh = innerHeight;
      side = Lm;
      const iA = X.length;
      runDown(Lm.x, P0[0][1] - 70);
      const j0 = Math.min(P0.length - 1, 24);
      cubic(px, py + 45, P0[j0][0] - 45, P0[j0][1] + 4, P0[j0][0], P0[j0][1], 0, 0.55);
      const iC = X.length;
      for (let j = j0 + 1; j < P0.length; j++) push(P0[j][0], P0[j][1], 0.55);
      px = X[X.length - 1]; py = Y[Y.length - 1];
      const iE = X.length - 1;
      const K0 = Math.max(fl.top - vh * 0.2, prevKey + 30), K1 = Math.max(fl.top + vh * 0.3, K0 + vh * 0.3);
      if (iC - 1 > iA) ramps.push([iA, iC - 1, prevKey, K0]);
      ramps.push([iC, iE, K0, K1]);
      const ys = P0.map((q) => q[1]);
      flightRange = { i0: iC, i1: iE, y0: Math.min(...ys) - 70, y1: Math.max(...ys) + 20 };   // y: the contrail and the plane above it
      const [bx, by] = P0[Math.max(0, P0.length - 6)];
      const tx = px - bx, ty = py - by, tl = Math.hypot(tx, ty) || 1;
      cubic(px + (tx / tl) * 90, py + (ty / tl) * 90, Rm.x, py - 10, Rm.x, py + 80, 0.55, 0);
      side = Rm;
    };
    if (fl && A === B && !first) { flightRoute(Y[Y.length - 1]); return; }
    const dir = Math.sign(B.x - xa) || 1;
    const i0 = first ? X.length - 1 : X.length;
    const drop = !first ? { x: xa, y: yc - rad + Math.sqrt(2 * rad * ((A.hm + hs) / 2) + ((A.hm + hs) / 2) ** 2), i: X.length } : null;
    if (!first) turnOut(dir, rad, 0, 1);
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
    if (fl) flightRoute(yc + rad + (phone ? 50 : 80));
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
    h[i] = (HM[i] + (hs - HM[i]) * q) * (0.8 + 0.14 * Math.sin(s[i] / 170) + 0.07 * Math.sin(s[i] / 53 + 1)) * TP[i];   // swells and narrows, like smoke
    a[i] = (AM[i] + ((phone ? 4 : 7) - AM[i]) * q) * TP[i];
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
  if (n > ox.length) { const m = n + 512; ox = new Float32Array(m); oy = new Float32Array(m); oh = new Float32Array(m); onx = new Float32Array(m); ony = new Float32Array(m); os = new Float32Array(m); }
  spirals.forEach((sp) => { sp.s0 = s[sp.i]; });
  if (flightRange) { flightRange.s0 = s[flightRange.i0]; flightRange.s1 = s[flightRange.i1]; }
  flightByInk(!!flightRange);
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
    // unroll steadily, about a third of the screen's width a second (the reel's ribbons grow at ~22% a second);
    // after a jump (the tree, the End key) skip ahead, so only the last stretch flows in
    const pace = Math.max(260, innerWidth * 0.36);
    // Along the Timeline's contrail the ink slows to the plane's calm glide (js/home.js flightGlide). While the
    // contrail is on screen it never skips over the part the plane has not flown yet, so the flight is seen
    // from where it is; off screen it skips ahead as anywhere else.
    const onFlight = !!flightRange && drawn >= flightRange.s0 - 0.5 && drawn < flightRange.s1;
    const flightSeen = !!flightRange && drawn < flightRange.s1 && flightRange.y1 > scrollY + 30 && flightRange.y0 < scrollY + innerHeight - 30;
    let skipTo = target - pace * 1.6;
    if (flightSeen) skipTo = Math.min(skipTo, Math.max(drawn, flightRange.s0));
    if (skipTo > drawn) drawn = skipTo;
    const gap = target - drawn;
    if (gap > 0.5) {
      let step = Math.min(gap, pace * Math.min(1, 0.25 + gap / 400) * dt);
      if (onFlight) step = Math.min(step, flightGlide() * Math.min(1, 0.35 + gap / 300) * dt);
      drawn += step; busy = true;
    }
    // the plane rides the ink's head along the Timeline, and takes off when the ink reaches the end
    if (flightRange) {
      const p = clamp01((drawn - flightRange.s0) / (flightRange.s1 - flightRange.s0));
      if (p > flightSent + 0.0005 || (p >= 1 && flightSent < 1)) { flightSent = p; setFlight(p); }
    }
    for (const d of drips) {
      if (!d.t0 && drawn >= d.s && d.y0 > scrollY - 40 && d.y0 < scrollY + innerHeight) d.t0 = now;
      if (d.t0 && now - d.t0 < 4200) busy = true;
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
  const { x, y, s: S, h, a, nx, ny, my, sy, n } = M;
  // the window of samples that can be on screen
  let lo = 0, hi = n - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (my[m] < top) lo = m + 1; else hi = m; }
  const i0 = lo;
  lo = i0; hi = n - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (sy[m] <= bottom) lo = m; else hi = m - 1; }
  let i1 = lo;
  // clip to the ink that is out
  lo = i0; hi = i1;
  if (S[i0] > drawn) return;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S[m] <= drawn) lo = m; else hi = m - 1; }
  i1 = lo;
  if (i1 - i0 < 1) return;
  const growing = !still && drawn < total - 1;
  const m = i1 - i0 + 1;
  for (let i = i0, j = 0; i <= i1; i++, j++) {
    // a slow wave travels along the ribbon
    let u = a[i] * (0.65 * Math.sin(S[i] / 88 - t * 1.0) + 0.35 * Math.sin(S[i] / 31 + t * 0.6));
    let hh = h[i];
    if (growing) {
      const dd = drawn - S[i];
      if (dd < 70) u += (1 - dd / 70) * h[i] * 0.25 * Math.sin(t * 3);
      if (dd < 46) hh *= 0.62 + 0.38 * (dd / 46);
    }
    if (S[i] < 30) hh *= 0.5 + 0.5 * (S[i] / 30);
    ox[j] = x[i] + nx[i] * u; oy[j] = y[i] + ny[i] * u; oh[j] = hh; os[j] = S[i];
  }
  normals(m);
  // the reel's grey cloud ribbon: ink hairline, flat cloud body
  band(c, m, (q) => q + 1.1, rgba(C.ink, 0.72), true, i0 === 0);
  band(c, m, (q) => q, C.cloud, true, i0 === 0);
  speckle(c, m, 0.72);
  // contour lines that follow the flow, hug one edge and break off; one of them vermilion
  contour(c, m, 0.42, rgba(C.ink, 0.5), 1.1, 1, 7);
  contour(c, m, -0.34, rgba(C.vermilion, 0.9), 1.05, 2, 0);
  contour(c, m, -0.74, rgba(C.paper, 0.5), 0.9, 3, 7);
}

function drawSpiral(c, sp, g, t) {
  const n = sp.lx.length, end = sp.len * g;
  const phi = still ? 0 : 0.1 * Math.sin(t * 0.7 + sp.seed) + 0.03 * Math.sin(t * 1.6 + sp.seed * 2);
  let m = 0;
  for (let j = 0; j < n && sp.ls[j] <= end; j++, m++) {
    const f = Math.pow(j / (n - 1), 1.3), ang = phi * f * (sp.up ? 1 : -1), ca = Math.cos(ang), sa = Math.sin(ang);
    ox[m] = sp.x + sp.lx[j] * ca - sp.ly[j] * sa; oy[m] = sp.y + sp.lx[j] * sa + sp.ly[j] * ca;
    oh[m] = sp.lh[j] * (g < 1 ? Math.min(1, 0.6 + 0.4 * ((end - sp.ls[j]) / 30)) : 1); os[m] = sp.ls[j] + sp.seed * 97;
  }
  if (m < 2) return;
  normals(m);
  // a curl: flat fill inside a pale halo inside a hairline (the reel's cloud scarf and tendrils)
  const halo = (q) => Math.max(1.4, Math.min(3.6, q * 0.34));
  band(c, m, (q) => q + halo(q) + 1, rgba(C.ink, 0.66), true, false);
  band(c, m, (q) => q + halo(q), sp.look === 'blush' ? C.mist : C.paper, true, false);
  band(c, m, (q) => q, sp.look === 'blush' ? C.blush : C.marble, true, false);
  if (sp.look === 'marble') inkMarks(c, m); else contour(c, m, 0.3, rgba(C.vermilion, 0.75), 0.9, 5, 6);
}

function normals(m) {
  for (let j = 0; j < m; j++) {
    const a = Math.max(0, j - 2), b = Math.min(m - 1, j + 2);
    const tx = ox[b] - ox[a], ty = oy[b] - oy[a], tl = Math.hypot(tx, ty) || 1;
    onx[j] = -ty / tl; ony[j] = tx / tl;
  }
}

// one filled band along the scratch path; f gives its half-width from the ribbon's
function band(c, m, f, fill, head, tail) {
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

const hash = (v) => { const x = Math.sin(v * 12.9898) * 43758.5453; return x - Math.floor(x); };

// A drawn line inside the band at offset k (a fraction of the half-width): it runs in strokes of
// 140 to 440px with gaps between, and each stroke tapers in and out. Skipped where the band is
// narrower than minH (on a phone's margin only the vermilion one shows).
function contour(c, m, k, col, w, seed, minH) {
  c.fillStyle = col;
  const strokeAt = (sv) => {            // where in its stroke this point is: [0..1] or -1 in a gap
    const cyc = 260 + 180 * hash(seed);
    const ph = (sv + seed * 131) % (cyc * 2);
    const n = Math.floor(ph / cyc), local = ph - n * cyc;
    const on = cyc * (0.55 + 0.4 * hash(n * 7.1 + seed));
    return local < on ? local / on : -1;
  };
  let open = false, L = [], R = [];
  const flush = () => {
    if (L.length > 2) { c.beginPath(); c.moveTo(L[0][0], L[0][1]); for (const p of L) c.lineTo(p[0], p[1]); for (let q = R.length - 1; q >= 0; q--) c.lineTo(R[q][0], R[q][1]); c.closePath(); c.fill(); }
    L = []; R = []; open = false;
  };
  for (let j = 0; j < m; j++) {
    if (oh[j] < minH) { if (open) flush(); continue; }
    const p = strokeAt(os[j]);
    if (p < 0) { if (open) flush(); continue; }
    const taper = Math.min(1, p / 0.12, (1 - p) / 0.2);
    const hw = (w * Math.max(0.15, taper)) / 2;
    const cx = ox[j] + onx[j] * oh[j] * k, cy = oy[j] + ony[j] * oh[j] * k;
    L.push([cx + onx[j] * hw, cy + ony[j] * hw]); R.push([cx - onx[j] * hw, cy - ony[j] * hw]); open = true;
  }
  flush();
}

// fine pale specks in the fill, like the mineral pigment in the reel's clouds
function speckle(c, m, spread) {
  c.fillStyle = rgba(C.paper, 0.42);
  for (let j = 0; j < m; j += 2) {
    const v = Math.floor(os[j] / 6);
    if (os[j] % 6 > 3 || oh[j] < 6) continue;
    const off = (hash(v) * 2 - 1) * spread * oh[j], r = 0.5 + hash(v + 0.5) * 0.7;
    c.fillRect(ox[j] + onx[j] * off - r / 2, oy[j] + ony[j] * off - r / 2, r, r);
  }
}

// small dark marks along a marbled-blue curl, like the brushed characters on the reel's tendrils
function inkMarks(c, m) {
  c.strokeStyle = rgba(C.ink, 0.5); c.lineCap = 'round'; c.lineWidth = 1.1;
  for (let j = 6; j < m - 6; j += 9) {
    if (oh[j] < 4) break;
    const v = os[j] + j, off = (hash(v) - 0.5) * oh[j] * 0.9, len = 2 + hash(v + 1) * 3.5;
    const px = ox[j] + onx[j] * off, py = oy[j] + ony[j] * off, a = hash(v + 2) * Math.PI;
    c.beginPath(); c.moveTo(px - Math.cos(a) * len / 2, py - Math.sin(a) * len / 2); c.lineTo(px + Math.cos(a) * len / 2, py + Math.sin(a) * len / 2); c.stroke();
  }
}

// ---------- ink drops ----------
// On the reel's timing: a drop gathers under the turn (0.7s), pours on a thread in about 0.4s,
// the pool grows steadily for 1.6s while the thread still feeds it, then the thread thins, breaks
// into beads and draws back up (0.9s). Under reduced motion only the pooled blot is drawn.
const TG = 700, TF = 420, TP = 1600, TR = 900;
function drawDrip(c, d, now) {
  const T = still ? 1e9 : d.t0 ? now - d.t0 : -1;
  if (T < 0) return;
  const ink = rgba(C.ink, 0.92);
  c.fillStyle = ink;
  const tl = TG + TF, tb = tl + TP;          // landed, thread breaks
  const grow = clamp01(T / TG), back = clamp01((T - tb) / TR);
  // the bead at the top, which shrinks as the thread draws back into it
  const rb = d.d * smooth(grow) * (1 - back * 0.9);
  if (rb > 0.3 && back < 1) { c.beginPath(); c.ellipse(d.x, d.y0 + rb * 0.7, rb * 0.9, rb * 1.15, 0, 0, TAU); c.fill(); }
  // the thread: pours (accelerating), feeds the pool, then breaks and draws back up
  if (T >= TG && back < 1) {
    const k = clamp01((T - TG) / TF), front = T < tl ? d.y0 + (d.y1 - d.y0) * k * k : d.y1;
    const thin = T < tl ? 1 : Math.max(0.45, 1 - (T - tl) / TP * 0.55);
    const bot = back > 0 ? d.y1 - (d.y1 - d.y0) * back * back : front;
    const solidTo = back > 0 ? bot - (bot - d.y0) * 0.3 : bot;
    const w0 = 1.3 * thin, w1 = 0.8 * thin;
    if (solidTo > d.y0 + 1) {
      c.beginPath();
      c.moveTo(d.x - w0, d.y0); c.lineTo(d.x + w0, d.y0); c.lineTo(d.x + w1, solidTo); c.lineTo(d.x - w1, solidTo); c.closePath(); c.fill();
    }
    if (back > 0) for (let q = 1; q <= 3; q++) { c.beginPath(); c.arc(d.x, solidTo + ((bot - solidTo) * q) / 4, (1 + 0.2 * q) * thin, 0, TAU); c.fill(); }
    if (T < tl) { c.beginPath(); c.ellipse(d.x, front, d.d * 0.8, d.d * (0.8 + 0.5 * k), 0, 0, TAU); c.fill(); }
  }
  // the pool grows steadily (no overshoot) and bleeds a little into the paper
  if (T >= tl) {
    const k = clamp01((T - tl) / TP), e = 1 - Math.pow(1 - k, 2.2);
    const R = d.R * (0.25 + 0.75 * e);
    blob(c, d.x, d.y1, R * 1.7, d.seed + 2, rgba(C.ink, (0.1 * e).toFixed(3)));
    blob(c, d.x, d.y1, R, d.seed, ink);
    c.fillStyle = ink;
    const a0 = d.seed * 2.3;
    for (let j = 0; j < 2; j++) {
      const ang = a0 + j * 0.5, dist = d.R * (1.55 + j * 0.5), rad = (j ? 0.9 : 1.3) * (d.R / 8 + 0.4) * Math.min(1, k * 4);
      c.beginPath(); c.arc(d.x + Math.cos(ang) * dist, d.y1 + Math.sin(ang) * dist, rad, 0, TAU); c.fill();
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
