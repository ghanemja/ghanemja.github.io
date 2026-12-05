// Loads the data files and derives what the views need.
//   data/projects.json : every word about the work (source of truth, copied from the main site)
//   data/site.json     : section copy, the tree, recognition groups, tour steps
//   data/plot.json     : novelty and creativity scores for the All work map
//   data/shelves.json  : All work's "Start here" picks and hooks, and the Recognition order

export const D = {};

async function getJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`Could not load ${url} (${r.status})`);
  return r.json();
}

export async function load() {
  const [src, site, plot, hero, shelves] = await Promise.all([
    getJSON('data/projects.json'),
    getJSON('data/site.json'),
    getJSON('data/plot.json'),
    getJSON('data/hero-ink.json'),
    getJSON('data/shelves.json')
  ]);
  D.hero = hero;
  D.shelves = shelves;
  D.src = src;
  D.site = site;
  D.plot = plot;
  // A project with "hidden": true stays in projects.json but drops out of everything a visitor sees:
  // shelves, Start here, the map, search, the tree, every count and "More in" grid, and its page.
  D.projects = src.projects.filter((p) => !p.hidden);
  D.byId = new Map(D.projects.map((p) => [p.id, p]));
  pruneRefs(site, shelves);
  D.clusterKeys = Object.keys(site.clusters);

  const pillarToCluster = {};
  for (const [k, c] of Object.entries(site.clusters)) pillarToCluster[c.pillar] = k;
  D.pillarToCluster = pillarToCluster;

  // All work's curated groups (site.json → work.groups, e.g. Productivity tools and Also built): a
  // project listed in a group shows there instead of under its theme, so D.members (what every theme
  // count, row and grid uses) leaves it out of its theme. Its cluster stays the same: it still colours
  // its crane on the map, drives persona emphasis and names its page's theme.
  const groups = (site.work && site.work.groups) || {};
  D.groupKeys = Object.keys(groups).filter((k) => !k.startsWith('_'));
  D.groupOf = new Map();
  for (const g of D.groupKeys) {
    groups[g].ids = (groups[g].ids || []).filter((id) => D.byId.has(id) && !D.groupOf.has(id));
    for (const id of groups[g].ids) D.groupOf.set(id, g);
  }
  D.shelfKeys = [...D.clusterKeys, ...D.groupKeys];
  D.members = Object.fromEntries(D.shelfKeys.map((k) => [k, []]));
  for (const p of D.projects) if (!D.groupOf.has(p.id)) D.members[pillarToCluster[p.pillars[0]]].push(p);
  for (const g of D.groupKeys) D.members[g] = groups[g].ids.map((id) => D.byId.get(id));

  // Crane pose: the plot's own order cycles through three folded poses.
  const order = Object.keys(plot.points);
  D.poseOf = (id) => 'abc'[Math.max(0, order.indexOf(id)) % 3];
  return D;
}

// Lists in site.json and shelves.json that name projects by id: a hidden (or unknown) id is dropped
// from each, and a recognition row keeps its words but loses its link to the page.
function pruneRefs(site, shelves) {
  const ok = (id) => D.byId.has(id);
  const ids = (a) => (Array.isArray(a) ? a.filter(ok) : a);
  const objs = (a) => (Array.isArray(a) ? a.filter((o) => !o || !o.project || ok(o.project)) : a);
  for (const k of Object.keys(shelves.startHere || {})) shelves.startHere[k] = ids(shelves.startHere[k]);
  if (site.live) site.live.ids = ids(site.live.ids);
  site.research = ids(site.research);
  if (site.open) site.open.first = ids(site.open.first);
  if (site.path) site.path.nowProjects = ids(site.path.nowProjects);
  if (site.clock) { site.clock.more = ids(site.clock.more); site.clock.tiles = objs(site.clock.tiles); }
  if (site.researchSection) site.researchSection.cards = objs(site.researchSection.cards);
  for (const f of site.features || []) f.kids = objs(f.kids);
  for (const g of (site.recognition && site.recognition.groups) || []) {
    for (const it of g.items) if (it.project && !ok(it.project)) delete it.project;
  }
}

export const proj = (id) => D.byId.get(id);
export const clusterOf = (id) => { const p = proj(id); return p ? D.pillarToCluster[p.pillars[0]] : undefined; };
export const cluster = (k) => D.site.clusters[k];
// All work's shelves: the themes, then the curated groups. shelfOf(id) is where a project shows in All
// work (its group, or its theme); shelf(k) gives { label, color, rgb } for either kind.
export const shelfOf = (id) => D.groupOf.get(id) || clusterOf(id);
export const shelf = (k) => D.site.clusters[k] || D.site.work.groups[k];
export const feature = (key) => D.site.features.find((f) => f.key === key);

// Which tree feature a project page hangs under.
// (Featured research is no longer a section, so every project hangs under the section that holds All
// projects: Try it here, the feature with "clusters".)
export const featureOf = (id) => (feature('research') && D.site.research.includes(id) ? 'research' : ((D.site.features.find((f) => f.clusters) || {}).key || 'work'));

// The fold is the stage: flat = idea (planned), half = in progress, folded = built.
export function stageOf(p) {
  const st = (p.status || '').toLowerCase();
  if (st === 'in progress') return /planned/i.test(p.meta || '') ? 'flat' : 'half';
  return 'folded';
}
export const stageLabel = (s) => ({ flat: 'Idea', half: 'In progress', folded: 'Built' }[s]);

export function spriteOf(p) {
  const s = stageOf(p);
  const k = clusterOf(p.id);
  return `media/crane/crane-${k}-${s === 'folded' ? D.poseOf(p.id) : s}.webp`;
}

// Recognition group sizes, plus press, for the tree and the palette footer.
export function recogCounts() {
  const out = {};
  for (const g of D.site.recognition.groups) out[g.key] = g.items.length;
  out.press = D.src.press.length;
  return out;
}

export function recItemText(it) {
  if (it.text) return it.text;
  if (typeof it.rec === 'number') return D.src.recognition[it.rec];
  return '';
}
