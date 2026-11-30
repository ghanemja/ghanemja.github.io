// Ink hero motion: wind, balloons weaving in front of and behind the glass bar, mouse bumps,
// and the cloud-bank transition into the three pillars. One step(dt) for physics, one render(t, p) for the scroll.
(() => {
const D = window.DATA, $ = id => document.getElementById(id);
const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const eo = t => 1 - Math.pow(1 - t, 3), ei = t => t * t * t, ein = t => t * t;
const S = Math.sin, TAU = Math.PI * 2;
const back = $('back'), front = $('front');

// ---------- bodies
const bodies = [];
D.letters.forEach((l, i) => bodies.push({ kind: 'L', i, el: $('L' + i), box: l.box, tx: l.tx, ty: l.ty, bias: l.front ? .45 : -.45,
  r: .36 * Math.min(l.box[2], l.box[3]), k: 3.4, wind: .8, ax: 14, ay: 7, dip: 20, zper: 15 + i * 1.9, ph: i * 1.31 }));
D.objs.forEach((o, n) => bodies.push({ kind: 'O', i: n, el: $('O' + n), box: o.box, tx: o.tx, ty: o.ty, li: o.li, bias: 0, heavy: o.heavy,
  r: .42 * Math.min(o.box[2], o.box[3]), k: o.heavy ? 4.2 : 2.4, wind: o.heavy ? .3 : 1.25, ax: o.heavy ? 8 : 28, ay: o.heavy ? 5 : 16,
  dip: o.heavy ? 0 : -58, zper: 13 + n * 2.3, ph: 2 + n * 1.7 }));
bodies.forEach(b => { b.cx = b.box[0] + b.box[2] / 2; b.cy = b.box[1] + b.box[3] / 2; b.x = 0; b.y = 0; b.vx = 0; b.vy = 0; b.a = 0; b.va = 0; b.layer = null; b.z = 0; });
const letters = bodies.filter(b => b.kind === 'L');
bodies.filter(b => b.kind === 'O').forEach(o => { const l = letters[o.li]; o.rest = Math.hypot(o.tx - l.tx, o.ty - l.ty); });
// rest overlaps, so neighbours that already touch at rest are not pushed apart forever
const pairs = [];
for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
  const a = bodies[i], b = bodies[j]; pairs.push([a, b, Math.max(0, a.r + b.r - Math.hypot(a.cx - b.cx, a.cy - b.cy))]); }

function wind(t, x, y) {
  return [19 * (S(t * .45 + y * .006) + .7 * S(t * 1.1 + x * .004 + 1.3)) + 6, 10 * S(t * .7 + x * .005 + 2.1) + 5 * S(t * 1.7 + y * .01)];
}
const mouse = { x: -999, y: -999, vx: 0, vy: 0, on: false, px: null, py: null };

function step(dt, t) {
  const sub = Math.max(1, Math.ceil(dt / (1 / 60))), h = dt / sub;
  for (let s = 0; s < sub; s++) {
    const tt = t - dt + (s + 1) * h;
    bodies.forEach(b => {
      b.z = cl(S(tt * TAU / b.zper + b.ph) + b.bias, -1, 1);
      const tgx = b.ax * S(tt * TAU / (b.zper * .55) + b.ph * 2), tgy = b.ay * S(tt * TAU / (b.zper * .4) + b.ph) + (b.z < 0 ? b.dip * -b.z : 0);
      const [wx, wy] = wind(tt, b.cx + b.x, b.cy + b.y);
      b.fx = -b.k * (b.x - tgx) - 1.5 * b.vx + wx * b.wind;
      b.fy = -b.k * (b.y - tgy) - 1.5 * b.vy + wy * b.wind;
      if (mouse.on) {
        const dx = b.cx + b.x - mouse.x, dy = b.cy + b.y - mouse.y, d = Math.hypot(dx, dy) || 1, R = b.r + 55;
        if (d < R) { const f = 1 - d / R, sp = Math.min(1600, Math.hypot(mouse.vx, mouse.vy)) / (Math.hypot(mouse.vx, mouse.vy) || 1);
          b.fx += (dx / d) * 1100 * f + mouse.vx * sp * 2.6 * f; b.fy += (dy / d) * 1100 * f + mouse.vy * sp * 2.6 * f;
          b.va += mouse.vx * sp * .0025 * f * (b.heavy ? .3 : 1); }
      }
    });
    // collisions between balloons at the same depth; different depths pass in front of / behind each other
    pairs.forEach(([a, b, o0]) => {
      if ((a.z > 0) !== (b.z > 0)) return;
      const dx = (b.cx + b.x) - (a.cx + a.x), dy = (b.cy + b.y) - (a.cy + a.y), d = Math.hypot(dx, dy) || 1, ov = a.r + b.r - d - o0;
      if (ov > 0) { const f = 70 * ov; a.fx -= dx / d * f; a.fy -= dy / d * f; b.fx += dx / d * f; b.fy += dy / d * f; }
    });
    // each hobby balloon's string to its letter: slack until stretched, then it tugs both
    bodies.forEach(o => { if (o.kind !== 'O') return; const l = letters[o.li];
      const dx = (o.tx + o.x) - (l.tx + l.x), dy = (o.ty + o.y) - (l.ty + l.y), d = Math.hypot(dx, dy) || 1, ex = d - o.rest * 1.03;
      if (ex > 0) { const f = 40 * ex; o.fx -= dx / d * f; o.fy -= dy / d * f; l.fx += dx / d * f * .35; l.fy += dy / d * f * .35; } });
    bodies.forEach(b => {
      b.vx += b.fx * h; b.vy += b.fy * h; b.x = cl(b.x + b.vx * h, -140, 140); b.y = cl(b.y + b.vy * h, -120, 120);
      const ta = cl(b.vx * .045, -9, 9); b.va += (-6 * (b.a - ta) - 2.6 * b.va) * h; b.a += b.va * h;
    });
  }
}

function paint(t) {
  bodies.forEach(b => {
    const want = b.z > .12 ? 'front' : b.z < -.12 ? 'back' : (b.layer || (b.z >= 0 ? 'front' : 'back'));
    if (want !== b.layer) { (want === 'front' ? front : back).appendChild(b.el); b.layer = want; }
    b.el.style.zIndex = String(100 + Math.round(b.z * 90));
    b.el.style.transform = `translate(${b.x.toFixed(2)}px,${b.y.toFixed(2)}px) rotate(${b.a.toFixed(2)}deg) scale(${(1 + .035 * b.z).toFixed(4)})`;
  });
  let str = '';
  bodies.forEach(o => { if (o.kind !== 'O') return; const l = letters[o.li];
    const x1 = l.tx + l.x, y1 = l.ty + l.y, x2 = o.tx + o.x, y2 = o.ty + o.y, [wx] = wind(t, (x1 + x2) / 2, (y1 + y2) / 2);
    str += `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} Q${((x1 + x2) / 2 + 4 + wx * .12).toFixed(1)} ${((y1 + y2) / 2).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}"/>`; });
  $('lstr').innerHTML = str;
  // plants lean with the wind, and away from the cursor when it brushes the bar
  D.plants.forEach((q, j) => {
    const gx = D.bar[0] + q.x, gy = D.bar[1] + q.y, [wx] = wind(t, gx, gy);
    let a = S(t * TAU / q.per + q.ph) * q.amp * .6 + wx * .08;
    if (mouse.on) { const dx = gx - mouse.x, dy = gy - 40 - mouse.y; if (Math.abs(dx) < 70 && Math.abs(dy) < 80) a += Math.sign(dx || 1) * 14 * (1 - Math.abs(dx) / 70); }
    $('P' + j).setAttribute('transform', `rotate(${a.toFixed(2)} ${q.x} ${q.y})`);
  });
  const drift = (pre, arr) => arr.forEach(([amp, per], j) => { const e = $(pre + j); if (e) e.style.transform = `translateX(${(S(t * TAU / per + j * 1.7) * amp + t * 3 % 0).toFixed(2)}px)`; });
  drift('A', D.amb1); drift('N', D.near1); drift('B', D.amb2);
}

function render(t, p) {
  const b = ss(.08, .42, p), q = ss(.49, .78, p);
  D.bank.forEach(([side, depth, delay], j) => { const e = $('K' + j);
    const bj = cl((b - delay) / (1 - delay)), qj = cl((q - (1 - depth) * .15) / (1 - (1 - depth) * .15));
    const ty = (1 - eo(bj)) * (1000 + depth * 320) - ein(qj) * (120 + depth * 260) + S(t * .5 + j) * 6;
    const tx = side * ein(qj) * (800 + depth * 560) + S(t * .35 + j * 2.1) * 14;
    e.style.transform = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) scale(${(1 + .06 * depth * bj + .25 * qj * depth).toFixed(3)})`;
    e.style.opacity = (bj <= 0 ? 0 : 1) * (1 - ss(.55, 1, qj)); });
  $('fog').style.opacity = (ss(.28, .4, p) * (1 - ss(.5, .6, p))).toFixed(3);
  const s1 = $('s1'); s1.style.transform = `translateY(${(-ei(b) * 170).toFixed(1)}px)`; s1.style.opacity = (1 - ss(.34, .44, p)).toFixed(3); s1.style.visibility = p > .46 ? 'hidden' : 'visible';
  const s2 = $('s2'); s2.style.opacity = ss(.47, .56, p).toFixed(3); s2.style.transform = `translateY(${((1 - eo(q)) * 150).toFixed(1)}px)`; s2.style.visibility = p < .46 ? 'hidden' : 'visible';
  $('sky2').style.opacity = ss(.42, .56, p).toFixed(3);
  $('t1').style.opacity = (1 - ss(.44, .5, p)).toFixed(3); $('t2').style.opacity = ss(.44, .5, p).toFixed(3);
  [0, 1, 2].forEach(n => { const d = ss(.56 + n * .04, .78 + n * .04, p); $('Q' + n).setAttribute('stroke-dashoffset', (1800 * (1 - d)).toFixed(0));
    const c = ss(.6 + n * .045, .8 + n * .045, p), e = $('C' + (n + 1)); e.style.opacity = c.toFixed(3); e.style.transform = `translateY(${((1 - eo(c)) * 46).toFixed(1)}px)`; });
}

// ---------- drive it
const stage = $('stage'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
function toStage(e) { const r = stage.getBoundingClientRect(), k = r.width / 1440; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; }
function setMouse(x, y, dt) {
  if (x == null) { mouse.on = false; mouse.px = null; return; }
  if (mouse.px != null && dt > 0) { const ivx = (x - mouse.px) / dt, ivy = (y - mouse.py) / dt; mouse.vx = mouse.vx * .5 + ivx * .5; mouse.vy = mouse.vy * .5 + ivy * .5; }
  mouse.x = x; mouse.y = y; mouse.px = x; mouse.py = y; mouse.on = true;
}
window.__frame = (t, p, dt, m) => { if (m) { setMouse(m[0], m[1], dt); const c = $('cur'); c.style.display = 'block'; c.style.transform = `translate(${m[0]}px,${m[1]}px)`; }
  else { setMouse(null); $('cur').style.display = 'none'; } step(dt, t); paint(t); render(t, p); };
const prog = () => { const h = document.documentElement.scrollHeight - innerHeight; return h > 0 ? scrollY / h : 0; };
if (!location.search.includes('rec')) {
  let last = performance.now(), lm = null;
  addEventListener('pointermove', e => { lm = toStage(e); });
  addEventListener('pointerleave', () => { lm = null; });
  document.addEventListener('mouseleave', () => { lm = null; });
  const fit = () => { const k = Math.min(innerWidth / 1440, innerHeight / 900); stage.style.transform = `scale(${k})`; stage.style.left = `${(innerWidth - 1440 * k) / 2}px`; };
  addEventListener('resize', fit); fit();
  const loop = now => { const dt = Math.min(.05, (now - last) / 1000); last = now; const t = now / 1000;
    if (lm) setMouse(lm[0], lm[1], dt); else setMouse(null);
    if (!still) { step(dt, t); paint(t); } else paint(0);
    render(t, prog()); requestAnimationFrame(loop); };
  paint(0); render(0, 0); requestAnimationFrame(loop);
} else { paint(0); render(0, 0); }
})();
