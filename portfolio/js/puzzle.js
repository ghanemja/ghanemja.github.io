// The project cards as jigsaw pieces (css/puzzle.css): Try it here's bento and every theme's grid in
// All projects. The pieces sit edge to edge on one board. Wherever two pieces share an edge, one of
// them has a tab that fits into a socket in the other; each piece draws its own outline (an SVG behind
// its content), so a piece lifted on hover takes its tabs with it and shows the socket underneath.
//
// puzzle(ul, { sizes: true }) also picks the pieces' sizes (the theme grids): one large piece with four
// small ones beside it, rows of four, a wide piece with two small ones, so the board always comes out a full rectangle. Without
// sizes, the board's own CSS places the pieces (the bento's grid areas).
// The board is redrawn whenever it or a piece changes size, and laid out again whenever a piece is
// hidden, shown or moved (the filters, the sorting), so the callers need do nothing more.

const NS = 'http://www.w3.org/2000/svg';
const boards = new Set();

// a small stable hash, so a board looks the same every time
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

const visible = (ul) => [...ul.children].filter((li) => li.tagName === 'LI' && !li.hidden);
const keyOf = (li, i) => li.dataset.id || li.id || String(i);

// the knob's size for the board's width: U is the stretch of edge one knob takes up
function knob(w) {
  return w < 560 ? { U: 50 } : { U: 74 };
}
const TAB = 0.1;                             // the classic jigsaw knob's proportions, in units of U
const depthOf = (k) => 2.5 * TAB * k.U;      // how far a tab reaches past the edge

// ---------- sizes (theme grids) ----------

// a piece that can be the large one: it has a picture (not an ink tile)
const hasPic = (li) => !!li.querySelector('.wc-pic img');

function place(li, c, r, w, h, kind) {
  li.style.gridColumn = `${c} / span ${w}`;
  li.style.gridRow = `${r} / span ${h}`;
  li.classList.toggle('pz-big', kind === 'big');
  li.classList.toggle('pz-side', kind === 'side');
  const card = li.querySelector('.wcard');
  if (card) card.classList.toggle('big', kind === 'big');
}

function layout(ul, cols) {
  const items = visible(ul);
  ul.style.setProperty('--pz-cols', String(cols));
  let i = 0, r = 1, nA = 0;
  const left = () => items.length - i;
  // a block with a large piece: the large one is the block's first (on the left) or its last (on the
  // right), whichever has a picture, so the pieces still read in order
  const bigAt = (n) => (hasPic(items[i]) ? 'first' : hasPic(items[i + n - 1]) ? 'last' : '');
  if (cols === 12) {
    // A: a large piece with four small ones beside it (two rows); Q: four across; R: one on its side
    // and two small; D: two on their sides. The blocks repeat A, Q, R, Q; the last block takes exactly
    // what is left, so every row is full.
    const cycle = ['A', 'Q', 'R', 'Q'];
    const size = { A: 5, Q: 4, R: 3, D: 2 };
    let k = 0;
    const block = (t) => {
      const at = t === 'A' ? bigAt(5) : '';
      if (t === 'A' && at) {
        const big = at === 'first' ? items[i] : items[i + 4];
        const rest = items.slice(i, i + 5).filter((x) => x !== big);
        const bc = at === 'first' ? 1 : 7, sc = at === 'first' ? 7 : 1;
        place(big, bc, r, 6, 2, 'big');
        rest.forEach((x, j) => place(x, sc + (j % 2) * 3, r + (j >> 1), 3, 1));
        i += 5; r += 2; return true;
      }
      if (t === 'A') return false;
      const row = items.slice(i, i + size[t]);
      if (t === 'Q') row.forEach((x, j) => place(x, 1 + j * 3, r, 3, 1));
      if (t === 'R') {
        const flip = nA++ % 2 === 1;
        if (!flip) { place(row[0], 1, r, 6, 1, 'side'); place(row[1], 7, r, 3, 1); place(row[2], 10, r, 3, 1); }
        else { place(row[0], 1, r, 3, 1); place(row[1], 4, r, 3, 1); place(row[2], 7, r, 6, 1, 'side'); }
      }
      if (t === 'D') { place(row[0], 1, r, 6, 1, 'side'); place(row[1], 7, r, 6, 1, 'side'); }
      if (t === 'F') place(row[0], 1, r, 12, 1, 'side');
      i += row.length; r += 1; return true;
    };
    while (left() > 5) {
      let t = cycle[k++ % cycle.length];
      if (left() - size[t] === 1) t = t === 'Q' ? 'R' : 'Q';
      if (!block(t)) block(left() - 4 === 1 ? 'R' : 'Q');
    }
    const n = left();
    if (n === 5) { if (!block('A')) { block('R'); block('D'); } }
    else if (n === 4) block('Q');
    else if (n === 3) block('R');
    else if (n === 2) block('D');
    else if (n === 1) block('F');
  } else if (cols === 4) {
    // a large piece with two stacked beside it, then a pair, and so on; one left over spans the row
    let big = true;
    while (left() > 0) {
      if (left() === 1) { place(items[i++], 1, r, 4, 1, 'side'); r += 1; continue; }
      const at = big && left() >= 3 ? bigAt(3) : '';
      if (at) {
        const trio = items.slice(i, i + 3);
        const bg = at === 'first' ? trio[0] : trio[2];
        const rest = trio.filter((x) => x !== bg);
        place(bg, at === 'first' ? 1 : 3, r, 2, 2, 'big');
        rest.forEach((x, j) => place(x, at === 'first' ? 3 : 1, r + j, 2, 1));
        i += 3; r += 2;
      } else {
        place(items[i], 1, r, 2, 1); place(items[i + 1], 3, r, 2, 1);
        i += 2; r += 1;
      }
      big = !big;
    }
  } else {
    // phones: one across the board, then two pairs; one left over spans the row
    let k = 0;
    while (left() > 0) {
      if (k % 3 === 0 || left() === 1) { place(items[i++], 1, r, 2, 1, k % 3 === 0 ? 'big' : ''); }
      else { place(items[i], 1, r, 1, 1); place(items[i + 1], 2, r, 1, 1); i += 2; }
      r += 1; k += 1;
    }
  }
}

// ---------- outlines ----------

// One knob along an edge: c is its centre on the edge, d the direction of travel, o the outward normal,
// s +1 for a tab (out) or -1 for a socket (in). Three cubic curves: a shoulder into the neck, round the
// head, and back out to the edge (symmetric, so the piece on the other side traces the same curve).
function knobCurves(c, d, o, s, k) {
  const { U } = k, t = TAB;
  const pt = (l, w) => { const u = (l - 0.5) * U, v = w * U * s; return [c[0] + u * d[0] + v * o[0], c[1] + u * d[1] + v * o[1]]; };
  return {
    start: pt(0, 0),
    curves: [
      [pt(0.2, 0), pt(0.5, -t), pt(0.5 - t, t)],
      [pt(0.5 - 2 * t, 3 * t), pt(0.5 + 2 * t, 3 * t), pt(0.5 + t, t)],
      [pt(0.5, -t), pt(0.8, 0), pt(1, 0)]
    ]
  };
}

const f1 = (x) => Math.round(x * 10) / 10;

function pathFor(t, feats, R, k) {
  const { x, y, w, h } = t;
  const rc = t.round;                        // which corners are the board's (rounded)
  const rTL = rc.tl ? R : 0, rTR = rc.tr ? R : 0, rBR = rc.br ? R : 0, rBL = rc.bl ? R : 0;
  const sides = [
    { from: [x + rTL, y], to: [x + w - rTR, y], d: [1, 0], o: [0, -1], list: feats.top, axis: 0, asc: true, corner: rTR ? { r: rTR, to: [x + w, y + rTR] } : null },
    { from: [x + w, y + rTR], to: [x + w, y + h - rBR], d: [0, 1], o: [1, 0], list: feats.right, axis: 1, asc: true, corner: rBR ? { r: rBR, to: [x + w - rBR, y + h] } : null },
    { from: [x + w - rBR, y + h], to: [x + rBL, y + h], d: [-1, 0], o: [0, 1], list: feats.bottom, axis: 0, asc: false, corner: rBL ? { r: rBL, to: [x, y + h - rBL] } : null },
    { from: [x, y + h - rBL], to: [x, y + rTL], d: [0, -1], o: [-1, 0], list: feats.left, axis: 1, asc: false, corner: rTL ? { r: rTL, to: [x + rTL, y] } : null }
  ];
  let dstr = `M${f1(sides[0].from[0])} ${f1(sides[0].from[1])}`;
  const L = (p) => { dstr += `L${f1(p[0])} ${f1(p[1])}`; };
  for (const sd of sides) {
    const list = [...sd.list].sort((a, b) => (sd.asc ? a.at - b.at : b.at - a.at));
    for (const ft of list) {
      const c = sd.axis === 0 ? [ft.at, sd.from[1]] : [sd.from[0], ft.at];
      const kc = knobCurves(c, sd.d, sd.o, ft.out ? 1 : -1, k);
      L(kc.start);
      for (const cv of kc.curves) dstr += `C${cv.map((p) => `${f1(p[0])} ${f1(p[1])}`).join(' ')}`;
    }
    L(sd.to);
    if (sd.corner) dstr += `A${sd.corner.r} ${sd.corner.r} 0 0 1 ${f1(sd.corner.to[0])} ${f1(sd.corner.to[1])}`;
  }
  return dstr + 'Z';
}

function draw(ul) {
  const items = visible(ul);
  const W = ul.clientWidth;
  if (!W || !items.length) return;
  const k = knob(W);
  const M = Math.ceil(depthOf(k) + 4);
  const R = W < 560 ? 14 : 18;
  const tiles = items.map((li, i) => ({ li, key: keyOf(li, i), x: li.offsetLeft, y: li.offsetTop, w: li.offsetWidth, h: li.offsetHeight }));
  const right = Math.max(...tiles.map((t) => t.x + t.w));
  const bottom = Math.max(...tiles.map((t) => t.y + t.h));
  const near = (a, b) => Math.abs(a - b) < 1.5;
  const feats = new Map(tiles.map((t) => [t, { top: [], right: [], bottom: [], left: [] }]));
  const minLen = k.U + 24;
  // shared edges: a beside b (a's right on b's left) or a above b
  for (const a of tiles) {
    for (const b of tiles) {
      if (a === b) continue;
      const pair = (lo, hi) => {
        const len = hi - lo;
        if (len < minLen) return null;
        const hsh = hash(a.key + '|' + b.key);
        const jitter = (((hsh >> 3) % 21) - 10) / 100 * len;  // up to a tenth either way
        const pad = k.U / 2 + 10;
        const at = Math.min(hi - pad, Math.max(lo + pad, (lo + hi) / 2 + jitter));
        return { at, out: (hsh & 1) === 1 };
      };
      if (near(a.x + a.w, b.x)) {
        const p = pair(Math.max(a.y, b.y), Math.min(a.y + a.h, b.y + b.h));
        if (p) { feats.get(a).right.push({ at: p.at, out: p.out }); feats.get(b).left.push({ at: p.at, out: !p.out }); }
      }
      if (near(a.y + a.h, b.y)) {
        const p = pair(Math.max(a.x, b.x), Math.min(a.x + a.w, b.x + b.w));
        if (p) { feats.get(a).bottom.push({ at: p.at, out: p.out }); feats.get(b).top.push({ at: p.at, out: !p.out }); }
      }
    }
  }
  for (const t of tiles) {
    t.round = {
      tl: near(t.x, 0) && near(t.y, 0), tr: near(t.x + t.w, right) && near(t.y, 0),
      br: near(t.x + t.w, right) && near(t.y + t.h, bottom), bl: near(t.x, 0) && near(t.y + t.h, bottom)
    };
    let svg = t.li.querySelector(':scope > svg.pz-shape');
    if (!svg) {
      svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('class', 'pz-shape');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      svg.appendChild(document.createElementNS(NS, 'path'));
      t.li.prepend(svg);
    }
    const sw = t.w + 2 * M, sh = t.h + 2 * M;
    svg.setAttribute('width', sw); svg.setAttribute('height', sh);
    svg.setAttribute('viewBox', `${t.x - M} ${t.y - M} ${sw} ${sh}`);
    svg.style.left = `${-M}px`; svg.style.top = `${-M}px`;
    svg.firstChild.setAttribute('d', pathFor(t, feats.get(t), R, k));
    // where it flies in from as the board builds
    const hh = hash(t.key);
    t.li.style.setProperty('--pz-dx', `${((hh % 17) - 8) * 9}px`);
    t.li.style.setProperty('--pz-dy', `${(((hh >> 5) % 9) + 6) * 6}px`);
    t.li.style.setProperty('--pz-rot', `${(((hh >> 9) % 15) - 7) * 1.6}deg`);
  }
  ul.style.setProperty('--pz-r', `${R}px`);
  items.forEach(fitPics);
}

// ---------- pictures that fit their frames ----------
// A piece's frame can be wider or taller than its picture (a large piece's frame grows to the height its
// neighbours set). Where filling the frame would crop more than a tenth of the picture, the whole picture
// is shown instead, on a mat the colour of the picture's own edges, so it looks like the picture's own
// paper rather than a band.
const mats = new Map();
function matOf(img) {
  const src = img.currentSrc || img.src;
  if (mats.has(src)) return mats.get(src);
  let mat = '';
  try {
    const n = 24, c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, n, n);
    const px = g.getImageData(0, 0, n, n).data;
    const ring = [];
    for (let i = 0; i < n; i++) for (const [x, y] of [[i, 0], [i, n - 1], [0, i], [n - 1, i]]) ring.push((y * n + x) * 4);
    const avg = [0, 1, 2].map((ch) => ring.reduce((s, o) => s + px[o + ch], 0) / ring.length);
    const spread = Math.sqrt(ring.reduce((s, o) => s + [0, 1, 2].reduce((q, ch) => q + (px[o + ch] - avg[ch]) ** 2, 0), 0) / ring.length / 3);
    // a busy edge (a photo running off the frame) has no single colour: the plain mat then
    if (spread < 34) mat = `rgb(${avg.map(Math.round).join(',')})`;
  } catch { /* a picture from elsewhere can't be read: the plain mat */ }
  mats.set(src, mat);
  return mat;
}
function fitPic(pic, img) {
  if (!img.naturalWidth || !pic.clientHeight) return;
  const box = pic.clientWidth / pic.clientHeight, nat = img.naturalWidth / img.naturalHeight;
  const fit = 1 - Math.min(box / nat, nat / box) > 0.1;
  pic.classList.toggle('pz-fit', fit);
  if (fit) { const m = matOf(img); if (m) pic.style.setProperty('--pz-mat', m); else pic.style.removeProperty('--pz-mat'); }
}
function fitPics(li) {
  const pic = li.querySelector('.wc-pic');
  const img = pic && pic.querySelector(':scope > img');
  if (!img) return;
  if (img.complete && img.naturalWidth) fitPic(pic, img);
  else if (!img.dataset.pzWait) { img.dataset.pzWait = '1'; img.addEventListener('load', () => fitPic(pic, img), { once: true }); }
}

function colsFor(w) { return w >= 840 ? 12 : w >= 560 ? 4 : 2; }

export function puzzle(ul, opts = {}) {
  if (!ul || ul.dataset.pz) return;
  ul.dataset.pz = '1';
  ul.classList.add('pz');
  boards.add(ul);
  let raf = 0, again = true;
  const run = () => {
    raf = 0;
    const w = ul.clientWidth;
    if (!w) return;
    if (opts.sizes && again) layout(ul, colsFor(w));
    again = false;
    draw(ul);
  };
  const soon = (relayout) => { if (relayout) again = true; if (!raf) raf = requestAnimationFrame(run); };
  let lastCols = 0;
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(() => {
      const c = colsFor(ul.clientWidth);
      soon(c !== lastCols);
      lastCols = c;
    });
    ro.observe(ul);
    [...ul.children].forEach((li) => ro.observe(li));
    // pieces added later (none today) are watched too
    new MutationObserver((recs) => {
      let re = false;
      for (const m of recs) {
        if (m.type === 'childList') { re = true; m.addedNodes.forEach((n) => n.nodeType === 1 && ro.observe(n)); }
        else if (m.attributeName === 'hidden') re = true;
      }
      if (re) soon(true);
    }).observe(ul, { childList: true, subtree: false, attributes: true, attributeFilter: ['hidden'], attributeOldValue: false });
    // the hidden attribute is set on the pieces themselves
    [...ul.children].forEach((li) => new MutationObserver(() => soon(true)).observe(li, { attributes: true, attributeFilter: ['hidden'] }));
  } else {
    addEventListener('resize', () => soon(true));
  }
  soon(true);
}
