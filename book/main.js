import { EDUCATION, ENTRIES, EXPERIENCE, HONORS, ME, PAPERS, PATENTS, PERSON, fmtDate } from './data.js?v=36'
import { book, length, phase, HOLD } from './timeline.js?v=36'

/**
 * The page around the book: the reading card beside it, which follows the
 * scroll, and the full record below it on paper.
 */

const N = ENTRIES.length
const SCREENS_PER_UNIT = 2.1
ENTRIES.forEach((e, i) => (e.order = i + 1))

const $ = (s, el = document) => el.querySelector(s)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const authors = (list) => list.map((a) => (a === ME ? `<strong>${esc(a)}</strong>` : esc(a))).join(', ')
const pad = (n) => String(n).padStart(2, '0')
const arrow = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4" stroke="currentColor" stroke-width="1.7"/></svg>'

/* ------------------------------------------------------------- the record */

function cite(e) {
  return `<details class="cite"><summary>Cite</summary><pre>${esc(e.bibtex)}</pre><button type="button" class="copy" data-bib="${e.id}">Copy BibTeX</button></details>`
}

function entryLinks(e, i) {
  return `<div class="links">${e.links.map((l, j) => `<a class="${j ? 'ghost' : 'solid'}" href="${l.href}" target="_blank" rel="noopener">${esc(l.label)}${j ? '' : arrow}</a>`).join('')}<a class="ghost book-link" href="#spread-${i + 1}" data-spread="${i}">Open in the book</a>${cite(e)}</div>`
}

function renderRecord() {
  const papers = PAPERS.slice().sort((a, b) => b.date.localeCompare(a.date))
  const patents = PATENTS.slice().sort((a, b) => b.date.localeCompare(a.date))
  const idx = (e) => ENTRIES.indexOf(e)

  $('#pubList').innerHTML = papers
    .map(
      (e) => `<li class="item" id="${e.id}">
      <div class="when"><span>${e.year}</span><small>${esc(e.kindLabel)}</small></div>
      <div class="body">
        <h3><a href="${e.url}" target="_blank" rel="noopener">${esc(e.title)}</a></h3>
        <p class="by">${authors(e.authors)}</p>
        <p class="venue"><em>${esc(e.venueDetail)}</em> · ${fmtDate(e.date, 'long')}</p>
        <p class="what">${esc(e.contribution)}</p>
        ${e.note ? `<p class="note">${esc(e.note)}</p>` : ''}
        ${entryLinks(e, idx(e))}
      </div>
    </li>`
    )
    .join('')

  $('#patList').innerHTML = patents
    .map(
      (e) => `<li class="item" id="${e.id}">
      <div class="when"><span>${e.year}</span><small>Issued</small></div>
      <div class="body">
        <p class="num">${esc(e.number)}</p>
        <h3><a href="${e.url}" target="_blank" rel="noopener">${esc(e.title)}</a></h3>
        <p class="by">${e.authors.length === 1 ? `<strong>${esc(e.authors[0])}</strong>, sole inventor` : `Inventors: ${authors(e.authors)}`}</p>
        <p class="venue">Assignee: ${esc(e.assignee)} · Application ${esc(e.application)}, filed ${fmtDate(e.filed, 'long')}${e.priority ? ` (provisional ${fmtDate(e.priority, 'long')})` : ''} · issued ${fmtDate(e.date, 'long')}</p>
        <p class="what">${esc(e.contribution)}</p>
        ${entryLinks(e, idx(e))}
      </div>
    </li>`
    )
    .join('')

  const rows = (list) =>
    list
      .map(
        (r) => `<li class="row"><div class="when"><span>${esc(r.when)}</span></div><div class="body"><h3>${esc(r.where || r.what)}</h3>${r.where ? `<p class="by">${esc(r.what)}</p>` : ''}${r.detail ? `<p class="what">${esc(r.detail)}</p>` : ''}</div></li>`
      )
      .join('')
  $('#expList').innerHTML = rows(EXPERIENCE)
  $('#eduList').innerHTML = rows(EDUCATION)
  $('#honList').innerHTML = rows(HONORS)

  // one file of BibTeX for the whole record
  const all = ENTRIES.map((e) => e.bibtex).join('\n\n') + '\n'
  const blob = URL.createObjectURL(new Blob([all], { type: 'application/x-bibtex' }))
  for (const a of document.querySelectorAll('[data-bibtex-all]')) {
    a.href = blob
    a.download = 'ghanem-publications.bib'
  }

  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button.copy')
    if (b) {
      const e = ENTRIES.find((x) => x.id === b.dataset.bib)
      try {
        await navigator.clipboard.writeText(e.bibtex)
        b.textContent = 'Copied'
      } catch {
        b.textContent = 'Select the text above to copy'
      }
      setTimeout(() => (b.textContent = 'Copy BibTeX'), 1800)
    }
    const link = ev.target.closest('[data-spread]')
    if (link && trackUsable()) {
      ev.preventDefault()
      goToSpread(+link.dataset.spread)
    }
  })
}

/* --------------------------------------------------------------- the book */

const track = $('#book')
const stage = $('#stage')
const reader = $('#reader')
const cardEl = $('#card')

let webgl = false
try {
  const c = document.createElement('canvas')
  webgl = !!(c.getContext('webgl2') || c.getContext('webgl'))
} catch {
  webgl = false
}
const trackUsable = () => webgl && track && !track.hidden

function coverCard() {
  return `<p class="kicker">${esc(PERSON.name)}</p>
    <span class="rule"></span>
    <h1>Selected Patents<br>&amp; <em>Publications</em></h1>
    <p class="lede">From robotics to fintech.</p>
    `
}

function endCard() {
  return `<p class="kicker">See more</p>
    <span class="rule"></span>
    <h1>Follow <em>along</em></h1>
    <p class="lede">To see more, and to follow along with more of my work.</p>
    <div class="links"><a class="solid" href="https://www.instagram.com/janelle.builds/" target="_blank" rel="noopener">@janelle.builds on Instagram${arrow}</a><a class="ghost" href="https://www.linkedin.com/in/janelle-ghanem/" target="_blank" rel="noopener">LinkedIn</a></div>`
}

function spreadCard(e) {
  const meta = e.kind === 'patent' ? `${e.number} · issued ${fmtDate(e.date)}` : `${e.venue} · ${fmtDate(e.date)}`
  return `<div class="tags"><span class="kicker">${pad(e.order)} / ${pad(N)}</span><span class="tag ${e.kind}">${esc(e.kindLabel)}</span>${e.inventorsNote ? `<span class="tag me">${esc(e.inventorsNote)}</span>` : ''}</div>
    <h2>${esc(e.kind === 'patent' ? e.title.charAt(0).toUpperCase() + e.title.slice(1) : e.title)}</h2>
    <p class="by">${authors(e.authors)} <span class="meta">· ${esc(meta)}</span></p>
    <div class="links">${e.links.map((l, j) => `<a class="${j ? 'ghost' : 'solid'}" href="${l.href}" target="_blank" rel="noopener">${esc(l.label)}${j ? '' : arrow}</a>`).join('')}</div>`
}

/* --------------------------------------------------- callouts on the model */

const layer = document.createElement('div')
layer.id = 'callouts'
layer.setAttribute('aria-hidden', 'true')
layer.innerHTML = '<svg></svg>'
document.body.appendChild(layer)
const svg = layer.firstChild
const scrollHint = document.createElement('div')
scrollHint.className = 'drag-hint scroll-hint'
scrollHint.textContent = 'Scroll to raise the model ↓'
document.body.appendChild(scrollHint)

// on the cover, a bold arrow down the right-hand side says to scroll
const downHint = document.createElement('div')
downHint.className = 'down-hint'
downHint.setAttribute('role', 'img')
downHint.setAttribute('aria-label', 'Scroll down to open the book')
downHint.innerHTML = '<span class="dh-label">Scroll</span><span class="dh-shaft"><i></i></span><span class="dh-head"></span>'
document.body.appendChild(downHint)
const hint = document.createElement('div')
hint.className = 'drag-hint'
hint.textContent = 'Drag to turn it'
layer.appendChild(hint)
let calloutFor = -1
let items = []

function buildCallouts(i) {
  calloutFor = i
  layer.querySelectorAll('.co').forEach((n) => n.remove())
  svg.innerHTML = ''
  const e = ENTRIES[i]
  items = (e?.callouts || []).map(([key, text], n) => {
    const el = document.createElement('div')
    el.className = 'co'
    el.innerHTML = `<b>${n + 1}</b><span>${esc(text)}</span>`
    layer.appendChild(el)
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    dot.setAttribute('r', '4.5')
    svg.append(line, dot)
    return { key, el, line, dot, x: 0, y: 0, shown: false }
  })
}

function placeCallouts(i, pts, rects) {
  if (i !== calloutFor) buildCallouts(i)
  const W = window.innerWidth
  const H = window.innerHeight
  const phone = W < 720
  const cardBox = cardEl.getBoundingClientRect()
  const on = reader.classList.contains('on')
  const vis = items.map((it) => {
    const p = pts.find((q) => q.key === it.key)
    const below = on && p && p.y > cardBox.top - 6 && p.x > cardBox.left && p.x < cardBox.right
    return { it, p, ok: on && p && p.visible && !below && p.x > 0 && p.x < W && p.y > 60 && p.y < H }
  })
  const live = vis.filter((v) => v.ok)
  hint.classList.toggle('on', live.length > 0)
  if (!live.length) {
    items.forEach((it) => it.el.classList.remove('on'))
    svg.querySelectorAll('*').forEach((n) => (n.style.opacity = 0))
    return
  }
  // each label takes the free spot nearest its point: off every part of the model, off the
  // other labels and off the reading card; where nothing is free, the spot that covers least
  const obst = rects || []
  const top = phone ? 64 : 72
  const floor = (on && phone ? cardBox.top : H) - 10
  const card = on && !phone ? cardBox : null
  const placed = []
  const hit = (a, x, y, w, h, m = 0) => Math.max(0, Math.min(x + w + m, a.r) - Math.max(x - m, a.l)) * Math.max(0, Math.min(y + h + m, a.b) - Math.max(y - m, a.t))
  const cost = (x, y, w, h) => {
    let c = 0
    for (const r of obst) c += hit(r, x, y, w, h, 6)
    for (const q of placed) c += hit(q, x, y, w, h, 8) * 1e4
    if (card) c += hit({ l: card.left, t: card.top, r: card.right, b: card.bottom }, x, y, w, h, 12) * 1e4
    return c
  }
  const cx = live.reduce((a, v) => a + v.p.x, 0) / live.length
  live.sort((a, b) => a.p.y - b.p.y)
  for (const v of live) {
    const w = v.it.el.offsetWidth || 180
    const h = v.it.el.offsetHeight || 30
    v.w = w
    v.h = h
    const right = v.p.x >= cx
    const dx = phone ? 28 : 64
    const clampX = (x) => Math.max(12, Math.min(W - w - 12, x))
    const xs = [
      [clampX(right ? v.p.x + dx : v.p.x - dx - w), 0],
      [right ? W - w - 12 : 12, 20],
      [clampX(right ? v.p.x - dx - w : v.p.x + dx), 120],
      [right ? 12 : W - w - 12, 140],
    ]
    let best = null
    const score = (x, y, pen) => {
      const ox = x + w / 2 - v.p.x
      const oy = y + h / 2 - v.p.y
      return cost(x, y, w, h) * 4 + Math.hypot(ox, oy) * 0.5 + pen
    }
    // keep last frame's spot while it is still clear, so labels don't hop
    if (v.it.spot) {
      const [x, y] = v.it.spot
      if (y >= top && y + h <= floor && cost(x, y, w, h) < 1) best = { x, y, s: -1 }
    }
    if (!best)
      for (const [x, pen] of xs)
        for (let y = top; y + h <= floor; y += 8) {
          const s = score(x, y, pen)
          if (!best || s < best.s) best = { x, y, s }
        }
    if (!best) best = { x: xs[0][0], y: top }
    v.lx = best.x
    v.ly = best.y
    v.it.spot = [best.x, best.y]
    placed.push({ l: best.x, t: best.y, r: best.x + w, b: best.y + h })
  }
  for (const v of vis) {
    const { it } = v
    if (!v.ok) {
      it.el.classList.remove('on')
      it.spot = null
      it.line.style.opacity = it.dot.style.opacity = 0
      continue
    }
    it.el.classList.add('on')
    it.el.style.transform = `translate(${v.lx}px, ${v.ly}px)`
    const ay = v.ly + v.h / 2
    const ex = v.lx + v.w / 2 > v.p.x ? v.lx : v.lx + v.w
    it.line.setAttribute('d', `M${v.p.x},${v.p.y} L${ex},${ay}`)
    it.dot.setAttribute('cx', v.p.x)
    it.dot.setAttribute('cy', v.p.y)
    it.line.style.opacity = it.dot.style.opacity = 1
  }
}

let shownKey = null
function setCard(key) {
  if (key === shownKey) return
  shownKey = key
  if (key === null) {
    reader.classList.remove('on')
    return
  }
  const html = key === 'cover' ? coverCard() : key === 'end' ? endCard() : spreadCard(ENTRIES[key])
  reader.classList.toggle('spread', typeof key === 'number')
  reader.classList.toggle('end', key === 'end')
  cardEl.classList.remove('in')
  // let the old words go before the new ones come in
  requestAnimationFrame(() => {
    cardEl.innerHTML = html
    cardEl.dataset.key = key
    void cardEl.offsetWidth
    cardEl.classList.add('in')
    reader.classList.add('on')
  })
}

function goToSpread(i) {
  const total = track.offsetHeight - window.innerHeight
  const s = 1 + i + HOLD
  const y = track.getBoundingClientRect().top + window.scrollY + (s / length(N)) * total
  window.scrollTo({ top: y, behavior: Math.abs(y - window.scrollY) > window.innerHeight * 6 ? 'auto' : 'smooth' })
}

function startBook() {
  track.style.height = `${(length(N) * SCREENS_PER_UNIT + 1) * 100}vh`
  // spread anchors, so /#spread-3 opens the book at the third entry
  ENTRIES.forEach((e, i) => {
    const a = document.createElement('span')
    a.id = `spread-${i + 1}`
    a.className = 'anchor'
    a.style.top = `${((1 + i + HOLD) / length(N)) * 100 * ((length(N) * SCREENS_PER_UNIT) / (length(N) * SCREENS_PER_UNIT + 1))}%`
    track.appendChild(a)
  })


  let ctl = null
  const stats = `${PAPERS.length} PAPERS  ·  ${PATENTS.length} US PATENTS`
  import('./scene.js?v=36')
    .then(({ createBook }) => {
      ctl = createBook($('#bookCanvas'), ENTRIES, { stats, onReady: () => stage.classList.add('ready'), onCallouts: (i, pts, rects) => placeCallouts(i, pts, rects) })
    })
    .catch((err) => {
      console.error(err)
      track.hidden = true
      reader.hidden = true
    })

  let visible = true
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting
    ctl?.setActive(visible)
    if (!visible) {
      setCard(null)
      placeCallouts(-1, [])
    }
  }, { rootMargin: '120px' }).observe(track)

  const read = () => {
    requestAnimationFrame(read)
    if (!visible) return
    const total = track.offsetHeight - window.innerHeight
    const p = total > 0 ? Math.min(1, Math.max(0, -track.getBoundingClientRect().top / total)) : 0
    book.target = p * length(N)
    const ph = phase(book.target, N)
    setCard(ph.caption === 'cover' ? null : ph.caption)
    // on an open, flat spread, say how to raise its model
    const flat = ph.open > 0.98 && ph.flip < 0 && ph.rise < 0.04 && ph.t < 0.3
    scrollHint.classList.toggle('on', flat && visible)
    downHint.classList.toggle('on', visible && book.target < 0.04)
    // tell the camera how much of the screen the card takes, so it frames around it
    if (ctl) {
      const W = window.innerWidth
      const H = window.innerHeight
      const r = cardEl.getBoundingClientRect()
      const on = reader.classList.contains('on') && !reader.classList.contains('end') && r.height > 0
      const atBottom = reader.classList.contains('spread') || W < 900
      ctl.setInsets({
        top: 72,
        bottom: on && atBottom ? Math.max(0, H - r.top + 8) : 12,
        left: on && !atBottom ? r.right + 8 : 0,
        right: 0,
      })
    }
  }
  requestAnimationFrame(read)

  if (/^#spread-\d+$/.test(location.hash)) {
    const i = +location.hash.slice(8) - 1
    if (i >= 0 && i < N) setTimeout(() => goToSpread(i), 50)
  }
}

// always open on the closed book, not wherever the last visit was scrolled to.
// The browser (or the page hosting this one) can restore an old scroll position
// after load, so hold the page at the top until the reader scrolls themselves.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
if (!/^#spread-\d+$/.test(location.hash)) {
  let held = true
  const release = () => { held = false }
  for (const ev of ['wheel', 'touchstart', 'keydown', 'pointerdown']) window.addEventListener(ev, release, { once: true, passive: true })
  const hold = () => { if (held && window.scrollY !== 0) window.scrollTo(0, 0) }
  hold()
  window.addEventListener('scroll', hold, { passive: true })
  window.addEventListener('load', hold)
  window.addEventListener('pageshow', hold)
  setTimeout(() => { held = false; window.removeEventListener('scroll', hold) }, 20000)
}

if ($('#pubList')) renderRecord()
if (webgl && track) startBook()
else {
  if (track) track.hidden = true
  if (reader) reader.hidden = true
  document.body.classList.add('no-book')
}
