import fs from 'fs';
const OUT = new URL('../walls', import.meta.url).pathname; // run: node web/theme/tools/make-walls.mjs
fs.mkdirSync(OUT, { recursive: true });
const P = {
  day:       { base: '#c9ad86', light: '#d6be98', mid: '#bfa078', dark: '#a27e58', line: '#7a5737', bone: '#dcc7a2', loz: '#b39570', well: '#b9986f', plaster: '#e3d8c4', grain: 0.07, mottle: 0.04 },
  lamplight: { base: '#21170f', light: '#2f2217', mid: '#271b12', dark: '#170f09', line: '#0b0703', bone: '#4b3825', loz: '#170f09', well: '#170f09', plaster: '#22180f', grain: 0.10, mottle: 0.045 },
};
const svg = (w, h, body, vb) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb || `0 0 ${w} ${h}`}" preserveAspectRatio="none">${body}</svg>\n`;
const f = n => +n.toFixed(2);

function certosina(c) {
  const T = 60, star = (cx, cy, R, r) => { const pts = []; for (let k = 0; k < 16; k++) { const a = (k * Math.PI) / 8 - Math.PI / 2, rr = k % 2 ? r : R; pts.push(`${f(cx + rr * Math.cos(a))},${f(cy + rr * Math.sin(a))}`); } return `<polygon points="${pts.join(' ')}" fill="${c.bone}" stroke="${c.line}" stroke-width="0.7" stroke-opacity="0.45"/><circle cx="${cx}" cy="${cy}" r="1.4" fill="${c.dark}"/>`; };
  const loz = (cx, cy) => `<polygon points="${cx},${cy - 6} ${cx + 3.4},${cy} ${cx},${cy + 6} ${cx - 3.4},${cy}" fill="${c.loz}" stroke="${c.line}" stroke-width="0.5" stroke-opacity="0.45"/><circle cx="${cx}" cy="${cy}" r="0.9" fill="${c.bone}"/>`;
  let lines = '';
  for (const o of [-T, 0, T]) lines += `<line x1="${-10}" y1="${-10 + o}" x2="${T + 10}" y2="${T + 10 + o}"/><line x1="${T + 10}" y1="${-10 + o}" x2="${-10}" y2="${T + 10 + o}"/>`;
  const string = `<g stroke="${c.line}" stroke-width="3" stroke-opacity="0.2">${lines}</g><g stroke="${c.bone}" stroke-width="0.8" stroke-opacity="0.55">${lines}</g>`;
  let stars = star(30, 30, 8, 3.6); for (const [x, y] of [[0, 0], [T, 0], [0, T], [T, T]]) stars += star(x, y, 8, 3.6);
  let lz = ''; for (const [x, y] of [[30, 0], [30, T], [0, 30], [T, 30]]) lz += loz(x, y);
  return svg(T, T, `<rect width="${T}" height="${T}" fill="${c.base}"/>${string}${lz}${stars}`);
}

function spina(c) {
  const S = 20, CW = 80, W = 160, H = 40; let body = `<rect width="${W}" height="${H}" fill="${c.base}"/>`;
  body += `<clipPath id="a"><rect x="0" y="0" width="${CW}" height="${H}"/></clipPath><clipPath id="b"><rect x="${CW}" y="0" width="${CW}" height="${H}"/></clipPath>`;
  let a = '', b = '';
  for (let k = -6, i = 0; k <= 8; k++, i++) {
    const y0 = k * S, fill = (k % 2 + 2) % 2 ? c.light : c.base;
    a += `<polygon points="0,${y0} ${CW},${y0 - CW} ${CW},${y0 - CW + S} 0,${y0 + S}" fill="${fill}" stroke="${c.line}" stroke-width="0.6" stroke-opacity="0.35"/>`;
    b += `<polygon points="${CW},${y0 - CW} ${W},${y0} ${W},${y0 + S} ${CW},${y0 - CW + S}" fill="${fill}" stroke="${c.line}" stroke-width="0.6" stroke-opacity="0.35"/>`;
  }
  body += `<g clip-path="url(#a)">${a}</g><g clip-path="url(#b)">${b}</g>`;
  for (const x of [0, CW, W]) body += `<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="${c.line}" stroke-width="2.4" stroke-opacity="0.45"/><line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="${c.bone}" stroke-width="0.6" stroke-opacity="0.6"/>`;
  return svg(W, H, body);
}

function cubi(c) {
  const W = 52, s = W / Math.sqrt(3), H = 3 * s; let body = `<rect width="${W}" height="${f(H)}" fill="${c.mid}"/>`;
  const cube = (cx, cy) => {
    const T = [cx, cy - s], UR = [cx + W / 2, cy - s / 2], LR = [cx + W / 2, cy + s / 2], B = [cx, cy + s], LL = [cx - W / 2, cy + s / 2], UL = [cx - W / 2, cy - s / 2], C = [cx, cy];
    const poly = (pts, fill) => `<polygon points="${pts.map(p => p.map(f).join(',')).join(' ')}" fill="${fill}" stroke="${c.line}" stroke-width="0.6" stroke-opacity="0.4" stroke-linejoin="round"/>`;
    return poly([C, UL, T, UR], c.light) + poly([C, UL, LL, B], c.mid) + poly([C, UR, LR, B], c.dark);
  };
  for (const [x, y] of [[0, 0], [W, 0], [W / 2, 1.5 * s], [0, 3 * s], [W, 3 * s]]) body += cube(x, y);
  return svg(W, 90, body, `0 0 ${W} ${f(H)}`);
}

function graticola(c) {
  const T = 48, w = 6; let L = '';
  for (const o of [-T, 0, T]) L += `M${-10},${-10 + o} L${T + 10},${T + 10 + o} M${T + 10},${-10 + o} L${-10},${T + 10 + o} `;
  let body = `<rect width="${T}" height="${T}" fill="${c.well}"/>`;
  body += `<path d="${L}" stroke="${c.line}" stroke-opacity="0.35" stroke-width="${w + 1}" transform="translate(0 1.6)"/>`;
  body += `<path d="${L}" stroke="${c.light}" stroke-width="${w}"/>`;
  body += `<path d="${L}" stroke="${c.mid}" stroke-width="1" stroke-opacity="0.9"/>`;
  for (const [x, y] of [[24, 24], [0, 0], [T, 0], [0, T], [T, T]]) body += `<circle cx="${x}" cy="${y}" r="2.1" fill="${c.bone}" stroke="${c.line}" stroke-width="0.7" stroke-opacity="0.7"/>`;
  return svg(T, T, body);
}

function intonaco(c) {
  const T = 400;
  return svg(T, T, `<filter id="g" filterUnits="userSpaceOnUse" x="0" y="0" width="${T}" height="${T}"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>`
    + `<filter id="m" filterUnits="userSpaceOnUse" x="0" y="0" width="${T}" height="${T}"><feTurbulence type="fractalNoise" baseFrequency="0.01" numOctaves="3" seed="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>`
    + `<rect width="${T}" height="${T}" fill="${c.plaster}"/><rect width="${T}" height="${T}" filter="url(#m)" opacity="${c.mottle}"/><rect width="${T}" height="${T}" filter="url(#g)" opacity="${c.grain}"/>`);
}

function ottagoni(c) {
  const T = 56, k = T / (2 + Math.SQRT2), i = 4.5, ki = (T - 2 * i) / (2 + Math.SQRT2);
  const oct = (o, cc, size) => `${o + cc},${o} ${o + size - cc},${o} ${o + size},${o + cc} ${o + size},${o + size - cc} ${o + size - cc},${o + size} ${o + cc},${o + size} ${o},${o + size - cc} ${o},${o + cc}`;
  const r = (n) => +n.toFixed(2);
  return svg(T, T, `<rect width="${T}" height="${T}" fill="${c.well}"/>`
    + `<polygon points="${oct(0, r(k), T)}" fill="${c.light}" stroke="${c.line}" stroke-width="0.8" stroke-opacity="0.45"/>`
    + `<polygon points="${oct(i, r(ki), T - 2 * i)}" fill="none" stroke="${c.bone}" stroke-width="0.8" stroke-opacity="0.7"/>`
    + `<circle cx="${T / 2}" cy="${T / 2}" r="1.6" fill="${c.loz}" stroke="${c.line}" stroke-width="0.5" stroke-opacity="0.4"/>`);
}

const walls = { certosina, spina, cubi, graticola, intonaco, ottagoni };
for (const [id, fn] of Object.entries(walls)) for (const t of ['day', 'lamplight']) fs.writeFileSync(`${OUT}/${id}-${t}.svg`, fn(P[t]));
fs.writeFileSync(`${OUT}/walls.json`, JSON.stringify([
  { id: 'certosina', name: 'Certosina', description: 'Small inlaid stars and lozenges on a fine diagonal stringing, after the bone-and-wood inlay of the Certosa workshops.' },
  { id: 'spina', name: 'Spina', description: 'Herringbone planks of pear and maple, the fish-spine pattern of old floors and cupboard backs.' },
  { id: 'cubi', name: 'Cubi', description: 'Tumbling-block cubes in three woods: the trompe-l\u2019oeil of the Urbino studiolo, kept soft.' },
  { id: 'graticola', name: 'Graticola', description: 'A cupboard lattice of crossed maple laths with small studs at every crossing.' },
  { id: 'intonaco', name: 'Intonaco', description: 'Plain lime plaster with a faint grain. The quietest wall.' },
  { id: 'ottagoni', name: 'Ottagoni', description: 'Maple octagons with small walnut squares between them, like the inlaid floor of a Renaissance chapel.' },
], null, 2) + '\n');
console.log(fs.readdirSync(OUT).join(' '));
