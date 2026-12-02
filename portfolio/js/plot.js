// All work (Pattern1), built so nothing hides behind a sideways scroll:
//   Filter bar  the theme chips (themes OR themes) and quick filters (Try it here, In progress, Has
//               code, Has video; these AND together), the visible count and "Clear filters"; on
//               desktop it stays at the top of the screen while you are inside All work
//   Start here  about six standout projects as large picture cards, picked for whoever is visiting
//               (data/shelves.json: one set per configuration, janelle.asm uses "default")
//   Grid        every theme as a heading with its count and all its cards in a wrapping grid; the
//               curated groups (data/site.json → work.groups) sit with them: Productivity tools after
//               the theme it names, Also built last, as compact rows under its own heading
//   List        every project as one compact row: thumb, title, one line, theme, status, links
//   Map         the paper-crane plot, a calmer secondary view; a crane still unfolds its letter
//   Cards       each card carries its buttons: up to two of the project's links (new tab) and
//               "Open the page"; a click anywhere else on the card opens the page too. A card whose
//               project has a clip plays it in its picture on hover or focus (on phones, while the
//               card is mostly on screen, two at a time); a live project's card has a "Try it here"
//               badge that opens its site in the live window (js/live.js)
// Projects without a picture get an ink tile drawn from their media text. The chips, the tree's
// All projects rows and the search all go through setFilters().
import { D, proj, clusterOf, cluster, shelf, shelfOf, spriteOf, stageOf, stageLabel, featureOf, feature } from './data.js';
import { $, $$, esc, md, plain, hashRand, thumb, mediaStill, reducedMotion, TILE_COLORS } from './util.js';
import { S, render as renderTree } from './tree.js';
import { C, isEmphasized, currentFile } from './config.js';
import { openLive, liveUrl } from './live.js';

// The approved frame drew the plot on a 1440 x 900 stage; positions are kept as percentages of that box.
const BOX = { x0: 350, x1: 1410, y0: 240, y1: 850 };
const BW = BOX.x1 - BOX.x0, BH = BOX.y1 - BOX.y0;
const X = (n) => 390 + n * 97;
const Y = (c) => 792 - c * 50;
const pctX = (x) => (((x - BOX.x0) / BW) * 100).toFixed(3) + '%';
const pctY = (y) => (((y - BOX.y0) / BH) * 100).toFixed(3) + '%';

const VIEWS = ['grid', 'list', 'map'];
const VIEW_KEY = 'janelle.work.view';
let pts = [];
let view = 'grid';
let mapBuilt = false;
let listShown = false;
const filters = new Set();   // shelf keys (themes and groups): a project shows if it is in any of them
const quick = new Set();     // quick filters: a project shows only if it passes all of them
let lastCrane = null;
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

// ---------- start here ----------

function startIds() {
  const a = C.active;
  const ok = (id) => D.byId.has(id) && !isEnd(shelfOf(id));
  if (a && a.matches) return [...a.matches].filter(ok).slice(0, 6);
  const sets = D.shelves.startHere;
  return ((a && sets[a.id]) || sets.default).filter(ok);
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

function startCard(p, i) {
  const c = shelf(shelfOf(p.id));
  return `<li class="wc-li" style="--i:${i}"><article class="wcard big" data-id="${esc(p.id)}"${clipAttrs(p)} style="--c:${c.color}">
      ${picHTML(p)}
      <div class="wc-body">
        <span class="wc-kicker"><span class="fdot"></span>${esc(c.label)}</span>
        <h4 class="wc-t">${esc(p.title)}</h4>
        <span class="wc-hook">${esc(hookOf(p))}</span>
      </div>${actsHTML(p)}</article></li>`;
}

function startHTML() {
  const a = C.active;
  const ids = startIds();
  let note = '';
  if (a && a.matches) note = fill(copy().matchesFor, { query: esc(a.name) });
  else if (a && a.preset) note = fill(copy().pickedFor, { file: `<span class="sh-file">${esc(currentFile())}</span>` });
  return `
    <div class="start-head"><h3 id="start-title" class="start-t">${esc(copy().startHere)}</h3>${note ? `<span class="start-for">${note}</span>` : ''}</div>
    <ul class="start-grid" role="list">${ids.map((id, i) => startCard(proj(id), i)).join('')}</ul>`;
}

// ---------- the grid: every theme with all its cards, then Also built as compact rows ----------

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

function shelfHead(k) {
  const c = shelf(k);
  const n = D.members[k].length;
  return `<div class="shelf-head">
      <h3 class="shelf-t" id="shelf-${k}-t"><span class="fdot"></span>${esc(c.label)} <span class="n"><span class="n-of" hidden></span><span class="count" data-to="${n}">${n}</span></span></h3>
    </div>`;
}

function shelfHTML(k) {
  const c = shelf(k);
  if (isEnd(k)) {
    const g = groupDef(k);
    return `
  <section class="shelf shelf-end" id="shelf-${k}" data-k="${k}" style="--c:${c.color}" aria-labelledby="shelf-${k}-t">
    ${shelfHead(k)}
    ${g.lead ? `<p class="shelf-lead">${esc(g.lead)}</p>` : ''}
    <ul class="wlist compact" role="list">${D.members[k].map((p, i) => rowHTML(p, i)).join('')}</ul>
  </section>`;
  }
  return `
  <section class="shelf" id="shelf-${k}" data-k="${k}" style="--c:${c.color}" aria-labelledby="shelf-${k}-t">
    ${shelfHead(k)}
    <ul class="wgrid" role="list">${D.members[k].map((p, i) => gridCard(p, i)).join('')}</ul>
  </section>`;
}

// ---------- the list: every project as one row ----------

function listHTML() {
  const L = copy().listCols;
  return `
    <div class="wl-head" aria-hidden="true"><span></span><span>${esc(L[0])}</span><span>${esc(L[1])}</span><span>${esc(L[2])}</span><span>${esc(L[3])}</span></div>
    <ul class="wlist" id="wlist" role="list">${emphOrder().flatMap((k) => D.members[k]).map((p, i) => rowHTML(p, i)).join('')}</ul>`;
}

// ---------- the filter bar ----------

function chip(k) {
  const c = shelf(k);
  const n = D.members[k].length;
  return `<button type="button" class="fchip${groupDef(k) ? ' gchip' : ''}" data-k="${k}" aria-pressed="false" style="--c:${c.color}"><span class="fdot"></span>${esc(c.label)} <span class="n count" data-to="${n}">${n}</span></button>`;
}

function barHTML() {
  const V = copy();
  const all = `<button type="button" class="fchip" data-k="all" aria-pressed="true">All <span class="n count" data-to="${D.projects.length}">${D.projects.length}</span></button>`;
  const qs = Object.keys(QUICK).map((q) => {
    const n = D.projects.filter(QUICK[q]).length;
    return `<button type="button" class="fchip qchip" data-q="${q}" aria-pressed="false">${QICON[q]}${esc(V.quick[q])} <span class="n">${n}</span></button>`;
  }).join('');
  return `
    <div class="wbar-row"><span class="wbar-lab" aria-hidden="true">${esc(V.themes)}</span>
      <div class="wchips" id="filters" role="group" aria-label="Show a theme">${all}${D.clusterKeys.map(chip).join('')}<span class="wsep" aria-hidden="true"></span>${D.groupKeys.map(chip).join('')}</div></div>
    <div class="wbar-row"><span class="wbar-lab" aria-hidden="true">${esc(V.only)}</span>
      <div class="wchips" id="quick" role="group" aria-label="Show only">${qs}</div>
      <span class="wbar-end"><span class="wcount" id="work-count" aria-live="polite">${esc(countText(D.projects.length))}</span>
      <button type="button" class="wclear" data-clear hidden>${esc(V.clear)} <span aria-hidden="true">×</span></button></span></div>`;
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

export function applyEmphasis() {
  const start = $('#start-here');
  if (!start) return;
  start.innerHTML = startHTML();

  // Grid: emphasized themes (or the themes holding the most matches) first; inside a theme, the
  // matching projects first, the rest a little quieter. The list follows the same order.
  const host = $('#shelves');
  const order = emphOrder();
  const a = C.active;
  order.forEach((k) => host.appendChild($(`#shelf-${k}`)));
  $$('#shelves .shelf').forEach((sh) => {
    const k = sh.dataset.k;
    const ul = sh.querySelector('.wgrid, .wlist');
    const lis = itemsOf(ul);
    lis.sort((x, y) => (emOf(y) === true) - (emOf(x) === true)).forEach((li, i) => { li.style.setProperty('--i', String(Math.min(i, 11))); ul.appendChild(li); });
    const g = groupDef(k);
    sh.classList.toggle('emph', !!(a && a.emphasis && a.emphasis.has(g ? g.after : k)));
  });
  const list = $('#wlist');
  const rank = new Map(order.map((k, i) => [k, i]));
  itemsOf(list).map((li, i) => [li, i]).sort(([x, i], [y, j]) => {
    const r = rank.get(shelfOf(x.dataset.id)) - rank.get(shelfOf(y.dataset.id));
    return r || ((emOf(y) === true) - (emOf(x) === true)) || i - j;
  }).forEach(([li], i) => { li.style.setProperty('--i', String(Math.min(i, 13))); list.appendChild(li); });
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

// ---------- filters and views ----------

export function renderPlot() {
  pts = points();
  $('#work-bar').innerHTML = barHTML();
  const root = $('#plot-root');
  root.innerHTML = `
    <div class="wempty" id="work-empty" role="status" hidden><p>${esc(copy().empty)}</p><button type="button" class="wclear" data-clear>${esc(copy().clear)} <span aria-hidden="true">×</span></button></div>
    <div class="start" id="start-here" role="region" aria-labelledby="start-title"></div>
    <div class="shelves" id="shelves">${D.shelfKeys.map(shelfHTML).join('')}</div>
    <div class="wlist-view" id="list-view" hidden>${listHTML()}</div>
    <div class="map" id="map-view" hidden>${mapHTML()}</div>`;

  const bar = $('#work-bar');
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('.fchip');
    if (!b) return;
    if (b.dataset.q) { const q = b.dataset.q; if (quick.has(q)) quick.delete(q); else quick.add(q); }
    else if (b.dataset.k === 'all') filters.clear();
    else if (filters.has(b.dataset.k)) filters.delete(b.dataset.k);
    else filters.add(b.dataset.k);
    applyFilters();
  });
  $('#work').addEventListener('click', (e) => {
    const clr = e.target.closest('[data-clear]');
    if (clr) {
      filters.clear(); quick.clear(); applyFilters();
      $('#filters .fchip[data-k="all"]').focus({ preventScroll: true });
      return;
    }
    const t = e.target.closest('[data-try]');
    if (t) { const p = proj(t.dataset.try); stopClips(); openLive(p, liveUrl(p), t); }
  });
  // the bar's height, so a theme heading scrolled to lands just under it (css/work.css)
  if ('ResizeObserver' in window) new ResizeObserver(() => $('#work').style.setProperty('--wbar-h', `${Math.round(bar.offsetHeight)}px`)).observe(bar);

  $$('#work .seg-btn').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view, true)));

  $('#plot').addEventListener('click', (e) => {
    const b = e.target.closest('.crane');
    if (b) openLetter(b.dataset.id, b);
  });

  if (reducedMotion() || !document.documentElement.classList.contains('motion')) mapBuilt = true;
  else $$('#plot .crane').forEach((b) => b.classList.add('unborn'));

  initClips(root);
  let saved = null;
  try { saved = sessionStorage.getItem(VIEW_KEY); } catch { /* storage blocked */ }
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
  $$('#work .seg-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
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

// From outside (the tree's All projects rows, the search, the pillar links): show just these themes
// or groups, with the quick filters off. { theme: true } (one theme from the tree or the search) also
// brings the grid back and marks the theme's heading as it scrolls into place.
export function setFilters(keys, opts = {}) {
  filters.clear();
  quick.clear();
  for (const k of keys) if (D.members[k]) filters.add(k);
  if (opts.theme && view !== 'grid') setView('grid', true);
  applyFilters();
  if (opts.theme && keys.length === 1) {
    const sh = document.getElementById(`shelf-${keys[0]}`);
    if (sh) { sh.classList.remove('flash'); void sh.offsetWidth; sh.classList.add('flash'); setTimeout(() => sh.classList.remove('flash'), 2400); }
  }
}

// Themes OR themes, AND the quick filters. Start here steps aside while a filter is on (and outside
// the grid); a theme with nothing left hides; its count reads "3 of 12"; the map dims the rest.
function applyFilters() {
  const V = copy();
  $$('#filters .fchip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === 'all' ? !filters.size : filters.has(b.dataset.k))));
  $$('#quick .fchip').forEach((b) => b.setAttribute('aria-pressed', String(quick.has(b.dataset.q))));
  let total = 0;
  $$('#shelves .shelf').forEach((sh) => {
    let n = 0;
    itemsOf(sh.querySelector('.wgrid, .wlist')).forEach((li) => { const on = shown(proj(li.dataset.id)); li.hidden = !on; if (on) n++; });
    total += n;
    sh.hidden = n === 0;
    const all = D.members[sh.dataset.k].length;
    const of = sh.querySelector('.n-of');
    of.hidden = n === all;
    of.textContent = n === all ? '' : `${fill(V.of, { n })} `;
  });
  itemsOf($('#wlist')).forEach((li) => { li.hidden = !shown(proj(li.dataset.id)); });
  $$('#plot .crane').forEach((b) => b.classList.toggle('dim', !shown(proj(b.dataset.id))));
  $$('#plot .glow, #plot .pchip').forEach((el) => el.classList.toggle('dim', !pts.some((pt) => pt.k === el.dataset.k && shown(pt.p))));
  $('#start-here').hidden = view !== 'grid' || filtering();
  $('#work-count').textContent = countText(total);
  $$('#work [data-clear]').forEach((b) => { if (b.closest('#work-bar')) b.hidden = !filtering(); });
  $('#work-empty').hidden = total > 0;
  const w = document.getElementById('work');
  w?.classList.toggle('filtered', filtering());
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
function pickInView() {
  if (!inViewMode() || reducedMotion()) { stopClips(); return; }
  const mid = innerHeight / 2;
  const want = [...ratios].filter(([c, r]) => r >= 0.65 && c.isConnected).map(([c, r]) => {
    const b = c.getBoundingClientRect();
    return [c, r, Math.abs(b.top + b.height / 2 - mid)];
  }).sort((a, b) => (b[1] - a[1]) || (a[2] - b[2])).slice(0, 2).map(([c]) => c);
  [...playing].forEach((c) => { if (!want.includes(c)) stopClip(c); });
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
    if (c && !c.contains(e.relatedTarget)) { stopClips(); startClip(c); }
  };
  const out = (e) => {
    const c = e.target.closest('.wcard[data-clip]');
    if (c && !c.contains(e.relatedTarget) && !inViewMode()) stopClip(c);
  };
  root.addEventListener('pointerover', over);
  root.addEventListener('pointerout', out);
  root.addEventListener('focusin', (e) => { if (!inViewMode() && e.target.matches(':focus-visible')) { const c = e.target.closest('.wcard[data-clip]'); if (c && !playing.has(c)) { stopClips(); startClip(c); } } });
  root.addEventListener('focusout', (e) => { const c = e.target.closest('.wcard[data-clip]'); if (c && !c.contains(e.relatedTarget) && !inViewMode()) stopClip(c); });
  if ('IntersectionObserver' in window) {
    clipIO = new IntersectionObserver((entries) => {
      for (const e of entries) ratios.set(e.target, e.isIntersecting ? e.intersectionRatio : 0);
      // a card leaving the screen stops at once; new ones start once the scroll rests
      for (const c of [...playing]) if ((ratios.get(c) || 0) < 0.35 && inViewMode()) stopClip(c);
      pickSoon();
    }, { threshold: [0, 0.35, 0.65, 0.8, 1] });
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopClips(); else pickInView(); });
  window.addEventListener('hashchange', stopClips);   // a project page opened over the grid
}

// ---------- the build: the start cards unfold from a crease, each theme's cards rise as it arrives ----------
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
