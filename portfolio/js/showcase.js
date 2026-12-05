// Try it here (Mirror1): the section right after the hero, and All projects with it. Mini screens in a bento grid, playing while in
// view (js/screens.js): a project with a live window (site.json live.ids) plays the clip of its site
// (p.screen) and gets "Try it here"; a project without one (show.extra) plays its own demo video (its
// media, or the first video in its gallery) and gets its code link instead. Each tile: the clip, the
// project's title, one line in its own words, and "Open the page". The tiles are exactly site.json
// show.order (show.big are the larger tiles, first). Layout and the Mirror1 build: css/showcase.css.
import { D, proj } from './data.js';
import { esc, plain } from './util.js';
import { liveUrl } from './live.js';
import { screenHTML, wireScreens } from './screens.js';

// A project's demo video, as a screen: its own media if that is a video, else the first video in its gallery.
function videoScreen(p) {
  const v = (p.media && p.media.type === 'video') ? p.media : (p.gallery || []).find((g) => g.type === 'video');
  return v && v.src ? { src: v.src, poster: v.poster, w: v.w, h: v.h, alt: v.alt } : null;
}

// The projects, in show.order: live ones with a site clip, and show.extra ones with a demo video.
export function showProjects() {
  const S = D.site.show || {};
  const extra = new Set(S.extra || []);
  const live = new Set(((D.site.live && D.site.live.ids) || []));
  const pick = (id) => {
    const p = proj(id);
    if (!p) return null;
    if (live.has(id) && p.screen && liveUrl(p)) return p;
    if (extra.has(id)) { const sc = p.screen || videoScreen(p); return sc ? { ...p, screen: sc, demo: true } : null; }
    return null;
  };
  const order = S.order || [...live];
  return order.map(pick).filter(Boolean);
}

// One line in the project's own words: its hook in shelves.json, or the first sentence of its summary.
function lineOf(p) {
  const h = D.shelves.hooks[p.id];
  if (h) return h;
  return plain(p.summary).split(/(?<=[.!?])\s+/)[0].replace(/[.]$/, '');
}

const AREAS = 'abcdefghijklmnop';

// A demo tile (no live window) offers its code instead of "Try it here".
function codeLink(p) {
  const l = (p.links || []).find((x) => /github\.com/.test(x.url));
  return l ? `<a class="tr-try tr-code" href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)} <span aria-hidden="true">↗</span><span class="sr-only">: ${esc(p.title)} (opens in a new tab)</span></a>` : '';
}

function tile(p, i, big) {
  const V = D.site.show;
  return `
      <li class="tr-tile${big ? ' tr-big' : ''}" id="tile-try-${esc(p.id)}" style="--i:${i};grid-area:${AREAS[i] || 'auto'}">
        ${screenHTML(p, { cls: 'tr-scr' })}
        <div class="tr-body">
          <h3 class="tr-title">${esc(p.title)}</h3>
          <p class="tr-line">${esc(lineOf(p))}</p>
          <div class="tr-acts">
            ${p.demo ? codeLink(p) : `<button type="button" class="tr-try" data-try="${esc(p.id)}">${esc(V.try)}<span class="sr-only">: ${esc(p.title)}</span></button>`}
            <a class="tr-page" href="#/p/${esc(p.id)}">${esc(V.page)}<span class="sr-only">: ${esc(p.title)}</span> <span aria-hidden="true">→</span></a>
          </div>
        </div>
      </li>`;
}

// The bento of mini screens: the first tab of All projects ("Try it here", js/plot.js puts it in its panel).
export function bentoHTML() {
  const V = D.site.show;
  const ps = V ? showProjects() : [];
  if (!ps.length) return '';
  const big = new Set(V.big || []);
  return `<ul class="tr-grid" data-n="${ps.length}">${ps.map((p, i) => tile(p, i, big.has(p.id))).join('')}
        </ul>`;
}

// The section's frame; home.js passes in its shared helpers (eyebrow, the brush stroke, a cloud) and the
// Grid, List and Map switch. All projects lives here now: js/plot.js fills #work-bar (the tabs, with the
// bento first, and the quick filters) and #plot-root (the bento's panel, the theme grids, the list, the map).
export function showcaseHTML({ eyebrow, sketch, cloud, tools }) {
  const V = D.site.show || {};
  const code = V.codeLink ? ` <a class="tr-codeall" href="#work-bar" data-quick="code">${esc(V.codeLink)}</a>` : '';
  return `
  <section id="try" class="sec sky-1" data-key="try" data-build="try" aria-labelledby="try-title">
    ${cloud('real-puff-day-a.webp', 'left:-3%;top:58px;width:clamp(120px,14vw,210px);opacity:.85')}
    ${cloud('ink-bank-blue.webp', 'right:-8%;bottom:-60px;width:min(56%,760px);opacity:.7')}
    <div class="wrap">
      <div class="work-head">
        <header class="sec-head">
          ${eyebrow('try', V.eyebrow)}
          <h2 id="try-title" class="h2">${esc(V.title)}</h2>
          ${sketch()}
          <p class="lead">${esc(V.lead)}${code}</p>
        </header>
        <div class="work-tools">${tools || ''}</div>
      </div>
      <div class="work-in" id="work">
        <div class="wbar filters" id="work-bar"></div>
        <div id="plot-root"></div>
      </div>
    </div>
  </section>`;
}

// Wires the screens (play while in view, a click opens the live window). The "Try it here" buttons are
// handled with the cards' badges (js/plot.js), so the window opens once.
export function wireShowcase(root = document) {
  const sec = root.querySelector('#start-here');
  if (!sec) return;
  wireScreens(sec);
  // the clip and the button open the same window, so the clip leaves the tab order to the button
  sec.querySelectorAll('.tr-scr .scr-open').forEach((b) => b.setAttribute('tabindex', '-1'));
}
