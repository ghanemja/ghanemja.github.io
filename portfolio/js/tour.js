// The 2-minute tour: a small stepper that walks the sections in order.
import { D, feature } from './data.js';
import { icon } from './icons.js';
import { $, esc } from './util.js';
import { currentOrder } from './config.js';

let step = -1;
let nav = null;
let opener = null;

export function initTour(callbacks) {
  nav = callbacks;
  const box = $('#tour');
  box.addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]');
    if (!b) return;
    const t = b.dataset.t;
    if (t === 'next') go(step + 1);
    else if (t === 'prev') go(step - 1);
    else if (t === 'end') endTour();
    else if (t.startsWith('s')) go(Number(t.slice(1)));
  });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); endTour(); }
    else if (e.key === 'ArrowRight') go(step + 1);
    else if (e.key === 'ArrowLeft') go(step - 1);
  });
}

export function startTour() {
  opener = document.activeElement;
  go(0);
}

export function tourActive() { return step >= 0; }

function go(i) {
  const order = currentOrder();
  const steps = D.site.tour.slice().sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  if (i >= steps.length) { endTour(); return; }
  step = Math.max(0, i);
  const t = steps[step];
  const f = feature(t.key);
  const last = step === steps.length - 1;
  const dots = steps.map((s, j) => `<button type="button" class="tdot${j === step ? ' on' : ''}" data-t="s${j}" aria-label="Step ${j + 1}: ${esc(feature(s.key).label)}"${j === step ? ' aria-current="step"' : ''}></button>`).join('');
  const box = $('#tour');
  box.innerHTML = `
    <p class="tour-step">2-minute tour · ${step + 1} of ${steps.length}</p>
    <h2 class="tour-title" tabindex="-1">${icon(f.icon)} ${esc(f.label)} <span class="op">${esc(f.op)}</span></h2>
    <p class="tour-text">${esc(t.text)}</p>
    <div class="tour-dots">${dots}</div>
    <div class="tour-actions">
      <button type="button" class="btn line sm" data-t="prev"${step === 0 ? ' disabled' : ''}>Back</button>
      <button type="button" class="btn dark sm" data-t="next">${last ? 'Finish' : 'Next →'}</button>
    </div>
    <button type="button" class="tour-x" data-t="end" aria-label="End the tour">×</button>`;
  box.hidden = false;
  document.body.classList.add('touring');
  nav.section(t.key);
  box.querySelector('.tour-title').focus({ preventScroll: true });
}

export function endTour() {
  if (step < 0) return;
  step = -1;
  const box = $('#tour');
  box.hidden = true;
  box.innerHTML = '';
  document.body.classList.remove('touring');
  if (opener && opener.isConnected) opener.focus({ preventScroll: true });
  opener = null;
}
