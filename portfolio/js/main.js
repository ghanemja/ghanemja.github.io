// Boot, routing (#/p/<id>), scroll tracking and the document tabs.
import { load, D, proj, featureOf } from './data.js';
import { S, initTree, render as renderTree, preloadBuilds, closeDrawer, clearBuildStatus, noteReading } from './tree.js';
import { renderHome, layoutFlight, wireHero, reorderHome, selectWhat, SECTION_KEYS } from './home.js';
import { renderPlot, setFilters, applyEmphasis, resetTab, showQuick, showAll, tabRestored } from './plot.js';
import { openTab } from './tabs.js';
import { C, resolve, currentOrder, readSaved, save, clearSaved, currentFile } from './config.js';
import { initPersona, fileGlyph } from './persona.js';
import { renderProject } from './project.js';
import { initPalette, openPalette, kbdLabel } from './palette.js';
import { initTour, startTour, endTour, tourActive } from './tour.js';
import { $, $$, esc, scrollToEl, reducedMotion } from './util.js';
import { initReveal } from './reveal.js';
import { icon } from './icons.js';
import { initFavicon } from './favicon.js';
import { initAnalytics } from './analytics.js';
import { initSocial } from './social.js';
import { initSectionBar } from './sectionbar.js';
import { initBanner } from './topban.js';

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

let homeScroll = 0;
let projIO = null;

// Going somewhere on the page moves the keyboard focus there too (the skip link, in-page anchors, the
// tree, the search), so the next Tab carries on from the place, not from where the jump started.
// A target that can't take focus gets tabindex="-1" (and no ring: it is a place, not a control).
function focusAt(el) {
  if (!el) return;
  if (!el.matches('a[href], button, input, select, textarea, [tabindex]')) { el.setAttribute('tabindex', '-1'); el.classList.add('jump-to'); }
  el.focus({ preventScroll: true });
}
const centred = (id) => id.startsWith('stop') || id.startsWith('tile');

// Places that moved when sections were folded together, so old links and hashes still land: What I do was
// #pillars, Featured research's Lincoln Lab card is in What I do's Research tab, Open source is the Has code
// filter and Writing is in the footer, and All projects (#work) is in Try it here ("#work" shows every
// project, as the hero crane's "All 64 projects" does). Returns the id to go to.
const MOVED = { pillars: 'try', what: 'try', research: 'try', 'open-writing': 'foot-writing' };
function place(id) {
  if (id === 'work') { showAll(); return 'work-bar'; }
  if (id === 'open' || id === 'open-source') { showQuick('code'); return 'work-bar'; }
  return MOVED[id] || id;
}
function jump(el) {
  if (!el) return;
  // a place inside a tab panel (a theme in All work, a group in Recognition): its tab is selected
  // first, the tab row scrolls into view and the tab takes the focus (js/tabs.js)
  const t = openTab(el);
  if (t) { scrollToEl(t.scrollEl); t.tab.focus({ preventScroll: true }); return; }
  scrollToEl(el, { block: el.id && centred(el.id) ? 'center' : 'start' });
  focusAt(el);
}

const nav = {
  section(key) {
    if (S.view === 'project') { location.hash = '#' + key; return; }
    jump(document.getElementById(place(key)));
  },
  target(id) {
    if (S.view === 'project') { location.hash = '#' + id; return; }
    jump(document.getElementById(place(id)));
  },
  project(id) { location.hash = '#/p/' + id; },
  // a theme (or group) from the tree or the search: All work selects its tab, in the grid, and
  // scrolls its tab row into view (js/plot.js)
  cluster(k) {
    if (k === 'start') { nav.target('start-here'); return; }   // the bento, Try it here's first tab
    setFilters([k], { theme: true });
    nav.target('shelf-' + k);
  },
  // one quick filter on, alone (the search's "Open source": Has code), and its chip takes the focus
  quick(q) {
    showQuick(q);
    if (S.view === 'project') { location.hash = '#work-bar'; return; }
    scrollToEl(document.getElementById('work-bar'));
    const b = document.querySelector(`#quick .qchip[data-q="${q}"]`);
    if (b) b.focus({ preventScroll: true });
  },
  part(i) {
    const el = document.querySelector(`#project [data-part="${i}"]`);
    if (el) jump(el);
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

// Reorders the sections and the tree, opens What I do on the configuration's tab, and sets crane emphasis.
function applyConfig(cfg) {
  C.active = cfg;
  clearBuildStatus();
  const order = currentOrder();
  reorderHome(order);
  selectWhat((cfg && cfg.pillarFirst) || 'research');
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
  resetTab();   // All projects opens on the configuration's own tab (the bento by default)
  save(r.config.preset ? r.config.id : r.config.query);
  afterRebuild(r.config.toast);
}

function resetConfig() {
  applyConfig(null);
  resetTab();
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
    : `<span class="pb-name"><span class="pb-file">${docFile()}</span><span class="pb-who">${esc((D.site.footer && D.site.footer.name) || 'Janelle Ghanem')}</span></span>`;   // a phone shows her name (css)
}

// ---------- scroll tracking: which feature is being built ----------
function band() { return { rootMargin: '-38% 0px -61% 0px', threshold: 0 }; }

// The footer is the tree's "CV and contact" row (key 'notes'). It is short, so it rarely reaches the
// band: it counts as read once most of it is on screen (as after the tree's "CV and contact" jump).
let bandKey = null, atFoot = false;
function syncActive() {
  if (S.view !== 'home') return;
  const k = atFoot ? 'notes' : bandKey;
  if (k && k !== S.active) {
    S.active = k;
    if (k === 'notes') noteReading();
    renderTree();
  }
}

function observeHome() {
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) bandKey = e.target.id === 'notes' ? 'notes' : e.target.dataset.key || bandKey;
    }
    syncActive();
  }, band());
  SECTION_KEYS.forEach((k) => { const el = document.getElementById(k); if (el) io.observe(el); });
  const foot = document.getElementById('notes');
  if (foot) {
    io.observe(foot);
    new IntersectionObserver(([e]) => {
      atFoot = e.isIntersecting && (e.intersectionRatio > 0.85 || e.intersectionRect.height > window.innerHeight * 0.6);
      syncActive();
    }, { threshold: [0, 0.25, 0.5, 0.75, 0.85, 0.9, 1] }).observe(foot);
  }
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

  let target = hash && hash.length > 1 && !hash.startsWith('#/') ? document.getElementById(place(hash.slice(1))) : null;
  const tab = openTab(target);   // a place inside a tab panel: select its tab, land on the tab row
  if (tab) target = tab.scrollEl;
  if (target) {
    requestAnimationFrame(() => target.scrollIntoView({ block: centred(target.id) ? 'center' : 'start' }));
    if (wasProject) { if (tab) tab.tab.focus({ preventScroll: true }); else focusAt(target); }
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
  clearBuildStatus();   // a "now reading" note or a built check from the home page doesn't follow onto a project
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
    if (cl) {
      e.preventDefault();
      const ks = cl.dataset.clusters.split(',');
      setFilters(ks);
      if (ks.length === 1) nav.cluster(ks[0]); else nav.target('work-bar');
      return;
    }
    const nv = e.target.closest('[data-nav]');
    if (nv) { e.preventDefault(); nav.target(nv.dataset.nav); return; }
    const qk = e.target.closest('[data-quick]');
    if (qk) { e.preventDefault(); nav.quick(qk.dataset.quick); return; }
    // In-page anchors (the skip link, section links) scroll smoothly and move the focus to the target.
    // On a project page only anchors into the page itself (the skip link to #main) stay on it.
    const a = e.target.closest('a[href^="#"]');
    if (a && !a.closest('#tree-list')) {
      const h = a.getAttribute('href');
      if (h.length > 1 && !h.startsWith('#/')) {
        const el = document.getElementById(place(h.slice(1)));
        if (el && (S.view === 'home' || !$('#home').contains(el))) { e.preventDefault(); jump(el); }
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

// The phone bar's mail button: her address, one tap from the top of any page.
function mailButton() {
  const a = $('#pb-mail');
  const mail = D.site.email && D.site.email.address;
  if (!a || !mail) return;
  a.href = `mailto:${mail}`;
  a.setAttribute('aria-label', `Email Janelle, ${mail}`);
  a.title = mail;
  a.hidden = false;
}

function cvLink() {
  const a = $('#tree-cv');
  const cv = D.site.cv;
  if (!cv.url) { a.hidden = true; return; }   // no CV yet: no link (data/site.json → cv.url turns it on)
  a.href = cv.url; a.textContent = 'CV ↓';
  a.addEventListener('click', (e) => {
    if (cv.url) return;
    e.preventDefault();
    closeDrawer();
    nav.target('notes');
  });
}

async function boot() {
  initBanner();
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
  mailButton();
  wire();
  preloadBuilds();
  wireChooser();
  // A configuration chosen earlier (?for=… or localStorage) rebuilds quietly on load.
  const saved = readSaved();
  if (saved) {
    const r = resolve(saved);
    if (r.config) { applyConfig(r.config); if (!tabRestored()) resetTab(); }
    else clearSaved();
  }
  initReveal();
  initFavicon();
  initAnalytics();
  observeHome();
  route();
  renderTree();
  initSectionBar();
  document.body.classList.add('ready');
}

boot();
