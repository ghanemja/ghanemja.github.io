// Scroll reveals: each section builds the way its CAD feature works, once, the first time it
// enters view. The ink versions live in css/sections-ink.css (they override the older rules in
// site.css): ink lines draw in with stroke-dashoffset, everything else is transform, opacity and
// clip-path. Under prefers-reduced-motion everything is shown in its final state.
//   every head  a hand-drawn ink line draws under the section heading
//   Mirror1     Try it here's mini screens open (css/showcase.css); All projects' bar rises with them
//   Planes      What I do: the open tab's ink reference plane draws, then its cards rise onto it
//   Sweep1      the contrail draws with scroll and the plane rides it (js/home.js setFlight)
//   Pattern1    each theme's cards rise in the first time its tab panel shows (the crane ripple plays
//               the first time the map opens, js/plot.js)
//   Fillet1     the recognition tabs rise, the open group's card rises, its corner fillet draws in ink, a shine sweeps it, items follow
//   the night  the stars twinkle in, then the "Contact me" bubble pops up over the dusk clouds
import { feature } from './data.js';
import { reducedMotion, isPhone } from './util.js';
import { flashBuilt } from './tree.js';
import { setFlight, onFlightDone, flightReady, revealStopsInView, layoutPlanes, inkDrivesFlight } from './home.js';
import { initClouds } from './clouds.js';

// How long each build runs before it is marked done (ms), at its designed pace.
const DUR = { hero: 1900, what: 1350, recog: 2000, notes: 1900 };
// A build starts 200px before its section scrolls into view and is played fast enough to be over in
// MAX_BUILD ms (the same choreography, sped up), so no card waits ghosted while the reader looks at it.
const AHEAD = '0px 0px 200px 0px';
const MAX_BUILD = 400;

// Speeds up every finite CSS animation the build just started inside el; returns the factor used.
function quicken(el) {
  if (!el.getAnimations) return 1;
  const anims = el.getAnimations({ subtree: true }).filter((a) => {
    const t = a.effect && a.effect.getComputedTiming();
    // the puzzle pieces snapping together (css/puzzle.css) keep their own pace, about a second
    return a.playState !== 'finished' && t && isFinite(t.endTime) && a.animationName !== 'pz-in' && !(typeof CSSTransition !== 'undefined' && a instanceof CSSTransition);
  });
  let end = 0;
  for (const a of anims) end = Math.max(end, a.effect.getComputedTiming().endTime);
  const rate = end > MAX_BUILD ? end / MAX_BUILD : 1;
  if (rate > 1) anims.forEach((a) => { a.playbackRate = rate; });
  return rate;
}

// when the last puzzle piece in el has landed (ms from now), so its panel's build waits for it
function puzzlePace(el) {
  if (!el.getAnimations) return 0;
  let end = 0;
  for (const a of el.getAnimations({ subtree: true })) {
    if (a.animationName !== 'pz-in') continue;
    const t = a.effect && a.effect.getComputedTiming();
    if (t && isFinite(t.endTime)) end = Math.max(end, t.endTime - (t.localTime || 0));
  }
  return end + 40;
}

export function motionOn() { return document.documentElement.classList.contains('motion'); }

export function initReveal() {
  const secs = [...document.querySelectorAll('[data-build]')];
  // The planes are sized to their cells; keep them in step with layout changes.
  layoutPlanes();
  const grid = document.querySelector('#what .wd-board');
  if (grid && 'ResizeObserver' in window) new ResizeObserver(() => layoutPlanes()).observe(grid);
  initClouds();
  const shelves = [...document.querySelectorAll('#shelves .shelf')];
  if (!motionOn()) {
    secs.forEach((s) => s.classList.add('built', 'done'));
    shelves.forEach((s) => s.classList.add('shelf-in', 'shelf-done'));
    setFlight(1);
    return;
  }
  // Each theme's panel builds on its own, the first time it comes into view (its tab is chosen).
  const sio = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      sio.unobserve(e.target);
      const shelf = e.target;
      shelf.classList.add('shelf-in');
      countUp(shelf, 100);
      requestAnimationFrame(() => { const rate = quicken(shelf); setTimeout(() => shelf.classList.add('shelf-done'), Math.max(1300 / rate, puzzlePace(shelf))); });
    }
  }, { rootMargin: AHEAD, threshold: 0 });
  shelves.forEach((s) => sio.observe(s));
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      build(e.target);
    }
  }, { rootMargin: AHEAD, threshold: 0 });
  secs.forEach((s) => io.observe(s));

  // The flight path follows scroll progress through the section.
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; trackFlight(); });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onFlightDone(() => { const sec = document.getElementById('path'); if (sec && sec.classList.contains('built')) finish(sec); else pendingPath = true; });
  trackFlight();
}

let pendingPath = false;

function trackFlight() {
  const flight = document.getElementById('flight');
  if (!flight || !flight.offsetParent) return;
  if (!flightReady()) { revealStopsInView(); return; }
  if (inkDrivesFlight()) return;   // the ink ribbon draws the flight path (js/ribbon.js)
  const r = flight.getBoundingClientRect();
  const vh = window.innerHeight;
  // From the flight block's top at 85% of the viewport to its top at 30%.
  const p = (vh * 0.85 - r.top) / (vh * 0.55);
  if (p > 0) setFlight(p);
}

function build(sec) {
  const key = sec.dataset.build;
  if (key === 'what') layoutPlanes();   // the open tab's plane, sized before it draws
  sec.querySelectorAll('.r-item').forEach((el, i) => el.style.setProperty('--i', String(i)));
  sec.classList.add('built');
  countUp(sec, 100);
  if (key === 'path') {
    requestAnimationFrame(() => quicken(sec));
    trackFlight();
    if (pendingPath) finish(sec);
    return; // finishes when the plane reaches "Next"
  }
  const ms = DUR[key] || 1200;
  if (key === 'hero') { setTimeout(() => finish(sec), ms); return; }   // the hero's own entrance keeps its pace
  requestAnimationFrame(() => { const rate = quicken(sec); setTimeout(() => finish(sec), ms / rate); });
}

function finish(sec) {
  if (sec.classList.contains('done')) return;
  sec.classList.add('done');
  const key = sec.dataset.build;
  if (feature(key)) flashBuilt(key);
}

// Numbers count up the first time they are seen. Only a visual copy counts (data-shown, drawn by
// .count.counting::after in css/site.css and left out of the accessible name): the element's own text,
// which screen readers, copy and find read, is the final number all along, and it reserves the width.
function countUp(root, delay) {
  // A shelf counts its own number when it arrives, not when its section starts building.
  const els = [...root.querySelectorAll('.count:not([data-counted])')].filter((el) => root.classList.contains('shelf') || !el.closest('.shelf'));
  els.forEach((el) => {
    el.dataset.counted = '1';
    const to = Number(el.dataset.to);
    if (!isFinite(to) || to <= 0) return;
    const fmt = /,/.test(el.textContent) ? (n) => n.toLocaleString('en-US') : (n) => String(n);
    el.dataset.shown = fmt(0);
    el.classList.add('counting');
    const dur = 650;
    let start = 0;
    const tick = (now) => {
      if (!start) start = now + delay;
      const x = Math.min(1, Math.max(0, (now - start) / dur));
      const e = 1 - Math.pow(1 - x, 3);
      el.dataset.shown = fmt(Math.round(to * e));
      if (x < 1) requestAnimationFrame(tick);
      else { el.classList.remove('counting'); delete el.dataset.shown; }
    };
    requestAnimationFrame(tick);
  });
}
