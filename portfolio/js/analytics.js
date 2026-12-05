// Visit counting with GoatCounter (no cookies, no personal data), into the same dashboard as her other
// sites (ghanemja.goatcounter.com; the code is data/site.json → analytics.goatcounter, empty = off).
// Page views are counted under /portfolio/... on both addresses (GitHub Pages and Netlify), so the
// portfolio stays apart from her other sites; each project page (#/p/caddy) is its own page
// (/portfolio/p/caddy), and the page title carries the address it was seen on. Like her other sites'
// analytics.js, link and button clicks are sent as events, "portfolio click: <label>".
import { D } from './data.js';

const SITE = 'portfolio';
let last = '';
const queue = [];

function pathNow() {
  const h = location.hash;
  return `/${SITE}/` + (h.startsWith('#/p/') ? h.slice(2) : '');
}

function send(data) {
  const g = window.goatcounter;
  if (!g || !g.count) { queue.push(data); return; }
  g.count(data);
}

function view() {
  const path = pathNow();
  if (path === last) return;
  last = path;
  send({ path, title: `${document.title} · ${location.hostname}` });
}

const labelOf = (el) => {
  const text = el.dataset.track || el.getAttribute('aria-label') || el.textContent.replace(/\s+/g, ' ').trim();
  if (text) return text.slice(0, 60);
  const href = el.getAttribute('href');
  return href ? href.replace(/^https?:\/\//, '') : el.id || el.tagName.toLowerCase();
};

export function initAnalytics() {
  const code = D.site.analytics && D.site.analytics.goatcounter;
  if (!code || !/^[a-z0-9-]+$/i.test(code)) return;
  window.goatcounter = { no_onload: true };
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.dataset.goatcounter = `https://${code}.goatcounter.com/count`;
  s.addEventListener('load', () => { while (queue.length) send(queue.shift()); });
  document.head.appendChild(s);
  view();
  window.addEventListener('hashchange', view);
  document.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('a, button, [data-track]');
    if (!el) return;
    const href = el.getAttribute('href');
    const out = href && /^(https?:|mailto:)/.test(href) && !href.startsWith(location.origin) ? ' ↗' : '';
    send({ path: `${SITE} click: ${labelOf(el)}${out}`.slice(0, 200), title: location.hostname, event: true });
  }, true);
}
