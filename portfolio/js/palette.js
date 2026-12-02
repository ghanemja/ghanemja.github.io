// ⌘K / Ctrl+K: search projects, sections and press, plus a few actions.
import { D, proj, cluster, clusterOf, recogCounts, recItemText } from './data.js';
import { icon } from './icons.js';
import { $, esc, isMac } from './util.js';
import { currentOrder } from './config.js';
import { correct } from './fuzzy.js';
import { socialResults } from './social.js';

let nav = null;
let opts = [];
let sel = 0;
let opener = null;
let fixedTo = '';   // the corrected query, when the search read a misspelling as the nearest word

export function initPalette(callbacks) {
  nav = callbacks;
  const dlg = $('#palette');
  const n = recogCounts();
  const pubs = n.pubs || 0, pats = n.patents || 0;
  dlg.innerHTML = `
    <div class="pal-head">
      <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10.4 10.4 14 14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
      <input id="pal-input" type="text" role="combobox" aria-expanded="true" aria-controls="pal-list" aria-autocomplete="list" aria-label="Search projects, sections and press" placeholder="Search projects, papers, press" autocomplete="off" spellcheck="false">
      <button type="button" class="kbd pal-esc" id="pal-esc" aria-label="Close search">esc</button>
    </div>
    <div id="pal-list" class="pal-list" role="listbox" aria-label="Results"></div>
    <div class="pal-foot">
      <span class="pal-keys"><span><kbd class="kbd">↑</kbd> <kbd class="kbd">↓</kbd> move</span><span><kbd class="kbd">↵</kbd> open</span><span><kbd class="kbd">esc</kbd> close</span></span>
      <span class="pal-count">${D.projects.length} projects · ${pubs} publications · ${pats} patents · ${D.src.press.length} press</span>
    </div>`;
  const input = $('#pal-input');
  input.addEventListener('input', () => { sel = 0; draw(input.value); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Home' && e.ctrlKey) { e.preventDefault(); sel = 0; paint(); }
    else if (e.key === 'Enter') { e.preventDefault(); run(sel); }
  });
  $('#pal-list').addEventListener('click', (e) => {
    const o = e.target.closest('[role="option"]');
    if (o) run(Number(o.dataset.i));
  });
  $('#pal-list').addEventListener('mousemove', (e) => {
    const o = e.target.closest('[role="option"]');
    if (o && Number(o.dataset.i) !== sel && o.getAttribute('aria-disabled') !== 'true') { sel = Number(o.dataset.i); paint(false); }
  });
  $('#pal-esc').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { if (opener && opener.isConnected) opener.focus({ preventScroll: true }); opener = null; });
}

export function openPalette(q = '') {
  const dlg = $('#palette');
  if (dlg.open) { $('#pal-input').select(); return; }
  opener = document.activeElement;
  dlg.showModal();
  const input = $('#pal-input');
  input.value = typeof q === 'string' ? q.trim() : '';
  sel = 0;
  draw(input.value);
  input.focus();
}

// Short queries (under five letters) only match at the start of a word, so "try" doesn't find
// "geometry" and "cad" doesn't find "decade"; longer ones match anywhere.
const reEsc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function has(hay, q) {
  if (q.length >= 5) return hay.includes(q);
  return new RegExp(`(^|[^a-z0-9])${reEsc(q)}`).test(hay);
}

function score(p, q) {
  const t = p.title.toLowerCase();
  if (t.startsWith(q) || p.id.startsWith(q)) return [100, ''];
  if (t.includes(q)) return [80, ''];
  if (has((p.summary || '').toLowerCase(), q)) return [50, 'in the summary'];
  if (has((p.meta || '').toLowerCase(), q)) return [40, 'in the details'];
  const b = (p.body || []).join(' ').toLowerCase();
  if (has(b, q)) {
    const m = b.match(new RegExp(q.length >= 5 ? `([a-z0-9_.-]*${reEsc(q)}[a-z0-9_.-]*)` : `(?:^|[^a-z0-9])(${reEsc(q)}[a-z0-9_.-]*)`));
    return [20, m ? `mentions ${m[1]}` : 'in the write-up'];
  }
  // several words that are all there, though not side by side
  const ws = q.split(/\s+/).filter((w) => w.length >= 2);
  if (ws.length > 1) {
    const hay = `${t} ${p.id} ${p.meta || ''} ${p.summary || ''} ${b}`;
    const hasW = (w) => has(hay, w) || (w.length > 4 && w.endsWith('s') && hay.includes(w.slice(0, -1)));   // "hooks" finds "hook"
    if (ws.every(hasW)) return [15, 'has every word'];
  }
  return [0, ''];
}

// Words that ask for an action (contact, the CV, a profile): typed, they put the Actions first.
const CONTACT = ['contact', 'reach', 'hire'];
const ACTION_WORDS = {
  cv: ['cv', 'resume', 'résumé', 'curriculum', 'vitae'],
  email: ['email', 'e-mail', 'mail', 'gmail', ...CONTACT],
  github: ['github', 'git', ...CONTACT],
  linkedin: ['linkedin', 'linked', ...CONTACT],
  instagram: ['instagram', 'insta', ...CONTACT],
  tour: ['tour', 'guide']
};
export const actionWords = () => [...new Set(Object.values(ACTION_WORDS).flat())];
// q asks for this action: it is one of its words, or the start of one (three letters or more)
function asks(words, q) {
  return words.some((w) => w === q || (q.length >= 3 && w.startsWith(q)));
}
function contactKind(url) {
  const h = (() => { try { return new URL(url).hostname; } catch { return ''; } })();
  return /github\.com$/.test(h) ? 'github' : /linkedin\.com$/.test(h) ? 'linkedin' : /instagram\.com$/.test(h) ? 'instagram' : '';
}

// "try", "demo", "live", "play": the projects that open their live site here come first.
const TRY = /^(try|try it|try it here|demo|demos|live|live demo|live demos|live site|play|playable)$/;

// A misspelled word ("robtics") is read as the nearest word in the site ("robotics"), and the list
// says so at the top.
function build(qRaw) {
  const q = qRaw.trim().toLowerCase();
  fixedTo = '';
  if (q) {
    const f = correct(q, actionWords());
    if (f !== q) {
      const alt = results(f);
      if (alt.some((o) => o.group !== 'Actions')) { fixedTo = f; return alt; }
    }
  }
  return results(q);
}

// The section's own words, so "teaching" or "tennis" finds the section whose heading says it.
const SEC_COPY = { research: 'researchSection', recog: 'recognition' };
const secWords = (f) => { const c = D.site[SEC_COPY[f.key] || f.key] || {}; return `${f.label} ${f.op} ${c.eyebrow || ''} ${c.title || ''}`.toLowerCase(); };
const bulletText = (b) => (typeof b === 'string' ? b : (b && b.text) || '');

function results(q) {
  const out = [];
  // "try", "demo", "live" or "play": the projects with a live site to try here, first
  const liveIds = (q && TRY.test(q) && (D.site.live && D.site.live.ids)) || [];
  liveIds.filter((id) => D.byId.has(id)).forEach((id) => {
    const p = proj(id);
    out.push({ group: 'Try it here', ic: 'body', label: p.title, sub: p.summary, meta: cluster(clusterOf(p.id)).label, run: () => nav.project(p.id) });
  });
  // Projects
  let ps;
  if (q) {
    ps = D.projects.map((p) => { const [s, why] = score(p, q); return s ? { p, s, why } : null; })
      .filter((x) => x && !liveIds.includes(x.p.id)).sort((a, b) => b.s - a.s).slice(0, 8);
  } else {
    ps = D.site.research.map((id) => ({ p: proj(id), why: '' }));
  }
  ps.forEach(({ p, why }) => out.push({
    group: q ? 'Projects' : 'Start here', ic: 'body', label: p.title, sub: p.summary,
    meta: cluster(clusterOf(p.id)).label, note: why, run: () => nav.project(p.id)
  }));
  // Sections
  currentOrder().map((k) => D.site.features.find((f) => f.key === k)).filter(Boolean).forEach((f) => {
    if (!q || has(secWords(f), q)) out.push({ group: 'Go to', ic: f.icon, label: f.label, meta: f.op, run: () => nav.section(f.key) });
  });
  if (q) {
    D.clusterKeys.forEach((k) => {
      const c = cluster(k);
      if (has(c.label.toLowerCase(), q)) out.push({ group: 'Go to', ic: 'dot:' + c.color, label: `All projects: ${c.label}`, meta: `${D.members[k].length} projects`, run: () => nav.cluster(k) });
    });
    // Open source and writing: its two parts by name, and each LinkedIn post by its words (js/social.js).
    out.push(...socialResults(q, nav));
    // The Timeline's stops ("tennis" finds Miami) and the bullets on the three "What I do" cards.
    (D.src.timeline || []).forEach((s, i) => {
      if (!document.getElementById('stop-' + i)) return;   // only the stops the page shows
      if (has(`${s.when} ${s.title} ${s.text}`.toLowerCase(), q)) out.push({ group: 'Timeline', ic: 'sweep', label: `${s.title} · ${s.when}`, sub: s.text, run: () => nav.target('stop-' + i) });
    });
    const P = D.site.pillars || {};
    (P.cards || []).forEach((c) => (c.bullets || []).forEach((b) => {
      const t = bulletText(b);
      if (t && has(t.toLowerCase(), q)) out.push({ group: P.eyebrow || 'What I do', ic: 'plane', label: t, meta: c.title, run: () => nav.target('plane-' + c.key) });
    }));
  }
  // Publications, patents, awards and talks: matched on their text, their kind, their group, or a
  // plain word for the group ("paper", "publication", "patent", "award", "talk"). Asked for by kind,
  // they lead the results.
  const recStart = out.length;
  let byKind = false;
  if (q) {
    const WORDS = { pubs: 'publication publications paper papers journal dataset', patents: 'patent patents', awards: 'award awards talk talks prize poster honor' };
    D.site.recognition.groups.forEach((g) => {
      const word = (WORDS[g.key] || '') + ' ' + g.label.toLowerCase();
      g.items.forEach((it) => {
        const text = recItemText(it);
        const hay = `${text} ${it.line || ''} ${it.kind || ''} ${it.when || ''}`.toLowerCase();
        const kind = q.length >= 3 && word.split(' ').some((w) => w && (w.startsWith(q) || q.startsWith(w)));
        if (kind) byKind = true;
        if (has(hay, q) || kind) {
          out.push({ group: g.label, ic: g.icon || 'doc', label: it.line || text, sub: it.line && it.line !== text ? text : '', meta: [it.kind, it.when].filter(Boolean).join(' · '), run: () => nav.target('rec-' + g.key) });
        }
      });
    });
  }
  if (byKind && out.length > recStart) out.unshift(...out.splice(recStart));
  // Press
  D.src.press.forEach((c) => {
    const hay = `${c.headline} ${c.outlet} ${c.kind} ${c.text}`.toLowerCase();
    if (q && has(hay, q)) out.push({ group: 'Press', ic: 'quote', label: c.headline, sub: `${c.outlet} · ${c.date}`, meta: c.kind, url: c.url });
  });
  // Actions: the CV, email, her profiles and the tour. Asked for by name ("email", "cv", "linkedin",
  // "contact"), they lead the results.
  const cv = D.site.cv;
  const contact = D.src.contact || [];
  const acts = [
    cv.url ? { label: 'Download the CV (PDF)', meta: 'file', url: cv.url, ic: 'doc', same: true, words: ACTION_WORDS.cv }
           : { label: cv.placeholder, meta: 'to confirm', ic: 'doc', disabled: true, words: ACTION_WORDS.cv },
    D.site.email.address ? { label: `Email ${D.site.email.address}`, meta: 'email', url: `mailto:${D.site.email.address}`, ic: 'annot', same: true, words: ACTION_WORDS.email }
                         : { label: D.site.email.label, meta: 'to confirm', ic: 'annot', disabled: true, words: ACTION_WORDS.email },
    ...contact.map((c) => ({ label: `Open ${c.label}`, meta: 'link', url: c.url, ic: 'mate', words: ACTION_WORDS[contactKind(c.url)] || CONTACT })),
    { label: 'Take the 2-minute tour', meta: 'tour', ic: 'sweep', run: () => nav.tour(), words: ACTION_WORDS.tour }
  ];
  let asked = false;
  const actOut = [];
  acts.forEach(({ words, ...a }) => {
    const want = !!q && asks(words, q);
    if (want) asked = true;
    if (!q || want || has(a.label.toLowerCase(), q)) actOut.push({ group: 'Actions', ...a });
  });
  if (asked) out.unshift(...actOut); else out.push(...actOut);
  return out;
}

function draw(q) {
  opts = build(q);
  const list = $('#pal-list');
  if (!opts.length) {
    list.innerHTML = `<p class="pal-empty" role="presentation">Nothing matches “${esc(q)}”. Try a project name, a theme, “paper”, “patent” or a press outlet.</p>`;
    $('#pal-input').removeAttribute('aria-activedescendant');
    return;
  }
  let html = fixedTo ? `<p class="pal-fix" role="presentation">Showing results for “${esc(fixedTo)}”</p>` : '';
  let g = null;
  opts.forEach((o, i) => {
    if (o.group !== g) {
      if (g !== null) html += '</div>';
      g = o.group;
      html += `<div role="group" aria-labelledby="pal-g-${i}"><div class="grp" id="pal-g-${i}" role="presentation">${esc(g)}</div>`;
    }
    html += `<div class="opt" role="option" id="pal-o-${i}" data-i="${i}" aria-selected="false"${o.disabled ? ' aria-disabled="true"' : ''}>
      <span class="opt-ic">${icon(o.ic || 'body', 15)}</span>
      <span class="opt-main"><span class="opt-label">${esc(o.label)}</span>${o.sub ? `<span class="opt-sub">${esc(o.sub)}</span>` : ''}</span>
      <span class="opt-meta">${esc(o.meta || '')}${o.note ? `<br><span class="opt-note">${esc(o.note)}</span>` : ''}<span class="opt-enter" aria-hidden="true">↵ open</span></span>
    </div>`;
  });
  html += '</div>';
  list.innerHTML = html;
  if (opts[sel]?.disabled) move(1, true);
  paint();
}

function move(d, quiet) {
  if (!opts.length) return;
  let i = sel;
  for (let n = 0; n < opts.length; n++) {
    i = (i + d + opts.length) % opts.length;
    if (!opts[i].disabled) break;
  }
  sel = i;
  if (!quiet) paint();
}

function paint(scroll = true) {
  const list = $('#pal-list');
  list.querySelectorAll('[role="option"]').forEach((el) => el.setAttribute('aria-selected', String(Number(el.dataset.i) === sel)));
  const cur = $(`#pal-o-${sel}`);
  if (cur) {
    $('#pal-input').setAttribute('aria-activedescendant', cur.id);
    if (scroll) cur.scrollIntoView({ block: 'nearest' });
  }
}

function run(i) {
  const o = opts[i];
  if (!o || o.disabled) return;
  const dlg = $('#palette');
  opener = null;
  dlg.close();
  if (o.run) o.run();
  else if (o.url) {
    if (o.same) location.href = o.url;
    else window.open(o.url, '_blank', 'noopener');
  }
}

export function kbdLabel() { return isMac() ? '⌘K' : 'Ctrl K'; }
