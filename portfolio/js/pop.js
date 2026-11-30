// The balloon pop, shared by the hero (js/hero-ink.js) and the project pages (js/project.js).
// burst(): foil scraps, a ring of ink strokes and a small "pop!" (styles in css/hero-ink.css .ih-pop).
// alphaAt(): how opaque an image is at a point, so a click only counts on a balloon's real shape.
// wirePageBalloons(): the two glass balloons that hold up a project page's picture. Click one and it
// pops; the picture swings down on that side, hanging from the other, and a new balloon floats up from
// behind the picture's top edge, takes the weight and levels it again.
import { reducedMotion } from './util.js';

const NS = 'http://www.w3.org/2000/svg';
const TAU = Math.PI * 2;
const S = Math.sin;
const f1 = (v) => (Math.round(v * 10) / 10).toString();

const masks = new Map();
export function alphaAt(img, u, v) {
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

// Where a viewport point falls on an element's own, untransformed box (its transform undone), or null.
export function localPoint(el, cx, cy) {
  const par = el.offsetParent;
  if (!par) return null;
  const st = getComputedStyle(el), pr = par.getBoundingClientRect();
  const [ox, oy] = st.transformOrigin.split(' ').map(parseFloat);
  const m = st.transform && st.transform !== 'none' ? new DOMMatrix(st.transform) : new DOMMatrix();
  const p = m.inverse().transformPoint(new DOMPoint(cx - pr.left - par.clientLeft - el.offsetLeft - ox, cy - pr.top - par.clientTop - el.offsetTop - oy));
  return { x: p.x + ox, y: p.y + oy, w: el.offsetWidth, h: el.offsetHeight };
}

// x, y are relative to host, which must be positioned
export function burst(host, x, y, kind = '') {
  const el = document.createElementNS(NS, 'svg');
  el.setAttribute('class', `ih-pop${kind ? ` ${kind}` : ''}`);
  el.setAttribute('width', '1'); el.setAttribute('height', '1');
  el.style.left = `${x}px`; el.style.top = `${y}px`;
  let g = '';
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU + 0.2 * S(k * 7.3), r0 = 16 + 6 * S(k * 3.1), r1 = r0 + 14 + 8 * S(k * 5.7);
    g += `<line class="ih-pop-ray" x1="${f1(Math.cos(a) * r0)}" y1="${f1(Math.sin(a) * r0)}" x2="${f1(Math.cos(a) * r1)}" y2="${f1(Math.sin(a) * r1)}"/>`;
  }
  for (let k = 0; k < 10; k++) {
    const s = 4 + (k % 3) * 2;
    g += `<path class="ih-pop-scrap" d="M${-s} ${-s * 0.6}L${s} ${-s * 0.9}L${s * 0.8} ${s * 0.7}L${-s * 0.9} ${s * 0.5}Z"/>`;
  }
  g += `<text class="ih-pop-word" x="0" y="-34" text-anchor="middle">pop!</text>`;
  el.innerHTML = g;
  host.appendChild(el);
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

// ---------- a project page's two balloons ----------
const POP_GAP = 420, RISE_MS = 1700;
const TILT = 3.2;                 // degrees the picture swings down when one balloon is gone
const ENVELOPE = 0.4;             // the balloon itself is the top 40% of its image; below is the string

export function wirePageBalloons(fig) {
  if (!fig) return;
  const host = fig.closest('.pp') || fig;
  const spans = [...fig.querySelectorAll('.balloon')];
  if (spans.length !== 2) return;
  const held = [true, true], busy = [false, false];
  let th = 0, vth = 0, dy = 0, vdy = 0, raf = 0, last = 0;

  // hanging from one balloon, the picture turns about that balloon's knot (5% or 95% across its top);
  // with both gone it sinks a little, level
  const target = () => {
    if (held[0] && held[1]) return [0, 0];
    if (!held[0] && !held[1]) return [0, 26];
    const t = held[0] ? TILT : -TILT;
    return [t, 0.45 * fig.offsetWidth * Math.sin((TILT * Math.PI) / 180)];
  };
  const apply = () => {
    const rest = Math.abs(th) < 0.004 && Math.abs(dy) < 0.05;
    fig.style.transform = rest ? '' : `translateY(${dy.toFixed(2)}px) rotate(${th.toFixed(3)}deg)`;
    // the balloons stay upright: each turns back about its own knot
    for (const s of spans) s.style.transform = rest ? '' : `rotate(${(-th).toFixed(3)}deg)`;
  };
  const step = (t) => {
    raf = 0;
    if (!fig.isConnected) return;
    const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
    const [tt, ty] = target();
    vth += (70 * (tt - th) - 7 * vth) * dt; th += vth * dt;     // a soft, slightly bouncy swing
    vdy += (70 * (ty - dy) - 7 * vdy) * dt; dy += vdy * dt;
    const done = Math.abs(tt - th) < 0.004 && Math.abs(vth) < 0.01 && Math.abs(ty - dy) < 0.05 && Math.abs(vdy) < 0.05;
    if (done) { th = tt; dy = ty; vth = vdy = 0; }
    apply();
    if (!done) raf = requestAnimationFrame(step);
  };
  const kick = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } };

  const onBalloon = (i, cx, cy) => {
    if (busy[i]) return false;
    const img = spans[i].querySelector('img');
    const r = img.getBoundingClientRect();
    const u = (cx - r.left) / r.width, v = (cy - r.top) / r.height;
    return u >= 0 && u <= 1 && v >= 0 && v <= ENVELOPE && alphaAt(img, u, v) >= 60;
  };

  const pop = (i, cx, cy) => {
    const calm = reducedMotion();                // reduced motion: a quiet fade out and back, no swing
    const span = spans[i], img = span.querySelector('img');
    busy[i] = true;
    span.style.cursor = '';
    img.getAnimations().forEach((a) => a.cancel());
    if (calm) {
      img.animate([{ opacity: 1 }, { opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration: POP_GAP + 300, easing: 'ease-out' })
        .onfinish = () => { busy[i] = false; };
      return;
    }
    const hr = host.getBoundingClientRect();
    burst(host, cx - hr.left, cy - hr.top, 'glass');
    held[i] = false;
    kick();
    img.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.14)', opacity: 1, offset: 0.55 }, { transform: 'scale(1.3)', opacity: 0 }],
      { duration: 150, easing: 'ease-out', fill: 'forwards' });
    setTimeout(() => {
      if (!fig.isConnected) return;
      img.getAnimations().forEach((a) => a.cancel());
      // the new one starts just under the picture's top edge (the balloon's box clips it there) and floats up
      const rise = img.animate([{ transform: `translateY(${span.offsetHeight + 4}px)` }, { transform: 'translateY(0)' }],
        { duration: RISE_MS, easing: 'cubic-bezier(.22, .7, .3, 1)' });
      setTimeout(() => { held[i] = true; kick(); }, RISE_MS * 0.55);   // it takes the weight and the picture levels
      rise.onfinish = () => { busy[i] = false; };
    }, POP_GAP);
  };

  spans.forEach((span, i) => {
    span.addEventListener('click', (e) => {
      if (!onBalloon(i, e.clientX, e.clientY)) return;
      e.preventDefault();
      pop(i, e.clientX, e.clientY);
    });
    span.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const on = onBalloon(i, e.clientX, e.clientY);
      if (on !== (span.style.cursor === 'pointer')) span.style.cursor = on ? 'pointer' : '';
    }, { passive: true });
    span.addEventListener('pointerleave', () => { span.style.cursor = ''; });
  });
}
