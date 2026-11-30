// A window into a project's live site, without leaving the portfolio: a native modal <dialog> with a
// small browser bar (the site's name and address, reload, open in a new tab, close) and the site in an
// iframe. The site only loads when the window opens, and unloads when it closes.
// Which projects get one: data/site.json → live.ids (sites that load and allow being framed); the
// address is the project's first link that is not on GitHub.
import { D } from './data.js';
import { esc } from './util.js';

export function liveUrl(p) {
  const ids = (D.site.live && D.site.live.ids) || [];
  if (!p || !ids.includes(p.id)) return null;
  const l = (p.links || []).find((x) => { try { return !/(^|\.)github\.com$/.test(new URL(x.url).hostname); } catch { return false; } });
  return l ? l.url : null;
}

let dlg = null, opener = null;

function wire() {
  dlg.addEventListener('click', (e) => {
    if (e.target.closest('[data-lw-close]')) { dlg.close(); return; }
    if (e.target.closest('[data-lw-reload]')) { const f = dlg.querySelector('iframe'); if (f) { dlg.classList.remove('loaded'); f.src = f.src; } return; }
    if (e.target === dlg) {   // the backdrop
      const r = dlg.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
    }
  });
  dlg.addEventListener('close', () => {
    dlg.innerHTML = '';                                   // stop the site (sound, timers)
    document.documentElement.classList.remove('lw-open');
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  });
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
  if (dlg.open) dlg.close();
  opener = from || document.activeElement;
  const shown = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
  dlg.classList.remove('loaded');
  dlg.innerHTML = `
    <header class="lw-bar">
      <span class="lw-dots" aria-hidden="true"><i></i><i></i><i></i></span>
      <p class="lw-title"><span id="lw-title">${esc(p.title)}</span> <span class="lw-url">${esc(shown)}</span></p>
      <button type="button" class="lw-btn lw-icon" data-lw-reload aria-label="Reload ${esc(p.title)}">↻</button>
      <a class="lw-btn" href="${esc(url)}" target="_blank" rel="noopener"><span class="lw-long">Open in a new tab</span><span class="lw-short">New tab</span> <span aria-hidden="true">↗</span><span class="sr-only"> (opens in a new tab)</span></a>
      <button type="button" class="lw-btn lw-icon" data-lw-close aria-label="Close the window">×</button>
    </header>
    <div class="lw-body">
      <p class="lw-wait">Loading ${esc(shown)}…</p>
      <iframe title="${esc(p.title)}, the live site" src="${esc(url)}" allow="fullscreen; clipboard-write; autoplay"></iframe>
    </div>`;
  const frame = dlg.querySelector('iframe');
  frame.addEventListener('load', () => {
    dlg.classList.add('loaded');
    // a site on this same domain can take the keyboard focus when it loads; Escape still closes the
    // window from inside it (other domains' sites can't be listened to: the × is always there)
    try { frame.contentWindow.addEventListener('keydown', (e) => { if (e.key === 'Escape' && dlg.open) dlg.close(); }); } catch { /* another domain */ }
  });
  // a heavy site can take a while to finish loading; show what it has drawn so far after 2.5 s
  setTimeout(() => { if (dlg.open && dlg.contains(frame)) dlg.classList.add('loaded'); }, 2500);
  document.documentElement.classList.add('lw-open');
  dlg.showModal();
  dlg.querySelector('[data-lw-close]').focus({ preventScroll: true });
}
