// The tab's icon is a small glass balloon (favicon.svg). While the visitor is on another tab it pops,
// and it floats back when they return.
export function initFavicon() {
  const link = document.querySelector('link[rel="icon"][type="image/svg+xml"]');
  if (!link) return;
  const whole = link.getAttribute('href');
  document.addEventListener('visibilitychange', () => {
    link.setAttribute('href', document.hidden ? 'balloon-icon-popped.svg?v=2' : whole);
  });
}
