// Open source and writing (Shell1), and the LinkedIn box that keeps falling down the page.
//   The section: the projects whose code is public on GitHub (a link to github.com/ghanemja in
//   data/projects.json; site.json open.first leads, the rest follow in projects.json order), and
//   the LinkedIn posts in site.json writing.posts, as cards that open on LinkedIn. While that list
//   is empty, one card links to all of her posts there.
//   The box (site.json linkedin): one fixed element on the right, a round button on phones. When the
//   page scrolls it is carried along, then gravity drops it back to its place with a small bounce.
//   Only its transform changes each frame; under reduced motion it sits still.
import { D, proj, cluster, clusterOf, stageOf, stageLabel } from './data.js';
import { esc, plain, scrollToEl } from './util.js';

const GH = /^https?:\/\/(www\.)?github\.com\/ghanemja\//i;
const newTab = '<span class="sr-only"> (opens in a new tab)</span>';

// The LinkedIn mark, drawn here: a rounded square in LinkedIn blue with a white "in".
export const inLogo = (size = 28, cls = 'in-logo') => `<svg class="${cls}" viewBox="0 0 34 34" width="${size}" height="${size}" aria-hidden="true" focusable="false"><rect width="34" height="34" rx="7" fill="#0A66C2"/><circle cx="9.7" cy="9.6" r="2.5" fill="#fff"/><rect x="7.6" y="13.6" width="4.2" height="13.4" rx=".4" fill="#fff"/><path fill="#fff" d="M14.6 13.6h4v1.9c.8-1.4 2.5-2.3 4.4-2.3 3.6 0 4.9 2.2 4.9 5.6V27h-4.2v-7.4c0-1.8-.5-3-2.3-3-1.9 0-2.8 1.3-2.8 3.1V27h-4z"/></svg>`;

const RIC = {
  code: '<path d="M6.6 6 2.8 10l3.8 4M13.4 6l3.8 4-3.8 4M11.4 4.2 8.6 15.8"/>',
  pen: '<path d="M3.6 16.4 4.8 12 13 3.8a1.7 1.7 0 0 1 2.4 0l.8.8a1.7 1.7 0 0 1 0 2.4L8 15.2z"/><path d="M11.6 5.2l3.2 3.2"/>'
};
const ric = (k) => `<svg class="os-ric" viewBox="0 0 20 20" aria-hidden="true" focusable="false">${RIC[k]}</svg>`;

export const codeLinks = (p) => (p.links || []).filter((l) => GH.test(l.url));

export function openProjects() {
  const first = (D.site.open.first || []).map(proj).filter(Boolean);
  return [...first, ...D.projects.filter((p) => !first.includes(p))].filter((p) => codeLinks(p).length);
}

// One line in the project's own words: its hook in shelves.json, or the first sentence of its summary.
function hookOf(p) {
  const h = D.shelves.hooks[p.id];
  if (h) return h;
  return plain(p.summary).split(/(?<=[.!?])\s+/)[0].replace(/[.]$/, '');
}

function item(p, i, O) {
  const c = cluster(clusterOf(p.id));
  const st = stageOf(p);
  const tag = st === 'folded' ? '' : `<span class="os-tag">${esc(stageLabel(st))}</span>`;
  const links = codeLinks(p).map((l) => `<a class="os-code" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}<span aria-hidden="true">↗</span><span class="sr-only">, ${esc(p.title)} on GitHub (opens in a new tab)</span></a>`).join('');
  const cls = `os-item${i >= O.show ? ' os-extra' : ''}${i >= O.showPhone ? ' os-extra-phone' : ''}`;
  return `<li class="${cls}" style="--c:${c.color};--i:${Math.min(i, O.show)};--k:${Math.max(0, i - O.show)}">
          <span class="os-dot" title="${esc(c.label)}" aria-hidden="true"></span>
          <span class="os-head"><a class="os-name" href="#/p/${esc(p.id)}">${esc(p.title)}</a>${tag}</span>
          <span class="os-sum">${esc(hookOf(p))}</span>
          <span class="os-links">${links}</span>
        </li>`;
}

function writing() {
  const W = D.site.writing;
  const A = W.all;
  const posts = (W.posts || []).filter((p) => p && p.title && p.url);
  let body;
  if (posts.length) {
    const cards = posts.map((p, i) => `
        <li style="--i:${i}"><a class="wr-post" href="${esc(p.url)}" target="_blank" rel="noopener">
          <span class="wr-meta">${inLogo(15)}<span>LinkedIn${p.date ? ` · ${esc(p.date)}` : ''}</span></span>
          <span class="wr-title">${esc(p.title)}</span>
          ${p.blurb ? `<span class="wr-blurb">${esc(p.blurb)}</span>` : ''}
          <span class="wr-go">${esc(W.read)} <span aria-hidden="true">↗</span></span>${newTab}</a></li>`).join('');
    body = `<ul class="wr-list">${cards}</ul>
        <a class="wr-all" href="${esc(A.url)}" target="_blank" rel="noopener">${esc(A.more)} <span aria-hidden="true">↗</span>${newTab}</a>`;
  } else {
    body = `<a class="wr-post wr-empty" href="${esc(A.url)}" target="_blank" rel="noopener">
          ${inLogo(44)}
          <span class="wr-main"><span class="wr-title">${esc(A.title)}</span><span class="wr-blurb">${esc(A.text)}</span></span>
          <span class="wr-go">${esc(A.label)} <span aria-hidden="true">↗</span></span>${newTab}</a>`;
  }
  const L = D.site.linkedin;
  if (L && L.url) body += `
        <a class="wr-all" href="${esc(L.url)}" target="_blank" rel="noopener">${esc(L.label)} ${esc(L.sub)} <span aria-hidden="true">↗</span>${newTab}</a>`;
  return `
      <div class="os-card wr-card" id="open-writing" style="--o:1">
        <div class="os-top"><h3 class="os-h"><span class="os-ic">${ric('pen')}</span>${esc(W.title)}${posts.length ? ` <span class="os-n">${posts.length}</span>` : ''}</h3></div>
        ${body}
      </div>`;
}

// The section's markup; home.js passes in its shared helpers (eyebrow, the brush stroke, a cloud).
export function socialHTML({ eyebrow, sketch, cloud }) {
  const O = D.site.open;
  const ps = openProjects();
  const n = ps.length;
  const gh = (D.src.contact || []).find((c) => /github\.com/.test(c.url));
  const more = n > O.showPhone ? `<button type="button" class="os-more${n > O.show ? '' : ' os-more-phone'}" aria-expanded="false" aria-controls="os-list" data-os-more><span class="os-m-open">${esc(O.code.all.replace('{n}', n))}</span><span class="os-m-close">${esc(O.code.less)}</span></button>` : '';
  return `
  <section id="open" class="sec sky-1" data-key="open" data-build="open" aria-labelledby="open-title">
    ${cloud('ink-puff-blue.webp', 'right:-2%;top:96px;width:clamp(110px,13vw,190px);opacity:.85', 'cloud-side')}
    <div class="wrap">
      <header class="sec-head">
        ${eyebrow('open', O.eyebrow)}
        <h2 id="open-title" class="h2">${esc(O.title)}</h2>
        ${sketch()}
        <p class="lead">${esc(O.lead)}</p>
      </header>
      <div class="os-grid">
      <div class="os-card" id="open-source" style="--o:0">
        <div class="os-top">
          <h3 class="os-h"><span class="os-ic">${ric('code')}</span>${esc(O.code.title)} <span class="os-n"><span class="count" data-to="${n}">${n}</span></span></h3>
          ${gh ? `<a class="os-gh" href="${esc(gh.url)}" target="_blank" rel="noopener">${esc(gh.label)} <span aria-hidden="true">↗</span>${newTab}</a>` : ''}
        </div>
        <ul class="os-list" id="os-list">
        ${ps.map((p, i) => item(p, i, O)).join('')}
        </ul>
        ${more}
      </div>${writing()}
      </div>
    </div>
  </section>`;
}

// Palette results for this section: its two parts by name, and each post by its words.
const OPEN_WORDS = ['open', 'source', 'opensource', 'github', 'code', 'repo', 'repos', 'repository', 'repositories'];
const WRITE_WORDS = ['writing', 'write', 'posts', 'post', 'blog', 'blogs', 'linkedin', 'articles'];
const asks = (q, words) => q.length >= 3 && words.some((w) => w.startsWith(q) || q.startsWith(w));
export function socialResults(q, nav) {
  const out = [];
  if (!D.site.open) return out;
  const n = openProjects().length;
  if (asks(q, OPEN_WORDS) || 'open source'.startsWith(q)) out.push({ group: 'Go to', ic: 'shell', label: `${D.site.open.code.title}: ${n} projects with public code`, meta: 'github.com', run: () => nav.target('open-source') });
  const W = D.site.writing;
  if (asks(q, WRITE_WORDS)) out.push({ group: 'Go to', ic: 'quote', label: W.all.title, meta: 'LinkedIn', run: () => nav.target('open-writing') });
  (W.posts || []).forEach((p) => {
    if (p && p.title && p.url && `${p.title} ${p.blurb || ''} ${p.date || ''}`.toLowerCase().includes(q)) out.push({ group: W.title, ic: 'quote', label: p.title, sub: p.blurb || '', meta: p.date || 'LinkedIn', url: p.url });
  });
  return out;
}

export function initSocial() {
  const btn = document.querySelector('[data-os-more]');
  if (btn) {
    btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      document.getElementById('os-list').classList.toggle('all', open);
      // folding the list back up: keep the button in view
      if (!open) { const r = btn.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) scrollToEl(btn, { block: 'center' }); }
    });
  }
  initBox();
}

// ---------- the LinkedIn box ----------
const KEY = 'janelle.linkedin.hidden';
const wasHidden = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch (e) { return false; } };
const keepHidden = () => { try { sessionStorage.setItem(KEY, '1'); } catch (e) { /* storage unavailable */ } };

const G = 2600;          // gravity, px/s²
const BOUNCE = 0.36;     // how much of its speed survives each landing

function initBox() {
  const L = D.site.linkedin;
  if (!L || !L.url || wasHidden()) return;
  const box = document.createElement('aside');
  box.className = 'li-box';
  box.setAttribute('aria-label', 'LinkedIn');
  box.innerHTML = `<a class="li-link" href="${esc(L.url)}" target="_blank" rel="noopener">${inLogo(30, 'in-logo li-logo')}<span class="li-text"><span class="li-label">${esc(L.label)}</span><span class="li-sub"> ${esc(L.sub)}</span></span>${newTab}</a>` +
    `<button type="button" class="li-x" aria-label="${esc(L.hide)}"><span aria-hidden="true">×</span></button>`;
  document.body.appendChild(box);

  let y = 0, v = 0, squash = 0, last = scrollY, raf = 0, t0 = 0;
  let shown = false, footer = false, gone = false, lift = 300;
  // On phones the round button sits over the ends of text lines, so it tucks away while the reader
  // scrolls down and comes back when they scroll up (24px or more); the falling is for wider screens.
  let tucked = false, upBy = 0, dirY = scrollY;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  const phoneMQ = window.matchMedia('(max-width: 999px)');
  const still = () => calm.matches;
  const off = new AbortController();   // drops the listeners once the box is dismissed

  // How high the page can carry it: never above the top bar, and at most part of the screen.
  const measure = () => {
    const phone = phoneMQ.matches;
    const bottom = parseFloat(getComputedStyle(box).bottom) || 24;
    const rest = innerHeight - bottom - box.offsetHeight;
    lift = Math.max(0, Math.min(innerHeight * (phone ? 0.3 : 0.4), rest - (phone ? 72 : 66)));
  };

  const paint = () => {
    const stretch = v > 0 ? Math.min(0.04, v / 40000) : 0;
    const sx = 1 + squash * 0.6 - stretch * 0.5, sy = 1 - squash + stretch;
    box.style.transform = y === 0 && sx === 1 && sy === 1 ? '' : `translate3d(0, ${y.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  };

  const step = (now) => {
    raf = 0;
    const dt = t0 ? Math.min(0.05, (now - t0) / 1000) : 1 / 60;   // a slow frame or a hidden tab never makes it jump
    t0 = now;
    const sy = scrollY, d = sy - last;
    last = sy;
    y -= d;                               // carried along with the page
    v += G * dt;                          // then gravity takes it back down
    y += v * dt;
    if (y < -lift) { y = -lift; if (v < 0) v = 0; }
    if (y >= 0) {                         // it lands where it rests, and bounces a little
      if (v > 140) { squash = Math.min(0.09, v / 15000); v = -v * BOUNCE; } else v = 0;
      y = 0;
    }
    squash *= Math.exp(-dt * 14);
    if (squash < 0.002) squash = 0;
    paint();
    if (shown && (y < 0 || v !== 0 || squash > 0 || d !== 0)) raf = requestAnimationFrame(step);
    else { t0 = 0; if (!shown) return; y = 0; v = 0; squash = 0; paint(); }
  };
  const kick = () => { if (!raf && shown && !still()) raf = requestAnimationFrame(step); };

  // Shown once the reader is past the first screen, and out of the way at the footer, whose
  // buttons include LinkedIn. Dialogs, the tour, the drawer and sheets hide it in CSS.
  const want = () => !gone && scrollY > innerHeight * 0.55 && !footer;
  const sync = () => {
    const w = want();
    if (w === shown) return;
    shown = w;
    box.classList.toggle('on', w);
    if (w && !still() && !phoneMQ.matches) { y = -Math.min(lift, innerHeight * 0.16); v = 0; squash = 0; last = scrollY; paint(); kick(); }   // it drops in
    if (!w && raf) { cancelAnimationFrame(raf); raf = 0; t0 = 0; }
  };

  measure();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  const tuck = () => {
    const d = scrollY - dirY;
    dirY = scrollY;
    let t = tucked;
    if (!phoneMQ.matches) t = false;
    else if (d > 2) { t = true; upBy = 0; } else if (d < 0) { upBy -= d; if (upBy >= 24) t = false; }
    if (t !== tucked) { tucked = t; box.classList.toggle('li-tuck', t); }
  };
  window.addEventListener('scroll', () => { sync(); tuck(); if (shown && !still() && !phoneMQ.matches) kick(); else last = scrollY; }, { passive: true, signal: off.signal });
  let rt = 0;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { measure(); sync(); }, 120); }, { signal: off.signal });
  const foot = document.querySelector('#notes .foot-links');
  const io = foot && 'IntersectionObserver' in window ? new IntersectionObserver((es) => { footer = es.some((e) => e.isIntersecting); sync(); }) : null;
  if (io) io.observe(foot);
  box.querySelector('.li-x').addEventListener('click', () => {
    gone = true;
    keepHidden();
    off.abort();
    if (io) io.disconnect();
    const hadFocus = box.contains(document.activeElement);
    sync();
    if (hadFocus) { const m = document.getElementById('main'); if (m) m.focus({ preventScroll: true }); }
    setTimeout(() => box.remove(), 400);
  });
  sync();
}
