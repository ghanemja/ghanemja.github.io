// The feature tree: the site's navigation, drawn like a CAD history tree.
// It re-renders (cheaply) whenever the section in view, the open project or the filter changes.
import { D, feature, cluster, proj, featureOf, clusterOf, recogCounts } from './data.js';
import { icon } from './icons.js';
import { $, esc, isPhone } from './util.js';
import { C, currentOrder, currentUp } from './config.js';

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

  // Configuration row: ▾ opens the list of visitors; ↺ Reset goes back to Default.
  const menu = $('#cfg-menu');
  menu.innerHTML = D.site.configs.map((c) => `<button type="button" class="cfg-item" data-config="${esc(c.id)}" aria-pressed="false">${esc(c.name)}</button>`).join('');
  $('#cfg-open').addEventListener('click', () => toggleCfgMenu(menu.hidden));
  $('#cfg-reset').addEventListener('click', () => { toggleCfgMenu(false); closeDrawer(); nav.resetConfig(); });
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-config]');
    if (!b) return;
    toggleCfgMenu(false);
    closeDrawer();
    nav.configure(b.dataset.config);
  });
  menu.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); toggleCfgMenu(false); $('#cfg-open').focus(); }
  });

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

function toggleCfgMenu(open) {
  const menu = $('#cfg-menu');
  menu.hidden = !open;
  $('#cfg-open').setAttribute('aria-expanded', String(!!open));
  if (open) { const first = menu.querySelector('[aria-pressed="true"]') || menu.querySelector('button'); if (first) first.focus(); }
}

// When a feature finishes building: a green check and a soft pulse on its row, and the
// footer reads "<op> rebuilt" for two seconds.
let flashKey = null, flashTimer = 0, statusText = null, statusTimer = 0;
export function flashBuilt(key) {
  const f = feature(key);
  if (!f) return;
  flashKey = key;
  statusText = `${f.op} rebuilt`;
  clearTimeout(flashTimer);
  clearTimeout(statusTimer);
  render();
  flashTimer = setTimeout(() => { flashKey = null; render(); }, 1600);
  statusTimer = setTimeout(() => { statusText = null; renderConfigRow(); }, 2000);
}

// A configuration change speaks for itself: drop any "<op> rebuilt" note still showing.
export function clearBuildStatus() { statusText = null; clearTimeout(statusTimer); }

export function renderConfigRow() {
  const a = C.active;
  $('#config').classList.toggle('on', !!a);
  $('#cfg-name').textContent = a ? a.name : 'Default';
  $('#cfg-caret').hidden = !!a;
  $('#cfg-reset').hidden = !a;
  $('#tree-status').textContent = statusText || (a ? `Rebuilt for ${a.name}` : 'Rebuilt, no errors');
  document.querySelectorAll('#cfg-menu [data-config]').forEach((b) => b.setAttribute('aria-pressed', String(!!a && a.preset && a.id === b.dataset.config)));
}

export function openDrawer() {
  if (!isPhone()) return;
  document.body.classList.add('drawer-open');
  $('#scrim').hidden = false;
  $('#pb-tree').setAttribute('aria-expanded', 'true');
  for (const id of ['main', 'phonebar']) $('#' + id).inert = true;
  const cur = list().querySelector('[aria-current]') || list().querySelector('a.node');
  setTimeout(() => (cur || $('#tree-filter')).focus(), 30);
}

export function closeDrawer(returnFocus) {
  if (!document.body.classList.contains('drawer-open')) return;
  document.body.classList.remove('drawer-open');
  $('#scrim').hidden = true;
  $('#pb-tree').setAttribute('aria-expanded', 'false');
  for (const id of ['main', 'phonebar']) $('#' + id).inert = false;
  if (returnFocus) $('#pb-tree').focus();
}

// ---- rows ----

function featureKids(f) {
  if (f.clusters) {
    return D.clusterKeys.map((k) => ({ icon: 'dot:' + cluster(k).color, label: cluster(k).label, meta: String(D.members[k].length), act: 'cluster', arg: k, ckey: k }));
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
    const st = j === S.part ? 'active' : j < S.part ? 'built' : 'ghost';
    out.push({ depth, icon: pt.icon, label: pt.label, op: pt.op, state: pstate === 'ghost' ? 'ghost' : st, act: 'part', arg: String(j), rid: 'part:' + pt.key });
    if (j === S.part) out.push({ bar: 'Reading', depth });
  });
  return out;
}

function buildRows() {
  const rows = [];
  const contact = D.src.contact || [];
  const cv = D.site.cv;
  const filtering = !!S.filter;

  rows.push({ depth: 0, icon: 'part', label: 'Janelle', op: 'Assem1', caret: 'fixed', act: 'top', rid: 'root' });

  const histOpen = filtering || S.expanded.has('history');
  rows.push({ depth: 1, icon: 'history', label: 'History', caret: histOpen ? 'open' : 'closed', key: 'history', act: 'toggle', rid: 'history' });
  if (histOpen) {
    if (S.recent.length) S.recent.forEach((id) => rows.push({ depth: 2, icon: 'body', label: proj(id).title, meta: 'opened', act: 'project', arg: id, parent: 'History', rid: 'hist:' + id }));
    else rows.push({ depth: 2, icon: 'doc', label: 'No parts opened yet', state: 'note', parent: 'History', rid: 'hist:none' });
  }

  const notesOpen = filtering || S.expanded.has('notes');
  rows.push({ depth: 1, icon: 'annot', label: 'Notes: CV and contact', caret: notesOpen ? 'open' : 'closed', key: 'notes', act: 'target', arg: 'notes', rid: 'notes' });
  if (notesOpen) {
    rows.push(cv.url ? { depth: 2, icon: 'doc', label: 'CV (PDF)', act: 'link', href: cv.url, parent: 'Notes', rid: 'n:cv' }
                     : { depth: 2, icon: 'doc', label: cv.placeholder, state: 'note', parent: 'Notes', rid: 'n:cv' });
    rows.push({ depth: 2, icon: 'annot', label: D.site.email.label, state: 'note', parent: 'Notes', rid: 'n:email' });
    contact.forEach((c, i) => rows.push({ depth: 2, icon: 'mate', label: c.label, act: 'link', href: c.url, ext: true, parent: 'Notes', rid: 'n:' + i }));
  }

  rows.push({ depth: 1, icon: 'material', label: 'Material', meta: 'Foil', state: 'note', rid: 'material' });
  rows.push({ depth: 1, icon: 'origin', label: 'Origin', meta: 'Miami, 2021', act: 'target', arg: 'stop-0', rid: 'origin' });

  const feats = currentOrder().map((k) => feature(k)).filter(Boolean);
  const up = currentUp();
  const inProject = S.view === 'project' && S.project;
  const pfKey = inProject ? featureOf(S.project) : null;
  const idx = feats.findIndex((f) => f.key === (inProject ? pfKey : S.active));

  feats.forEach((f, i) => {
    const kids = featureKids(f);
    const fstate = inProject ? (i <= idx ? 'built' : 'ghost')
      : (i === idx && !S.sub ? 'active' : i <= idx ? 'built' : 'ghost');
    const autoOpen = inProject ? f.key === pfKey : f.key === S.active;
    const open = kids.length > 0 && (filtering || ((autoOpen && !S.collapsed.has(f.key)) || S.expanded.has(f.key)));
    rows.push({ depth: 1, icon: f.icon, label: f.label, op: f.op, up: up.has(f.key), flash: f.key === flashKey, meta: f.key === 'work' ? String(D.projects.length) : '', state: fstate, caret: kids.length ? (open ? 'open' : 'closed') : null, key: f.key, act: 'section', arg: f.key, rid: 'f:' + f.key, feature: true });

    if (open) {
      for (const k of kids) {
        const kstate = (S.sub && S.sub === k.label && !inProject) ? 'active' : (i <= idx ? 'built' : 'ghost');
        const hostsProject = inProject && ((k.pid && k.pid === S.project) || (k.ckey && f.key === 'work' && k.ckey === clusterOf(S.project) && pfKey === 'work'));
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
    if (!inProject && i === idx && !filtering) rows.push({ bar: 'Scroll to build', depth: 1 });
  });

  if (!filtering) return rows;

  // Filter: keep rows that match, plus the feature or node they sit under.
  const q = S.filter;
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
  if (out.length <= 1) out.push({ depth: 1, icon: 'doc', label: 'No features match', state: 'note', rid: 'none' });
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
  keepActiveVisible();
  updateStep();
  renderConfigRow();
}

function keepActiveVisible() {
  const box = $('.tree-scroll');
  const cur = box && box.querySelector('.rollback, [aria-current]');
  if (!box || !cur) return;
  const top = cur.offsetTop - box.offsetTop;
  if (top < box.scrollTop + 20 || top > box.scrollTop + box.clientHeight - 40) {
    box.scrollTop = Math.max(0, top - box.clientHeight / 2);
  }
}

// The model preview: N of 7 letters inflated.
let lastStep = 0;
export function updateStep() {
  const key = S.view === 'project' && S.project ? featureOf(S.project) : S.active;
  // The steps follow the current configuration's order: one more letter per section, whatever the order.
  const n = Math.max(1, currentOrder().indexOf(key) + 1);
  if (n === lastStep) return;
  lastStep = n;
  const src = `media/build/build-${n}.webp`;
  const img = $('#build-img');
  img.src = src;
  img.alt = `Preview: ${n} of 7 letters of Janelle built`;
  $('#build-text').textContent = `Janelle · ${n} of 7 built`;
  $('#build-fill').style.width = `${Math.round((n / 7) * 100)}%`;
  $('#pb-build').src = src;
  $('#pb-count').textContent = `${n} of 7`;
  document.body.dataset.step = String(n);
}

// Warm the cache so the preview swaps without a flash.
export function preloadBuilds() {
  for (let n = 1; n <= 7; n++) { const i = new Image(); i.src = `media/build/build-${n}.webp`; }
}
