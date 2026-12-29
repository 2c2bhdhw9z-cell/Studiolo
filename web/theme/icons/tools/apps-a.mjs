// Studiolo app icons: study objects drawn as inlay on a pigment tile (64-unit grid).
// Light fills (maple, parchment, brass) make a light silhouette on the dark tile; walnut lines draw the detail.
import { C, TILE, appIcon, writeSet, isMain } from './lib.mjs';

// n-pointed star polygon (points alternate between radius R and r), first point straight up.
const star = (cx, cy, R, r, n = 8) => {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const rad = i % 2 ? r : R;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
};
// A brass ring with walnut edges (armillary, astrolabe).
const ring = (shape) => `${shape.replace('/>', ` fill="none" stroke="${C.walnut}" stroke-width="6.5"/>`)}${shape.replace('/>', ` fill="none" stroke="${C.brass}" stroke-width="3"/>`)}`;

export const ICONS = {
  // Files: a cupboard with the right door swung open onto its shelves.
  cabinet: appIcon('Cabinet', TILE.work, `
<rect x="12" y="11" width="37" height="5.5" rx="1.5" fill="${C.maple}"/>
<rect x="14" y="16.5" width="33" height="34" fill="${C.pear}"/>
<rect x="17" y="19.5" width="13" height="28" rx="1" fill="${C.maple}"/>
<rect x="31" y="19.5" width="13" height="28" fill="#5e4129"/>
<path d="M31.5 29.5h12M31.5 38.5h12" stroke="${C.pear}" stroke-width="3"/>
<path d="M44 19.5l8.5-3.5v35l-8.5-3.5z" fill="${C.maple}"/>
<circle cx="26.5" cy="33.5" r="2" fill="${C.brass}" stroke-width="1.5"/>
<path d="M15.5 50.5v3M45.5 50.5v3" stroke-width="3"/>`),

  // Notes: a commonplace book with a quill across it.
  commonplace: appIcon('Commonplace', TILE.work, `
<rect x="13" y="12" width="31" height="40" rx="2.5" fill="${C.maple}"/>
<rect x="13" y="12" width="7.5" height="40" rx="2" fill="${C.pear}"/>
<path d="M13.5 20h7M13.5 44h7" stroke-width="2"/>
<rect x="25" y="18" width="14" height="8" rx="1" fill="${C.parchment}"/>
<path d="M52 11.5c-9.5 2.5-17 10.5-21 22.5l-2.5 8 6.5-5c9.5-5.5 15-14 17-25.5z" fill="${C.parchment}"/>
<path d="M25.5 50.5L46.5 18" stroke-width="2.5"/>`),

  // Tasks: a parchment docket hanging askew from a brass pin, two lines ticked.
  docket: appIcon('Docket', TILE.work, `
<g transform="rotate(-9 32 13)">
<rect x="16" y="13" width="32" height="39" rx="2" fill="${C.parchment}"/>
<path d="M20.5 24.5l3 3 5.5-6.5M20.5 34.5l3 3 5.5-6.5" stroke-width="2.75"/>
<path d="M33 25h10M33 35h10M33 45h10" stroke="${C.pear}" stroke-width="3"/>
<path d="M24.5 41.5l3.5 3.5-3.5 3.5-3.5-3.5z" fill="none" stroke-width="2"/>
</g>
<circle cx="32" cy="13" r="3.75" fill="${C.brass}" stroke-width="2"/>`),

  // Calendar: an almanac leaf on two rings, one day marked in vermilion.
  almanac: appIcon('Almanac', TILE.work, `
<rect x="13" y="16" width="38" height="36" rx="2.5" fill="${C.parchment}"/>
<path d="M13 25.5V18.5a2.5 2.5 0 0 1 2.5-2.5h33a2.5 2.5 0 0 1 2.5 2.5v7z" fill="${C.pear}"/>
<path d="M22.5 31v17M32 31v17M41.5 31v17M17 39.5h30" stroke="${C.pear}" stroke-width="2"/>
<path d="M36.75 34.5l5 5-5 5-5-5z" fill="${C.vermilion}" stroke="none"/>
<rect x="20.5" y="11" width="4.5" height="10" rx="2.25" fill="${C.brass}" stroke-width="2"/>
<rect x="39" y="11" width="4.5" height="10" rx="2.25" fill="${C.brass}" stroke-width="2"/>`),

  // Spreadsheet: an abacus, maple frame, big beads on three rods.
  abacus: appIcon('Abacus', TILE.work, `
<rect x="11" y="13" width="42" height="38" rx="2.5" fill="${C.maple}"/>
<rect x="15.5" y="17.5" width="33" height="29" fill="#5e4129"/>
<path d="M15.5 24h33M15.5 32h33M15.5 40h33" stroke="${C.pear}" stroke-width="2"/>
<g stroke-width="1.75">
<rect x="16.5" y="20.25" width="6.5" height="7.5" rx="3" fill="${C.brass}"/><rect x="23" y="20.25" width="6.5" height="7.5" rx="3" fill="${C.brass}"/><rect x="41" y="20.25" width="6.5" height="7.5" rx="3" fill="${C.brass}"/>
<rect x="16.5" y="28.25" width="6.5" height="7.5" rx="3" fill="${C.parchment}"/><rect x="34.5" y="28.25" width="6.5" height="7.5" rx="3" fill="${C.parchment}"/><rect x="41" y="28.25" width="6.5" height="7.5" rx="3" fill="${C.parchment}"/>
<rect x="16.5" y="36.25" width="6.5" height="7.5" rx="3" fill="${C.brass}"/><rect x="23" y="36.25" width="6.5" height="7.5" rx="3" fill="${C.brass}"/><rect x="29.5" y="36.25" width="6.5" height="7.5" rx="3" fill="${C.brass}"/>
</g>`),

  // Documents: a folio leaf with a vermilion rubric initial.
  folio: appIcon('Folio', TILE.work, `
<path d="M16 11h23l9 9v32H16z" fill="${C.parchment}"/>
<path d="M39 11v9h9" fill="${C.pear}"/>
<rect x="20.5" y="17.5" width="10" height="10" rx="1" fill="${C.vermilion}" stroke-width="2"/>
<path d="M34.5 21h3M34.5 26h9M20.5 33h23M20.5 39h23M20.5 45h15" stroke="${C.pear}" stroke-width="3"/>`),

  // Mail: a folded letter closed with a wax seal.
  letters: appIcon('Letters', TILE.connect, `
<rect x="10.5" y="17" width="43" height="31" rx="2" fill="${C.parchment}"/>
<path d="M11.5 47l15.5-13M52.5 47L37 34" stroke="${C.pear}" stroke-width="2.5"/>
<path d="M11 18l21 17 21-17" fill="${C.maple}"/>
<circle cx="32" cy="35" r="6.5" fill="${C.vermilion}"/>
<path d="M32 31.25l3.75 3.75-3.75 3.75-3.75-3.75z" fill="${C.vermilionLight}" stroke="none"/>`),

  // Chat: two speech scrolls in conversation.
  salon: appIcon('Salon', TILE.connect, `
<path d="M17 12h17a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6H23l-7 6v-6.6A6 6 0 0 1 11 26v-8a6 6 0 0 1 6-6z" fill="${C.maple}"/>
<path d="M17.5 19.5h15" stroke="${C.pear}" stroke-width="3"/>
<path d="M30 26h17a6 6 0 0 1 6 6v8a6 6 0 0 1-5 5.9V52l-7-6H30a6 6 0 0 1-6-6v-8a6 6 0 0 1 6-6z" fill="${C.parchment}"/>
<path d="M30.5 33.5h16M30.5 39.5h10" stroke-width="2.5"/>`),

  // Settings: an astrolabe, the instrument you adjust: brass limb, maple plate, offset ecliptic ring, the rule.
  settings: appIcon('Settings', TILE.system, `
<circle cx="32" cy="14.5" r="3.5" fill="none" stroke="${C.brass}" stroke-width="2.75"/>
<rect x="28" y="17" width="8" height="5.5" rx="1.5" fill="${C.brass}" stroke-width="2"/>
<circle cx="32" cy="36" r="16" fill="${C.brass}"/>
<circle cx="32" cy="36" r="10.5" fill="${C.maple}" stroke-width="2"/>
<path d="M32 20.5v3M32 48.5v3M16.5 36h3M44.5 36h3" stroke-width="2"/>
<circle cx="34.5" cy="33.5" r="5.5" fill="none" stroke="${C.pear}" stroke-width="2.25"/>
<path d="M21 47l22-22" stroke-width="3.5"/>
<circle cx="32" cy="36" r="2.25" fill="${C.brass}" stroke-width="1.5"/>`),

  // Terminal: a slate in a maple frame with a chalk prompt.
  console: appIcon('Console', TILE.system, `
<rect x="10.5" y="14" width="43" height="36" rx="3" fill="${C.maple}"/>
<rect x="15.5" y="19" width="33" height="26" rx="1.5" fill="#1f1812"/>
<path d="M21 25.5l6 6-6 6" stroke="${C.parchment}" stroke-width="3"/>
<path d="M30.5 38h10" stroke="${C.brass}" stroke-width="3"/>`),

  // Paint: a painter's palette with pigment dabs.
  easel: appIcon('Easel', TILE.create, `
<path d="M31 12c12.5 0 22 7.5 22 16.5 0 6-4.5 8.5-9 7.5-4-1-7 1-7 5 0 6-4.5 10-11.5 10C17 51 11 42.5 11 32c0-11.5 8.5-20 20-20z" fill="${C.maple}"/>
<ellipse cx="34" cy="43.5" rx="3" ry="2.5" fill="${C.vermilion}" stroke-width="2"/>
<circle cx="20" cy="32" r="4" fill="${C.lapisLight}" stroke-width="2"/>
<circle cx="24.5" cy="21.5" r="4" fill="${C.malachiteLight}" stroke-width="2"/>
<circle cx="35" cy="18.5" r="4" fill="${C.brass}" stroke-width="2"/>
<circle cx="45" cy="24" r="4" fill="${C.murexLight}" stroke-width="2"/>`),

  // Photos: a landscape seen through an arch of the loggia.
  loggia: appIcon('Loggia', TILE.create, `
<path d="M14.5 50V29a17.5 17.5 0 0 1 35 0v21z" fill="${C.maple}"/>
<path d="M20 47V29.5a12 12 0 0 1 24 0V47z" fill="${C.lapisLight}" stroke-width="2"/>
<circle cx="37" cy="27" r="3.75" fill="${C.brass}" stroke-width="2"/>
<path d="M20 47v-6.5l7.5-7 6 5.5 10.5-8.5V47z" fill="${C.malachiteLight}" stroke-width="2"/>
<rect x="11.5" y="48.5" width="41" height="4.5" rx="1.5" fill="${C.pear}"/>`),

  // Reader: an open book on a lectern.
  lectern: appIcon('Lectern', TILE.library, `
<path d="M32 18.5c-5.5-3-12.5-4-19.5-3v20c7-1 14 0 19.5 3z" fill="${C.parchment}"/>
<path d="M32 18.5c5.5-3 12.5-4 19.5-3v20c-7-1-14 0-19.5 3z" fill="${C.parchment}"/>
<path d="M32 18.5v20" stroke-width="2"/>
<path d="M17 22h10M17 27.5h10M37 22h10M37 27.5h10" stroke="${C.pear}" stroke-width="2.5"/>
<path d="M10.5 37.5h43l-3 5.5h-37z" fill="${C.maple}"/>
<rect x="29" y="43" width="6" height="7" fill="${C.pear}"/>
<rect x="20" y="49.5" width="24" height="4" rx="1.5" fill="${C.maple}"/>`),

  // Clocks: an hourglass in a turned frame.
  horologe: appIcon('Horologe', TILE.time, `
<rect x="15.5" y="15" width="5" height="34" fill="${C.pear}"/>
<rect x="43.5" y="15" width="5" height="34" fill="${C.pear}"/>
<path d="M23.5 15.5h17c0 9-6.5 12-6.5 16.5s6.5 7.5 6.5 16.5h-17c0-9 6.5-12 6.5-16.5s-6.5-7.5-6.5-16.5z" fill="${C.parchment}"/>
<path d="M26.5 20h11c-1 4-3.5 6-5.5 8.5-2-2.5-4.5-4.5-5.5-8.5z" fill="${C.brass}" stroke="none"/>
<path d="M32 30v9" stroke="${C.brass}" stroke-width="1.5"/>
<path d="M26 47c1-4 3-6.5 6-7 3 .5 5 3 6 7z" fill="${C.brass}" stroke="none"/>
<rect x="12" y="10.5" width="40" height="5.5" rx="2" fill="${C.maple}"/>
<rect x="12" y="48" width="40" height="5.5" rx="2" fill="${C.maple}"/>`),

  // Whiteboard: a drawing board on a stand with a sketch.
  tavola: appIcon('Tavola', TILE.create, `
<path d="M20 44l-4.5 9M44 44l4.5 9" stroke="${C.maple}" stroke-width="3.5"/>
<rect x="11" y="12" width="42" height="33" rx="2.5" fill="${C.pear}"/>
<rect x="15.5" y="16.5" width="33" height="24" rx="1" fill="${C.parchment}" stroke-width="2"/>
<circle cx="25" cy="28.5" r="6" fill="none" stroke-width="2.5"/>
<path d="M34 34.5l6.5-12 6.5 12z" fill="none" stroke="${C.lapis}" stroke-width="2.5"/>`),

  // Music studio: a clavichord, the keyboard heir of the monochord: raised painted lid, rose, keys.
  monochord: appIcon('Monochord', TILE.create, `
<path d="M13 23l4-11h30l4 11z" fill="${C.pear}"/>
<path d="M20 20.5l2.5-5.5h19l2.5 5.5" fill="none" stroke="${C.maple}" stroke-width="1.75"/>
<rect x="11" y="22.5" width="42" height="13" rx="1.5" fill="${C.maple}"/>
<path d="M15 27h20M44 27h5" stroke-width="1.5"/>
<circle cx="39.5" cy="29" r="3.25" fill="${C.walnut}" stroke="none"/>
<rect x="11" y="35.5" width="42" height="11" fill="${C.parchment}"/>
<path d="M17 35.5v11M23 35.5v11M29 35.5v11M35 35.5v11M41 35.5v11M47 35.5v11" stroke-width="1.25"/>
<path d="M15.5 35.5h3v6h-3zM21.5 35.5h3v6h-3zM33.5 35.5h3v6h-3zM39.5 35.5h3v6h-3zM45.5 35.5h3v6h-3z" fill="${C.walnut}" stroke="none"/>
<rect x="12.5" y="46.5" width="39" height="4.5" rx="1.5" fill="${C.pear}"/>`),

  // Music player: a lute, big round body, rose and bridge, the pegbox bent back.
  cantoria: appIcon('Cantoria', TILE.play, `
<g transform="rotate(40 32 32)">
<path d="M28.25 13l-3-4.5h13.5l-3 4.5z" fill="${C.pear}" stroke-width="2"/>
<rect x="28.25" y="12.5" width="7.5" height="18" fill="${C.pear}"/>
<circle cx="32" cy="41.5" r="14" fill="${C.maple}"/>
<path d="M32 27.5v28" stroke="${C.pear}" stroke-width="1.5"/>
<circle cx="32" cy="37" r="4.5" fill="${C.walnut}" stroke="none"/>
<circle cx="32" cy="37" r="2.25" fill="none" stroke="${C.pear}" stroke-width="1.25"/>
<rect x="26.5" y="46" width="11" height="3.5" rx="1.25" fill="${C.pear}" stroke-width="1.75"/>
</g>`),

  // Calculator: a reckoning tablet with brass counters.
  reckoner: appIcon('Reckoner', TILE.time, `
<rect x="15" y="10.5" width="34" height="43" rx="3" fill="${C.maple}"/>
<rect x="19.5" y="15" width="25" height="9" rx="1.5" fill="#1f1812"/>
<path d="M34 19.5h6.5" stroke="${C.brass}" stroke-width="2.5"/>
<g stroke-width="2"><circle cx="24" cy="31" r="3" fill="${C.pear}"/><circle cx="32" cy="31" r="3" fill="${C.pear}"/><circle cx="40" cy="31" r="3" fill="${C.pear}"/>
<circle cx="24" cy="39" r="3" fill="${C.pear}"/><circle cx="32" cy="39" r="3" fill="${C.pear}"/><circle cx="40" cy="39" r="3" fill="${C.pear}"/>
<circle cx="24" cy="47" r="3" fill="${C.pear}"/><circle cx="32" cy="47" r="3" fill="${C.pear}"/><circle cx="40" cy="47" r="3" fill="${C.vermilion}"/></g>`),

  // Contacts: an address book with index tabs and a portrait medallion.
  rubrica: appIcon('Rubrica', TILE.connect, `
<rect x="41" y="15" width="9" height="8" rx="1.5" fill="${C.brass}" stroke-width="2"/>
<rect x="41" y="26" width="9" height="8" rx="1.5" fill="${C.vermilionLight}" stroke-width="2"/>
<rect x="41" y="37" width="9" height="8" rx="1.5" fill="${C.parchment}" stroke-width="2"/>
<rect x="14" y="11" width="32" height="42" rx="2.5" fill="${C.maple}"/>
<rect x="14" y="11" width="6.5" height="42" rx="2" fill="${C.pear}"/>
<circle cx="33" cy="28.5" r="9" fill="${C.parchment}" stroke-width="2"/>
<circle cx="33" cy="26" r="3.25" fill="${C.walnut}" stroke="none"/>
<path d="M27 35.2c1.2-3.6 3.4-5.2 6-5.2s4.8 1.6 6 5.2a9 9 0 0 1-12 0z" fill="${C.walnut}" stroke="none"/>
<path d="M26 44.5h14" stroke="${C.pear}" stroke-width="3"/>`),

  // Private journal: a clasped book with a ribbon.
  diario: appIcon('Diario', TILE.library, `
<path d="M23 49v5.5l3-2.5 3 2.5V49" fill="${C.vermilion}" stroke-width="2"/>
<rect x="43" y="13.5" width="5" height="37" fill="${C.parchment}" stroke-width="2"/>
<rect x="15" y="11" width="30" height="40" rx="3" fill="${C.pear}"/>
<path d="M24 19.5l6 6-6 6-6-6z" fill="none" stroke="${C.maple}" stroke-width="2"/>
<rect x="34" y="30" width="16" height="7" rx="1.5" fill="#5e4129"/>
<rect x="38" y="28.5" width="8" height="10" rx="1.5" fill="${C.brass}" stroke-width="2"/>`),

  // System monitor: an armillary sphere on its stand: globe, meridian ring and the tilted ecliptic band.
  orrery: appIcon('Orrery', TILE.system, `
<rect x="29" y="44" width="6" height="6" fill="${C.pear}"/>
<rect x="21" y="49" width="22" height="4.5" rx="1.5" fill="${C.maple}"/>
${ring('<circle cx="32" cy="28.5" r="15"/>')}
<circle cx="32" cy="28.5" r="7.5" fill="${C.lapisLight}" stroke-width="2"/>
${ring('<ellipse cx="32" cy="28.5" rx="15" ry="5.5" transform="rotate(-24 32 28.5)"/>')}`),

  // Handbook: a pocket book with a compass rose on the cover.
  vademecum: appIcon('Vademecum', TILE.library, `
<rect x="16" y="11" width="32" height="42" rx="3" fill="${C.maple}"/>
<rect x="16" y="11" width="6" height="42" rx="2.5" fill="${C.pear}"/>
<circle cx="35" cy="32" r="9.5" fill="none" stroke="${C.pear}" stroke-width="2"/>
<polygon points="${star(35, 32, 11, 3.2, 4)}" fill="${C.brass}" stroke-width="1.75"/>
<polygon points="${star(35, 32, 6.5, 2.2, 4).split(' ').map((p) => { const [x, y] = p.split(',').map(Number); const dx = x - 35, dy = y - 32; const a = Math.PI / 4; return `${(35 + dx * Math.cos(a) - dy * Math.sin(a)).toFixed(2)},${(32 + dx * Math.sin(a) + dy * Math.cos(a)).toFixed(2)}`; }).join(' ')}" fill="${C.pear}" stroke-width="1.5"/>`),

  // Slides: a proscenium with the curtains drawn back.
  proscenio: appIcon('Proscenio', TILE.create, `
<rect x="11" y="11.5" width="42" height="38" rx="2" fill="${C.maple}"/>
<rect x="16" y="20" width="32" height="29.5" fill="${C.parchment}" stroke-width="2"/>
<path d="M16 20h9.5c-3 9-3 20 0 29.5H16z" fill="${C.murexLight}" stroke-width="2"/>
<path d="M48 20h-9.5c3 9 3 20 0 29.5H48z" fill="${C.murexLight}" stroke-width="2"/>
<path d="M28.5 31.5l3.5-3.5 3.5 3.5-3.5 3.5z" fill="${C.lapis}" stroke="none"/>
<rect x="9" y="48" width="46" height="5.5" rx="1.5" fill="${C.pear}"/>`),

  // Code editor: a workshop square behind a sheet of code.
  bottega: appIcon('Bottega', TILE.create, `
<path d="M12 13h7.5v33h25v7.5H12z" fill="${C.brass}"/>
<path d="M14.5 21h2.5M14.5 29h2.5M14.5 37h2.5" stroke-width="1.75"/>
<rect x="22" y="11" width="30" height="35" rx="2" fill="${C.parchment}"/>
<path d="M31 22.5l-5.5 6 5.5 6M43 22.5l5.5 6-5.5 6M39.5 20.5l-5 16" stroke-width="2.75"/>`),

  // Chess: a knight.
  chess: appIcon('Scacchi', TILE.play, `
<rect x="17" y="46" width="30" height="6.5" rx="2" fill="${C.pear}"/>
<rect x="21" y="41" width="22" height="5.5" rx="1" fill="${C.maple}"/>
<path d="M24 41l3.5-8c-3 .8-6.5.8-8.5-.8-2.2-1.7-2.3-4.7-.7-6.5L26.5 17l2-6 4.5 4c7.5.6 12.5 7.5 12.5 16.5 0 3.5-.5 6.5-1.5 9.5z" fill="${C.maple}"/>
<path d="M33.5 18.5c5 2 7.5 7 8 13.5" stroke="${C.pear}" stroke-width="2.5"/>
<path d="M28.5 20.5l2.2 2.2-2.2 2.2-2.2-2.2z" fill="${C.walnut}" stroke="none"/>`),

  // Nine men's morris: the board with three counters.
  mulino: appIcon('Mulino', TILE.play, `
<rect x="10" y="10" width="44" height="44" rx="3" fill="${C.maple}"/>
<g fill="none" stroke-width="2.25">
<rect x="14.5" y="14.5" width="35" height="35"/><rect x="21.5" y="21.5" width="21" height="21"/><rect x="28.5" y="28.5" width="7" height="7"/>
<path d="M32 14.5v14M32 35.5v14M14.5 32h14M35.5 32h14"/>
</g>
<circle cx="21.5" cy="32" r="4.5" fill="${C.walnut}" stroke="none"/>
<circle cx="42.5" cy="21.5" r="4.5" fill="${C.pear}" stroke-width="2"/>
<circle cx="32" cy="49.5" r="4.5" fill="${C.walnut}" stroke="none"/>`),

  // Password vault: an iron-bound coffer with a brass lock.
  coffer: appIcon('Coffer', TILE.system, `
<rect x="11" y="28" width="42" height="24" rx="2" fill="${C.pear}"/>
<path d="M11 29v-6c0-6 4.5-10.5 10.5-10.5h21C48.5 12.5 53 17 53 23v6z" fill="${C.maple}"/>
<path d="M19.5 13v39M44.5 13v39" stroke="${C.brass}" stroke-width="3.5"/>
<rect x="26.5" y="27" width="11" height="13" rx="1.5" fill="${C.brass}"/>
<circle cx="32" cy="32" r="1.8" fill="${C.walnut}" stroke="none"/><path d="M32 33v3.5" stroke-width="2"/>`),

  // Welcome: the arch of the studiolo with its certosina star inside.
  welcome: appIcon('Welcome', TILE.system, `
<path d="M14.5 51V28a17.5 17.5 0 0 1 35 0v23z" fill="${C.pear}"/>
<path d="M20 51V28.5a12 12 0 0 1 24 0V51z" fill="${C.maple}" stroke-width="2"/>
<polygon points="${star(32, 34, 9.5, 4, 8)}" fill="${C.brass}" stroke-width="1.75"/>
<circle cx="32" cy="34" r="2.25" fill="${C.lapis}" stroke="none"/>
<rect x="11.5" y="49.5" width="41" height="4" rx="1.5" fill="${C.maple}"/>`),
};

if (isMain(import.meta.url)) writeSet('apps', ICONS);
