// Scroll reveals: each section builds the way its CAD feature works, once, the first time it
// enters view. The ink versions live in css/sections-ink.css (they override the older rules in
// site.css): ink lines draw in with stroke-dashoffset, everything else is transform, opacity and
// clip-path. Under prefers-reduced-motion everything is shown in its final state.
//   every head  a hand-drawn ink line draws under the section heading
//   Planes      the ink reference planes draw, middle first, then the cards rise onto them
//   Extrude1    cards extrude from a dashed footprint, CADME first
//   Shell1      each card starts as a solid block, its middle hollows out to a thin wall, then its items
//               appear inside (open source and writing, js/social.js and css/social.css)
//   Sweep1      the contrail draws with scroll and the plane rides it (js/home.js setFlight)
//   Pattern1    the Start here cards unfold from a centre crease, one after another; each theme
//               shelf slides its cards in from the right as it arrives (the crane ripple now
//               plays the first time the map opens, js/plot.js)
//   Fillet1     each recognition card rises, its corner fillet draws in ink, a shine sweeps it, items follow
//   Appearance1 tiles wash from grey to colour, then the chips pop in
import { feature } from './data.js';
import { reducedMotion, isPhone } from './util.js';
import { flashBuilt } from './tree.js';
import { runPlotBuild } from './plot.js';
import { setFlight, onFlightDone, flightReady, revealStopsInView, layoutPlanes, inkDrivesFlight } from './home.js';
import { initClouds } from './clouds.js';

// How long each build runs before it is marked done (ms).
const DUR = { hero: 1900, open: 1500, pillars: 1350, research: 1600, recog: 2000, clock: 1750, notes: 1900 };

export function motionOn() { return document.documentElement.classList.contains('motion'); }

export function initReveal() {
  const secs = [...document.querySelectorAll('[data-build]')];
  // The planes are sized to their cells; keep them in step with layout changes.
  layoutPlanes();
  const grid = document.querySelector('#pillars .pillars');
  if (grid && 'ResizeObserver' in window) new ResizeObserver(() => layoutPlanes()).observe(grid);
  initClouds();
  const shelves = [...document.querySelectorAll('#shelves .shelf')];
  if (!motionOn()) {
    secs.forEach((s) => s.classList.add('built', 'done'));
    shelves.forEach((s) => s.classList.add('shelf-in', 'shelf-done'));
    setFlight(1);
    return;
  }
  // Each theme shelf builds on its own, the first time it comes into view.
  const sio = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      sio.unobserve(e.target);
      const shelf = e.target;
      shelf.classList.add('shelf-in');
      countUp(shelf, 200);
      setTimeout(() => shelf.classList.add('shelf-done'), 1300);
    }
  }, { rootMargin: '0px 0px -12% 0px', threshold: 0 });
  shelves.forEach((s) => sio.observe(s));
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      build(e.target);
    }
  }, { rootMargin: '0px 0px -18% 0px', threshold: 0 });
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
  if (key === 'pillars') {
    // Middle plane first, then left and right.
    layoutPlanes();
    const cards = [...sec.querySelectorAll('.pcell')];
    const order = [1, 0, 2];
    cards.forEach((c, i) => c.style.setProperty('--o', String(Math.max(0, order.indexOf(i)))));
  }
  sec.querySelectorAll('.r-item').forEach((el, i) => el.style.setProperty('--i', String(i)));
  sec.classList.add('built');
  countUp(sec, key === 'work' ? 350 : 250);
  if (key === 'path') {
    trackFlight();
    if (pendingPath) finish(sec);
    return; // finishes when the plane reaches "Next"
  }
  if (key === 'work') {
    setTimeout(() => finish(sec), runPlotBuild());
    return;
  }
  setTimeout(() => finish(sec), DUR[key] || 1200);
}

function finish(sec) {
  if (sec.classList.contains('done')) return;
  sec.classList.add('done');
  const key = sec.dataset.build;
  if (feature(key)) flashBuilt(key);
}

// Numbers count up the first time they are seen. The final width is reserved first,
// so nothing around them moves.
function countUp(root, delay) {
  // A shelf counts its own number when it arrives, not when its section starts building.
  const els = [...root.querySelectorAll('.count:not([data-counted])')].filter((el) => root.classList.contains('shelf') || !el.closest('.shelf'));
  els.forEach((el) => {
    el.dataset.counted = '1';
    const to = Number(el.dataset.to);
    if (!isFinite(to) || to <= 0) return;
    const fmt = /,/.test(el.textContent) ? (n) => n.toLocaleString('en-US') : (n) => String(n);
    // .count is always inline-block with tabular figures (css), so only its width is reserved here.
    el.style.minWidth = `${el.getBoundingClientRect().width}px`;
    el.textContent = fmt(0);
    const dur = 800;
    let start = 0;
    const tick = (now) => {
      if (!start) start = now + delay;
      const x = Math.min(1, Math.max(0, (now - start) / dur));
      const e = 1 - Math.pow(1 - x, 3);
      el.textContent = fmt(Math.round(to * e));
      if (x < 1) requestAnimationFrame(tick);
      else { el.textContent = fmt(to); el.style.minWidth = ''; }
    };
    requestAnimationFrame(tick);
  });
}
