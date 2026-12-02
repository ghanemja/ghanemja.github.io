// Boot, routing (#/p/<id>), scroll tracking and the document tabs.
import { load, D, proj, featureOf } from './data.js';
import { S, initTree, render as renderTree, preloadBuilds, closeDrawer, clearBuildStatus } from './tree.js';
import { renderHome, layoutFlight, wireHero, reorderHome, orderPillars, SECTION_KEYS } from './home.js';
import { renderPlot, setFilters, applyEmphasis } from './plot.js';
import { C, resolve, currentOrder, readSaved, save, clearSaved, currentFile } from './config.js';
import { initPersona, fileGlyph } from './persona.js';
import { renderProject } from './project.js';
import { initPalette, openPalette, kbdLabel } from './palette.js';
import { initTour, startTour, endTour, tourActive } from './tour.js';
import { $, $$, esc, scrollToEl, reducedMotion } from './util.js';
import { initReveal } from './reveal.js';
import { icon } from './icons.js';
import { initFavicon } from './favicon.js';
import { initSocial } from './social.js';

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

let homeScroll = 0;
let projIO = null;

const nav = {
  section(key) {
    if (S.view === 'project') { location.hash = '#' + key; return; }
    scrollToEl(document.getElementById(key));
  },
  target(id) {
    if (S.view === 'project') { location.hash = '#' + id; return; }
    scrollToEl(document.getElementById(id), { block: id.startsWith('stop') || id.startsWith('tile') ? 'center' : 'start' });
  },
  project(id) { location.hash = '#/p/' + id; },
  // a theme (or group) from the tree or the search: All work shows just that one, in the grid,
  // and scrolls to its heading (js/plot.js)
  cluster(k) {
    setFilters([k], { theme: true });
    nav.target('shelf-' + k);
  },
  part(i) {
    const el = document.querySelector(`#project [data-part="${i}"]`);
    if (el) scrollToEl(el);
  },
  configure(value) { configure(value); },
  resetConfig() { resetConfig(); },
  tour() { startTour(); }
};

// ---------- configurations: Janelle rebuilds for whoever is visiting ----------
let toastTimer = 0;
function toast(text) {
  const t = $('#toast');
  t.innerHTML = `<span class="toast-dot" aria-hidden="true">●</span><span>${esc(text)}</span>`;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 5200);
}

function syncChooser() {
  const a = C.active;
  $$('.vchip[data-config]').forEach((b) => b.setAttribute('aria-pressed', String(!!a && a.preset && a.id === b.dataset.config)));
  const input = $('#into');
  if (input) input.value = a && !a.preset ? a.query : '';
}

// Reorders the sections, the tree and the pillar cards, and sets crane emphasis.
function applyConfig(cfg) {
  C.active = cfg;
  clearBuildStatus();
  const order = currentOrder();
  reorderHome(order);
  orderPillars(cfg ? cfg.pillarFirst : null);
  applyEmphasis();
  syncChooser();
  layoutFlight();
  renderTree();
}

function afterRebuild(text) {
  toast(text);
  // Start over from the section right after the hero, so the rollback bar builds again from there.
  const next = currentOrder()[1];
  S.active = next;
  renderTree();
  const go = () => scrollToEl(document.getElementById(next));
  if (S.view === 'project') { location.hash = '#' + next; } else go();
}

function configure(value) {
  const r = resolve(value);
  if (r.error === 'empty') return;
  if (r.reset) { resetConfig(); return; }
  if (r.error === 'nomatch') {
    toast(`Nothing matches “${r.query}”, so the order stays as it is`);
    return;
  }
  applyConfig(r.config);
  save(r.config.preset ? r.config.id : r.config.query);
  afterRebuild(r.config.toast);
}

function resetConfig() {
  applyConfig(null);
  clearSaved();
  afterRebuild('Rebuilt in the default order');
}

function wireChooser() {
  $$('.vchip[data-config]').forEach((b) => b.addEventListener('click', () => configure(b.dataset.config)));
  // The hero's search box searches the projects (the same search as Ctrl K), starting from what was typed.
  const form = $('#into-form');
  if (form) form.addEventListener('submit', (e) => { e.preventDefault(); openPalette($('#into').value); });
}

// ---------- tabs ----------
// The home tab carries the file Janelle is open as (janelle.asm, janelle.step, ...); js/persona.js keeps it in sync.
const docFile = () => { const f = currentFile(); return `<span class="doc-glyph" data-doc-glyph="${f}">${fileGlyph(f, 15)}</span><span class="doc-name" data-doc-name>${f}</span>`; };
function renderTabs() {
  const home = S.view === 'home';
  const id = S.project;
  $('#doc-tabs').innerHTML =
    `<a class="doc-tab${home ? ' on' : ''}" href="#/"${home ? ' aria-current="page"' : ''}>${docFile()}</a>` +
    (id ? `<span class="doc-tab on proj"><a href="#/p/${esc(id)}" aria-current="page">${icon('body')}<span>${esc(id)}.part</span></a><button type="button" class="tab-x" data-close aria-label="Close ${esc(id)}.part">×</button></span>` : '');
  $('#pb-doc').innerHTML = id
    ? `<span class="pb-name">${icon('body')}<span>${esc(id)}.part</span></span><button type="button" class="tab-x" data-close aria-label="Close ${esc(id)}.part">×</button>`
    : `<span class="pb-name">${docFile()}</span>`;
}

// ---------- scroll tracking: which feature is being built ----------
function band() { return { rootMargin: '-38% 0px -61% 0px', threshold: 0 }; }

function observeHome() {
  const io = new IntersectionObserver((entries) => {
    if (S.view !== 'home') return;
    for (const e of entries) {
      if (e.isIntersecting && e.target.dataset.key && e.target.dataset.key !== S.active) {
        S.active = e.target.dataset.key;
        renderTree();
      }
    }
  }, band());
  SECTION_KEYS.forEach((k) => { const el = document.getElementById(k); if (el) io.observe(el); });
  const foot = document.getElementById('notes');
  if (foot) io.observe(foot);
}

function observeProject() {
  if (projIO) projIO.disconnect();
  projIO = new IntersectionObserver((entries) => {
    if (S.view !== 'project') return;
    for (const e of entries) {
      const i = Number(e.target.dataset.part);
      if (e.isIntersecting && i !== S.part && i >= 0) { S.part = i; renderTree(); }
    }
  }, band());
  $$('#project [data-part]').forEach((el) => projIO.observe(el));
}

// ---------- routing ----------
function showHome(hash) {
  const wasProject = S.view === 'project';
  S.view = 'home';
  S.project = null;
  S.parts = [];
  if (projIO) projIO.disconnect();
  $('#project').hidden = true;
  $('#project').innerHTML = '';
  $('#home').hidden = false;
  document.title = 'Janelle Ghanem · AI for CAD';
  renderTabs();
  renderTree();
  layoutFlight();

  const target = hash && hash.length > 1 && !hash.startsWith('#/') ? document.getElementById(hash.slice(1)) : null;
  if (target) {
    requestAnimationFrame(() => target.scrollIntoView({ block: target.id.startsWith('stop') || target.id.startsWith('tile') ? 'center' : 'start' }));
  } else if (wasProject) {
    window.scrollTo(0, homeScroll);
    requestAnimationFrame(() => window.scrollTo(0, homeScroll));
    const t = $('#doc-tabs .doc-tab');
    if (t) t.focus({ preventScroll: true });
  }
}

function showProject(id) {
  if (S.view === 'home') homeScroll = window.scrollY;
  if (tourActive()) endTour();
  S.view = 'project';
  S.project = id;
  S.part = 0;
  S.recent = [id, ...S.recent.filter((x) => x !== id)].slice(0, 6);
  $('#home').hidden = true;
  const root = $('#project');
  root.hidden = false;
  S.parts = renderProject(root, id);
  window.scrollTo(0, 0);
  document.title = `${proj(id).title} · Janelle Ghanem`;
  renderTabs();
  renderTree();
  observeProject();
  const h = $('#pp-title');
  if (h) h.focus({ preventScroll: true });
}

function route() {
  const hash = decodeURIComponent(location.hash || '');
  const m = hash.match(/^#\/p\/(.+)$/);
  if (m) {
    if (D.byId.has(m[1])) { showProject(m[1]); return; }
    history.replaceState(null, '', '#/');
  }
  showHome(hash);
}

// ---------- events ----------
function wire() {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented) return;   // already handled (for example a hobby balloon that popped)
    const close = e.target.closest('[data-close]');
    if (close) { e.preventDefault(); closeDrawer(); location.hash = '#/'; return; }
    const go = e.target.closest('[data-go]');
    if (go) { e.preventDefault(); nav.section(go.dataset.go); return; }
    const tour = e.target.closest('[data-tour]');
    if (tour) { e.preventDefault(); startTour(); return; }
    const cl = e.target.closest('[data-clusters]');
    if (cl) { e.preventDefault(); setFilters(cl.dataset.clusters.split(',')); nav.section('work'); return; }
    // In-page section anchors on the home view scroll smoothly instead of jumping.
    const a = e.target.closest('a[href^="#"]');
    if (a && S.view === 'home' && !a.closest('#tree-list')) {
      const h = a.getAttribute('href');
      if (h.length > 1 && !h.startsWith('#/')) {
        const el = document.getElementById(h.slice(1));
        if (el) { e.preventDefault(); scrollToEl(el); }
      }
    }
  });

  $('#search-open').addEventListener('click', openPalette);
  $('#tree-search').addEventListener('click', () => { closeDrawer(); openPalette(); });
  $('#pb-search').addEventListener('click', openPalette);
  $('#tour-open').addEventListener('click', startTour);
  $('#tree-tour').addEventListener('click', () => { closeDrawer(); startTour(); });

  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      closeDrawer();
      openPalette();
    }
  });

  window.addEventListener('hashchange', route);

  let t = 0;
  const relayout = () => { layoutFlight(); };
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(relayout, 120); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);
  window.addEventListener('load', relayout);
}

function setKbdLabels() {
  const k = kbdLabel();
  $$('.kbd-label').forEach((el) => { el.textContent = k; });
}

function cvLink() {
  const a = $('#tree-cv');
  const cv = D.site.cv;
  if (cv.url) { a.href = cv.url; a.textContent = 'CV ↓'; }
  else { a.href = '#notes'; a.textContent = cv.placeholder; a.classList.add('pending'); }
  a.addEventListener('click', (e) => {
    if (cv.url) return;
    e.preventDefault();
    closeDrawer();
    nav.target('notes');
  });
}

async function boot() {
  try {
    await load();
  } catch (err) {
    $('#home').innerHTML = `<p class="noscript">The portfolio data could not be loaded (${esc(err.message)}). Serve this folder over HTTP, for example with <code>python3 -m http.server</code>.</p>`;
    throw err;
  }
  // Reveal animations only when the visitor has not asked for reduced motion.
  document.documentElement.classList.toggle('motion', !reducedMotion());
  renderHome($('#home'));
  reorderHome(currentOrder());   // the default order is the one in site.json, not the render order
  wireHero();
  initSocial();
  renderPlot();
  initTree(nav);
  initPersona({ configure, reset: resetConfig, closeDrawer });
  initPalette(nav);
  initTour(nav);
  setKbdLabels();
  cvLink();
  wire();
  preloadBuilds();
  wireChooser();
  // A configuration chosen earlier (?for=… or localStorage) rebuilds quietly on load.
  const saved = readSaved();
  if (saved) {
    const r = resolve(saved);
    if (r.config) applyConfig(r.config);
    else clearSaved();
  }
  initReveal();
  initFavicon();
  observeHome();
  route();
  renderTree();
  document.body.classList.add('ready');
}

boot();
