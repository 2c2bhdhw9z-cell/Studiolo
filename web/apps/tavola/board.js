// Tavola's board model: geometry, text layout, colours from the design tokens and the SVG
// drawing shared by the live canvas and the PNG/SVG export.
import { html, render } from '/os/lib.js';

export const GRID = 20;
export const PIGMENTS = ['lapis', 'vermilion', 'verdigris', 'ochre', 'malachite', 'murex'];
export const PIGMENT_NAMES = { lapis: 'Lapis', vermilion: 'Vermilion', verdigris: 'Verdigris', ochre: 'Ochre', malachite: 'Malachite', murex: 'Murex' };
export const SHAPES = new Set(['rect', 'ellipse', 'diamond']);
export const TEXTY = new Set(['rect', 'ellipse', 'diamond', 'note', 'text', 'frame']);
export const DEFAULT_STYLE = { stroke: 'ink', fill: 'none', width: 2, dash: 'solid', size: 18, align: 'center' };

export const uid = () => Math.random().toString(36).slice(2, 10);
export const snap = (v, on) => (on ? Math.round(v / GRID) * GRID : v);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

// ---------- reading a file ----------
export function emptyBoard() {
  return { items: [], connectors: [], view: { x: -80, y: -60, zoom: 1, grid: true } };
}

// Accepts the JSON text of a .tavola file. Throws when it is not a board.
export function parseBoard(text) {
  if (!String(text || '').trim()) return emptyBoard();
  const d = JSON.parse(text);
  if (!d || typeof d !== 'object' || !Array.isArray(d.items)) throw new Error('This file is not a Tavola board.');
  const items = d.items
    .filter((it) => it && typeof it === 'object' && it.id && it.type)
    .map((it) => {
      const o = {
        id: String(it.id), type: String(it.type), x: num(it.x), y: num(it.y), w: Math.max(1, num(it.w, 160)), h: Math.max(1, num(it.h, 100)),
        text: typeof it.text === 'string' ? it.text : '', style: { ...DEFAULT_STYLE, ...(it.style || {}) },
      };
      if (it.type === 'pen') {
        o.points = Array.isArray(it.points) ? it.points.filter((p) => Array.isArray(p)).map((p) => [num(p[0]), num(p[1])]) : [];
        o.pw = Math.max(1, num(it.pw, o.w));
        o.ph = Math.max(1, num(it.ph, o.h));
      }
      if (it.type === 'image') o.src = String(it.src || '');
      if (it.auto) o.auto = true;
      return o;
    });
  const ids = new Set(items.map((i) => i.id));
  const end = (e) => (e && e.id && ids.has(String(e.id)) ? { id: String(e.id), x: num(e.x), y: num(e.y) } : { x: num(e?.x), y: num(e?.y) });
  const connectors = (Array.isArray(d.connectors) ? d.connectors : [])
    .filter((c) => c && c.id && c.a && c.b)
    .map((c) => ({ id: String(c.id), type: c.type === 'line' ? 'line' : 'arrow', a: end(c.a), b: end(c.b), label: typeof c.label === 'string' ? c.label : '', style: { ...DEFAULT_STYLE, size: 14, ...(c.style || {}) } }));
  const v = d.view || {};
  return { items, connectors, view: { x: num(v.x, -80), y: num(v.y, -60), zoom: clamp(num(v.zoom, 1), 0.1, 4), grid: v.grid !== false } };
}

export function serialize(doc) {
  return JSON.stringify({ type: 'tavola', version: 1, items: doc.items, connectors: doc.connectors, view: doc.view }, null, 1);
}

// ---------- colours (read from the tokens of the current theme) ----------
function rgbOf(s) {
  const str = String(s);
  const m = str.match(/-?[\d.]+/g) || ['0', '0', '0'];
  const v = m.slice(0, 3).map(Number);
  return str.startsWith('color(') ? v.map((x) => x * 255) : v;
}
export function mix(a, b, t) {
  const A = rgbOf(a), B = rgbOf(b);
  return `rgb(${A.map((v, i) => Math.round(v * t + B[i] * (1 - t))).join(', ')})`;
}

export function readPalette(host) {
  const theme = document.documentElement.dataset.theme === 'lamplight' ? 'lamplight' : 'day';
  const probe = document.createElement('span');
  probe.style.display = 'none';
  (host || document.body).append(probe);
  const read = (css, accent) => {
    if (accent) {
      probe.setAttribute('data-theme', theme);
      probe.setAttribute('data-accent', accent);
    } else {
      probe.removeAttribute('data-theme');
      probe.removeAttribute('data-accent');
    }
    probe.style.color = '';
    probe.style.color = css;
    return getComputedStyle(probe).color;
  };
  const pal = {
    theme, ink: read('var(--st-ink)'), ink2: read('var(--st-ink-2)'), ink3: read('var(--st-ink-3)'),
    surface: read('var(--st-surface)'), surface2: read('var(--st-surface-2)'), surface3: read('var(--st-surface-3)'),
    line: read('var(--st-line)'), lineStrong: read('var(--st-line-strong)'), accent: read('var(--st-accent)'), focus: read('var(--st-focus)'),
  };
  for (const p of PIGMENTS) pal[p] = read('var(--st-accent)', p);
  probe.removeAttribute('data-theme');
  probe.removeAttribute('data-accent');
  probe.style.fontFamily = 'var(--st-font-ui)';
  pal.ui = getComputedStyle(probe).fontFamily;
  probe.style.fontFamily = 'var(--st-font-display)';
  pal.display = getComputedStyle(probe).fontFamily;
  probe.remove();
  return pal;
}

export const strokeColor = (pal, name) => (PIGMENTS.includes(name) ? pal[name] : name === 'none' ? 'none' : pal.ink);
export function fillColor(pal, name, type) {
  if (PIGMENTS.includes(name)) return mix(pal[name], pal.surface, type === 'note' ? (pal.theme === 'day' ? 0.3 : 0.42) : 0.2);
  if (name === 'paper') return pal.surface;
  return type === 'note' ? mix(pal.ochre, pal.surface, 0.3) : 'none';
}
export function dashArray(dash, width) {
  if (dash === 'dashed') return `${width * 4} ${width * 3}`;
  if (dash === 'dotted') return `${Math.max(1, width * 0.6)} ${width * 2.4}`;
  return undefined;
}

// ---------- text layout ----------
const ctx = document.createElement('canvas').getContext('2d');
export function wrapText(text, size, family, maxW) {
  ctx.font = `${size}px ${family}`;
  const width = (s) => ctx.measureText(s).width;
  const out = [];
  for (const para of String(text || '').split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const cand = line ? line + ' ' + word : word;
      if (width(cand) <= maxW) {
        line = cand;
        continue;
      }
      if (line) out.push(line);
      line = '';
      if (width(word) <= maxW) {
        line = word;
        continue;
      }
      let chunk = '';
      for (const ch of word) {
        if (chunk && width(chunk + ch) > maxW) {
          out.push(chunk);
          chunk = ch;
        } else chunk += ch;
      }
      line = chunk;
    }
    out.push(line);
  }
  return out;
}
export function textWidth(text, size, family) {
  ctx.font = `${size}px ${family}`;
  return Math.max(0, ...String(text || '').split('\n').map((l) => ctx.measureText(l).width));
}

// Where the text of an item goes: { x, y (top), w, lines, lh, size, align }.
export function textBox(it, pal) {
  const size = num(it.style?.size, 18);
  const lh = Math.round(size * 1.3);
  const align = it.style?.align || 'center';
  let padX = 10, innerW;
  if (it.type === 'text') padX = 4;
  else if (it.type === 'note') padX = 14;
  else if (it.type === 'ellipse') padX = it.w * 0.15;
  else if (it.type === 'diamond') padX = it.w * 0.22;
  innerW = Math.max(10, it.w - padX * 2);
  const family = it.type === 'frame' ? pal.display : pal.ui;
  const lines = wrapText(it.text, size, family, innerW);
  const total = Math.max(1, lines.length) * lh;
  let top;
  if (it.type === 'text') top = it.y + 4;
  else if (it.type === 'note') top = it.y + 14;
  else if (it.type === 'frame') top = it.y - lh - 2;
  else top = it.y + it.h / 2 - total / 2;
  return { x: it.x + padX, y: top, w: innerW, lines, lh, size, align, family, total };
}

// Text items grow with their text; auto ones also grow sideways until 480.
export function fitText(it, pal) {
  if (it.type !== 'text') return;
  const size = num(it.style?.size, 18);
  if (it.auto) it.w = clamp(Math.ceil(textWidth(it.text || ' ', size, pal.ui)) + 14, 40, 480);
  const tb = textBox(it, pal);
  it.h = Math.max(1, tb.lines.length) * tb.lh + 8;
}

// ---------- geometry ----------
export const center = (it) => ({ x: it.x + it.w / 2, y: it.y + it.h / 2 });

// The point where a ray from the item's centre towards t leaves its outline, plus a gap.
export function edgePoint(it, t, gap = 0) {
  const c = center(it);
  let dx = t.x - c.x, dy = t.y - c.y;
  if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) dy = -1;
  const hw = Math.max(it.w / 2, 1), hh = Math.max(it.h / 2, 1);
  let s;
  if (it.type === 'ellipse') s = 1 / Math.hypot(dx / hw, dy / hh);
  else if (it.type === 'diamond') s = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh);
  else s = Math.min(dx ? hw / Math.abs(dx) : Infinity, dy ? hh / Math.abs(dy) : Infinity);
  const k = s + gap / Math.hypot(dx, dy);
  return { x: c.x + dx * k, y: c.y + dy * k };
}

export function connEnds(c, index) {
  const A = c.a.id ? index.get(c.a.id) : null;
  const B = c.b.id ? index.get(c.b.id) : null;
  const ta = A ? center(A) : c.a;
  const tb = B ? center(B) : c.b;
  const pa = A ? edgePoint(A, tb, 3) : { x: c.a.x, y: c.a.y };
  const pb = B ? edgePoint(B, ta, 3) : { x: c.b.x, y: c.b.y };
  return [pa, pb];
}

export function contains(it, p, tol = 0) {
  if (it.type === 'ellipse') {
    const c = center(it);
    return ((p.x - c.x) / (it.w / 2 + tol)) ** 2 + ((p.y - c.y) / (it.h / 2 + tol)) ** 2 <= 1;
  }
  if (it.type === 'diamond') {
    const c = center(it);
    return Math.abs(p.x - c.x) / (it.w / 2 + tol) + Math.abs(p.y - c.y) / (it.h / 2 + tol) <= 1;
  }
  return p.x >= it.x - tol && p.x <= it.x + it.w + tol && p.y >= it.y - tol && p.y <= it.y + it.h + tol;
}

export function bboxOf(list) {
  if (!list.length) return null;
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const b of list) {
    x1 = Math.min(x1, b.x);
    y1 = Math.min(y1, b.y);
    x2 = Math.max(x2, b.x + (b.w || 0));
    y2 = Math.max(y2, b.y + (b.h || 0));
  }
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

export function contentBox(doc, index) {
  const boxes = doc.items.map((it) => (it.type === 'frame' ? { x: it.x, y: it.y - 30, w: it.w, h: it.h + 30 } : it));
  for (const c of doc.connectors) {
    const [a, b] = connEnds(c, index);
    boxes.push({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  }
  return bboxOf(boxes);
}

export function penPath(it) {
  const sx = it.w / it.pw, sy = it.h / it.ph;
  const pts = it.points.map((p) => [it.x + p[0] * sx, it.y + p[1] * sy]);
  if (!pts.length) return '';
  if (pts.length < 3) return `M${pts[0][0]} ${pts[0][1]} L${pts[pts.length - 1][0] + 0.01} ${pts[pts.length - 1][1]}`;
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += ` Q${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const l = pts[pts.length - 1];
  return d + ` L${l[0].toFixed(1)} ${l[1].toFixed(1)}`;
}

// ---------- drawing ----------
function textNode(it, pal, color) {
  if (!it.text) return null;
  const tb = textBox(it, pal);
  const anchor = tb.align === 'left' ? 'start' : tb.align === 'right' ? 'end' : 'middle';
  const tx = tb.align === 'left' ? tb.x : tb.align === 'right' ? tb.x + tb.w : tb.x + tb.w / 2;
  const frame = it.type === 'frame';
  return html`<text font-family=${tb.family} font-size=${tb.size} fill=${color} text-anchor=${frame ? 'start' : anchor} style=${frame ? 'font-variant-caps: all-small-caps; letter-spacing: 0.06em' : undefined}>
    ${tb.lines.map((l, i) => html`<tspan x=${frame ? it.x + 2 : tx} y=${(tb.y + i * tb.lh + tb.lh / 2 + tb.size * 0.34).toFixed(1)}>${l || ' '}</tspan>`)}
  </text>`;
}

function itemNode(it, pal, o) {
  const s = it.style || DEFAULT_STYLE;
  const stroke = strokeColor(pal, s.stroke);
  const sw = Number(s.width) || 2;
  const dash = dashArray(s.dash, sw);
  const hit = o.live ? it.id : undefined;
  const editing = o.editing === it.id;
  const label = editing ? null : textNode(it, pal, it.type === 'text' ? stroke : pal.ink);
  const common = { stroke, 'stroke-width': sw, 'stroke-dasharray': dash, 'stroke-linejoin': 'round' };
  switch (it.type) {
    case 'rect':
      return html`<g key=${it.id}><rect data-hit=${hit} x=${it.x} y=${it.y} width=${it.w} height=${it.h} rx="4" fill=${fillColor(pal, s.fill, 'rect')} pointer-events="all" ...${common} />${label}</g>`;
    case 'ellipse':
      return html`<g key=${it.id}><ellipse data-hit=${hit} cx=${it.x + it.w / 2} cy=${it.y + it.h / 2} rx=${it.w / 2} ry=${it.h / 2} fill=${fillColor(pal, s.fill, 'ellipse')} pointer-events="all" ...${common} />${label}</g>`;
    case 'diamond': {
      const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
      return html`<g key=${it.id}><polygon data-hit=${hit} points=${`${cx},${it.y} ${it.x + it.w},${cy} ${cx},${it.y + it.h} ${it.x},${cy}`} fill=${fillColor(pal, s.fill, 'diamond')} pointer-events="all" ...${common} />${label}</g>`;
    }
    case 'note':
      return html`<g key=${it.id}>
        <rect x=${it.x + 1} y=${it.y + 3} width=${it.w} height=${it.h} rx="3" fill=${pal.ink} opacity="0.16" />
        <rect data-hit=${hit} x=${it.x} y=${it.y} width=${it.w} height=${it.h} rx="3" fill=${fillColor(pal, s.fill, 'note')} stroke=${mix(pal.ink, pal.surface, 0.12)} stroke-width="1" pointer-events="all" />
        ${label}
      </g>`;
    case 'text':
      return html`<g key=${it.id}><rect data-hit=${hit} x=${it.x} y=${it.y} width=${it.w} height=${it.h} fill="none" pointer-events="all" />${label}</g>`;
    case 'image':
      return html`<g key=${it.id}><image data-hit=${hit} href=${(o.images && o.images.get(it.src)) || '/api/fs/read?path=' + encodeURIComponent(it.src)} x=${it.x} y=${it.y} width=${it.w} height=${it.h} preserveAspectRatio="none" pointer-events="all" /></g>`;
    case 'pen':
      return html`<g key=${it.id}>
        <path d=${penPath(it)} fill="none" stroke=${stroke} stroke-width=${sw} stroke-linecap="round" stroke-linejoin="round" stroke-dasharray=${dash} />
        ${o.live && html`<path data-hit=${hit} d=${penPath(it)} fill="none" stroke="transparent" stroke-width=${Math.max(sw, 12 / o.zoom)} pointer-events="stroke" />`}
      </g>`;
    case 'frame':
      return html`<g key=${it.id}>
        <rect x=${it.x} y=${it.y} width=${it.w} height=${it.h} rx="6" fill=${mix(pal.surface2, pal.surface, 0.7)} stroke=${pal.lineStrong} stroke-width=${1.5} />
        ${o.live && html`<rect data-hit=${hit} x=${it.x} y=${it.y} width=${it.w} height=${it.h} fill="none" stroke="transparent" stroke-width=${14 / o.zoom} pointer-events="stroke" />`}
        ${label ? html`<g data-hit=${hit} pointer-events="all">${textNode({ ...it, text: it.text }, pal, pal.ink2)}</g>` : null}
        ${!it.text && !editing && o.live && html`<text data-hit=${hit} x=${it.x + 2} y=${it.y - 8} font-family=${pal.display} font-size=${14} fill=${pal.ink3} pointer-events="all">Frame</text>`}
      </g>`;
    default:
      return null;
  }
}

function connectorNode(c, pal, index, o) {
  const s = c.style || DEFAULT_STYLE;
  const stroke = strokeColor(pal, s.stroke);
  const sw = Number(s.width) || 2;
  const [a, b] = connEnds(c, index);
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
  let head = null, bx = b.x, by = b.y;
  if (c.type === 'arrow') {
    const hs = 9 + sw * 2;
    const p1 = `${b.x - ux * hs - uy * hs * 0.5},${b.y - uy * hs + ux * hs * 0.5}`;
    const p2 = `${b.x - ux * hs + uy * hs * 0.5},${b.y - uy * hs - ux * hs * 0.5}`;
    head = html`<polygon points=${`${b.x},${b.y} ${p1} ${p2}`} fill=${stroke} stroke=${stroke} stroke-width="1" stroke-linejoin="round" />`;
    bx = b.x - ux * hs * 0.7;
    by = b.y - uy * hs * 0.7;
  }
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const editing = o.editing === c.id;
  let label = null;
  if (c.label && !editing) {
    const size = Number(s.size) || 14;
    const lines = String(c.label).split('\n');
    const lh = Math.round(size * 1.3);
    const w = Math.max(...lines.map((l) => textWidth(l, size, pal.ui))) + 12;
    const h = lines.length * lh + 4;
    label = html`<g>
      <rect x=${mx - w / 2} y=${my - h / 2} width=${w} height=${h} rx="3" fill=${pal.surface} />
      <text font-family=${pal.ui} font-size=${size} fill=${pal.ink} text-anchor="middle">${lines.map((l, i) => html`<tspan x=${mx} y=${(my - h / 2 + 2 + i * lh + lh / 2 + size * 0.34).toFixed(1)}>${l || ' '}</tspan>`)}</text>
    </g>`;
  }
  return html`<g key=${c.id}>
    <line x1=${a.x} y1=${a.y} x2=${bx} y2=${by} stroke=${stroke} stroke-width=${sw} stroke-linecap="round" stroke-dasharray=${dashArray(s.dash, sw)} />
    ${head}
    ${o.live && html`<line data-hit=${c.id} x1=${a.x} y1=${a.y} x2=${b.x} y2=${b.y} stroke="transparent" stroke-width=${Math.max(sw, 14 / o.zoom)} pointer-events="stroke" />`}
    ${label && html`<g data-hit=${o.live ? c.id : undefined} pointer-events="all">${label}</g>`}
  </g>`;
}

// Frames lie under everything, then the items in their order, then the connectors.
export function boardNodes(doc, pal, index, o = {}) {
  const frames = doc.items.filter((it) => it.type === 'frame');
  const rest = doc.items.filter((it) => it.type !== 'frame');
  return [
    ...frames.map((it) => itemNode(it, pal, o)),
    ...rest.map((it) => itemNode(it, pal, o)),
    ...doc.connectors.map((c) => connectorNode(c, pal, index, o)),
  ];
}

// ---------- export ----------
async function asDataUrl(url) {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) throw new Error('missing');
  const blob = await res.blob();
  return new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = no;
    r.readAsDataURL(blob);
  });
}

export async function exportSvg(doc, pal) {
  const index = new Map(doc.items.map((i) => [i.id, i]));
  const box = contentBox(doc, index) || { x: 0, y: 0, w: 400, h: 300 };
  const pad = 40;
  const images = new Map();
  for (const it of doc.items) {
    if (it.type === 'image' && it.src && !images.has(it.src)) {
      try {
        images.set(it.src, await asDataUrl('/api/fs/read?path=' + encodeURIComponent(it.src)));
      } catch {
        /* a missing picture is left out */
      }
    }
  }
  const w = Math.ceil(box.w + pad * 2), h = Math.ceil(box.h + pad * 2);
  const holder = document.createElement('div');
  render(
    html`<svg xmlns="http://www.w3.org/2000/svg" width=${w} height=${h} viewBox=${`${box.x - pad} ${box.y - pad} ${w} ${h}`}>
      <rect x=${box.x - pad} y=${box.y - pad} width=${w} height=${h} fill=${pal.surface} />
      ${boardNodes(doc, pal, index, { images, live: false, zoom: 1 })}
    </svg>`,
    holder
  );
  const svg = new XMLSerializer().serializeToString(holder.firstChild);
  render(null, holder);
  return { svg, w, h };
}

export async function exportPng(doc, pal, scale = 2) {
  const { svg, w, h } = await exportSvg(doc, pal);
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    await new Promise((ok, no) => {
      img.onload = ok;
      img.onerror = () => no(new Error('The board could not be drawn.'));
      img.src = url;
    });
    const k = Math.min(scale, 16000 / Math.max(w, h));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * k));
    canvas.height = Math.max(1, Math.round(h * k));
    const g = canvas.getContext('2d');
    g.scale(k, k);
    g.drawImage(img, 0, 0, w, h);
    return await new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be made.'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
