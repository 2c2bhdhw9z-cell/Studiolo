// Studiolo file-type icons (48-unit grid, full colour, shown as <img>).
// Documents share one parchment leaf with a folded corner; the kind is a pigment band at the foot of the
// leaf plus an emblem drawn in walnut. Folders are pear-wood portfolios; trash is a woven basket.
import { C, fileIcon, writeSet, isMain } from './lib.mjs';

const LEAF = 'M12 4h17l9 9v29a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z';
const page = (band, emblem = '') => `
<path d="${LEAF}" fill="${C.parchment}" stroke="none"/>
${band ? `<path d="M10 34h28v8a2 2 0 0 1-2 2H12a2 2 0 0 1-2-2z" fill="${band}" stroke="none"/><path d="M10 34h28" stroke-width="1.5"/>` : ''}
<path d="${LEAF}" fill="none"/>
<path d="M29 4v7a2 2 0 0 0 2 2h7z" fill="${C.maple}"/>
${emblem}`;
const lozenge = (cx, cy, r, fill = C.walnut) => `<path d="M${cx} ${cy - r}L${cx + r} ${cy}L${cx} ${cy + r}L${cx - r} ${cy}Z" fill="${fill}" stroke="none"/>`;
const LINES = (ys, x1 = 15.5, x2 = 32.5) => ys.map(([y, end]) => `M${x1} ${y}H${end ?? x2}`).join('');

const FOLDER_BACK = `<path d="M5 12a2 2 0 0 1 2-2h11l3.5 4H41a2 2 0 0 1 2 2v22a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" fill="${C.pear}"/>`;


const folderWith = (title, emblem) => fileIcon(title, `
${FOLDER_BACK}
<path d="M5 18.5h38V38a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" fill="${C.maple}"/>
${emblem}`);

export const ICONS = {
  folder: fileIcon('Folder', `
${FOLDER_BACK}
<path d="M5 18.5h38V38a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" fill="${C.maple}"/>
<path d="M8.5 22h31" stroke="${C.pear}" stroke-width="1.5"/>
<rect x="20.5" y="25.5" width="7" height="5" rx="1.25" fill="${C.brass}" stroke-width="1.5"/>`),

  'folder-open': fileIcon('Open folder', `
${FOLDER_BACK}
<path d="M12 7h17l5 5v14H12z" fill="${C.parchment}"/>
<path d="M15.5 13h10M15.5 17.5h14" stroke="${C.pear}" stroke-width="2"/>
<path d="M9.5 21h36l-4.2 17.4a2 2 0 0 1-1.95 1.6H7.4a2 2 0 0 1-1.95-2.4z" fill="${C.maple}"/>
<rect x="22" y="27" width="7" height="5" rx="1.25" fill="${C.brass}" stroke-width="1.5"/>`),

  file: fileIcon('File', page(null, `<path d="${LINES([[19], [24], [29, 27]])}" stroke="${C.pear}" stroke-width="2.25"/>`)),
  text: fileIcon('Text', page(C.pear, `<path d="${LINES([[17], [22], [27, 27]])}" stroke-width="2.25"/>`)),
  markdown: fileIcon('Markdown note', page(C.lapis, `
<path d="M15.5 16.5h11" stroke-width="3.5"/>
${lozenge(17, 23, 2)}${lozenge(17, 29, 2)}
<path d="M21 23h11.5M21 29h8" stroke-width="2.25"/>`)),
  folio: fileIcon('Folio document', page(C.lapis, `
<rect x="15" y="14" width="7.5" height="7.5" rx="1" fill="${C.vermilion}" stroke-width="1.5"/>
<path d="M26 15.5h6.5M26 20h6.5M15.5 25.5h17M15.5 30h12" stroke-width="2"/>`)),
  abacus: fileIcon('Abacus spreadsheet', page(C.malachite, `
<rect x="20.5" y="19.5" width="6.5" height="5.5" fill="${C.malachiteLight}" stroke="none"/>
<rect x="14.5" y="14" width="19" height="16.5" rx="1" fill="none" stroke-width="1.75"/>
<path d="M14.5 19.5h19M14.5 25h19M20.5 14v16.5M27 14v16.5" stroke-width="1.5"/>`)),
  csv: fileIcon('CSV table', page(C.malachite, `<path d="M15.5 17h3.5M22.25 17h3.5M29 17h3.5M15.5 22.5h3.5M22.25 22.5h3.5M29 22.5h3.5M15.5 28h3.5M22.25 28h3.5M29 28h3.5" stroke-width="2.5"/>`)),
  image: fileIcon('Image', page(C.ochre, `
<rect x="14.5" y="14" width="19" height="16.5" rx="1" fill="${C.lapisLight}"/>
<path d="M14.5 30.5v-4.5l5.5-5.5 4.5 4.5 3-3 6 6v2.5z" fill="${C.malachiteLight}" stroke-width="1.5"/>
<circle cx="28.5" cy="18.5" r="2.25" fill="${C.brass}" stroke-width="1.5"/>`)),
  audio: fileIcon('Audio', page(C.murex, `
<path d="M21.5 28V16l9-2.25v12" fill="none" stroke-width="2.25"/>
<ellipse cx="19.25" cy="28" rx="2.75" ry="2.25" fill="${C.walnut}"/>
<ellipse cx="28.25" cy="25.75" rx="2.75" ry="2.25" fill="${C.walnut}"/>`)),
  video: fileIcon('Video', page(C.verdigris, `
<rect x="14.5" y="15" width="19" height="14.5" rx="1.5" fill="${C.walnutTile}"/>
<path d="M21.5 18.5v7.5l6-3.75z" fill="${C.parchment}" stroke="none"/>`)),
  pdf: fileIcon('PDF', page(C.vermilion, `
<path d="${LINES([[16], [20.5], [25, 24]])}" stroke-width="2"/>
<circle cx="29" cy="27.5" r="4" fill="${C.vermilion}" stroke-width="1.75"/>
${lozenge(29, 27.5, 1.75, C.vermilionLight)}`)),
  code: fileIcon('Code', page(C.verdigris, `<path d="M19.5 17l-5 5 5 5M28.5 17l5 5-5 5M26 14.5l-4 15" stroke-width="2.25"/>`)),
  json: fileIcon('JSON data', page(C.verdigris, `
<path d="M20.5 14.5c-2.5 0-3.25 1-3.25 3v2.25c0 1.5-.75 2.25-2.25 2.25 1.5 0 2.25.75 2.25 2.25v2.25c0 2 .75 3 3.25 3M27.5 14.5c2.5 0 3.25 1 3.25 3v2.25c0 1.5.75 2.25 2.25 2.25-1.5 0-2.25.75-2.25 2.25v2.25c0 2-.75 3-3.25 3" fill="none" stroke-width="2.25"/>
${lozenge(24, 22, 1.75)}`)),
  tavola: fileIcon('Tavola board', page(C.vermilion, `
<circle cx="19.5" cy="21.5" r="4.75" fill="none" stroke-width="2"/>
<path d="M25 27.5l4.25-9 4.25 9z" fill="none" stroke="${C.lapis}" stroke-width="2"/>`)),
  deck: fileIcon('Proscenio deck', page(C.ochre, `
<path d="M20 26.5l-2.5 5M28 26.5l2.5 5M24 26.5v4" stroke-width="2"/>
<rect x="14" y="14" width="20" height="12.5" rx="1" fill="${C.maple}" stroke-width="1.75"/>
${lozenge(24, 20.25, 3.25, C.brass)}`)),
  mono: fileIcon('Monochord project', page(C.murex, `
<path d="M14.5 22c1.6-6 3.15-6 4.75 0s3.15 6 4.75 0 3.15-6 4.75 0 3.15 6 4.75 0" fill="none" stroke-width="2.25"/>
<path d="M14.5 29h19" stroke="${C.pear}" stroke-width="2"/>`)),
  archive: fileIcon('Archive', `
<rect x="8" y="19" width="32" height="22" rx="1.5" fill="${C.pear}"/>
<rect x="6" y="10" width="36" height="10" rx="2" fill="${C.maple}"/>
<path d="M14 10.5v30M34 10.5v30" stroke-width="2.5"/>
<rect x="20.5" y="16" width="7" height="8.5" rx="1.25" fill="${C.brass}" stroke-width="1.75"/>`),
  trash: fileIcon('Trash', `
<path d="M9.5 14h29l-3.4 25.8a2 2 0 0 1-2 1.7H14.9a2 2 0 0 1-2-1.7z" fill="${C.pear}"/>
<path d="M16.5 19l1.5 18M24 19v18M31.5 19L30 37M12 27.5h24" stroke-width="1.75"/>
<rect x="7" y="10" width="34" height="5.5" rx="2" fill="${C.maple}"/>`),

  // Extra kinds (not on the card): html for Bottega, book for Lectern, calendar and contact exchange files.
  html: fileIcon('HTML page', page(C.verdigris, `
<rect x="14.5" y="14" width="19" height="16" rx="1.25" fill="${C.maple}" stroke-width="1.75"/>
<path d="M14.5 18.5h19" stroke-width="1.75"/>
<path d="M21.5 21.5l-3 3 3 3M26.5 21.5l3 3-3 3" stroke-width="1.75"/>`)),
  book: fileIcon('Book', page(C.malachite, `
<path d="M24 16.5c-2.5-1.5-6-2-9.5-1.5v13c3.5-.5 7 0 9.5 1.5 2.5-1.5 6-2 9.5-1.5V15c-3.5-.5-7 0-9.5 1.5z" fill="${C.maple}" stroke-width="1.75"/>
<path d="M24 16.5v13" stroke-width="1.5"/>`)),
  calendar: fileIcon('Calendar file', page(C.lapis, `
<rect x="14.5" y="15" width="19" height="15.5" rx="1.25" fill="${C.maple}" stroke-width="1.75"/>
<path d="M14.5 19.5h19M19 13v4M29 13v4" stroke-width="1.75"/>
${lozenge(28.5, 25, 2.5, C.vermilion)}`)),
  contact: fileIcon('Contact card', page(C.verdigris, `
<circle cx="24" cy="19.5" r="4" fill="${C.walnut}" stroke="none"/>
<path d="M16.5 30c.8-4 3.8-6.25 7.5-6.25s6.7 2.25 7.5 6.25z" fill="${C.walnut}" stroke="none"/>`)),

  // Standard folders: the portfolio with an emblem on its front.
  'folder-documents': folderWith('Documents folder', `<path d="M15 25h18M15 30h18M15 35h11" stroke="${C.pear}" stroke-width="2.25"/>`),
  'folder-notes': folderWith('Notes folder', `<path d="M19 37.5L33 23.5" stroke-width="2"/><path d="M33.5 22c-5 1-8.5 4.5-10.5 10l-1 3 3-2.5c4.5-2.5 7-6 8.5-10.5z" fill="${C.parchment}" stroke-width="1.75"/>`),
  'folder-pictures': folderWith('Pictures folder', `<rect x="15" y="23.5" width="18" height="13" rx="1" fill="${C.lapisLight}" stroke-width="1.75"/><path d="M15 36.5v-3.5l4.5-4.5 4 4 2.5-2.5 7 6.5z" fill="${C.malachiteLight}" stroke-width="1.5"/>`),
  'folder-music': folderWith('Music folder', `<path d="M21.5 35V25l8.5-2v10" fill="none" stroke-width="2"/><ellipse cx="19.25" cy="35" rx="2.5" ry="2" fill="${C.walnut}"/><ellipse cx="27.75" cy="33" rx="2.5" ry="2" fill="${C.walnut}"/>`),
  'folder-library': folderWith('Library folder', `<rect x="15" y="23" width="4.5" height="14" fill="${C.lapis}" stroke-width="1.5"/><rect x="19.5" y="23" width="4.5" height="14" fill="${C.vermilion}" stroke-width="1.5"/><rect x="24" y="23" width="4.5" height="14" fill="${C.malachite}" stroke-width="1.5"/><path d="M29.5 24.5l4.25-1.25 3.5 12.5-4.25 1.25z" fill="${C.brass}" stroke-width="1.5"/>`),
};

if (isMain(import.meta.url)) writeSet('files', ICONS);
