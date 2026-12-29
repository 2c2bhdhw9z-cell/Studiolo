// Studiolo interface glyphs: 24-unit grid, 1.75 stroke, round joins, used as CSS masks (any colour).
// House traits: dots are lozenges (dot()), arrows have open 90-degree heads, boxes have small radii,
// the star has eight points like the certosina star of the mark, settings is an eight-toothed rosette.
import { uiGlyph as g, dot, writeSet, isMain } from './lib.mjs';

const f = (n) => Number(n.toFixed(2));
// Eight-pointed star outline (R outer, r inner).
const star = (cx, cy, R, r, n = 8) => {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const rad = i % 2 ? r : R;
    pts.push(`${f(cx + rad * Math.cos(a))} ${f(cy + rad * Math.sin(a))}`);
  }
  return `M${pts.join('L')}Z`;
};
// Eight-toothed rosette (settings): flat-topped teeth between an outer and an inner radius.
const rosette = (cx, cy, R, r, teeth = 8) => {
  const pts = [];
  const step = (2 * Math.PI) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = -Math.PI / 2 + i * step;
    for (const [da, rad] of [[-0.42, r], [-0.2, R], [0.2, R], [0.42, r]]) {
      pts.push(`${f(cx + rad * Math.cos(a + da * step * 1.6))} ${f(cy + rad * Math.sin(a + da * step * 1.6))}`);
    }
  }
  return `M${pts.join('L')}Z`;
};
const rays = (cx, cy, r1, r2, n = 8) => {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n;
    d += `M${f(cx + r1 * Math.cos(a))} ${f(cy + r1 * Math.sin(a))}L${f(cx + r2 * Math.cos(a))} ${f(cy + r2 * Math.sin(a))}`;
  }
  return d;
};

// Shared bodies so related glyphs match exactly.
const BELL = '<path d="M5 17.5h14l-1.75-2.5V10.5a5.25 5.25 0 0 0-10.5 0V15z"/><path d="M10 20.5h4M12 3.5v1.75"/>';
const LOCK_BODY = `<rect x="5" y="10.5" width="14" height="10" rx="1.75"/>${dot(12, 15.5, 1.5)}`;
const HEAD = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;
const LENS = '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.25 15.25L20 20"/>';
const EYE = '<path d="M2.75 12C5 7.75 8.25 5.75 12 5.75s7 2 9.25 6.25C19 16.25 15.75 18.25 12 18.25S5 16.25 2.75 12z"/><circle cx="12" cy="12" r="3"/>';
const SPEAKER = '<path d="M3.75 9.5v5h3.5l5 4.25V5.25l-5 4.25z"/>';
const DIAL = (cy = 13, r = 7.25) => `<circle cx="12" cy="${cy}" r="${r}"/>`;
const FRAME = '<rect x="3.5" y="4.5" width="17" height="15" rx="1.75"/>';

export const ICONS = {
  // The UI kit's requested names.
  plus: g('<path d="M12 5v14M5 12h14"/>'),
  edit: g('<path d="M14.5 5l4.5 4.5L9.5 19H5v-4.5z"/><path d="M12.25 7.25l4.5 4.5M13 20.5h7"/>'),
  trash: g('<path d="M4 6.5h16M9.5 6.5V4.25h5V6.5"/><path d="M6 6.5l1.1 12.6a1.5 1.5 0 0 0 1.5 1.4h6.8a1.5 1.5 0 0 0 1.5-1.4L18 6.5"/><path d="M10 10.5v6.5M14 10.5v6.5"/>'),
  copy: g('<rect x="8.5" y="8.5" width="12" height="12" rx="1.75"/><path d="M15.5 8.5V5A1.5 1.5 0 0 0 14 3.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h3.5"/>'),
  cut: g('<circle cx="6.75" cy="17.25" r="2.75"/><circle cx="17.25" cy="17.25" r="2.75"/><path d="M8.6 15.2L17.5 3.5M15.4 15.2L6.5 3.5"/>'),
  paste: g('<path d="M8.5 5H6.5A1.5 1.5 0 0 0 5 6.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19V6.5A1.5 1.5 0 0 0 17.5 5h-2"/><rect x="8.5" y="3" width="7" height="4" rx="1"/><path d="M8.5 12h7M8.5 16h4.5"/>'),
  folder: g('<path d="M3.5 7A1.5 1.5 0 0 1 5 5.5h4.25l2.25 2.5H19a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 19.5H5A1.5 1.5 0 0 1 3.5 18z"/>'),
  file: g('<path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3.5V8h4.5"/>'),
  inbox: g('<path d="M3.5 13.5L6 5.5h12l2.5 8V18a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z"/><path d="M3.5 13.5h5l1 2.5h5l1-2.5h5"/>'),
  send: g('<path d="M20.5 3.5l-17 7 7 3 3 7z"/><path d="M20.5 3.5l-10 10"/>'),
  archive: g('<rect x="3.5" y="4.5" width="17" height="5" rx="1.5"/><path d="M5 9.5v9A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-9"/><path d="M10 13h4"/>'),
  star: g(`<path d="${star(12, 12, 10.25, 4.1)}"/>`),
  tag: g(`<path d="M3.5 4.75v6.6c0 .4.16.78.44 1.06l7.95 7.95a1.5 1.5 0 0 0 2.12 0l6.3-6.3a1.5 1.5 0 0 0 0-2.12l-7.95-7.95a1.5 1.5 0 0 0-1.06-.44H4.75c-.7 0-1.25.55-1.25 1.25z"/>${dot(8.25, 8.25, 1.5)}`),
  search: g(LENS),
  settings: g(`<path d="${rosette(12, 12, 9.25, 6.6)}"/><circle cx="12" cy="12" r="2.75"/>`),
  refresh: g('<path d="M19.75 12a7.75 7.75 0 1 1-2.35-5.55"/><path d="M18.25 2.75v4.25H14"/>'),
  download: g('<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>'),
  upload: g('<path d="M12 15.5V4.5M7.5 9L12 4.5 16.5 9M5 19.5h14"/>'),
  share: g('<circle cx="17.5" cy="5.75" r="2.5"/><circle cx="6.5" cy="12" r="2.5"/><circle cx="17.5" cy="18.25" r="2.5"/><path d="M8.7 10.75l6.6-3.75M8.7 13.25l6.6 3.75"/>'),
  more: g(`${dot(5.5, 12)}${dot(12, 12)}${dot(18.5, 12)}`),
  close: g('<path d="M6 6l12 12M18 6L6 18"/>'),
  check: g('<path d="M4.5 12.5l5 5 10-11"/>'),
  'chevron-right': g('<path d="M9.5 5.5L16 12l-6.5 6.5"/>'),
  'chevron-down': g('<path d="M5.5 9.5L12 16l6.5-6.5"/>'),
  bell: g(BELL),
  calendar: g(`<rect x="4" y="5.5" width="16" height="15" rx="1.75"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>${dot(15.5, 15.25, 1.6)}`),
  user: g(`${HEAD(12, 8, 3.75)}<path d="M4.5 20.5c.8-4.25 3.8-6.5 7.5-6.5s6.7 2.25 7.5 6.5"/>`),
  lock: g(`${LOCK_BODY}<path d="M8 10.5v-3a4 4 0 0 1 8 0v3"/>`),
  info: g(`<circle cx="12" cy="12" r="8.75"/>${dot(12, 7.9, 1.5)}<path d="M12 11.25v5.75"/>`),
  warning: g(`<path d="M10.7 4.25a1.5 1.5 0 0 1 2.6 0l7.6 13.5a1.5 1.5 0 0 1-1.3 2.25H4.4a1.5 1.5 0 0 1-1.3-2.25z"/><path d="M12 9.25v4.5"/>${dot(12, 16.9, 1.4)}`),
  password: g(`<rect x="2.75" y="7" width="18.5" height="10" rx="2"/>${dot(7.5, 12, 1.6)}${dot(12, 12, 1.6)}${dot(16.5, 12, 1.6)}`),
  username: g(`${HEAD(12, 7.5, 3.25)}<path d="M6 16.25c.7-3.25 3-5 6-5s5.3 1.75 6 5M4 20.25h16"/>`),

  // Navigation and windows.
  'chevron-up': g('<path d="M5.5 14.5L12 8l6.5 6.5"/>'),
  'chevron-left': g('<path d="M14.5 5.5L8 12l6.5 6.5"/>'),
  'arrow-up': g('<path d="M12 19.5V5M6.5 10.5L12 5l5.5 5.5"/>'),
  'arrow-down': g('<path d="M12 4.5V19M6.5 13.5L12 19l5.5-5.5"/>'),
  'arrow-left': g('<path d="M19.5 12H5M10.5 6.5L5 12l5.5 5.5"/>'),
  'arrow-right': g('<path d="M4.5 12H19M13.5 6.5L19 12l-5.5 5.5"/>'),
  minus: g('<path d="M5 12h14"/>'),
  maximize: g('<rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/>'),
  restore: g('<rect x="6" y="9.5" width="8.5" height="8.5" rx="1.5"/><path d="M9.5 9.5V7.5A1.5 1.5 0 0 1 11 6h5.5A1.5 1.5 0 0 1 18 7.5V13a1.5 1.5 0 0 1-1.5 1.5h-2"/>'),
  minimize: g('<path d="M7 16.5h10"/>'),
  external: g('<path d="M18.5 13.5v5a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 18.5V7a1.5 1.5 0 0 1 1.5-1.5h5"/><path d="M14 4h6v6M20 4l-8.5 8.5"/>'),
  sidebar: g(`${FRAME}<path d="M9.5 4.5v15M5.75 8.25h1.5M5.75 11.25h1.5"/>`),
  grid: g('<rect x="4" y="4" width="6.5" height="6.5" rx="1.25"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.25"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.25"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.25"/>'),
  list: g('<path d="M4 6.5h1.5M4 12h1.5M4 17.5h1.5M9 6.5h11M9 12h11M9 17.5h11"/>'),
  columns: g(`${FRAME}<path d="M9.25 4.5v15M14.75 4.5v15"/>`),
  filter: g('<path d="M4 5h16l-6 7.25V18.5l-4 2v-8.25z"/>'),
  'bell-off': g(`${BELL}<path d="M3.5 3.5l17 17"/>`),
  'lock-open': g(`${LOCK_BODY}<path d="M8 10.5v-3a4 4 0 0 1 7.8-1.25"/>`),
  users: g(`${HEAD(9, 8.25, 3.25)}<path d="M2.75 20c.65-3.75 3-5.75 6.25-5.75s5.6 2 6.25 5.75"/><path d="M15.25 4.6a3.25 3.25 0 0 1 0 6.3M17.5 14.6c2 .75 3.25 2.5 3.75 5.4"/>`),
  'user-plus': g(`${HEAD(10, 8, 3.5)}<path d="M3 20.5c.75-4 3.5-6.25 7-6.25s6.25 2.25 7 6.25M19 5.5v6M16 8.5h6"/>`),

  // Lists, editing and text.
  sort: g('<path d="M8 19.5v-15M4.5 8L8 4.5 11.5 8M16 4.5v15M12.5 16l3.5 3.5 3.5-3.5"/>'),
  pin: g('<path d="M9 3.5h6M10 3.5V9l-3.5 4h11L14 9V3.5M12 13v7.5"/>'),
  eye: g(EYE),
  'eye-off': g(`${EYE}<path d="M4 4l16 16"/>`),
  undo: g('<path d="M8.5 4.5L4 9l4.5 4.5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H9"/>'),
  redo: g('<path d="M15.5 4.5L20 9l-4.5 4.5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H15"/>'),
  bold: g('<path d="M7 4.5h6a3.75 3.75 0 0 1 0 7.5H7zM7 12h7a4 4 0 0 1 0 8H7z" stroke-width="2.4"/>'),
  italic: g('<path d="M10 4.5h8M6 19.5h8M14.5 4.5l-5 15"/>'),
  underline: g('<path d="M7 4v7a5 5 0 0 0 10 0V4M5 20.5h14"/>'),
  strike: g('<path d="M16.5 7c-.7-1.75-2.3-3-4.6-3-2.7 0-4.4 1.55-4.4 3.5 0 1.3.6 2.25 1.8 2.9M4.5 12h15M7.5 16.5c.6 2 2.3 3.5 4.6 3.5 2.8 0 4.6-1.6 4.6-3.6 0-.75-.2-1.4-.6-1.9"/>'),
  heading: g('<path d="M4.5 5v14M13.5 5v14M4.5 12h9M17 12.5l2.5-1.75V19"/>'),
  'list-bullet': g(`${dot(5.25, 6.5, 1.6)}${dot(5.25, 12, 1.6)}${dot(5.25, 17.5, 1.6)}<path d="M9.5 6.5H20M9.5 12H20M9.5 17.5H20"/>`),
  'list-number': g('<path d="M4.25 5l1.75-1.25V10M4 14.75c.3-1 1-1.6 2-1.6s1.75.7 1.75 1.6c0 1.6-3.75 2.5-3.75 5h3.75M11 6.5h9M11 12h9M11 17.5h9"/>'),
  checklist: g('<path d="M3.5 7l2 2 3.5-4M3.5 16.5l2 2 3.5-4M12 7h8.5M12 12h8.5M12 17h8.5"/>'),
  quote: g('<path d="M4.5 8.75a2.75 2.75 0 1 1 5.5 0c0 4.5-2 7.5-5.5 9.25M14 8.75a2.75 2.75 0 1 1 5.5 0c0 4.5-2 7.5-5.5 9.25"/><circle cx="7.25" cy="8.75" r="2.4" fill="#000" stroke="none"/><circle cx="16.75" cy="8.75" r="2.4" fill="#000" stroke="none"/>'),
  code: g('<path d="M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5M13.75 4.5l-3.5 15"/>'),
  link: g('<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>'),
  image: g(`${FRAME}<path d="M3.5 17l5-5 4 4 3-3 5 5"/><circle cx="15.5" cy="9" r="1.75"/>`),
  table: g(`${FRAME}<path d="M3.5 9.5h17M3.5 14.5h17M10 9.5v10"/>`),
  'align-left': g('<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>'),
  'align-center': g('<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>'),
  'align-right': g('<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>'),

  // Media.
  play: g('<path d="M7.5 5.25v13.5a.8.8 0 0 0 1.2.7l10.9-6.75a.8.8 0 0 0 0-1.4L8.7 4.55a.8.8 0 0 0-1.2.7z"/>'),
  pause: g('<rect x="6.5" y="5" width="4" height="14" rx="1"/><rect x="13.5" y="5" width="4" height="14" rx="1"/>'),
  stop: g('<rect x="5.5" y="5.5" width="13" height="13" rx="1.75"/>'),
  'skip-next': g('<path d="M5.5 5.8v12.4a.8.8 0 0 0 1.25.67l9.2-6.2a.8.8 0 0 0 0-1.34l-9.2-6.2a.8.8 0 0 0-1.25.67zM18.5 5v14"/>'),
  'skip-prev': g('<path d="M18.5 5.8v12.4a.8.8 0 0 1-1.25.67l-9.2-6.2a.8.8 0 0 1 0-1.34l9.2-6.2a.8.8 0 0 1 1.25.67zM5.5 5v14"/>'),
  shuffle: g('<path d="M3.5 7H7c4.5 0 6.5 10 11 10h2.5M3.5 17H7c1.6 0 2.8-1.2 3.8-2.8M13.2 9.8C14.2 8.2 15.4 7 17 7h3.5M17.5 4l3 3-3 3M17.5 14l3 3-3 3"/>'),
  repeat: g('<path d="M17 3.5l3 3-3 3M4 11.5v-1a4 4 0 0 1 4-4h12M7 20.5l-3-3 3-3M20 12.5v1a4 4 0 0 1-4 4H4"/>'),
  volume: g(`${SPEAKER}<path d="M15.75 9a4 4 0 0 1 0 6M18.5 6.25a7.75 7.75 0 0 1 0 11.5"/>`),
  mute: g(`${SPEAKER}<path d="M15.75 9.5l5 5M20.75 9.5l-5 5"/>`),
  'zoom-in': g(`${LENS}<path d="M10.5 7.75v5.5M7.75 10.5h5.5"/>`),
  'zoom-out': g(`${LENS}<path d="M7.75 10.5h5.5"/>`),

  // Drawing tools.
  rotate: g('<rect x="3.5" y="10" width="10.5" height="10.5" rx="1.5"/><path d="M8.5 6h5a5.5 5.5 0 0 1 5.5 5.5v2.25"/><path d="M16 11l3 3 3-3"/>'),
  crop: g('<path d="M7 3.5v12A1.5 1.5 0 0 0 8.5 17h12M3.5 7h12A1.5 1.5 0 0 1 17 8.5v12"/>'),
  brush: g('<path d="M20.5 3.5c-3.25 1.5-7 5-8.75 7.75l1.5 1.5C16 11 19 7.25 20.5 3.5z"/><path d="M10.75 12.5c-2.4-.2-4.25 1.25-4.25 3.5 0 1.75-1 2.9-3 3.75 2.75 1 6.25.6 8-1.25 1.25-1.3 1.4-3.1.6-4.5z"/>'),
  eraser: g('<path d="M8.5 20H20M3.94 15.56a1.5 1.5 0 0 1 0-2.12l9.5-9.5a1.5 1.5 0 0 1 2.12 0l4.5 4.5a1.5 1.5 0 0 1 0 2.12L10.5 20H8.5z"/><path d="M9 10.5l5 5"/>'),
  pencil: g('<path d="M15.5 4l4.5 4.5L9 19.5l-5 1 1-5z"/><path d="M13.25 6.25l4.5 4.5M5 15.5l3.5 3.5"/>'),
  line: g(`<path d="M6.5 17.5l11-11"/>${dot(5.25, 18.75, 2)}${dot(18.75, 5.25, 2)}`),
  rect: g('<rect x="4" y="6" width="16" height="12" rx="1.5"/>'),
  ellipse: g('<ellipse cx="12" cy="12" rx="8.5" ry="6.25"/>'),
  fill: g('<path d="M11 4.25l7.75 7.75-6.5 6.5a1.5 1.5 0 0 1-2.12 0l-5.63-5.63a1.5 1.5 0 0 1 0-2.12z"/><path d="M4.5 12.25h14M8 2.5l3 1.75"/><path d="M20.5 15.5c.6 1.1 1 1.8 1 2.6a1 1 0 0 1-2 0c0-.8.4-1.5 1-2.6z"/>'),
  text: g('<path d="M5 7V5h14v2M12 5v14M9.5 19h5"/>'),
  select: g('<path d="M5.5 3.5v14.25l3.9-3.6 2.75 6.1 2.6-1.2-2.75-5.9 5.25-.25z"/>'),
  hand: g('<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4a1.5 1.5 0 0 1 3 0v6M14 10.25V5.5a1.5 1.5 0 0 1 3 0V12M17 9.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1.5c-2.3 0-3.8-1-5-2.6l-2.7-3.6a1.6 1.6 0 0 1 2.4-2.1L8 14.5"/>'),
  sticky: g('<path d="M4.5 6A1.5 1.5 0 0 1 6 4.5h12A1.5 1.5 0 0 1 19.5 6v8l-5.5 5.5H6A1.5 1.5 0 0 1 4.5 18z"/><path d="M19.5 14h-4a1.5 1.5 0 0 0-1.5 1.5v4"/>'),
  arrow: g('<path d="M5 19L19 5M10 5h9v9"/>'),

  // Time.
  clock: g('<circle cx="12" cy="12" r="8.75"/><path d="M12 7.25V12l3.25 2"/>'),
  alarm: g(`${DIAL(13, 7.25)}<path d="M12 9.5V13l2.5 1.5M3.5 6.5l3-2.75M20.5 6.5l-3-2.75M7.5 19.25L6 21M16.5 19.25L18 21"/>`),
  timer: g('<path d="M6 3.5h12M6 20.5h12M7.5 3.5c0 4.5 4.5 5.5 4.5 8.5s-4.5 4-4.5 8.5M16.5 3.5c0 4.5-4.5 5.5-4.5 8.5s4.5 4 4.5 8.5"/><path d="M10 17.5h4"/>'),
  stopwatch: g(`${DIAL(13.25, 7.5)}<path d="M10 2.75h4M12 2.75v3M18 6.75l1.5-1.5M12 13.25V9.5"/>`),
  history: g('<path d="M4.25 12a7.75 7.75 0 1 0 2.27-5.48L4.25 8.75"/><path d="M4.25 4.25v4.5h4.5M12 8v4l3 2"/>'),

  // World and sky.
  globe: g('<circle cx="12" cy="12" r="8.75"/><ellipse cx="12" cy="12" rx="3.75" ry="8.75"/><path d="M3.25 12h17.5"/>'),
  sun: g(`<circle cx="12" cy="12" r="3.75"/><path d="${rays(12, 12, 6.5, 9)}"/>`),
  moon: g('<path d="M19.5 14.75A8 8 0 1 1 9.25 4.5a6.5 6.5 0 0 0 10.25 10.25z"/>'),

  // Messages.
  mail: g('<rect x="3.5" y="5.5" width="17" height="13" rx="1.75"/><path d="M4 6.5l8 6.5 8-6.5"/>'),
  chat: g('<path d="M5.5 4.5h13A1.5 1.5 0 0 1 20 6v9a1.5 1.5 0 0 1-1.5 1.5H11l-4.5 3.75V16.5h-1A1.5 1.5 0 0 1 4 15V6a1.5 1.5 0 0 1 1.5-1.5z"/>'),
  at: g('<circle cx="12" cy="12" r="3.5"/><path d="M15.5 12v1.25a2.5 2.5 0 0 0 5 0V12a8.5 8.5 0 1 0-3.4 6.8"/>'),
  reply: g('<path d="M9.5 6L4 11.5 9.5 17M4 11.5h9.5a6 6 0 0 1 6 6v1"/>'),
  forward: g('<path d="M14.5 6l5.5 5.5-5.5 5.5M20 11.5h-9.5a6 6 0 0 0-6 6v1"/>'),
  attach: g('<path d="M19 11.5l-7.2 7.2a4.6 4.6 0 0 1-6.5-6.5l7.5-7.5a3.1 3.1 0 0 1 4.4 4.4l-7.3 7.3a1.55 1.55 0 0 1-2.2-2.2l6.6-6.6"/>'),
  phone: g('<path d="M8.6 3.8l1.7 3.9a1.5 1.5 0 0 1-.4 1.7l-1.6 1.4a10.6 10.6 0 0 0 4.9 4.9l1.4-1.6a1.5 1.5 0 0 1 1.7-.4l3.9 1.7a1.5 1.5 0 0 1 .9 1.7l-.6 2.5a1.5 1.5 0 0 1-1.6 1.2C11.3 19.8 4.2 12.7 3.7 5.1a1.5 1.5 0 0 1 1.2-1.6l2.5-.6a1.5 1.5 0 0 1 1.2.9z"/>'),

  // Places of the studiolo.
  home: g('<path d="M3.5 11L12 4l8.5 7M5.75 9.25V19a1.5 1.5 0 0 0 1.5 1.5h9.5a1.5 1.5 0 0 0 1.5-1.5V9.25M10 20.5V15h4v5.5"/>'),
  room: g(`<path d="M5.5 20.5V10.75a6.5 6.5 0 0 1 13 0v9.75M3.5 20.5h17"/>${dot(15, 15, 1.4)}`),
  desk: g('<path d="M3.5 9.5h17l-1.5 3H5zM6.5 12.5v8M17.5 12.5v8M6.5 17h11M15 9.5l1-4.5h2"/>'),
  wall: g(`<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M12 4.75L19.25 12 12 19.25 4.75 12z"/>${dot(12, 12, 1.6)}`),

  // Media and reading.
  music: g('<path d="M9 17.5V6l11-2.5v12M9 10l11-2.5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="15.5" r="2.5"/>'),
  video: g('<rect x="3" y="6" width="12.5" height="12" rx="1.75"/><path d="M15.5 10.5l5.5-3.25v9.5l-5.5-3.25"/>'),
  book: g('<path d="M5 18.75V5a1.5 1.5 0 0 1 1.5-1.5H19v14.75H6.5A1.5 1.5 0 0 0 5 19.75 1.5 1.5 0 0 0 6.5 21.25H19"/><path d="M9 7.5h6"/>'),
  bookmark: g('<path d="M6.5 4.5A1 1 0 0 1 7.5 3.5h9a1 1 0 0 1 1 1v16L12 16l-5.5 4.5z"/>'),
  highlight: g('<path d="M14.5 4l5.5 5.5-7.5 7.5H9.5L7 14.5v-3z"/><path d="M7 14.5L4 17.5h4.25L9.5 17M13 20.5h7.5"/>'),

  // System.
  terminal: g('<rect x="3" y="4.5" width="18" height="15" rx="1.75"/><path d="M7 9.5l3 2.5-3 2.5M12.5 15H17"/>'),
  cpu: g('<rect x="6" y="6" width="12" height="12" rx="1.5"/><rect x="9.5" y="9.5" width="5" height="5" rx=".75"/><path d="M9.5 3v3M14.5 3v3M9.5 18v3M14.5 18v3M3 9.5h3M3 14.5h3M18 9.5h3M18 14.5h3"/>'),
  memory: g('<rect x="3" y="6.5" width="18" height="9.5" rx="1.25"/><path d="M7.5 9.5v3.5M12 9.5v3.5M16.5 9.5v3.5M5.5 16v2.5M9.25 16v2.5M14.75 16v2.5M18.5 16v2.5"/>'),
  disk: g('<ellipse cx="12" cy="6" rx="7.5" ry="2.75"/><path d="M4.5 6v12c0 1.5 3.4 2.75 7.5 2.75s7.5-1.25 7.5-2.75V6M4.5 12c0 1.5 3.4 2.75 7.5 2.75s7.5-1.25 7.5-2.75"/>'),
  key: g('<circle cx="8" cy="15.5" r="4.25"/><path d="M11 12.5l8.5-8.5M15.75 7.75l2.5 2.5M18.25 5.25l2 2"/>'),
  shield: g('<path d="M12 3.25l7.5 2.5v5.75c0 4.5-3 7.75-7.5 9.5-4.5-1.75-7.5-5-7.5-9.5V5.75z"/>'),
  logout: g('<path d="M10 20.5H6A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5h4M14.5 8l4 4-4 4M18.5 12H9"/>'),
  print: g('<path d="M7 8.5v-5h10v5M7 17H5.5A1.5 1.5 0 0 1 4 15.5V10a1.5 1.5 0 0 1 1.5-1.5h13A1.5 1.5 0 0 1 20 10v5.5a1.5 1.5 0 0 1-1.5 1.5H17"/><rect x="7" y="13.5" width="10" height="7" rx="1"/>'),
  export: g('<path d="M12 14V3.5M8 7.5l4-4 4 4M8.5 10.5h-2A1.5 1.5 0 0 0 5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7a1.5 1.5 0 0 0-1.5-1.5h-2"/>'),
  import: g('<path d="M12 3.5V14M8 10l4 4 4-4M4 14.5v4A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5v-4"/>'),

  // Charts and numbers.
  'chart-bar': g('<path d="M4 20.5h16M7 20.5v-6.5M12 20.5V5.5M17 20.5V11"/>'),
  'chart-line': g('<path d="M4 3.5v17h16.5M7.5 15l4-4.5 3 3 5.5-6.5"/>'),
  'chart-pie': g('<path d="M10.5 4.6a8 8 0 1 0 8.9 8.9h-8.9z"/><path d="M13.75 3.5a7.25 7.25 0 0 1 6.75 6.75h-6.75z"/>'),
  function: g('<path d="M16 4.5c-1.8-.6-3.75.2-4.2 2.2L9.25 17.8c-.45 2-2.4 2.8-4.25 2.2M8 10.25h8"/>'),
  sum: g('<path d="M18 7V4.5H6l6.5 7.5L6 19.5h12V17"/>'),
  percent: g(`<path d="M18.5 5.5l-13 13"/>${dot(7, 7, 2.25)}${dot(17, 17, 2.25)}`),
  flag: g('<path d="M5 20.75V4M5 4.5h13l-3 4.25 3 4.25H5"/>'),
  help: g(`<circle cx="12" cy="12" r="8.75"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.25c-.65.35-1.1.9-1.1 1.6v.4"/>${dot(12, 16.9, 1.4)}`),
  keyboard: g('<rect x="2.5" y="6" width="19" height="12" rx="1.75"/><path d="M6 9.75h1M9.5 9.75h1M13.5 9.75h1M17 9.75h1M6 14.25h1M17 14.25h1M9.5 14.25h5"/>'),
  palette: g(`<path d="M12 3.5c-4.7 0-8.5 3.6-8.5 8.25 0 4.5 3.6 8.25 8.25 8.25 1.25 0 2-.75 2-1.75 0-1.4-1.25-1.75-1.25-3 0-.9.75-1.75 1.75-1.75h2.6c2.1 0 3.65-1.6 3.65-3.6 0-3.6-3.8-6.4-8.5-6.4z"/>${dot(7.75, 11, 1.5)}${dot(10.5, 7.25, 1.5)}${dot(15, 7.5, 1.5)}`),
  drag: g(`${dot(9, 6)}${dot(15, 6)}${dot(9, 12)}${dot(15, 12)}${dot(9, 18)}${dot(15, 18)}`),
  'dots-vertical': g(`${dot(12, 5.5)}${dot(12, 12)}${dot(12, 18.5)}`),

  // Extras the apps in PLAN.md are likely to need (not in the card's list).
  'folder-plus': g('<path d="M3.5 7A1.5 1.5 0 0 1 5 5.5h4.25l2.25 2.5H19a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 19.5H5A1.5 1.5 0 0 1 3.5 18z"/><path d="M12 10.75v5.5M9.25 13.5h5.5"/>'),
  'file-plus': g('<path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8z"/><path d="M14 3.5V8h4.5M12 11.25v5.5M9.25 14h5.5"/>'),
  hash: g('<path d="M10 4L8 20M16 4l-2 16M4.75 9h15M4.25 15h15"/>'),
  eyedropper: g('<path d="M15.5 4.5a2.12 2.12 0 0 1 3 0l1 1a2.12 2.12 0 0 1 0 3l-2 2-4-4z"/><path d="M14.25 8.75L6.5 16.5v2h2l7.75-7.75M6.5 18.5l-2.5 2"/>'),
  backspace: g('<path d="M8.5 5.5H19a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5H8.5L3 12z"/><path d="M11.5 9.5l5 5M16.5 9.5l-5 5"/>'),
  dice: g(`<rect x="4" y="4" width="16" height="16" rx="2.5"/>${dot(8.5, 8.5, 1.5)}${dot(15.5, 8.5, 1.5)}${dot(12, 12, 1.5)}${dot(8.5, 15.5, 1.5)}${dot(15.5, 15.5, 1.5)}`),
  location: g(`<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/>${dot(12, 10, 2)}`),
  move: g('<path d="M12 3.5v17M3.5 12h17M9.5 6L12 3.5 14.5 6M9.5 18l2.5 2.5 2.5-2.5M6 9.5L3.5 12 6 14.5M18 9.5l2.5 2.5-2.5 2.5"/>'),
  sliders: g('<path d="M4 7h8.5M17.5 7H20M4 17h2.5M11.5 17H20"/><circle cx="15" cy="7" r="2.5"/><circle cx="9" cy="17" r="2.5"/>'),
  wave: g('<path d="M3 12c1.5-5.5 3-5.5 4.5 0s3 5.5 4.5 0 3-5.5 4.5 0 3 5.5 4.5 0"/>'),
  'reply-all': g('<path d="M7.5 6.5l-5 5 5 5M12.5 6.5l-5 5 5 5M7.5 11.5h7a6 6 0 0 1 6 6v1"/>'),
  smile: g(`<circle cx="12" cy="12" r="8.75"/>${dot(9, 10, 1.4)}${dot(15, 10, 1.4)}<path d="M8.25 14.25a4.75 4.75 0 0 0 7.5 0"/>`),
  record: g('<circle cx="12" cy="12" r="8.75"/><circle cx="12" cy="12" r="4.25" fill="#000" stroke="none"/>'),
  playlist: g('<path d="M4 6.5h11M4 11.5h11M4 16.5h6.5M17.5 18V9.5L21 8.5"/><circle cx="15.75" cy="18" r="1.75"/>'),
  monitor: g('<rect x="3" y="4.5" width="18" height="12" rx="1.75"/><path d="M9 20.5h6M12 16.5v4"/>'),
  presentation: g('<rect x="3.5" y="4" width="17" height="11" rx="1.25"/><path d="M8.5 20l2-5M15.5 20l-2-5M7.5 11.5l3-3 2.5 2 3.5-3.5"/>'),
  trophy: g('<path d="M7.5 4.5h9v4a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6.25H5.25a2.5 2.5 0 0 0 2.6 4.4M16.5 6.25h2.25a2.5 2.5 0 0 1-2.6 4.4M12 13v4M8.5 20.5h7M9.75 17h4.5"/>'),
  quill: g('<path d="M20.5 3.5C13 4 8.5 8.5 7 16.25c5.75-.5 10.75-4 13.5-12.75z"/><path d="M4 20.5l8.5-8.5"/>'),
  metronome: g('<path d="M9.5 3.5h5l4 17h-13z"/><path d="M6.5 15.5h11M12 15.5l5-9.5"/>'),
  divide: g(`<path d="M5 12h14"/>${dot(12, 6.5, 1.75)}${dot(12, 17.5, 1.75)}`),
  equals: g('<path d="M5 9h14M5 15h14"/>'),
  'plus-minus': g('<path d="M12 3.5v9M7.5 8h9M7.5 19.5h9"/>'),
  cake: g('<path d="M4.5 20.5h15M5.5 20.5v-7A1.5 1.5 0 0 1 7 12h10a1.5 1.5 0 0 1 1.5 1.5v7M5.5 16c1.5 1.25 3 1.25 4.5 0s3-1.25 4.5 0 3 1.25 4 .25M12 12V8.5"/><path d="M12 4c.75 1.1 1.25 1.75 1.25 2.5a1.25 1.25 0 0 1-2.5 0c0-.75.5-1.4 1.25-2.5z"/>'),
  meh: g(`<circle cx="12" cy="12" r="8.75"/>${dot(9, 10, 1.4)}${dot(15, 10, 1.4)}<path d="M8.75 15h6.5"/>`),
  frown: g(`<circle cx="12" cy="12" r="8.75"/>${dot(9, 10, 1.4)}${dot(15, 10, 1.4)}<path d="M8.25 16.25a4.75 4.75 0 0 1 7.5 0"/>`),
  activity: g('<path d="M3 12h4l2.5-6.5 5 13 2.5-6.5h4"/>'),
  // The brand mark as a single-colour glyph: the eight-point certosina star with its boss.
  mark: g(`<path d="${star(12, 12, 9.75, 4.25)}"/>${dot(12, 12, 1.75)}`),
  // A cupboard with two doors: the App Cabinet button and the Cabinet app.
  cabinet: g(`<rect x="4.5" y="3.5" width="15" height="15.5" rx="1.5"/><path d="M12 3.5V19M6 19v2M18 19v2"/>${dot(9.75, 11.25, 1.25)}${dot(14.25, 11.25, 1.25)}`),
};

if (isMain(import.meta.url)) writeSet('ui', ICONS);
