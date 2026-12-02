// Typo-tolerant search, shared by the search palette (js/palette.js), the hero's "Search projects"
// (js/config.js) and the tree's filter (js/tree.js).
// correct(q): each word of q that appears nowhere in the site's text is read as the closest word that
// does, within one letter for short words and two for longer ones (a slip, two letters swapped, one
// missing or extra). Words that are in the text are left alone, so a correct search works as before.
import { D, cluster, recItemText } from './data.js';

let vocab = null;                 // word -> how often it appears
const fixes = new Map();          // typed word -> its correction (or '' for none), cached
const tokens = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').match(/[a-z0-9]+/g) || [];

function build() {
  vocab = new Map();
  const add = (s) => { for (const w of tokens(s)) if (w.length >= 3) vocab.set(w, (vocab.get(w) || 0) + 1); };
  for (const p of D.projects) {
    add(p.title); add(p.id.replace(/[-_]/g, ' ')); add(p.meta); add(p.summary); add(p.status);
    (p.body || []).forEach(add);
    (p.links || []).forEach((l) => add(l.label));
  }
  (D.site.features || []).forEach((f) => { add(f.label); add(f.op); });
  (D.clusterKeys || []).forEach((k) => add(cluster(k).label));
  ((D.site.recognition && D.site.recognition.groups) || []).forEach((g) => {
    add(g.label);
    g.items.forEach((it) => { add(recItemText(it)); add(it.line); add(it.kind); });
  });
  (D.src.press || []).forEach((c) => { add(c.headline); add(c.outlet); add(c.kind); add(c.text); });
  // the rest of what the search finds: the Timeline's stops, the "What I do" bullets, the sections'
  // headings, and the contact links (LinkedIn, GitHub, Instagram, the email address)
  (D.src.timeline || []).forEach((s) => { add(s.when); add(s.title); add(s.text); });
  ((D.site.pillars && D.site.pillars.cards) || []).forEach((c) => { add(c.title); (c.bullets || []).forEach((b) => add(typeof b === 'string' ? b : b && b.text)); });
  Object.values(D.site).forEach((v) => { if (v && typeof v === 'object' && !Array.isArray(v)) { add(v.eyebrow); add(v.title); } });
  (D.src.contact || []).forEach((c) => { add(c.label); add(c.url); });
  if (D.site.email) add(D.site.email.address);
}

// Edit distance with adjacent swaps (optimal string alignment), giving up once it passes max.
function dist(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      if (v < low) low = v;
    }
    if (low > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

const allowed = (n) => (n < 4 ? 0 : n <= 5 ? 1 : 2);

// Is the word somewhere in the text (as a whole word or inside one)?
function known(w) {
  if (vocab.has(w)) return true;
  for (const v of vocab.keys()) if (v.includes(w)) return true;
  return false;
}

// The closest word in the text, or '' when nothing is close enough. A whole-word match beats one
// with the start of a longer word (for a word still being typed); ties go to the more common word.
function closest(w) {
  const max = allowed(w.length);
  if (!max) return '';
  let best = '', bd = max + 1, bc = 0;
  for (const [v, c] of vocab) {
    if (v.length + max < w.length) continue;
    let d = dist(w, v, max);
    if (d > max && v.length > w.length) {
      for (let n = w.length - 1; n <= w.length + 1 && n < v.length; n++) {
        const dp = dist(w, v.slice(0, n), max);
        if (dp <= max) d = Math.min(d, dp + 0.25);
      }
    }
    if (d < bd || (d === bd && c > bc)) { best = v; bd = d; bc = c; }
  }
  return bd <= max ? best : '';
}

// q with its misspelled words corrected (lower case). Returns q itself (lower case) when nothing changed.
// keep: words the caller acts on itself (the search's "linkedin", "resume", "contact"). They are known
// words, and a word that is one of them or the start of one is never corrected ("linkedin" stays
// "linkedin", not "linked").
export function correct(q, keep = []) {
  if (!vocab) build();
  for (const k of keep) if (!vocab.has(k) && k.length >= 3) { vocab.set(k, 1); fixes.clear(); }
  return String(q || '').toLowerCase().replace(/[a-z0-9]+/g, (w) => {
    if (keep.some((k) => k.startsWith(w))) return w;
    if (w.length < 4 || /^\d+$/.test(w) || known(w)) return w;
    if (!fixes.has(w)) fixes.set(w, closest(w));
    return fixes.get(w) || w;
  });
}
