// Scacchi's own piece drawings, in a 100 × 100 square. Simple turned-wood silhouettes that stay clear at small sizes.
import { html } from '/os/lib.js';

const BASE = 'M24 82 h52 a4 4 0 0 1 4 4 v6 h-60 v-6 a4 4 0 0 1 4 -4z';
const FOOT = 'M34 70 h32 l6 12 h-44z';

const SHAPES = {
  p: [`M50 17 a12 12 0 1 1 -0.1 0z`, 'M40 40 h20 l-4 7 h-12z', 'M44 47 h12 l9 35 h-30z', BASE],
  r: ['M29 18 h9 v8 h7 v-8 h10 v8 h7 v-8 h9 v20 l-7 6 v26 h-28 v-26 l-7 -6z', FOOT, BASE],
  n: ['M32 82 C30 62 38 54 50 48 C43 51 33 53 28 47 C23 41 30 31 40 24 L42 13 L50 21 C68 22 76 44 72 82 Z', BASE],
  b: ['M50 16 a6 6 0 1 1 -0.1 0z', 'M50 26 C63 37 67 49 62 61 H38 C33 49 37 37 50 26 Z', 'M37 61 h26 v8 h-26z', FOOT, BASE],
  q: ['M22 34 L33 64 H67 L78 34 L66 48 L62 24 L55 46 L50 20 L45 46 L38 24 L34 48 Z', 'M33 64 h34 v6 h-34z', FOOT, BASE],
  k: ['M46 8 h8 v7 h7 v8 h-7 v8 h-8 v-8 h-7 v-8 h7z', 'M50 31 C67 31 76 42 71 52 L65 64 H35 L29 52 C24 42 33 31 50 31 Z', 'M35 64 h30 v6 h-30z', FOOT, BASE],
};
const DOTS = {
  q: [[22, 33], [38, 23], [50, 19], [62, 23], [78, 33]],
};

export function Piece({ piece, x = 0, y = 0, size = 100, ghost = false }) {
  const t = piece.toLowerCase();
  const white = piece !== t;
  const s = size / 100;
  return html`<g class=${`chess-piece ${white ? 'is-white' : 'is-black'}${ghost ? ' is-ghost' : ''}`} transform=${`translate(${x} ${y}) scale(${s})`}>
    ${SHAPES[t].map((d) => html`<path d=${d} />`)}
    ${(DOTS[t] || []).map(([cx, cy]) => html`<circle cx=${cx} cy=${cy} r="4.5" />`)}
    ${t === 'n' ? html`<circle class="chess-eye" cx="46" cy="33" r="3" />` : null}
    ${t === 'b' ? html`<path class="chess-cut" d="M53 36 L45 48" />` : null}
  </g>`;
}

// A small standalone picture of a piece (captured pieces, the promotion chooser, the puzzle list).
export function PieceIcon({ piece, size = 18, title }) {
  return html`<svg class="chess-piece-icon" width=${size} height=${size} viewBox="0 0 100 100" role="img" aria-label=${title || pieceName(piece)}>
    <${Piece} piece=${piece} />
  </svg>`;
}

export function pieceName(p) {
  const names = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  return `${p === p.toUpperCase() ? 'White' : 'Black'} ${names[p.toLowerCase()]}`;
}
