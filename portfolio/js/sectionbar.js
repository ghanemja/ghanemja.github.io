// The section bar, on phones and tablets (under 1000px wide, where the tree is a drawer): a slim row
// of the home sections' plain names (site.json features, in the current persona's order, then
// "CV and contact"), stuck under the phone top bar. The section being read is highlighted and its
// name kept in view as you scroll (the same 38% band as the tree's "Now reading"); a tap jumps to
// the section and moves the focus there. It lives inside the phone bar, so the tree drawer makes it
// inert along with the bar, and it hides on project pages (they have "← Back to the portfolio").
// Styles: css/sectionbar.css.
import { D, feature } from './data.js';
import { currentOrder } from './config.js';
import { esc, scrollToEl, reducedMotion } from './util.js';

const MQ = matchMedia('(max-width: 999px)');
const CONTACT = { key: 'notes', get label() { return D.site.cv && D.site.cv.url ? 'CV and contact' : 'Contact'; } };
let nav = null, list = null, active = 'hero', shownOrder = '';

const items = () => [...currentOrder().filter((k) => feature(k) && document.getElementById(k)).map((k) => ({ key: k, label: feature(k).label })), CONTACT];

function build() {
  const its = items();
  const sig = its.map((i) => i.key).join();
  if (sig === shownOrder) return;
  shownOrder = sig;
  list.innerHTML = its.map((it) => `<li><a class="sb-chip" href="#${esc(it.key)}" data-sb="${esc(it.key)}">${esc(it.label)}</a></li>`).join('');
  mark(active, false);
}

// Highlights the chip of the section in view and keeps it in view inside the bar.
function mark(key, smooth = true) {
  active = key;
  if (!list) return;
  let cur = null;
  list.querySelectorAll('.sb-chip').forEach((a) => {
    const on = a.dataset.sb === key;
    a.classList.toggle('on', on);
    if (on) { a.setAttribute('aria-current', 'location'); cur = a; } else a.removeAttribute('aria-current');
  });
  if (!cur || nav.hidden) return;
  const left = cur.offsetLeft - (list.clientWidth - cur.offsetWidth) / 2;
  list.scrollTo({ left: Math.max(0, left), behavior: smooth && !reducedMotion() ? 'smooth' : 'auto' });
}

function sync() {
  const home = document.getElementById('home');
  const on = MQ.matches && !!home && !home.hidden;
  nav.hidden = !on;
  document.body.classList.toggle('has-secbar', on);
  if (on) { build(); mark(active, false); }
}

export function initSectionBar() {
  const bar = document.getElementById('phonebar');
  const home = document.getElementById('home');
  if (!bar || !home || nav) return;
  nav = document.createElement('nav');
  nav.className = 'secbar';
  nav.id = 'secbar';
  nav.setAttribute('aria-label', 'Sections');
  nav.innerHTML = '<ul class="sb-list"></ul>';
  bar.appendChild(nav);
  list = nav.querySelector('.sb-list');

  // a tap scrolls to the section and moves the focus there (main.js leaves a handled click alone)
  nav.addEventListener('click', (e) => {
    const a = e.target.closest('[data-sb]');
    if (!a) return;
    e.preventDefault();
    const el = document.getElementById(a.dataset.sb);
    if (!el) return;
    mark(a.dataset.sb);
    scrollToEl(el);
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
  });

  // the section crossing a thin band at 38% of the screen is the one being read
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) mark(e.target.id === 'notes' ? 'notes' : e.target.id);
    }, { rootMargin: '-38% 0px -61% 0px', threshold: 0 });
    home.querySelectorAll(':scope > section[data-key], :scope > #notes').forEach((el) => io.observe(el));
  }
  // a persona reorders the sections: the bar follows
  new MutationObserver(() => { if (!nav.hidden) build(); else shownOrder = ''; }).observe(home, { childList: true });
  window.addEventListener('hashchange', sync);
  MQ.addEventListener('change', sync);
  sync();
}
