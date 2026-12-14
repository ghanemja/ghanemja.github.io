/**
 * Where the reader is in the book. Scroll sets `target`; the scene eases `s`
 * toward it, so a flick of the wheel turns a page rather than snapping it.
 *
 * s in [0, 1): the cover opens.
 * s in [1 + k, 2 + k): spread k — the model rises, holds, sinks, and the page
 * turns to spread k + 1. The last spread folds its model away instead and
 * leaves the closing card ('end').
 */
export const book = { target: 0, s: 0 }

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const ease = (x) => {
  const k = clamp01(x)
  return k * k * (3 - 2 * k)
}

// each spread: lie flat a moment, then the model rises with the reader's scroll,
// then the camera moves in, then it all folds away and the page turns
export const RISE = [0.05, 0.24]
export const ZOOM = [0.26, 0.4]
// a hold with the model up, to look at it and turn it (short, so the next
// spread is never far)
export const SINK = [0.7, 0.82]
export const FLIP = [0.84, 1.0]
// past the last spread: the closing card
export const END = 0.85
// where a link to a spread lands: in the hold, the model up
export const HOLD = 0.52

export function phase(s, n) {
  if (s < 1) return { open: ease((s - 0.2) / 0.7), k: 0, t: 0, rise: 0, zoom: 0, flip: -1, caption: s < 0.55 ? 'cover' : null }
  const k = Math.min(n - 1, Math.floor(s - 1))
  const t = s - 1 - k
  const last = k === n - 1
  const up = ease((t - RISE[0]) / (RISE[1] - RISE[0]))
  const down = ease((t - SINK[0]) / (SINK[1] - SINK[0]))
  const flip = !last && t > FLIP[0] ? clamp01((t - FLIP[0]) / (FLIP[1] - FLIP[0])) : -1
  const zoom = ease((t - ZOOM[0]) / (ZOOM[1] - ZOOM[0]))
  return { open: 1, k, t, rise: up * (1 - down), zoom: zoom * (1 - down), flip, caption: last && t > END ? 'end' : t > 0.03 && t < (last ? SINK[0] : FLIP[0]) ? k : null }
}

/** total scroll length, in units of s */
export const length = (n) => n + 1

/* the block of pages: the left stack thickens a leaf at a time as you read */
export const B = 0.05 // board
export const T = 0.26 // all the pages
export const DIP = 0.045 // how far the pages fall into the gutter
export const LEAF = 0.012
export const leftThickness = (k) => 0.07 + LEAF * k
export const rightThickness = (k) => T - leftThickness(k)
