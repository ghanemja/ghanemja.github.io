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
// Easter egg: click any balloon and it pops; a new one floats up into its place (popBalloon).
import { D } from './data.js';
import { esc, reducedMotion } from './util.js';

const NS = 'http://www.w3.org/2000/svg';
const INK = '#1E2033';
const COL = { pink: '#F4B6C7', peri: '#B7C3EE', blush: '#FBE0D4', sage: '#A9C2A0', sage2: '#8FB08A', gold: '#E3B23C', red: '#C2463A' };
const GH = 186;                          // garden height in garden units (the prototype bar's height)
const TAU = Math.PI * 2;
const S = Math.sin;
const cl = (v, a, b) => Math.min(b, Math.max(a, v));
const easeOut = (x) => 1 - Math.pow(1 - cl(x, 0, 1), 3);
const phoneMQ = window.matchMedia('(max-width: 699px)');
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

// Strings, letters and hobby balloons. Each balloon with a bill of materials row is a link to it
// and carries its numbered tag; the rows are the accessible links, so these stay out of tab order.
export function heroSceneHTML() {
  const man = H();
  const cfg = D.site.hero.float;
  const rows = D.site.hero.bom.rows;
  const letters = man.desk.letters.map((L, i) => `<div class="ih-body ih-letter" data-i="${i}"><img src="${esc(L.src)}" alt="" draggable="false" decoding="async"></div>`).join('');
  const objs = man.desk.objects.map((O) => {
    const n = cfg.rows[O.id] || 0;
    const tag = cfg.tags[O.id] ? `<span class="ih-tag" data-n="${n}" style="left:${cfg.tags[O.id][0]}%;top:${cfg.tags[O.id][1]}%">${n}</span>` : '';
    const img = `<img src="${esc(O.src)}" alt="" draggable="false" decoding="async">`;
    return n
      ? `<a class="ih-body ih-obj" data-id="${esc(O.id)}" data-n="${n}" href="${esc(rows[n - 1].href)}" tabindex="-1" aria-hidden="true">${img}${tag}</a>`
      : `<div class="ih-body ih-obj" data-id="${esc(O.id)}">${img}</div>`;
  }).join('');
  return `<div class="ih-scene" id="ih-scene" role="img" aria-label="${esc(man.alt)}">
      <svg class="ih-strings" id="ih-strings" focusable="false" aria-hidden="true"></svg>
      ${letters}${objs}
    </div>`;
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

// ---------- easter egg: click a balloon and it pops; a new one floats up into its place ----------
// Every balloon pops: the letters and the hobby balloons (the machined hex part is the weight, not a
// balloon, so it stays a link). A click on the hero is hit-tested against each balloon's real shape
// (its image's alpha), so transparent corners never catch it, and nothing pops through the search box,
// the chips or the picker. The hobby balloons used to open their projects; their bill of materials
// rows are the links now (they always were the accessible ones).
const REBORN = 260, REBORN_S = 1.7, POP_GAP = 420;
const masks = new Map();
function alphaAt(img, u, v) {
  let m = masks.get(img.currentSrc || img.src);
  if (!m) {
    if (!img.complete || !img.naturalWidth) return 255;
    const w = 96, h = Math.max(1, Math.round((96 * img.naturalHeight) / img.naturalWidth));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, w, h);
    m = { w, h, a: g.getImageData(0, 0, w, h).data };
    masks.set(img.currentSrc || img.src, m);
  }
  const x = Math.min(m.w - 1, Math.max(0, Math.floor(u * m.w))), y = Math.min(m.h - 1, Math.max(0, Math.floor(v * m.h)));
  return m.a[(y * m.w + x) * 4 + 3];
}
function balloonAt(cx, cy) {
  if (!stage || !lay.ready) return null;
  const sr = stage.getBoundingClientRect();
  let best = null;
  for (const b of bodies) {
    if (b.heavy) continue;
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
const NOT_HERE = 'input, button, a, label, select, textarea, .vchip, .ps-trigger, .ih-bom, .ih-search';
function wirePop() {
  sec.addEventListener('click', (e) => {
    const obj = e.target.closest('.ih-obj');
    if (obj && obj.dataset.id === 'part') return;           // the weight: still a link to its row
    if (!obj && e.target.closest(NOT_HERE)) return;
    if (obj) e.preventDefault();                            // a hobby balloon pops instead of opening its project
    const b = balloonAt(e.clientX, e.clientY);
    if (!b) return;
    if (b.layer === 'back' && e.target.closest('#into-form')) return;   // behind the glass: the glass is in the way
    popBalloon(b, e.clientX, e.clientY);
  });
  // a pointer over a letter's shape (not over the search) calms it and brings it forward, so it holds
  // still to be pressed (the hobby balloons do this already through their rows), and shows a pointer
  const hover = (hb) => {
    for (const l of letters) l.el.classList.toggle('hot', l === hb);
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
function popBalloon(b, cx, cy) {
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
    b.reborn = calm ? null : T;                            // the new balloon starts below and floats up
    b.vx = b.vy = 0;
    img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: calm ? 300 : 380, easing: 'ease-out' });
    if (calm) paint(0, true);
  }, POP_GAP);
}
function reborn(b) {
  if (b.reborn == null) return 0;
  const k = (T - b.reborn) / REBORN_S;
  if (k >= 1) { b.reborn = null; return 0; }
  return REBORN * (1 - easeOut(k));
}
// foil scraps, a ring of ink strokes and a small "pop!"
function burst(cx, cy) {
  const sr = stage.getBoundingClientRect();
  const x = cx - sr.left, y = cy - sr.top;
  const el = document.createElementNS(NS, 'svg');
  el.setAttribute('class', 'ih-pop');
  el.setAttribute('width', '1'); el.setAttribute('height', '1');
  el.style.left = `${x}px`; el.style.top = `${y}px`;
  let g = '';
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU + 0.2 * S(k * 7.3), r0 = 16 + 6 * S(k * 3.1), r1 = r0 + 14 + 8 * S(k * 5.7);
    g += `<line class="ih-pop-ray" x1="${f1(Math.cos(a) * r0)}" y1="${f1(Math.sin(a) * r0)}" x2="${f1(Math.cos(a) * r1)}" y2="${f1(Math.sin(a) * r1)}"/>`;
  }
  const scraps = [];
  for (let k = 0; k < 10; k++) {
    const s = 4 + (k % 3) * 2;
    g += `<path class="ih-pop-scrap" data-k="${k}" d="M${-s} ${-s * 0.6}L${s} ${-s * 0.9}L${s * 0.8} ${s * 0.7}L${-s * 0.9} ${s * 0.5}Z"/>`;
    scraps.push(k);
  }
  g += `<text class="ih-pop-word" x="0" y="-34" text-anchor="middle">pop!</text>`;
  el.innerHTML = g;
  stage.appendChild(el);
  el.querySelectorAll('.ih-pop-ray').forEach((r) => r.animate([{ opacity: 1, transform: 'scale(.6)' }, { opacity: 0, transform: 'scale(1.35)' }], { duration: 420, easing: 'ease-out', fill: 'forwards' }));
  el.querySelectorAll('.ih-pop-scrap').forEach((p, k) => {
    const a = (k / 10) * TAU + 0.5 * S(k * 2.7), d = 50 + 30 * ((k * 37) % 10) / 10, rot = (k % 2 ? 1 : -1) * (160 + 40 * k);
    const dx = Math.cos(a) * d, dy = Math.sin(a) * d;
    p.animate([
      { transform: 'translate(0px, 0px) rotate(0deg)', opacity: 1 },
      { transform: `translate(${f1(dx * 0.7)}px, ${f1(dy * 0.7 - 12)}px) rotate(${rot / 2}deg)`, opacity: 1, offset: 0.35 },
      { transform: `translate(${f1(dx)}px, ${f1(dy + 90)}px) rotate(${rot}deg)`, opacity: 0 },
    ], { duration: 1100, easing: 'cubic-bezier(.2, .6, .4, 1)', fill: 'forwards' });
  });
  el.querySelector('.ih-pop-word').animate([{ opacity: 0, transform: 'translateY(6px) scale(.7)' }, { opacity: 1, transform: 'translateY(0) scale(1)', offset: 0.25 }, { opacity: 0, transform: 'translateY(-14px) scale(1)' }], { duration: 900, easing: 'ease-out', fill: 'forwards' });
  setTimeout(() => el.remove(), 1200);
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
  layout();
  wirePointer();
  wirePop();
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

// The bill of materials row and tag light each other up and lift the object (hot class from wireHero).
export function pokeHero() { if (!running && stage) paint(0, true); }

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
