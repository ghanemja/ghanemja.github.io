// CAD feature icons, 16x16, from the approved workspace design.
export const ICON = {
  part: '<path d="M8 1.5 14 4.8v6.4L8 14.5 2 11.2V4.8z" fill="#F4C64E" stroke="#8A6A12" stroke-width=".8"/><path d="M2 4.8 8 8l6-3.2M8 8v6.5" stroke="#8A6A12" stroke-width=".8" fill="none"/>',
  history: '<circle cx="8" cy="8" r="5.6" fill="none" stroke="#6B7390" stroke-width="1.3"/><path d="M8 4.8V8l2.4 1.6" stroke="#6B7390" stroke-width="1.3" fill="none"/>',
  annot: '<rect x="2" y="2" width="12" height="12" rx="2" fill="#EEF2FA" stroke="#6B7390"/><path d="M5 11 8 4.5l3 6.5M6.1 8.8h3.8" stroke="#2F6BFF" stroke-width="1.2" fill="none"/>',
  material: '<circle cx="8" cy="8" r="6" fill="#DCE1EA" stroke="#6B7390"/><path d="M3.6 6h8.8M3 8.4h10M3.8 10.8h8.4" stroke="#8C93A8" stroke-width=".9"/>',
  plane: '<path d="M4.5 3h10l-3 10h-10z" fill="rgba(47,107,255,.16)" stroke="#2F6BFF" stroke-width="1.1"/>',
  origin: '<path d="M3.5 12.5V3M3.5 12.5H13" stroke="#C2463A" stroke-width="1.3" fill="none"/><path d="M3.5 3 2 5.2M3.5 3 5 5.2M13 12.5 10.8 11M13 12.5 10.8 14" stroke="#C2463A" stroke-width="1.1" fill="none"/><circle cx="3.5" cy="12.5" r="1.5" fill="#1C2340"/>',
  sketch: '<rect x="1.8" y="5" width="9" height="9" fill="none" stroke="#2F6BFF" stroke-width="1.2"/><path d="M7.8 9.2 13.8 3.2 12.6 2 6.6 8l-.3 1.5z" fill="#F4C64E" stroke="#8A6A12" stroke-width=".7"/>',
  extrude: '<path d="M2.5 7l5.5-3 5.5 3v5.5L8 15.5l-5.5-3z" fill="#F4C64E" stroke="#8A6A12" stroke-width=".8"/><path d="M8 9V1.2M6.4 2.8 8 1.2l1.6 1.6" stroke="#2F6BFF" stroke-width="1.3" fill="none"/>',
  sweep: '<path d="M2.5 13.5c4.5 0 4-10.5 11-10.5" stroke="#8A6A12" stroke-width="4.4" fill="none" stroke-linecap="round"/><path d="M2.5 13.5c4.5 0 4-10.5 11-10.5" stroke="#F4C64E" stroke-width="2.6" fill="none" stroke-linecap="round"/>',
  pattern: '<g fill="#F4C64E" stroke="#8A6A12" stroke-width=".7"><rect x="1.8" y="1.8" width="5" height="5"/><rect x="9.2" y="1.8" width="5" height="5"/><rect x="1.8" y="9.2" width="5" height="5"/><rect x="9.2" y="9.2" width="5" height="5"/></g>',
  fillet: '<path d="M2 14V7.5A5.5 5.5 0 0 1 7.5 2H14v12z" fill="#F4C64E" stroke="#8A6A12" stroke-width=".8"/><path d="M2 7.5A5.5 5.5 0 0 1 7.5 2" stroke="#2F6BFF" stroke-width="1.4" fill="none"/>',
  appear: '<circle cx="8" cy="8" r="6" fill="#E9A7B6"/><path d="M8 2a6 6 0 0 1 0 12z" fill="#9FB0E3"/><circle cx="6" cy="6" r="1.5" fill="#fff" opacity=".85"/>',
  body: '<path d="M8 2 13.5 5v6L8 14 2.5 11V5z" fill="#E8ECF5" stroke="#6B7390" stroke-width=".9"/><path d="M2.5 5 8 8l5.5-3M8 8v6" stroke="#6B7390" stroke-width=".8" fill="none"/>',
  doc: '<path d="M4 1.5h6l3 3v10H4z" fill="#fff" stroke="#6B7390"/><path d="M6 7h5M6 9.5h5M6 12h3" stroke="#9AA1B8"/>',
  seal: '<path d="M5.5 10 4.5 15l3.5-2 3.5 2-1-5" fill="#C2463A"/><circle cx="8" cy="6.8" r="4.6" fill="#F4C64E" stroke="#8A6A12" stroke-width=".8"/>',
  star: '<path d="M8 1.8l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.6l-3.8 2 .7-4.3-3.1-3 4.3-.6z" fill="#F4C64E" stroke="#8A6A12" stroke-width=".7"/>',
  quote: '<path d="M2.5 3h11v7.5H7.5l-3 3v-3h-2z" fill="#fff" stroke="#6B7390"/>',
  measure: '<path d="M2 12 12 2l2 2L4 14z" fill="#F4C64E" stroke="#8A6A12" stroke-width=".7"/><path d="M5 9l1 1M7 7l1.4 1.4M9 5l1 1" stroke="#8A6A12" stroke-width=".8"/>',
  mate: '<circle cx="6" cy="8" r="3.6" fill="none" stroke="#2F6BFF" stroke-width="1.3"/><circle cx="10" cy="8" r="3.6" fill="none" stroke="#C2463A" stroke-width="1.3"/>',
  mirror: '<path d="M8 1.2v13.6" stroke="#2F6BFF" stroke-width="1.1" stroke-dasharray="1.6 1.4"/><path d="M6.4 3.2 1.8 5.4v5.2l4.6 2.2z" fill="#F4C64E" stroke="#8A6A12" stroke-width=".8"/><path d="M9.6 3.2l4.6 2.2v5.2l-4.6 2.2z" fill="#FBE3A0" stroke="#8A6A12" stroke-width=".8"/>',
  shell: '<path d="M8 2 13.5 5v6L8 14 2.5 11V5z" fill="#F4C64E" stroke="#8A6A12" stroke-width=".8"/><path d="M2.5 5 8 8l5.5-3M8 8v6" stroke="#8A6A12" stroke-width=".7" fill="none"/><path d="M8 3.1 11.5 5 8 6.9 4.5 5z" fill="#B8862A" stroke="#2F6BFF" stroke-width="1.1"/>'
};

export function icon(k, size = 14) {
  if (k.startsWith('dot:')) {
    return `<svg viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="4.5" fill="${k.slice(4)}"/></svg>`;
  }
  return `<svg viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true" focusable="false">${ICON[k] || ICON.body}</svg>`;
}
