// Shared helpers for Studiolo's icon generators (owned by os-designer-2).
// Rebuild everything: node web/theme/icons/tools/build.mjs
// Each part file (apps-*.mjs, ui-*.mjs, files.mjs) exports ICONS = { name: svgString } and can also run alone.
import { mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'); // web/theme/icons

// Woods and pigments. App and file icons are shown as <img>, so currentColor never reaches them:
// they use these fixed colours, which read on parchment, on the dark shelf and in Lamplight.
export const C = {
  walnut: '#2b1c11',      // ink: every outline and detail line
  walnutTile: '#4a3220',  // the mark's tile
  pear: '#c99d62',        // second wood, shade side
  maple: '#f4e7cb',       // light wood, lit side (main fill of objects)
  parchment: '#fdf8ec',   // paper, pages
  brass: '#e0b25a',       // metal fittings, gilding
  lapis: '#2a4d8c', lapisLight: '#8aa8dc',
  vermilion: '#a8361f', vermilionLight: '#e8876b',
  verdigris: '#1f665c', verdigrisLight: '#64b5a7',
  ochre: '#84560f', ochreLight: '#d9a650',
  malachite: '#22663a', malachiteLight: '#7dbd8c',
  murex: '#6e2f63', murexLight: '#c993bd',
  inlay: '#e2c99c',       // the fine inlaid line inside every tile
};

// Tile colour of each app icon, by what the app is for.
export const TILE = {
  work: C.lapis,        // cabinet, commonplace, docket, almanac, abacus, folio
  connect: C.verdigris, // letters, salon, rubrica
  create: C.vermilion,  // easel, loggia, tavola, monochord, proscenio, bottega
  play: C.murex,        // cantoria, chess, mulino
  time: C.ochre,        // horologe, reckoner
  library: C.malachite, // lectern, diario, vademecum
  system: C.walnutTile, // settings, console, orrery, coffer, welcome
};

// App icon: 64-unit grid, the same inlaid tile as the mark (icons/studiolo.svg), the object on top.
// Default for everything inside `body`: walnut outline 2.5 units, round caps and joins.
export function appIcon(title, tile, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
<title>${title}</title>
<rect x="1.5" y="1.5" width="61" height="61" rx="11" fill="${tile}"/>
<rect x="5.5" y="5.5" width="53" height="53" rx="8" fill="none" stroke="${C.inlay}" stroke-width="1.6" stroke-opacity="0.55"/>
<g stroke="${C.walnut}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
${body.trim()}
</g>
</svg>
`;
}

// File-type icon: 48-unit grid, full colour, no tile.
export function fileIcon(title, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48">
<title>${title}</title>
<g stroke="${C.walnut}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
${body.trim()}
</g>
</svg>
`;
}

// Interface glyph: 24-unit grid, used as a CSS mask, so only the shape matters (drawn in black).
// Stroke 1.75, round caps and joins, live area 3..21.
export function uiGlyph(body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="#000" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
${body.trim()}
</svg>
`;
}

// Studiolo's dot is a lozenge (a small rotated square), like the running-app mark on the shelf.
export const dot = (cx, cy, r = 1.75) =>
  `<path d="M${cx} ${cy - r}L${cx + r} ${cy}L${cx} ${cy + r}L${cx - r} ${cy}Z" fill="#000" stroke="none"/>`;

export function writeIndex(dir) {
  const out = join(ROOT, dir);
  mkdirSync(out, { recursive: true });
  const names = readdirSync(out).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4)).sort();
  writeFileSync(join(out, 'index.json'), JSON.stringify(names) + '\n');
  return names;
}

export function writeSet(dir, icons) {
  const out = join(ROOT, dir);
  mkdirSync(out, { recursive: true });
  for (const [name, svg] of Object.entries(icons)) writeFileSync(join(out, `${name}.svg`), svg);
  writeIndex(dir);
  console.log(`${dir}: wrote ${Object.keys(icons).length} icons`);
}

export const isMain = (url) => !!process.argv[1] && pathToFileURL(process.argv[1]).href === url;
