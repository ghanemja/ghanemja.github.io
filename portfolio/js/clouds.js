// Ambient cloud drift inside sections, and the ink line that draws itself down the page.
//
// The ink line (js/inkline.js) is one pen stroke from under the hero to above the footer: it
// draws a cloud across each seam between sections and runs down the margin through each one,
// following the scroll. It replaced the earlier transitions (an image cloud bank, then a WebGL
// liquid-ink layer). Under prefers-reduced-motion the line is drawn whole and nothing drifts.
import { reducedMotion } from './util.js';
import { initInkLine } from './inkline.js';

export function initClouds() {
  initInkLine();
  if (reducedMotion()) return;
  initAmbient();
}

// Ambient clouds inside sections only drift while their section is on screen.
function initAmbient() {
  const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('in-view', e.isIntersecting)), { rootMargin: '10% 0px' });
  document.querySelectorAll('#home .sec').forEach((s) => io.observe(s));
}
