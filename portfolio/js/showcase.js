// Try it here (Mirror1): the section right after the hero. Every project with a live window
// (site.json live.ids) and a clip of its site (p.screen) is a mini screen in a bento grid, playing
// while it is in view (js/screens.js). Each tile: the clip, the project's title, one line in its own
// words, a "Try it here" button (the live window, js/live.js) and "Open the page". A click on the
// clip opens the live window too. The order is site.json show.order (show.big are the larger tiles,
// first). Layout and the Mirror1 build: css/showcase.css.
import { D, proj } from './data.js';
import { esc, plain } from './util.js';
import { liveUrl, openLive } from './live.js';
import { screenHTML, wireScreens } from './screens.js';

// The projects: every live.ids project that has a clip, in show.order (larger tiles first), then
// any live project the order does not name yet, so a new one appears on its own.
export function showProjects() {
  const S = D.site.show || {};
  const ids = ((D.site.live && D.site.live.ids) || []).filter((id) => { const p = proj(id); return p && p.screen && liveUrl(p); });
  const first = (S.order || []).filter((id) => ids.includes(id));
  return [...first, ...ids.filter((id) => !first.includes(id))].map(proj);
}

// One line in the project's own words: its hook in shelves.json, or the first sentence of its summary.
function lineOf(p) {
  const h = D.shelves.hooks[p.id];
  if (h) return h;
  return plain(p.summary).split(/(?<=[.!?])\s+/)[0].replace(/[.]$/, '');
}

const AREAS = 'abcdefghijklmnop';

function tile(p, i, big) {
  const V = D.site.show;
  return `
      <li class="tr-tile${big ? ' tr-big' : ''}" id="tile-try-${esc(p.id)}" style="--i:${i};grid-area:${AREAS[i] || 'auto'}">
        ${screenHTML(p, { cls: 'tr-scr' })}
        <div class="tr-body">
          <h3 class="tr-title">${esc(p.title)}</h3>
          <p class="tr-line">${esc(lineOf(p))}</p>
          <div class="tr-acts">
            <button type="button" class="tr-try" data-try="${esc(p.id)}">${esc(V.try)}<span class="sr-only">: ${esc(p.title)}</span></button>
            <a class="tr-page" href="#/p/${esc(p.id)}">${esc(V.page)}<span class="sr-only">: ${esc(p.title)}</span> <span aria-hidden="true">→</span></a>
          </div>
        </div>
      </li>`;
}

// The section's markup; home.js passes in its shared helpers (eyebrow, the brush stroke, a cloud).
export function showcaseHTML({ eyebrow, sketch, cloud }) {
  const V = D.site.show;
  if (!V) return '';
  const ps = showProjects();
  if (!ps.length) return '';
  const big = new Set(V.big || []);
  return `
  <section id="try" class="sec sky-1" data-key="try" data-build="try" aria-labelledby="try-title">
    ${cloud('real-puff-day-a.webp', 'left:-3%;top:58px;width:clamp(120px,14vw,210px);opacity:.85')}
    ${cloud('ink-bank-blue.webp', 'right:-8%;bottom:-60px;width:min(56%,760px);opacity:.7')}
    <div class="wrap">
      <header class="sec-head">
        ${eyebrow('try', V.eyebrow)}
        <h2 id="try-title" class="h2">${esc(V.title)}</h2>
        ${sketch()}
        <p class="lead">${esc(V.lead)}</p>
      </header>
      <ul class="tr-grid" data-n="${ps.length}">${ps.map((p, i) => tile(p, i, big.has(p.id))).join('')}
      </ul>
    </div>
  </section>`;
}

// Wires the screens (play while in view, a click opens the live window) and the "Try it here" buttons.
export function wireShowcase(root = document) {
  const sec = root.querySelector('#try');
  if (!sec) return;
  wireScreens(sec);
  // the clip and the button open the same window, so the clip leaves the tab order to the button
  sec.querySelectorAll('.tr-scr .scr-open').forEach((b) => b.setAttribute('tabindex', '-1'));
  sec.addEventListener('click', (e) => {
    const b = e.target.closest('[data-try]');
    if (!b) return;
    const p = proj(b.dataset.try);
    openLive(p, liveUrl(p), b);
  });
}
