// "Visiting as": who the page is arranged for. Each persona has a plain name (Admissions, Researchers, ...)
// and, as flavour, a file type of Janelle (janelle.edu, janelle.bib, ...), mapped to a configuration in
// js/config.js. In the hero's search bar (#persona-mount) they are plain chips anyone can read at a
// glance; in the tree's Configuration row (#persona-tree) the same choice is a compact picker whose popup
// is shaped like the file-type list in an OS Open dialog. Both stay in sync.
// ARIA: a select-only combobox (focus stays on the trigger, aria-activedescendant points at the option).
import { C, PERSONAS, personaIndex, currentFile, currentName } from './config.js';
import { esc } from './util.js';

const INK = '#1E2033';
// Pastel page colour and a small ink mark per file type.
const GLYPH = {
  asm: ['#E3B23C', `<path d="M10 8.2 12.9 9.8v3.3L10 14.7l-2.9-1.6V9.8z" fill="#FBE7B0"/><path d="M10 8.2 12.9 9.8v3.3L10 14.7l-2.9-1.6V9.8zM7.1 9.8 10 11.4l2.9-1.6M10 11.4v3.3" fill="none" stroke="${INK}" stroke-width=".9" stroke-linejoin="round"/>`],
  edu: ['#B7C3EE', `<path d="M6.3 10.6 10 9l3.7 1.6L10 12.2z" fill="#fff" stroke="${INK}" stroke-width=".9" stroke-linejoin="round"/><path d="M7.8 11.5v1.9c1.3.9 3.1.9 4.4 0v-1.9M13.7 10.6v2.6" fill="none" stroke="${INK}" stroke-width=".9" stroke-linecap="round"/>`],
  bib: ['#FBE0D4', `<path d="M7 9.4h6M7 11.5h6M7 13.6h3.8" stroke="${INK}" stroke-width=".95" stroke-linecap="round"/>`],
  step: ['#A9C2A0', `<path d="M10 8.1 13 9.8v3.5L10 15l-3-1.7V9.8z" fill="#E4EEDF" stroke="${INK}" stroke-width=".9" stroke-linejoin="round"/><circle cx="10" cy="11.55" r="1.25" fill="none" stroke="${INK}" stroke-width=".9"/>`],
  ipynb: ['#F4B6C7', `<path d="M8.4 9.1H7.3v5.2h1.1M11.6 9.1h1.1v5.2h-1.1" fill="none" stroke="${INK}" stroke-width=".95" stroke-linecap="round" stroke-linejoin="round"/><circle cx="10" cy="11.7" r=".85" fill="#C2463A"/>`],
  obj: ['#D9C3E6', `<path d="M10 8.4c.35 1.75 1.1 2.5 2.85 2.85-1.75.35-2.5 1.1-2.85 2.85-.35-1.75-1.1-2.5-2.85-2.85C8.9 10.9 9.65 10.15 10 8.4z" fill="#fff" stroke="${INK}" stroke-width=".85" stroke-linejoin="round"/>`]
};

// A small page with a folded corner, filled in the file type's colour, with its mark.
export function fileGlyph(file, size = 16) {
  const [fill, mark] = GLYPH[file.split('.').pop()] || GLYPH.asm;
  return `<svg class="fglyph" viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true" focusable="false">` +
    `<path d="M4.6 2.4h7.6l3.2 3.2v12H4.6z" fill="${fill}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>` +
    `<path d="M12.2 2.4v3.2h3.2" fill="#fff" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>${mark}</svg>`;
}

let cb = null;        // { configure(id), reset(), closeDrawer(returnFocus) } from main.js
let pop = null;       // the shared popup (a sheet on phones)
let scrim = null;
let openFor = null;   // the trigger whose popup is open
let active = 0;       // highlighted option
let typed = '';
let typedAt = 0;
const sheetMQ = window.matchMedia('(max-width: 699px)');

const triggers = () => [...document.querySelectorAll('.ps-trigger')];
const optId = (i) => `ps-o-${i}`;

export function initPersona(callbacks) {
  cb = callbacks;
  buildPopup();
  mount(document.getElementById('persona-tree'), 'tree');
  mountHero();
  syncPersona();
  // The hero may draw its bar after boot (or again later): fill the mount whenever it shows up.
  const home = document.getElementById('home');
  if (home) new MutationObserver(() => { const m = document.getElementById('persona-mount'); if (m && !m.querySelector('[data-pi]')) syncPersona(); }).observe(home, { childList: true, subtree: true });

  document.addEventListener('pointerdown', (e) => {
    if (!openFor) return;
    if (pop.contains(e.target) || openFor.contains(e.target)) return;
    close(false);
  }, true);
  window.addEventListener('resize', () => { if (openFor) place(); });
  // Follow the trigger while the page or the tree scrolls; close once it leaves the screen.
  document.addEventListener('scroll', () => { if (openFor && !sheetMQ.matches) place(); }, { capture: true, passive: true });
  sheetMQ.addEventListener('change', () => { if (openFor) close(false); });
}

// The hero provides #persona-mount inside its search bar. Fill it once with one plain chip per
// persona; called again on every sync in case the hero renders it later.
function mountHero() {
  const m = document.getElementById('persona-mount');
  if (!m || m.querySelector('[data-pi]')) return;
  m.classList.add('persona', 'persona--hero');
  m.innerHTML = `<span class="ih-or" id="ps-l-hero">Show me first</span><div class="vchips" role="group" aria-labelledby="ps-l-hero">` +
    PERSONAS.map((p, i) => `<button type="button" class="vchip" data-pi="${i}" aria-pressed="false" title="${esc(p.desc)}" style="--i:${i}">${esc(p.name)}</button>`).join('') + `</div>`;
  m.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pi]');
    if (!b) return;
    const i = Number(b.dataset.pi);
    if (i === personaIndex()) return;
    const p = PERSONAS[i];
    if (p.config) cb.configure(p.config); else cb.reset();
  });
}

function mount(host, where) {
  if (!host) return;
  host.classList.add('persona', `persona--${where}`);
  host.innerHTML =
    `<span class="ps-label" id="ps-l-${where}">Visiting as</span>` +
    `<div class="ps-trigger" id="ps-t-${where}" role="combobox" tabindex="0" aria-haspopup="listbox" aria-expanded="false" aria-controls="ps-list" aria-labelledby="ps-l-${where}">` +
      `<span class="ps-glyph"></span><span class="ps-name"></span><span class="ps-q"></span><span class="ps-caret" aria-hidden="true">▾</span>` +
    `</div>` +
    (where === 'tree' ? `<button type="button" class="ps-reset" hidden title="Back to everything, in the default order"><span aria-hidden="true">↺</span><span class="sr-only">Reset to everything</span></button>` : '');
  const t = host.querySelector('.ps-trigger');
  t.addEventListener('click', () => (openFor === t ? close(true) : open(t)));
  t.addEventListener('keydown', onKey);
  const reset = host.querySelector('.ps-reset');
  if (reset) reset.addEventListener('click', () => { if (openFor) close(false); cb.closeDrawer(true); cb.reset(); });
  paintTrigger(t);
}

function buildPopup() {
  scrim = document.createElement('div');
  scrim.className = 'ps-scrim';
  scrim.hidden = true;
  scrim.addEventListener('click', () => close(true));
  pop = document.createElement('div');
  pop.className = 'ps-pop';
  pop.id = 'ps-pop';
  pop.hidden = true;
  pop.innerHTML =
    `<div class="ps-head"><span class="ps-head-t" aria-hidden="true">Visiting as</span><button type="button" class="ps-x" data-x tabindex="-1" aria-label="Close">×</button></div>` +
    `<ul class="ps-list" id="ps-list" role="listbox" aria-label="Visiting as">` +
    PERSONAS.map((p, i) =>
      `<li class="ps-opt" role="option" id="${optId(i)}" data-i="${i}" aria-selected="false">` +
        `<span class="ps-oglyph">${fileGlyph(p.file, 22)}</span>` +
        `<span class="ps-otext"><span class="ps-ofile">${esc(p.name)} <span class="ps-oext">${esc(p.file)}</span></span><span class="ps-odesc">${esc(p.desc)}</span></span>` +
        `<span class="ps-check" aria-hidden="true">✓</span><span class="sr-only ps-cur"></span>` +
      `</li>`).join('') +
    `</ul>`;
  // Keep focus on the trigger while the popup is used with a pointer.
  pop.addEventListener('mousedown', (e) => e.preventDefault());
  pop.addEventListener('click', (e) => {
    if (e.target.closest('[data-x]')) { close(true); return; }
    const o = e.target.closest('[role="option"]');
    if (o) choose(Number(o.dataset.i));
  });
  pop.addEventListener('mousemove', (e) => {
    const o = e.target.closest('[role="option"]');
    if (o && Number(o.dataset.i) !== active) { active = Number(o.dataset.i); paintOptions(false); }
  });
  document.body.append(scrim, pop);
}

function open(t) {
  if (openFor && openFor !== t) close(false);
  openFor = t;
  active = Math.max(0, personaIndex());
  const sheet = sheetMQ.matches;
  pop.classList.toggle('sheet', sheet);
  pop.classList.toggle('from-tree', !!t.closest('#tree'));
  scrim.hidden = !sheet;
  pop.hidden = false;
  t.setAttribute('aria-expanded', 'true');
  document.body.classList.toggle('ps-sheet-open', sheet);
  paintOptions(true);
  place();
  // the open transition (transform and opacity only)
  pop.classList.remove('in');
  requestAnimationFrame(() => pop.classList.add('in'));
}

function close(refocus) {
  if (!openFor) return;
  const t = openFor;
  openFor = null;
  pop.hidden = true;
  pop.classList.remove('in');
  scrim.hidden = true;
  document.body.classList.remove('ps-sheet-open');
  t.setAttribute('aria-expanded', 'false');
  t.removeAttribute('aria-activedescendant');
  if (refocus && t.isConnected) t.focus({ preventScroll: true });
}

// Under the trigger (or above it when there is no room); a full-width sheet on phones.
function place() {
  if (!openFor) return;
  if (sheetMQ.matches) { pop.style.left = pop.style.top = ''; return; }
  const r = openFor.getBoundingClientRect();
  if (r.bottom < 0 || r.top > innerHeight) { close(false); return; }
  const w = pop.offsetWidth;
  const h = pop.offsetHeight;
  const left = Math.max(12, Math.min(r.left - 6, innerWidth - w - 12));
  let top = r.bottom + 6;
  if (top + h > innerHeight - 12 && r.top - 6 - h >= 12) top = r.top - 6 - h;
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
}

function move(i) {
  active = Math.max(0, Math.min(PERSONAS.length - 1, i));
  paintOptions(true);
}

function choose(i) {
  const t = openFor;
  close(true);
  if (i === personaIndex()) return; // already open as this file
  if (t && t.closest('#tree')) cb.closeDrawer(true);
  const p = PERSONAS[i];
  if (p.config) cb.configure(p.config);
  else cb.reset();
}

// Typing jumps to a file type: "s" for janelle.step, "ip" for janelle.ipynb.
function typeahead(ch) {
  const now = performance.now();
  typed = (now - typedAt < 700 ? typed : '') + ch.toLowerCase();
  typedAt = now;
  const ext = (p) => p.file.split('.').pop();
  let i = PERSONAS.findIndex((p) => ext(p).startsWith(typed));
  if (i < 0) i = PERSONAS.findIndex((p) => p.file.startsWith(typed));
  if (i >= 0) move(i);
}

function onKey(e) {
  const t = e.currentTarget;
  const k = e.key;
  if (openFor !== t) {
    if (k === 'Enter' || k === ' ' || k === 'ArrowDown' || k === 'ArrowUp' || k === 'Home' || k === 'End') {
      e.preventDefault();
      open(t);
      if (k === 'Home') move(0);
      else if (k === 'End') move(PERSONAS.length - 1);
    } else if (k.length === 1 && /\S/.test(k) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      open(t);
      typeahead(k);
    }
    return;
  }
  switch (k) {
    case 'ArrowDown': e.preventDefault(); move(active + 1); break;
    case 'ArrowUp': e.preventDefault(); if (e.altKey) choose(active); else move(active - 1); break;
    case 'Home': case 'PageUp': e.preventDefault(); move(0); break;
    case 'End': case 'PageDown': e.preventDefault(); move(PERSONAS.length - 1); break;
    case 'Enter': case ' ': e.preventDefault(); choose(active); break;
    case 'Escape': e.preventDefault(); e.stopPropagation(); close(true); break;
    case 'Tab': close(false); break;
    default:
      if (k.length === 1 && /\S/.test(k) && !e.ctrlKey && !e.metaKey && !e.altKey) typeahead(k);
  }
}

function paintOptions(scroll) {
  const cur = personaIndex();
  pop.querySelectorAll('[role="option"]').forEach((o) => {
    const i = Number(o.dataset.i);
    o.setAttribute('aria-selected', String(i === active));
    o.classList.toggle('is-current', i === cur);
    o.querySelector('.ps-cur').textContent = i === cur ? ' (open now)' : '';
  });
  if (openFor) openFor.setAttribute('aria-activedescendant', optId(active));
  if (scroll) { const o = document.getElementById(optId(active)); if (o) o.scrollIntoView({ block: 'nearest' }); }
}

function paintTrigger(t) {
  const file = currentFile();
  const q = C.active && !C.active.preset ? C.active.query : '';
  const key = `${file}|${q}|${!!C.active}`;
  if (t.dataset.shows === key) return; // the tree re-renders often; only touch the DOM on a change
  t.dataset.shows = key;
  t.querySelector('.ps-glyph').innerHTML = fileGlyph(file, 16);
  t.querySelector('.ps-name').textContent = currentName();
  const qe = t.querySelector('.ps-q');
  qe.textContent = q ? `“${q}”` : '';
  qe.hidden = !q;
  t.classList.toggle('has-q', !!q);
  const reset = t.parentElement.querySelector('.ps-reset');
  if (reset) reset.hidden = !C.active;
  t.parentElement.classList.toggle('on', !!C.active);
}

// Both triggers, the doc tab and anything marked [data-doc-name] follow the active configuration.
export function syncPersona() {
  if (!pop) return;
  mountHero();
  triggers().forEach(paintTrigger);
  const cur = personaIndex();
  document.querySelectorAll('#persona-mount [data-pi]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.pi) === cur)));
  const file = currentFile();
  document.querySelectorAll('[data-doc-name]').forEach((el) => { el.textContent = file; });
  document.querySelectorAll('[data-doc-glyph]').forEach((el) => { if (el.dataset.docGlyph !== file) { el.dataset.docGlyph = file; el.innerHTML = fileGlyph(file, 15); } });
  if (openFor) paintOptions(false);
}
