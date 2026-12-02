// Mini computer screens: a small browser window (three dots and the site's address in the bar) holding a
// short, silent, looping clip of a project's live site, so a visitor sees the work moving without leaving.
// screenHTML(p, opts) gives the markup for a project with a `screen` (data/projects.json:
// { src, poster, w, h, alt }); wireScreens(root) wires every screen inside root:
// - the clip plays only while the screen is on screen (one shared IntersectionObserver), and loads then
// - under reduced motion it shows the poster, and the play button starts it
// - the play / pause button is always there (a clip that loops for more than 5 s must be stoppable)
// - a click opens the live window (js/live.js), or the site in a new tab if it has no live window
import { proj } from './data.js';
import { esc, reducedMotion } from './util.js';
import { liveUrl, openLive } from './live.js';

const isGitHub = (u) => { try { return /(^|\.)github\.com$/.test(new URL(u).hostname); } catch { return true; } };
const siteUrl = (p) => liveUrl(p) || ((p.links || []).find((l) => !isGitHub(l.url)) || {}).url || null;
const shown = (u) => u.replace(/^https?:\/\//, '').replace(/\/$/, '');

const PLAY = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.2v9.6L12.6 8z"/></svg>';
const PAUSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.2 3h2.6v10H4.2zM9.2 3h2.6v10H9.2z"/></svg>';

export function screenHTML(p, opts = {}) {
  const s = p && p.screen;
  if (!s) return '';
  const url = siteUrl(p);
  const live = !!liveUrl(p);
  const name = `${p.title}, a short clip of the live site. ${live ? 'Open it here.' : 'Open it in a new tab.'}`;
  const bar = `<span class="scr-bar" aria-hidden="true"><span class="scr-dots"><i></i><i></i><i></i></span>${url ? `<span class="scr-url">${esc(shown(url))}</span>` : ''}</span>`;
  const view = `<span class="scr-view">
      <video muted loop playsinline disablepictureinpicture preload="none" poster="${esc(s.poster)}" width="${+s.w || 1280}" height="${+s.h || 800}"><source src="${esc(s.src)}" type="video/mp4"></video>
      ${url ? `<span class="scr-hint" aria-hidden="true">${live ? 'Open it here' : 'Open the site'} <span>${live ? '→' : '↗'}</span></span>` : ''}
    </span>`;
  const open = !url
    ? `<div class="scr-open" role="img" aria-label="${esc(`${p.title}, a short clip of the site`)}">${bar}${view}</div>`
    : live
      ? `<button type="button" class="scr-open" aria-label="${esc(name)}">${bar}${view}</button>`
      : `<a class="scr-open" href="${esc(url)}" target="_blank" rel="noopener" aria-label="${esc(name)}">${bar}${view}</a>`;
  return `<div class="scr${opts.cls ? ` ${esc(opts.cls)}` : ''}" data-screen="${esc(p.id)}" style="--scr-ar:${+s.w || 16}/${+s.h || 10}">
    ${open}
    <button type="button" class="scr-play" aria-label="Pause the clip">${PAUSE}</button>
  </div>`;
}

// ---------- wiring ----------
const wired = new Set();
let io = null;

function sync(el) {
  const v = el.querySelector('video');
  // (it also rests while the live window is open over it)
  const run = el._want && el._seen && !document.hidden && !document.documentElement.classList.contains('lw-open');
  if (run && v.paused) {
    const go = v.play();
    // the browser said no: show the poster and Play (a play cut short by a pause, as when a screen
    // scrolls straight past, is not a no)
    if (go && go.catch) go.catch((err) => { if (err && err.name === 'AbortError') return; el._want = false; label(el); });
  } else if (!run && !v.paused) v.pause();
}

function label(el) {
  const b = el.querySelector('.scr-play');
  b.innerHTML = el._want ? PAUSE : PLAY;
  b.setAttribute('aria-label', el._want ? 'Pause the clip' : 'Play the clip');
  el.classList.toggle('is-paused', !el._want);
}

function observer() {
  if (io) return io;
  io = new IntersectionObserver((entries) => {
    for (const e of entries) { e.target._seen = e.isIntersecting; sync(e.target); }
  }, { threshold: 0.2 });
  document.addEventListener('visibilitychange', () => wired.forEach(sync));
  new MutationObserver(() => wired.forEach(sync)).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  // reduced motion switched on: every clip stops on its poster (switched off, clips not paused by hand start again)
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => wired.forEach((el) => {
    if (reducedMotion()) el._want = false; else if (!el._byHand) el._want = true;
    label(el); sync(el);
  }));
  return io;
}

export function wireScreens(root = document) {
  // forget screens that were rendered away (a project page is rebuilt on every visit)
  for (const el of wired) if (!el.isConnected) { wired.delete(el); io && io.unobserve(el); }
  root.querySelectorAll('.scr[data-screen]').forEach((el) => {
    if (wired.has(el)) return;
    wired.add(el);
    const p = proj(el.dataset.screen);
    const v = el.querySelector('video');
    v.muted = true;
    el._want = !reducedMotion();
    el._seen = false;
    label(el);
    el.querySelector('.scr-play').addEventListener('click', (e) => {
      e.preventDefault();
      el._want = !el._want; el._byHand = true;
      label(el); sync(el);
    });
    const open = el.querySelector('button.scr-open');
    if (open) open.addEventListener('click', () => openLive(p, liveUrl(p), open));
    observer().observe(el);
  });
}
