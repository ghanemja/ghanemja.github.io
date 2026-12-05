// Visit counting with GoatCounter (goatcounter.com): free, no cookies, no personal data. It is off until
// data/site.json → analytics.goatcounter holds the site's GoatCounter code (the "janelle" in
// janelle.goatcounter.com). The dashboard then shows visits over time, the pages read, where visitors came
// from, country, browser and screen size.
// Project pages are hash routes (#/p/caddy), so each one is counted as its own page (/p/caddy).
// A tagged link (…/?ref=a7) shows up in the dashboard as its own source, so a link given to one reader
// can be followed on its own.
import { D } from './data.js';

let last = '';

function pathNow() {
  const h = location.hash;
  return h.startsWith('#/p/') ? location.pathname.replace(/\/$/, '') + h.slice(1) : location.pathname;
}

function count() {
  const path = pathNow();
  if (path === last || !window.goatcounter || !window.goatcounter.count) return;
  last = path;
  window.goatcounter.count({ path, title: document.title });
}

export function initAnalytics() {
  const code = D.site.analytics && D.site.analytics.goatcounter;
  if (!code || !/^[a-z0-9-]+$/i.test(code)) return;
  window.goatcounter = { no_onload: true };
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://gc.zgo.at/count.js';
  s.dataset.goatcounter = `https://${code}.goatcounter.com/count`;
  s.addEventListener('load', () => { count(); window.addEventListener('hashchange', count); });
  document.head.appendChild(s);
}
