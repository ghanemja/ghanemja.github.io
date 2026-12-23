// The banner across the top of the page (index.html #topban, css/topban.css): it sits at the very top
// and scrolls away with the page. While it shows, the fixed bars (the tree and the tabs on desktop, the
// phone bar and its section bar on phones) wait under it; once it has scrolled out of sight they slide
// back up to their usual places (html.ban-gone). Scrolling back to the top brings them down again.
export function initBanner() {
  const ban = document.getElementById('topban');
  if (!ban) return;
  const root = document.documentElement;
  root.classList.add('has-ban');
  let gone = null;
  const check = () => {
    const g = window.scrollY >= ban.offsetHeight - 2;
    if (g !== gone) { gone = g; root.classList.toggle('ban-gone', g); }
  };
  check();
  window.addEventListener('scroll', check, { passive: true });
  window.addEventListener('resize', check);
}
