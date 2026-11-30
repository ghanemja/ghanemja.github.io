// All work (Pattern1), built to be scanned in a few seconds:
//   Start here  about six standout projects as large picture cards, picked for whoever is visiting
//               (data/shelves.json: one set per configuration, janelle.asm uses "default")
//   Shelves     one row per theme, each a sideways strip of picture cards with "See all n"
//               to open it into a grid in place; on phone the rows swipe with scroll-snap
//   Quick look  hovering a card (desktop) or tapping it (phone) shows the summary, the key facts,
//               the links and "Open the page", without leaving the page; Esc closes it
//   Map         the paper-crane plot, now a calmer secondary view; a crane still unfolds its letter
// Projects without a picture get an ink tile drawn from their media text. The filter chips, the
// tree's cluster rows and the palette all go through setFilters().
import { D, proj, clusterOf, cluster, spriteOf, stageOf, stageLabel, featureOf, feature } from './data.js';
import { $, $$, esc, md, plain, hashRand, thumb, mediaStill, reducedMotion, isPhone, TILE_COLORS } from './util.js';
import { S, render as renderTree } from './tree.js';
import { C, isEmphasized, currentFile } from './config.js';

// The approved frame drew the plot on a 1440 x 900 stage; positions are kept as percentages of that box.
const BOX = { x0: 350, x1: 1410, y0: 240, y1: 850 };
const BW = BOX.x1 - BOX.x0, BH = BOX.y1 - BOX.y0;
const X = (n) => 390 + n * 97;
const Y = (c) => 792 - c * 50;
const pctX = (x) => (((x - BOX.x0) / BW) * 100).toFixed(3) + '%';
const pctY = (y) => (((y - BOX.y0) / BH) * 100).toFixed(3) + '%';

let pts = [];
let view = 'shelves';
let mapBuilt = false;
const filters = new Set();
const openedByFilter = new Set();
let lastCrane = null;
let leaving = false;

const copy = () => D.shelves.copy;
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => (k in o ? o[k] : m));
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const newTab = '<span class="sr-only"> (opens in a new tab)</span>';
const sheetMQ = () => window.matchMedia('(max-width: 699px)').matches;

function possessive(t) { return /s$/i.test(t) ? `${t}’` : `${t}’s`; }

// ---------- pictures ----------

// The badge on a picture: the stage when it is not built yet, or the project's own status.
function badgeText(p) {
  const st = stageOf(p);
  if (st !== 'folded') return stageLabel(st);
  return p.status ? cap(p.status) : '';
}

// An ink tile for a project with no picture: its media words on tinted paper, with a folded corner.
function inkTile(p, cls = '') {
  const m = p.media || {};
  const [bg, fg] = TILE_COLORS[m.color] || TILE_COLORS.frame;
  const text = m.text || p.title;
  const term = Array.isArray(m.term) ? m.term.filter((l) => l.trim()).slice(0, 5) : null;
  const main = term
    ? `<span class="it-term">${term.map((l) => `<span>${esc(l)}</span>`).join('')}</span>`
    : `<span class="it-text${text.length > 16 ? ' long' : ''}${m.size === 'sm' ? ' sm' : ''}">${esc(text)}</span>
       <svg class="it-line" viewBox="0 0 120 8" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d="M2 5 C 30 2, 60 7, 118 3"/></svg>`;
  return `<span class="wc-pic itile${m.lined ? ' lined' : ''}${term ? ' has-term' : ''} ${cls}" style="--tb:${bg};--tf:${fg}">
      ${main}${m.sub ? `<span class="it-sub">${esc(m.sub)}</span>` : ''}<span class="it-fold"></span></span>`;
}

// A card's picture: the project's image or video poster (640px copy), a gallery still, or an ink tile.
// Card pictures are decorative (the title sits right under them); the quick look carries the alt text.
function picHTML(p, { alt = false } = {}) {
  const m = p.media || {};
  const still = mediaStill(p);
  const badge = badgeText(p);
  const b = badge ? `<span class="wc-badge">${esc(badge)}</span>` : '';
  if (still && still.src) {
    const loose = m.type !== 'image' && m.type !== 'video';
    const pos = still.pos ? ` style="object-position:${esc(still.pos)}"` : '';
    const a = alt ? esc(still.alt || '') : '';
    return `<span class="wc-pic${loose ? ' loose' : ''}"><img src="${esc(thumb(still.src))}" alt="${a}"${pos} loading="lazy" decoding="async">${b}</span>`;
  }
  return inkTile(p).replace(/<\/span>$/, `${b}</span>`);
}

// ---------- start here ----------

function startIds() {
  const a = C.active;
  if (a && a.matches) return [...a.matches].slice(0, 6);
  const sets = D.shelves.startHere;
  return (a && sets[a.id]) || sets.default;
}

// A one-line hook from the project's own summary: the curated fragment, or its first sentence.
function hookOf(p) {
  const h = D.shelves.hooks[p.id];
  if (h) return h;
  const s = plain(p.summary);
  const first = s.split(/(?<=[.!?])\s+/)[0];
  return first.replace(/[.]$/, '');
}

function startCard(p, i) {
  const k = clusterOf(p.id);
  const c = cluster(k);
  return `<li class="wc-li" style="--i:${i}"><button type="button" class="wcard big" data-id="${esc(p.id)}" aria-haspopup="dialog" aria-expanded="false" style="--c:${c.color}">
      ${picHTML(p)}
      <span class="wc-body">
        <span class="wc-kicker"><span class="fdot"></span>${esc(c.label)}</span>
        <span class="wc-t">${esc(p.title)}</span>
        <span class="wc-hook">${esc(hookOf(p))}</span>
      </span></button></li>`;
}

function startHTML() {
  const a = C.active;
  const ids = startIds().filter((id) => D.byId.has(id));
  let note = '';
  if (a && a.matches) note = fill(copy().matchesFor, { query: esc(a.name) });
  else if (a && a.preset) note = fill(copy().pickedFor, { file: `<span class="sh-file">${esc(currentFile())}</span>` });
  return `
    <div class="start-head"><h3 id="start-title" class="start-t">${esc(copy().startHere)}</h3>${note ? `<span class="start-for">${note}</span>` : ''}</div>
    <ul class="start-grid" role="list">${ids.map((id, i) => startCard(proj(id), i)).join('')}</ul>`;
}

// ---------- shelves ----------

function shelfCard(p, i) {
  return `<li class="wc-li" style="--i:${Math.min(i, 7)}"><button type="button" class="wcard" data-id="${esc(p.id)}" aria-haspopup="dialog" aria-expanded="false">
      ${picHTML(p)}
      <span class="wc-body"><span class="wc-t">${esc(p.title)}</span><span class="wc-m">${esc(p.meta || '')}</span></span></button></li>`;
}

function shelfHTML(k) {
  const c = cluster(k);
  const n = D.members[k].length;
  return `
  <section class="shelf" id="shelf-${k}" data-k="${k}" style="--c:${c.color}" aria-labelledby="shelf-${k}-t">
    <div class="shelf-head">
      <h3 class="shelf-t" id="shelf-${k}-t"><span class="fdot"></span>${esc(c.label)} <span class="n count" data-to="${n}">${n}</span></h3>
      <span class="shelf-tools">
        <button type="button" class="snav" data-dir="-1" tabindex="-1" aria-hidden="true" disabled>‹</button>
        <button type="button" class="snav" data-dir="1" tabindex="-1" aria-hidden="true">›</button>
        <button type="button" class="see-all" aria-expanded="false" aria-controls="shelf-${k}-row">${esc(fill(copy().seeAll, { n }))}</button>
      </span>
    </div>
    <ul class="shelf-row" id="shelf-${k}-row" role="list">${D.members[k].map((p, i) => shelfCard(p, i)).join('')}</ul>
  </section>`;
}

function setShelfOpen(shelf, open) {
  const btn = shelf.querySelector('.see-all');
  const row = shelf.querySelector('.shelf-row');
  const n = D.members[shelf.dataset.k].length;
  shelf.classList.toggle('open', open);
  btn.setAttribute('aria-expanded', String(open));
  btn.textContent = open ? copy().seeLess : fill(copy().seeAll, { n });
  row.scrollLeft = 0;
  syncNav(shelf);
}

function syncNav(shelf) {
  const row = shelf.querySelector('.shelf-row');
  const [prev, next] = shelf.querySelectorAll('.snav');
  if (!prev) return;
  const max = row.scrollWidth - row.clientWidth;
  prev.disabled = row.scrollLeft <= 2;
  next.disabled = row.scrollLeft >= max - 2;
  shelf.classList.toggle('scrolls', max > 2);
}

// ---------- the map (the crane plot, secondary and calmer) ----------

function points() {
  return Object.entries(D.plot.points).filter(([id]) => D.byId.has(id)).map(([id, s]) => {
    const p = proj(id);
    return {
      id, p, k: clusterOf(id), stage: stageOf(p),
      x: X(s.novelty) + (hashRand(id, 1) - 0.5) * 28,
      y: Y(s.creativity) + (hashRand(id, 2) - 0.5) * 20
    };
  });
}

function glows() {
  return D.clusterKeys.map((k) => {
    const ps = pts.filter((p) => p.k === k);
    if (!ps.length) return '';
    const mx = ps.reduce((s, p) => s + p.x, 0) / ps.length;
    const my = ps.reduce((s, p) => s + p.y, 0) / ps.length;
    const sx = Math.sqrt(ps.reduce((s, p) => s + (p.x - mx) ** 2, 0) / ps.length);
    const sy = Math.sqrt(ps.reduce((s, p) => s + (p.y - my) ** 2, 0) / ps.length);
    const w = sx * 3.2 + 150, h = sy * 3.2 + 130;
    const rgb = cluster(k).rgb;
    return `<span class="glow" data-k="${k}" style="left:${pctX(mx - w / 2)};top:${pctY(my - h / 2)};width:${((w / BW) * 100).toFixed(2)}%;height:${((h / BH) * 100).toFixed(2)}%;background:radial-gradient(closest-side, rgba(${rgb},.26), rgba(${rgb},.12) 55%, rgba(${rgb},0) 100%)"></span>`;
  }).join('');
}

function cranes() {
  return pts.map((pt) => {
    const c = cluster(pt.k);
    const w = (pt.k === 'cad' ? 70 : 58) * (pt.stage === 'flat' ? 0.8 : 1);
    const st = pt.p.status ? pt.p.status : stageLabel(pt.stage).toLowerCase();
    return `<button type="button" class="crane" data-id="${esc(pt.id)}" data-k="${pt.k}" data-final="${spriteOf(pt.p)}" data-title="${esc(pt.p.title)}"
      style="left:${pctX(pt.x)};top:${pctY(pt.y)};width:${((w / BW) * 100).toFixed(2)}%"
      aria-label="${esc(pt.p.title)}, ${esc(c.label)}, ${esc(st)}. Unfold its letter"><img src="${spriteOf(pt.p)}" alt="" draggable="false" loading="lazy"></button>`;
  }).join('');
}

function chips() {
  const ch = D.plot.chips || {};
  return D.clusterKeys.filter((k) => Array.isArray(ch[k])).map((k) => {
    const c = cluster(k);
    const [n, cr] = ch[k];
    return `<span class="pchip" data-k="${k}" aria-hidden="true" style="left:${pctX(X(n))};top:${pctY(Y(cr))};--c:${c.color}"><span class="fdot"></span>${esc(c.label)}<span class="n">${D.members[k].length}</span></span>`;
  }).join('');
}

function axes() {
  const ox = 370 - BOX.x0, oy = 812 - BOX.y0, ex = 1388 - BOX.x0, ty = 262 - BOX.y0;
  const A = D.plot.axes;
  return `
    <svg class="axes" viewBox="0 0 ${BW} ${BH}" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <g stroke="#141A33" stroke-opacity=".28" stroke-width="1.2" fill="none" vector-effect="non-scaling-stroke"><line x1="${ox}" y1="${oy}" x2="${ex}" y2="${oy}"/><line x1="${ox}" y1="${oy}" x2="${ox}" y2="${ty}"/></g>
      <path d="M${ex} ${oy} l-9 -4.5 v9 z M${ox} ${ty} l-4.5 9 h9 z" fill="#141A33" fill-opacity=".45"/>
    </svg>
    <span class="ax ax-low">${esc(A.x.low)}</span>
    <span class="ax ax-x">${esc(A.x.label)} →</span>
    <span class="ax ax-y">↑ ${esc(A.y.label)}</span>`;
}

function mapHTML() {
  const Wk = D.site.work;
  const legend = Wk.legend.map(([s, l]) => `<span class="lg"><img src="media/crane/crane-cad-${s}.webp" alt="" width="36" height="24" loading="lazy">${esc(l)}</span>`).join('');
  return `
    <div class="map-head">
      <p class="map-note">${esc(copy().mapNote)} ${esc(D.plot.note)}</p>
      <div class="legend"><span class="lg-title">${esc(Wk.legendTitle)}</span>${legend}</div>
    </div>
    <div class="map-scroll">
      <div class="plot" id="plot" role="group" aria-label="All ${D.projects.length} projects as paper cranes. Across: novelty. Up: creativity. ${esc(D.plot.note)}">
        <div class="glows" aria-hidden="true">${glows()}</div>
        ${axes()}
        <div class="flock">${cranes()}</div>
        ${chips()}
      </div>
    </div>`;
}

// ---------- emphasis: the active configuration reorders and highlights, it never adds ----------

function emphOrder() {
  const a = C.active;
  const keys = D.clusterKeys.slice();
  if (a && a.matches) {
    const n = (k) => D.members[k].filter((p) => a.matches.has(p.id)).length;
    return keys.sort((x, y) => n(y) - n(x));
  }
  if (a && a.emphasis) {
    const at = (k) => { const i = [...a.emphasis].indexOf(k); return i < 0 ? 99 : i; };
    return keys.sort((x, y) => at(x) - at(y));
  }
  return keys;
}

export function applyEmphasis() {
  const start = $('#start-here');
  if (!start) return;
  hidePeek();
  start.innerHTML = startHTML();

  // Shelves: emphasized themes (or the themes holding the most matches) first; inside a shelf,
  // the matching projects first, the rest a little quieter.
  const host = $('#shelves');
  emphOrder().forEach((k) => host.appendChild($(`#shelf-${k}`)));
  $$('#shelves .shelf').forEach((shelf) => {
    const k = shelf.dataset.k;
    const row = shelf.querySelector('.shelf-row');
    const lis = D.members[k].map((p) => row.querySelector(`.wcard[data-id="${CSS.escape(p.id)}"]`).parentElement);
    const em = (li) => isEmphasized(proj(li.firstElementChild.dataset.id));
    lis.sort((x, y) => (em(y) === true) - (em(x) === true)).forEach((li, i) => { li.style.setProperty('--i', String(Math.min(i, 7))); row.appendChild(li); });
    lis.forEach((li) => {
      const e = em(li);
      li.firstElementChild.classList.toggle('match', e === true && !!(C.active && C.active.matches));
      li.firstElementChild.classList.toggle('quiet', e === false && !!(C.active && C.active.matches));
    });
    row.scrollLeft = 0;
    shelf.classList.toggle('emph', !!(C.active && C.active.emphasis && C.active.emphasis.has(k)));
  });

  // Map: matching cranes stay full strength and a little larger, the rest dim.
  const plot = $('#plot');
  let any = false;
  $$('#plot .crane').forEach((b) => {
    const em = isEmphasized(proj(b.dataset.id));
    if (em !== null) any = true;
    b.classList.toggle('emph', em === true);
    b.classList.toggle('muted', em === false);
  });
  plot.classList.toggle('emphasizing', any);
  const a = C.active;
  $$('#plot .pchip, #plot .glow').forEach((el) => {
    const k = el.dataset.k;
    let quiet = false;
    if (a && a.matches) quiet = !D.members[k].some((p) => a.matches.has(p.id));
    else if (a && a.emphasis) quiet = !a.emphasis.has(k);
    el.classList.toggle('muted', quiet);
  });
  requestAnimationFrame(() => $$('#shelves .shelf').forEach(syncNav));
}

// ---------- filters and views ----------

function filtersHTML() {
  const all = `<button type="button" class="fchip" data-k="all" aria-pressed="true">All <span class="n count" data-to="${D.projects.length}">${D.projects.length}</span></button>`;
  return all + D.clusterKeys.map((k) => {
    const c = cluster(k);
    return `<button type="button" class="fchip" data-k="${k}" aria-pressed="false" style="--c:${c.color}"><span class="fdot"></span>${esc(c.label)} <span class="n count" data-to="${D.members[k].length}">${D.members[k].length}</span></button>`;
  }).join('');
}

export function renderPlot() {
  pts = points();
  const root = $('#plot-root');
  root.innerHTML = `
    <div class="start" id="start-here" role="region" aria-labelledby="start-title"></div>
    <div class="shelves" id="shelves">${D.clusterKeys.map(shelfHTML).join('')}</div>
    <div class="map" id="map-view" hidden>${mapHTML()}</div>`;
  $('#filters').innerHTML = filtersHTML();

  $('#filters').addEventListener('click', (e) => {
    const b = e.target.closest('.fchip');
    if (!b) return;
    const k = b.dataset.k;
    if (k === 'all') filters.clear();
    else if (filters.has(k)) filters.delete(k);
    else filters.add(k);
    applyFilters();
  });

  $$('#work .seg-btn').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

  $('#plot').addEventListener('click', (e) => {
    const b = e.target.closest('.crane');
    if (b) openLetter(b.dataset.id, b);
  });

  // Shelves: "See all" opens a row into a grid in place; the arrows page a row sideways.
  $('#shelves').addEventListener('click', (e) => {
    const all = e.target.closest('.see-all');
    if (all) {
      const shelf = all.closest('.shelf');
      const open = !shelf.classList.contains('open');
      openedByFilter.delete(shelf.dataset.k);
      setShelfOpen(shelf, open);
      if (!open && shelf.getBoundingClientRect().top < 0) shelf.scrollIntoView({ block: 'start' });
      return;
    }
    const nav = e.target.closest('.snav');
    if (nav) {
      const row = nav.closest('.shelf').querySelector('.shelf-row');
      row.scrollBy({ left: Number(nav.dataset.dir) * row.clientWidth * 0.85, behavior: reducedMotion() ? 'auto' : 'smooth' });
    }
  });
  $$('#shelves .shelf-row').forEach((row) => {
    let t = 0;
    row.addEventListener('scroll', () => {
      if (t) return;
      t = requestAnimationFrame(() => { t = 0; syncNav(row.closest('.shelf')); onRowScroll(row); });
    }, { passive: true });
  });
  window.addEventListener('resize', () => $$('#shelves .shelf').forEach(syncNav));

  if (reducedMotion() || !document.documentElement.classList.contains('motion')) mapBuilt = true;
  else $$('#plot .crane').forEach((b) => b.classList.add('unborn'));

  setView('shelves');
  applyEmphasis();
  applyFilters();
  initPeek(root);
  initLetter();
  requestAnimationFrame(() => $$('#shelves .shelf').forEach(syncNav));
}

export function setView(v) {
  view = v === 'map' ? 'map' : 'shelves';
  hidePeek();
  $('#start-here').hidden = view !== 'shelves' || filters.size > 0;
  $('#shelves').hidden = view !== 'shelves';
  $('#map-view').hidden = view !== 'map';
  $$('#work .seg-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
  document.getElementById('work')?.setAttribute('data-view', view);
  if (view === 'map' && !mapBuilt) { mapBuilt = true; runCraneBuild(); }
  if (view === 'shelves') requestAnimationFrame(() => $$('#shelves .shelf').forEach(syncNav));
}

export function setFilters(keys) {
  filters.clear();
  for (const k of keys) filters.add(k);
  applyFilters();
}

// The chips filter the shelves (and dim cranes on the map). While a filter is on, Start here
// steps aside, and a single chosen theme opens into a grid.
function applyFilters() {
  const on = (k) => !filters.size || filters.has(k);
  hidePeek();
  $$('#filters .fchip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === 'all' ? !filters.size : filters.has(b.dataset.k))));
  $$('#plot [data-k]').forEach((el) => el.classList.toggle('dim', !on(el.dataset.k)));
  $('#start-here').hidden = view !== 'shelves' || filters.size > 0;
  const single = filters.size === 1 ? [...filters][0] : null;
  $$('#shelves .shelf').forEach((shelf) => {
    const k = shelf.dataset.k;
    shelf.hidden = !on(k);
    if (k === single && !shelf.classList.contains('open')) { openedByFilter.add(k); setShelfOpen(shelf, true); }
    else if (k !== single && openedByFilter.has(k)) { openedByFilter.delete(k); setShelfOpen(shelf, false); }
  });
  document.getElementById('work')?.classList.toggle('filtered', filters.size > 0);
}

// ---------- the build: the start cards unfold from a crease, the shelves slide in as they arrive ----------
// (js/reveal.js calls these; the crane ripple now plays the first time the map opens)

// Returns how long (ms) the start cards take to unfold.
export function runPlotBuild() {
  const n = $$('#start-here .wc-li').length;
  return 260 + n * 90 + 700;
}

function runCraneBuild() {
  const seed = pts.find((p) => p.id === 'cadme') || pts[0];
  if (!seed) return;
  for (const k of D.clusterKeys) for (const st of ['flat', 'half']) { const i = new Image(); i.src = `media/crane/crane-${k}-${st}.webp`; }
  const order = pts.slice().sort((a, b) => Math.hypot(a.x - seed.x, a.y - seed.y) - Math.hypot(b.x - seed.x, b.y - seed.y));
  order.forEach((pt, rank) => {
    const btn = document.querySelector(`#plot .crane[data-id="${CSS.escape(pt.id)}"]`);
    if (!btn) return;
    const img = btn.querySelector('img');
    const flat = `media/crane/crane-${pt.k}-flat.webp`;
    const half = `media/crane/crane-${pt.k}-half.webp`;
    const steps = pt.stage === 'flat' ? [flat] : pt.stage === 'half' ? [flat, half] : [flat, half, spriteOf(pt.p)];
    const at = rank === 0 ? 0 : 200 + rank * 12;
    setTimeout(() => { img.src = steps[0]; btn.classList.remove('unborn'); }, at);
    steps.slice(1).forEach((src, j) => setTimeout(() => { img.src = src; }, at + 120 * (j + 1)));
  });
}

// ---------- the quick look ----------

let peek = null, scrim = null;
let peekFor = null, pinned = false;
let tOpen = 0, tClose = 0;

function peekHTML(p) {
  const k = clusterOf(p.id);
  const c = cluster(k);
  const still = mediaStill(p);
  const m = p.media || {};
  let pic;
  if (still && still.src) {
    const loose = m.type !== 'image' && m.type !== 'video';
    pic = `<span class="wc-pic${loose ? ' loose' : ''}"><img src="${esc(thumb(still.src))}" alt="${esc(still.alt || '')}"${still.pos ? ` style="object-position:${esc(still.pos)}"` : ''}></span>`;
  } else {
    pic = inkTile(p).replace('<span class="wc-pic', `<span role="img" aria-label="${esc([m.text, m.sub].filter(Boolean).join('. ') || p.title)}" class="wc-pic`);
  }
  const rows = [];
  if (p.meta && p.meta !== p.status) rows.push(['Details', p.meta]);
  const st = stageOf(p);
  if (p.status) rows.push(['Status', cap(p.status)]);
  else if (st !== 'folded') rows.push(['Status', stageLabel(st)]);
  const also = p.pillars.slice(1).map((pl) => D.pillarToCluster[pl]).filter(Boolean).map((kk) => cluster(kk).label);
  if (also.length) rows.push(['Also in', also.join(', ')]);
  const dl = rows.slice(0, 3).map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('');
  const links = (p.links || []).slice(0, 3).map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} <span aria-hidden="true">↗</span>${newTab}</a></li>`).join('');
  return `
    <div class="peek-pic">${pic}</div>
    <div class="peek-body" style="--c:${c.color}">
      <p class="peek-kicker"><span class="fdot"></span>${esc(c.label)}</p>
      <h3 id="peek-title" class="peek-title" tabindex="-1">${esc(p.title)}</h3>
      <p class="peek-sum">${md(p.summary)}</p>
      ${dl ? `<dl class="peek-facts">${dl}</dl>` : ''}
      ${links ? `<ul class="peek-links" aria-label="Links">${links}</ul>` : ''}
      <a class="btn dark peek-open" href="#/p/${esc(p.id)}">${esc(copy().openPage)} <span aria-hidden="true">→</span></a>
    </div>
    <button type="button" class="peek-x" data-peek-close aria-label="${esc(copy().close)}">×</button>`;
}

function initPeek(root) {
  if (peek) return;
  peek = document.createElement('div');
  peek.id = 'peek';
  peek.className = 'peek';
  peek.setAttribute('role', 'dialog');
  peek.setAttribute('aria-labelledby', 'peek-title');
  peek.hidden = true;
  scrim = document.createElement('div');
  scrim.className = 'peek-scrim';
  scrim.hidden = true;
  document.body.append(scrim, peek);

  const fine = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Desktop: hovering a card for a moment shows its quick look; moving onto the quick look keeps it.
  root.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || !fine()) return;
    const card = e.target.closest('.wcard');
    if (!card) return;
    clearTimeout(tClose);
    if (pinned || peekFor === card) return;
    clearTimeout(tOpen);
    tOpen = setTimeout(() => showPeek(card, false), peekFor ? 140 : 320);
  });
  root.addEventListener('pointerout', (e) => {
    if (e.pointerType !== 'mouse') return;
    const card = e.target.closest('.wcard');
    if (!card || card.contains(e.relatedTarget)) return;
    clearTimeout(tOpen);
    if (!pinned) tClose = setTimeout(() => hidePeek(), 240);
  });
  peek.addEventListener('pointerenter', () => clearTimeout(tClose));
  peek.addEventListener('pointerleave', (e) => {
    if (pinned || e.pointerType !== 'mouse') return;
    if (peekFor && peekFor.contains(e.relatedTarget)) return;
    tClose = setTimeout(() => hidePeek(), 240);
  });

  // A click or tap (or Enter) pins the quick look and moves focus into it; a second one closes it.
  root.addEventListener('click', (e) => {
    const card = e.target.closest('.wcard');
    if (!card) return;
    clearTimeout(tOpen);
    if (peekFor === card && pinned) { hidePeek(true); return; }
    showPeek(card, true);
  });

  peek.addEventListener('click', (e) => {
    if (e.target.closest('[data-peek-close]')) { hidePeek(true); return; }
    if (e.target.closest('.peek-open')) hidePeek();
  });
  scrim.addEventListener('click', () => hidePeek(true));

  // Keyboard: Esc closes and returns focus to the card. Tab past the end carries on from the card;
  // Shift+Tab before the start goes back to the card.
  document.addEventListener('keydown', (e) => {
    if (!peekFor) return;
    if (e.key === 'Escape') {
      if (document.querySelector('dialog[open]')) return;
      e.preventDefault();
      hidePeek(peek.contains(document.activeElement) || document.activeElement === peekFor);
      return;
    }
    if (e.key !== 'Tab' || !peek.contains(document.activeElement)) return;
    const f = $$('a[href], button:not([disabled])', peek);
    const card = peekFor;
    if (!e.shiftKey && document.activeElement === f[f.length - 1]) { hidePeek(); card.focus({ preventScroll: true }); }
    else if (e.shiftKey && (document.activeElement === f[0] || document.activeElement.id === 'peek-title')) { e.preventDefault(); hidePeek(); card.focus(); }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!peekFor || peek.contains(e.target) || peekFor.contains(e.target) || e.target === scrim) return;
    hidePeek();
  });
  document.addEventListener('focusin', (e) => {
    if (!peekFor || !pinned || peek.contains(e.target) || e.target === peekFor) return;
    hidePeek();
  });
  window.addEventListener('hashchange', () => hidePeek());
  window.addEventListener('resize', () => { if (peekFor && !pinned) hidePeek(); else if (peekFor) place(); });
  window.addEventListener('scroll', () => { if (peekFor && !pinned && !peek.matches(':hover')) hidePeek(); }, { passive: true });
}

function onRowScroll(row) {
  if (!peekFor || !row.contains(peekFor)) return;
  if (pinned) place(); else hidePeek();
}

function showPeek(card, pin) {
  const p = proj(card.dataset.id);
  if (!p) return;
  if (peekFor !== card) {
    if (peekFor) peekFor.setAttribute('aria-expanded', 'false');
    peek.innerHTML = peekHTML(p);
    peekFor = card;
    pinned = false;
  }
  card.setAttribute('aria-expanded', 'true');
  const sheet = sheetMQ();
  const fresh = peek.hidden;
  peek.classList.toggle('sheet', sheet);
  peek.hidden = false;
  scrim.hidden = !(sheet && pin);
  peek.setAttribute('aria-modal', String(sheet && pin));
  if (!sheet) place();
  if (pin) {
    pinned = true;
    peek.classList.add('pinned');
    if (featureOf(p.id) === 'work') { S.sub = cluster(clusterOf(p.id)).label; renderTree(); }
    peek.querySelector('.peek-title').focus({ preventScroll: true });
  }
  if (fresh && !reducedMotion()) {
    peek.animate(sheet
      ? [{ transform: 'translateY(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }]
      : [{ transform: 'translateY(6px) scale(.98)', opacity: 0 }, { transform: 'none', opacity: 1 }],
    { duration: sheet ? 240 : 160, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
}

export function hidePeek(restore = false) {
  clearTimeout(tOpen);
  clearTimeout(tClose);
  if (!peekFor) return;
  const card = peekFor;
  const wasPinned = pinned;
  card.setAttribute('aria-expanded', 'false');
  peek.hidden = true;
  scrim.hidden = true;
  peek.classList.remove('pinned', 'sheet');
  peekFor = null;
  pinned = false;
  if (wasPinned && S.sub) { S.sub = null; renderTree(); }
  if (restore && card.isConnected) card.focus({ preventScroll: true });
}

// Beside the card when there is room (right, else left), otherwise below it; kept inside the window.
function place() {
  if (!peekFor || peek.classList.contains('sheet')) return;
  const r = peekFor.getBoundingClientRect();
  const W = peek.offsetWidth, H = peek.offsetHeight;
  const vw = document.documentElement.clientWidth, vh = window.innerHeight;
  const gap = 12, edge = 12, top0 = 64;
  let left = r.right + gap;
  let top = r.top;
  if (left + W > vw - edge) left = r.left - gap - W;
  if (left < (isPhone() ? edge : 300)) {
    left = Math.min(Math.max(r.left + r.width / 2 - W / 2, edge), vw - W - edge);
    top = r.bottom + gap;
    if (top + H > vh - edge && r.top - gap - H > top0) top = r.top - gap - H;
  }
  top = Math.max(top0, Math.min(top, vh - H - edge));
  // The quick look is placed absolutely in the page (so it scrolls with it): its origin is the document's.
  const host = (getComputedStyle(document.body).position === 'static' ? document.documentElement : document.body).getBoundingClientRect();
  peek.style.left = `${Math.round(left - host.left)}px`;
  peek.style.top = `${Math.round(top - host.top)}px`;
}

// ---------- the letter (a crane on the map unfolds into it) ----------

function stampHTML(p, c) {
  const still = mediaStill(p);
  if (still) return `<img src="${esc(thumb(still.src))}" alt="Stamp: ${esc(still.alt)}">`;
  const [bg, fg] = TILE_COLORS[p.media?.color] || TILE_COLORS.frame;
  return `<span class="stamp-tile" style="background:${bg};color:${fg}">${esc(p.media?.text || p.title)}</span>`;
}

function postmark(f) {
  const a = f.op.toUpperCase(), b = f.label.toUpperCase();
  return `<svg class="postmark" width="120" height="70" viewBox="0 0 120 70" role="img" aria-label="Postmark: ${esc(f.op)} / ${esc(f.label)}">
    <circle cx="34" cy="34" r="27" fill="none" stroke="#C2463A" stroke-width="1.6"/><circle cx="34" cy="34" r="21" fill="none" stroke="#C2463A" stroke-width="1"/>
    <text x="34" y="31" text-anchor="middle" font-family="Inter, sans-serif" font-weight="700" font-size="${a.length > 9 ? 6 : 7.5}" fill="#C2463A">${esc(a)}</text>
    <text x="34" y="41" text-anchor="middle" font-family="Inter, sans-serif" font-weight="600" font-size="${b.length > 9 ? 6 : 7}" fill="#C2463A">${esc(b)}</text>
    <path d="M64 22 q8 -5 16 0 t16 0 t16 0 M64 32 q8 -5 16 0 t16 0 t16 0 M64 42 q8 -5 16 0 t16 0 t16 0" stroke="#C2463A" stroke-width="1.3" fill="none"/></svg>`;
}

function letterHTML(p) {
  const k = clusterOf(p.id);
  const c = cluster(k);
  const f = feature(featureOf(p.id));
  const text = (p.body && p.body[0]) || p.summary;
  const rows = [];
  if (text !== p.summary) rows.push(['In short', p.summary]);
  if (p.meta && p.meta !== p.status) rows.push(['Details', p.meta]);
  if (p.status) rows.push(['Status', p.status]);
  const dl = rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('');
  const links = (p.links || []).map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} <span aria-hidden="true">↗</span><span class="sr-only"> (opens in a new tab)</span></a></li>`).join('');
  return `
  <div class="letter-wrap">
    <div class="letter-pos">
      <img class="letter-crane" src="media/crane/crane-big.webp" alt="" width="506" height="363">
      <article class="letter" style="--c:${c.color}">
        <span class="stamp-space" aria-hidden="true"></span>
        <div class="stamp"><div class="stamp-in">${stampHTML(p, c)}<span class="stamp-cap">${esc(c.label.toUpperCase())}</span></div></div>
        ${postmark(f)}
        <p class="letter-eyebrow">Unfolded from ${esc(possessive(p.title))} crane · ${esc(c.label)}</p>
        <h2 id="letter-title" class="letter-title" tabindex="-1">${esc(p.title)}</h2>
        <p class="letter-text">${md(text)}</p>
        ${dl ? `<dl class="letter-facts">${dl}</dl>` : ''}
        ${links ? `<ul class="letter-links" aria-label="Links">${links}</ul>` : ''}
        <div class="letter-actions">
          <a class="btn dark" href="#/p/${esc(p.id)}" data-open>Open ${esc(p.id)}.part →</a>
          <button type="button" class="btn line" data-fold>Fold it back up</button>
        </div>
      </article>
    </div>
  </div>`;
}

function initLetter() {
  const dlg = $('#letter');
  if (dlg.dataset.ready) return;
  dlg.dataset.ready = '1';
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); foldAndClose(); });
  dlg.addEventListener('click', (e) => {
    if (e.target.closest('[data-fold]')) { foldAndClose(); return; }
    if (e.target.closest('[data-open]')) { leaving = true; dlg.close(); return; } // the link then opens the project
    if (e.target === dlg || e.target.classList.contains('letter-wrap')) foldAndClose();
  });
  dlg.addEventListener('close', () => {
    if (lastCrane) lastCrane.classList.remove('perch');
    document.body.classList.remove('letter-open');
    S.sub = null;
    renderTree();
    if (!leaving && lastCrane && lastCrane.isConnected) lastCrane.focus({ preventScroll: true });
    leaving = false;
  });
}

export function openLetter(id, btn) {
  const p = proj(id);
  if (!p) return;
  hidePeek();
  const dlg = $('#letter');
  dlg.innerHTML = letterHTML(p);
  lastCrane = btn || null;
  if (btn) btn.classList.add('perch');
  if (featureOf(id) === 'work') { S.sub = cluster(clusterOf(id)).label; renderTree(); }
  document.body.classList.add('letter-open');
  dlg.showModal();
  dlg.scrollTop = 0;
  const crane = dlg.querySelector('.letter-crane');
  const letter = dlg.querySelector('.letter');
  if (!reducedMotion() && btn) {
    const from = btn.getBoundingClientRect();
    const to = crane.getBoundingClientRect();
    if (to.width > 0) {
      const dx = from.left + from.width / 2 - (to.left + to.width / 2);
      const dy = from.top + from.height / 2 - (to.top + to.height / 2);
      const s = Math.max(0.12, from.width / to.width);
      crane.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0.85 },
        { transform: `translate(${dx * 0.45}px, ${dy * 0.5 - 90}px) scale(${(s + 1) / 2}) rotate(-10deg)`, offset: 0.55 },
        { transform: 'none', opacity: 1 }
      ], { duration: 780, easing: 'cubic-bezier(.33,.66,.36,1)' });
    }
    letter.animate([
      { transform: 'rotate(-1.4deg) scale(.2, .04)', opacity: 0 },
      { transform: 'rotate(-1.4deg) scale(.2, .04)', opacity: 0, offset: 0.45 },
      { transform: 'rotate(-1.4deg) scale(1, .55)', opacity: 1, offset: 0.75 },
      { transform: 'rotate(-1.4deg) scale(1)', opacity: 1 }
    ], { duration: 820, easing: 'ease-out' });
  }
  dlg.querySelector('.letter-title').focus({ preventScroll: true });
}

function foldAndClose() {
  const dlg = $('#letter');
  if (!dlg.open) return;
  const letter = dlg.querySelector('.letter');
  if (reducedMotion() || !letter) { dlg.close(); return; }
  const a = letter.animate([
    { transform: 'rotate(-1.4deg) scale(1)', opacity: 1 },
    { transform: 'rotate(-1.4deg) scale(.25, .05)', opacity: 0 }
  ], { duration: 280, easing: 'ease-in', fill: 'forwards' });
  dlg.querySelector('.letter-crane')?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' });
  a.onfinish = () => dlg.close();
}
