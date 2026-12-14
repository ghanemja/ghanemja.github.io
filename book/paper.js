import * as THREE from 'three'
import { ME, fmtDate } from './data.js?v=32'

/**
 * Everything printed in the book is drawn here, onto canvases: the paper,
 * the figure pages, the facing text pages, the cloth of the cover and the
 * oak of the desk. Nothing is downloaded but the figures.
 */
export const PAGE_W = 3.1
export const PAGE_H = 4.0 // a US letter sheet, 8.5 x 11

const PAPER = '#f4f1ea'
const INK = '#1e1b2e'
const ACCENT = '#c8492a'
const DISPLAY = 'Newsreader, Georgia, serif'
const SANS = 'Inter, sans-serif'
const MONO = '"IBM Plex Mono", ui-monospace, monospace'

export const FONTS = [`600 40px ${DISPLAY}`, `500 40px ${DISPLAY}`, `400 20px ${SANS}`, `700 20px ${SANS}`, `italic 400 20px ${SANS}`, `500 16px ${MONO}`]

export const canvas = (w, h = w) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')]
}

/** deterministic, so the desk looks the same on every reload */
export function rng(seed) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

const tex = (c, { srgb = true, aniso = 8 } = {}) => {
  const t = new THREE.CanvasTexture(c)
  t.anisotropy = aniso
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  return t
}

function heightToNormal(src, strength = 2) {
  const w = src.width
  const h = src.height
  const s = src.getContext('2d').getImageData(0, 0, w, h).data
  const [c, g] = canvas(w, h)
  const out = g.createImageData(w, h)
  const o = out.data
  const H = (x, y) => s[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength
      const dy = (H(x, y + 1) - H(x, y - 1)) * strength
      const inv = 1 / Math.hypot(dx, dy, 1)
      const i = (y * w + x) * 4
      o[i] = (-dx * inv * 0.5 + 0.5) * 255
      o[i + 1] = (dy * inv * 0.5 + 0.5) * 255
      o[i + 2] = (inv * 0.5 + 0.5) * 255
      o[i + 3] = 255
    }
  }
  g.putImageData(out, 0, 0)
  return c
}

/** The tooth of uncoated stock as a tiling normal map: fine grain, felt marks and a few fibres. */
let toothTex = null
export function paperTooth() {
  if (toothTex) return toothTex
  const n = 512
  const [c, g] = canvas(n, n)
  const r = rng(77)
  const img = g.createImageData(n, n)
  // fine grain: white noise softened by a few octaves of value noise
  const oct = [8, 32, 128].map((cells) => {
    const v = new Float32Array(cells * cells).map(() => r())
    return { cells, v }
  })
  const sample = ({ cells, v }, x, y) => {
    const fx = (x / n) * cells
    const fy = (y / n) * cells
    const x0 = Math.floor(fx) % cells
    const y0 = Math.floor(fy) % cells
    const x1 = (x0 + 1) % cells
    const y1 = (y0 + 1) % cells
    const tx = fx - Math.floor(fx)
    const ty = fy - Math.floor(fy)
    const a = v[y0 * cells + x0] * (1 - tx) + v[y0 * cells + x1] * tx
    const b = v[y1 * cells + x0] * (1 - tx) + v[y1 * cells + x1] * tx
    return a * (1 - ty) + b * ty
  }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const h = 0.2 * sample(oct[0], x, y) + 0.3 * sample(oct[1], x, y) + 0.3 * sample(oct[2], x, y) + 0.2 * r()
      const i = (y * n + x) * 4
      img.data[i] = img.data[i + 1] = img.data[i + 2] = h * 255
      img.data[i + 3] = 255
    }
  g.putImageData(img, 0, 0)
  g.lineWidth = 1.2
  for (let i = 0; i < 260; i++) {
    const x = r() * n
    const y = r() * n
    const a = r() * Math.PI
    const l = 6 + r() * 18
    g.strokeStyle = `rgba(255,255,255,${0.25 + r() * 0.3})`
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + Math.cos(a + 0.7) * l * 0.5, y + Math.sin(a + 0.7) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l)
    g.stroke()
  }
  toothTex = tex(heightToNormal(c, 2.2), { srgb: false, aniso: 8 })
  toothTex.wrapS = toothTex.wrapT = THREE.RepeatWrapping
  toothTex.repeat.set(5, 6.5)
  return toothTex
}

/** Uncoated stock: a warm white, a little cloud in it and a few fibres. */
function paper(g, w, h, seed = 1, gutter = 'left') {
  const r = rng(seed)
  g.fillStyle = PAPER
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < 160; i++) {
    const x = r() * w
    const y = r() * h
    const rad = (0.04 + r() * 0.12) * w
    const grad = g.createRadialGradient(x, y, 0, x, y, rad)
    const a = 0.018 + r() * 0.02
    grad.addColorStop(0, r() > 0.5 ? `rgba(120,104,80,${a})` : `rgba(255,255,255,${a * 1.6})`)
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = grad
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2)
  }
  g.lineWidth = Math.max(1, w / 1400)
  for (let i = 0; i < 2400; i++) {
    const x = r() * w
    const y = r() * h
    const a = r() * Math.PI
    const l = (0.004 + r() * 0.01) * w
    g.strokeStyle = `rgba(90,80,64,${0.04 + r() * 0.08})`
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l)
    g.stroke()
  }
  // the inner margin darkens where the page turns down into the binding
  const grad = g.createLinearGradient(gutter === 'left' ? 0 : w, 0, gutter === 'left' ? w * 0.12 : w * 0.88, 0)
  grad.addColorStop(0, 'rgba(70,58,40,0.16)')
  grad.addColorStop(1, 'rgba(70,58,40,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, w, h)
  const edge = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.56)
  edge.addColorStop(0, 'rgba(110,92,64,0)')
  edge.addColorStop(1, 'rgba(110,92,64,0.08)')
  g.fillStyle = edge
  g.fillRect(0, 0, w, h)
}

function wrap(g, text, maxWidth) {
  const words = text.split(/\s+/)
  const lines = []
  let line = ''
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (g.measureText(test).width > maxWidth && line) {
      lines.push(line)
      line = w
    } else line = test
  }
  if (line) lines.push(line)
  return lines
}

function folio(g, w, h, n, side, note) {
  const s = w / 1024
  g.font = `500 ${15 * s}px ${MONO}`
  g.fillStyle = 'rgba(30,27,46,0.5)'
  g.textBaseline = 'alphabetic'
  const y = h - 58 * s
  if (side === 'left') {
    g.textAlign = 'left'
    g.fillText(String(n), 92 * s, y)
    g.fillText('JANELLE GHANEM  ·  PUBLICATIONS & PATENTS', 150 * s, y)
  } else {
    g.textAlign = 'right'
    g.fillText(String(n), w - 92 * s, y)
    g.fillText(note, w - 150 * s, y)
  }
  g.textAlign = 'left'
}

/**
 * The right-hand page: the figure exactly as it was published, printed onto
 * the paper (multiplied, so its white is the paper's white). Returns the
 * texture, the figure's ink alone on clear film (what lifts off the page),
 * and where on the page the figure sits, so the model can stand on it.
 */
export function drawingPage(img, entry, n, px = 1024) {
  const w = px
  const h = Math.round((px * PAGE_H) / PAGE_W)
  const [c, g] = canvas(w, h)
  paper(g, w, h, 11 + n * 7, 'left')
  const s = w / 1024
  const mx = 0.09 * w
  const top = 0.1 * h
  const bottom = 0.84 * h
  const boxW = w - mx * 2
  const boxH = bottom - top
  const k = Math.min(boxW / img.width, boxH / img.height)
  const iw = img.width * k
  const ih = img.height * k
  const x = (w - iw) / 2 + 0.01 * w
  const y = top + (boxH - ih) * 0.42
  g.save()
  g.globalCompositeOperation = 'multiply'
  g.filter = 'contrast(1.4) brightness(1.04)'
  const thick = Math.max(0.5, 0.5 * s)
  for (const [dx, dy] of [[0, 0], [thick, 0], [0, thick]]) g.drawImage(img, x + dx, y + dy, iw, ih)
  g.restore()
  // the sheet's own header, as the patent office or the journal set it
  g.font = `500 ${15 * s}px ${MONO}`
  g.fillStyle = 'rgba(30,27,46,0.55)'
  const head = entry.kind === 'patent' ? `${entry.number}  ·  ${entry.sheetNo}` : `${entry.year}  ·  ${entry.short.toUpperCase()}`
  g.fillText(head, 0.09 * w, 0.065 * h)
  g.textAlign = 'right'
  g.fillText(entry.fig.toUpperCase(), w - 0.09 * w, 0.065 * h)
  g.textAlign = 'left'
  folio(g, w, h, n, 'right', entry.sheetNote || (entry.kind === 'patent' ? 'DRAWINGS AS FILED' : 'FIGURE AS PUBLISHED'))

  const [ic, ig] = canvas(Math.ceil(iw + 4), Math.ceil(ih + 4))
  ig.fillStyle = '#fff'
  ig.fillRect(0, 0, ic.width, ic.height)
  ig.filter = 'contrast(1.4) brightness(1.04)'
  for (const [dx, dy] of [[0, 0], [thick, 0], [0, thick]]) ig.drawImage(img, 1 + dx, 1 + dy, iw, ih)
  const px2 = ig.getImageData(0, 0, ic.width, ic.height)
  const d = px2.data
  for (let i = 0; i < d.length; i += 4) {
    const a = 255 - (d[i] + d[i + 1] + d[i + 2]) / 3
    d[i] = 30
    d[i + 1] = 27
    d[i + 2] = 46
    d[i + 3] = Math.min(255, a * 1.3)
  }
  ig.putImageData(px2, 0, 0)
  const ink = tex(ic)

  return { map: tex(c), ink, figure: [(x + iw / 2) / w, (y + ih / 2) / h], size: [iw / w, ih / h] }
}

/** Authors on one line or several, with Janelle set in bold. */
function authorLines(g, names, col, s, size) {
  const parts = names.map((n, i) => ({ text: n + (i < names.length - 1 ? ', ' : ''), me: n === ME }))
  const lines = [[]]
  let x = 0
  for (const p of parts) {
    g.font = `${p.me ? 700 : 400} ${size * s}px ${SANS}`
    const pw = g.measureText(p.text).width
    if (x + pw > col && lines[lines.length - 1].length) {
      lines.push([])
      x = 0
    }
    lines[lines.length - 1].push({ ...p, x, w: pw })
    x += pw
  }
  return lines
}

/**
 * The left-hand page: what the work is and what it did, set the way the
 * rest of the site is set. The card beside the book carries the same words
 * for reading; this is the page they are printed on.
 */
export function textPage(entry, n, total, px = 1024) {
  const w = px
  const h = Math.round((px * PAGE_H) / PAGE_W)
  const [c, g] = canvas(w, h)
  paper(g, w, h, 5 + n * 13, 'right')
  const s = w / 1024
  const L = 100 * s
  const R = w - 120 * s
  const col = R - L
  let y = 150 * s
  g.textBaseline = 'alphabetic'

  g.fillStyle = ACCENT
  g.font = `500 ${16 * s}px ${MONO}`
  g.fillText(`${String(entry.order).padStart(2, '0')} / ${String(total).padStart(2, '0')}   ·   ${entry.kindLabel.toUpperCase()}   ·   ${entry.year}`, L, y)
  y += 70 * s

  g.fillStyle = INK
  if (entry.kind === 'patent') {
    g.font = `600 ${60 * s}px ${DISPLAY}`
    g.fillText(entry.number, L, y)
    y += 58 * s
    g.font = `600 ${31 * s}px ${DISPLAY}`
    for (const line of wrap(g, entry.title, col)) {
      g.fillText(line, L, y)
      y += 39 * s
    }
  } else {
    g.font = `600 ${44 * s}px ${DISPLAY}`
    const lines = wrap(g, entry.title, col)
    const size = lines.length > 3 ? 36 : 44
    g.font = `600 ${size * s}px ${DISPLAY}`
    for (const line of wrap(g, entry.title, col)) {
      g.fillText(line, L, y)
      y += size * 1.12 * s
    }
  }
  y += 12 * s

  // authors, Janelle in bold
  g.fillStyle = 'rgba(30,27,46,0.86)'
  for (const line of authorLines(g, entry.authors, col, s, 21)) {
    for (const p of line) {
      g.font = `${p.me ? 700 : 400} ${21 * s}px ${SANS}`
      g.fillStyle = p.me ? INK : 'rgba(30,27,46,0.72)'
      g.fillText(p.text, L + p.x, y)
    }
    y += 30 * s
  }
  g.font = `italic 400 ${19 * s}px ${SANS}`
  g.fillStyle = 'rgba(30,27,46,0.6)'
  const where = entry.kind === 'patent' ? `Assignee: ${entry.assignee}  ·  issued ${fmtDate(entry.date)}` : `${entry.venue}  ·  ${fmtDate(entry.date)}`
  for (const line of wrap(g, where, col)) {
    g.fillText(line, L, y)
    y += 28 * s
  }
  y += 20 * s
  g.fillStyle = 'rgba(30,27,46,0.85)'
  g.fillRect(L, y, col, 2 * s)
  y += 58 * s

  const para = (label, text, colour, ink, size) => {
    g.fillStyle = colour
    g.font = `500 ${15 * s}px ${MONO}`
    g.fillText(label, L, y)
    y += 36 * s
    g.fillStyle = ink
    g.font = `400 ${size * s}px ${SANS}`
    for (const line of wrap(g, text, col)) {
      g.fillText(line, L, y)
      y += size * 1.5 * s
    }
    y += 30 * s
  }
  para('THE PROBLEM', entry.problem, 'rgba(30,27,46,0.5)', 'rgba(30,27,46,0.66)', 22)
  para(entry.kind === 'patent' ? 'THE INVENTION' : 'WHAT WE DID', entry.contribution, ACCENT, INK, 22)

  // the numbers, set as a table
  if (y < h - 300 * s) {
    g.fillStyle = 'rgba(30,27,46,0.25)'
    g.fillRect(L, y, col, 1.5 * s)
    y += 44 * s
    g.fillStyle = 'rgba(30,27,46,0.5)'
    g.font = `500 ${15 * s}px ${MONO}`
    g.fillText(entry.kind === 'patent' ? 'ON THE RECORD' : 'IN NUMBERS', L, y)
    y += 40 * s
    for (const [k, v] of entry.numbers) {
      if (y > h - 120 * s) break
      g.font = `500 ${16 * s}px ${MONO}`
      g.fillStyle = 'rgba(30,27,46,0.55)'
      g.fillText(k.toUpperCase(), L, y)
      g.font = `400 ${19 * s}px ${SANS}`
      g.fillStyle = INK
      const vl = wrap(g, v, col * 0.66)
      g.textAlign = 'right'
      for (const [i, line] of vl.entries()) g.fillText(line, R, y + i * 26 * s)
      g.textAlign = 'left'
      y += (vl.length * 26 + 14) * s
    }
  }
  folio(g, w, h, n, 'left')
  return { map: tex(c) }
}

/** Inside of the boards: a pale drafting grid. */
export function endpaper(px = 512) {
  const [c, g] = canvas(px, Math.round((px * PAGE_H) / PAGE_W))
  const w = c.width
  const h = c.height
  g.fillStyle = '#e6dfd0'
  g.fillRect(0, 0, w, h)
  const step = w / 22
  for (let i = 0; i * step < Math.max(w, h); i++) {
    g.fillStyle = i % 5 === 0 ? 'rgba(200,73,42,0.2)' : 'rgba(200,73,42,0.08)'
    g.fillRect(i * step, 0, i % 5 === 0 ? 1.5 : 1, h)
    g.fillRect(0, i * step, w, i % 5 === 0 ? 1.5 : 1)
  }
  return tex(c)
}

export const CLOTH = '#25203a'

/**
 * Book cloth, and a single canvas that carries both its roughness (green)
 * and metalness (blue): the title is stamped in gold foil, the only thing on
 * the cover that should catch the light.
 */
export function cover(px = 1024, stats = '') {
  const w = px
  const h = Math.round((px * (PAGE_H + 0.16)) / (PAGE_W + 0.08))
  const [c, g] = canvas(w, h)
  const [cr, gr] = canvas(w, h)
  const r = rng(77)
  g.fillStyle = CLOTH
  g.fillRect(0, 0, w, h)
  for (let y = 0; y < h; y += 2) {
    g.fillStyle = `rgba(255,255,255,${0.015 + r() * 0.025})`
    g.fillRect(0, y, w, 1)
  }
  for (let x = 0; x < w; x += 2) {
    g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.04})`
    g.fillRect(x, 0, 1, h)
  }
  gr.fillStyle = 'rgb(0,225,0)'
  gr.fillRect(0, 0, w, h)

  const s = w / 1024
  const stamp = (draw) => {
    g.save()
    g.fillStyle = '#f0cf7e'
    g.strokeStyle = '#f0cf7e'
    draw(g)
    g.restore()
    gr.save()
    gr.fillStyle = 'rgb(0,80,150)'
    gr.strokeStyle = 'rgb(0,80,150)'
    draw(gr)
    gr.restore()
  }
  stamp((x) => {
    x.textAlign = 'center'
    x.font = `600 ${30 * s}px ${MONO}`
    x.fillText('J A N E L L E   G H A N E M', w / 2, 250 * s)
    x.fillRect(w / 2 - 200 * s, 292 * s, 400 * s, 2.5 * s)
    x.font = `italic 500 ${66 * s}px ${DISPLAY}`
    x.fillText('Selected', w / 2, 420 * s)
    x.font = `600 ${104 * s}px ${DISPLAY}`
    x.fillText('Patents &', w / 2, 530 * s)
    x.fillText('Publications', w / 2, 636 * s)
    x.fillRect(w / 2 - 60 * s, 700 * s, 120 * s, 2.5 * s)
    x.font = `italic 500 ${44 * s}px ${DISPLAY}`
    x.fillText('From robotics to fintech', w / 2, 790 * s)
    x.lineWidth = 3 * s
    x.strokeRect(70 * s, 70 * s, w - 140 * s, h - 140 * s)
    x.lineWidth = 1.2 * s
    x.strokeRect(86 * s, 86 * s, w - 172 * s, h - 172 * s)
    x.font = `600 ${22 * s}px ${MONO}`
    x.fillText(stats, w / 2, h - 210 * s)
    x.fillText('2022 — 2026', w / 2, h - 160 * s)
  })
  const map = tex(c)
  const pbr = tex(cr, { srgb: false })
  for (const t of [map, pbr]) {
    t.center.set(0.5, 0.5)
    t.rotation = Math.PI
  }
  return { map, pbr }
}

/** Fore-edge of a block of pages: fine lines, not quite even. */
export function pageEdge() {
  const [c, g] = canvas(8, 256)
  const r = rng(5)
  for (let y = 0; y < 256; y++) {
    const v = 226 + r() * 20
    g.fillStyle = `rgb(${v},${v - 4},${v - 12})`
    g.fillRect(0, y, 8, 1)
    if (r() > 0.86) {
      g.fillStyle = 'rgba(80,66,46,0.18)'
      g.fillRect(0, y, 8, 1)
    }
  }
  const t = tex(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/**
 * Oak boards, quarter-sawn and finished. Each plank has its own colour and
 * figure; the grain is a stack of growth rings bent by low-frequency noise,
 * with pores dragged along it.
 */
export function oak(px = 2048, { planks = 6, base: tones, joints = true, period: per = [7, 9] } = {}) {
  const w = px
  const h = px
  const [c, g] = canvas(w, h)
  const [hc, hg] = canvas(w, h)
  const r = rng(21)
  const img = g.createImageData(w, h)
  const d = img.data
  const himg = hg.createImageData(w, h)
  const hd = himg.data
  const ph = h / planks
  const base = tones || [
    [122, 84, 56],
    [108, 73, 47],
    [131, 92, 62],
    [100, 67, 43],
    [117, 80, 52],
    [126, 88, 59],
  ]
  for (let p = 0; p < planks; p++) {
    const ripple = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28]
    const period = per[0] + r() * per[1]
    const warp = [r() * 6.28, r() * 6.28, 0.02 + r() * 0.03, 0.05 + r() * 0.05]
    const cb = base[p]
    const joint = r() * w
    for (let yy = 0; yy < ph; yy++) {
      const y = Math.floor(p * ph + yy)
      for (let x = 0; x < w; x++) {
        const fx = x / w
        const off =
          Math.sin(fx * 6.28 + ripple[0]) * 18 +
          Math.sin(fx * 6.28 * 3 + ripple[1]) * 6 +
          Math.sin(fx * 6.28 * 7 + ripple[2] + yy * 0.01) * 2 +
          Math.sin(fx * 6.28 * 2 + ripple[3]) * yy * 0.06
        const yw = yy + Math.sin(yy * warp[2] + warp[0]) * 14 + Math.sin(yy * warp[3] + warp[1] + fx * 3) * 5
        const ring = (yw + off) / period
        const f = ring - Math.floor(ring)
        const late = Math.pow(Math.max(0, Math.sin(f * Math.PI)), 9)
        const flake = Math.pow(Math.max(0, Math.sin((x * 0.013 + yy * 0.21 + ripple[2]) * 1.7)), 30) * 0.5
        const drift = 1 + Math.sin(fx * 6.28 * 1.3 + ripple[3]) * 0.05 + Math.sin(fx * 6.28 * 4.1 + ripple[1]) * 0.025
        const k = (1 - late * 0.26 + flake * 0.06) * drift
        const i = (y * w + x) * 4
        d[i] = cb[0] * k
        d[i + 1] = cb[1] * k
        d[i + 2] = cb[2] * k * 0.98
        d[i + 3] = 255
        const hv = 150 - late * 40
        hd[i] = hd[i + 1] = hd[i + 2] = hv
        hd[i + 3] = 255
      }
    }
    for (let yy = 0; joints && yy < ph; yy++) {
      const y = Math.floor(p * ph + yy)
      for (let dx = -1; dx <= 1; dx++) {
        const x = Math.floor(joint + dx + w) % w
        const i = (y * w + x) * 4
        d[i] *= 0.62
        d[i + 1] *= 0.6
        d[i + 2] *= 0.58
        hd[i] = hd[i + 1] = hd[i + 2] = 40
      }
    }
  }
  g.putImageData(img, 0, 0)
  hg.putImageData(himg, 0, 0)
  for (let i = 0; i < 26000 * (w / 2048) ** 2; i++) {
    const x = r() * w
    const y = r() * h
    const l = 3 + r() * 14
    g.fillStyle = `rgba(40,24,12,${0.08 + r() * 0.12})`
    g.fillRect(x, y, l, 1)
    hg.fillStyle = 'rgba(0,0,0,0.5)'
    hg.fillRect(x, y, l, 1)
  }
  for (let p = 0; p <= planks; p++) {
    const y = Math.round(p * ph)
    g.fillStyle = joints ? 'rgba(24,14,6,0.7)' : 'rgba(24,14,6,0.18)'
    g.fillRect(0, y - 1, w, joints ? 2 : 1)
    hg.fillStyle = joints ? '#000' : 'rgba(0,0,0,0.35)'
    hg.fillRect(0, y - (joints ? 2 : 1), w, joints ? 4 : 2)
  }
  const map = tex(c, { aniso: 16 })
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  const [small, sg] = canvas(px / 2, px / 2)
  sg.drawImage(hc, 0, 0, px / 2, px / 2)
  const normal = tex(heightToNormal(small, 1.6), { srgb: false, aniso: 16 })
  normal.wrapS = normal.wrapT = THREE.RepeatWrapping
  return { map, normal }
}

/** Etched scale for the steel rule: millimetres along one edge, half-mm along the other. */
export function ruleScale() {
  const [c, g] = canvas(2048, 160)
  g.fillStyle = '#9aa3ad'
  g.fillRect(0, 0, 2048, 160)
  const r = rng(9)
  for (let i = 0; i < 400; i++) {
    g.fillStyle = `rgba(255,255,255,${r() * 0.08})`
    g.fillRect(0, r() * 160, 2048, 1)
  }
  g.fillStyle = '#1b1f24'
  const mm = 2048 / 310
  for (let i = 0; i <= 300; i++) {
    const x = 20 + i * mm
    const l = i % 10 === 0 ? 46 : i % 5 === 0 ? 32 : 20
    g.fillRect(x, 0, 2, l)
    if (i % 10 === 0) {
      g.font = `600 26px ${SANS}`
      g.textAlign = 'center'
      g.fillText(String(i / 10), x, 80)
    }
  }
  for (let i = 0; i <= 600; i++) {
    const x = 20 + (i * mm) / 2
    g.fillRect(x, 160 - (i % 2 ? 12 : 18), 1.5, 18)
  }
  return tex(c)
}
