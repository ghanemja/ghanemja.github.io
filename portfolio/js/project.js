// A project page: "<id>.part", opened inside the same workspace.
// Its own sub-features (Overview, What I built, Media, Links and related) build in the tree as you read.
import { D, proj, clusterOf, cluster, featureOf, feature, spriteOf } from './data.js';
import { icon } from './icons.js';
import { esc, md, thumb, mediaStill, TILE_COLORS, reducedMotion } from './util.js';
import { wirePageBalloons } from './pop.js';
import { liveUrl, openLive } from './live.js';
import { screenHTML, wireScreens } from './screens.js';

const newTab = '<span class="sr-only"> (opens in a new tab)</span>';

function titleClass(t) {
  const n = t.length;
  return n <= 8 ? 't-xl' : n <= 14 ? 't-l' : n <= 22 ? 't-m' : 't-s';
}

function tileHTML(p, big = true) {
  const m = p.media || {};
  const [bg, fg] = TILE_COLORS[m.color] || TILE_COLORS.frame;
  const term = Array.isArray(m.term) ? `<pre class="ptile-term" aria-label="${esc(m.sub || 'Code')}"><code>${esc(m.term.join('\n'))}</code></pre>` : '';
  return `<div class="ptile${m.lined ? ' lined' : ''}${big ? '' : ' mini'}" style="--tbg:${bg};--tfg:${fg}">
      <p class="ptile-text${m.size === 'sm' ? ' sm' : ''}">${esc(m.text || p.title)}</p>
      ${m.sub ? `<p class="ptile-sub">${esc(m.sub)}</p>` : ''}
      ${big ? term : ''}
    </div>`;
}

const PLAY = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.2v9.6L12.6 8z"/></svg>';
const PAUSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.2 3h2.6v10H4.2zM9.2 3h2.6v10H9.2z"/></svg>';

// A project's videos are short silent demos: they play like the mini screens (js/screens.js), muted, looping,
// no browser controls, the poster until they play, and a small play / pause button at the bottom left.
function mediaHTML(m, cls = '') {
  const fit = m.fit === 'contain' ? 'contain' : 'cover';
  const ratio = m.w && m.h ? `aspect-ratio:${m.w}/${m.h};` : '';
  if (m.type === 'video') {
    return `<div class="pclip${cls ? ` ${cls}-clip` : ''}" data-clip>
      <video class="${cls}" muted loop playsinline disablepictureinpicture preload="none" poster="${esc(m.poster)}" ${m.w ? `width="${m.w}" height="${m.h}"` : ''} style="${ratio}object-fit:${fit}" aria-label="${esc(m.alt || 'Video')}"><source src="${esc(m.src)}" type="video/mp4"></video>
      <button type="button" class="scr-play" aria-label="Pause the clip">${PAUSE}</button>
    </div>`;
  }
  return `<img class="${cls}" src="${esc(m.src)}" alt="${esc(m.alt || '')}" ${m.w ? `width="${m.w}" height="${m.h}"` : ''} style="${ratio}object-fit:${fit};object-position:${esc(m.pos || '50% 50%')}" loading="lazy" decoding="async">`;
}

// With a screen (js/screens.js) as the main picture, the project's own picture opens the Media section,
// unless it is the screen's poster.
function galleryOf(p) {
  const m = p.media || {};
  const lead = p.screen && (m.type === 'image' || m.type === 'video') && (m.type === 'video' ? m.poster : m.src) !== p.screen.poster ? [m] : [];
  return [...lead, ...(p.gallery || [])];
}

// The small cards under "More in ...": a picture only when it reads at that size (a very wide strip,
// like plc-fpga's ladder rung, cropped to the card is a white box with one line); otherwise the
// project's own word tile, as on the shelves.
function relStill(r) {
  const still = mediaStill(r);
  if (!still || (r.media || {}).type !== 'tile') return still;
  const g = (r.gallery || []).find((x) => (x.type === 'image' ? x.src : x.poster) === still.src);
  return g && g.w && g.h && g.w / g.h > 3 ? null : still;
}
function relTile(r) {
  const m = r.media || {};
  const [bg, fg] = TILE_COLORS[m.color] || TILE_COLORS.frame;
  return `<span class="rel-tile${m.lined ? ' lined' : ''}" style="--tbg:${bg};--tfg:${fg}" aria-hidden="true"><span>${esc(m.text || r.title)}</span></span>`;
}

// Wires the page's clips: each plays only while it is on screen (and the tab is visible), under
// reduced motion it rests on its poster until Play, and the button (or a click on the clip) toggles it.
let clipIO = null;
function syncClip(el) {
  const v = el.querySelector('video');
  if (!v) return;
  const run = el._want && el._seen && !document.hidden && !document.documentElement.classList.contains('lw-open');
  if (run && v.paused) {
    const go = v.play();
    if (go && go.catch) go.catch(() => { el._want = false; labelClip(el); });
  } else if (!run && !v.paused) v.pause();
}
function labelClip(el) {
  const b = el.querySelector('.scr-play');
  b.innerHTML = el._want ? PAUSE : PLAY;
  b.setAttribute('aria-label', el._want ? 'Pause the clip' : 'Play the clip');
  el.classList.toggle('is-paused', !el._want);
}
function wireClips(root) {
  const clips = [...root.querySelectorAll('[data-clip]')];
  if (!clips.length) return;
  if (!clipIO) {
    clipIO = new IntersectionObserver((es) => es.forEach((e) => { e.target._seen = e.isIntersecting; syncClip(e.target); }), { threshold: 0.2 });
    document.addEventListener('visibilitychange', () => document.querySelectorAll('[data-clip]').forEach(syncClip));
  }
  clips.forEach((el) => {
    el._want = !reducedMotion();
    el._seen = false;
    labelClip(el);
    const toggle = (e) => { e.preventDefault(); el._want = !el._want; labelClip(el); syncClip(el); };
    el.querySelector('.scr-play').addEventListener('click', toggle);
    el.querySelector('video').addEventListener('click', toggle);
    clipIO.observe(el);
  });
}

export function partsFor(p) {
  const all = D.site.projectParts;
  const hasMedia = galleryOf(p).length > 0;
  return all.filter((pt) => pt.key !== 'media' || hasMedia);
}

export function renderProject(root, id) {
  const p = proj(id);
  const k = clusterOf(id);
  const c = cluster(k);
  const fk = featureOf(id);
  const f = feature(fk);
  const parts = partsFor(p);
  const idx = (key) => parts.findIndex((x) => x.key === key);

  // Overview
  const facts = [['Details', p.meta]];
  facts.push(['Theme', c.label]);
  const also = p.pillars.slice(1).map((pl) => D.pillarToCluster[pl]).filter(Boolean).map((kk) => cluster(kk).label);
  if (also.length) facts.push(['Also in', also.join(', ')]);
  if (p.status) facts.push(['Status', p.status]);
  const factsHTML = facts.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('');
  const links = p.links || [];
  // a live site opens in a window inside the portfolio (js/live.js); its links stay as they were
  const live = liveUrl(p);
  const tryBtn = live ? `<button type="button" class="btn dark" data-live><span class="try-dot" aria-hidden="true"></span> Try it here</button>` : '';
  const btns = tryBtn + links.map((l, i) => `<a class="btn ${i === 0 && !live ? 'light' : 'clear'}" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} <span aria-hidden="true">↗</span>${newTab}</a>`).join('');

  const m = p.media || {};
  const scr = p.screen;   // a looping clip of the live site in a small browser window, in place of the picture
  const frame = scr ? screenHTML(p) : m.type === 'tile' ? tileHTML(p) : mediaHTML({ ...m, src: m.src }, 'pp-media-main');
  const caption = scr ? `<figcaption>${esc(scr.alt || '')}</figcaption>` : m.type === 'tile' ? '' : `<figcaption>${esc(m.alt || '')}</figcaption>`;

  // What I built
  const body = (p.body || []).map((t) => `<p>${md(t)}</p>`).join('');
  const statusNote = p.status ? `<p class="pp-status"><span class="nc-dot" aria-hidden="true"></span> ${esc(p.status[0].toUpperCase() + p.status.slice(1))}</p>` : '';

  // Media
  const gallery = galleryOf(p).map((g) => `<figure class="gal-item${g.fit === 'contain' ? ' contain' : ''}">${mediaHTML(g, 'gal-media')}<figcaption>${esc(g.alt || '')}</figcaption></figure>`).join('');

  // Links and related
  const linkList = links.length
    ? `<ul class="pp-linklist">${links.map((l) => `<li><a href="${esc(l.url)}" target="_blank" rel="noopener">${icon('mate')} <span>${esc(l.label)}</span> <span class="ll-url">${esc(l.url.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</span> <span aria-hidden="true">↗</span>${newTab}</a></li>`).join('')}</ul>`
    : '<p class="pp-muted">No public links for this one.</p>';
  const related = D.members[k].filter((x) => x.id !== id).map((r) => {
    const still = relStill(r);
    const rm = r.media || {};
    const pic = still
      ? `<img src="${esc(thumb(still.src))}" alt="" loading="lazy" decoding="async">`
      : rm.type === 'tile' ? relTile(r)
      : `<span class="rel-crane"><img src="${spriteOf(r)}" alt="" loading="lazy"></span>`;
    return `<li><a class="rel" href="#/p/${esc(r.id)}">${pic}<span class="rel-t">${esc(r.title)}</span><span class="rel-m">${esc(r.meta)}</span></a></li>`;
  }).join('');

  const pathLabel = `${f.label} · ${c.label}`;
  const ph = (key) => { const pt = parts[idx(key)]; return `${icon(pt.icon)} <span>${esc(pt.label)}</span> <span class="op">${esc(pt.op)}</span>`; };

  root.innerHTML = `
  <article class="pp" aria-labelledby="pp-title" style="--c:${c.color}">
    <img class="cloud" src="media/ink/clouds/ink-bank-blue.webp" alt="" style="left:10%;top:560px;width:95%;opacity:.85;--dd:24s;--dx:30px">
    <img class="cloud" src="media/ink/clouds/real-puff-day-a.webp" alt="" style="right:-40px;top:1200px;width:260px;opacity:.85;--dd:19s;--dl:-6s" loading="lazy">
    <img class="cloud" src="media/ink/clouds/real-cloud-gold.webp" alt="" style="left:-10%;bottom:180px;width:80%;opacity:.9;--dd:26s;--dl:-11s" loading="lazy">
    <div class="wrap">
      <p class="pp-top"><a href="#/" data-close>← Back to the portfolio</a></p>
      <section class="pp-hero" id="pp-overview" data-part="${idx('overview')}" aria-label="Overview">
        <div class="pp-left">
          <p class="pp-eyebrow">${icon(f.icon)} <span>${esc(pathLabel)}</span> <span class="op-tag">${esc(f.op)}</span></p>
          <h1 id="pp-title" class="pp-title ${titleClass(p.title)}" tabindex="-1">${esc(p.title)}</h1>
          <p class="pp-summary">${md(p.summary)}</p>
        </div>
        <div class="pp-more">
          <dl class="pp-facts">${factsHTML}</dl>
          ${btns ? `<div class="pp-btns">${btns}</div>` : ''}
        </div>
        <figure class="pp-figure${!scr && m.type === 'tile' ? ' is-tile' : ''}">
          <span class="balloon b1" aria-hidden="true"><img src="media/sky/balloon-round.webp" alt="" width="526" height="1426"></span>
          <span class="balloon b2" aria-hidden="true"><img src="media/sky/balloon-round.webp" alt="" width="526" height="1426"></span>
          <div class="pp-frame${scr ? ' has-screen' : ''}">${frame}${live ? `<button type="button" class="pp-try" data-live><span class="try-dot" aria-hidden="true"></span> Try it here</button>` : ''}</div>
          ${caption}
        </figure>
      </section>

      <section class="pp-panel frost" id="pp-built" data-part="${idx('built')}" aria-labelledby="h-built">
        <h2 class="pp-h" id="h-built">${ph('built')}</h2>
        ${statusNote}
        <div class="pp-body">${body}</div>
      </section>

      ${gallery ? `
      <section class="pp-panel frost" id="pp-media" data-part="${idx('media')}" aria-labelledby="h-media">
        <h2 class="pp-h" id="h-media">${ph('media')}</h2>
        <div class="gallery">${gallery}</div>
      </section>` : ''}

      <section class="pp-panel frost" id="pp-links" data-part="${idx('links')}" aria-labelledby="h-links">
        <h2 class="pp-h" id="h-links">${ph('links')}</h2>
        ${linkList}
        <h3 class="pp-sub">More in ${esc(c.label)} <span class="n">${D.members[k].filter((x) => x.id !== id).length}</span></h3>
        <ul class="related">${related}</ul>
      </section>

      <p class="pp-back"><a href="#/" data-close>← Back to the portfolio</a></p>
    </div>
  </article>`;
  wirePageBalloons(root.querySelector('.pp-figure'));   // easter egg: the two balloons pop (js/pop.js)
  root.querySelectorAll('[data-live]').forEach((b) => b.addEventListener('click', () => openLive(p, live, b)));
  wireScreens(root);   // plays while in view; a click opens the live window
  wireClips(root);     // the project's own clips play the same way
  return parts;
}
