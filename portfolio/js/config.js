// Configurations: Janelle rebuilds for whoever is visiting.
// A configuration only reorders the home sections and emphasizes clusters or projects that are
// already there. It never adds content. The choice persists as ?for=<id> and in localStorage;
// a link can also name the persona's file, as in ?for=janelle.step.
import { D, clusterOf } from './data.js';
import { correct } from './fuzzy.js';

const KEY = 'janelle.for';
const STOP = new Set('a an and the for of to in on into with my me i im what you are or about at by from like love lot things stuff some just'.split(' '));

export const C = { active: null }; // { id, name, order, up, emphasis:Set<cluster>|null, matches:Set<id>|null, query, toast, pillarFirst, tab }
// pillarFirst: the What I do tab it opens on; tab: the All projects tab it opens on (js/plot.js)

// The "Open as" picker (js/persona.js) shows each configuration as a file type of Janelle.
// janelle.asm is the default order (no configuration); the others map to the presets in site.json.
export const PERSONAS = [
  { name: 'Everything', file: 'janelle.asm', config: null, desc: 'Everything, in the default order.' },
  { name: 'Faculty', file: 'janelle.edu', config: 'faculty', desc: 'For faculty: research, teaching and mentoring.' },
  { name: 'Researchers', file: 'janelle.bib', config: 'researcher', desc: 'For researchers: papers, datasets, patents, and what\u2019s in progress.' },
  { name: 'Engineers', file: 'janelle.step', config: 'engineer', desc: 'For engineers: the tools and systems, and how they\u2019re built.' },
  { name: 'Educators', file: 'janelle.ipynb', config: 'educator', desc: 'For educators and students: tutorials, course materials, mentoring.' },
  { name: 'Just curious', file: 'janelle.obj', config: 'curious', desc: 'For the curious: the art, the hobbies, the playful builds.' }
];

// Earlier configuration ids that still open their persona, so old ?for= links keep working.
const ALIAS = { admissions: 'faculty' };

// Index of the persona that is open now: 0 (janelle.asm) by default, -1 while a free-text search is active.
export function personaIndex() {
  const a = C.active;
  if (!a) return 0;
  if (!a.preset) return -1;
  return PERSONAS.findIndex((p) => p.config === a.id);
}
export const currentFile = () => PERSONAS[Math.max(0, personaIndex())].file;
export const currentName = () => PERSONAS[Math.max(0, personaIndex())].name;

// 'janelle.step' or '.step' (any case) names a persona; anything else is not a file name.
function personaFor(v) {
  const m = /^(?:janelle)?\.([a-z]+)$/i.exec(v);
  return m ? PERSONAS.find((p) => p.file === 'janelle.' + m[1].toLowerCase()) || null : null;
}

export const configs = () => D.site.configs;
export const defaultConfig = () => D.site.configs.find((c) => c.default) || D.site.configs[0];
export const currentOrder = () => (C.active ? C.active.order : defaultConfig().order);
export const currentUp = () => new Set(C.active ? C.active.up : []);

function stem(w) {
  for (const suf of ['ics', 'ies', 'ing', 'es', 'ed', 's']) {
    if (w.endsWith(suf) && w.length - suf.length >= 4) return w.slice(0, -suf.length);
  }
  return w;
}

export function words(q) {
  return [...new Set((q.toLowerCase().match(/[a-z0-9+#.]+/g) || []).filter((w) => !STOP.has(w) && w.length >= 2).map(stem))];
}

// Simple, case-insensitive keyword scoring over title, meta, summary and body.
export function matchProjects(q) {
  const ws = words(q);
  const res = [];
  if (!ws.length) return res;
  const res_ = ws.map((w) => new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
  for (const p of D.projects) {
    let s = 0;
    const body = (p.body || []).join(' ');
    for (const r of res_) {
      s += 3 * r.test(p.title) + 2 * r.test(p.meta || '') + 2 * r.test(p.summary || '') + r.test(body);
    }
    if (s > 0) res.push({ id: p.id, score: s, k: clusterOf(p.id) });
  }
  return res.sort((a, b) => b.score - a.score);
}

function fromPreset(c) {
  return { id: c.id, name: c.name, order: c.order.slice(), up: c.up.slice(), emphasis: c.emphasis.length ? new Set(c.emphasis) : null, matches: null, query: '', toast: c.toast, pillarFirst: c.pillarFirst || null, tab: c.tab || null, preset: true };
}

// Turns a configuration id, a persona file name or free text into a configuration.
// Returns { config }, { reset } (janelle.asm: the default order) or { error }.
export function resolve(value) {
  const v = String(value || '').trim();
  if (!v) return { error: 'empty' };
  // A file name from the "Open as" picker or a link (?for=janelle.step): janelle.asm means the default order.
  const file = personaFor(v);
  if (file && !file.config) return { reset: true };
  const key = file ? file.config : ALIAS[v.toLowerCase()] || v.toLowerCase();
  const preset = D.site.configs.find((c) => c.id === key || c.name.toLowerCase() === key);
  if (preset) return { config: fromPreset(preset) };
  // a misspelled word is read as the nearest word in the site ("robtics" as "robotics")
  let hits = matchProjects(v);
  const fixed = correct(v);
  let readAs = '';
  if (fixed !== v.toLowerCase()) {
    const alt = matchProjects(fixed);
    if (alt.length && (!hits.length || alt.length > hits.length)) { hits = alt; readAs = fixed; }
  }
  if (!hits.length) return { error: 'nomatch', query: v };
  // If most matches fall in one cluster, borrow that cluster's configuration order.
  const counts = {};
  for (const h of hits) counts[h.k] = (counts[h.k] || 0) + 1;
  const [topK, topN] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  const base = topN / hits.length > 0.5 ? D.site.configs.find((c) => c.id === D.site.clusterConfig[topK]) : null;
  const order = base ? base.order.slice() : currentOrder().slice();
  const up = base ? base.up.slice() : (C.active ? C.active.up.slice() : []);
  const n = hits.length;
  return {
    config: {
      id: v, name: `“${v}”`, order, up, emphasis: null, matches: new Set(hits.map((h) => h.id)), query: v,
      toast: `Rebuilt for “${v}”${readAs ? ` (read as “${readAs}”)` : ''}: ${n} ${n === 1 ? 'project matches' : 'projects match'}`,
      pillarFirst: base ? base.pillarFirst || null : null, preset: false
    }
  };
}

export function isEmphasized(p) {
  const a = C.active;
  if (!a) return null; // no emphasis at all
  if (a.matches) return a.matches.has(p.id);
  if (a.emphasis) return a.emphasis.has(clusterOf(p.id));
  return null;
}

// ---- persistence ----
export function readSaved() {
  const u = new URLSearchParams(location.search).get('for');
  if (u) return u;
  try { return localStorage.getItem(KEY); } catch (e) { return null; }
}

export function save(value) {
  try { localStorage.setItem(KEY, value); } catch (e) { /* storage unavailable */ }
  const url = new URL(location.href);
  url.searchParams.set('for', value);
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
}

export function clearSaved() {
  try { localStorage.removeItem(KEY); } catch (e) { /* storage unavailable */ }
  const url = new URL(location.href);
  url.searchParams.delete('for');
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
}
