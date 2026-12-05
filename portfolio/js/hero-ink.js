// The ink hero: the name as seven foil letter balloons wrapped around the top edge of a glass
// planter (the search bar), and the hobby balloons hanging under it, each on a string tied to a letter.
//
// Layout: data/hero-ink.json places every layer in the approved prototype's units (desk: the
// 1440 x 900 page; phone: the same sizes rearranged in an 860-unit frame). The bar itself is laid out
// by css/hero-ink.css; this module measures it and scales everything else to it, so the letters
// always wrap its top edge and the balloons always hang from its bottom edge, whatever its height.
//
// Motion (from the prototype's motion.js): slightly windy gusts; each balloon springs back to a slow
// wander of its own; it drifts in front of and behind the glass (blurred through it while behind);
// balloons at the same depth push each other softly, at different depths they pass; a pointer moving
// past bumps them; a hobby balloon's string is slack until stretched, then tugs it and its letter
// together. The plants in the soil sway and lean away from the pointer. Only transform changes per
// frame. The loop pauses off screen and in a hidden tab; under prefers-reduced-motion it never runs.
// Easter egg: click a letter and it pops; a new one floats up into its place (popBalloon).
// What's inside: click a hobby balloon (or the hex part) and its projects pop out of it, small paper
// tags on ink strings around it, like a little mind map; from 1280px every balloon's are out at once
// (site.json → hero.graph; the graph section below).
import { D, proj } from './data.js';
import { esc, reducedMotion, mediaStill, thumb } from './util.js';
import { alphaAt, burst as popBurst } from './pop.js';

const NS = 'http://www.w3.org/2000/svg';
const INK = '#1E2033';
const COL = { pink: '#F4B6C7', peri: '#B7C3EE', blush: '#FBE0D4', sage: '#A9C2A0', sage2: '#8FB08A', gold: '#E3B23C', red: '#C2463A' };
const GH = 186;                          // garden height in garden units (the prototype bar's height)
const TAU = Math.PI * 2;
const S = Math.sin;
const cl = (v, a, b) => Math.min(b, Math.max(a, v));
const easeOut = (x) => 1 - Math.pow(1 - cl(x, 0, 1), 3);
const phoneMQ = window.matchMedia('(max-width: 699px)');
const sheetMQ = window.matchMedia('(max-width: 1279px)');   // the graph shows as a list under the scene
const RISE = 40, RISE_MS = 900;          // entrance: balloons rise this many units into place

const H = () => D.hero;
const modeNow = () => (phoneMQ.matches ? 'phone' : 'desk');

// ---------- markup ----------
const f1 = (v) => (Math.round(v * 10) / 10).toString();

// The paper sky and the far clouds (two sets; css shows the one for the layout).
export function heroSkyHTML() {
  const set = (mode) => H()[mode].clouds.far.map((c, j) => cloudImg(c, j, mode, 'far')).join('');
  return `<div class="ih-back" aria-hidden="true">
      <img class="ih-sky" src="media/ink/sky.webp" alt="" width="1920" height="1200" fetchpriority="high" decoding="async">
      <div class="ih-far">${set('desk')}${set('phone')}</div>
      <div class="ih-grain"></div>
    </div>`;
}

export function heroNearHTML() {
  const set = (mode) => H()[mode].clouds.near.map((c, j) => cloudImg(c, j, mode, 'near')).join('');
  return `<div class="ih-near" aria-hidden="true">${set('desk')}${set('phone')}</div>`;
}

function cloudImg([file, x, y, w, op, amp, per], j, mode, depth) {
  const top = depth === 'near' ? y - H().desk.frame[1] : y;   // near clouds sit on the bottom edge
  return `<img class="ih-cloud ih-c-${mode}" src="media/ink/clouds/${esc(file)}" alt="" loading="lazy" decoding="async" ` +
    `style="--x:${x};--y:${top};--w:${w};opacity:${op};--amp:${amp};--per:${per / 2}s;--del:${(-j * 1.7).toFixed(1)}s">`;
}

// Strings, letters and hobby balloons. The scene is one labelled image, so the balloons stay out of
// the tab order and the accessibility tree; they float and pop, and link nowhere.
export function heroSceneHTML() {
  const man = H();
  const letters = man.desk.letters.map((L, i) => `<div class="ih-body ih-letter" data-i="${i}"><img src="${esc(L.src)}" alt="" draggable="false" decoding="async"></div>`).join('');
  const objs = man.desk.objects.map((O) => `<div class="ih-body ih-obj" data-id="${esc(O.id)}" aria-hidden="true"><img src="${esc(O.src)}" alt="" draggable="false" decoding="async"></div>`).join('');
  return `<div class="ih-scene" id="ih-scene" role="img" aria-label="${esc(man.alt)}">
      <svg class="ih-strings" id="ih-strings" focusable="false" aria-hidden="true"></svg>
      ${letters}${objs}
    </div>`;
}

// ---------- what's inside the balloons (site.json → hero.graph) ----------
// Each set is a caption and a list of links (a project page, or a place on the page), one set per
// balloon. From 1280px every set is out at once, its tags placed by js around its balloon; narrower,
// the sets are one list under the scene, a group per balloon. Each tag carries a little picture (the
// project's card thumb; the balloon's own image for a place on the page or a project without one),
// its name and a few words (what); the longer line (why or more) shows on hover or focus.
const GR = () => D.site.hero.graph;
const fillN = (t) => String(t || '').replace('{n}', String(D.projects.length));
const setKey = (id) => { const s = GR().balloons[id]; return s && s.same ? s.same : id; };
const setKeys = () => Object.keys(GR().balloons).filter((k) => !GR().balloons[k].same);
const nodeHref = (n) => n.href || `#/p/${n.id}`;
const objSrc = (k) => { const o = H().desk.objects.find((x) => x.id === k); return o ? o.src : ''; };
function nodePic(n, k) {
  if (n.img) return [n.img, true];
  const p = n.id && proj(n.id), m = p && mediaStill(p);
  return m && m.src ? [thumb(m.src), false] : [objSrc(k), true];
}

export function heroGraphHTML() {
  const sets = setKeys().map((k) => {
    const s = GR().balloons[k];
    const items = s.nodes.filter((n) => n.href || proj(n.id)).map((n) => {
      const more = n.why || n.more;
      const [pic, ink] = nodePic(n, k);
      return `<li class="ih-gnode"><a class="ih-glink" href="${esc(nodeHref(n))}"><span class="ih-ghole" aria-hidden="true"></span>` +
        `<img class="ih-gpic${ink ? ' ink' : ''}" src="${esc(pic)}" alt="" width="40" height="40" loading="lazy" decoding="async">` +
        `<span class="ih-gtext"><span class="ih-gname">${esc(fillN(n.name))}</span> <span class="ih-gwhat">${esc(fillN(n.what || more))}</span></span>` +
        `${more && n.what ? ` <span class="ih-gmore">${k === 'part' ? '' : `<span class="ih-gmw">${esc(fillN(n.what))} </span>`}${esc(more)}</span>` : ''}</a></li>`;
    }).join('');
    const icon = objSrc(k);
    return `<div class="ih-gset off${k === 'part' ? ' lead' : ' compact'}" id="ih-g-${esc(k)}" data-for="${esc(k)}" role="group" aria-labelledby="ih-gc-${esc(k)}">` +
      `<p class="ih-gcap">${icon ? `<img class="ih-gicon" src="${esc(icon)}" alt="" width="28" height="28" loading="lazy" decoding="async">` : ''}<span id="ih-gc-${esc(k)}">${esc(s.title)}</span>${s.tag ? ` <span class="ih-gtag" aria-hidden="true">${esc(s.tag)}</span>` : ''}</p>` +
      `<ul class="ih-glist">${items}</ul></div>`;
  }).join('');
  return `<div class="ih-graph ih-rv" id="ih-graph" style="--d:450ms">${sets}</div>`;
}

// The ink strings from a balloon to its tags (under the balloons, over the sky).
export const heroGraphStringsHTML = () => '<svg class="ih-gstrings" id="ih-gstrings" focusable="false" aria-hidden="true"></svg>';

// The same sets for the keyboard and screen readers (the scene itself is one image): a quiet row of
// buttons under the intro. Each brings its set forward (and opens it if its balloon folded it away).
export function heroKeysHTML() {
  const btns = setKeys().map((k) => `<button type="button" class="ih-key" data-g="${esc(k)}" aria-expanded="false" aria-controls="ih-g-${esc(k)}">${esc(GR().balloons[k].label)}</button>`);
  return `<div class="ih-keys ih-rv" role="group" aria-label="${esc(GR().keysLabel)}" style="--d:600ms">${btns.join('<span class="ih-kdot" aria-hidden="true">·</span>')}</div>`;
}

// ---------- the garden inside the glass: ported from ink_mock3.py (soil_y, plant) ----------
const soilY = (x) => 160 + 2.2 * S(x / 37) + 1.4 * S(x / 13 + 1);

function plant(x, h, kind, lean = 0, col = COL.pink, sz = 1, leaf = true) {
  const by = soilY(x) + 4, hx = x + lean, hy = by - h;
  let o = `<path d="M${x} ${f1(by)} C${f1(x + lean * 0.2)} ${f1(by - h * 0.45)} ${f1(x + lean * 0.8)} ${f1(by - h * 0.7)} ${f1(hx)} ${f1(hy)}" stroke="${INK}" stroke-width="1.25" fill="none"/>`;
  if (leaf && kind !== 'tuft') {
    const leaves = h > 40 ? [[0.34, 1], [0.55, -1]] : [[0.4, lean >= 0 ? 1 : -1]];
    for (const [f, side] of leaves) {
      const lx = x + lean * f * 0.9, ly = by - h * f, ang = -32 * side;
      o += `<ellipse cx="${f1(lx + 7 * side * sz)}" cy="${f1(ly)}" rx="${f1(8 * sz)}" ry="${f1(3.3 * sz)}" transform="rotate(${ang} ${f1(lx)} ${f1(ly)})" fill="${COL.sage}" stroke="${INK}" stroke-width=".9"/>`;
    }
  }
  const r = sz;
  if (kind === 'bloom') {
    for (let j = 0; j < 5; j++) {
      const a = (j / 5) * TAU - Math.PI / 2;
      o += `<circle cx="${f1(hx + 5.4 * r * Math.cos(a))}" cy="${f1(hy + 5.4 * r * Math.sin(a))}" r="${f1(4.7 * r)}" fill="${col}" stroke="${INK}" stroke-width="1"/>`;
    }
    o += `<circle cx="${f1(hx)}" cy="${f1(hy)}" r="${f1(2.9 * r)}" fill="${COL.gold}" stroke="${INK}" stroke-width="1"/>`;
  } else if (kind === 'daisy') {
    for (let j = 0; j < 10; j++) o += `<ellipse cx="${f1(hx + 6.2 * r)}" cy="${f1(hy)}" rx="${f1(5.6 * r)}" ry="${f1(2.1 * r)}" transform="rotate(${j * 36} ${f1(hx)} ${f1(hy)})" fill="${col}" stroke="${INK}" stroke-width=".85"/>`;
    o += `<circle cx="${f1(hx)}" cy="${f1(hy)}" r="${f1(3.1 * r)}" fill="${COL.red}" stroke="${INK}" stroke-width=".9"/>`;
  } else if (kind === 'tulip') {
    const w = 7.5 * r;
    o += `<path d="M${f1(hx - w)} ${f1(hy - 2)} Q${f1(hx - w)} ${f1(hy + 10 * r)} ${f1(hx)} ${f1(hy + 10 * r)} Q${f1(hx + w)} ${f1(hy + 10 * r)} ${f1(hx + w)} ${f1(hy - 2)} L${f1(hx + w * 0.45)} ${f1(hy + 2)} L${f1(hx)} ${f1(hy - 5 * r)} L${f1(hx - w * 0.45)} ${f1(hy + 2)} Z" fill="${col}" stroke="${INK}" stroke-width="1"/>`;
  } else if (kind === 'bud') {
    o += `<path d="M${f1(hx)} ${f1(hy - 6 * r)} Q${f1(hx + 5 * r)} ${f1(hy + 2)} ${f1(hx)} ${f1(hy + 5 * r)} Q${f1(hx - 5 * r)} ${f1(hy + 2)} ${f1(hx)} ${f1(hy - 6 * r)} Z" fill="${col}" stroke="${INK}" stroke-width="1"/>`;
  } else if (kind === 'sprig') {
    for (let j = 0; j < 4; j++) {
      const t = 0.3 + j * 0.17, px = x + lean * t, py = by - h * t, sd = j % 2 ? 1 : -1;
      o += `<ellipse cx="${f1(px + 5 * sd)}" cy="${f1(py)}" rx="5.6" ry="2.6" transform="rotate(${-28 * sd} ${f1(px)} ${f1(py)})" fill="${COL.sage2}" stroke="${INK}" stroke-width=".85"/>`;
    }
    o += `<circle cx="${f1(hx)}" cy="${f1(hy)}" r="2.6" fill="${col}" stroke="${INK}" stroke-width=".9"/>`;
  } else if (kind === 'bell') {
    [0.55, 0.75, 0.95].forEach((t) => {
      const px = x + lean * t, py = by - h * (0.62 + 0.38 * t);
      o += `<path d="M${f1(px)} ${f1(py)} l0 5" stroke="${INK}" stroke-width=".9"/><path d="M${f1(px - 4)} ${f1(py + 11)} Q${f1(px - 4)} ${f1(py + 4)} ${f1(px)} ${f1(py + 4)} Q${f1(px + 4)} ${f1(py + 4)} ${f1(px + 4)} ${f1(py + 11)} Q${f1(px)} ${f1(py + 9)} ${f1(px - 4)} ${f1(py + 11)} Z" fill="${col}" stroke="${INK}" stroke-width=".9"/>`;
    });
  } else if (kind === 'tuft') {
    o = '';
    [-5, -2, 1, 4, 6].forEach((d, j) => {
      const hh = h * (0.6 + (0.4 * ((j * 7) % 5)) / 4);
      o += `<path d="M${f1(x + j * 1.6)} ${f1(by)} Q${f1(x + j * 1.6 + d * 0.3)} ${f1(by - hh * 0.6)} ${f1(x + j * 1.6 + d)} ${f1(by - hh)}" stroke="${INK}" stroke-width="1" fill="none"/>`;
    });
  }
  return o;
}

// Soil: a wavy ink top line over pastel clay, a faint dashed stratum, stipple and pebbles (seeded).
function soil(W) {
  let seed = 4;
  const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + ((seed - 1) / 2147483646) * (b - a); };
  let pts = '';
  for (let x = 0; x <= W; x += 6) pts += ` L${x} ${f1(soilY(x))}`;
  let dash = '';
  for (let x = 0; x <= W; x += 6) dash += ` L${x} ${f1(soilY(x) + 7 + 1.2 * S(x / 9))}`;
  let o = `<path d="M0 ${f1(soilY(0))}${pts} L${W} ${GH} L0 ${GH} Z" fill="#E6C4AF"/>` +
    `<path d="M0 ${f1(soilY(0))}${pts}" fill="none" stroke="${INK}" stroke-width="1.3"/>` +
    `<path d="M0 ${f1(soilY(0) + 7)}${dash}" fill="none" stroke="${INK}" stroke-opacity=".35" stroke-width="1" stroke-dasharray="7 5"/>`;
  const dots = Math.round((170 * W) / 750), pebbles = Math.round((16 * W) / 750);
  for (let i = 0; i < dots; i++) {
    const x = rnd(4, W - 4), y = rnd(soilY(x) + 4, GH - 3);
    o += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${rnd(0.5, 1.1).toFixed(2)}" fill="#8E6A62" fill-opacity="${rnd(0.35, 0.7).toFixed(2)}"/>`;
  }
  for (let i = 0; i < pebbles; i++) {
    const x = rnd(30, W - 30), y = rnd(soilY(x) + 8, GH - 6), rx = rnd(2.6, 4.8);
    o += `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(rx)}" ry="${f1(rx * 0.68)}" fill="#F6ECE5" stroke="${INK}" stroke-width=".8"/>`;
  }
  return o;
}

// Each plant in its own group, so it can sway around its root.
function gardenSVG(mode) {
  const G = H()[mode].garden;
  const gs = G.plants.map(([x, h, kind, lean, c, sz], j) => `<g data-j="${j}">${plant(x, h, kind, lean, COL[c] || COL.pink, sz)}</g>`).join('');
  return `<svg viewBox="0 0 ${G.w} ${GH}" preserveAspectRatio="xMidYMax meet" focusable="false" aria-hidden="true">${gs}${soil(G.w)}</svg>`;
}

export function heroGardenHTML() {
  return `<div class="ih-garden" id="ih-garden" aria-hidden="true">${gardenSVG(modeNow())}</div>`;
}

// ---------- state ----------
let stage = null, bar = null, gardenBox = null, strings = null, sec = null;
let mode = '';
let bodies = [], letters = [], pairs = [], plants = [];
let paths = [];
let lay = { ready: false, s: 1, ox: 0, oy: 0, bx: 0, by: 0, gx: 0, gy: 0, gk: 1 };
let running = false, visible = false, raf = 0, last = 0, T = 0, enterT = -1;
const ptr = { on: false, x: 0, y: 0, vx: 0, vy: 0, px: null, py: null, touch: false, fresh: false, tap: null };

function wind(t, x, y) {
  return [19 * (S(t * 0.45 + y * 0.006) + 0.7 * S(t * 1.1 + x * 0.004 + 1.3)) + 6, 10 * S(t * 0.7 + x * 0.005 + 2.1) + 5 * S(t * 1.7 + y * 0.01)];
}

// Physics parameters per body, as in the prototype (units are prototype px).
function makeBodies() {
  const M = H()[mode];
  const els = [...stage.querySelectorAll('.ih-body')];
  const letterEls = els.filter((e) => e.classList.contains('ih-letter'));
  const objEls = els.filter((e) => e.classList.contains('ih-obj'));
  const prev = new Map(bodies.map((b) => [b.el, b]));
  bodies = [];
  M.letters.forEach((L, i) => bodies.push({
    kind: 'L', i, el: letterEls[i], def: L, front: L.front, bias: L.front ? 0.45 : -0.45, k: 3.4, wind: 0.8, ax: 14, ay: 7, dip: 20,
    zper: 15 + i * 1.9, ph: i * 1.31, cx: 36, cy: 28, delay: i * 0.07
  }));
  const xs = M.objects.map((o) => o.x), x0 = Math.min(...xs), x1 = Math.max(...xs);
  M.objects.forEach((O, n) => {
    const heavy = O.id === 'part';
    bodies.push({
      kind: 'O', i: n, el: objEls[n], def: O, li: O.letter, heavy, bias: 0, k: heavy ? 4.2 : 2.4, wind: heavy ? 0.3 : 1.25,
      ax: heavy ? 8 : 28, ay: heavy ? 5 : 16, dip: heavy ? 0 : -58, zper: 13 + n * 2.3, ph: 2 + n * 1.7,
      cx: heavy ? 60 : 120, cy: heavy ? 50 : 100, delay: heavy ? 0.42 : 0.3 + ((O.x - x0) / (x1 - x0 || 1)) * 0.22
    });
  });
  for (const b of bodies) {
    const p = prev.get(b.el);
    Object.assign(b, p && p.kind === b.kind ? { x: p.x, y: p.y, vx: p.vx, vy: p.vy, a: p.a, va: p.va, layer: p.layer, zi: p.zi } : { x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, layer: null, zi: 0 });
    b.z = 0; b.lift = 0; b.hot = 0;
  }
  letters = bodies.filter((b) => b.kind === 'L');
  plants = H()[mode].garden.plants.map(([x, h], j) => ({ x, y: soilY(x) + 4, amp: h > 40 ? 3.2 : 4.5, per: 2.6 + ((j * 13) % 9) / 6, ph: j * 0.7, a: 0, g: null }));
}

// Measure the bar and place every body around it (px). The balloons hang from the bar's real bottom.
function layout() {
  if (!stage || !bar.offsetWidth) return;              // the home view is hidden (a project page is open)
  const want = modeNow();
  if (want !== mode) {
    mode = want;
    const g = document.getElementById('ih-garden');
    if (g) g.innerHTML = gardenSVG(mode);
    makeBodies();
  }
  const M = H()[mode];
  const [bx, by, bw, bh] = M.bar;
  const s = bar.offsetWidth / bw;
  const dh = bar.offsetHeight / s - bh;                 // how much taller the real bar is, in units
  lay = { ready: true, s, ox: bar.offsetLeft, oy: bar.offsetTop, bx, by };
  if (gardenBox) {
    // the garden's own box inside the bar (offsets, so a reveal transform on the bar does not matter)
    lay.gk = gardenBox.offsetWidth / M.garden.w;         // px per garden unit
    lay.gx = lay.ox + bar.clientLeft + gardenBox.offsetLeft;
    lay.gy = lay.oy + bar.clientTop + gardenBox.offsetTop + gardenBox.offsetHeight - GH * lay.gk;
    gardenBox.querySelectorAll('g[data-j]').forEach((g, j) => { if (plants[j]) plants[j].g = g; });
  }
  for (const b of bodies) {
    const d = b.def, shift = b.kind === 'O' ? dh : 0;
    b.box = [d.x, d.y + shift, d.w, d.h];
    b.tx = d.tie[0]; b.ty = d.tie[1] + shift;
    b.r = (b.kind === 'L' ? 0.36 : 0.42) * Math.min(d.w, d.h);
    b.mx = b.box[0] + b.box[2] / 2; b.my = b.box[1] + b.box[3] / 2;
    const st = b.el.style;
    st.left = `${(lay.ox + (d.x - bx) * s).toFixed(2)}px`;
    st.top = `${(lay.oy + (b.box[1] - by) * s).toFixed(2)}px`;
    st.width = `${(d.w * s).toFixed(2)}px`;
    st.height = `${(d.h * s).toFixed(2)}px`;
    st.transformOrigin = `${((b.tx - d.x) * s).toFixed(2)}px ${((b.ty - b.box[1]) * s).toFixed(2)}px`;
  }
  for (const o of bodies) if (o.kind === 'O') { const l = letters[o.li]; o.rest = Math.hypot(o.tx - l.tx, o.ty - l.ty); }
  // rest overlaps, so neighbours that already touch at rest are not pushed apart forever
  pairs = [];
  for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
    const a = bodies[i], b = bodies[j];
    pairs.push([a, b, Math.max(0, a.r + b.r - Math.hypot(a.mx - b.mx, a.my - b.my))]);
  }
  strings.setAttribute('viewBox', `0 0 ${stage.offsetWidth} ${stage.offsetHeight}`);
  strings.setAttribute('width', stage.offsetWidth);
  strings.setAttribute('height', stage.offsetHeight);
  if (paths.length !== bodies.length - letters.length) {
    strings.innerHTML = '';
    paths = bodies.filter((b) => b.kind === 'O').map(() => { const p = document.createElementNS(NS, 'path'); strings.appendChild(p); return p; });
  }
  placeGraph();
  paint(0, true);
}

// ---------- physics ----------
function step(dt) {
  const sub = Math.max(1, Math.ceil(dt / (1 / 60))), h = dt / sub;
  for (let k = 0; k < sub; k++) {
    const tt = T - dt + (k + 1) * h;
    for (const b of bodies) {
      const hotNow = b.el.classList.contains('hot') ? 1 : 0;
      b.hot += (hotNow - b.hot) * Math.min(1, h * 8);
      // depth: a slow wander through the glass; a hovered balloon comes to the front
      const zw = cl(S((tt * TAU) / b.zper + b.ph) + b.bias, -1, 1);
      b.z = zw + (0.8 - zw) * b.hot;
      const tgx = b.ax * S((tt * TAU) / (b.zper * 0.55) + b.ph * 2);
      const tgy = b.ay * S((tt * TAU) / (b.zper * 0.4) + b.ph) + (b.z < 0 ? b.dip * -b.z : 0);
      const [wx, wy] = wind(tt, b.mx + b.x, b.my + b.y);
      const calm = 1 - 0.7 * b.hot;
      b.fx = -b.k * (b.x - tgx) - 1.5 * b.vx + wx * b.wind * calm;
      b.fy = -b.k * (b.y - tgy) - 1.5 * b.vy + wy * b.wind * calm;
      if (ptr.on) {
        const dx = b.mx + b.x - ptr.x, dy = b.my + b.y - ptr.y, d = Math.hypot(dx, dy) || 1, R = b.r + (ptr.touch ? 90 : 55);
        if (d < R) {
          const f = (1 - d / R) * calm * (b.kind === 'L' ? 0.45 : 1);   // letters stay readable as Janelle
          const sp = Math.hypot(ptr.vx, ptr.vy), spc = Math.min(1600, sp), vs = sp > 0 ? spc / sp : 0;
          // a resting pointer only nudges (so a balloon can be clicked); a moving one bumps
          const push = (140 + 960 * Math.min(1, spc / 500)) * f;
          b.fx += (dx / d) * push + ptr.vx * vs * 2.2 * f;
          b.fy += (dy / d) * push + ptr.vy * vs * 2.2 * f;
          b.va += ptr.vx * vs * 0.0025 * f * (b.heavy ? 0.3 : 1);
        }
      }
    }
    // a tap: one soft kick outwards from the finger
    if (ptr.tap) {
      for (const b of bodies) {
        const dx = b.mx + b.x - ptr.tap[0], dy = b.my + b.y - ptr.tap[1], d = Math.hypot(dx, dy) || 1, R = b.r + 110;
        if (d < R) { const f = (1 - d / R) * (b.kind === 'L' ? 0.5 : 1) * (b.heavy ? 0.4 : 1); b.vx += (dx / d) * 260 * f; b.vy += (dy / d) * 260 * f; b.va += (dx > 0 ? 1 : -1) * 6 * f; }
      }
      ptr.tap = null;
    }
    // soft collisions, only between balloons at the same depth; different depths pass each other
    for (const [a, b, o0] of pairs) {
      if ((a.z > 0) !== (b.z > 0)) continue;
      const dx = b.mx + b.x - (a.mx + a.x), dy = b.my + b.y - (a.my + a.y), d = Math.hypot(dx, dy) || 1, ov = a.r + b.r - d - o0;
      if (ov > 0) { const f = 70 * ov; a.fx -= (dx / d) * f; a.fy -= (dy / d) * f; b.fx += (dx / d) * f; b.fy += (dy / d) * f; }
    }
    // each hobby balloon's string to its letter: slack until stretched, then it tugs both
    for (const o of bodies) {
      if (o.kind !== 'O') continue;
      const l = letters[o.li];
      const dx = o.tx + o.x - (l.tx + l.x), dy = o.ty + o.y - (l.ty + l.y), d = Math.hypot(dx, dy) || 1, ex = d - o.rest * 1.03;
      if (ex > 0) { const f = 40 * ex; o.fx -= (dx / d) * f; o.fy -= (dy / d) * f; l.fx += (dx / d) * f * 0.35; l.fy += (dy / d) * f * 0.35; }
    }
    for (const b of bodies) {
      b.vx = cl(b.vx + b.fx * h, -600, 600); b.vy = cl(b.vy + b.fy * h, -600, 600);
      b.x = cl(b.x + b.vx * h, -b.cx, b.cx); b.y = cl(b.y + b.vy * h, -b.cy, b.cy);
      const ta = cl(b.vx * 0.045, -9, 9);
      b.va += (-6 * (b.a - ta) - 2.6 * b.va) * h; b.a = cl(b.a + b.va * h, -14, 14);
    }
  }
}

// Entrance: each balloon rises into place, letters left to right, then the hobby balloons.
function rise(b) {
  if (enterT < 0) return 0;
  return RISE * (1 - easeOut((T - enterT - b.delay) / (RISE_MS / 1000)));
}

function paint(dt, instant) {
  if (!lay.ready || !bar.offsetWidth) return;          // not measured yet, or the home view is hidden
  const { s, ox, oy, bx, by } = lay;
  for (const b of bodies) {
    const liftTo = b.el.classList.contains('hot') ? 10 : 0;
    b.lift = instant || !running ? liftTo : b.lift + (liftTo - b.lift) * Math.min(1, dt * 10);
    b.dy = b.y + rise(b) + reborn(b) - b.lift;
    // in front of or behind the glass, with a little hysteresis so it does not flicker at the edge
    const layer = b.z > 0.12 ? 'front' : b.z < -0.12 ? 'back' : (b.layer || (b.z >= 0 ? 'front' : 'back'));
    b.layer = layer;
    const zi = layer === 'front' ? 101 + Math.round(Math.max(0, b.z) * 9) : 99 - Math.round(Math.max(0, -b.z) * 9);
    if (zi !== b.zi) { b.el.style.zIndex = String(zi); b.zi = zi; }
    b.el.style.transform = `translate(${(b.x * s).toFixed(2)}px,${(b.dy * s).toFixed(2)}px) rotate(${b.a.toFixed(2)}deg) scale(${(1 + 0.035 * b.z).toFixed(4)})`;
  }
  let n = 0;
  for (const o of bodies) {
    if (o.kind !== 'O') continue;
    const l = letters[o.li];
    const x1 = l.tx + l.x, y1 = l.ty + l.dy, x2 = o.tx + o.x, y2 = o.ty + o.dy;
    const [wx] = running ? wind(T, (x1 + x2) / 2, (y1 + y2) / 2) : [6];
    const P = (u, v) => `${(ox + (u - bx) * s).toFixed(1)} ${(oy + (v - by) * s).toFixed(1)}`;
    // while its letter is popped the string has nothing to hang from, so it is hidden until the new one rises
    const sp = paths[n++];
    sp.style.opacity = l.pop != null || o.pop != null ? '0' : '';
    sp.setAttribute('d', `M${P(x1, y1)} Q${P((x1 + x2) / 2 + 4 + wx * 0.12, (y1 + y2) / 2)} ${P(x2, y2)}`);
  }
  // plants lean with the wind, and away from the pointer when it brushes the bar
  const G = H()[mode].garden;
  const gp = ptr.on ? [(ptr.sx - lay.gx) / lay.gk, (ptr.sy - lay.gy) / lay.gk] : null;
  plants.forEach((q, j) => {
    if (!q.g) return;
    let a = 0;
    if (running) {
      const [wx] = wind(T, bx + q.x * (H()[mode].bar[2] / G.w), by + q.y);
      a = S((T * TAU) / q.per + q.ph) * q.amp * 0.6 + wx * 0.08;
      if (gp) {
        const dx = q.x - gp[0], dy = q.y - 40 - gp[1], R = ptr.touch ? 90 : 70;
        if (Math.abs(dx) < R && Math.abs(dy) < 80) a += Math.sign(dx || 1) * 14 * (1 - Math.abs(dx) / R);
      }
      q.a += (a - q.a) * Math.min(1, dt * 9);
    } else q.a = 0;
    q.g.setAttribute('transform', `rotate(${q.a.toFixed(2)} ${q.x} ${f1(q.y)})`);
  });
  paintGraph();
}

// ---------- pointer: mouse moves bump, a finger swiping or tapping through bumps ----------
function toUnits(cx, cy) {
  const r = stage.getBoundingClientRect();
  const sx = cx - r.left, sy = cy - r.top;
  return [sx, sy, lay.bx + (sx - lay.ox) / lay.s, lay.by + (sy - lay.oy) / lay.s];
}
function pointAt(cx, cy, touch) {
  const [sx, sy, ux, uy] = toUnits(cx, cy);
  ptr.sx = sx; ptr.sy = sy; ptr.x = ux; ptr.y = uy; ptr.touch = touch; ptr.on = true; ptr.fresh = true;
}
function trackPointer(dt) {
  if (!ptr.on) { ptr.px = null; ptr.vx = ptr.vy = 0; return; }
  if (ptr.px != null && dt > 0) {
    const ivx = (ptr.x - ptr.px) / dt, ivy = (ptr.y - ptr.py) / dt;
    ptr.vx = ptr.vx * 0.5 + ivx * 0.5; ptr.vy = ptr.vy * 0.5 + ivy * 0.5;
  }
  ptr.px = ptr.x; ptr.py = ptr.y;
}

function wirePointer() {
  stage.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') pointAt(e.clientX, e.clientY, false); }, { passive: true });
  stage.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') ptr.on = false; });
  stage.addEventListener('touchstart', (e) => {
    const t = e.touches[0]; if (!t) return;
    pointAt(t.clientX, t.clientY, true); ptr.px = null;
    ptr.tap = [ptr.x, ptr.y];
  }, { passive: true });
  stage.addEventListener('touchmove', (e) => { const t = e.touches[0]; if (t) pointAt(t.clientX, t.clientY, true); }, { passive: true });
  const end = () => { ptr.on = false; };
  stage.addEventListener('touchend', end, { passive: true });
  stage.addEventListener('touchcancel', end, { passive: true });
}

// ---------- click a balloon: a letter pops; a hobby balloon pops and its projects fold in or out ----------
// Every balloon pops. A letter just pops, and a new one floats up into its place. A hobby balloon pops
// too, and its tags fold back into it or spring out again (fromBalloon); a new one swells back in its
// place, so the strings have something to hang from. The machined hex part is the weight, not a
// balloon: it doesn't pop, but a ring of ink strokes flies off it. A click on the hero is
// hit-tested against each balloon's real shape (its image's alpha), so transparent corners never catch
// it, and nothing pops through the search box, the chips, the picker, the tags or the row of buttons.
const REBORN = 260, REBORN_S = 1.7, POP_GAP = 420;
function balloonAt(cx, cy) {
  if (!stage || !lay.ready) return null;
  const sr = stage.getBoundingClientRect();
  let best = null;
  for (const b of bodies) {
    const el = b.el, st = el && el.style;
    if (!st || b.pop != null) continue;
    const w = parseFloat(st.width), h = parseFloat(st.height);
    const [ox, oy] = st.transformOrigin.split(' ').map(parseFloat);
    const tf = getComputedStyle(el).transform;
    const inv = (tf && tf !== 'none' ? new DOMMatrix(tf) : new DOMMatrix()).inverse();
    const p = inv.transformPoint(new DOMPoint(cx - sr.left - parseFloat(st.left) - ox, cy - sr.top - parseFloat(st.top) - oy));
    const lx = p.x + ox, ly = p.y + oy;
    if (!(lx >= 0 && ly >= 0 && lx <= w && ly <= h)) continue;
    if (alphaAt(el.querySelector('img'), lx / w, ly / h) < 60) continue;
    if (!best || b.zi > best.zi) best = b;
  }
  return best;
}
const NOT_HERE = 'input, button, a, label, select, textarea, .vchip, .ps-trigger, .ih-search, .ih-graph, .ih-keys';
function wirePop() {
  sec.addEventListener('click', (e) => {
    const obj = e.target.closest('.ih-obj');
    if (!obj && e.target.closest(NOT_HERE)) return;
    const b = balloonAt(e.clientX, e.clientY);
    if (!b) return;
    if (b.layer === 'back' && e.target.closest('#into-form')) return;   // behind the glass: the glass is in the way
    if (b.kind === 'L') popBalloon(b, e.clientX, e.clientY);
    else fromBalloon(b, e.clientX, e.clientY);
  });
  // a pointer over a balloon's shape (not over the search) calms it, lifts it a little and brings it
  // forward, so it holds still to be pressed, and shows a pointer
  const hover = (hb) => {
    for (const b of bodies) b.el.classList.toggle('hot', b === hb);
    const on = !!hb;
    if (on !== (sec.style.cursor === 'pointer')) sec.style.cursor = on ? 'pointer' : '';
  };
  sec.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const obj = e.target.closest('.ih-obj');
    hover(!obj && e.target.closest(NOT_HERE) ? null : balloonAt(e.clientX, e.clientY));
  }, { passive: true });
  sec.addEventListener('pointerleave', () => hover(null));
}
// regrow: the new balloon swells back in its place (an open graph hangs from it) instead of floating up
function popBalloon(b, cx, cy, regrow = false) {
  b.pop = T; b.reborn = null;
  b.el.classList.remove('hot');
  b.el.classList.add('popped');
  const img = b.el.querySelector('img');
  const calm = !running;                                   // reduced motion: a quiet fade out and back
  if (!calm) burst(cx, cy);
  img.getAnimations().forEach((a) => a.cancel());
  img.animate(calm ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.14)', opacity: 1, offset: 0.55 }, { transform: 'scale(1.3)', opacity: 0 }],
    { duration: calm ? 160 : 150, easing: 'ease-out', fill: 'forwards' });
  setTimeout(() => {
    img.getAnimations().forEach((a) => a.cancel());
    b.pop = null;
    b.el.classList.remove('popped');
    b.reborn = calm || regrow ? null : T;                  // the new balloon starts below and floats up
    b.vx = b.vy = 0;
    if (regrow && !calm) img.animate([{ transform: 'scale(.25)', opacity: 0 }, { transform: 'scale(1.07)', opacity: 1, offset: 0.62 }, { transform: 'scale(1)', opacity: 1 }], { duration: 560, easing: 'cubic-bezier(.3, .7, .4, 1)' });
    else img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: calm ? 300 : 380, easing: 'ease-out' });
    if (calm) paint(0, true);
  }, POP_GAP);
}
function reborn(b) {
  if (b.reborn == null) return 0;
  const k = (T - b.reborn) / REBORN_S;
  if (k >= 1) { b.reborn = null; return 0; }
  return REBORN * (1 - easeOut(k));
}
// foil scraps, a ring of ink strokes and a small "pop!" (js/pop.js); the hex part only rings
function burst(cx, cy, kind = '') {
  const sr = stage.getBoundingClientRect();
  popBurst(stage, cx - sr.left, cy - sr.top, kind);
}

// ---------- what's inside: the little graph ----------
// From 1280px every balloon's set is out at once (they spring out one balloon after another once the
// balloons have risen), each tag on an ink string drawn every frame from its balloon's live position
// to the tag's hole. Clicking a balloon pops it and folds its tags back in, or springs them out again
// and brings them forward. Narrower, the sets are one list under the scene, a group per balloon, and a
// balloon brings its group into view and lights it up.
const ORDER_GAP = 320;                                      // ms between balloons on load
const GS = { sheet: null, sets: new Map(), sig: '', fit: 0, hlT: 0 };
let gEl = null, gStrings = null, keysEl = null;
const setEl = (k) => document.getElementById(`ih-g-${k}`);
const bodyOf = (id) => bodies.find((b) => b.kind === 'O' && b.def.id === id);
const hubFor = (k) => bodyOf(k) || bodyOf(Object.keys(GR().balloons).find((id) => setKey(id) === k));
const rm = () => reducedMotion();
const sheetNow = () => sheetMQ.matches;

// a hobby balloon (or the part) was clicked: it pops, and its tags fold in or spring out again
function fromBalloon(b, cx, cy) {
  const k = setKey(b.def.id), st = GS.sets.get(k);
  if (!st) { if (!b.heavy) popBalloon(b, cx, cy); return; }
  if (!rm()) {
    if (b.heavy) { burst(cx, cy, 'part'); b.va += 9; b.vy -= 50; }
    else if (b.pop == null) popBalloon(b, cx, cy, true);
  }
  if (GS.sheet) { highlight(k, { scroll: true }); return; }
  if (st.open) foldSet(k);
  else { openSet(k); highlight(k); }
}

// the balloon's centre now, in the hero's px (its body moves; the strings follow it)
function hubAt(b) {
  const { s, ox, oy, bx, by } = lay;
  return [stage.offsetLeft + ox + (b.mx + b.x - bx) * s, stage.offsetTop + oy + (b.my + (b.dy == null ? b.y : b.dy) - by) * s];
}
// the balloon's box at rest, in the hero's px
function restBox(b) {
  const { s, ox, oy, bx, by } = lay;
  const l = stage.offsetLeft + ox + (b.box[0] - bx) * s, t = stage.offsetTop + oy + (b.box[1] - by) * s;
  return { l, t, r: l + b.box[2] * s, b: t + b.box[3] * s };
}
// an element's box in the hero's px, from offsets (so a reveal's translate on the way in doesn't count)
const heroRel = (el) => {
  let l = 0, t = 0;
  for (let e = el; e && e !== sec; e = e.offsetParent) { l += e.offsetLeft; t += e.offsetTop; }
  return { l, t, r: l + el.offsetWidth, b: t + el.offsetHeight };
};
const grow = (a, p) => ({ l: a.l - p, t: a.t - p, r: a.r + p, b: a.b + p });
const inset = (a, f) => { const dx = (a.r - a.l) * f, dy = (a.b - a.t) * f; return { l: a.l + dx, t: a.t + dy, r: a.r - dx, b: a.b - dy }; };
const over = (a, c) => Math.max(0, Math.min(a.r, c.r) - Math.max(a.l, c.l)) * Math.max(0, Math.min(a.b, c.b) - Math.max(a.t, c.t));
// does the segment [x1, y1, x2, y2] pass through the box (Liang-Barsky)?
function segHits(g, r) {
  const dx = g[2] - g[0], dy = g[3] - g[1], P = [-dx, dx, -dy, dy], Q = [g[0] - r.l, r.r - g[0], g[1] - r.t, r.b - g[1]];
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 4; i++) {
    if (P[i] === 0) { if (Q[i] < 0) return false; continue; }
    const t = Q[i] / P[i];
    if (P[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return true;
}
const side3 = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const segsCross = (g, h) => side3([g[0], g[1]], [g[2], g[3]], [h[0], h[1]]) !== side3([g[0], g[1]], [g[2], g[3]], [h[2], h[3]]) &&
  side3([h[0], h[1]], [h[2], h[3]], [g[0], g[1]]) !== side3([h[0], h[1]], [h[2], h[3]], [g[2], g[3]]);

// Everything a tag must stay clear of, measured once per layout.
function fieldOf() {
  const side = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--side')) || 0;
  const words = [sec.querySelector('.ih-intro'), keysEl].filter(Boolean).map((e) => grow(heroRel(e), 10));   // the row of buttons may stick out of the intro
  const barR = grow(heroRel(bar), 10);
  const letterBoxes = bodies.filter((b) => b.kind === 'L').map((b) => inset(restBox(b), 0.12));
  return { fold: Math.max(window.innerHeight, 700) - sec.getBoundingClientRect().top - window.scrollY - 12, W: { l: side + 14, t: 66, r: sec.clientWidth - 14, b: sec.clientHeight - 10 }, hard: [barR, ...words], letters: letterBoxes, boxes: [], segs: [], balloons: bodies.filter((b) => b.kind === 'O').map((b) => [b, inset(restBox(b), 0.14), 0.8]) };
}

// Where a set's tags go: a tidy stack (one column, or two for a big set) hung beside or under its
// balloon. Try spots on rings around the balloon and keep the cheapest one that stays inside the hero,
// clear of the tree, the top bar, the search bar, the intro, the letters, its balloon and the stacks
// already placed, with no string across the bar, the words or another set's tags. The cost is how far
// it hangs (sideways costs more than down, above costs most), how much of the other balloons it
// covers, and any string crossing another set's string.
function stackFor(sizes, hubB, F, own, cols, loose = false) {
  const hub = restBox(hubB), cx = (hub.l + hub.r) / 2, cy = (hub.t + hub.b) / 2, W = F.W, GAP = 7;
  const me = grow(inset(hub, 0.06), 4);
  const cw = Math.max(...sizes.map((z) => z[0])), rh = Math.max(...sizes.map((z) => z[1]));
  const rows = Math.ceil(sizes.length / cols), w = cw * cols + GAP * (cols - 1), h = rh * rows + GAP * (rows - 1);
  const r0 = Math.min(hub.r - hub.l, hub.b - hub.t) * 0.3;
  // where it would look best (hero-ink.json: each balloon's fan, the stack's centre in units from the
  // balloon's centre, and its columns); the search keeps to it as closely as the room allows
  const fan = hubB.def.fan, tx = fan ? cx + fan[0] * lay.s : null, ty = fan ? cy + fan[1] * lay.s : null;
  const shape = fan && fan[2] && fan[2] !== cols ? 90 : 0;
  let best = null;
  const spots = [];
  if (fan) for (let gx = -260; gx <= 260; gx += 10) for (let gy = -200; gy <= 200; gy += 10) spots.push([tx + gx, ty + gy]);
  for (let a = 0; a < 360; a += 10) for (let d = r0; d < r0 + 520; d += 10) spots.push([cx + Math.cos((a * Math.PI) / 180) * d, cy + Math.sin((a * Math.PI) / 180) * d]);
  for (const [x, y] of spots) {
    {
      const box = { l: x - w / 2, t: y - h / 2, r: x + w / 2, b: y + h / 2 };
      if (box.l < W.l || box.t < W.t || box.r > W.r || box.b > W.b) continue;
      if (over(box, me) > 0 || F.hard.some((o) => over(box, o) > 0) || F.letters.some((o) => over(box, o) > 0) || F.boxes.some((o) => over(box, grow(o, loose ? 2 : 10)) > 0)) continue;
      let sc = (fan ? Math.hypot(x - tx, y - ty) * 1.2 + Math.hypot(x - cx, y - cy) * 0.2 : Math.hypot(x - cx, y - cy) + (box.b < cy ? 120 + (cy - box.b) : 0)) + shape
        + Math.max(0, box.b - F.fold) * 0.6;                                  // above the fold if it can
      if (best && sc >= best.sc) continue;
      for (const [b, o, k] of F.balloons) if (b !== hubB) sc += over(box, o) * k;   // covering another balloon
      if (best && sc >= best.sc) continue;
      // each tag's box and its string, tied at the end facing the balloon
      const right = cx > x, tags = [];
      let bad = false;
      for (let i = 0; i < sizes.length && !bad; i++) {
        const c = Math.floor(i / rows), r = i % rows;
        const l = box.l + c * (cw + GAP), t = box.t + r * (rh + GAP);
        const tb = { l, t, r: l + cw, b: t + rh };
        const seg = [cx, cy, right ? tb.r - 9 : tb.l + 9, t + rh / 2];
        if (F.hard.some((o) => segHits(seg, o))) bad = true;
        else if (F.boxes.some((o) => segHits(seg, o)) || (cols > 1 && c === (right ? 0 : 1) && tags.some((q) => segHits(seg, q.box)))) { if (loose) sc += 400; else bad = true; }
        tags.push({ box: tb, seg, tie: [seg[2], seg[3]] });
      }
      if (bad) continue;
      if (F.segs.some((g) => segHits(g.s, box))) { if (loose) sc += 400; else continue; }   // no string through a tag
      for (const q of tags) for (const g of F.segs) if (segsCross(q.seg, g.s)) sc += 700;   // across another set's string
      if (!best || sc < best.sc) best = { sc, box, tags, right };
    }
  }
  return best;
}

// The last resort: the stack at its balloon's fan (or just under it), whatever it covers.
function forceStack(sizes, hubB, F, cols) {
  const hub = restBox(hubB), cx = (hub.l + hub.r) / 2, cy = (hub.t + hub.b) / 2, GAP = 7, fan = hubB.def.fan || [0, 90];
  const cw = Math.max(...sizes.map((z) => z[0])), rh = Math.max(...sizes.map((z) => z[1])), rows = Math.ceil(sizes.length / cols);
  const w = cw * cols + GAP * (cols - 1), h = rh * rows + GAP * (rows - 1);
  const x = cl(cx + fan[0] * lay.s, F.W.l + w / 2, F.W.r - w / 2), y = cl(cy + fan[1] * lay.s, F.W.t + h / 2, F.W.b - h / 2);
  const box = { l: x - w / 2, t: y - h / 2, r: x + w / 2, b: y + h / 2 }, right = cx > x;
  const tags = sizes.map((z, i) => { const l = box.l + Math.floor(i / rows) * (cw + GAP), t = box.t + (i % rows) * (rh + GAP); const seg = [cx, cy, right ? l + cw - 9 : l + 9, t + rh / 2]; return { box: { l, t, r: l + cw, b: t + rh }, seg, tie: [seg[2], seg[3]] }; });
  return { sc: 1e4, box, tags, right };
}

// Lay out every set for the current width (from 1280px), one balloon after another; which goes first
// matters, so a few orders are tried and the cheapest kept. If the sets don't all fit, the tags get
// smaller (data-fit 1: the small sets show their name only; 2: every set does, smaller pictures).
function layoutAll() {
  const keys = setKeys().filter((k) => GS.sets.has(k));
  const cnt = (k) => GS.sets.get(k).el.querySelectorAll('.ih-gnode').length, hx = (k) => restBox(GS.sets.get(k).hub).l;
  const orders = [keys, [...keys].sort((a, b) => cnt(a) - cnt(b)), [...keys].sort((a, b) => hx(b) - hx(a))];
  for (const fit of [0, 1, 2]) {
    gEl.dataset.fit = String(fit);
    const size = new Map();
    for (const k of keys) for (const n of GS.sets.get(k).el.querySelectorAll('.ih-gnode')) { n.style.width = n.style.minHeight = ''; size.set(n, [n.offsetWidth + 1, n.offsetHeight]); }   // + 1: offsetWidth rounds
    let best = null;
    for (const order of orders) {
      const plan = new Map(), F = fieldOf();
      let missing = 0, cost = 0;
      for (const k of order) {
        const st = GS.sets.get(k), nodes = [...st.el.querySelectorAll('.ih-gnode')];
        const sizes = nodes.map((n) => size.get(n));
        let run = null;
        for (const cols of nodes.length > 3 ? [1, 2, 3] : nodes.length > 1 ? [1, 2] : [1]) { const r = stackFor(sizes, st.hub, F, k, cols); if (r && (!run || r.sc < run.sc)) run = r; }
        if (!run && fit === 2) run = stackFor(sizes, st.hub, F, k, Math.min(2, nodes.length), true) || forceStack(sizes, st.hub, F, Math.min(2, nodes.length));   // never leave a balloon out
        if (!run) { missing += nodes.length; continue; }
        cost += run.sc;
        F.boxes.push({ ...run.box, k });
        for (const q of run.tags) F.segs.push({ k, s: q.seg });
        // the tools' caption sits on top of their stack (or under it)
        let cap = null;
        if (st.el.classList.contains('lead')) {
          const c = st.el.querySelector('.ih-gcap'), cw = c.offsetWidth + 4, ch = c.offsetHeight + 2, B = run.box;
          for (const t of [B.t - ch - 6, B.b + 6]) {
            const box = { l: B.l, t, r: B.l + cw, b: t + ch };
            if (box.t < F.W.t || box.b > F.W.b || F.hard.some((o) => over(box, o) > 0) || F.boxes.some((o) => o !== F.boxes[F.boxes.length - 1] && over(box, grow(o, 10)) > 0) || F.segs.some((g) => segHits(g.s, box))) continue;
            cap = { box }; break;
          }
          if (cap) F.boxes.push({ ...cap.box, k });
        }
        plan.set(k, { run, nodes, cap });
      }
      if (!best || missing < best.missing || (missing === best.missing && cost < best.cost)) best = { plan, missing, cost };
      if (!missing && order === keys && fit === 0) break;
    }
    if (!best.missing || fit === 2) { applyPlan(best.plan); GS.fit = fit; return; }
  }
}

function applyPlan(plan) {
  const g0 = heroRel(gEl), Hh = sec.clientHeight, Wd = sec.clientWidth;
  const put = (el, box) => { el.style.left = `${(box.l - g0.l).toFixed(1)}px`; el.style.top = `${(box.t - g0.t).toFixed(1)}px`; };
  for (const st of GS.sets.values()) { st.ties.forEach((t) => t.path.remove()); st.ties = []; }
  for (const [k, P] of plan) {
    const st = GS.sets.get(k);
    if (P.cap) put(st.el.querySelector('.ih-gcap'), P.cap.box);
    P.nodes.forEach((n, i) => {
      const q = P.run.tags[i], box = q.box;
      put(n, box);
      n.style.width = `${box.r - box.l}px`; n.style.minHeight = `${box.b - box.t}px`;
      n.classList.toggle('hr', P.run.right);
      n.style.setProperty('--rot', `${(((i * 37 + k.length) % 5) - 2) * 0.4}deg`);
      // the longer line opens below the tag, or above it near the hero's bottom, and leftward near the
      // right edge, so it is never cut off
      const more = n.querySelector('.ih-gmore');
      const mh = more ? more.offsetHeight : 0, mw = more ? more.offsetWidth : 0;
      n.classList.toggle('flip', box.b + mh + 12 > Hh && box.t - mh - 12 > 60);
      n.classList.toggle('left', box.l + mw > Wd - 14);
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('pathLength', '1');
      path.dataset.g = k;
      if (!st.open) path.style.display = 'none';
      gStrings.appendChild(path);
      st.ties.push({ el: n, box, tie: q.tie, path });
    });
  }
}

// Lay the sets out for the current width; only when something that moves them changed.
function placeGraph() {
  if (!gEl || !lay.ready || !bar.offsetWidth) return;
  const sheet = sheetNow();
  if (sheet !== GS.sheet) {
    GS.sheet = sheet; GS.sig = '';
    for (const el of gEl.querySelectorAll('.ih-gcap, .ih-gnode')) { el.style.left = el.style.top = el.style.width = el.style.minHeight = ''; el.classList.remove('flip', 'left', 'hr'); }
    for (const st of GS.sets.values()) {
      st.ties.forEach((t) => t.path.remove()); st.ties = [];
      st.el.getAnimations({ subtree: true }).forEach((a) => a.cancel());
      st.el.classList.toggle('off', !sheet && !st.open);
    }
    if (sheet) delete gEl.dataset.fit;
    syncKeys();
  }
  gStrings.setAttribute('width', sec.clientWidth);
  gStrings.setAttribute('height', sec.scrollHeight);
  gStrings.setAttribute('viewBox', `0 0 ${sec.clientWidth} ${sec.scrollHeight}`);
  if (sheet) return;
  const intro = sec.querySelector('.ih-intro');
  const sig = [sec.clientWidth, sec.clientHeight, bar.offsetWidth, bar.offsetHeight, lay.s, intro && intro.offsetHeight, document.fonts ? document.fonts.status : ''].join();
  if (sig === GS.sig) return;
  GS.sig = sig;
  layoutAll();
}

// every frame: each open set's strings from its balloon's live centre to its tags, with a little sag
// and the wind
function paintGraph() {
  if (GS.sheet || !lay.ready) return;
  for (const st of GS.sets.values()) {
    if (!st.open || !st.ties.length) continue;
    const [hx, hy] = hubAt(st.hub);
    const wx = running ? wind(T, hx, hy)[0] : 6;
    for (const t of st.ties) {
      const [tx, ty] = t.tie, len = Math.hypot(tx - hx, ty - hy);
      t.path.setAttribute('d', `M${f1(hx)} ${f1(hy)} Q${f1((hx + tx) / 2 + wx * 0.25)} ${f1((hy + ty) / 2 + len * 0.07)} ${f1(tx)} ${f1(ty)}`);
    }
  }
}

// A set springs out of its balloon, tags staggered, strings drawing out with them.
function openSet(k, { quiet = false } = {}) {
  const st = GS.sets.get(k);
  if (!st) return;
  clearTimeout(st.foldT);
  st.el.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  st.ties.forEach((t) => { t.path.getAnimations().forEach((a) => a.cancel()); t.path.style.display = ''; });
  st.open = true;
  st.el.classList.remove('off');
  syncKeys();
  paintGraph();
  if (quiet || rm() || GS.sheet) return;
  const [hx, hy] = hubAt(st.hub);
  const cap = st.el.querySelector('.ih-gcap');
  if (st.el.classList.contains('lead')) cap.animate([{ opacity: 0, transform: 'translateY(6px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 120, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'backwards' });
  st.ties.forEach((t, i) => {
    const dx = hx - (t.box.l + t.box.r) / 2, dy = hy - (t.box.t + t.box.b) / 2;
    t.el.animate([{ opacity: 0, transform: `translate(${f1(dx)}px, ${f1(dy)}px) scale(.2)` }, { opacity: 1, offset: 0.35 }, { opacity: 1, transform: 'none' }],
      { duration: 640, delay: 30 + i * 65, easing: 'cubic-bezier(.3, 1.45, .55, 1)', fill: 'backwards' });
    t.path.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 460, delay: 30 + i * 65, easing: 'cubic-bezier(.2, .7, .3, 1)', fill: 'backwards' });
  });
}

// A set folds back into its balloon (from 1280px; the list keeps every group).
function foldSet(k) {
  const st = GS.sets.get(k);
  if (!st || !st.open) return;
  st.open = false;
  syncKeys();
  const done = () => { st.el.classList.add('off'); st.el.getAnimations({ subtree: true }).forEach((a) => a.cancel()); st.ties.forEach((t) => { t.path.getAnimations().forEach((a) => a.cancel()); t.path.style.display = 'none'; }); };
  if (rm()) { done(); return; }
  const [hx, hy] = hubAt(st.hub), n = st.ties.length;
  st.ties.forEach((t, i) => {
    const dx = hx - (t.box.l + t.box.r) / 2, dy = hy - (t.box.t + t.box.b) / 2, delay = (n - 1 - i) * 35;
    t.el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: `translate(${f1(dx)}px, ${f1(dy)}px) scale(.2)` }], { duration: 300, delay, easing: 'cubic-bezier(.5, 0, .75, .4)', fill: 'forwards' });
    t.path.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: 1 }], { duration: 280, delay, easing: 'ease-in', fill: 'forwards' });
  });
  st.el.querySelector('.ih-gcap').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' });
  st.foldT = setTimeout(done, 320 + n * 35);
}

// Bring a set forward and light it up for a moment (and, in the list, into view).
function highlight(k, { scroll = false, focus = false } = {}) {
  const st = GS.sets.get(k);
  if (!st) return;
  clearTimeout(GS.hlT);
  for (const s of GS.sets.values()) { s.el.classList.toggle('hl', s === st); s.ties.forEach((t) => t.path.classList.toggle('hl', s === st)); }
  GS.hlT = setTimeout(() => { st.el.classList.remove('hl'); st.ties.forEach((t) => t.path.classList.remove('hl')); }, 1800);
  if (scroll) st.el.scrollIntoView({ block: 'nearest', behavior: rm() ? 'auto' : 'smooth' });
  if (focus) { const a = st.el.querySelector('.ih-glink'); if (a) a.focus({ preventScroll: !GS.sheet }); }
}

function syncKeys() {
  if (!keysEl) return;
  keysEl.querySelectorAll('.ih-key').forEach((b) => { const st = GS.sets.get(b.dataset.g); b.setAttribute('aria-expanded', String(!!st && (GS.sheet || st.open))); });
}

function wireGraph() {
  keysEl = sec.querySelector('.ih-keys');
  if (!gEl || !gStrings) return;
  // a place on the page that isn't there is left out
  gEl.querySelectorAll('.ih-glink[href^="#"]:not([href^="#/"])').forEach((a) => { if (!document.getElementById(a.getAttribute('href').slice(1))) a.closest('li').remove(); });
  for (const k of setKeys()) {
    const el = setEl(k), hub = hubFor(k);
    if (el && hub && el.querySelector('.ih-gnode')) GS.sets.set(k, { el, hub, ties: [], open: false, foldT: 0 });
    else if (el) el.remove();
  }
  if (keysEl) keysEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.ih-key');
    if (!btn) return;
    const k = btn.dataset.g, st = GS.sets.get(k), kb = e.detail === 0;      // a key press, not a click: the focus moves in
    if (!st) return;
    if (!GS.sheet && !st.open) {
      const b = st.hub;
      if (!rm()) { const [x, y] = hubAt(b), sr = sec.getBoundingClientRect(); if (b.heavy) burst(sr.left + x, sr.top + y, 'part'); else if (b.pop == null) popBalloon(b, sr.left + x, sr.top + y, true); }
      openSet(k);
    }
    highlight(k, { scroll: GS.sheet, focus: kb });
  });
  // Esc from a tag goes back to its button
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !keysEl) return;
    const set = document.activeElement && document.activeElement.closest && document.activeElement.closest('.ih-gset');
    if (!set || document.querySelector('dialog[open]')) return;
    const btn = keysEl.querySelector(`[data-g="${set.dataset.for}"]`);
    if (btn) btn.focus();
  });
  sheetMQ.addEventListener('change', layout);
  // Every set is out: in the list at once; from 1280px they spring out one balloon after another once
  // the balloons have risen (at once under reduced motion).
  const keys = [...GS.sets.keys()];
  if (sheetNow() || rm()) keys.forEach((k) => openSet(k, { quiet: true }));
  else keys.forEach((k, i) => setTimeout(() => { if (!GS.sets.get(k).open) openSet(k, { quiet: sheetNow() }); }, 1500 + i * ORDER_GAP));
  GS.sig = '';
  layout();
}

// ---------- loop ----------
export function initHeroInk() {
  stage = document.getElementById('ih-stage');
  if (!stage || stage.dataset.ready) return;
  stage.dataset.ready = '1';
  sec = stage.closest('.ih');
  bar = document.getElementById('into-form');
  gardenBox = document.getElementById('ih-garden');
  strings = document.getElementById('ih-strings');
  gEl = document.getElementById('ih-graph');
  gStrings = document.getElementById('ih-gstrings');
  layout();
  wirePointer();
  wirePop();
  wireGraph();
  const ro = new ResizeObserver(() => layout());
  ro.observe(stage); ro.observe(bar);
  phoneMQ.addEventListener('change', layout);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  const io = new IntersectionObserver((es) => { for (const e of es) visible = e.isIntersecting; sync(); }, { threshold: 0 });
  io.observe(stage);
  document.addEventListener('visibilitychange', sync);
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => { sync(); if (!running) { for (const b of bodies) Object.assign(b, { x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0 }); restZ(); paint(0, true); } });
  if (!reducedMotion()) enterT = 0;
  restZ();
  paint(0, true);
}

// Depth at rest (t = 0), for the still frame and before the loop starts.
function restZ() { for (const b of bodies) b.z = cl(S(b.ph) + b.bias, -1, 1); }

function sync() {
  const should = visible && !document.hidden && !reducedMotion();
  if (should && !running) {
    running = true;
    last = 0;
    raf = requestAnimationFrame(loop);
  } else if (!should && running) {
    running = false;
    cancelAnimationFrame(raf);
  }
  if (stage) stage.dataset.running = String(running);
  if (sec) sec.classList.toggle('ih-run', running);
}

function loop(now) {
  if (!running) return;
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
  last = now;
  if (lay.ready && bar.offsetWidth) {                 // nothing to move while the home view is hidden
    T += dt;
    trackPointer(dt);
    step(dt);
    paint(dt, false);
  }
  raf = requestAnimationFrame(loop);
}
