// Renders the home page: one CAD part built section by section.
import { D, proj, feature, cluster, recItemText } from './data.js';
import { icon } from './icons.js';
import { esc, md, plain, thumb, mediaStill, isPhone, reducedMotion } from './util.js';
import { alphaAt, burst, localPoint } from './pop.js';
import { heroSkyHTML, heroSceneHTML, heroGardenHTML, heroNearHTML, initHeroInk } from './hero-ink.js';
import { socialHTML } from './social.js';
import { showcaseHTML, wireShowcase } from './showcase.js';
import { wireTabs, markTabs } from './tabs.js';


// A section's eyebrow: its plain name first, the CAD feature name after it as a small grey tag.
function eyebrow(key, text, raw = false) {
  const f = feature(key);
  return `<p class="eyebrow r-up">${icon(f.icon)} <span>${raw ? text : esc(text)}</span> <span class="op-tag">${esc(f.op)}</span></p>`;
}

// Numbers that count up the first time their section builds.
const countSpan = (n, shown = String(n)) => `<span class="count" data-to="${n}">${shown}</span>`;
// How many projects the site shows (a project can be kept out with "hidden": true); the bill of
// materials' "{n} projects" and the All work eyebrow both use it, so they always agree.
const shownProjects = () => D.projects.filter((p) => !p.hidden).length;
const countify = (escaped) => escaped.replace(/\b(\d{1,3}(?:,\d{3})+)\b/g, (m) => countSpan(Number(m.replace(/,/g, '')), m));

// Ambient clouds inside sections: real soft clouds and ink-outlined ones (media/ink/clouds).
// They drift gently (css/sections-ink.css); reorderHome retints them by position.
let cloudN = 0;
function cloud(src, style, cls = '') {
  const kind = /puff/.test(src) ? 'puff' : 'cloud';
  const n = cloudN++;
  const drift = `--dd:${18 + (n * 7) % 11}s;--dl:${-((n * 5) % 13)}s;--dx:${24 + (n * 13) % 26}px`;
  return `<img class="cloud ${cls}" data-kind="${kind}" src="media/ink/clouds/${src}" alt="" style="${style};${drift}" loading="lazy" decoding="async">`;
}

// A vermilion brush stroke under each section heading (TASTEBOOK.md §8): it presses in, swells,
// and lifts off thin with a few dry bristle streaks; it draws in along its length when the section builds.
const BRUSH = (() => {
  const P = [[2, 8], [52, 3], [96, 10], [150, 6], [204, 2], [236, 3], [318, 7]];   // the old hand line's two curves
  const at = (t) => {
    const seg = t < 0.5 ? 0 : 1, u = seg ? (t - 0.5) * 2 : t * 2, o = seg * 3, v = 1 - u;
    const pt = (k) => v * v * v * P[o][k] + 3 * v * v * u * P[o + 1][k] + 3 * v * u * u * P[o + 2][k] + u * u * u * P[o + 3][k];
    return [pt(0), pt(1)];
  };
  const n = 48, L = [], R = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, [x, y] = at(t), [x2, y2] = at(Math.min(1, t + 0.01)), [x0, y0] = at(Math.max(0, t - 0.01));
    const dx = x2 - x0, dy = y2 - y0, l = Math.hypot(dx, dy) || 1;
    const w = 0.35 + 2.1 * Math.sin(Math.PI * Math.pow(t, 0.62)) * (1 - 0.25 * t);    // press, swell, lift
    L.push(`${(x - (dy / l) * w).toFixed(1)} ${(y + (dx / l) * w).toFixed(1)}`);
    R.unshift(`${(x + (dy / l) * w).toFixed(1)} ${(y - (dx / l) * w).toFixed(1)}`);
  }
  return `M${L.join(' L')} L${R.join(' L')} Z`;
})();
const sketch = () => `<svg class="sketch" viewBox="0 0 320 12" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path class="sk-brush" d="${BRUSH}"/><path class="sk-dry" d="M150 8.2 S 236 5, 312 8.6"/></svg>`;

// Ink colours for the three reference planes.
const PLANE_INK = { teaching: 'var(--plum, #8A4F9E)', research: 'var(--blue, #3A4FA0)', mentoring: 'var(--teal, #3E8A7A)' };

const ext = (url) => /^https?:/.test(url) ? ' target="_blank" rel="noopener"' : '';
const newTab = '<span class="sr-only"> (opens in a new tab)</span>';

// ---------- 1. hero (Sketch1) ----------
// The ink hero (js/hero-ink.js, css/hero-ink.css): foil letters wrap the top edge of a glass planter
// that holds the interest search and the "Open as" persona picker (js/persona.js renders it into
// #persona-mount; the visitor chips inside are the fallback). The hobby balloons hang under it, each
// from a letter. Beside the intro, "What I build, and why": the tools I build, each with a few words
// on what it is and a sentence on why I made it; the name opens its project page.
function hero() {
  const h = D.site.hero;
  const ch = D.site.chooser;
  const ink = D.hero.copy;
  const chips = D.site.configs.map((c, i) => `<button type="button" class="vchip" data-config="${esc(c.id)}" aria-pressed="false" style="--i:${i}">${esc(c.name)}</button>`).join('');
  const tools = h.tools;
  // a hidden project keeps its row, without the link
  const name = (r) => (proj(r.id) ? `<a class="ih-tool-name" href="#/p/${esc(r.id)}">${esc(r.name)}</a>` : `<span class="ih-tool-name">${esc(r.name)}</span>`);
  const rows = tools.rows.map((r) => `<li class="ih-tool"><p class="ih-tool-id">${name(r)} <span class="ih-tool-what">${esc(r.what)}</span></p><p class="ih-tool-why">${esc(r.why)}</p></li>`).join('');
  return `
  <section id="hero" class="ih" data-key="hero" data-build="hero" aria-labelledby="hero-title">
    ${heroSkyHTML()}
    <div class="ih-stage" id="ih-stage">
      ${heroSceneHTML()}
      <form class="ih-bar ih-rv" id="into-form" role="search" autocomplete="off" style="--d:80ms">
        ${heroGardenHTML()}
        <div class="ih-search">
          <label class="ih-label" for="into"><svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true" focusable="false"><circle cx="7" cy="7" r="4.8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10.6 10.6 14.5 14.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>${esc(ink.label)}</label>
          <input class="ih-input" id="into" name="into" type="text" placeholder="${esc(ink.placeholder)}" spellcheck="false" enterkeyhint="go">
          <button type="submit" class="ih-go">${esc(ch.button)}</button>
        </div>
        <div id="persona-mount" class="ih-persona"><span class="ih-or" aria-hidden="true">${esc(ink.or)}</span><div class="vchips" role="group" aria-label="${esc(ch.label)}">${chips}</div></div>
      </form>
    </div>
    ${heroNearHTML()}
    <div class="ih-text">
      <div class="ih-intro">
        <p class="ih-eyebrow ih-rv" style="--d:300ms">${esc(h.eyebrow)}</p>
        <h1 id="hero-title" class="ih-title"><span class="ih-t">${md(D.src.site.intro[0])}</span></h1>
        <p class="ih-roles ih-rv" style="--d:520ms">${esc(h.roles)}</p>
      </div>
      <aside class="ih-tools ih-rv" aria-labelledby="tools-title" style="--d:450ms">
        <p class="ih-tools-title"><span id="tools-title">${esc(tools.title)}</span> <span class="ih-tools-tag" aria-hidden="true">${esc(tools.tag)}</span></p>
        <ul class="ih-tool-list">${rows}</ul>
      </aside>
    </div>
  </section>`;
}

// The scene's motion, pointer and pop easter egg (js/hero-ink.js).
export function wireHero() {
  const sec = document.getElementById('hero');
  if (!sec || sec.dataset.wired) return;
  sec.dataset.wired = '1';
  initHeroInk();
}

// ---------- 2. three pillars (Planes) ----------
function pillars() {
  const P = D.site.pillars;
  const cards = P.cards.map((c) => {
    let media;
    if (typeof c.press === 'number') {
      const pr = D.src.press[c.press];
      media = `<div class="pillar-media pillar-press"><p class="pp-out">${esc(pr.outlet)} · ${esc(pr.date)}</p><p class="pp-head">${esc(pr.headline)}</p></div>`;
    } else {
      media = `<img class="pillar-media" src="${esc(c.image.src)}" alt="${esc(c.image.alt)}" style="object-position:${esc(c.image.pos || '50% 50%')}" loading="lazy" decoding="async" width="640" height="400">`;
    }
    const ink = PLANE_INK[c.key] || c.color;
    const bullets = c.bullets.map((b) => {
      const t = typeof b === 'string' ? b : b.text;
      const dot = typeof b === 'string' ? 'var(--pc)' : b.dot;
      return `<li><span class="dot" style="background:${dot}" aria-hidden="true"></span><span>${countify(esc(t))}</span></li>`;
    }).join('');
    let link = '';
    if (c.link.clusters) {
      const n = c.link.clusters.reduce((s, k) => s + D.members[k].length, 0);
      link = `<a class="more" href="#work" data-clusters="${c.link.clusters.join(',')}">${esc(c.link.label).replace('{n}', countSpan(n))}</a>`;
    } else if (typeof c.link.press === 'number') {
      link = `<a class="more" href="${esc(D.src.press[c.link.press].url)}" target="_blank" rel="noopener">${esc(c.link.label)}${newTab}</a>`;
    }
    // Each card stands on its reference plane: a skewed parallelogram drawn in ink (layoutPlanes).
    return `
      <div class="pcell${c.key === 'research' ? ' raised' : ''}" data-pillar="${c.key}" style="--pc:${ink}">
        <svg class="iplane" aria-hidden="true" focusable="false"><path pathLength="100"/></svg>
        <span class="iplane-label" aria-hidden="true">Plane${c.n}</span>
        <article class="card pillar" id="plane-${c.key}" data-pillar="${c.key}">
          ${media}
          <div class="pillar-body">
            <p class="plane-tag">${icon('plane')} Plane ${c.n}</p>
            <h3 class="h3">${esc(c.title)}</h3>
            <ul class="bullets">${bullets}</ul>
            ${link}
          </div>
        </article>
      </div>`;
  }).join('');
  return `
  <section id="pillars" class="sec sky-1" data-key="pillars" data-build="pillars" aria-labelledby="pillars-title">
    ${cloud('real-puff-day-a.webp', 'right:-2%;top:40px;width:clamp(160px,21vw,300px);opacity:.9', 'cloud-side')}
    ${cloud('ink-bank-blue.webp', 'left:20%;bottom:-40px;width:70%;opacity:.75')}
    <div class="wrap">
      <header class="sec-head">
        ${eyebrow('pillars', P.eyebrow)}
        <h2 id="pillars-title" class="h2">${esc(P.title)}</h2>
        ${sketch()}
        <p class="lead">${esc(P.lead)}</p>
      </header>
      <div class="pillars">${cards}</div>
    </div>
  </section>`;
}

// ---------- 3. research (Extrude1) ----------
function blueprint(p) {
  const m = p.media || {};
  // a real picture (CADME's notebook sketch → gear → drawing) takes the place of the line drawing, uncropped
  if (m.type === 'image') {
    return `
    <a class="blueprint" href="#/p/${esc(p.id)}" tabindex="-1" aria-hidden="true" style="justify-content:center">
      <img src="${esc(m.src)}" alt="" width="${m.w}" height="${m.h}" style="display:block;width:100%;height:auto;object-fit:contain;border-radius:10px;background:#fff;border:1px solid rgba(30,32,51,.18)" loading="lazy" decoding="async">
    </a>`;
  }
  return `
    <div class="blueprint">
      <svg class="bp-art" viewBox="0 0 320 180" aria-hidden="true" focusable="false">
        <g fill="none" stroke="rgba(255,255,255,.75)" stroke-width="1.4">
          <rect x="40" y="46" width="120" height="78" rx="3"/>
          <circle cx="100" cy="85" r="18"/>
          <path d="M40 140v12M160 140v12M40 148h120" stroke-width="1"/>
          <path d="M28 46h-10M28 124h-10M22 46v78" stroke-width="1"/>
        </g>
        <path d="M178 85h34m-8-6 8 6-8 6" stroke="#F4C64E" stroke-width="2" fill="none"/>
        <g transform="translate(226 44)" fill="none" stroke="#F4C64E" stroke-width="1.4">
          <path d="M0 22 40 0l40 22v44L40 88 0 66z" fill="rgba(244,198,78,.14)"/>
          <path d="M0 22l40 22 40-22M40 44v44"/>
        </g>
      </svg>
      <div class="bp-text">
        <p class="bp-big">${esc(m.text || p.title)}</p>
        ${m.sub ? `<p class="bp-sub">${esc(m.sub)}</p>` : ''}
      </div>
    </div>`;
}

// Her MIT Lincoln Laboratory work: a text-led card (no page, no picture) above the four projects.
function labCard() {
  const L = D.site.researchSection.lab;
  if (!L) return '';
  const bullets = L.bullets.map((b) => `<li><span class="dot" style="background:var(--i-accent, #A9483B)" aria-hidden="true"></span><span>${esc(b)}</span></li>`).join('');
  const facts = (L.facts || []).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  return `
      <div class="xcell xcell-lead" style="--o:0"><span class="xarrow" aria-hidden="true">↑</span>
      <article class="card lead-card lab-card" id="${esc(L.id)}" aria-labelledby="${esc(L.id)}-title">
        <div class="lc-body">
          <span class="tag">${esc(L.tag)}</span>
          <h3 class="h3 big" id="${esc(L.id)}-title">${esc(L.title)}</h3>
          <p class="lc-sum">${esc(L.summary)}</p>
          ${facts ? `<dl class="facts">${facts}</dl>` : ''}
        </div>
        <div class="lc-body"><ul class="bullets">${bullets}</ul></div>
      </article></div>`;
}

function research() {
  const R = D.site.researchSection;
  const lc = R.lead_card;
  const cadme = proj(lc.project);
  const facts = lc.facts.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  const cards = R.cards.map((c, i) => {
    const p = proj(c.project);
    return `
      <div class="xcell" style="--o:${i + 1}"><span class="xarrow" aria-hidden="true">↑</span>
      <article class="card rcard">
        <a class="rcard-media" href="#/p/${p.id}" tabindex="-1" aria-hidden="true"><img src="${esc(c.image)}" alt="" style="object-fit:${c.fit || 'cover'};object-position:${c.pos || '50% 50%'}" loading="lazy" decoding="async"></a>
        <div class="rcard-body">
          <span class="tag">${esc(c.tag)}</span>
          <h3 class="h3"><a href="#/p/${p.id}">${esc(p.title)}</a></h3>
          <p>${countify(esc(p.summary))}</p>
          <span class="sr-only">Image: ${esc(c.alt)}</span>
          <a class="more" href="#/p/${p.id}">Open ${esc(p.title)} →</a>
        </div>
      </article></div>`;
  }).join('');
  return `
  <section id="research" class="sec sky-2" data-key="research" data-build="research" aria-labelledby="research-title">
    ${cloud('ink-puff-blush.webp', 'left:-60px;top:46%;width:clamp(120px,15vw,220px);opacity:.9')}
    <div class="wrap">
      <header class="sec-head">
        ${eyebrow('research', R.eyebrow)}
        <h2 id="research-title" class="h2">${esc(R.title)}</h2>
        ${sketch()}
        <p class="lead">${esc(R.lead)}</p>
      </header>
      ${labCard()}
      <div class="xcell xcell-lead" style="--o:0"><span class="xarrow" aria-hidden="true">↑</span>
      <article class="card lead-card">
        ${blueprint(cadme)}
        <div class="lc-body">
          <span class="tag">${esc(lc.tag)}</span>
          <h3 class="h3 big"><a href="#/p/${cadme.id}">${esc(cadme.title)}</a></h3>
          <p class="lc-sum">${esc(cadme.summary)}</p>
          ${cadme.media && cadme.media.type === 'image' ? `<span class="sr-only">Image: ${esc(cadme.media.alt)}</span>` : ''}
          <dl class="facts">${facts}</dl>
          <a class="btn dark" href="#/p/${cadme.id}">Open CADME →</a>
        </div>
      </article></div>
      <div class="rcards">${cards}</div>
    </div>
  </section>`;
}

// ---------- 4. flight path (Sweep1) ----------
function path() {
  const T = D.src.timeline;
  const P = D.site.path;
  const stops = T.slice(0, 4).map((s, i) => `
      <li class="stop" id="stop-${i}">
        <p class="when">${esc(s.when)}</p>
        <h3 class="stop-title">${esc(s.title)}</h3>
        <p class="stop-text">${esc(s.text)}</p>
      </li>`).join('');
  const nowCards = P.nowProjects.map((id) => {
    const p = proj(id);
    return `<li><a class="now-card" href="#/p/${p.id}"><span class="nc-top"><span class="nc-title">${esc(p.title)}</span><span class="nc-dot" aria-hidden="true"></span></span><span class="nc-text">${esc(p.summary)}</span><span class="nc-meta">${esc(p.meta)} · in progress</span></a></li>`;
  }).join('');
  return `
  <section id="path" class="sec sky-3" data-key="path" data-build="path" aria-labelledby="path-title">
    ${cloud('real-cloud-day-b.webp', 'right:-10%;width:min(62%,900px);opacity:.85', 'cloud-head')}
    <div class="wrap">
      <header class="sec-head">
        ${eyebrow('path', P.eyebrow)}
        <h2 id="path-title" class="h2">${esc(P.title)}</h2>
        ${sketch()}
      </header>
      <div class="flight" id="flight">
        <div class="flight-sky" aria-hidden="true">
          <svg class="contrail" id="contrail"></svg>
          <img class="plane" id="plane" src="media/sky/plane.webp" alt="" width="483" height="202">
        </div>
        <span class="sr-only">${esc(P.planeAlt)}.</span>
        <ol class="stops">
          ${stops}
          <li class="stop now" id="stop-now">
            <p class="when"><span class="nc-dot" aria-hidden="true"></span> Now · in progress</p>
            <ul class="now-list">${nowCards}</ul>
          </li>
        </ol>
      </div>
    </div>
  </section>`;
}

// The contrail: a smooth sweep that rises from the first stop to the plane.
// Labels sit in a row underneath, so the line can never cross them.
// Geometry of the current contrail, kept so scroll progress can redraw it cheaply.
let FL = null;
let flightP = 0;          // furthest progress reached (0 to 1); the contrail never un-draws
let flightDone = null;    // called once when the plane reaches the end of the contrail

export function onFlightDone(fn) { flightDone = fn; }

// The paper plane (media/sky/plane.webp, 483 x 202) points right: its nose is the sharp corner at the
// bottom right, its keel runs back from there about 10 degrees below level, and the thin tip on the left
// is its tail. So it is drawn as it is, never mirrored, turned so the keel lies along its direction of
// travel, and the contrail leaves from the tail.
const NOSE = 10;                        // the keel's angle in the image, degrees clockwise from level
const TAIL = [26 / 483, 126 / 202];     // where the contrail meets the plane, as a fraction of the image
// The calm glide, in px a second. Along the contrail the ink slows to it (js/ribbon.js), so the plane
// riding its head does too, and the plane takes off at the same speed.
export const flightGlide = () => Math.max(150, Math.min(240, innerWidth * 0.14));

// The plane's transform with its tail at (x, y) and its nose heading `head` degrees (0 is to the right,
// negative climbs), at scale sc. The image turns about its centre.
function planeAt(x, y, head, sc = 1) {
  const w = FL.pw, h = FL.ph, r = head - NOSE, a = (r * Math.PI) / 180;
  const ux = (TAIL[0] - 0.5) * w * sc, uy = (TAIL[1] - 0.5) * h * sc;
  const cx = x - (ux * Math.cos(a) - uy * Math.sin(a)), cy = y - (ux * Math.sin(a) + uy * Math.cos(a));
  return `translate(${(cx - w / 2).toFixed(1)}px, ${(cy - h / 2).toFixed(1)}px) rotate(${r.toFixed(1)}deg)${sc === 1 ? '' : ` scale(${sc.toFixed(3)})`}`;
}

// On wider screens the ink ribbon (js/ribbon.js) draws the flight path: it comes down the left margin,
// runs along the contrail, and the plane rides its head. When the ink reaches the end, the plane flies on
// and climbs away into the sky, but only once it is on screen: until then it waits at the end of the
// contrail. While the ink drives, scroll does not (js/reveal.js).
let inkDrives = false, launched = false, planeBusy = false;
export function flightByInk(on) { inkDrives = !!on; const f = document.getElementById('flight'); if (f) f.classList.toggle('inked', inkDrives); }
export const inkDrivesFlight = () => inkDrives;

// Whether the plane is well inside the screen, with room above it for the climb, so its take-off is seen.
function planeInView() {
  const r = FL.plane.getBoundingClientRect();
  return r.width > 0 && r.top > Math.max(120, innerHeight * 0.2) && r.bottom < innerHeight * 0.94 && r.left < innerWidth - 40 && r.right > 40;
}

// The take-off: from the end of the contrail the plane flies on at its glide speed and climbs away into
// the open sky beside the heading. It turns up early, then holds a steep climb; as it goes into the
// distance it shrinks, slows on screen and fades, so it never crosses the screen's right edge. Every
// keyframe is turned to the path's direction there, so the nose leads all the way.
function launchPlane(x, y, head) {
  launched = true;
  const p = FL.plane, T = 3000, n = 40, turn = -60;
  const L = (flightGlide() * T) / 2000;             // the path's length, so it leaves at the glide speed
  // the path, walked in small steps
  const m = 240, px = [x], py = [y], ph = [head];
  for (let i = 1; i <= m; i++) {
    const hd = head + turn * (1 - Math.pow(1 - (i - 0.5) / m, 3)), a = (hd * Math.PI) / 180;
    px.push(px[i - 1] + (Math.cos(a) * L) / m); py.push(py[i - 1] + (Math.sin(a) * L) / m); ph.push(hd);
  }
  const frames = [];
  for (let k = 0; k <= n; k++) {
    const u = k / n, j = Math.round((1 - (1 - u) * (1 - u)) * m);
    const f = u < 0.4 ? 1 : 1 - (u - 0.4) / 0.6;
    frames.push({ transform: planeAt(px[j], py[j], ph[j], 1 - 0.55 * u), opacity: +(f * f * (3 - 2 * f)).toFixed(3) });
  }
  const a = p.animate(frames, { duration: T, easing: 'linear', fill: 'forwards' });
  a.onfinish = () => { p.style.visibility = 'hidden'; };
}

// Easter egg: click the paper plane and it pops into paper scraps; a new one glides in and carries on.
// Popped as it takes off, it is simply gone. Only the plane's real shape counts (its image's alpha).
function onPlane(cx, cy) {
  if (!FL || planeBusy) return false;
  const p = FL.plane;
  if (p.style.visibility === 'hidden' || getComputedStyle(p).opacity < 0.5) return false;
  const q = localPoint(p, cx, cy);
  return !!q && q.x >= 0 && q.y >= 0 && q.x <= q.w && q.y <= q.h && alphaAt(p, q.x / q.w, q.y / q.h) >= 60;
}
function popPlane(cx, cy) {
  const p = FL.plane, sky = p.offsetParent, calm = reducedMotion();
  planeBusy = true;
  p.style.cursor = '';
  if (!calm) { const r = sky.getBoundingClientRect(); burst(sky, cx - r.left, cy - r.top, 'paper'); }
  const flyingOff = launched;
  p.getAnimations().forEach((a) => a.cancel());
  const cur = p.style.transform;
  p.animate(calm ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: cur, opacity: 1 }, { transform: `${cur} scale(1.18)`, opacity: 1, offset: 0.5 }, { transform: `${cur} scale(1.3)`, opacity: 0 }],
    { duration: calm ? 160 : 150, easing: 'ease-out', fill: 'forwards' });
  setTimeout(() => {
    if (flyingOff) { p.style.visibility = 'hidden'; planeBusy = false; return; }   // it was leaving anyway
    p.getAnimations().forEach((a) => a.cancel());
    // the new plane glides in nose first from behind, a little low, and takes up the flight where it is
    const a0 = ((FL.head - 12) * Math.PI) / 180, back = (k) => `${(-Math.cos(a0) * k).toFixed(1)}px ${(-Math.sin(a0) * k).toFixed(1)}px`;
    const a = p.animate(calm ? [{ opacity: 0 }, { opacity: 1 }] : [{ translate: back(200), opacity: 0 }, { translate: back(70), opacity: 1, offset: 0.45 }, { translate: '0px 0px', opacity: 1 }],
      { duration: calm ? 300 : 1800, easing: 'cubic-bezier(.25, .6, .35, 1)' });
    a.onfinish = () => {
      planeBusy = false;
      if (flightP >= 0.999 && inkDrives) setFlight(flightP);   // if the ink reached the end meanwhile, take off now
    };
  }, 420);
}
function wirePlanePop(plane) {
  if (plane.dataset.pop) return;
  plane.dataset.pop = '1';
  plane.addEventListener('click', (e) => {
    if (!onPlane(e.clientX, e.clientY)) return;
    e.preventDefault();
    popPlane(e.clientX, e.clientY);
  });
  plane.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const on = onPlane(e.clientX, e.clientY);
    if (on !== (plane.style.cursor === 'pointer')) plane.style.cursor = on ? 'pointer' : '';
  }, { passive: true });
  plane.addEventListener('pointerleave', () => { plane.style.cursor = ''; });
  // a plane waiting at the end of the contrail takes off once it scrolls into view
  if (!parkWatch) {
    parkWatch = true;
    addEventListener('scroll', () => { if (FL && inkDrives && !launched && !planeBusy && flightP >= 0.999) setFlight(flightP); }, { passive: true });
  }
}
let parkWatch = false;

// Phone: no contrail, so each stop pops in as it scrolls into view; the build is done when all have.
export function revealStopsInView() {
  const vh = window.innerHeight;
  const stops = [...document.querySelectorAll('#path .stops > .stop')];
  stops.forEach((el) => { if (el.getBoundingClientRect().top < vh * 0.88) el.classList.add('passed'); });
  if (stops.length && stops.every((el) => el.classList.contains('passed'))) setFlight(1);
}
export function flightReady() { return !!FL; }

export function layoutFlight() {
  const flight = document.getElementById('flight');
  if (!flight || !flight.offsetParent) return;
  const svg = document.getElementById('contrail');
  const plane = document.getElementById('plane');
  const sky = flight.querySelector('.flight-sky');
  if (isPhone() || flight.clientWidth < 560) { svg.innerHTML = ''; plane.removeAttribute('style'); FL = null; setFlight(flightP); return; }
  const W = flight.clientWidth;
  const H = sky.offsetHeight;
  const stops = [...flight.querySelectorAll('.stops > .stop')];
  const lineBottom = H + 10;
  const xs = stops.map((s) => s.offsetLeft + 7);
  // A smaller plane on the narrow desktops beside the tree. The contrail ends past the last stop, with
  // room after it for the plane.
  const pw = W < 820 ? 120 : 150;
  const x0 = -30, y0 = H - 28;
  const tail = { x: Math.max(W - 205, Math.min(xs[xs.length - 1] + 40, W - pw)), y: 92 };
  const k = 1.65;
  const y = (x) => y0 - (y0 - tail.y) * Math.pow(Math.max(0, (x - x0) / (tail.x - x0)), k);
  let d = '';
  for (let x = x0; x <= tail.x; x += 8) d += (d ? ' L' : 'M') + x.toFixed(1) + ' ' + y(x).toFixed(1);
  d += ` L${tail.x} ${tail.y}`;
  const leaders = xs.map((x, i) => {
    const yy = y(x);
    const now = i === xs.length - 1;
    return `<g class="st" data-i="${i}"><line x1="${x}" y1="${(yy + 9).toFixed(1)}" x2="${x}" y2="${lineBottom}" class="leader"/>` +
      `<circle cx="${x}" cy="${yy.toFixed(1)}" r="6.5" class="${now ? 'pt pt-now' : 'pt'}"/></g>`;
  }).join('');
  svg.setAttribute('viewBox', `0 0 ${W} ${lineBottom + 2}`);
  svg.setAttribute('width', W);
  svg.setAttribute('height', lineBottom + 2);
  svg.innerHTML = `
    <defs>
      <linearGradient id="trail" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".3" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="1"/></linearGradient>
      <filter id="soft" x="-5%" y="-30%" width="110%" height="160%"><feGaussianBlur stdDeviation="2"/></filter>
      <mask id="trail-mask" maskUnits="userSpaceOnUse" x="-60" y="-60" width="${W + 120}" height="${lineBottom + 120}">
        <path id="trail-reveal" d="${d}" fill="none" stroke="#fff" stroke-width="28" stroke-linecap="round"/>
      </mask>
    </defs>
    <g mask="url(#trail-mask)">
      <path class="trail-soft" d="${d}" fill="none" stroke="url(#trail)" stroke-width="9" stroke-linecap="round" filter="url(#soft)"/>
      <path class="trail-ink" d="${d}" fill="none" stroke="rgba(255,255,255,.95)" stroke-width="2" stroke-linecap="round" stroke-dasharray="1 9"/>
    </g>
    ${leaders}`;
  const path = svg.querySelector('#trail-reveal');
  FL = { svg, plane, path, len: path.getTotalLength(), xs, stops, pw, ph: pw * 202 / 483, head: 0, sent: !!FL && FL.sent };
  wirePlanePop(plane);
  setFlight(flightP);
  flight.classList.toggle('inked', inkDrives);
  window.dispatchEvent(new Event('flightlayout'));   // the ink ribbon re-routes along the new contrail
}

// The contrail draws with stroke-dashoffset as the ink comes; the plane rides the path
// (getPointAtLength) nose first, and each stop pops in as the plane passes it.
export function setFlight(p) {
  flightP = Math.max(flightP, Math.min(1, Math.max(0, p)));
  const stopsEls = [...document.querySelectorAll('#path .stops > .stop')];
  if (!FL) {
    // No contrail (phone): revealStopsInView does the work; a full build shows everything.
    if (flightP >= 0.999) stopsEls.forEach((el) => el.classList.add('passed'));
  } else {
    const L = FL.len, at = L * flightP;
    FL.path.style.strokeDasharray = `${L.toFixed(1)} ${(L + 40).toFixed(1)}`;
    FL.path.style.strokeDashoffset = (L - at).toFixed(1);
    // the heading is the contrail's direction where the plane is; its tail sits just ahead of the trail
    const tailPt = FL.path.getPointAtLength(at);
    const h0 = FL.path.getPointAtLength(Math.max(0, Math.min(L - 12, at - 8))), h1 = FL.path.getPointAtLength(Math.max(12, Math.min(L, at + 4)));
    const head = Math.atan2(h1.y - h0.y, h1.x - h0.x) * 180 / Math.PI, hr = head * Math.PI / 180;
    const x = tailPt.x + Math.cos(hr) * 8, y = tailPt.y + Math.sin(hr) * 8;
    FL.head = head;
    // Moved with a transform only, so riding the path never shifts layout. (Set one by one, so a hover's
    // pointer cursor survives the plane moving under it.)
    const ps = FL.plane.style;
    ps.width = `${FL.pw}px`; ps.left = '0'; ps.top = '0'; ps.transform = planeAt(x, y, head);
    FL.plane.classList.toggle('flying', flightP > 0.002);
    if (launched) FL.plane.style.visibility = 'hidden';
    else if (flightP >= 0.999 && inkDrives && !reducedMotion() && !planeBusy && planeInView()) launchPlane(x, y, head);
    FL.xs.forEach((sx, i) => {
      const passed = tailPt.x >= sx - 2 || flightP >= 0.999;
      if (FL.stops[i]) FL.stops[i].classList.toggle('passed', passed);
      const g = FL.svg.querySelector(`.st[data-i="${i}"]`);
      if (g) g.classList.toggle('passed', passed);
    });
  }
  if (flightP >= 0.999 && flightDone) { const fn = flightDone; flightDone = null; fn(); }
}

// ---------- 5. all work (Pattern1): the frame; plot.js fills the filter bar, Start here, the grid, the list and the map ----------
function work() {
  const Wk = D.site.work;
  const V = D.shelves.copy;
  return `
  <section id="work" class="sec sky-4" data-key="work" data-build="work" aria-labelledby="work-title">
    ${cloud('ink-bank-blue.webp', 'right:-6%;bottom:-40px;width:min(60%,820px);opacity:.9')}
    <div class="wrap">
      <div class="work-head">
        <header class="sec-head">
          ${eyebrow('work', esc(Wk.eyebrow).replace('{n}', countSpan(shownProjects())), true)}
          <h2 id="work-title" class="h2">${esc(Wk.title)}</h2>
          ${sketch()}
          <p class="lead">${esc(Wk.lead)}</p>
        </header>
        <div class="work-tools">
          <div class="seg" role="group" aria-label="View">
            <button type="button" class="seg-btn" data-view="grid" aria-pressed="true">${icon('pattern')}<span>${esc(V.grid)}</span></button>
            <button type="button" class="seg-btn" data-view="list" aria-pressed="false"><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><g fill="#F4C64E" stroke="#8A6A12" stroke-width=".7"><rect x="1.6" y="2" width="3.4" height="3"/><rect x="1.6" y="6.5" width="3.4" height="3"/><rect x="1.6" y="11" width="3.4" height="3"/></g><path d="M7 3.5h7.4M7 8h7.4M7 12.5h7.4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg><span>${esc(V.list)}</span></button>
            <button type="button" class="seg-btn" data-view="map" aria-pressed="false"><img src="media/crane/crane-cad-a.webp" alt="" width="22" height="15"><span>${esc(V.map)}</span></button>
          </div>
        </div>
      </div>
      <div class="wbar filters" id="work-bar"></div>
      <div id="plot-root"></div>
    </div>
  </section>`;
}

// ---------- 6. recognition (Fillet1) ----------
// Scannable, one group at a time: a row of tabs (js/tabs.js), one per group with its count, most notable
// first (site.json recognition.groups), then In the news. Each item is one line under a small type
// label with its year where the data gives one, and a type icon. Press cards lead with the outlet and
// the headline; the quote and the note open on demand. Nothing is dropped.
const RICON = {
  star: '<path d="M10 2.5l2.3 4.8 5.2.7-3.8 3.6.9 5.2L10 14.3l-4.6 2.5.9-5.2-3.8-3.6 5.2-.7z"/>',
  flag: '<path d="M5 18V2.8"/><path d="M5 3.5h10.5l-2.4 3.6 2.4 3.6H5"/>',
  mic: '<rect x="7.4" y="2.4" width="5.2" height="9.2" rx="2.6"/><path d="M4.6 9.6a5.4 5.4 0 0 0 10.8 0M10 15v3M7 18h6"/>',
  person: '<circle cx="10" cy="6.4" r="3.2"/><path d="M3.8 17.6c.8-3.6 3.3-5.6 6.2-5.6s5.4 2 6.2 5.6"/>',
  paper: '<path d="M5 2.5h7l3.5 3.5v11.5H5z"/><path d="M12 2.5V6h3.5M7.5 9.5h5.5M7.5 12h5.5M7.5 14.5h3.5"/>',
  data: '<ellipse cx="10" cy="5" rx="6" ry="2.5"/><path d="M4 5v10c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V5M4 10c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5"/>',
  seal: '<circle cx="10" cy="7.8" r="5.2"/><path d="M7.1 12.3 6 18l4-2 4 2-1.1-5.7M7.9 7.9l1.5 1.5 2.8-2.8"/>',
  article: '<path d="M2.8 4.5h11v11.4a1.6 1.6 0 0 1-1.6 1.6H4.4a1.6 1.6 0 0 1-1.6-1.6z"/><path d="M13.8 7.5h3.4v8.4a1.7 1.7 0 0 1-3.4 0M5.4 7.6h5.8M5.4 10.2h5.8M5.4 12.8h3.8"/>',
  podcast: '<path d="M3.6 13v-2.4a6.4 6.4 0 0 1 12.8 0V13"/><rect x="2.4" y="11.8" width="3.6" height="5.4" rx="1.3"/><rect x="14" y="11.8" width="3.6" height="5.4" rx="1.3"/>'
};
const GROUP_ICON = { star: 'star', doc: 'paper', seal: 'seal', quote: 'mic', mate: 'person' };
const PRESS_ICON = { article: 'article', award: 'star', patent: 'seal', paper: 'paper', podcast: 'podcast' };
const ric = (k) => `<svg class="ric" viewBox="0 0 20 20" aria-hidden="true" focusable="false">${RICON[k] || RICON.star}</svg>`;
const FILLET = '<svg class="fillet" viewBox="0 0 28 28" aria-hidden="true" focusable="false"><path pathLength="100" d="M2 27 V17 A15 15 0 0 1 17 2 H27"/></svg>';

function recognition() {
  const R = D.site.recognition;
  const V = D.shelves.copy;
  const tab = (key, icon, label, n, on) => `<button type="button" role="tab" class="rtab" id="rtab-${key}" data-k="${key}" aria-controls="rec-${key}" aria-selected="${on}" tabindex="${on ? 0 : -1}"><span class="rg-ic">${ric(icon)}</span>${esc(label)} <span class="rg-n">${n}</span></button>`;
  const tabs = R.groups.map((g, gi) => tab(g.key, GROUP_ICON[g.icon] || g.icon, g.label, g.items.length, gi === 0));
  const panels = R.groups.map((g, gi) => {
    const rows = g.items.map((it) => {
      const text = recItemText(it);
      const line = it.line || text;
      const meta = [it.kind, it.when].filter(Boolean).map(esc).join(' · ');
      const badge = it.status ? `<span class="badge">${esc(it.status)}</span>` : '';
      let href = '', go = '', ext = false;
      if (typeof it.press === 'number') { href = D.src.press[it.press].url; go = '↗'; ext = true; }
      else if (it.url) { href = it.url; go = '↗'; ext = true; }
      else if (it.project) { href = `#/p/${it.project}`; go = '→'; }
      const inner = `<span class="rc-ic">${ric(it.icon)}</span><span class="rc-main"><span class="rc-meta">${meta}${badge}</span><span class="rc-line">${esc(line)}</span></span>${go ? `<span class="rc-go" aria-hidden="true">${go}</span>` : ''}`;
      return `<li class="r-item">${href ? `<a class="rc" href="${esc(href)}"${ext ? ' target="_blank" rel="noopener"' : ''}>${inner}${ext ? newTab : ''}</a>` : `<div class="rc">${inner}</div>`}</li>`;
    });
    return `<div class="rgroup rpanel" id="rec-${g.key}" role="tabpanel" aria-labelledby="rtab-${g.key}"${gi ? ' hidden' : ''}>${FILLET}<h3 class="sr-only">${esc(g.label)}</h3><ul class="rc-list">${rows.join('')}</ul></div>`;
  });
  // Press, most notable first (shelves.json recognition.press); anything not listed there follows, so nothing drops.
  const listed = (D.shelves.recognition?.press || []).filter((i) => D.src.press[i]);
  const order = [...listed, ...D.src.press.map((_, i) => i).filter((i) => !listed.includes(i))];
  const clips = order.map((i) => {
    const c = D.src.press[i];
    return `
      <li class="r-item"><article class="pcard">
        <p class="pc-top"><span class="pc-outlet">${esc(c.outlet)}</span><span class="pc-kind">${ric(PRESS_ICON[c.kind] || 'article')}<span>${esc(c.kind[0].toUpperCase() + c.kind.slice(1))} · ${esc(c.date)}</span></span></p>
        <h4 class="pc-head"><a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.headline)} <span aria-hidden="true">↗</span>${newTab}</a></h4>
        <details class="pc-more"><summary><span class="pc-m-open">${esc(V.more)}</span><span class="pc-m-close">${esc(V.less)}</span><span class="sr-only"> about ${esc(c.outlet)}</span></summary>
          ${c.quote ? `<p class="pc-quote">“${esc(c.quote)}”</p>` : ''}<p class="pc-text">${esc(c.text)}</p></details>
      </article></li>`;
  }).join('');
  tabs.push(tab('press', 'article', R.pressLabel, D.src.press.length, false));
  panels.push(`<div class="press rpanel" id="rec-press" role="tabpanel" aria-labelledby="rtab-press" hidden><h3 class="sr-only">${esc(R.pressLabel)}</h3><ul class="press-grid" role="list">${clips}</ul></div>`);
  return `
  <section id="recog" class="sec sky-5" data-key="recog" data-build="recog" aria-labelledby="recog-title">
    ${cloud('real-cloud-gold.webp', 'left:8%;width:min(70%,980px);opacity:.92', 'cloud-head')}
    ${cloud('ink-puff-gold.webp', 'right:-3%;bottom:8%;width:clamp(120px,15vw,220px);opacity:.9')}
    <div class="wrap">
      <header class="sec-head">
        ${eyebrow('recog', R.eyebrow)}
        <h2 id="recog-title" class="h2">${esc(R.title)}</h2>
        ${sketch()}
      </header>
      <div class="rtabs" id="rec-tabs" role="tablist" aria-label="${esc(R.eyebrow)}">${tabs.join('')}</div>
      <div class="recog-board">${panels.join('')}</div>
    </div>
  </section>`;
}

// One recognition group at a time; the tree and the search jump to a group by its panel
// (nav.target('rec-' + key) in js/main.js selects its tab, js/tabs.js).
function selectRec(k, o = {}) {
  const list = document.getElementById('rec-tabs');
  if (!list) return;
  const t = markTabs(list, k);
  document.querySelectorAll('#recog .rpanel').forEach((p) => { p.hidden = p.id !== `rec-${k}`; });
  if (o.focus && t) t.focus();
}

// ---------- 7. off the clock (Appearance1) ----------
// Six project tiles in an even grid (three by two, then two by three), the other side quests as
// chips, then a small "Contact me" speech bubble that pops in last (site.json clock.ask).
function clock() {
  const C = D.site.clock;
  const O = D.src.offTheClock;
  const tiles = C.tiles.map((t, i) => {
    const p = proj(t.project);
    const img = mediaStill(p);
    const title = t.title || p.title;
    const text = t.text || p.summary;
    return `
      <a class="tile" id="${esc(t.id)}" href="#/p/${p.id}" style="--i:${i}">
        <span class="tile-pic"><img class="tile-gray" src="${esc(thumb(img.src))}" alt="" aria-hidden="true" loading="lazy" decoding="async"><img class="tile-color" src="${esc(thumb(img.src))}" alt="${esc(img.alt)}" loading="lazy" decoding="async">${p.screen ? `<video class="tile-clip" muted loop playsinline preload="none" poster="${esc(p.screen.poster)}" data-src="${esc(p.screen.src)}" aria-hidden="true"></video>` : ''}</span>
        <span class="tile-title">${esc(title)}</span>
        <span class="tile-text">${esc(text)}</span>
      </a>`;
  }).join('');
  // The other side quests: each chip carries a small round picture, so they scan as pictures too.
  const more = C.more.map((id, i) => {
    const s = mediaStill(proj(id));
    const pic = s && s.src ? `<img class="mq-pic" src="${esc(thumb(s.src))}" alt="" width="28" height="28" loading="lazy" decoding="async">` : '';
    return `<a class="chip glass${pic ? ' has-pic' : ''}" href="#/p/${id}" style="--i:${i}">${pic}${esc(proj(id).title)}</a>`;
  }).join('');
  // "Contact me": a speech bubble whose tail is two round lobes (css/site.css draws them).
  const A = C.ask;
  const ask = A ? `
      <aside class="ask" id="tile-ask" aria-labelledby="ask-kicker">
        <div class="ask-words">
          <p class="ask-kicker" id="ask-kicker"><span class="ask-dot" aria-hidden="true"></span>${esc(A.kicker)}</p>
          <p class="ask-text">${esc(A.text)}</p>
        </div>
        <a class="btn dark ask-btn" href="${esc(A.url)}"${ext(A.url)}>${esc(A.button)} <span aria-hidden="true">↗</span>${newTab}</a>
      </aside>` : '';
  return `
  <section id="clock" class="sec sky-6" data-key="clock" data-build="clock" aria-labelledby="clock-title">
    ${cloud('ink-bank-dusk.webp', 'right:-8%;width:min(70%,980px);opacity:.9', 'cloud-head')}
    ${cloud('real-puff-dusk.webp', 'left:-40px;bottom:16%;width:clamp(140px,16vw,240px);opacity:.85')}
    <div class="wrap">
      <header class="sec-head on-dark">
        ${eyebrow('clock', C.eyebrow)}
        <h2 id="clock-title" class="h2">${esc(O.title)}.</h2>
        ${sketch()}
        <p class="lead">${esc(O.text[0])}</p>
      </header>
      <div class="tiles">${tiles}</div>
      <div class="more-quests"><span class="mq-label">${esc(C.moreLabel)}</span>${more}</div>${ask}
    </div>
  </section>`;
}

// ---------- footer, at night ----------
function footer() {
  const F = D.site.footer;
  const cv = D.site.cv;
  const mail = D.site.email.address;
  const contact = D.src.contact || [];
  const gh = contact.find((c) => /github/.test(c.url));
  const ig = contact.find((c) => /instagram/.test(c.url));
  const others = contact.filter((c) => c !== gh && c !== ig);
  let seed = 99;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const stars = Array.from({ length: 70 }, () => `<span style="left:${(rnd() * 100).toFixed(2)}%;top:${(rnd() * 62).toFixed(2)}%;--s:${rnd() < 0.15 ? 3 : rnd() < 0.5 ? 2 : 1.4}px;opacity:${(0.35 + rnd() * 0.6).toFixed(2)};--tw:${Math.round(rnd() * 1400)}ms"></span>`).join('');
  // no CV yet: no button at all (data/site.json → cv.url turns it on)
  const cvBtn = cv.url ? `<a class="btn light" href="${esc(cv.url)}">CV (PDF) <span aria-hidden="true">↓</span></a>` : '';
  return `
  <footer id="notes" class="night" data-key="clock" data-build="notes" aria-label="${cv.url ? 'CV and contact' : 'Contact'}">
    <div class="stars" aria-hidden="true">${stars}</div>
    <img class="night-cloud" src="media/ink/clouds/ink-bank-dusk.webp" alt="" loading="lazy" decoding="async">
    <div class="wrap foot">
      <div>
        <p class="foot-name">${esc(F.name)}</p>
        <p class="foot-note">${esc(D.src.site.footer)}${F.note ? ` · ${esc(F.note)}` : ''}</p>
      </div>
      <div class="foot-links">
        ${cvBtn}
        <div class="foot-row">
          ${mail ? `<a class="btn glass" href="mailto:${esc(mail)}">${esc(mail)}</a>` : `<span class="btn glass ghosted" aria-disabled="true">${esc(D.site.email.label)}</span>`}
          ${gh ? `<a class="btn glass" href="${esc(gh.url)}" target="_blank" rel="noopener">GitHub${newTab}</a>` : ''}
          ${ig ? `<a class="btn glass" href="${esc(ig.url)}" target="_blank" rel="noopener">${esc(ig.label)}${newTab}</a>` : ''}
          ${others.map((c) => `<a class="btn glass" href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.label)}${newTab}</a>`).join('')}
        </div>
      </div>
    </div>
  </footer>`;
}

// Configurations reorder the sections in the DOM, so reading order, tab order and the tree agree.
// The sky follows position, not section: day at the top, gold, then dusk before the night footer.
export function reorderHome(order) {
  const home = document.getElementById('home');
  const foot = document.getElementById('notes');
  if (!home || !foot) return;
  order.forEach((k) => { const el = document.getElementById(k); if (el) home.insertBefore(el, foot); });
  // Six sky bands; any sections beyond six under the hero open with a still mist band (sky-0).
  const extra = Math.max(0, order.length - 7);
  order.slice(1).forEach((k, at) => {
    const el = document.getElementById(k);
    if (!el) return;
    const i = Math.max(-1, at - extra);
    for (let n = 0; n <= 6; n++) el.classList.remove('sky-' + n);
    el.classList.add('sky-' + (i + 1));
    // Clouds follow the sky too: blue, then blush, gold, dusk; real and ink-outlined alternate.
    const tone = i < 2 ? 'blue' : i < 4 ? 'blush' : i === 4 ? 'gold' : 'dusk';
    const REAL = { blue: ['real-cloud-day-a', 'real-puff-day-a'], blush: ['real-cloud-day-b', 'real-puff-day-b'], gold: ['real-cloud-gold', 'real-puff-gold'], dusk: ['real-cloud-dusk', 'real-puff-dusk'] };
    el.querySelectorAll('img.cloud[data-kind]').forEach((img, j) => {
      const puff = img.dataset.kind === 'puff';
      const file = (i + j) % 2 ? `ink-${puff ? 'puff' : 'bank'}-${tone}.webp` : `${REAL[tone][puff ? 1 : 0]}.webp`;
      if (!img.getAttribute('src').endsWith(file)) img.setAttribute('src', 'media/ink/clouds/' + file);
    });
  });
}

// Puts one pillar card first and raises it (by default the research card is raised, in the middle).
export function orderPillars(first) {
  const grid = document.querySelector('.pillars');
  if (!grid) return;
  const keys = D.site.pillars.cards.map((c) => c.key);
  const order = first ? [first, ...keys.filter((k) => k !== first)] : keys;
  order.forEach((k) => { const el = grid.querySelector(`.pcell[data-pillar="${k}"]`); if (el) grid.appendChild(el); });
  grid.querySelectorAll('.pcell').forEach((el) => el.classList.toggle('raised', el.dataset.pillar === (first || 'research')));
  layoutPlanes();
}

// The ink reference planes: one skewed parallelogram behind each pillar card, sized to its cell
// in real pixels (so the 1.3px line stays even and its draw-in, by stroke-dashoffset, is smooth).
export function layoutPlanes() {
  document.querySelectorAll('#pillars .pcell').forEach((cell) => {
    const svg = cell.querySelector('.iplane');
    const path = svg && svg.querySelector('path');
    if (!path || !cell.offsetWidth) return;
    const w = Math.round(svg.getBoundingClientRect().width) || cell.offsetWidth + 34;
    const h = Math.round(svg.getBoundingClientRect().height) || cell.offsetHeight + 18;
    const sk = Math.min(22, w * 0.06);
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    path.setAttribute('d', `M${(2 * sk + 1).toFixed(1)} 1 L${w - 1} 1 L${(w - 2 * sk - 1).toFixed(1)} ${h - 1} L1 ${h - 1} Z`);
  });
}

export function renderHome(root) {
  root.innerHTML = hero() + showcaseHTML({ eyebrow, sketch, cloud }) + socialHTML({ eyebrow, sketch, cloud }) + pillars() + research() + path() + work() + recognition() + clock() + footer();
  wireTileClips(root);
  wireShowcase(root);
  wireTabs(document.getElementById('rec-tabs'), { select: selectRec, scrollTo: () => document.getElementById('rec-tabs') });
}

// Off the clock: a tile whose project has a clip of its live site (p.screen) plays it like a GIF,
// silent and looping, only while the tile is on screen. It loads when first seen; under reduced
// motion the still picture stays.
function wireTileClips(root) {
  const clips = [...root.querySelectorAll('.tile-clip')];
  if (!clips.length || reducedMotion() || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const v = e.target;
      if (e.isIntersecting) {
        if (!v.src) { v.src = v.dataset.src; v.addEventListener('playing', () => v.classList.add('on'), { once: true }); }
        v.play().catch(() => {});
      } else if (!v.paused) v.pause();
    }
  }, { threshold: 0.35 });
  clips.forEach((v) => io.observe(v));
}

export const SECTION_KEYS = ['hero', 'try', 'open', 'pillars', 'research', 'path', 'work', 'recog', 'clock'];
