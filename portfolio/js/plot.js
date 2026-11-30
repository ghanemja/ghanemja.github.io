// All work (Pattern1): every project is an origami crane on a novelty x creativity plot,
// with a plain list view, cluster filters and the letter a crane unfolds into.
import { D, proj, clusterOf, cluster, spriteOf, stageOf, stageLabel, featureOf, feature } from './data.js';
import { $, $$, esc, md, hashRand, thumb, mediaStill, reducedMotion, isPhone, TILE_COLORS } from './util.js';
import { S, render as renderTree } from './tree.js';
import { C, isEmphasized } from './config.js';

// The approved frame drew the plot on a 1440 x 900 stage; positions are kept as percentages of that box.
const BOX = { x0: 350, x1: 1410, y0: 240, y1: 850 };
const BW = BOX.x1 - BOX.x0, BH = BOX.y1 - BOX.y0;
const X = (n) => 390 + n * 97;
const Y = (c) => 792 - c * 50;
const pctX = (x) => (((x - BOX.x0) / BW) * 100).toFixed(3) + '%';
const pctY = (y) => (((y - BOX.y0) / BH) * 100).toFixed(3) + '%';

let pts = [];
let view = 'plot';
const filters = new Set();
let lastCrane = null;
let leaving = false;

function possessive(t) { return /s$/i.test(t) ? `${t}’` : `${t}’s`; }

function points() {
  return Object.entries(D.plot.points).filter(([id]) => D.byId.has(id)).map(([id, s]) => {
    const p = proj(id);
    return {
      id, p, k: clusterOf(id), stage: stageOf(p), label: s.label ? (typeof s.label === 'string' ? s.label : p.title) : '',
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
    const dur = (3.4 + hashRand(pt.id, 3) * 2.4).toFixed(2);
    const delay = (-hashRand(pt.id, 4) * 4).toFixed(2);
    const st = pt.p.status ? pt.p.status : stageLabel(pt.stage).toLowerCase();
    return `<button type="button" class="crane" data-id="${esc(pt.id)}" data-k="${pt.k}" data-final="${spriteOf(pt.p)}" data-title="${esc(pt.p.title)}"
      style="left:${pctX(pt.x)};top:${pctY(pt.y)};width:${((w / BW) * 100).toFixed(2)}%;--dur:${dur}s;--delay:${delay}s"
      aria-label="${esc(pt.p.title)}, ${esc(c.label)}, ${esc(st)}. Unfold its letter"><img src="${spriteOf(pt.p)}" alt="" draggable="false"></button>`;
  }).join('');
}

function labels() {
  return pts.filter((p) => p.label).map((p) => `<span class="plabel" data-k="${p.k}" aria-hidden="true" style="left:${pctX(p.x)};top:${pctY(p.y + 20)}">${esc(p.label)}</span>`).join('');
}

function chips() {
  const ch = D.plot.chips || {};
  return D.clusterKeys.filter((k) => Array.isArray(ch[k])).map((k) => {
    const c = cluster(k);
    const [n, cr] = ch[k];
    return `<span class="pchip" data-k="${k}" aria-hidden="true" style="left:${pctX(X(n))};top:${pctY(Y(cr))};--c:${c.color}"><span class="fdot"></span>${esc(c.label)}<span class="n count" data-to="${D.members[k].length}">${D.members[k].length}</span></span>`;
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

// The list: emphasized clusters (or the clusters holding the most matches) come first,
// and inside each cluster the matching projects come first.
function listHTML() {
  const emphCount = (k) => D.members[k].filter((p) => isEmphasized(p) === true).length;
  const keys = D.clusterKeys.slice().sort((a, b) => emphCount(b) - emphCount(a));
  return keys.map((k) => {
    const c = cluster(k);
    const members = D.members[k].slice().sort((a, b) => (isEmphasized(b) === true) - (isEmphasized(a) === true));
    const items = members.map((p, j) => {
      const st = stageOf(p);
      const em = isEmphasized(p);
      const cls = em === true ? ' match' : em === false ? ' quiet' : '';
      const status = p.status ? `<span class="badge">${esc(p.status)}</span>` : '';
      return `<li style="--i:${Math.min(j, 14)}"><a class="wl-item${cls}" href="#/p/${esc(p.id)}"><img src="${spriteOf(p)}" alt="" width="44" height="30" loading="lazy"><span class="wl-main"><span class="wl-t">${esc(p.title)}</span> ${status}<span class="wl-s">${esc(p.summary)}</span><span class="sr-only">Stage: ${esc(stageLabel(st))}.${em === true ? ' Matches this configuration.' : ''}</span></span></a></li>`;
    }).join('');
    return `<section class="wl-group" data-k="${k}" aria-labelledby="wl-${k}" style="--c:${c.color}">
      <h3 id="wl-${k}" class="wl-title"><span class="fdot"></span>${esc(c.label)} <span class="n count" data-to="${D.members[k].length}">${D.members[k].length}</span></h3>
      <ul class="wl-list">${items}</ul></section>`;
  }).join('');
}

// Emphasis from the active configuration: matching cranes stay full strength and a little larger,
// the rest dim to about 35%.
export function applyEmphasis() {
  const plot = $('#plot');
  if (!plot) return;
  let any = false;
  $$('#plot .crane').forEach((b) => {
    const em = isEmphasized(proj(b.dataset.id));
    if (em !== null) any = true;
    b.classList.toggle('emph', em === true);
    b.classList.toggle('muted', em === false);
  });
  plot.classList.toggle('emphasizing', any);
  const a = C.active;
  $$('#plot .pchip, #plot .plabel, #plot .glow').forEach((el) => {
    const k = el.dataset.k;
    let quiet = false;
    if (a && a.matches) quiet = !D.members[k].some((p) => a.matches.has(p.id));
    else if (a && a.emphasis) quiet = !a.emphasis.has(k);
    el.classList.toggle('muted', quiet);
  });
  const list = $('#list-view');
  if (list) { list.innerHTML = listHTML(); applyFilters(); }
}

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
    <div class="plot-wrap" id="plot-view">
      <div class="plot" id="plot" role="group" aria-label="All ${D.projects.length} projects as paper cranes. Across: novelty. Up: creativity. ${esc(D.plot.note)}">
        <div class="glows" aria-hidden="true">${glows()}</div>
        ${axes()}
        <div class="labels">${labels()}</div>
        <div class="flock">${cranes()}</div>
        ${chips()}
      </div>
    </div>
    <div class="worklist" id="list-view" hidden>${listHTML()}</div>`;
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

  $$('.seg-btn').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

  $('#plot').addEventListener('click', (e) => {
    const b = e.target.closest('.crane');
    if (b) openLetter(b.dataset.id, b);
  });

  setView(isPhone() ? 'list' : 'plot');
  applyFilters();
  applyEmphasis();
  initLetter();
}

export function setView(v) {
  view = v;
  $('#plot-view').hidden = v !== 'plot';
  $('#list-view').hidden = v !== 'list';
  $$('.seg-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
  document.getElementById('work')?.setAttribute('data-view', v);
}

export function setFilters(keys) {
  filters.clear();
  for (const k of keys) filters.add(k);
  applyFilters();
}

function applyFilters() {
  const on = (k) => !filters.size || filters.has(k);
  $$('#filters .fchip').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === 'all' ? !filters.size : filters.has(b.dataset.k))));
  $$('#plot [data-k]').forEach((el) => el.classList.toggle('dim', !on(el.dataset.k)));
  $$('#list-view .wl-group').forEach((g) => { g.hidden = !on(g.dataset.k); });
}

// ---------- the build: one seed crane, then a ripple outward, each crane folding as it appears ----------
export function preparePlotBuild() {
  document.querySelectorAll('#plot .crane').forEach((b) => b.classList.add('unborn'));
}

// Returns how long (ms) until the last crane has reached its final fold.
export function runPlotBuild() {
  const seed = pts.find((p) => p.id === 'cadme') || pts[0];
  if (!seed) return 0;
  for (const k of D.clusterKeys) for (const st of ['flat', 'half']) { const i = new Image(); i.src = `media/crane/crane-${k}-${st}.webp`; }
  const order = pts.slice().sort((a, b) => Math.hypot(a.x - seed.x, a.y - seed.y) - Math.hypot(b.x - seed.x, b.y - seed.y));
  let last = 0;
  order.forEach((pt, rank) => {
    const btn = document.querySelector(`#plot .crane[data-id="${CSS.escape(pt.id)}"]`);
    if (!btn) return;
    const img = btn.querySelector('img');
    const flat = `media/crane/crane-${pt.k}-flat.webp`;
    const half = `media/crane/crane-${pt.k}-half.webp`;
    const steps = pt.stage === 'flat' ? [flat] : pt.stage === 'half' ? [flat, half] : [flat, half, spriteOf(pt.p)];
    const at = rank === 0 ? 0 : 300 + rank * 15;
    setTimeout(() => { img.src = steps[0]; btn.classList.remove('unborn'); }, at);
    steps.slice(1).forEach((src, j) => setTimeout(() => { img.src = src; }, at + 120 * (j + 1)));
    last = Math.max(last, at + 120 * (steps.length - 1));
  });
  return last;
}

// ---------- the letter ----------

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
