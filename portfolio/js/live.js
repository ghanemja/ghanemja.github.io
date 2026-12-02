// A window into a project's live site, without leaving the portfolio: a native modal <dialog> with a
// small browser bar (the site's name and address, reload, open in a new tab, close) and the site in an
// iframe. The site only loads when the window opens, and unloads when it closes.
// Which projects get one: data/site.json → live.ids (sites that load and allow being framed); the
// address is the project's first link that is not on GitHub. live.heavy names the ones that download a
// lot (id → "about 12 MB"): the bar shows the size, and on a phone or with Save-Data on the window asks
// before loading. live.sound lists the ones that play sound by themselves; the bar says so.
import { D } from './data.js';
import { esc } from './util.js';

export function liveUrl(p) {
  const ids = (D.site.live && D.site.live.ids) || [];
  if (!p || !ids.includes(p.id)) return null;
  const l = (p.links || []).find((x) => { try { return !/(^|\.)github\.com$/.test(new URL(x.url).hostname); } catch { return false; } });
  return l ? l.url : null;
}

const heavyOf = (p) => ((D.site.live && D.site.live.heavy) || {})[p.id] || '';
const hasSound = (p) => ((D.site.live && D.site.live.sound) || []).includes(p.id);
// a phone-width screen, or the visitor asked the browser to save data
const saveData = () => window.matchMedia('(max-width: 699px)').matches || !!(navigator.connection && navigator.connection.saveData);

let dlg = null, opener = null;
let guard = null;   // while the site settles: undo it taking the keyboard focus

// Closing: stop the site (sound, timers), let the page scroll, focus back on the button. Done at once
// by shut(), and again (harmlessly) when the dialog's own close event arrives, as after Escape.
function cleanup() {
  if (!dlg || dlg.open) return;      // opened again before this close event arrived
  stopGuard();
  dlg.innerHTML = '';
  document.documentElement.classList.remove('lw-open');
  if (opener && opener.isConnected) opener.focus({ preventScroll: true });
  opener = null;
}
function shut() { if (dlg && dlg.open) { dlg.close(); cleanup(); } }

function wire() {
  dlg.addEventListener('click', (e) => {
    if (e.target.closest('[data-lw-close]')) { shut(); return; }
    if (e.target.closest('[data-lw-reload]')) { const f = dlg.querySelector('iframe'); if (f && f.src) { dlg.classList.remove('loaded'); f.src = f.src; } return; }
    if (e.target.closest('[data-lw-load]')) { loadFrame(); return; }
    if (e.target === dlg) {   // the backdrop
      const r = dlg.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) shut();
    }
  });
  dlg.addEventListener('close', cleanup);
}

// Going to another page (a project, the home page) closes the window, so it never sits over the new
// page. Listening from here, before main.js routes, closes it before the new page takes the focus.
window.addEventListener('hashchange', shut);

// A site from another domain can't be listened to, so once it takes the keyboard focus, Escape goes to
// it and not to the window. Many sites focus themselves as they load. For 1.5 s after the site loads,
// when the page loses the focus while the pointer is not on the frame, the focus comes back to the ×
// (so Escape still closes the window). A click inside the frame is the visitor's own choice and stays.
// (Touch screens have no Escape key, and a tap inside the frame can't be seen from here: no guard.)
function startGuard(frame) {
  stopGuard();
  if (window.matchMedia('(hover: none)').matches) return;
  // the pointer counts as on the frame only once it moves onto it: the frame often opens under a
  // resting pointer (where "Try it here" was), and that is not a choice to use the site
  let over = false;
  const enter = () => { over = true; };
  const leave = () => { over = false; };
  const blur = () => {
    if (over || !dlg.open) return;
    const x = dlg.querySelector('[data-lw-close]');
    if (x) setTimeout(() => { if (dlg.open && !over) x.focus({ preventScroll: true }); }, 0);
  };
  frame.addEventListener('pointerenter', enter);
  frame.addEventListener('pointerleave', leave);
  window.addEventListener('blur', blur);
  const timer = setTimeout(stopGuard, 1500);
  guard = () => {
    clearTimeout(timer);
    frame.removeEventListener('pointerenter', enter);
    frame.removeEventListener('pointerleave', leave);
    window.removeEventListener('blur', blur);
  };
  // the site may already have taken the focus while it loaded
  if (document.activeElement === frame) blur();
}
function stopGuard() { if (guard) { const g = guard; guard = null; g(); } }

function loadFrame() {
  const frame = dlg.querySelector('iframe');
  if (!frame || frame.src) return;
  const ask = dlg.querySelector('.lw-ask');
  if (ask) ask.remove();
  dlg.querySelector('.lw-wait').hidden = false;
  frame.addEventListener('load', () => {
    dlg.classList.add('loaded');
    startGuard(frame);
    // a site on this same domain can be listened to: Escape closes the window from inside it too
    try { frame.contentWindow.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut(); }); } catch { /* another domain */ }
  });
  frame.src = frame.dataset.src;
  // a heavy site can take a while to finish loading; show what it has drawn so far after 2.5 s
  setTimeout(() => { if (dlg.open && dlg.contains(frame)) dlg.classList.add('loaded'); }, 2500);
  dlg.querySelector('[data-lw-close]').focus({ preventScroll: true });
}

export function openLive(p, url, from) {
  if (!url) return;
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.className = 'live-window';
    dlg.setAttribute('aria-labelledby', 'lw-title');
    document.body.appendChild(dlg);
    wire();
  }
  shut();
  opener = from || document.activeElement;
  const shown = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const heavy = heavyOf(p).replace(/(\d) /g, '$1\u00a0');   // "12 MB" never splits over two lines
  const ask = !!heavy && saveData();
  const notes = [heavy, hasSound(p) ? 'has sound' : ''].filter(Boolean);
  dlg.classList.remove('loaded');
  dlg.innerHTML = `
    <header class="lw-bar">
      <span class="lw-dots" aria-hidden="true"><i></i><i></i><i></i></span>
      <p class="lw-title"><span id="lw-title">${esc(p.title)}</span> <span class="lw-url">${esc(shown)}</span></p>
      ${notes.length ? `<span class="lw-notes">${notes.map((n) => `<span class="lw-note">${n === 'has sound' ? '<span aria-hidden="true">♪ </span>' : ''}${esc(n)}</span>`).join('')}</span>` : ''}
      <span class="lw-hint" aria-hidden="true"><kbd>Esc</kbd> or × to close</span>
      <button type="button" class="lw-btn lw-icon" data-lw-reload aria-label="Reload ${esc(p.title)}">↻</button>
      <a class="lw-btn" href="${esc(url)}" target="_blank" rel="noopener"><span class="lw-long">Open in a new tab</span><span class="lw-short">New tab</span> <span aria-hidden="true">↗</span><span class="sr-only"> (opens in a new tab)</span></a>
      <button type="button" class="lw-btn lw-icon" data-lw-close aria-label="Close the window (Escape)">×</button>
    </header>
    <div class="lw-body">
      <p class="lw-wait"${ask ? ' hidden' : ''}>Loading ${esc(shown)}…</p>
      ${ask ? `<div class="lw-ask" role="group" aria-labelledby="lw-ask-t">
        <p id="lw-ask-t" class="lw-ask-t">${esc(p.title)} downloads ${esc(heavy)}.</p>
        <p class="lw-ask-s">On a phone it can be slow to respond while it loads.</p>
        <p class="lw-ask-b"><button type="button" class="lw-btn lw-go" data-lw-load>Load it here</button>
        <a class="lw-btn" href="${esc(url)}" target="_blank" rel="noopener">Open in a new tab <span aria-hidden="true">↗</span></a></p>
      </div>` : ''}
      <iframe title="${esc(p.title)}, the live site" data-src="${esc(url)}" allow="fullscreen; clipboard-write; autoplay"></iframe>
    </div>`;
  document.documentElement.classList.add('lw-open');
  dlg.showModal();
  if (ask) dlg.querySelector('[data-lw-load]').focus({ preventScroll: true });
  else loadFrame();
}
