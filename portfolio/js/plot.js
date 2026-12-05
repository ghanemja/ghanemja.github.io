// All projects (Pattern1), inside Try it here (js/showcase.js frames it), one tab at a time so the page
// stays short, with nothing behind a sideways scroll:
//   Tabs        a row of tabs (js/tabs.js, the WAI-ARIA pattern): Try it here (the bento of mini screens,
//               js/showcase.js), each theme with its count (emphasized themes first), then the curated
//               groups (data/site.json → work.groups), Productivity tools and Also built. One panel shows
//               at a time; the choice is kept for the session, and a configuration picks its own first
//               tab (site.json configs[].tab; a free-text search opens on the theme with the most matches).
//               All the tabs show at once and wrap onto more lines on narrow screens. (Start here is gone:
//               the bento is the featured set; shelves.json startHere keeps its picks.)
//   Panels      a theme's cards in a wrapping grid; Also built as compact rows
//   Filters     the quick filters (Try it here, In progress, Has code, Has video; these AND together).
//               While one is on, the tabs step aside for one grid of every matching project across
//               the themes, with the count and "Clear filters". On desktop the bar (tabs and filters)
//               stays at the top of the screen while you are inside All work
//   List        every project as one compact row: thumb, title, one line, theme, status, links
//   Map         the paper-crane plot, a calmer secondary view; a crane still unfolds its letter
//   Cards       each card carries its buttons: up to two of the project's links (new tab) and
//               "Open the page"; a click anywhere else on the card opens the page too. A card whose
//               project has a clip plays it in its picture on hover or focus (on phones, while the
//               card is mostly on screen, two at a time); a live project's card has a "Try it here"
//               badge that opens its site in the live window (js/live.js)
// Projects without a picture get an ink tile drawn from their media text. The tree's All projects
// rows, the search and the pillar links all go through setFilters().
import { D, proj, clusterOf, cluster, shelf, shelfOf, spriteOf, stageOf, stageLabel, featureOf, feature } from './data.js';
import { $, $$, esc, md, plain, hashRand, thumb, mediaStill, reducedMotion, TILE_COLORS } from './util.js';
import { S, render as renderTree } from './tree.js';
import { C, isEmphasized } from './config.js';
import { openLive, liveUrl } from './live.js';
import { wireTabs, markTabs } from './tabs.js';
import { bentoHTML, wireShowcase } from './showcase.js';
import { puzzle } from './puzzle.js';

// The approved frame drew the plot on a 1440 x 900 stage; positions are kept as percentages of that box.
const BOX = { x0: 350, x1: 1410, y0: 240, y1: 850 };
const BW = BOX.x1 - BOX.x0, BH = BOX.y1 - BOX.y0;
const X = (n) => 390 + n * 97;
const Y = (c) => 792 - c * 50;
const pctX = (x) => (((x - BOX.x0) / BW) * 100).toFixed(3) + '%';
const pctY = (y) => (((y - BOX.y0) / BH) * 100).toFixed(3) + '%';

const VIEWS = ['grid', 'list', 'map'];
const VIEW_KEY = 'janelle.work.view';
const TAB_KEY = 'janelle.work.tab';
let pts = [];
let view = 'grid';
let tab = 'start';           // the selected tab: 'start' (the bento) or a shelf key (a theme or a group)
let mapBuilt = false;
let listShown = false;
const filters = new Set();   // several themes at once (a pillar's link): a project shows if it is in any of them
const quick = new Set();     // quick filters: a project shows only if it passes all of them
let lastCrane = null;
let restored = false;        // the tab came back from earlier in the session
export const tabRestored = () => restored;
let leaving = false;

const copy = () => D.shelves.copy;
const fill = (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => (k in o ? o[k] : m));
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const newTab = '<span class="sr-only"> (opens in a new tab)</span>';
const isGitHub = (u) => { try { return /(^|\.)github\.com$/.test(new URL(u).hostname); } catch { return false; } };
const groupDef = (k) => (D.site.work.groups || {})[k];
const isEnd = (k) => !!(groupDef(k) && groupDef(k).end);   // Also built: last, compact rows, not in Start here
const countText = (n) => (n === 1 ? copy().countOne : fill(copy().count, { n }));

function possessive(t) { return /s$/i.test(t) ? `${t}’` : `${t}’s`; }

// A project's clip for its card: its own video, or the clip of its live site.
function clipOf(p) {
  const m = p.media || {};
  if (m.type === 'video' && m.src) return m.src;
  if (p.screen && p.screen.src) return p.screen.src;
  return null;
}

// The quick filters. Each is a plain test on the project's data.
const QUICK = {
  live: (p) => !!liveUrl(p),
  wip: (p) => (p.status || '').toLowerCase() === 'in progress',
  code: (p) => (p.links || []).some((l) => isGitHub(l.url)),
  video: (p) => !!clipOf(p) || (p.gallery || []).some((g) => g.type === 'video')
};
const QICON = {
  live: '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><rect x="1.5" y="2.5" width="13" height="11" rx="2"/><path d="M1.5 5.5h13"/><path d="M6.6 7.6v4l3.4-2z" class="fill"/></svg>',
  wip: '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="5.8"/><path d="M8 2.2a5.8 5.8 0 0 1 0 11.6z" class="fill"/></svg>',
  code: '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5"/></svg>',
  video: '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><rect x="1.5" y="3" width="13" height="10" rx="2"/><path d="M6.5 5.8v4.4L10.3 8z" class="fill"/></svg>'
};
const PLAY = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M5 3.2v9.6L12.6 8z"/></svg>';

function shown(p) {
  if (filters.size && !filters.has(shelfOf(p.id))) return false;
  for (const q of quick) if (!QUICK[q](p)) return false;
  return true;
}
const filtering = () => filters.size > 0 || quick.size > 0;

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

// "Try it here": a live project's badge, above the card's own link; it opens the live window.
function tryHTML(p, cls = 'wc-try') {
  if (!liveUrl(p)) return '';
  return `<button type="button" class="${cls}" data-try="${esc(p.id)}" aria-label="${esc(fill(copy().tryLabel, { title: p.title }))}">${QICON.live}<span>${esc(copy().tryHere)}</span></button>`;
}

// A card's picture: the project's image or video poster (640px copy), a gallery still, or an ink tile.
// Card pictures are decorative (the title sits right under them); the project page carries the alt text.
// A project with a clip gets a small play mark; the clip itself is only added when it first plays.
function picHTML(p) {
  const m = p.media || {};
  const still = mediaStill(p);
  const badge = badgeText(p);
  const b = badge ? `<span class="wc-badge">${esc(badge)}</span>` : '';
  const extra = b + tryHTML(p) + (clipOf(p) ? `<span class="wc-play" aria-hidden="true">${PLAY}</span>` : '');
  if (still && still.src) {
    const loose = m.type !== 'image' && m.type !== 'video';
    const pos = still.pos ? ` style="object-position:${esc(still.pos)}"` : '';
    return `<span class="wc-pic${loose ? ' loose' : ''}"><img src="${esc(thumb(still.src))}" alt=""${pos} loading="lazy" decoding="async">${extra}</span>`;
  }
  return inkTile(p).replace(/<\/span>$/, `${extra}</span>`);
}

// The card's own attributes for its clip (src, and the still's framing so the clip lines up).
function clipAttrs(p) {
  const src = clipOf(p);
  if (!src) return '';
  const pos = (mediaStill(p) || {}).pos;
  return ` data-clip="${esc(src)}"${pos ? ` data-pos="${esc(pos)}"` : ''}`;
}

// A one-line hook from the project's own summary: the curated fragment, or its first sentence.
function hookOf(p) {
  const h = D.shelves.hooks[p.id];
  if (h) return h;
  const s = plain(p.summary);
  const first = s.split(/(?<=[.!?])\s+/)[0];
  return first.replace(/[.]$/, '');
}

// The buttons on a card, at its foot: up to two of the project's links as pills (a new tab), then
// "Open the page". That link's ::after covers the whole card, so a click anywhere else opens the page;
// the pills sit above it.
function pillsHTML(p) {
  return (p.links || []).slice(0, 2).map((l) => `<a class="wc-link" href="${esc(l.url)}" target="_blank" rel="noopener"><span class="wc-ll">${esc(l.label)}</span> <span aria-hidden="true">↗</span>${newTab}</a>`).join('');
}
function actsHTML(p) {
  return `<div class="wc-acts">${pillsHTML(p)}<a class="wc-open" href="#/p/${esc(p.id)}">${esc(copy().openPage)}<span class="sr-only">: ${esc(p.title)}</span> <span aria-hidden="true">→</span></a></div>`;
}

// ---------- the panels: a theme's cards in a grid, Also built as compact rows ----------

function gridCard(p, i) {
  return `<li class="wc-li" data-id="${esc(p.id)}" style="--i:${Math.min(i, 11)}"><article class="wcard" data-id="${esc(p.id)}"${clipAttrs(p)}>
      ${picHTML(p)}
      <div class="wc-body"><h4 class="wc-t">${esc(p.title)}</h4><span class="wc-m">${esc(p.meta || '')}</span></div>${actsHTML(p)}</article></li>`;
}

// A small picture for a row: the 640px still, or a mini ink tile in the project's tint.
function rowThumb(p) {
  const still = mediaStill(p);
  if (still && still.src) {
    const pos = still.pos ? ` style="object-position:${esc(still.pos)}"` : '';
    return `<span class="wr-pic"><img src="${esc(thumb(still.src))}" alt=""${pos} loading="lazy" decoding="async"></span>`;
  }
  const m = p.media || {};
  const [bg, fg] = TILE_COLORS[m.color] || TILE_COLORS.frame;
  return `<span class="wr-pic wr-tile" style="--tb:${bg};--tf:${fg}"><span>${esc(m.text || p.title)}</span></span>`;
}

function statusHTML(p) {
  const st = stageOf(p);
  return st === 'folded' ? `<span class="wr-built">${esc(stageLabel(st))}</span>` : `<span class="wr-tag">${esc(stageLabel(st))}</span>`;
}

// One row: thumb, title (the row's link to the page, stretched over the row), one line, theme, status,
// then "Try it here" and the link pills above the stretched link.
function rowHTML(p, i) {
  const k = shelfOf(p.id);
  const c = shelf(k);
  return `<li class="wrow" data-id="${esc(p.id)}" style="--c:${c.color};--i:${Math.min(i, 13)}">
      ${rowThumb(p)}
      <span class="wr-main"><a class="wr-t" href="#/p/${esc(p.id)}">${esc(p.title)}</a><span class="wr-hook">${esc(hookOf(p))}</span></span>
      <span class="wr-theme"><span class="fdot"></span><span class="wr-tl">${esc(c.label)}</span></span>
      <span class="wr-st">${statusHTML(p)}</span>
      <span class="wr-acts">${tryHTML(p, 'wc-try in-row')}${pillsHTML(p)}</span>
    </li>`;
}

// One tab panel per theme or group, named by its tab (and an h3 for the heading list). Hidden until
// its tab is chosen.
function shelfHTML(k) {
  const c = shelf(k);
  const g = groupDef(k);
  const body = isEnd(k)
    ? `${g.lead ? `<p class="shelf-lead">${esc(g.lead)}</p>` : ''}<ul class="wlist compact" role="list">${D.members[k].map((p, i) => rowHTML(p, i)).join('')}</ul>`
    : `<ul class="wgrid" role="list">${D.members[k].map((p, i) => gridCard(p, i)).join('')}</ul>`;
  return `
  <section class="shelf${isEnd(k) ? ' shelf-end' : ''}" id="shelf-${k}" data-k="${k}" style="--c:${c.color}" role="tabpanel" aria-labelledby="wtab-${k}" hidden>
    <h3 class="sr-only">${esc(c.label)}</h3>
    ${body}
  </section>`;
}

// While a filter is on: one grid of every project across the themes; applyFilters hides the rest.
function resultsHTML() {
  return `
  <section class="shelf shelf-res" id="work-results" data-k="res" aria-labelledby="res-t" hidden>
    <h3 class="sr-only" id="res-t">${esc(copy().results)}</h3>
    <ul class="wgrid" id="res-grid" role="list">${emphOrder().flatMap((k) => D.members[k]).map((p, i) => gridCard(p, i)).join('')}</ul>
  </section>`;
}

// ---------- the list: every project as one row ----------

function listHTML() {
  const L = copy().listCols;
  return `
    <div class="wl-head" aria-hidden="true"><span></span><span>${esc(L[0])}</span><span>${esc(L[1])}</span><span>${esc(L[2])}</span><span>${esc(L[3])}</span></div>
    <ul class="wlist" id="wlist" role="list">${emphOrder().flatMap((k) => D.members[k]).map((p, i) => rowHTML(p, i)).join('')}</ul>`;
}

// ---------- the bar: the quick filters, then the tabs ----------

// The tab order: Try it here (the bento), the themes (emphasized ones, or the ones holding the most matches, first),
// then the curated groups (Productivity tools, then Also built).
function tabKeys() {
  return ['start', ...emphOrder().filter((k) => !groupDef(k)), ...D.groupKeys.filter((k) => !isEnd(k)), ...D.groupKeys.filter(isEnd)];
}
// the groups start a line of their own on wider screens (css/work.css)
const TAB_BREAK = '<span class="wtabs-br" aria-hidden="true"></span>';

function tabHTML(k) {
  if (k === 'start') return `<button type="button" role="tab" class="wtab wtab-start" id="wtab-start" data-k="start" aria-controls="start-here" aria-selected="false" tabindex="-1">${QICON.live}${esc((D.site.show && D.site.show.tab) || copy().startHere)}</button>`;
  const c = shelf(k);
  const n = D.members[k].length;
  return `<button type="button" role="tab" class="wtab${groupDef(k) ? ' gtab' : ''}" id="wtab-${k}" data-k="${k}" aria-controls="shelf-${k}" aria-selected="false" tabindex="-1" style="--c:${c.color}"><span class="fdot"></span>${esc(c.label)} <span class="n count" data-to="${n}">${n}</span></button>`;
}

function barHTML() {
  const V = copy();
  const qs = Object.keys(QUICK).map((q) => {
    const n = D.projects.filter(QUICK[q]).length;
    return `<button type="button" class="fchip qchip" data-q="${q}" aria-pressed="false">${QICON[q]}${esc(V.quick[q])} <span class="n">${n}</span></button>`;
  }).join('');
  // the quick filters first, so the tabs sit right on top of their panel (and Tab goes from the tab
  // row straight into it)
  return `
    <div class="wbar-row wquick-row"><span class="wbar-lab" aria-hidden="true">${esc(V.only)}</span>
      <div class="wchips" id="quick" role="group" aria-label="Show only">${qs}</div>
      <span class="wbar-end"><span class="wcount" id="work-count" aria-live="polite">${esc(countText(D.projects.length))}</span>
      <button type="button" class="wclear" data-clear hidden>${esc(V.clear)} <span aria-hidden="true">×</span></button></span></div>
    <div class="wbar-row wtabs-row" id="wtabs-row"><div class="wtabs" id="work-tabs" role="tablist" aria-label="${esc(V.themes)}">${tabKeys().map((k, i, ks) => (k === ks.find(groupDef) ? TAB_BREAK : '') + tabHTML(k)).join('')}</div></div>`;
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
    return `<span class="pchip" data-k="${k}" aria-hidden="true" style="left:${pctX(X(n))};top:${pctY(Y(cr))};--c:${c.color}"><span class="fdot"></span>${esc(c.label)}<span class="n">${pts.filter((pt) => pt.k === k).length}</span></span>`;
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

// The shelf order: the themes (emphasized ones, or the ones holding the most matches, first), each
// curated group right after the theme it names, and the end groups (Also built) last.
function emphOrder() {
  const a = C.active;
  const ends = D.groupKeys.filter(isEnd);
  const mids = D.groupKeys.filter((k) => !isEnd(k));
  let keys = D.clusterKeys.slice();
  if (a && a.matches) {
    const n = (k) => D.members[k].filter((p) => a.matches.has(p.id)).length;
    return [...keys, ...mids].sort((x, y) => n(y) - n(x)).concat(ends);
  }
  if (a && a.emphasis) {
    const at = (k) => { const i = [...a.emphasis].indexOf(k); return i < 0 ? 99 : i; };
    keys = keys.sort((x, y) => at(x) - at(y));
  }
  for (const g of mids) {
    const i = keys.indexOf(groupDef(g).after);
    keys.splice(i < 0 ? keys.length : i + 1, 0, g);
  }
  return keys.concat(ends);
}

const itemsOf = (host) => [...host.querySelectorAll(':scope > li[data-id]')];
const emOf = (li) => isEmphasized(proj(li.dataset.id));

// Rows or cards across the themes (the list, the filter results): theme by theme in the shelf order,
// the emphasized projects first inside each theme.
function sortAcross(host, order, cap) {
  const rank = new Map(order.map((k, i) => [k, i]));
  itemsOf(host).map((li, i) => [li, i]).sort(([x, i], [y, j]) => {
    const r = rank.get(shelfOf(x.dataset.id)) - rank.get(shelfOf(y.dataset.id));
    return r || ((emOf(y) === true) - (emOf(x) === true)) || i - j;
  }).forEach(([li], i) => { li.style.setProperty('--i', String(Math.min(i, cap))); host.appendChild(li); });
}

export function applyEmphasis() {
  if (!$('#work-tabs')) return;

  // Tabs: emphasized themes (or the themes holding the most matches) first; inside a theme, the
  // matching projects first, the rest a little quieter. The list and the filter results follow.
  const order = emphOrder();
  const a = C.active;
  const tl = $('#work-tabs');
  tabKeys().forEach((k, i, ks) => {
    if (k === ks.find(groupDef)) tl.appendChild(tl.querySelector('.wtabs-br'));
    const t = tl.querySelector(`[data-k="${k}"]`);
    if (t) tl.appendChild(t);
  });
  $$('#shelves .shelf').forEach((sh) => {
    const k = sh.dataset.k;
    if (!D.members[k]) return;
    const ul = sh.querySelector('.wgrid, .wlist');
    itemsOf(ul).sort((x, y) => (emOf(y) === true) - (emOf(x) === true)).forEach((li, i) => { li.style.setProperty('--i', String(Math.min(i, 11))); ul.appendChild(li); });
    const g = groupDef(k);
    const em = !!(a && a.emphasis && a.emphasis.has(g ? g.after : k));
    sh.classList.toggle('emph', em);
    tl.querySelector(`[data-k="${k}"]`)?.classList.toggle('emph', em);
  });
  sortAcross($('#res-grid'), order, 11);
  sortAcross($('#wlist'), order, 13);
  $$('#plot-root li[data-id]').forEach((li) => {
    const e = emOf(li);
    const el = li.firstElementChild.classList.contains('wcard') ? li.firstElementChild : li;
    el.classList.toggle('match', e === true && !!(a && a.matches));
    el.classList.toggle('quiet', e === false && !!(a && a.matches));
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
  $$('#plot .pchip, #plot .glow').forEach((el) => {
    const k = el.dataset.k;
    let q = false;
    if (a && a.matches) q = !D.projects.some((p) => clusterOf(p.id) === k && a.matches.has(p.id));
    else if (a && a.emphasis) q = !a.emphasis.has(k);
    el.classList.toggle('muted', q);
  });
  applyFilters();
  watchClips();
}

// ---------- tabs, filters and views ----------

export function renderPlot() {
  pts = points();
  $('#work-bar').innerHTML = barHTML();
  const root = $('#plot-root');
  root.innerHTML = `
    <div class="wempty" id="work-empty" role="status" hidden><p>${esc(copy().empty)}</p><button type="button" class="wclear" data-clear>${esc(copy().clear)} <span aria-hidden="true">×</span></button></div>
    <div class="start tr-start" id="start-here" role="tabpanel" aria-labelledby="wtab-start">${bentoHTML()}</div>
    <div class="shelves" id="shelves">${D.shelfKeys.map(shelfHTML).join('')}${resultsHTML()}</div>
    <div class="wlist-view" id="list-view" hidden>${listHTML()}</div>
    <div class="map" id="map-view" hidden>${mapHTML()}</div>`;

  wireShowcase(root);
  // every grid of cards is a jigsaw board (js/puzzle.js); the theme grids' pieces come in different sizes
  $$('#plot-root .tr-grid').forEach((ul) => puzzle(ul));
  $$('#plot-root .wgrid').forEach((ul) => puzzle(ul, { sizes: true }));
  const bar = $('#work-bar');
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('.qchip');
    if (!b) return;
    const q = b.dataset.q;
    if (quick.has(q)) quick.delete(q); else quick.add(q);
    applyFilters();
  });
  // A jump to a theme (the tree, the search) scrolls to its panel while the bar is pinned to the top
  // of the screen, and to the bar itself where it is not, so the tab row is in view either way.
  wireTabs($('#work-tabs'), {
    select: (k, o) => selectTab(k, o),
    scrollTo: (panel) => (getComputedStyle(bar).position === 'sticky' ? panel : bar)
  });
  $('#work').addEventListener('click', (e) => {
    const clr = e.target.closest('[data-clear]');
    if (clr) {
      filters.clear(); quick.clear(); applyFilters();
      const to = view === 'grid' ? $('#work-tabs [aria-selected="true"]') : $('#quick .qchip');
      if (to) to.focus({ preventScroll: true });
      return;
    }
    const t = e.target.closest('[data-try]');
    if (t) { const p = proj(t.dataset.try); stopClips(); openLive(p, liveUrl(p), t); }
  });
  // the bar's height, so a panel scrolled to lands just under it (css/work.css)
  if ('ResizeObserver' in window) new ResizeObserver(() => $('#work').style.setProperty('--wbar-h', `${Math.round(bar.offsetHeight)}px`)).observe(bar);

  $$('#try .work-tools .seg-btn').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view, true)));

  $('#plot').addEventListener('click', (e) => {
    const b = e.target.closest('.crane');
    if (b) openLetter(b.dataset.id, b);
  });

  if (reducedMotion() || !document.documentElement.classList.contains('motion')) mapBuilt = true;
  else $$('#plot .crane').forEach((b) => b.classList.add('unborn'));

  initClips(root);
  let saved = null, savedTab = null;
  try { saved = sessionStorage.getItem(VIEW_KEY); savedTab = sessionStorage.getItem(TAB_KEY); } catch { /* storage blocked */ }
  restored = savedTab === 'start' || !!(savedTab && D.members[savedTab]);
  tab = restored ? savedTab : defaultTab();
  markTabs($('#work-tabs'), tab);
  setView(VIEWS.includes(saved) ? saved : 'grid');
  applyEmphasis();
  initLetter();
}

export function setView(v, remember = false) {
  view = VIEWS.includes(v) ? v : 'grid';
  if (remember) { try { sessionStorage.setItem(VIEW_KEY, view); } catch { /* storage blocked */ } }
  $('#shelves').hidden = view !== 'grid';
  $('#list-view').hidden = view !== 'list';
  $('#map-view').hidden = view !== 'map';
  $$('#try .work-tools .seg-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
  document.getElementById('work')?.setAttribute('data-view', view);
  if (view === 'map' && !mapBuilt) { mapBuilt = true; runCraneBuild(); }
  if (view === 'list' && !listShown) {
    listShown = true;
    // the rows rise in, once, the first time the list opens
    const lv = $('#list-view');
    if (document.documentElement.classList.contains('motion') && !reducedMotion()) { lv.classList.add('fresh'); setTimeout(() => lv.classList.remove('fresh'), 1300); }
  }
  applyFilters();
}

// Shows one tab's panel: Start here or a theme. From outside (the tree, the search, a pillar's link)
// it also turns the filters off and brings the grid back. Remembered for the session.
export function selectTab(k, o = {}) {
  if (k !== 'start' && !(D.members[k] && k !== 'res')) k = 'start';
  tab = k;
  try { sessionStorage.setItem(TAB_KEY, k); } catch { /* storage blocked */ }
  filters.clear(); quick.clear();
  if (view !== 'grid') setView('grid', true);
  const t = markTabs($('#work-tabs'), k);
  stopClips();
  applyFilters();
  if (o.focus && t) t.focus();
  // with the bar pinned to the top, a shorter panel could leave the reader below All work: bring the
  // new panel's top back under the bar (jumps from elsewhere scroll on their own)
  if (!o.user) return;
  const bar = $('#work-bar');
  const panel = k === 'start' ? $('#start-here') : document.getElementById(`shelf-${k}`);
  if (panel && getComputedStyle(bar).position === 'sticky' && panel.getBoundingClientRect().top < bar.getBoundingClientRect().bottom) panel.scrollIntoView({ block: 'start' });
}

// The tab a configuration opens on: its own (site.json configs[].tab, e.g. Open tools for Engineers), the
// theme holding the most matches for a free-text search, or else the bento.
function defaultTab() {
  const a = C.active;
  if (a && a.matches) return emphOrder().find((k) => D.members[k].some((p) => a.matches.has(p.id))) || 'start';
  return a && a.tab && D.members[a.tab] ? a.tab : 'start';
}

// A new configuration (a persona, a search) opens on its own tab, with the filters off.
export function resetTab() {
  tab = defaultTab();
  try { sessionStorage.setItem(TAB_KEY, tab); } catch { /* storage blocked */ }
  filters.clear(); quick.clear();
  markTabs($('#work-tabs'), tab);
  applyFilters();
}

// From outside (the search's "Open source", the "see everything I've open-sourced" link): one quick
// filter on, alone (Has code), in whichever view is showing.
export function showQuick(q) {
  if (!QUICK[q]) return;
  filters.clear(); quick.clear(); quick.add(q);
  applyFilters();
}

// From outside (the hero crane's "All 64 projects"): every theme and group as one grid.
export function showAll() {
  filters.clear(); quick.clear();
  D.shelfKeys.forEach((k) => filters.add(k));
  if (view === 'map') setView('grid', true);
  applyFilters();
}

// an ink red line runs under a tab's name: the one a jump from the tree or the search chose
function flashTab(k) {
  const t = document.getElementById(`wtab-${k}`);
  if (!t) return;
  t.classList.remove('flash'); void t.offsetWidth; t.classList.add('flash');
  setTimeout(() => t.classList.remove('flash'), 2400);
}

// From outside (the tree's All projects rows, the search, the pillar links): one theme or group
// selects its tab (and marks it); several (a pillar's "All 31 research projects") show just those
// themes as one grid, with the count naming them and "Clear filters".
export function setFilters(keys, opts = {}) {
  const ks = keys.filter((k) => D.members[k]);
  if (ks.length === 1) { selectTab(ks[0]); flashTab(ks[0]); return; }
  filters.clear();
  quick.clear();
  ks.forEach((k) => filters.add(k));
  if (opts.theme && view !== 'grid') setView('grid', true);
  applyFilters();
}

const andList = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

// The quick filters AND together (and the themes from a pillar's link, if any). With none on, the grid
// shows the tabs and the selected panel; with any on, one grid of what matches, the count and "Clear
// filters". The list hides the rows left out; the map dims their cranes.
function applyFilters() {
  const V = copy();
  const on = filtering();
  const tabbed = view === 'grid' && !on;
  $$('#quick .qchip').forEach((b) => b.setAttribute('aria-pressed', String(quick.has(b.dataset.q))));
  const total = D.projects.filter(shown).length;
  itemsOf($('#res-grid')).forEach((li) => { li.hidden = !shown(proj(li.dataset.id)); });
  itemsOf($('#wlist')).forEach((li) => { li.hidden = !shown(proj(li.dataset.id)); });
  $$('#plot .crane').forEach((b) => b.classList.toggle('dim', !shown(proj(b.dataset.id))));
  $$('#plot .glow, #plot .pchip').forEach((el) => el.classList.toggle('dim', !pts.some((pt) => pt.k === el.dataset.k && shown(pt.p))));
  $('#wtabs-row').hidden = !tabbed;
  $('#start-here').hidden = !tabbed || tab !== 'start';
  $$('#shelves > .shelf').forEach((sh) => { sh.hidden = sh.id === 'work-results' ? !on : (!tabbed || sh.dataset.k !== tab); });
  const cnt = $('#work-count');
  cnt.hidden = tabbed;   // each tab carries its own count
  const all = filters.size === D.shelfKeys.length;
  cnt.textContent = all && !quick.size ? fill(D.site.work.eyebrow, { n: total }) : filters.size && !all ? fill(V.countIn, { count: countText(total), themes: andList([...filters].map((k) => shelf(k).label)) }) : countText(total);
  $$('#work [data-clear]').forEach((b) => { if (b.closest('#work-bar')) b.hidden = !on; });
  $('#work-empty').hidden = !(on && total === 0);
  const w = document.getElementById('work');
  w?.classList.toggle('filtered', on);
  w?.setAttribute('data-tab', tabbed ? tab : '');
}

// ---------- clips on the cards ----------
// Desktop: a card's clip plays in its picture while the pointer is over the card or a link in it has
// the keyboard focus. Phones (no hover, or under 700px): it plays while the card is mostly on screen,
// two at a time at most. The <video> is only made, and its file only loaded, the first time it plays;
// until it is playing the still stays. Under reduced motion nothing plays.

const playing = new Set();
let clipIO = null;
const seen = new WeakSet();
const ratios = new Map();
const inViewMode = () => matchMedia('(hover: none), (max-width: 699px)').matches;

function startClip(card) {
  if (!card.dataset.clip || reducedMotion()) return;
  let v = card.querySelector('video.wc-clip');
  if (!v) {
    const pic = card.querySelector('.wc-pic');
    v = document.createElement('video');
    v.className = 'wc-clip';
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'none';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    v.disablePictureInPicture = true;
    if (card.dataset.pos) v.style.objectPosition = card.dataset.pos;
    v.addEventListener('playing', () => { if (playing.has(card)) v.classList.add('on'); });
    v.addEventListener('error', () => { stopClip(card); v.remove(); card.removeAttribute('data-clip'); });
    v.src = card.dataset.clip;
    (pic.querySelector('img, .it-text, .it-term') || pic.firstChild).after(v);
  }
  playing.add(card);
  card.classList.add('clip-on');
  const go = v.play();
  if (go && go.catch) go.catch(() => stopClip(card));
}

function stopClip(card) {
  playing.delete(card);
  card.classList.remove('clip-on');
  const v = card.querySelector('video.wc-clip');
  if (v) { v.classList.remove('on'); v.pause(); }
}

function stopClips() { [...playing].forEach(stopClip); }

// phones: the two cards most in view (at least 65% on screen), the more centred first. The choice
// waits until the page has rested for a moment, so a quick scroll past loads nothing.
let pickT = 0;
function pickSoon() { clearTimeout(pickT); pickT = setTimeout(pickInView, 320); }
// wide screens: the large puzzle pieces (js/puzzle.js) play on their own the same way; the rest on hover
const autoClip = (c) => inViewMode() || !!c.closest('.pz-big');
function pickInView() {
  if (reducedMotion()) { stopClips(); return; }
  const mid = innerHeight / 2;
  const want = [...ratios].filter(([c, r]) => r >= 0.65 && c.isConnected && autoClip(c)).map(([c, r]) => {
    const b = c.getBoundingClientRect();
    return [c, r, Math.abs(b.top + b.height / 2 - mid)];
  }).sort((a, b) => (b[1] - a[1]) || (a[2] - b[2])).slice(0, 2).map(([c]) => c);
  [...playing].forEach((c) => { if (!want.includes(c) && (inViewMode() || !c.matches(':hover'))) stopClip(c); });
  want.forEach((c) => { if (!playing.has(c)) startClip(c); });
}

function watchClips() {
  if (!clipIO) return;
  $$('#plot-root .wcard[data-clip]').forEach((c) => { if (!seen.has(c)) { seen.add(c); clipIO.observe(c); } });
  for (const c of [...ratios.keys()]) if (!c.isConnected) { ratios.delete(c); playing.delete(c); }
}

function initClips(root) {
  const over = (e) => {
    if (e.pointerType === 'touch' || inViewMode()) return;
    const c = e.target.closest('.wcard[data-clip]');
    if (c && !c.contains(e.relatedTarget)) { [...playing].forEach((x) => { if (x !== c && !autoClip(x)) stopClip(x); }); startClip(c); }
  };
  const out = (e) => {
    const c = e.target.closest('.wcard[data-clip]');
    if (c && !c.contains(e.relatedTarget) && !inViewMode()) { if (!autoClip(c)) stopClip(c); pickSoon(); }
  };
  root.addEventListener('pointerover', over);
  root.addEventListener('pointerout', out);
  root.addEventListener('focusin', (e) => { if (!inViewMode() && e.target.matches(':focus-visible')) { const c = e.target.closest('.wcard[data-clip]'); if (c && !playing.has(c)) { stopClips(); startClip(c); } } });
  root.addEventListener('focusout', (e) => { const c = e.target.closest('.wcard[data-clip]'); if (c && !c.contains(e.relatedTarget) && !inViewMode()) stopClip(c); });
  if ('IntersectionObserver' in window) {
    clipIO = new IntersectionObserver((entries) => {
      for (const e of entries) ratios.set(e.target, e.isIntersecting ? e.intersectionRatio : 0);
      // a card leaving the screen stops at once; new ones start once the scroll rests
      for (const c of [...playing]) if ((ratios.get(c) || 0) < 0.35 && autoClip(c)) stopClip(c);
      pickSoon();
    }, { threshold: [0, 0.35, 0.65, 0.8, 1] });
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopClips(); else pickInView(); });
  window.addEventListener('hashchange', stopClips);   // a project page opened over the grid
}

// ---------- the build: each theme's cards rise as it arrives (js/reveal.js); the crane ripple plays the
// first time the map opens ----------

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
  const dlg = $('#letter');
  dlg.innerHTML = letterHTML(p);
  lastCrane = btn || null;
  if (btn) btn.classList.add('perch');
  if (featureOf(id) === 'work') { S.sub = shelf(shelfOf(id)).label; renderTree(); }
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
