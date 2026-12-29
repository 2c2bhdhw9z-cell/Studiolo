// Line glyphs for the shell chrome. Call them (G.close()) so each use gets a fresh vnode.
import { html } from '/os/lib.js';

const svg = (body, size = 14) => html`<svg viewBox="0 0 16 16" width=${size} height=${size} fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

export const G = {
  min: () => svg(html`<path d="M3.5 11.5h9" />`),
  max: () => svg(html`<rect x="3.5" y="3.5" width="9" height="9" rx="1" />`),
  restore: () => svg(html`<rect x="3" y="5.5" width="7.5" height="7.5" rx="1" /><path d="M5.5 5.5V3.5h7.5v7.5h-2" />`),
  close: () => svg(html`<path d="M4 4l8 8M12 4l-8 8" />`),
  plus: () => svg(html`<path d="M8 3.5v9M3.5 8h9" />`),
  search: () => svg(html`<circle cx="7" cy="7" r="4" /><path d="M10 10l3.2 3.2" />`),
  bell: () => svg(html`<path d="M4 11.5V7.5a4 4 0 0 1 8 0v4l1 1H3z" /><path d="M6.8 13.6a1.4 1.4 0 0 0 2.4 0" />`, 16),
  cabinet: () => svg(html`<rect x="2.5" y="2" width="11" height="12" rx="1" /><path d="M2.5 6h11M2.5 10h11M7 4h2M7 8h2M7 12h2" />`, 20),
  lock: () => svg(html`<rect x="3.5" y="7" width="9" height="6.5" rx="1" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />`),
};
