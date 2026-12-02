// The ink ribbon: one brush stroke of indigo paint that flows down the page as you scroll, in the
// site's ink-and-paint look (colours from css/tastebook.css and css/site.css):
//  - it is painted, not outlined: a dry brush of many hairs laid side by side along the stroke. A few
//    broad soft hairs lay a thin marbled-blue wash; thin indigo hairs streak over it, some darker ones
//    pool along the edges, and one vermilion hair shows here and there. Each hair breaks off and starts
//    again, more often at the edges (so they are ragged) and where the brush runs dry; the paint loads
//    and thins along the length, so the value varies, and toward the end it thins and leaves gaps;
//  - the stroke's width breathes along its length; it starts and ends in a tapered flick, the hairs
//    lifting off one after another, and the head narrows to the brush's tip while it is laid down;
//  - it pours out from under the hero and unrolls steadily as you scroll; at each seam between sections
//    it sweeps across the open sky in a wave and flicks off curls of lighter paint (marbled blue, or a
//    warm rose) that unroll as it passes, then runs down the margin, alternating sides;
//  - where it turns out of a margin a drop of ink gathers, pours on a thread and pools into a blot,
//    on the reel's timing;
//  - it ends in one large curl over the night footer, where the paint lightens so it shows on the dark.
// Paint stays where it is put, so nothing sways; the hairs are laid out once per layout (seeded from
// their place along the stroke, so they look the same every frame) and the canvas is only repainted
// when the page scrolls or the ink moves.
// One fixed, screen-sized canvas above the section skies and under their content (.wrap is z 2),
// so cards hide it and it shows in the open sky. Under prefers-reduced-motion it is drawn whole and
// still, with the blots already pooled.
import { reducedMotion, isPhone } from './util.js';
import { setFlight, flightByInk, flightGlide } from './home.js';

// the palette, read from the CSS tokens when the ribbon is built (these are the fallbacks)
const C = { ink: '#0B0D0F', paper: '#F7F1EC', mist: '#D0D4E5', blush: '#F3D3D1', marble: '#7481AD', vermilion: '#A9483B',
  deep: '#1E2033', indigo: '#2B3558', blue: '#3A4FA0' };
const rgba = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`; };
// a colour part of the way to another, as #rrggbb
const mix = (h1, h2, k) => {
  const a = parseInt(h1.slice(1), 16), b = parseInt(h2.slice(1), 16);
  const ch = (sh) => Math.round(((a >> sh) & 255) * (1 - k) + ((b >> sh) & 255) * k);
  return '#' + ((1 << 24) + (ch(16) << 16) + (ch(8) << 8) + ch(0)).toString(16).slice(1);
};
function readPalette() {
  const cs = getComputedStyle(document.documentElement);
  for (const [k, v] of Object.entries({ ink: '--tb-ink', paper: '--tb-paper-solid', mist: '--tb-mist', blush: '--tb-blush', marble: '--tb-marble', vermilion: '--tb-vermilion',
    deep: '--ink', indigo: '--ink-2', blue: '--blue' })) {
    const val = cs.getPropertyValue(v).trim();
    if (/^#[0-9a-f]{6}$/i.test(val)) C[k] = val;
  }
}
const TIP = 0.62;          // the ribbon's head follows this point of the screen
const TAU = Math.PI * 2;
const HEAD = 90;           // while the stroke is being laid down, its last 90px narrow to the brush's tip

let canvas, ctx, home, dpr = 1, raf = 0, still = false;
let M = null;              // the main ribbon: x, y, s, key, h, nx, ny, P (its paint)
let spirals = [], drips = [];
let flightRange = null, flightSent = 0;   // the stretch of ink that runs along the Timeline's contrail
let total = 0, drawn = 0, target = 0, maxTip = 0, lastT = 0, lastScroll = -1, lastDrawn = -1, dirty = true;
// scratch buffers for the right-hand edge of the hair being drawn
let rx = new Float32Array(2048), ry = new Float32Array(2048);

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

  const X = [], Y = [], Q = [], HM = [], TP = [];
  const ramps = [];                                // [i0, i1, key0, key1]: stretches whose scroll key runs evenly along them
  let px = 0, py = 0, side = sides[0];
  const push = (x, y, q, tp = 1) => { X.push(x); Y.push(y); Q.push(q); HM.push(side.hm); TP.push(tp); };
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
    spirals.push({ i: at.i, x: X[at.i], y: Y[at.i], lx, ly, lh, ls, len: ls[n - 1], up, look: k % 3 === 2 ? 'rose' : 'blue', seed: r() * 10,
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
  const h = new Float32Array(n), nx = new Float32Array(n), ny = new Float32Array(n);
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
  const L = s[n - 1];
  for (let i = 0; i < n; i++) {
    key[i] = y[i];
    const q = smooth(Q[i]), sv = s[i];
    // the brush's width breathes along the stroke, with a little unevenness of the hand
    h[i] = (HM[i] + (hs - HM[i]) * q) * (0.8 + 0.14 * Math.sin(sv / 170) + 0.07 * Math.sin(sv / 53 + 1)) * (0.94 + 0.12 * vnoise(sv / 38, 7)) * TP[i]
      * (0.3 + 0.7 * smooth(Math.min(1, sv / 60)))               // it starts from the brush's tip
      * (0.05 + 0.95 * smooth(Math.min(1, (L - sv) / 170)));     // and ends in a flick
    const i0 = Math.max(0, i - 2), i1 = Math.min(n - 1, i + 2);
    const tx = x[i1] - x[i0], ty = y[i1] - y[i0], tl = Math.hypot(tx, ty) || 1;
    nx[i] = -ty / tl; ny[i] = tx / tl;
  }
  for (const [i0, i1, k0, k1] of ramps) {
    const L = s[i1] - s[i0] || 1;
    for (let i = i0; i <= i1; i++) key[i] = k0 + ((k1 - k0) * (s[i] - s[i0])) / L;
  }
  for (let i = 0; i < n; i++) key[i] = Math.min(maxKey, i ? Math.max(key[i], key[i - 1]) : key[i]);
  M = { x, y, s, key, h, nx, ny, n, nightTop };
  // the paint: the brush's hairs laid along the stroke, once per layout. The paint loads and thins
  // along the stroke, and runs out toward its end.
  const tone = { wash: mix(C.marble, C.blue, 0.3), body: C.blue, body2: C.indigo, deep: C.deep, warm: C.vermilion };
  const load = (sv) => clamp01(0.6 + 0.2 * Math.sin(sv / 610 + 0.7) + 0.45 * (vnoise(sv / 240, 3) - 0.5)) * (0.3 + 0.7 * smooth(Math.min(1, (L - sv) / 1100)));
  M.P = paintStroke({ x, y, s, w: h, nx, ny, n, step: 3 }, brush(phone ? 13 : 24, tone, 1), load, nightTop, 0, HEAD);
  spirals.forEach((sp) => {
    sp.s0 = s[sp.i];
    // a curl is a flick of lighter paint off the stroke: loaded at its root, thinning toward its tip
    const m = sp.lx.length, cx = new Float32Array(m), cy = new Float32Array(m), cw = new Float32Array(m);
    for (let j = 0; j < m; j++) {
      cx[j] = sp.x + sp.lx[j]; cy[j] = sp.y + sp.ly[j];
      cw[j] = sp.lh[j] * (0.45 + 0.55 * smooth(Math.min(1, sp.ls[j] / 14))) * (0.06 + 0.94 * smooth(Math.min(1, (sp.len - sp.ls[j]) / (sp.len * 0.32))));
    }
    const ct = sp.look === 'rose'
      ? { wash: mix(C.blush, C.vermilion, 0.3), body: mix(C.vermilion, C.marble, 0.35), body2: C.marble, deep: mix(C.vermilion, C.deep, 0.45), warm: C.vermilion }
      : { wash: mix(C.marble, C.paper, 0.2), body: C.marble, body2: mix(C.marble, C.blue, 0.5), deep: C.indigo, warm: C.vermilion };
    sp.P = paintStroke(strokeOf(cx, cy, cw, 1), brush(phone ? 7 : 10, ct, 3 + sp.seed, 1.7), (sv) => 0.95 - 0.55 * (sv / sp.len), Infinity, 1 + sp.seed, 36);
  });
  if (flightRange) { flightRange.s0 = s[flightRange.i0]; flightRange.s1 = s[flightRange.i1]; }
  flightByInk(!!flightRange);
  drips.forEach((d) => { d.s = s[d.i] + 40; });
  total = s[n - 1];
  maxTip = Math.max(maxTip, scrollY + innerHeight * TIP);
  target = still ? total : targetFor(maxTip);
  if (still || first || drawn > total) drawn = still ? total : target;
  dirty = true;
  prebuild();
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
  // Paint stays put, so the canvas is only repainted when the page scrolls, the ink moves or a drop falls;
  // when nothing moves the loop rests until the next scroll, resize or relayout wakes it.
  if (scrolled || busy || dirty || drawn !== lastDrawn) { paint(now); lastScroll = scrollY; lastDrawn = drawn; dirty = false; }
  if (!still && busy) wake(); else lastT = 0;
}

function paint(now) {
  const c = ctx, top = scrollY, bottom = scrollY + innerHeight;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, innerWidth, innerHeight);
  c.translate(0, -top);
  // curls first, so the main stroke is painted over their roots
  for (const sp of spirals) {
    if (sp.y1 < top - 20 || sp.y0 > bottom + 20) continue;
    const g = still ? 1 : clamp01((drawn - sp.s0) / (sp.len * 0.95));
    if (g > 0.02) drawStroke(c, sp.P, sp.len * g, top, bottom, g < 1);
  }
  drawStroke(c, M.P, drawn, top, bottom, !still && drawn < total - 1);
  for (const d of drips) if (d.y0 < bottom + 20 && d.y1 > top - 30) drawDrip(c, d, now);
}

// ---------- paint ----------
const hash = (v) => { const x = Math.sin(v * 12.9898) * 43758.5453; return x - Math.floor(x); };
// smooth 1D value noise in [0, 1]
function vnoise(v, seed) {
  const i = Math.floor(v), f = v - i, k = seed * 17.17;
  const a = hash(i * 1.37 + k), b = hash((i + 1) * 1.37 + k);
  return a + (b - a) * f * f * (3 - 2 * f);
}

// a path to paint along: points, their arc length and normals, and the stroke's half-width at each
function strokeOf(x, y, w, step) {
  const n = x.length, s = new Float32Array(n), nx = new Float32Array(n), ny = new Float32Array(n);
  for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
  for (let i = 0; i < n; i++) {
    const i0 = Math.max(0, i - 2), i1 = Math.min(n - 1, i + 2);
    const tx = x[i1] - x[i0], ty = y[i1] - y[i0], tl = Math.hypot(tx, ty) || 1;
    nx[i] = -ty / tl; ny[i] = tx / tl;
  }
  return { x, y, s, w, nx, ny, n, step };
}

// The brush: broad soft hairs that lay a thin wash, thin hairs that leave the dry-brush streaks (some
// darker, pooling along the edges) and one warm vermilion hair. o: where across the stroke (-1 to 1),
// f: half-width as a share of the stroke's, a: opacity, wa, wp, ph: how the hair wanders across the stroke.
function brush(count, tone, seed, fat = 1) {
  const h = (k) => hash(seed * 31.7 + k * 1.618);
  const out = [];
  const add = (o, f, col, a, kind) => out.push({ o, f, col, a, kind, tone, edge: Math.min(1, Math.abs(o)),
    wa: 0.03 + 0.06 * h(out.length + 700), wp: 60 + 150 * h(out.length + 800), ph: 10 * h(out.length + 900) });
  const nWash = Math.max(3, Math.round(count * 0.28));
  // the wash stays inside the stroke, so its edges are left to the thin hairs, which break up there
  for (let b = 0; b < nWash; b++) add(-0.56 + (1.12 * (b + 0.5)) / nWash + (h(b) - 0.5) * 0.18, 0.24 + 0.1 * h(b + 50), tone.wash, 0.36 + 0.18 * h(b + 90), 'wash');
  const nThin = count - nWash - 1;
  for (let b = 0; b < nThin; b++) {
    const o = -1 + (2 * (b + 0.5)) / nThin + (h(b + 200) - 0.5) * (1.5 / nThin);
    const dark = h(b + 300) < 0.16 && Math.abs(o) < 0.8;
    add(o, (0.05 + 0.09 * h(b + 400) ** 2) * fat, dark ? tone.deep : h(b + 500) < 0.5 ? tone.body : tone.body2, dark ? 0.45 + 0.25 * h(b + 600) : 0.38 + 0.36 * h(b + 600), dark ? 'deep' : 'thin');
  }
  add(0.22 + 0.3 * h(990), 0.045, tone.warm, 0.5, 'warm');
  return out;
}

// Lays each hair along the stroke as runs of paint with gaps between: longer runs where the brush is
// loaded (load(s) near 1), more and longer gaps where it runs dry and at the stroke's edges. The hairs
// set down and lift off a little apart, the outer ones first, so the ends are ragged. All of it comes
// from the hair's number and its place along the stroke, so it is the same every time it is drawn.
// Below nightY the paint is lightened, so it shows on the night's dark.
function paintStroke(P, hairs, load, nightY, seed0, head) {
  const { s, n, y, w } = P, L = s[n - 1];
  const idx = (sv) => { let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (s[m] < sv) lo = m + 1; else hi = m; } return lo; };
  const runs = [];
  hairs.forEach((br, b) => {
    const seed = b * 131.1 + seed0 * 57.3;
    const h = (k) => hash(seed + k * 0.917);
    let k = 1;
    let a = h(k++) * Math.min(26, L * 0.04) * br.edge;
    const end = L - h(k++) * Math.min(20 + 120 * br.edge, L * 0.12) * (br.kind === 'wash' ? 1.3 : 1);
    while (a < end && k < 6000) {
      const ld = load(a);
      const on = br.kind === 'warm' ? 30 + 110 * h(k++) : (br.kind === 'wash' ? 180 + 420 * h(k++) : 60 + 360 * h(k++)) * (0.4 + ld) * (1 - 0.45 * br.edge);
      const b1 = Math.min(end, a + Math.max(12, on));
      const i0 = idx(a), i1 = Math.min(n - 1, idx(b1));
      if (i1 - i0 >= 2) {
        let y0 = Infinity, y1 = -Infinity, wm = 0;
        for (let i = i0; i <= i1; i++) { if (y[i] < y0) y0 = y[i]; if (y[i] > y1) y1 = y[i]; if (w[i] > wm) wm = w[i]; }
        const ldm = load((a + b1) / 2), len = b1 - a;
        let col = br.col, alpha = Math.min(0.95, br.a * (0.6 + 0.4 * ldm) * (0.8 + 0.4 * h(k++)));
        // a thin hair's value changes from run to run: darker where the paint pools, lighter where it thins
        if (br.kind === 'thin') col = h(k++) < 0.2 + 0.6 * ldm ? (h(k++) < 0.45 ? br.tone.body2 : br.tone.body) : br.tone.wash;
        const night = clamp01(((y0 + y1) / 2 - nightY - 140) / 90);
        if (night > 0) { col = mix(col, C.mist, 0.8 * night); alpha = Math.min(0.9, alpha * (1 + 0.6 * night)); }
        runs.push({ br, i0, i1, s0: a, s1: b1, y0: y0 - 1.3 * wm - 2, y1: y1 + 1.3 * wm + 2, col, alpha,
          tin: Math.min(len * 0.35, 5 + 18 * h(k++)), tout: Math.min(len * 0.45, 10 + 45 * h(k++)), path: null });
      }
      // a gap: short and frequent at the edges, longer where the brush runs dry
      let gap = (2 + 24 * h(k++)) * (1.5 - ld) * (1 + 2.4 * br.edge);
      if (br.kind === 'warm') gap += 80 + 320 * h(k++);
      else if (h(k++) > 0.5 + 0.5 * ld) gap += 25 + 100 * h(k++);
      if (br.kind === 'wash') gap *= 0.35;
      a = b1 + gap;
    }
  });
  return { ...P, runs, L, head, load };
}

// One run of one hair as a filled shape: its centre wanders a little across the stroke, and it tapers
// to a point at both ends. Past `reveal` nothing is drawn, and within `head` px of it the stroke narrows
// to the brush's tip.
function runPath(P, r, reveal, head) {
  const { x, y, s, w, nx, ny, step, load } = P, br = r.br;
  const lim = Math.min(r.s1, reveal);
  let e = r.i1;
  while (e > r.i0 && s[e] > lim) e--;
  if (e - r.i0 < 1) return null;
  const path = new Path2D();
  let m = 0;
  for (let i = r.i0; ; i = Math.min(e, i + step)) {
    const sv = s[i];
    let t = Math.min((sv - r.s0) / r.tin, (r.s1 - sv) / r.tout, 1);
    t = t <= 0 ? 0 : Math.sqrt(t * (2 - t));
    let ww = w[i];
    if (head) { const dd = reveal - sv; if (dd < head) ww *= 0.12 + 0.88 * smooth(clamp01(dd / head)); }
    const o = br.o + br.wa * Math.sin(sv / br.wp + br.ph);
    // a loaded brush spreads its hairs into one body of paint; a dry one leaves them apart, as streaks
    const cx = x[i] + nx[i] * o * ww, cy = y[i] + ny[i] * o * ww, hw = Math.max(0.3, ww * br.f * (0.4 + 0.8 * load(sv))) * t;
    if (m) path.lineTo(cx + nx[i] * hw, cy + ny[i] * hw); else path.moveTo(cx + nx[i] * hw, cy + ny[i] * hw);
    if (m < rx.length) { rx[m] = cx - nx[i] * hw; ry[m] = cy - ny[i] * hw; m++; }
    if (i >= e) break;
  }
  for (let j = m - 1; j >= 0; j--) path.lineTo(rx[j], ry[j]);
  path.closePath();
  return path;
}

// In idle time after a layout, build the shapes of every run ahead of need, so a jump down the page
// (the tree, the End key) finds them ready.
const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 400 }) : (f) => setTimeout(f, 60);
function prebuild() {
  const gen = M, strokes = [M.P, ...spirals.map((sp) => sp.P)];
  let si = 0, ri = 0;
  const step = () => {
    const end = performance.now() + 5;
    while (si < strokes.length && M === gen) {
      const P = strokes[si];
      if (ri >= P.runs.length) { si++; ri = 0; continue; }
      const r = P.runs[ri++];
      if (!r.path) r.path = runPath(P, r, Infinity, 0);
      if (performance.now() > end) break;
    }
    if (si < strokes.length && M === gen) idle(step);
  };
  idle(step);
}

// Paints a stroke up to `reveal` px along it, only the runs on screen. A run that is wholly laid down
// keeps its shape, so it is built once and reused; the ones at the brush's head are built each frame.
function drawStroke(c, P, reveal, top, bottom, growing) {
  const settled = growing ? reveal - P.head : reveal;
  for (const r of P.runs) {
    if (r.s0 >= reveal || r.y1 < top || r.y0 > bottom) continue;
    let path;
    if (r.s1 <= settled) path = r.path || (r.path = runPath(P, r, Infinity, 0));
    else path = runPath(P, r, reveal, growing ? P.head : 0);
    if (!path) continue;
    c.globalAlpha = r.alpha; c.fillStyle = r.col;
    c.fill(path);
  }
  c.globalAlpha = 1;
}

// ---------- ink drops ----------
// On the reel's timing: a drop gathers under the turn (0.7s), pours on a thread in about 0.4s,
// the pool grows steadily for 1.6s while the thread still feeds it, then the thread thins, breaks
// into beads and draws back up (0.9s). Under reduced motion only the pooled blot is drawn.
const TG = 700, TF = 420, TP = 1600, TR = 900;
function drawDrip(c, d, now) {
  const T = still ? 1e9 : d.t0 ? now - d.t0 : -1;
  if (T < 0) return;
  const ink = rgba(C.deep, 0.92);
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
    blob(c, d.x, d.y1, R * 1.7, d.seed + 2, rgba(C.deep, (0.1 * e).toFixed(3)));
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
