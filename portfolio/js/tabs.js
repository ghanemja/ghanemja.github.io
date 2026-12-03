// Tabs (the WAI-ARIA tabs pattern), shared by All work (js/plot.js) and Recognition (js/home.js): a
// role="tablist" of role="tab" buttons, each with aria-controls naming its role="tabpanel"; one panel
// shows at a time. Left and Right move along the row and select as they go (the panels are already
// built, so nothing waits), Home and End jump to the ends. Only the selected tab is a Tab stop.
const owners = new Map();   // tablist -> { select(key, opts), scrollTo(panel) }

const tabsOf = (list) => [...list.querySelectorAll('[role="tab"]')].filter((t) => !t.hidden);

// select(key, { focus, user }) is the owner's: it shows the panel and calls markTabs (user: the
// reader chose the tab here, by click or key). scrollTo(panel) says what a jump to a place inside the
// panel scrolls to (the tab row, so the reader sees where they are).
export function wireTabs(list, { select, scrollTo }) {
  if (!list || owners.has(list)) return;
  owners.set(list, { select, scrollTo });
  list.addEventListener('click', (e) => {
    const t = e.target.closest('[role="tab"]');
    if (t && list.contains(t)) select(t.dataset.k, { user: true });
  });
  list.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const tabs = tabsOf(list);
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    let j = -1;
    if (e.key === 'ArrowRight') j = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = tabs.length - 1;
    if (j < 0) return;
    e.preventDefault();
    select(tabs[j].dataset.k, { focus: true, user: true });
  });
}

// Marks the selected tab (aria-selected, and the only one in the Tab order); returns it.
export function markTabs(list, key) {
  let on = null;
  list.querySelectorAll('[role="tab"]').forEach((t) => {
    const sel = t.dataset.k === key;
    t.setAttribute('aria-selected', String(sel));
    t.tabIndex = sel ? 0 : -1;
    if (sel) on = t;
  });
  return on;
}

// For a place inside a tab panel (the tree and the search jump to them): selects that panel's tab
// and returns { tab, scrollEl }, or null when the place is not inside a tab panel.
export function openTab(el) {
  const panel = el && el.closest('[role="tabpanel"]');
  if (!panel) return null;
  const tab = document.querySelector(`[role="tab"][aria-controls="${CSS.escape(panel.id)}"]`);
  const list = tab && tab.closest('[role="tablist"]');
  const o = list && owners.get(list);
  if (!o) return null;
  o.select(tab.dataset.k);
  return { tab, scrollEl: (o.scrollTo && o.scrollTo(panel)) || list };
}
