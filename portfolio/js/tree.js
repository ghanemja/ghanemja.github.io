// The feature tree: the site's navigation, drawn like a CAD history tree.
// It re-renders (cheaply) whenever the section in view, the open project or the filter changes.
import { D, feature, proj, featureOf, shelf, shelfOf, recogCounts } from './data.js';
import { icon } from './icons.js';
import { $, esc, isPhone } from './util.js';
import { C, currentOrder, currentUp, currentName } from './config.js';
import { syncPersona } from './persona.js';
import { correct } from './fuzzy.js';

export const S = {
  view: 'home',        // 'home' | 'project'
  active: 'hero',      // feature key of the section in view
  sub: null,           // a highlighted child row label (for example a cluster while its letter is open)
  project: null,       // id of the open project
  parts: [],           // the open project's sub-features
  part: 0,             // index of the part being read
  expanded: new Set(), // rows the reader opened by hand
  collapsed: new Set(),// rows the reader closed by hand
  filter: '',
  recent: []           // projects opened this visit (the History node)
};

let nav = null;   // callbacks from main.js
const list = () => $('#tree-list');

export function initTree(callbacks) {
  nav = callbacks;
  const ul = list();

  ul.addEventListener('click', (e) => {
    const caret = e.target.closest('button.caret');
    if (caret) {
      const key = caret.dataset.key;
      const open = caret.getAttribute('aria-expanded') === 'true';
      if (open) { S.collapsed.add(key); S.expanded.delete(key); } else { S.expanded.add(key); S.collapsed.delete(key); }
      render();
      return;
    }
    const node = e.target.closest('a.node');
    if (!node) return;
    const act = node.dataset.act;
    if (act === 'toggle-row') {
      e.preventDefault();
      const btn = node.parentElement.querySelector('button.caret');
      if (btn) btn.click();
      return;
    }
    if (!act || act === 'link') { closeDrawer(); return; } // real links behave normally
    e.preventDefault();
    const arg = node.dataset.arg;
    closeDrawer();
    if (act === 'section') nav.section(arg);
    else if (act === 'target') nav.target(arg);
    else if (act === 'project') nav.project(arg);
    else if (act === 'cluster') nav.cluster(arg);
    else if (act === 'part') nav.part(Number(arg));
    else if (act === 'top') nav.section('hero');
  });

  // Arrow keys move between rows; left and right fold and unfold.
  ul.addEventListener('keydown', (e) => {
    const node = e.target.closest('a.node');
    if (!node) return;
    const nodes = [...ul.querySelectorAll('a.node')];
    const i = nodes.indexOf(node);
    const caret = node.parentElement.querySelector('button.caret');
    if (e.key === 'ArrowDown') { e.preventDefault(); nodes[Math.min(nodes.length - 1, i + 1)].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); nodes[Math.max(0, i - 1)].focus(); }
    else if (e.key === 'ArrowRight' && caret && caret.getAttribute('aria-expanded') === 'false') { e.preventDefault(); caret.click(); }
    else if (e.key === 'ArrowLeft' && caret && caret.getAttribute('aria-expanded') === 'true') { e.preventDefault(); caret.click(); }
  });

  // The Configuration row is the "Open as" picker (js/persona.js), mounted by main.js.

  const filter = $('#tree-filter');
  filter.addEventListener('input', () => { S.filter = filter.value.trim().toLowerCase(); render(); });
  filter.addEventListener('keydown', (e) => { if (e.key === 'Escape' && filter.value) { e.stopPropagation(); filter.value = ''; S.filter = ''; render(); } });

  // Phone drawer
  $('#pb-tree').addEventListener('click', openDrawer);
  $('#pb-preview').addEventListener('click', openDrawer);
  $('#tree-close').addEventListener('click', closeDrawer);
  $('#scrim').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('drawer-open')) closeDrawer(true); });
  window.matchMedia('(max-width: 999px)').addEventListener('change', () => closeDrawer());
}

// When a feature finishes building: a green check and a soft pulse on its row, and, when it is the
// section in view, for two seconds the footer names it. The note always names the section in view, so it
// is never stale after a long jump. Project pages have neither.
let flashKey = null, flashTimer = 0, statusOn = false, statusTimer = 0;
export function flashBuilt(key) {
  const f = feature(key);
  if (!f || S.view !== 'home') return;
  flashKey = key;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => { flashKey = null; render(); }, 1600);
  if (key === S.active) noteReading(false);   // a section passed on the way somewhere else says nothing
  render();
}

// "Now reading: ..." for two seconds (also when the footer, CV and contact, comes into view).
export function noteReading(draw = true) {
  if (S.view !== 'home') return;
  statusOn = true;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { statusOn = false; renderConfigRow(); }, 2000);
  if (draw) renderConfigRow();
}

const notesLabel = () => (D.site.cv.url ? 'CV and contact' : 'Contact');
const readingLabel = () => (S.active === 'notes' ? notesLabel() : (feature(S.active) || {}).label || '');

// A configuration change or a project page speaks for itself: drop any "now reading" note and check.
export function clearBuildStatus() {
  statusOn = false; clearTimeout(statusTimer);
  flashKey = null; clearTimeout(flashTimer);
}

export function renderConfigRow() {
  const a = C.active;
  $('#config').classList.toggle('on', !!a);
  const reading = statusOn && S.view === 'home' && readingLabel();
  $('#tree-status').textContent = reading ? `Now reading: ${reading}` : (!a ? 'Showing everything' : a.preset ? `Arranged for ${currentName()}` : `Arranged for “${a.query}”`);
  syncPersona();
}

export function openDrawer() {
  if (!isPhone()) return;
  document.body.classList.add('drawer-open');
  $('#scrim').hidden = false;
  $('#pb-tree').setAttribute('aria-expanded', 'true');
  for (const id of ['main', 'phonebar', 'topban']) { const el = $('#' + id); if (el) el.inert = true; }
  const cur = list().querySelector('[aria-current]') || list().querySelector('a.node');
  setTimeout(() => { fitLabels(); (cur || $('#tree-filter')).focus(); }, 30);
}

export function closeDrawer(returnFocus) {
  if (!document.body.classList.contains('drawer-open')) return;
  document.body.classList.remove('drawer-open');
  $('#scrim').hidden = true;
  $('#pb-tree').setAttribute('aria-expanded', 'false');
  for (const id of ['main', 'phonebar', 'topban']) { const el = $('#' + id); if (el) el.inert = false; }
  if (returnFocus) $('#pb-tree').focus();
}

// ---- rows ----

function featureKids(f) {
  if (f.clusters) {
    // All projects' tabs: the bento (Try it here), the themes, then the curated groups (Productivity tools, Also built)
    const bento = document.getElementById('start-here') ? [{ icon: 'body', label: (D.site.show && D.site.show.tab) || 'Try it here', act: 'cluster', arg: 'start' }] : [];
    return [...bento, ...D.shelfKeys.map((k) => ({ icon: 'dot:' + shelf(k).color, label: shelf(k).label, meta: String(D.members[k].length), act: 'cluster', arg: k, ckey: k }))];
  }
  if (f.groups) {
    const n = recogCounts();
    return [
      ...D.site.recognition.groups.map((g) => ({ icon: g.icon, label: g.label, meta: String(n[g.key]), act: 'target', arg: 'rec-' + g.key })),
      { icon: 'quote', label: 'Press', meta: String(n.press), act: 'target', arg: 'rec-press' }
    ];
  }
  return (f.kids || []).map((k) => ({ icon: k.icon, label: k.label, meta: k.meta || '', act: k.project ? 'project' : 'target', arg: k.project || k.target, pid: k.project }));
}

function partRows(depth, pstate) {
  const out = [];
  S.parts.forEach((pt, j) => {
    const st = j === S.part ? 'active' : 'built';
    out.push({ depth, icon: pt.icon, label: pt.label, op: pt.op, state: st, act: 'part', arg: String(j), rid: 'part:' + pt.key });
  });
  return out;
}

function buildRows() {
  const rows = [];
  const contact = D.src.contact || [];
  const cv = D.site.cv;
  const filtering = !!S.filter;

  rows.push({ depth: 0, icon: 'part', label: 'Janelle', op: 'Assem1', caret: 'fixed', act: 'top', rid: 'root' });

  const notesOpen = filtering || S.expanded.has('notes');
  const atNotes = S.view === 'home' && S.active === 'notes';   // the footer is in view
  rows.push({ depth: 1, icon: 'annot', label: notesLabel(), caret: notesOpen ? 'open' : 'closed', key: 'notes', act: 'target', arg: 'notes', rid: 'notes', state: atNotes ? 'active' : 'built' });
  if (notesOpen) {
    if (cv.url) rows.push({ depth: 2, icon: 'doc', label: 'CV (PDF)', act: 'link', href: cv.url, parent: 'Notes', rid: 'n:cv' });
    const mail = D.site.email.address;
    rows.push(mail ? { depth: 2, icon: 'annot', label: mail, act: 'link', href: `mailto:${mail}`, parent: 'Notes', rid: 'n:email' }
                   : { depth: 2, icon: 'annot', label: D.site.email.label, state: 'note', parent: 'Notes', rid: 'n:email' });
    contact.forEach((c, i) => rows.push({ depth: 2, icon: 'mate', label: c.label, act: 'link', href: c.url, ext: true, parent: 'Notes', rid: 'n:' + i }));
  }

  if (S.recent.length) {
    const histOpen = filtering || S.expanded.has('history');
    rows.push({ depth: 1, icon: 'history', label: 'Recently opened', meta: String(S.recent.length), caret: histOpen ? 'open' : 'closed', key: 'history', act: 'toggle', rid: 'history' });
    if (histOpen) S.recent.forEach((id) => rows.push({ depth: 2, icon: 'body', label: proj(id).title, act: 'project', arg: id, parent: 'Recently opened', rid: 'hist:' + id }));
  }

  const feats = currentOrder().map((k) => feature(k)).filter(Boolean);
  const up = currentUp();
  const inProject = S.view === 'project' && S.project;
  const pfKey = inProject ? featureOf(S.project) : null;
  const idx = feats.findIndex((f) => f.key === (inProject ? pfKey : S.active));

  feats.forEach((f, i) => {
    const kids = featureKids(f);
    const fstate = !inProject && i === idx && !S.sub ? 'active' : 'built';
    const autoOpen = inProject ? f.key === pfKey : f.key === S.active;
    const open = kids.length > 0 && (filtering || ((autoOpen && !S.collapsed.has(f.key)) || S.expanded.has(f.key)));
    rows.push({ depth: 1, icon: f.icon, label: f.label, op: f.op, up: up.has(f.key), flash: !inProject && f.key === flashKey, meta: f.clusters ? String(D.projects.length) : '', state: fstate, caret: kids.length ? (open ? 'open' : 'closed') : null, key: f.key, act: 'section', arg: f.key, rid: 'f:' + f.key, feature: true });

    if (open) {
      for (const k of kids) {
        const kstate = (S.sub && S.sub === k.label && !inProject) ? 'active' : 'built';
        const hostsProject = inProject && ((k.pid && k.pid === S.project) || (k.ckey && f.clusters && k.ckey === shelfOf(S.project) && pfKey === f.key));
        if (hostsProject && k.pid) {
          rows.push({ depth: 2, icon: k.icon, label: k.label, meta: k.meta, caret: 'fixed', act: 'project', arg: k.pid, state: 'built', parent: f.label, rid: 'k:' + k.label });
          rows.push(...partRows(3, 'built'));
        } else if (hostsProject && k.ckey) {
          const p = proj(S.project);
          rows.push({ depth: 2, icon: k.icon, label: k.label, meta: k.meta, caret: 'fixed', act: 'cluster', arg: k.ckey, state: 'built', parent: f.label, rid: 'k:' + k.label });
          rows.push({ depth: 3, icon: 'body', label: p.title, caret: 'fixed', act: 'part', arg: '0', state: 'built', rid: 'proj' });
          rows.push(...partRows(4, 'built'));
        } else {
          rows.push({ depth: 2, icon: k.icon, label: k.label, meta: k.meta, act: k.act, arg: k.arg, state: kstate, parent: f.label, rid: 'k:' + f.key + ':' + k.label });
        }
      }
    }
  });

  if (!filtering) return rows;

  // A misspelled word is read as the nearest word in the site when the filter as typed finds nothing.
  let out = filterRows(rows, S.filter);
  if (!out) { const f = correct(S.filter); if (f !== S.filter) out = filterRows(rows, f); }
  return out || [{ depth: 1, icon: 'doc', label: 'Nothing matches. Try the search (top right).', state: 'note', rid: 'none' }];
}

// Keep rows that match q, plus the feature or node they sit under, then matching projects; null if none.
function filterRows(rows, q) {
  const hit = (r) => !r.bar && ((r.label || '').toLowerCase().includes(q) || (r.op || '').toLowerCase().includes(q));
  const keep = new Set();
  let parentIdx = -1;
  rows.forEach((r, i) => {
    if (r.depth <= 1) parentIdx = i;
    if (hit(r)) { keep.add(i); if (parentIdx >= 0) keep.add(parentIdx); keep.add(0); }
  });
  // A matching feature brings its children along.
  rows.forEach((r, i) => {
    if (r.depth === 1 && keep.has(i) && hit(r)) {
      for (let j = i + 1; j < rows.length && rows[j].depth > 1; j++) keep.add(j);
    }
  });
  const out = rows.filter((_, i) => keep.has(i));
  const ps = D.projects.filter((p) => `${p.title} ${p.id} ${p.summary || ''}`.toLowerCase().includes(q))
    .sort((a, b) => (b.title.toLowerCase().startsWith(q) ? 1 : 0) - (a.title.toLowerCase().startsWith(q) ? 1 : 0)).slice(0, 8);
  if (ps.length) {
    if (out.length <= 1) out.length = 0;
    out.push({ depth: 1, icon: 'pattern', label: 'Projects', meta: String(ps.length), caret: 'fixed', act: 'section', arg: (D.site.features.find((f) => f.clusters) || {}).key || 'try', rid: 'fp' });
    ps.forEach((p) => out.push({ depth: 2, icon: 'body', label: p.title, act: 'project', arg: p.id, parent: 'Projects', rid: 'fp:' + p.id }));
  }
  if (!out.length || (out.length <= 1 && !ps.length)) return null;
  return out;
}

function rowHTML(r) {
  if (r.bar) {
    return `<li class="rollback" aria-hidden="true" style="--d:${r.depth}"><span class="rb-handle"></span><span class="rb-line"></span><span class="rb-label">${esc(r.bar)}</span></li>`;
  }
  const st = r.state || 'built';
  const guides = '<span class="g"></span>'.repeat(r.depth);
  let caret = '<span class="caret-sp" aria-hidden="true"></span>';
  if (r.caret === 'open' || r.caret === 'closed') {
    const open = r.caret === 'open';
    caret = `<button type="button" class="caret" data-key="${esc(r.key)}" aria-expanded="${open}" aria-label="${open ? 'Collapse' : 'Expand'} ${esc(r.label)}">${open ? '▾' : '▸'}</button>`;
  } else if (r.caret === 'fixed') {
    caret = '<span class="caret-sp" aria-hidden="true">▾</span>';
  }
  const check = r.flash ? '<span class="built-check" aria-hidden="true">✓</span>' : '';
  const upMark = r.up ? '<span class="upmark" title="Moved up for this visitor"><span aria-hidden="true">↑</span><span class="sr-only"> (moved up)</span></span>' : '';
  const inner = `<span class="ic">${icon(r.icon)}</span><span class="lb">${esc(r.label)}</span>${upMark}${check}${r.op ? `<span class="op">${esc(r.op)}</span>` : ''}${r.meta ? `<span class="mt">${esc(r.meta)}</span>` : ''}`;
  let node;
  if (st === 'note' || (!r.act && !r.href)) {
    node = `<span class="node static">${inner}</span>`;
  } else if (r.act === 'toggle') {
    node = `<a class="node" href="#" data-act="toggle-row" data-rid="${esc(r.rid)}">${inner}</a>`;
  } else if (r.act === 'link') {
    node = `<a class="node" href="${esc(r.href)}" data-act="link" data-rid="${esc(r.rid)}"${r.ext ? ' target="_blank" rel="noopener"' : ''}>${inner}${r.ext ? '<span class="sr-only"> (opens in a new tab)</span>' : ''}</a>`;
  } else {
    const href = r.act === 'project' ? `#/p/${r.arg}` : r.act === 'section' ? `#${r.arg}` : r.act === 'target' ? `#${r.arg}` : '#';
    node = `<a class="node" href="${esc(href)}" data-act="${r.act}" data-arg="${esc(r.arg ?? '')}" data-rid="${esc(r.rid)}"${st === 'active' ? ' aria-current="location"' : ''}>${inner}</a>`;
  }
  return `<li class="row is-${st}${r.feature ? ' is-feature' : ''}${r.flash ? ' just-built' : ''}" style="--d:${r.depth}">${guides}${caret}${node}</li>`;
}

export function render() {
  const ul = list();
  if (!ul || !D.site) return;
  const focusedRid = document.activeElement && ul.contains(document.activeElement) ? document.activeElement.dataset.rid : null;
  ul.innerHTML = buildRows().map(rowHTML).join('');
  if (focusedRid) {
    const el = ul.querySelector(`[data-rid="${CSS.escape(focusedRid)}"]`);
    if (el) el.focus({ preventScroll: true });
  }
  fitLabels();
  keepActiveVisible();
  updateStep();
  renderConfigRow();
}

// A long label keeps its words: when it doesn't fit beside its grey CAD tag, the tag goes, and if it
// still doesn't fit the full label is in a tooltip.
function fitLabels() {
  const ul = list();
  if (!ul || !ul.offsetWidth) return;
  const nodes = [...ul.querySelectorAll('.node')];
  const over = (lb) => lb && lb.scrollWidth > lb.clientWidth + 1;
  const tagged = nodes.filter((n) => { const op = n.querySelector('.op'); return op && (over(op) || over(n.querySelector('.lb'))); });
  tagged.forEach((n) => n.classList.add('op-off'));
  nodes.forEach((n) => { const lb = n.querySelector('.lb'); if (over(lb)) n.title = lb.textContent; });
}
let fitT = 0;
window.addEventListener('resize', () => { clearTimeout(fitT); fitT = setTimeout(fitLabels, 150); });

function keepActiveVisible() {
  const box = $('.tree-scroll');
  const cur = box && box.querySelector('.rollback, [aria-current]');
  if (!box || !cur) return;
  const top = cur.offsetTop - box.offsetTop;
  if (top < box.scrollTop + 20 || top > box.scrollTop + box.clientHeight - 40) {
    box.scrollTop = Math.max(0, top - box.clientHeight / 2);
  }
}

// The model preview: the seven letters of Janelle inflate as the sections build.
let lastStep = 0;
export function updateStep() {
  const key = S.view === 'project' && S.project ? featureOf(S.project) : S.active;
  // The steps follow the current configuration's order, whatever the order. With seven sections each
  // one inflates one more letter; with more, the letters spread over them and the last one completes the name.
  // The footer (CV and contact) comes after the last section, so the name is complete there.
  const total = currentOrder().length;
  const n = key === 'notes' ? total : Math.max(1, currentOrder().indexOf(key) + 1);
  if (n === lastStep) return;
  lastStep = n;
  const letters = Math.min(7, Math.max(1, Math.round((n * 7) / total)));
  const src = `media/build/build-${letters}.webp`;
  const img = $('#build-img');
  img.src = src;
  img.alt = `Preview: ${letters} of 7 letters of Janelle built`;
  $('#build-text').textContent = `Section ${n} of ${total}`;
  $('#build-fill').style.width = `${Math.round((n / total) * 100)}%`;
  $('#pb-build').src = src;
  $('#pb-count').textContent = `${n} of ${total}`;
  document.body.dataset.step = String(n);
}

// Warm the cache so the preview swaps without a flash.
export function preloadBuilds() {
  for (let n = 1; n <= 7; n++) { const i = new Image(); i.src = `media/build/build-${n}.webp`; }
}
