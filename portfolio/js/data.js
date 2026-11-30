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
  D.projects = src.projects;
  D.byId = new Map(D.projects.map((p) => [p.id, p]));
  D.clusterKeys = Object.keys(site.clusters);

  const pillarToCluster = {};
  for (const [k, c] of Object.entries(site.clusters)) pillarToCluster[c.pillar] = k;
  D.pillarToCluster = pillarToCluster;

  D.members = Object.fromEntries(D.clusterKeys.map((k) => [k, []]));
  for (const p of D.projects) D.members[pillarToCluster[p.pillars[0]]].push(p);

  // Crane pose: the plot's own order cycles through three folded poses.
  const order = Object.keys(plot.points);
  D.poseOf = (id) => 'abc'[Math.max(0, order.indexOf(id)) % 3];
  return D;
}

export const proj = (id) => D.byId.get(id);
export const clusterOf = (id) => D.pillarToCluster[proj(id).pillars[0]];
export const cluster = (k) => D.site.clusters[k];
export const feature = (key) => D.site.features.find((f) => f.key === key);

// Which tree feature a project page hangs under.
export const featureOf = (id) => (D.site.research.includes(id) ? 'research' : 'work');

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
