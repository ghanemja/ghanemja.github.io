// Small helpers shared by every module.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

// projects.json uses **bold** in a couple of places; nothing else is markup.
export const md = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
export const plain = (s) => String(s ?? '').replace(/\*\*(.+?)\*\*/g, '$1');

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isPhone = () => window.matchMedia('(max-width: 999px)').matches;
export const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

// The 640px copy of a project image, for stamps and small cards (a screen's poster has its own in media/screens/thumbs).
export const thumb = (src) => (src && /^media\/(screens\/)?[^/]+\.jpg$/.test(src) ? src.replace(/^media\/(screens\/)?/, 'media/$1thumbs/') : src);

// A stable pseudo-random number in [0, 1) from a string, so jitter stays put between visits.
export function hashRand(str, salt = 0) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 2246822507); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function scrollToEl(el, opts = {}) {
  if (!el) return;
  el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: opts.block || 'start' });
}

// Image or poster of a project's main media, if it has one.
export function mediaStill(p) {
  const m = p.media || {};
  if (m.type === 'image') return { src: m.src, alt: m.alt, pos: m.pos };
  if (m.type === 'video') return { src: m.poster, alt: m.alt, pos: m.pos };
  // a long strip (wider than 4:1, like the PLC ladder rung) crops to a blank band in a card, so it is skipped
  const g = (p.gallery || []).find((x) => (x.type === 'image' || x.poster) && !(x.w && x.h && x.w / x.h > 4));
  if (g) return { src: g.type === 'image' ? g.src : g.poster, alt: g.alt };
  if (p.screen) return { src: p.screen.poster, alt: p.screen.alt };
  return null;
}

export const TILE_COLORS = {
  coral: ['#FFE3D6', '#B5462B'],
  mint: ['#D9F1EA', '#1F6F62'],
  yolk: ['#FFF1C7', '#8A6412'],
  blush: ['#F9DDE6', '#9C3D5E'],
  frame: ['#E6EAF4', '#33427A']
};
