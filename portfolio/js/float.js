// The floating hero: foil balloons as separate layers, animated in the page.
// Each balloon bobs and sways around its own tie point; the knot drifts; the hex part hangs from
// the knot and swings around its top; the strings are SVG paths redrawn every frame.
// Under prefers-reduced-motion everything stays still at t = 0. The loop pauses off screen.
import { D } from './data.js';
import { esc, reducedMotion } from './util.js';

const NS = 'http://www.w3.org/2000/svg';
const RISE = 40;            // entrance: balloons rise this many stage px into place
const RISE_MS = 900;
const easeOut = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

let items = [];
let knot = null, knotDot = null;
let box = null;
let running = false, visible = false, raf = 0, t0 = 0, enterAt = -1;

export function floatHTML() {
  const h = D.site.hero;
  return `<div class="float" id="float" role="img" aria-label="${esc(h.alt)}">
      <img class="float-sky" src="${esc(D.hero.sky)}" alt="" width="2880" height="1800" fetchpriority="high" decoding="async">
      <div class="float-fade"></div>
      <svg class="float-strings" id="float-strings" viewBox="0 0 1440 900" preserveAspectRatio="none" focusable="false" aria-hidden="true"></svg>
    </div>`;
}

export function initFloat() {
  box = document.getElementById('float');
  if (!box || box.dataset.ready) return;
  box.dataset.ready = '1';
  const man = D.hero;
  const cfg = D.site.hero.float;
  const rows = D.site.hero.bom.rows;
  const svg = document.getElementById('float-strings');
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const letters = man.layers.filter((L) => L.id.startsWith('letter'));

  items = man.layers.map((L) => {
    const n = cfg.rows[L.id] || 0;
    const el = document.createElement(n ? 'a' : 'div');
    el.className = 'lay ' + (L.id.startsWith('letter') ? 'lay-letter' : L.id === 'part' ? 'lay-part' : 'lay-obj');
    if (n) { el.href = rows[n - 1].href; el.tabIndex = -1; el.dataset.n = String(n); el.setAttribute('aria-hidden', 'true'); }
    el.style.left = `${(L.x / 1440) * 100}%`;
    el.style.top = `${(L.y / 900) * 100}%`;
    el.style.width = `${(L.w / 1440) * 100}%`;
    el.style.height = `${(L.h / 900) * 100}%`;
    const tie = L.tie || [L.x + L.w / 2, L.y + L.h];
    el.style.transformOrigin = `${((tie[0] - L.x) / L.w) * 100}% ${((tie[1] - L.y) / L.h) * 100}%`;
    el.innerHTML = `<img src="${esc(L.src)}" alt="" draggable="false" decoding="async">` +
      (cfg.tags[L.id] ? `<span class="ctag" data-n="${n}" style="left:${cfg.tags[L.id][0]}%;top:${cfg.tags[L.id][1]}%">${n}</span>` : '');
    const isPart = L.id === 'part';
    const path = document.createElementNS(NS, 'path');
    svg.appendChild(path);
    // Same seeded parameters, in the same order, as the approved prototype.
    const it = { L, el, tie, path, isPart, a: isPart ? 0 : 4 + rnd() * 5, w: 0.45 + rnd() * 0.35, p: rnd() * 6.28, r: isPart ? 2.2 : 0.8 + rnd() * 1.6, w2: 0.35 + rnd() * 0.3, p2: rnd() * 6.28, lift: 0, hover: false };
    // Entrance stagger: letters left to right, then the objects, then the weight.
    const li = letters.indexOf(L);
    it.delay = li >= 0 ? li * 70 : isPart ? 420 : 300 + (L.x / 1440) * 220;
    return it;
  });
  // Letters and objects first, the weight last, so it hangs in front of the strings.
  items.filter((i) => !i.isPart).forEach((i) => box.appendChild(i.el));
  items.filter((i) => i.isPart).forEach((i) => box.appendChild(i.el));
  knotDot = document.createElementNS(NS, 'circle');
  knotDot.setAttribute('r', '3');
  knotDot.setAttribute('class', 'knot');
  svg.appendChild(knotDot);
  knot = man.knot;

  for (const it of items) {
    if (it.isPart) continue;
    it.el.addEventListener('pointerenter', () => { it.hover = true; poke(); });
    it.el.addEventListener('pointerleave', () => { it.hover = false; poke(); });
  }

  const io = new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); sync(); }, { threshold: 0 });
  io.observe(box);
  document.addEventListener('visibilitychange', sync);
  if (enterAt < 0) enterAt = reducedMotion() || document.documentElement.classList.contains('no-motion') ? -2 : performance.now();
  draw(0);
}

// The row-and-tag link also lifts the object (hot class from wireHero).
export function poke() { if (!running) draw(running ? performance.now() : 0, true); }

function sync() {
  const should = visible && !document.hidden && !reducedMotion();
  if (should && !running) {
    running = true;
    if (!t0) t0 = performance.now();
    raf = requestAnimationFrame(loop);
  } else if (!should && running) {
    running = false;
    cancelAnimationFrame(raf);
  }
  if (box) box.dataset.running = String(running);
}

function loop(now) {
  if (!running) return;
  draw(now);
  raf = requestAnimationFrame(loop);
}

function draw(now, instant) {
  const still = reducedMotion() || !running;
  const t = still ? 0 : (now - t0) / 1000;
  const since = enterAt >= 0 ? now - enterAt : 1e9;
  const [kx0, ky0] = knot;
  const knotRise = enterAt >= 0 ? RISE * (1 - easeOut((since - 200) / RISE_MS)) : 0;
  const kx = kx0 + 3 * Math.sin(t * 0.6);
  const ky = ky0 + 2.5 * Math.sin(t * 0.8 + 1) + knotRise;
  knotDot.setAttribute('cx', kx.toFixed(1));
  knotDot.setAttribute('cy', ky.toFixed(1));
  for (const i of items) {
    const L = i.L;
    if (i.isPart) {
      const dx = kx - kx0, dy = ky - ky0, rot = still ? 0 : i.r * Math.sin(t * 0.9);
      i.el.style.transform = `translate(${((dx / L.w) * 100).toFixed(3)}%, ${((dy / L.h) * 100).toFixed(3)}%) rotate(${rot.toFixed(3)}deg)`;
      i.path.setAttribute('d', `M${kx.toFixed(1)} ${ky.toFixed(1)} L${(i.tie[0] + dx).toFixed(1)} ${(i.tie[1] + dy).toFixed(1)}`);
      continue;
    }
    const want = i.hover || i.el.classList.contains('hot') ? 6 : 0;
    i.lift = instant || still ? want : i.lift + (want - i.lift) * 0.18;
    const rise = enterAt >= 0 ? RISE * (1 - easeOut((since - i.delay) / RISE_MS)) : 0;
    const dy = (still ? 0 : i.a * Math.sin(t * i.w + i.p)) - i.lift + rise;
    const rot = still ? 0 : i.r * Math.sin(t * i.w2 + i.p2);
    i.el.style.transform = `translate(0, ${((dy / L.h) * 100).toFixed(3)}%) rotate(${rot.toFixed(3)}deg)`;
    const tx = i.tie[0], ty = i.tie[1] + dy, mx = (tx + kx) / 2, my = (ty + ky) / 2 + 4;
    i.path.setAttribute('d', `M${tx.toFixed(1)} ${ty.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${kx.toFixed(1)} ${ky.toFixed(1)}`);
  }
}
