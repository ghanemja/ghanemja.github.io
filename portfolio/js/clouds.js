// Transitions between sections, and ambient cloud drift inside them.
//
// The transition is liquid ink (js/inkflow.js): a WebGL layer that rides on the seam between two
// sections, flows as marbled ink over the section you leave and condenses into clouds and ink
// outlines over the one you reach. Where WebGL is missing, the image cloud bank below is used.
//
// At each section boundary a bank of real soft clouds mixed with ink-outlined clouds rolls up from
// below as you scroll, covers briefly, then parts to the sides to reveal the next section. One fixed
// layer of about ten images is reused for every boundary; only transform and opacity change. A 1px
// sentinel at the top of each section and an IntersectionObserver switch the bank on only while a
// boundary is on screen; will-change is set only then. The bank never takes clicks, never covers
// content while you are not scrolling (it parts on its own when scrolling stops), and does not
// exist at all under prefers-reduced-motion. The motion is render() from the approved prototype
// (scratchpad ink-mock/motion.js), driven by each boundary's own scroll progress.
import { reducedMotion, isPhone } from './util.js';
import { createInk } from './inkflow.js';

const DIR = 'media/ink/clouds/';
// [src, x, y, width, side (-1 left, 1 right), depth, delay] on a 1440 x 900 frame (from the prototype, ten of them)
const DESK = [
  ['ink-bank-blue.webp', -260, -90, 1150, -1, 0.2, 0.30],
  ['real-cloud-dusk.webp', 560, -70, 1250, 1, 0.3, 0.32],
  ['real-cloud-gold.webp', -320, 100, 1300, -1, 0.5, 0.22],
  ['ink-bank-blush.webp', 640, 110, 1150, 1, 0.45, 0.24],
  ['real-cloud-day-a.webp', -120, 270, 1200, -1, 0.6, 0.14],
  ['ink-bank-dusk.webp', 560, 290, 1120, 1, 0.55, 0.16],
  ['ink-bank-gold.webp', -200, 450, 1080, -1, 0.75, 0.08],
  ['real-cloud-day-b.webp', -260, 610, 1250, -1, 0.9, 0],
  ['ink-bank-blush.webp', 620, 630, 1100, 1, 0.85, 0.02],
  ['real-puff-gold.webp', 360, 520, 440, -1, 1, 0.06]
];
// Phone: six wide clouds on a 390 x 844 frame.
const PHONE = [
  ['ink-bank-blue.webp', -230, -30, 720, -1, 0.3, 0.26],
  ['real-cloud-dusk.webp', -100, 130, 700, 1, 0.45, 0.2],
  ['ink-bank-blush.webp', -260, 300, 760, -1, 0.6, 0.12],
  ['real-cloud-gold.webp', -150, 460, 720, 1, 0.75, 0.06],
  ['ink-bank-dusk.webp', -240, 600, 780, -1, 0.9, 0],
  ['real-cloud-day-b.webp', -170, 720, 760, 1, 1, 0.03]
];

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const eo = (t) => 1 - Math.pow(1 - t, 3);
const ein = (t) => t * t;

let bank = null, fog = null, clouds = [], frame = null, ink = null, sentinels = [];
let active = new Set();
let raf = 0, current = null, rest = 0, lastScroll = 0, restFrom = 0;

export function initClouds() {
  if (reducedMotion()) return;
  initAmbient();
  initBank();
}

// Ambient clouds inside sections only drift while their section is on screen.
function initAmbient() {
  const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('in-view', e.isIntersecting)), { rootMargin: '10% 0px' });
  document.querySelectorAll('#home .sec').forEach((s) => io.observe(s));
}

function initBank() {
  if (bank) return;
  bank = document.createElement('div');
  bank.className = 'cloud-bank';
  bank.setAttribute('aria-hidden', 'true');
  fog = document.createElement('div');
  fog.className = 'bank-fog';
  bank.appendChild(fog);
  document.body.appendChild(bank);
  ink = createInk(bank, { phone: isPhone() });
  if (ink) bank.classList.add('ink'); else build();
  window.addEventListener('resize', () => { if (ink) ink.resize(); else build(); if (active.size) render(performance.now()); });

  // One sentinel at the top of every section after the hero; sections reordered by a
  // configuration carry their sentinel with them.
  const io = new IntersectionObserver((es) => {
    for (const e of es) { if (e.isIntersecting) active.add(e.target); else active.delete(e.target); }
    wake();
  }, { threshold: 0 });
  document.querySelectorAll('#home > .sec, #home > .night').forEach((s) => {
    let t = s.querySelector(':scope > .bank-sentinel');
    if (!t) { t = document.createElement('span'); t.className = 'bank-sentinel'; t.setAttribute('aria-hidden', 'true'); s.prepend(t); }
    sentinels.push(t);
    io.observe(t);
  });
  window.addEventListener('scroll', () => { lastScroll = performance.now(); wake(); }, { passive: true });
}

// (Re)lay out the images for the current viewport.
function build() {
  const phone = isPhone();
  const set = phone ? PHONE : DESK;
  const key = phone ? 'p' : 'd';
  const W = phone ? 390 : 1440, H = phone ? 844 : 900;
  const sx = window.innerWidth / W, sy = window.innerHeight / H;
  if (frame !== key) {
    clouds.forEach((c) => c.el.remove());
    clouds = set.map(([src, x, y, w, side, depth, delay]) => {
      const el = document.createElement('img');
      el.src = DIR + src; el.alt = ''; el.decoding = 'async'; el.draggable = false;
      bank.appendChild(el);
      return { el, x, y, w, side, depth, delay };
    });
    frame = key;
  }
  const k = Math.max(sx, sy * 0.9);
  clouds.forEach((c) => {
    c.el.style.width = `${Math.round(c.w * k)}px`;
    c.el.style.left = `${Math.round(c.x * sx)}px`;
    c.el.style.top = `${Math.round(c.y * sy)}px`;
  });
  bank._sx = sx; bank._sy = sy;
}

function wake() {
  if (!bank) return;
  const home = document.getElementById('home');
  const on = active.size > 0 && home && !home.hidden;
  bank.classList.toggle('on', on);
  if (on && !raf) raf = requestAnimationFrame(loop);
  if (!on) { current = null; rest = 0; }
}

function loop(now) {
  raf = 0;
  if (!bank.classList.contains('on')) return;
  render(now);
  raf = requestAnimationFrame(loop);
}

// The boundary closest to the middle of its pass decides the bank's progress p (0 to 1):
// p = 0 when the next section's top sits at the bottom of the screen, 1 when it reaches the top.
function progress() {
  const vh = window.innerHeight;
  let best = null, bestD = Infinity;
  for (const t of active) {
    const y = t.getBoundingClientRect().top;
    const p = (vh - y) / vh;
    if (p <= 0 || p >= 1) continue;
    const d = Math.abs(p - 0.45);
    if (d < bestD) { bestD = d; best = { t, p }; }
  }
  return best;
}

function render(now) {
  const t = now / 1000;
  const hit = progress();
  if (!hit) { hide(); return; }
  if (current !== hit.t) { current = hit.t; rest = 0; restFrom = 0; }
  const p = hit.p;
  if (ink) { ink.draw(p, now, Math.max(0, sentinels.indexOf(hit.t)) + 1, now - lastScroll > 220); return; }
  // Not scrolling for a moment while covered: part the bank so content is never left hidden.
  const idle = now - lastScroll > 220;
  if (idle && p > 0.08 && rest < 1) { if (!restFrom) restFrom = now; rest = clamp((now - restFrom) / 650); }
  else if (!idle) restFrom = 0;
  const b = ss(0.08, 0.42, p);
  const q = Math.max(ss(0.49, 0.78, p), eo(rest));
  const sx = bank._sx, sy = bank._sy;
  const phone = frame === 'p';
  clouds.forEach((c, j) => {
    const bj = clamp((b - c.delay) / (1 - c.delay));
    const lag = (1 - c.depth) * 0.15;
    const qj = clamp((q - lag) / (1 - lag));
    const ty = ((1 - eo(bj)) * (1000 + c.depth * 320) - ein(qj) * (120 + c.depth * 260)) * sy + Math.sin(t * 0.5 + j) * 6;
    const tx = c.side * ein(qj) * (800 + c.depth * 560) * (phone ? sx * 2.2 : sx) + Math.sin(t * 0.35 + j * 2.1) * 14;
    const sc = 1 + 0.06 * c.depth * bj + 0.25 * qj * c.depth;
    c.el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${sc.toFixed(3)})`;
    c.el.style.opacity = ((bj <= 0 ? 0 : 1) * (1 - ss(0.55, 1, qj))).toFixed(3);
  });
  fog.style.opacity = (0.92 * ss(0.28, 0.4, p) * (1 - ss(0.5, 0.6, p)) * (1 - eo(rest))).toFixed(3);
}

function hide() {
  if (ink) { ink.clear(); return; }
  clouds.forEach((c) => { c.el.style.opacity = '0'; });
  fog.style.opacity = '0';
}

// For tests and recordings: read-only state.
window.__cloudBank = () => ({ ink: !!ink, on: !!bank && bank.classList.contains('on'), rest, lastScroll, now: performance.now(), current: current ? current.parentElement.id : null, cover: bankCovering() });

// Is anything covering the page right now?
export function bankCovering() {
  if (!bank || !bank.classList.contains('on')) return 0;
  if (ink) return ink.coverage();
  return Math.max(Number(fog.style.opacity) || 0, ...clouds.map((c) => Number(c.el.style.opacity) || 0));
}
