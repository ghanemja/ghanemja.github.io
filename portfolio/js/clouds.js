// Ambient cloud drift inside sections, and the ink ribbon that flows down the page.
//
// The ink ribbon (js/ribbon.js) is one pastel cloud ribbon outlined in ink, from under the hero to
// the footer: it sweeps across each seam between sections, throws off cloud curls, drips ink, and
// runs down the margin through each one, following the scroll. It replaced the earlier transitions
// (an image cloud bank, a WebGL liquid-ink layer, then a thin pen line). Under prefers-reduced-motion
// the ribbon is drawn whole and still, and nothing drifts.
import { reducedMotion } from './util.js';
import { initInkRibbon } from './ribbon.js';

export function initClouds() {
  initInkRibbon();
  if (reducedMotion()) return;
  initAmbient();
}

// Ambient clouds inside sections only drift while their section is on screen.
function initAmbient() {
  const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('in-view', e.isIntersecting)), { rootMargin: '10% 0px' });
  document.querySelectorAll('#home .sec').forEach((s) => io.observe(s));
}
