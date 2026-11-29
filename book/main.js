import { EDUCATION, ENTRIES, EXPERIENCE, HONORS, ME, PAPERS, PATENTS, PERSON, fmtDate } from './data.js'
import { book, length, phase } from './timeline.js'

/**
 * The page around the book: the reading card beside it, which follows the
 * scroll, and the full record below it on paper.
 */

const N = ENTRIES.length
const SCREENS_PER_UNIT = 1.35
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
  return `<p class="kicker">Publications &amp; patents</p>
    <h1>${esc(PERSON.name)}</h1>
    <p class="lede">${PAPERS.length} papers and ${PATENTS.length} issued US patents, each opened to the figure it was published with, and the thing that figure shows standing up off the page.</p>
    <p class="role">${esc(PERSON.role)}</p>
    <div class="hint"><span>Scroll to open the book</span><a href="#record">or skip to the full record</a></div>`
}

function spreadCard(e) {
  const meta = e.kind === 'patent' ? `${e.number} · issued ${fmtDate(e.date)} · ${e.fig}` : `${e.venue} · ${fmtDate(e.date)} · ${e.fig}`
  return `<div class="tags"><span class="kicker">${pad(e.order)} / ${pad(N)}</span><span class="tag ${e.kind}">${esc(e.kindLabel)}</span>${e.inventorsNote ? `<span class="tag me">${esc(e.inventorsNote)}</span>` : ''}</div>
    <h2>${esc(e.kind === 'patent' ? e.title.charAt(0).toUpperCase() + e.title.slice(1) : e.title)}</h2>
    <p class="by">${authors(e.authors)}</p>
    <p class="meta">${esc(meta)}</p>
    <div class="shows"><p class="kicker mute">What the figure shows</p><p>${esc(e.shows)}</p></div>
    <p class="did">${esc(e.contribution)}</p>
    ${e.modelNote ? `<p class="model"><span class="kicker mute">In the model</span>${esc(e.modelNote)}</p>` : ''}
    <div class="links">${e.links.map((l, j) => `<a class="${j ? 'ghost' : 'solid'}" href="${l.href}" target="_blank" rel="noopener">${esc(l.label)}${j ? '' : arrow}</a>`).join('')}<a class="ghost" href="#${e.id}">In the record</a></div>`
}

let shownKey = null
function setCard(key) {
  if (key === shownKey) return
  shownKey = key
  if (key === null) {
    reader.classList.remove('on')
    return
  }
  const html = key === 'cover' ? coverCard() : spreadCard(ENTRIES[key])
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
  const s = 1 + i + 0.48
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
    a.style.top = `${((1 + i + 0.48) / length(N)) * 100 * ((length(N) * SCREENS_PER_UNIT) / (length(N) * SCREENS_PER_UNIT + 1))}%`
    track.appendChild(a)
  })

  let ctl = null
  const stats = `${PAPERS.length} PAPERS  ·  ${PATENTS.length} US PATENTS`
  import('./scene.js')
    .then(({ createBook }) => {
      ctl = createBook($('#bookCanvas'), ENTRIES, { stats, onReady: () => stage.classList.add('ready') })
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
    if (!visible) setCard(null)
  }, { rootMargin: '120px' }).observe(track)

  const read = () => {
    requestAnimationFrame(read)
    if (!visible) return
    const total = track.offsetHeight - window.innerHeight
    const p = total > 0 ? Math.min(1, Math.max(0, -track.getBoundingClientRect().top / total)) : 0
    book.target = p * length(N)
    const ph = phase(book.target, N)
    setCard(ph.caption)
  }
  requestAnimationFrame(read)

  if (/^#spread-\d+$/.test(location.hash)) {
    const i = +location.hash.slice(8) - 1
    if (i >= 0 && i < N) setTimeout(() => goToSpread(i), 50)
  }
}

renderRecord()
$('#yr').textContent = new Date().getFullYear()
if (webgl && track) startBook()
else {
  if (track) track.hidden = true
  if (reader) reader.hidden = true
  document.body.classList.add('no-book')
}
