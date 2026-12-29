// Easel: a paint app. Layers, smooth brush, pencil, eraser, shapes, flood fill, text,
// eyedropper, rectangle selection, pan and zoom, and 100 steps of undo. Saves PNG (or the
// picture's own JPG/WebP format) into the person's files.
import { html, useEffect, useRef, useState } from '/os/lib.js';
import { api } from '/os/api.js';
import {
  Button, IconButton, MenuButton, Slider, Segmented, Select, Dialog, NumberField, Checkbox,
  confirm, prompt, toast, openFileDialog, saveFileDialog,
} from '/ui/index.js';

const TYPES = ['.png', '.jpg', '.jpeg', '.webp'];
const HISTORY_MAX = 100;
const HISTORY_BYTES = 700 * 1024 * 1024; // pixel copies kept for undo
const MAX_SIDE = 4096;

const PIGMENTS = [
  { name: 'Lapis', hex: '#2a4d8c' }, { name: 'Vermilion', hex: '#d9381e' }, { name: 'Verdigris', hex: '#2f8f83' },
  { name: 'Ochre', hex: '#c8862a' }, { name: 'Malachite', hex: '#2e8b57' }, { name: 'Murex', hex: '#7b2a68' },
];
const EARTHS = [
  { name: 'Lead white', hex: '#f6f1e7' }, { name: 'Bone black', hex: '#1f1b18' }, { name: 'Raw umber', hex: '#7a5c3e' },
  { name: 'Burnt umber', hex: '#6b3a22' }, { name: 'Raw sienna', hex: '#c0803f' }, { name: 'Burnt sienna', hex: '#a3522b' },
  { name: 'Yellow ochre', hex: '#d6a44a' }, { name: 'Terre verte', hex: '#6f8566' }, { name: 'Venetian red', hex: '#a63a2b' },
  { name: 'Caput mortuum', hex: '#5a2a27' },
];
const TOOLS = [
  { id: 'brush', key: 'b', icon: 'brush', label: 'Brush' },
  { id: 'pencil', key: 'p', icon: 'pencil', label: 'Pencil' },
  { id: 'eraser', key: 'e', icon: 'eraser', label: 'Eraser' },
  { id: 'line', key: 'l', icon: 'line', label: 'Line' },
  { id: 'rect', key: 'r', icon: 'rect', label: 'Rectangle' },
  { id: 'ellipse', key: 'o', icon: 'ellipse', label: 'Ellipse' },
  { id: 'fill', key: 'g', icon: 'fill', label: 'Fill' },
  { id: 'text', key: 't', icon: 'text', label: 'Text' },
  { id: 'picker', key: 'i', icon: 'eyedropper', label: 'Eyedropper' },
  { id: 'select', key: 'v', icon: 'select', label: 'Select' },
  { id: 'hand', key: 'h', icon: 'hand', label: 'Hand' },
];
const PRESETS = [
  { value: '1200x800', label: 'Landscape, 1200 × 800' },
  { value: '800x1200', label: 'Portrait, 800 × 1200' },
  { value: '1080x1080', label: 'Square, 1080 × 1080' },
  { value: '1280x720', label: 'HD, 1280 × 720' },
  { value: '1920x1080', label: 'Full HD, 1920 × 1080' },
  { value: '1240x1754', label: 'A4 at 150 dpi, 1240 × 1754' },
  { value: '640x480', label: 'Small, 640 × 480' },
  { value: 'custom', label: 'Custom size' },
];
const FONTS = [
  { value: 'serif', label: 'Garamond', css: '"EB Garamond", Garamond, Georgia, serif' },
  { value: 'sans', label: 'Alegreya Sans', css: '"Alegreya Sans", "Segoe UI", sans-serif' },
  { value: 'mono', label: 'Plex Mono', css: '"IBM Plex Mono", ui-monospace, monospace' },
];

// ---------- small helpers ----------
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
const ctxOf = (c) => c.getContext('2d');
let layerSeq = 0;
function newLayer(w, h, name) {
  layerSeq += 1;
  return { id: `l${layerSeq}`, name, canvas: makeCanvas(w, h), visible: true, opacity: 1 };
}
function copyCanvas(src) {
  const c = makeCanvas(src.width, src.height);
  ctxOf(c).drawImage(src, 0, 0);
  return c;
}
const hex2 = (n) => n.toString(16).padStart(2, '0');
const rgbToHex = (r, g, b) => `#${hex2(r)}${hex2(g)}${hex2(b)}`;
function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const extOf = (p) => (/\.[^./]+$/.exec(p || '') || [''])[0].toLowerCase();
const baseName = (p) => (p || '').split('/').pop();
const dirOf = (p) => (p && p.includes('/') ? p.slice(0, p.lastIndexOf('/')) || '/' : '');
function mimeFor(p) {
  const x = extOf(p);
  if (x === '.jpg' || x === '.jpeg') return 'image/jpeg';
  if (x === '.webp') return 'image/webp';
  return 'image/png';
}
function clampRect(r, w, h) {
  if (!r) return null;
  const x0 = Math.max(0, Math.floor(r.x));
  const y0 = Math.max(0, Math.floor(r.y));
  const x1 = Math.min(w, Math.ceil(r.x + r.w));
  const y1 = Math.min(h, Math.ceil(r.y + r.h));
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}
function unionRect(a, b) {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}
const normRect = (x0, y0, x1, y1) => ({ x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) });
const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('The picture could not be read.'));
    img.src = url;
  });
}

// Scanline flood fill on one layer. Returns the mask (grown by 1 px so antialiased edges are
// covered) and its bounding box, or null.
function floodMask(img, w, h, sx, sy, tol) {
  const d = img.data;
  const i0 = (sy * w + sx) * 4;
  const r0 = d[i0];
  const g0 = d[i0 + 1];
  const b0 = d[i0 + 2];
  const a0 = d[i0 + 3];
  const match = (p) => {
    const i = p * 4;
    // Fully transparent pixels match each other whatever their hidden colour.
    if (a0 === 0 && d[i + 3] <= tol) return true;
    return Math.abs(d[i] - r0) <= tol && Math.abs(d[i + 1] - g0) <= tol && Math.abs(d[i + 2] - b0) <= tol && Math.abs(d[i + 3] - a0) <= tol;
  };
  const mask = new Uint8Array(w * h);
  const stack = [sx, sy];
  let minX = sx;
  let maxX = sx;
  let minY = sy;
  let maxY = sy;
  while (stack.length) {
    const y = stack.pop();
    const x = stack.pop();
    const row = y * w;
    if (mask[row + x] || !match(row + x)) continue;
    let lx = x;
    while (lx > 0 && !mask[row + lx - 1] && match(row + lx - 1)) lx--;
    let rx = x;
    while (rx < w - 1 && !mask[row + rx + 1] && match(row + rx + 1)) rx++;
    let up = false;
    let down = false;
    for (let i = lx; i <= rx; i++) {
      const q = row + i;
      mask[q] = 1;
      if (y > 0) {
        const ok = !mask[q - w] && match(q - w);
        if (ok && !up) stack.push(i, y - 1);
        up = ok;
      }
      if (y < h - 1) {
        const ok = !mask[q + w] && match(q + w);
        if (ok && !down) stack.push(i, y + 1);
        down = ok;
      }
    }
    if (lx < minX) minX = lx;
    if (rx > maxX) maxX = rx;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  // Grow by one pixel into antialiased edges, but not into pixels of a clearly different colour.
  const edge = Math.max(tol * 2, 128);
  const soft = (p) => {
    const i = p * 4;
    return Math.max(Math.abs(d[i] - r0), Math.abs(d[i + 1] - g0), Math.abs(d[i + 2] - b0), Math.abs(d[i + 3] - a0)) <= edge;
  };
  const x0 = Math.max(0, minX - 1);
  const y0 = Math.max(0, minY - 1);
  const x1 = Math.min(w - 1, maxX + 1);
  const y1 = Math.min(h - 1, maxY + 1);
  const grown = new Uint8Array(w * h);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const p = y * w + x;
      if (mask[p]) grown[p] = 1;
      else if (((x > 0 && mask[p - 1]) || (x < w - 1 && mask[p + 1]) || (y > 0 && mask[p - w]) || (y < h - 1 && mask[p + w])) && soft(p)) grown[p] = 1;
    }
  }
  return { mask: grown, rect: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } };
}

export default function Easel({ win, os, args }) {
  const rootRef = useRef(null);
  const stageRef = useRef(null);
  const viewRef = useRef(null);
  const textRef = useRef(null);
  const [, setTick] = useState(0);
  const bump = () => setTick((t) => t + 1);

  // Everything the pointer handlers need lives in one mutable store, so no handler sees stale state.
  const S = useRef(null);
  if (!S.current) {
    const w = 1200;
    const h = 800;
    const bg = newLayer(w, h, 'Background');
    const c = ctxOf(bg.canvas);
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, w, h);
    S.current = {
      w, h, layers: [bg], active: bg.id,
      tool: 'brush', color: '#2a4d8c', size: 12, opacity: 100, tolerance: 12, shapeFill: 'outline',
      fontSize: 48, font: 'serif', bold: false,
      recent: (os.settings.get('app.easel.recent') || []).filter((x) => /^#[0-9a-f]{6}$/i.test(x)).slice(0, 10),
      zoom: 1, panX: 0, panY: 0, autoFit: true,
      hist: [], histPos: 0, savedPos: 0,
      path: null, mtime: null, status: '', loading: false,
      drag: null, sel: null, float: null, clip: null, text: null,
      space: false, cursor: null, hover: null,
      stroke: makeCanvas(w, h), tmp: makeCanvas(w, h),
      dialog: null,
    };
  }
  const s = S.current;
  const activeLayer = () => s.layers.find((L) => L.id === s.active) || s.layers[s.layers.length - 1];

  // ---------- rendering ----------
  let raf = useRef(0);
  function render() {
    const view = viewRef.current;
    if (!view) return;
    if (view.width !== s.w || view.height !== s.h) {
      view.width = s.w;
      view.height = s.h;
    }
    const c = ctxOf(view);
    c.clearRect(0, 0, s.w, s.h);
    const A = activeLayer();
    for (const L of s.layers) {
      if (!L.visible) continue;
      let src = L.canvas;
      if (L === A && (s.drag?.stroke || s.float)) {
        const t = ctxOf(s.tmp);
        t.clearRect(0, 0, s.w, s.h);
        t.drawImage(L.canvas, 0, 0);
        if (s.drag?.stroke) {
          t.save();
          t.globalAlpha = s.opacity / 100;
          if (s.drag.erase) t.globalCompositeOperation = 'destination-out';
          t.drawImage(s.stroke, 0, 0);
          t.restore();
        }
        if (s.float) t.drawImage(s.float.canvas, s.float.x, s.float.y);
        src = s.tmp;
      }
      c.globalAlpha = L.opacity;
      c.drawImage(src, 0, 0);
    }
    c.globalAlpha = 1;
  }
  function schedule() {
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      render();
    });
  }
  function resizeWork() {
    for (const k of ['stroke', 'tmp']) {
      if (s[k].width !== s.w || s[k].height !== s.h) s[k] = makeCanvas(s.w, s.h);
    }
  }

  // ---------- view: zoom and pan ----------
  function stageSize() {
    const el = stageRef.current;
    return el ? { w: el.clientWidth, h: el.clientHeight } : { w: 800, h: 600 };
  }
  function fit() {
    const { w, h } = stageSize();
    const z = Math.max(0.02, Math.min(8, (w - 48) / s.w, (h - 48) / s.h));
    s.zoom = z;
    s.panX = Math.round((w - s.w * z) / 2);
    s.panY = Math.round((h - s.h * z) / 2);
    s.autoFit = true;
    bump();
  }
  function zoomTo(z, cx, cy) {
    const { w, h } = stageSize();
    const px = cx ?? w / 2;
    const py = cy ?? h / 2;
    const nz = Math.max(0.02, Math.min(32, z));
    s.panX = px - ((px - s.panX) * nz) / s.zoom;
    s.panY = py - ((py - s.panY) * nz) / s.zoom;
    s.zoom = nz;
    s.autoFit = false;
    bump();
  }
  const zoomStep = (dir) => {
    const steps = [0.05, 0.1, 0.25, 0.33, 0.5, 0.67, 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32];
    const next = dir > 0 ? steps.find((z) => z > s.zoom + 1e-6) : [...steps].reverse().find((z) => z < s.zoom - 1e-6);
    zoomTo(next ?? s.zoom);
  };
  function docPoint(e) {
    const r = stageRef.current.getBoundingClientRect();
    return { x: (e.clientX - r.left - s.panX) / s.zoom, y: (e.clientY - r.top - s.panY) / s.zoom };
  }

  // ---------- history ----------
  function pushHistory(entry) {
    const top = s.hist[s.histPos - 1];
    if (entry.key && top && top.key === entry.key && Date.now() - top.at < 1500 && s.histPos === s.hist.length) {
      top.redo = entry.redo;
      top.at = Date.now();
      if (s.savedPos === s.histPos) s.savedPos = -1;
    } else {
      s.hist = s.hist.slice(0, s.histPos);
      if (s.savedPos > s.histPos) s.savedPos = -1;
      entry.at = Date.now();
      s.hist.push(entry);
      let bytes = s.hist.reduce((n, x) => n + (x.bytes || 0), 0);
      while (s.hist.length > 1 && (s.hist.length > HISTORY_MAX || bytes > HISTORY_BYTES)) {
        bytes -= s.hist.shift().bytes || 0;
        s.savedPos -= 1;
      }
      s.histPos = s.hist.length;
    }
    s.status = '';
    bump();
  }
  function pushPixels(L, rect, before, label) {
    const after = ctxOf(L.canvas).getImageData(rect.x, rect.y, rect.w, rect.h);
    pushHistory({
      label,
      bytes: before.data.length + after.data.length,
      undo: () => ctxOf(L.canvas).putImageData(before, rect.x, rect.y),
      redo: () => ctxOf(L.canvas).putImageData(after, rect.x, rect.y),
    });
    schedule();
  }
  function snapshot() {
    return { w: s.w, h: s.h, active: s.active, layers: s.layers.map((L) => ({ L, name: L.name, visible: L.visible, opacity: L.opacity, canvas: L.canvas })) };
  }
  function restore(snap) {
    s.w = snap.w;
    s.h = snap.h;
    s.active = snap.active;
    s.layers = snap.layers.map((x) => {
      x.L.name = x.name;
      x.L.visible = x.visible;
      x.L.opacity = x.opacity;
      x.L.canvas = x.canvas;
      return x.L;
    });
    resizeWork();
    if (s.sel) s.sel = clampRect(s.sel, s.w, s.h);
  }
  // A change to the layer list or the canvas. `fn` must replace canvases, never draw on old ones.
  function structural(label, fn, key) {
    settle();
    const before = snapshot();
    const sizeBefore = `${s.w}x${s.h}`;
    if (fn() === false) return;
    const after = snapshot();
    const bytes = before.layers.reduce((n, x, i) => n + (x.canvas !== after.layers[i]?.canvas ? x.canvas.width * x.canvas.height * 8 : 0), 0);
    pushHistory({ label, key, bytes, undo: () => restore(before), redo: () => restore(after) });
    if (`${s.w}x${s.h}` !== sizeBefore) {
      resizeWork();
      fit();
    }
    schedule();
  }
  function undo() {
    if (s.text) commitText();
    if (s.float) return cancelFloat();
    if (!s.histPos) return;
    s.histPos -= 1;
    const e = s.hist[s.histPos];
    const size = `${s.w}x${s.h}`;
    e.undo();
    s.status = `Undid ${e.label.toLowerCase()}`;
    if (`${s.w}x${s.h}` !== size) fit();
    schedule();
    bump();
  }
  function redo() {
    settle();
    if (s.histPos >= s.hist.length) return;
    const e = s.hist[s.histPos];
    s.histPos += 1;
    const size = `${s.w}x${s.h}`;
    e.redo();
    s.status = `Redid ${e.label.toLowerCase()}`;
    if (`${s.w}x${s.h}` !== size) fit();
    schedule();
    bump();
  }
  function useColor(hex) {
    s.recent = [hex, ...s.recent.filter((x) => x !== hex)].slice(0, 10);
    clearTimeout(useColor.t);
    useColor.t = setTimeout(() => os.settings.set('app.easel.recent', s.recent).catch(() => {}), 800);
  }

  // ---------- painting ----------
  function strokeStyle(c) {
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.lineWidth = s.size;
    c.strokeStyle = s.color;
    c.fillStyle = s.color;
  }
  function pencilLine(c, a, b) {
    let x0 = Math.floor(a.x);
    let y0 = Math.floor(a.y);
    const x1 = Math.floor(b.x);
    const y1 = Math.floor(b.y);
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      c.fillRect(x0, y0, 1, 1);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  function grow(d, p, pad) {
    d.box = unionRect(d.box, { x: p.x - pad, y: p.y - pad, w: pad * 2, h: pad * 2 });
  }
  function strokeMove(d, p) {
    const c = ctxOf(s.stroke);
    strokeStyle(c);
    const pts = d.pts;
    pts.push(p);
    const n = pts.length;
    if (d.tool === 'pencil') {
      pencilLine(c, pts[n - 2], p);
      grow(d, p, 2);
      return;
    }
    grow(d, p, s.size / 2 + 2);
    c.beginPath();
    if (n === 2) {
      const m = mid(pts[0], pts[1]);
      c.moveTo(pts[0].x, pts[0].y);
      c.lineTo(m.x, m.y);
    } else {
      const a = mid(pts[n - 3], pts[n - 2]);
      const b = mid(pts[n - 2], pts[n - 1]);
      c.moveTo(a.x, a.y);
      c.quadraticCurveTo(pts[n - 2].x, pts[n - 2].y, b.x, b.y);
    }
    c.stroke();
  }
  function shapeDraw(d, p, shift) {
    const c = ctxOf(s.stroke);
    c.clearRect(0, 0, s.w, s.h);
    strokeStyle(c);
    let { x: x0, y: y0 } = d.start;
    let x1 = p.x;
    let y1 = p.y;
    if (d.tool === 'line') {
      if (shift) {
        const ang = Math.round(Math.atan2(y1 - y0, x1 - x0) / (Math.PI / 4)) * (Math.PI / 4);
        const len = Math.hypot(x1 - x0, y1 - y0);
        x1 = x0 + Math.cos(ang) * len;
        y1 = y0 + Math.sin(ang) * len;
      }
      c.beginPath();
      c.moveTo(x0, y0);
      c.lineTo(x1, y1);
      c.stroke();
      d.box = { x: Math.min(x0, x1) - s.size, y: Math.min(y0, y1) - s.size, w: Math.abs(x1 - x0) + s.size * 2, h: Math.abs(y1 - y0) + s.size * 2 };
      d.empty = Math.hypot(x1 - x0, y1 - y0) < 0.5;
      return;
    }
    if (shift) {
      const side = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      x1 = x0 + Math.sign(x1 - x0 || 1) * side;
      y1 = y0 + Math.sign(y1 - y0 || 1) * side;
    }
    const r = normRect(x0, y0, x1, y1);
    d.empty = r.w < 1 && r.h < 1;
    c.beginPath();
    if (d.tool === 'rect') c.rect(r.x, r.y, r.w, r.h);
    else c.ellipse(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2, 0, 0, Math.PI * 2);
    if (s.shapeFill === 'filled') c.fill();
    else c.stroke();
    d.box = { x: r.x - s.size, y: r.y - s.size, w: r.w + s.size * 2, h: r.h + s.size * 2 };
  }
  function commitStroke(d) {
    const L = activeLayer();
    const rect = clampRect(d.box, s.w, s.h);
    if (rect && !d.empty) {
      const c = ctxOf(L.canvas);
      const before = c.getImageData(rect.x, rect.y, rect.w, rect.h);
      c.save();
      c.globalAlpha = s.opacity / 100;
      if (d.erase) c.globalCompositeOperation = 'destination-out';
      c.drawImage(s.stroke, 0, 0);
      c.restore();
      const label = TOOLS.find((t) => t.id === d.tool)?.label || 'Paint';
      pushPixels(L, rect, before, label);
      if (!d.erase) useColor(s.color);
    }
    ctxOf(s.stroke).clearRect(0, 0, s.w, s.h);
  }
  function fillAt(p) {
    const L = activeLayer();
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    if (x < 0 || y < 0 || x >= s.w || y >= s.h) return;
    const c = ctxOf(L.canvas);
    const img = c.getImageData(0, 0, s.w, s.h);
    const res = floodMask(img, s.w, s.h, x, y, Math.round(s.tolerance * 2.55));
    if (!res) return;
    const { mask, rect } = res;
    const patch = new ImageData(rect.w, rect.h);
    const [r, g, b] = hexToRgb(s.color);
    for (let yy = 0; yy < rect.h; yy++) {
      for (let xx = 0; xx < rect.w; xx++) {
        if (!mask[(rect.y + yy) * s.w + rect.x + xx]) continue;
        const i = (yy * rect.w + xx) * 4;
        patch.data[i] = r;
        patch.data[i + 1] = g;
        patch.data[i + 2] = b;
        patch.data[i + 3] = 255;
      }
    }
    const t = makeCanvas(rect.w, rect.h);
    ctxOf(t).putImageData(patch, 0, 0);
    const before = c.getImageData(rect.x, rect.y, rect.w, rect.h);
    c.save();
    c.globalAlpha = s.opacity / 100;
    c.drawImage(t, rect.x, rect.y);
    c.restore();
    pushPixels(L, rect, before, 'Fill');
    useColor(s.color);
  }
  function pickAt(p) {
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    if (x < 0 || y < 0 || x >= s.w || y >= s.h) return;
    render();
    const d = ctxOf(viewRef.current).getImageData(x, y, 1, 1).data;
    if (d[3] === 0) {
      toast('Nothing to pick here: the picture is transparent at this point.');
      return;
    }
    s.color = rgbToHex(d[0], d[1], d[2]);
    bump();
  }

  // ---------- text ----------
  const fontCss = () => `${s.bold ? '700' : '400'} ${s.fontSize}px ${(FONTS.find((f) => f.value === s.font) || FONTS[0]).css}`;
  function startText(p) {
    s.text = { x: Math.round(p.x), y: Math.round(p.y), value: '' };
    document.fonts?.load(fontCss(), 'Aa').catch(() => {});
    bump();
    setTimeout(() => textRef.current?.focus(), 0);
  }
  function commitText() {
    const t = s.text;
    if (!t) return;
    s.text = null;
    const value = t.value.replace(/\s+$/, '');
    if (value) {
      const L = activeLayer();
      const c = ctxOf(L.canvas);
      c.save();
      c.font = fontCss();
      const lines = value.split('\n');
      const lh = s.fontSize * 1.2;
      const width = Math.max(...lines.map((l) => c.measureText(l).width));
      const rect = clampRect({ x: t.x - 4, y: t.y - 4, w: width + 8 + s.fontSize * 0.4, h: lines.length * lh + 8 + s.fontSize * 0.3 }, s.w, s.h);
      c.restore();
      if (rect) {
        const before = c.getImageData(rect.x, rect.y, rect.w, rect.h);
        c.save();
        c.font = fontCss();
        c.fillStyle = s.color;
        c.globalAlpha = s.opacity / 100;
        c.textBaseline = 'top';
        lines.forEach((l, i) => c.fillText(l, t.x, t.y + i * lh + s.fontSize * 0.1));
        c.restore();
        pushPixels(L, rect, before, 'Text');
        useColor(s.color);
      }
    }
    bump();
  }

  // ---------- selection ----------
  function lift() {
    const L = activeLayer();
    const r = clampRect(s.sel, s.w, s.h);
    if (!r) return false;
    const fc = makeCanvas(r.w, r.h);
    ctxOf(fc).drawImage(L.canvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    s.float = { canvas: fc, x: r.x, y: r.y, from: r, layer: L, before: copyCanvas(L.canvas), lifted: true };
    ctxOf(L.canvas).clearRect(r.x, r.y, r.w, r.h);
    return true;
  }
  function dropFloat(label = 'Move') {
    const f = s.float;
    if (!f) return;
    s.float = null;
    const L = f.layer;
    const c = ctxOf(L.canvas);
    c.drawImage(f.canvas, Math.round(f.x), Math.round(f.y));
    const rect = clampRect(unionRect(f.lifted ? f.from : null, { x: Math.round(f.x), y: Math.round(f.y), w: f.canvas.width, h: f.canvas.height }), s.w, s.h);
    if (rect && (f.lifted ? f.x !== f.from.x || f.y !== f.from.y : true)) {
      const before = ctxOf(f.before).getImageData(rect.x, rect.y, rect.w, rect.h);
      pushPixels(L, rect, before, f.label || label);
    } else {
      schedule();
    }
  }
  function cancelFloat() {
    const f = s.float;
    if (!f) return;
    s.float = null;
    if (f.lifted) {
      const c = ctxOf(f.layer.canvas);
      c.clearRect(0, 0, s.w, s.h);
      c.drawImage(f.before, 0, 0);
      s.sel = { ...f.from };
    } else {
      s.sel = null;
    }
    s.status = 'Undid move';
    schedule();
    bump();
  }
  // Finish whatever is in progress before another command.
  function settle() {
    if (s.text) commitText();
    if (s.float) dropFloat();
  }
  function copySel() {
    if (s.float) {
      s.clip = { canvas: copyCanvas(s.float.canvas), x: Math.round(s.float.x), y: Math.round(s.float.y) };
    } else {
      const r = clampRect(s.sel, s.w, s.h);
      if (!r) {
        toast('Select an area first (V, then drag).');
        return false;
      }
      const c = makeCanvas(r.w, r.h);
      ctxOf(c).drawImage(activeLayer().canvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
      s.clip = { canvas: c, x: r.x, y: r.y };
    }
    s.status = 'Copied';
    bump();
    return true;
  }
  function deleteSel(label = 'Delete') {
    if (s.float) {
      const f = s.float;
      s.float = null;
      if (f.lifted) {
        const r = f.from;
        pushPixels(f.layer, r, ctxOf(f.before).getImageData(r.x, r.y, r.w, r.h), label);
      }
      s.sel = null;
      schedule();
      bump();
      return;
    }
    const r = clampRect(s.sel, s.w, s.h);
    if (!r) return;
    const L = activeLayer();
    const c = ctxOf(L.canvas);
    const before = c.getImageData(r.x, r.y, r.w, r.h);
    c.clearRect(r.x, r.y, r.w, r.h);
    pushPixels(L, r, before, label);
  }
  function paste(canvas, at) {
    settle();
    const L = activeLayer();
    let x = at?.x ?? 0;
    let y = at?.y ?? 0;
    // Keep the pasted piece where it was if that is on screen, otherwise put it at the view's corner.
    const { w, h } = stageSize();
    const vx0 = -s.panX / s.zoom;
    const vy0 = -s.panY / s.zoom;
    const vx1 = vx0 + w / s.zoom;
    const vy1 = vy0 + h / s.zoom;
    if (x + canvas.width < vx0 || x > vx1 || y + canvas.height < vy0 || y > vy1 || x >= s.w || y >= s.h) {
      x = Math.max(0, Math.round(vx0 + 10));
      y = Math.max(0, Math.round(vy0 + 10));
    }
    s.float = { canvas: copyCanvas(canvas), x, y, from: null, layer: L, before: copyCanvas(L.canvas), lifted: false, label: 'Paste' };
    s.sel = { x, y, w: canvas.width, h: canvas.height };
    if (s.tool !== 'select') s.tool = 'select';
    schedule();
    bump();
  }

  // ---------- pointer ----------
  function onPointerDown(e) {
    const stage = stageRef.current;
    if (!stage || s.loading) return;
    if (e.target === textRef.current) return;
    // A click away from the text being typed places it, and does nothing else.
    if (s.text) {
      commitText();
      stage.focus({ preventScroll: true });
      return;
    }
    stage.focus({ preventScroll: true });
    const p = docPoint(e);
    if (e.button === 1 || (e.button === 0 && (s.space || s.tool === 'hand'))) {
      e.preventDefault();
      stage.setPointerCapture(e.pointerId);
      s.drag = { pan: true, x: e.clientX, y: e.clientY, px: s.panX, py: s.panY };
      bump();
      return;
    }
    if (e.button !== 0) return;
    stage.setPointerCapture(e.pointerId);
    const tool = s.tool;
    const L = activeLayer();
    const paints = ['brush', 'pencil', 'eraser', 'line', 'rect', 'ellipse', 'fill', 'text'].includes(tool);
    if (e.altKey && paints && tool !== 'eraser') {
      pickAt(p);
      return;
    }
    if (paints && !L.visible) {
      toast(`“${L.name}” is hidden. Show it to paint on it.`);
      return;
    }
    if (tool === 'picker') return pickAt(p);
    if (tool === 'fill') return fillAt(p);
    if (tool === 'text') return startText(p);
    if (tool === 'select') {
      const inside = s.sel && p.x >= s.sel.x && p.x <= s.sel.x + s.sel.w && p.y >= s.sel.y && p.y <= s.sel.y + s.sel.h;
      if (inside) {
        if (!s.float && !lift()) return;
        s.drag = { move: true, start: p, fx: s.float.x, fy: s.float.y, sx: s.sel.x, sy: s.sel.y };
      } else {
        if (s.float) dropFloat();
        s.sel = null;
        s.drag = { select: true, start: { x: Math.round(p.x), y: Math.round(p.y) } };
      }
      bump();
      return;
    }
    // brush, pencil, eraser, line, rect, ellipse
    ctxOf(s.stroke).clearRect(0, 0, s.w, s.h);
    const d = { stroke: true, tool, erase: tool === 'eraser', pts: [p], start: p, box: null, empty: false };
    s.drag = d;
    if (tool === 'brush' || tool === 'eraser') {
      const c = ctxOf(s.stroke);
      strokeStyle(c);
      c.beginPath();
      c.arc(p.x, p.y, s.size / 2, 0, Math.PI * 2);
      c.fill();
      grow(d, p, s.size / 2 + 2);
    } else if (tool === 'pencil') {
      const c = ctxOf(s.stroke);
      strokeStyle(c);
      c.fillRect(Math.floor(p.x), Math.floor(p.y), 1, 1);
      grow(d, p, 2);
    } else {
      d.empty = true;
    }
    schedule();
  }
  function onPointerMove(e) {
    const p = docPoint(e);
    s.cursor = { x: Math.floor(p.x), y: Math.floor(p.y) };
    const r = stageRef.current.getBoundingClientRect();
    s.hover = { x: e.clientX - r.left, y: e.clientY - r.top };
    const d = s.drag;
    if (!d) {
      bump();
      return;
    }
    if (d.pan) {
      s.panX = d.px + e.clientX - d.x;
      s.panY = d.py + e.clientY - d.y;
      s.autoFit = false;
      bump();
      return;
    }
    if (d.select) {
      const q = { x: Math.max(0, Math.min(s.w, Math.round(p.x))), y: Math.max(0, Math.min(s.h, Math.round(p.y))) };
      let r2 = normRect(d.start.x, d.start.y, q.x, q.y);
      if (e.shiftKey || s.shift) {
        const side = Math.min(Math.max(r2.w, r2.h), s.w, s.h);
        r2 = normRect(d.start.x, d.start.y, d.start.x + Math.sign(q.x - d.start.x || 1) * side, d.start.y + Math.sign(q.y - d.start.y || 1) * side);
      }
      s.sel = r2;
      bump();
      return;
    }
    if (d.move) {
      if (!s.float) {
        s.drag = null;
        bump();
        return;
      }
      const dx = Math.round(p.x - d.start.x);
      const dy = Math.round(p.y - d.start.y);
      s.float.x = d.fx + dx;
      s.float.y = d.fy + dy;
      s.sel = { ...s.sel, x: d.sx + dx, y: d.sy + dy };
      schedule();
      bump();
      return;
    }
    if (d.stroke) {
      if (d.tool === 'brush' || d.tool === 'eraser' || d.tool === 'pencil') {
        const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
        const list = events.length ? events.map(docPoint) : [p];
        for (const q of list) {
          const last = d.pts[d.pts.length - 1];
          if (Math.hypot(q.x - last.x, q.y - last.y) < (d.tool === 'pencil' ? 0.5 : 1)) continue;
          strokeMove(d, q);
        }
      } else {
        d.last = p;
        shapeDraw(d, p, e.shiftKey || s.shift);
      }
      schedule();
      bump();
    }
  }
  function onPointerUp(e) {
    const d = s.drag;
    if (!d) return;
    s.drag = null;
    if (d.stroke) {
      if (d.tool === 'brush' || d.tool === 'eraser') {
        const pts = d.pts;
        if (pts.length > 1) {
          const c = ctxOf(s.stroke);
          strokeStyle(c);
          const a = pts.length > 2 ? mid(pts[pts.length - 2], pts[pts.length - 1]) : mid(pts[0], pts[1]);
          const b = pts[pts.length - 1];
          c.beginPath();
          c.moveTo(a.x, a.y);
          c.lineTo(b.x, b.y);
          c.stroke();
        }
      } else if (d.tool !== 'pencil' && e && e.type === 'pointerup') {
        shapeDraw(d, docPoint(e), e.shiftKey || s.shift);
      }
      commitStroke(d);
    } else if (d.select) {
      const r = clampRect(s.sel, s.w, s.h);
      s.sel = r && r.w >= 2 && r.h >= 2 ? r : null;
    }
    schedule();
    bump();
  }

  // ---------- documents ----------
  function resetDoc(w, h, layers, path, mtime) {
    s.w = w;
    s.h = h;
    s.layers = layers;
    s.active = layers[layers.length - 1].id;
    s.hist = [];
    s.histPos = 0;
    s.savedPos = 0;
    s.path = path;
    s.mtime = mtime;
    s.sel = null;
    s.float = null;
    s.text = null;
    s.status = '';
    resizeWork();
    fit();
    schedule();
    bump();
  }
  async function okToDiscard() {
    settle();
    if (s.histPos === s.savedPos) return true;
    return confirm({ title: 'Discard unsaved changes?', message: `${s.path ? baseName(s.path) : 'This picture'} has changes that are not saved.`, confirmLabel: 'Discard', danger: true });
  }
  async function loadPath(path) {
    s.loading = true;
    s.status = 'Opening…';
    bump();
    try {
      const st = await api.get(`/api/fs/stat?path=${encodeURIComponent(path)}`);
      const img = await loadImage(`/api/fs/read?path=${encodeURIComponent(path)}&v=${st.mtime}`);
      const k = Math.min(1, MAX_SIDE / img.naturalWidth, MAX_SIDE / img.naturalHeight);
      const w = Math.max(1, Math.round(img.naturalWidth * k));
      const h = Math.max(1, Math.round(img.naturalHeight * k));
      const L = newLayer(w, h, 'Background');
      ctxOf(L.canvas).drawImage(img, 0, 0, w, h);
      s.loading = false;
      if (k < 1) {
        // A reduced copy must never replace the full-size original: Save asks for a new name.
        resetDoc(w, h, [L], null, null);
        win.setArgs({});
        toast(`${baseName(path)} is ${img.naturalWidth} × ${img.naturalHeight} px, so Easel opened a copy reduced to ${w} × ${h}. Save asks for a new name.`, { timeout: 0 });
        return;
      }
      resetDoc(w, h, [L], path, st.mtime);
      if (args.path !== path) win.setArgs({ path });
    } catch (err) {
      s.loading = false;
      s.status = '';
      bump();
      toast(`Could not open ${baseName(path)}: ${err.message}`, { kind: 'error' });
    }
  }
  async function openDialog() {
    if (!(await okToDiscard())) return;
    const [path] = (await openFileDialog({ title: 'Open picture', startIn: dirOf(s.path) || '/Pictures', accept: TYPES })) || [];
    if (path) loadPath(path);
  }
  async function flatten(type) {
    const c = makeCanvas(s.w, s.h);
    const x = ctxOf(c);
    if (type === 'image/jpeg') {
      x.fillStyle = '#ffffff';
      x.fillRect(0, 0, s.w, s.h);
    }
    for (const L of s.layers) {
      if (!L.visible) continue;
      x.globalAlpha = L.opacity;
      x.drawImage(L.canvas, 0, 0);
    }
    x.globalAlpha = 1;
    const blob = await new Promise((res) => c.toBlob(res, type, 0.92));
    if (!blob) throw new Error('The picture could not be encoded.');
    return blob;
  }
  const saving = useRef(false);
  async function save(as = false) {
    settle();
    if (saving.current) return false;
    let path = s.path;
    if (as || !path) {
      path = await saveFileDialog({
        title: 'Save picture',
        startIn: dirOf(s.path) || '/Pictures',
        suggestedName: s.path ? baseName(s.path) : 'Untitled.png',
        accept: TYPES,
      });
      if (!path) return false;
    }
    saving.current = true;
    s.status = 'Saving…';
    bump();
    const pos = s.histPos;
    try {
      const blob = await flatten(mimeFor(path));
      const url = `/api/fs/write?path=${encodeURIComponent(path)}&overwrite=1`;
      let entry;
      try {
        entry = await api.put(url + (path === s.path && s.mtime ? `&ifMtime=${s.mtime}` : ''), blob);
      } catch (err) {
        if (err.code !== 'conflict') throw err;
        const ok = await confirm({ title: 'Save over the newer file?', message: `${baseName(path)} was changed somewhere else since you opened it.`, confirmLabel: 'Save over it', danger: true });
        if (!ok) {
          s.status = 'Not saved';
          return false;
        }
        entry = await api.put(url, blob);
      }
      s.path = path;
      s.mtime = entry?.mtime ?? null;
      s.savedPos = pos;
      s.status = 'Saved';
      if (args.path !== path) win.setArgs({ path });
      return true;
    } catch (err) {
      s.status = 'Not saved';
      toast(`Could not save: ${err.message}`, { kind: 'error' });
      return false;
    } finally {
      saving.current = false;
      bump();
    }
  }
  async function exportPng() {
    settle();
    const blob = await flatten('image/png');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(s.path ? baseName(s.path) : 'Untitled.png').replace(/\.[^.]+$/, '')}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  // ---------- image commands ----------
  function transformAll(label, w, h, draw) {
    structural(label, () => {
      for (const L of s.layers) {
        const c = makeCanvas(w, h);
        draw(ctxOf(c), L.canvas);
        L.canvas = c;
      }
      s.w = w;
      s.h = h;
      s.sel = null;
    });
  }
  const rotate = (dir) => transformAll(dir > 0 ? 'Rotate right' : 'Rotate left', s.h, s.w, (c, src) => {
    c.translate(dir > 0 ? src.height : 0, dir > 0 ? 0 : src.width);
    c.rotate((dir * Math.PI) / 2);
    c.drawImage(src, 0, 0);
  });
  const flip = (horiz) => transformAll(horiz ? 'Flip horizontal' : 'Flip vertical', s.w, s.h, (c, src) => {
    c.translate(horiz ? src.width : 0, horiz ? 0 : src.height);
    c.scale(horiz ? -1 : 1, horiz ? 1 : -1);
    c.drawImage(src, 0, 0);
  });
  function cropToSel() {
    settle();
    const r = clampRect(s.sel, s.w, s.h);
    if (!r) return toast('Select an area first (V, then drag).');
    transformAll('Crop', r.w, r.h, (c, src) => c.drawImage(src, -r.x, -r.y));
  }

  // ---------- layers ----------
  function addLayer() {
    structural('Add layer', () => {
      const n = s.layers.length + 1;
      const L = newLayer(s.w, s.h, `Layer ${n}`);
      const i = s.layers.findIndex((x) => x.id === s.active);
      s.layers = [...s.layers.slice(0, i + 1), L, ...s.layers.slice(i + 1)];
      s.active = L.id;
    });
  }
  function duplicateLayer() {
    structural('Duplicate layer', () => {
      const A = activeLayer();
      const L = newLayer(s.w, s.h, `${A.name} copy`);
      L.canvas = copyCanvas(A.canvas);
      L.opacity = A.opacity;
      const i = s.layers.indexOf(A);
      s.layers = [...s.layers.slice(0, i + 1), L, ...s.layers.slice(i + 1)];
      s.active = L.id;
    });
  }
  function deleteLayer() {
    if (s.layers.length < 2) return;
    structural('Delete layer', () => {
      const i = s.layers.findIndex((x) => x.id === s.active);
      s.layers = s.layers.filter((x) => x.id !== s.active);
      s.active = s.layers[Math.max(0, i - 1)].id;
    });
  }
  function moveLayer(dir) {
    const i = s.layers.findIndex((x) => x.id === s.active);
    const j = i + dir;
    if (j < 0 || j >= s.layers.length) return;
    structural(dir > 0 ? 'Move layer up' : 'Move layer down', () => {
      const next = [...s.layers];
      [next[i], next[j]] = [next[j], next[i]];
      s.layers = next;
    });
  }
  function mergeDown() {
    const i = s.layers.findIndex((x) => x.id === s.active);
    if (i < 1) return;
    structural('Merge down', () => {
      const top = s.layers[i];
      const below = s.layers[i - 1];
      const c = copyCanvas(below.canvas);
      const x = ctxOf(c);
      if (top.visible) {
        x.globalAlpha = top.opacity;
        x.drawImage(top.canvas, 0, 0);
      }
      below.canvas = c;
      s.layers = s.layers.filter((L) => L !== top);
      s.active = below.id;
    });
  }
  async function renameLayer(L) {
    const name = await prompt({ title: 'Rename layer', label: 'Name', value: L.name, validate: (v) => (v.trim() ? null : 'A layer needs a name.') });
    if (name == null || name.trim() === L.name) return;
    structural('Rename layer', () => { L.name = name.trim().slice(0, 60); });
  }
  const toggleVisible = (L) => structural(L.visible ? 'Hide layer' : 'Show layer', () => { L.visible = !L.visible; });
  const setLayerOpacity = (L, v) => structural('Layer opacity', () => { L.opacity = v / 100; }, `opacity-${L.id}`);
  function selectLayer(id) {
    if (id === s.active) return;
    settle();
    s.active = id;
    bump();
  }

  function setTool(id) {
    if (id === s.tool) return;
    if (s.text) commitText();
    if (s.float && id !== 'select') dropFloat();
    s.tool = id;
    bump();
  }

  // ---------- dialogs ----------
  async function newImage() {
    if (!(await okToDiscard())) return;
    s.dialog = { kind: 'new', preset: '1200x800', w: 1200, h: 800, bg: 'white' };
    bump();
  }
  function createImage() {
    const d = s.dialog;
    const w = Math.max(1, Math.min(MAX_SIDE, Math.round(d.w || 0)));
    const h = Math.max(1, Math.min(MAX_SIDE, Math.round(d.h || 0)));
    s.dialog = null;
    const L = newLayer(w, h, 'Background');
    if (d.bg !== 'transparent') {
      const c = ctxOf(L.canvas);
      c.fillStyle = d.bg === 'parchment' ? '#f3ead8' : '#ffffff';
      c.fillRect(0, 0, w, h);
    }
    win.setArgs({});
    resetDoc(w, h, [L], null, null);
  }
  function openResize() {
    settle();
    s.dialog = { kind: 'resize', w: s.w, h: s.h, mode: 'scale', keep: true, ratio: s.w / s.h };
    bump();
  }
  function applyResize() {
    const d = s.dialog;
    const w = Math.max(1, Math.min(MAX_SIDE, Math.round(d.w || 0)));
    const h = Math.max(1, Math.min(MAX_SIDE, Math.round(d.h || 0)));
    s.dialog = null;
    if (w === s.w && h === s.h) return bump();
    if (d.mode === 'scale') {
      transformAll('Resize image', w, h, (c, src) => {
        c.imageSmoothingQuality = 'high';
        c.drawImage(src, 0, 0, w, h);
      });
    } else {
      const ox = Math.round((w - s.w) / 2);
      const oy = Math.round((h - s.h) / 2);
      transformAll('Resize canvas', w, h, (c, src) => c.drawImage(src, ox, oy));
    }
  }

  // ---------- effects ----------
  const pathRef = useRef(undefined);
  useEffect(() => {
    const p = args.path || null;
    if (p === s.path || p === pathRef.current) return;
    pathRef.current = p;
    if (!p) return;
    (async () => {
      if (s.histPos !== s.savedPos) {
        const ok = await confirm({ title: 'Discard unsaved changes?', message: `Open ${baseName(p)} instead of the picture you are painting?`, confirmLabel: 'Discard', danger: true });
        if (!ok) return;
      }
      loadPath(p);
    })();
  }, [args.path]);

  const dirty = s.histPos !== s.savedPos;
  useEffect(() => win.setTitle(`Easel — ${s.path ? baseName(s.path) : 'Untitled'}`), [s.path]);
  useEffect(() => win.setDirty(dirty), [dirty]);

  useEffect(() => {
    render();
    fit();
    if (win.focused) stageRef.current?.focus({ preventScroll: true });
    const el = stageRef.current;
    const ro = new ResizeObserver(() => {
      if (s.autoFit) fit();
      else bump();
    });
    ro.observe(el);
    function onWheel(e) {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const f = Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.005);
      zoomTo(s.zoom * f, e.clientX - r.left, e.clientY - r.top);
    }
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      ro.disconnect();
      el.removeEventListener('wheel', onWheel);
      cancelAnimationFrame(raf.current);
    };
  }, []);

  useEffect(() => {
    function mine(e) {
      if (!win.focused || s.dialog) return false;
      if (document.querySelector('[aria-modal="true"], [role="menu"]')) return false;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return false;
      const frame = rootRef.current?.closest('.st-window') || rootRef.current;
      return t === document.body || !!frame?.contains(t);
    }
    function shiftChanged(on) {
      if (s.shift === on) return;
      s.shift = on;
      const d = s.drag;
      if (d?.stroke && d.last && ['line', 'rect', 'ellipse'].includes(d.tool)) {
        shapeDraw(d, d.last, on);
        schedule();
      }
    }
    function onKey(e) {
      if (e.key === 'Shift') shiftChanged(true);
      if (!mine(e)) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      const done = () => e.preventDefault();
      if (mod && !e.altKey) {
        if (k === 'z' && !e.shiftKey) { done(); undo(); }
        else if (k === 'y' || (k === 'z' && e.shiftKey)) { done(); redo(); }
        else if (k === 's') { done(); save(e.shiftKey); }
        else if (k === 'o') { done(); openDialog(); }
        else if (k === 'c') { done(); copySel(); }
        else if (k === 'x') { done(); if (copySel()) deleteSel('Cut'); }
        else if (k === 'v') {
          clearTimeout(s.pasteTimer);
          s.pasteTimer = setTimeout(() => { if (s.clip) paste(s.clip.canvas, s.clip); }, 80);
        }
        else if (k === 'a') { done(); settle(); s.sel = { x: 0, y: 0, w: s.w, h: s.h }; setTool('select'); bump(); }
        else if (k === 'd') { done(); settle(); s.sel = null; bump(); }
        else if (k === '0') { done(); fit(); }
        else if (k === '=' || k === '+') { done(); zoomStep(1); }
        else if (k === '-') { done(); zoomStep(-1); }
        return;
      }
      if (e.altKey) return;
      if (k === ' ') {
        done();
        if (e.target !== stageRef.current) stageRef.current?.focus({ preventScroll: true });
        if (!s.space) { s.space = true; bump(); }
        return;
      }
      if (k === 'delete' || k === 'backspace') { if (s.sel || s.float) { done(); deleteSel(); } return; }
      if (k === 'enter') { if (s.float) { done(); dropFloat(); bump(); } return; }
      if (k === 'escape') { if (s.float || s.sel) { done(); settle(); s.sel = null; bump(); } return; }
      if (k === '+' || k === '=') { done(); zoomStep(1); return; }
      if (k === '-' || k === '_') { done(); zoomStep(-1); return; }
      if (k === '0') { done(); fit(); return; }
      if (k === '1') { done(); zoomTo(1); return; }
      if (k === '[') { done(); s.size = Math.max(1, Math.round(s.size / 1.25)); bump(); return; }
      if (k === ']') { done(); s.size = Math.min(300, Math.max(s.size + 1, Math.round(s.size * 1.25))); bump(); return; }
      const t = TOOLS.find((x) => x.key === k);
      if (t && !e.shiftKey) { done(); setTool(t.id); }
    }
    function onKeyUp(e) {
      if (e.key === 'Shift') shiftChanged(false);
      if (e.key === ' ' && s.space) {
        s.space = false;
        bump();
      }
    }
    function onPaste(e) {
      if (!mine(e)) return;
      const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith('image/'));
      if (!file) return;
      clearTimeout(s.pasteTimer);
      e.preventDefault();
      const url = URL.createObjectURL(file);
      loadImage(url).then((img) => {
        const k = Math.min(1, MAX_SIDE / img.naturalWidth, MAX_SIDE / img.naturalHeight);
        const c = makeCanvas(img.naturalWidth * k, img.naturalHeight * k);
        ctxOf(c).drawImage(img, 0, 0, c.width, c.height);
        paste(c, null);
      }).catch(() => toast('That picture could not be pasted.', { kind: 'error' })).finally(() => URL.revokeObjectURL(url));
    }
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('paste', onPaste);
    const onBlur = () => { s.shift = false; if (s.space) { s.space = false; bump(); } };
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('paste', onPaste);
    };
  }, []);

  // Layer thumbnails follow every change.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    for (const c of root.querySelectorAll('canvas.easel-thumb')) {
      const L = s.layers.find((x) => x.id === c.dataset.id);
      if (!L) continue;
      const x = ctxOf(c);
      x.clearRect(0, 0, c.width, c.height);
      const k = Math.min(c.width / s.w, c.height / s.h);
      const tw = s.w * k;
      const th = s.h * k;
      x.drawImage(L.canvas, (c.width - tw) / 2, (c.height - th) / 2, tw, th);
    }
  });

  // ---------- view ----------
  const A = activeLayer();
  const tool = s.tool;
  const panning = s.space || tool === 'hand' || s.drag?.pan;
  const brushCursor = !panning && ['brush', 'eraser'].includes(tool) && s.hover && !s.text;
  const zoomPct = `${Math.round(s.zoom * 100)}%`;
  const insideSel = s.sel && s.cursor && tool === 'select' && s.cursor.x >= s.sel.x && s.cursor.x < s.sel.x + s.sel.w && s.cursor.y >= s.sel.y && s.cursor.y < s.sel.y + s.sel.h;
  const stageCursor = panning ? (s.drag?.pan ? 'grabbing' : 'grab') : tool === 'text' ? 'text' : insideSel ? 'move' : brushCursor ? 'none' : 'crosshair';
  const sizeLabel = tool === 'eraser' ? 'Eraser size' : tool === 'line' || tool === 'rect' || tool === 'ellipse' ? 'Line width' : 'Brush size';

  const swatch = (c, title) => html`<button type="button" class=${'easel-swatch' + (s.color.toLowerCase() === c.toLowerCase() ? ' is-on' : '')}
      style=${`--sw:${c}`} title=${title || c} aria-label=${title || c} aria-pressed=${String(s.color.toLowerCase() === c.toLowerCase())}
      onClick=${() => { s.color = c; bump(); }}></button>`;

  const imageMenu = [
    { label: 'New image…', onClick: newImage },
    { label: 'Resize…', onClick: openResize },
    { label: 'Crop to selection', disabled: !s.sel, onClick: cropToSel },
    '-',
    { label: 'Rotate 90° right', onClick: () => rotate(1) },
    { label: 'Rotate 90° left', onClick: () => rotate(-1) },
    { label: 'Flip horizontal', onClick: () => flip(true) },
    { label: 'Flip vertical', onClick: () => flip(false) },
  ];
  const fileMenu = [
    { label: 'New image…', onClick: newImage },
    { label: 'Open…', shortcut: 'Ctrl+O', onClick: openDialog },
    { label: 'Save', shortcut: 'Ctrl+S', onClick: () => save(false) },
    { label: 'Save as…', shortcut: 'Ctrl+Shift+S', onClick: () => save(true) },
    '-',
    { label: 'Export PNG (download)', onClick: exportPng },
  ];
  const editMenu = [
    { label: 'Undo', shortcut: 'Ctrl+Z', disabled: !s.histPos && !s.float, onClick: undo },
    { label: 'Redo', shortcut: 'Ctrl+Y', disabled: s.histPos >= s.hist.length, onClick: redo },
    '-',
    { label: 'Cut', shortcut: 'Ctrl+X', disabled: !s.sel, onClick: () => { if (copySel()) deleteSel('Cut'); } },
    { label: 'Copy', shortcut: 'Ctrl+C', disabled: !s.sel, onClick: copySel },
    { label: 'Paste', shortcut: 'Ctrl+V', disabled: !s.clip, onClick: () => paste(s.clip.canvas, s.clip) },
    { label: 'Delete selection', shortcut: 'Delete', disabled: !s.sel, onClick: () => deleteSel() },
    '-',
    { label: 'Select all', shortcut: 'Ctrl+A', onClick: () => { settle(); s.sel = { x: 0, y: 0, w: s.w, h: s.h }; setTool('select'); bump(); } },
    { label: 'Deselect', shortcut: 'Ctrl+D', disabled: !s.sel, onClick: () => { settle(); s.sel = null; bump(); } },
  ];
  const zoomMenu = [
    { label: 'Zoom in', shortcut: '+', onClick: () => zoomStep(1) },
    { label: 'Zoom out', shortcut: '−', onClick: () => zoomStep(-1) },
    { label: 'Fit in window', shortcut: '0', onClick: fit },
    '-',
    ...[0.25, 0.5, 1, 2, 4, 8].map((z) => ({ label: `${z * 100}%`, checked: Math.abs(s.zoom - z) < 1e-3, onClick: () => zoomTo(z) })),
  ];

  const d = s.dialog;
  const dialogNode = d?.kind === 'new' ? html`<${Dialog} open title="New image" onClose=${() => { s.dialog = null; bump(); }}
      footer=${html`<${Button} onClick=${() => { s.dialog = null; bump(); }}>Cancel<//><${Button} variant="primary" onClick=${createImage}>Create<//>`}>
      <div class="easel-form">
        <${Select} label="Size" value=${d.preset} options=${PRESETS} onChange=${(v) => {
          d.preset = v;
          if (v !== 'custom') { const [w, h] = v.split('x').map(Number); d.w = w; d.h = h; }
          bump();
        }} />
        <div class="easel-form__row">
          <${NumberField} label="Width (px)" value=${d.w} min=${1} max=${MAX_SIDE} onChange=${(v) => { d.w = v; d.preset = 'custom'; bump(); }} />
          <${NumberField} label="Height (px)" value=${d.h} min=${1} max=${MAX_SIDE} onChange=${(v) => { d.h = v; d.preset = 'custom'; bump(); }} />
        </div>
        <${Segmented} label="Background" value=${d.bg} onChange=${(v) => { d.bg = v; bump(); }}
          options=${[{ value: 'white', label: 'White' }, { value: 'parchment', label: 'Parchment' }, { value: 'transparent', label: 'Transparent' }]} />
      </div>
    <//>` : d?.kind === 'resize' ? html`<${Dialog} open title="Resize" onClose=${() => { s.dialog = null; bump(); }}
      footer=${html`<${Button} onClick=${() => { s.dialog = null; bump(); }}>Cancel<//><${Button} variant="primary" onClick=${applyResize}>Resize<//>`}>
      <div class="easel-form">
        <${Segmented} label="What changes" value=${d.mode} onChange=${(v) => { d.mode = v; bump(); }}
          options=${[{ value: 'scale', label: 'Scale the picture' }, { value: 'canvas', label: 'Canvas only (centred)' }]} />
        <div class="easel-form__row">
          <${NumberField} label="Width (px)" value=${d.w} min=${1} max=${MAX_SIDE} onChange=${(v) => { d.w = v; if (d.keep && d.mode === 'scale' && v) d.h = Math.max(1, Math.round(v / d.ratio)); bump(); }} />
          <${NumberField} label="Height (px)" value=${d.h} min=${1} max=${MAX_SIDE} onChange=${(v) => { d.h = v; if (d.keep && d.mode === 'scale' && v) d.w = Math.max(1, Math.round(v * d.ratio)); bump(); }} />
        </div>
        <${Checkbox} label="Keep proportions" checked=${d.keep} onChange=${(v) => { d.keep = v; bump(); }} />
        <p class="easel-form__hint">Now ${s.w} × ${s.h} px.</p>
      </div>
    <//>` : null;

  const sel = s.sel;
  const t = s.text;
  return html`<div class="easel" ref=${rootRef}>
    <div class="easel-bar" role="toolbar" aria-label="Easel">
      <${MenuButton} items=${fileMenu} size="s" variant="quiet">File<//>
      <${MenuButton} items=${editMenu} size="s" variant="quiet">Edit<//>
      <${MenuButton} items=${imageMenu} size="s" variant="quiet">Image<//>
      <span class="easel-sep"></span>
      <${IconButton} icon="undo" label="Undo (Ctrl+Z)" size="s" disabled=${!s.histPos && !s.float} onClick=${undo} />
      <${IconButton} icon="redo" label="Redo (Ctrl+Y)" size="s" disabled=${s.histPos >= s.hist.length} onClick=${redo} />
      <span class="easel-sep"></span>
      <${IconButton} icon="rotate" label="Rotate 90° right" size="s" onClick=${() => rotate(1)} />
      <${IconButton} icon="zoom-out" label="Zoom out (−)" size="s" onClick=${() => zoomStep(-1)} />
      <${MenuButton} items=${zoomMenu} size="s" variant="quiet" class="easel-zoom" aria-label="Zoom">${zoomPct}<//>
      <${IconButton} icon="zoom-in" label="Zoom in (+)" size="s" onClick=${() => zoomStep(1)} />
      <span class="easel-spacer"></span>
      <${Button} size="s" icon="download" onClick=${exportPng}>Export<//>
      <${Button} size="s" variant="primary" icon="disk" onClick=${() => save(false)}>Save<//>
    </div>
    <div class="easel-options" aria-label="Tool options">
      <span class="easel-options__tool">${TOOLS.find((x) => x.id === tool)?.label}</span>
      ${['brush', 'eraser', 'line', 'rect', 'ellipse'].includes(tool) && html`<${Slider} class="easel-opt" label=${sizeLabel} value=${s.size} min=${1} max=${300} onChange=${(v) => { s.size = v; bump(); }} format=${(v) => `${v} px`} />`}
      ${tool === 'pencil' && html`<span class="easel-options__note">Hard 1 px pixels</span>`}
      ${['brush', 'pencil', 'eraser', 'line', 'rect', 'ellipse', 'fill', 'text'].includes(tool) && html`<${Slider} class="easel-opt" label="Opacity" value=${s.opacity} min=${1} max=${100} onChange=${(v) => { s.opacity = v; bump(); }} format=${(v) => `${v}%`} />`}
      ${(tool === 'rect' || tool === 'ellipse') && html`<${Segmented} size="s" label="Shape" value=${s.shapeFill} onChange=${(v) => { s.shapeFill = v; bump(); }} options=${[{ value: 'outline', label: 'Outline' }, { value: 'filled', label: 'Filled' }]} />`}
      ${(tool === 'rect' || tool === 'ellipse' || tool === 'line') && html`<span class="easel-options__note">Shift: ${tool === 'line' ? '45° steps' : tool === 'rect' ? 'square' : 'circle'}</span>`}
      ${tool === 'fill' && html`<${Slider} class="easel-opt" label="Tolerance" value=${s.tolerance} min=${0} max=${100} onChange=${(v) => { s.tolerance = v; bump(); }} format=${(v) => `${v}%`} />`}
      ${tool === 'text' && html`
        <${Select} class="easel-opt-font" label="Font" value=${s.font} options=${FONTS} onChange=${(v) => { s.font = v; bump(); }} />
        <${Slider} class="easel-opt" label="Text size" value=${s.fontSize} min=${8} max=${240} onChange=${(v) => { s.fontSize = v; bump(); }} format=${(v) => `${v} px`} />
        <${Checkbox} label="Bold" checked=${s.bold} onChange=${(v) => { s.bold = v; bump(); }} />
        <span class="easel-options__note">Enter or click away places it · Shift+Enter new line</span>`}
      ${tool === 'select' && html`<span class="easel-options__note">Drag to select · drag inside to move · Ctrl+C, Ctrl+X, Ctrl+V · Delete · Enter places</span>`}
      ${tool === 'picker' && html`<span class="easel-options__note">Click to take a colour from the picture (Alt+click works with any paint tool)</span>`}
      ${tool === 'hand' && html`<span class="easel-options__note">Drag to move the view · hold Space with any tool · wheel zooms</span>`}
    </div>
    <div class="easel-main">
      <div class="easel-tools" role="toolbar" aria-orientation="vertical" aria-label="Tools">
        ${TOOLS.map((x) => html`<${IconButton} key=${x.id} icon=${x.icon} label=${`${x.label} (${x.key.toUpperCase()})`} pressed=${tool === x.id} class="easel-tool" onClick=${() => setTool(x.id)} />`)}
      </div>
      <div class=${'easel-stage' + (s.zoom >= 2 ? ' is-pixels' : '')} ref=${stageRef} style=${`cursor:${stageCursor}`} tabindex="0" aria-label="Canvas"
        onPointerDown=${onPointerDown} onPointerMove=${onPointerMove} onPointerUp=${onPointerUp} onPointerCancel=${onPointerUp}
        onPointerLeave=${() => { s.hover = null; bump(); }} onContextMenu=${(e) => e.preventDefault()}>
        <div class="easel-paper" style=${`width:${s.w}px;height:${s.h}px;transform:translate(${s.panX}px,${s.panY}px) scale(${s.zoom})`}>
          <canvas ref=${viewRef} class="easel-view" width=${s.w} height=${s.h} aria-label="Picture"></canvas>
        </div>
        ${sel && html`<div class="easel-marquee" style=${`left:${s.panX + sel.x * s.zoom}px;top:${s.panY + sel.y * s.zoom}px;width:${sel.w * s.zoom}px;height:${sel.h * s.zoom}px`}></div>`}
        ${brushCursor && html`<div class="easel-brush" style=${`left:${s.hover.x}px;top:${s.hover.y}px;width:${Math.max(4, s.size * s.zoom)}px;height:${Math.max(4, s.size * s.zoom)}px`}></div>`}
        ${t && html`<textarea ref=${textRef} class="easel-text" spellcheck="false" aria-label="Text"
          style=${`left:${s.panX + t.x * s.zoom}px;top:${s.panY + t.y * s.zoom}px;font:${s.bold ? 700 : 400} ${s.fontSize * s.zoom}px/1.2 ${(FONTS.find((f) => f.value === s.font) || FONTS[0]).css};color:${s.color};opacity:${s.opacity / 100}`}
          rows=${Math.max(1, t.value.split('\n').length)} cols=${Math.max(4, ...t.value.split('\n').map((l) => l.length + 2))}
          value=${t.value}
          onInput=${(e) => { t.value = e.currentTarget.value; bump(); }}
          onKeyDown=${(e) => {
            e.stopPropagation();
            if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Escape') { e.preventDefault(); commitText(); }
          }}
          onBlur=${() => commitText()}></textarea>`}
        ${s.loading && html`<div class="easel-loading">Opening…</div>`}
      </div>
      <aside class="easel-side">
        <section class="easel-panel" aria-label="Colour">
          <h3 class="easel-h">Colour</h3>
          <div class="easel-current">
            <label class="easel-current__swatch" style=${`--sw:${s.color}`} title="Custom colour">
              <input type="color" value=${s.color} aria-label="Custom colour" onInput=${(e) => { s.color = e.currentTarget.value; bump(); }} />
            </label>
            <div class="easel-current__text">
              <span class="easel-mono">${s.color}</span>
              <span class="easel-hint">Click the square for any colour</span>
            </div>
          </div>
          <div class="easel-label">Pigments</div>
          <div class="easel-swatches">${PIGMENTS.map((p) => swatch(p.hex, p.name))}</div>
          <div class="easel-label">Earths</div>
          <div class="easel-swatches">${EARTHS.map((p) => swatch(p.hex, p.name))}</div>
          <div class="easel-label">Recent</div>
          <div class="easel-swatches">${s.recent.length ? s.recent.map((c) => swatch(c)) : html`<span class="easel-hint">Colours you paint with appear here.</span>`}</div>
        </section>
        <section class="easel-panel easel-layers" aria-label="Layers">
          <h3 class="easel-h">Layers</h3>
          <ul class="easel-layerlist" role="listbox" aria-label="Layers">
            ${[...s.layers].reverse().map((L) => html`<li key=${L.id} role="option" aria-selected=${String(L.id === A.id)}
                class=${'easel-layer' + (L.id === A.id ? ' is-on' : '') + (L.visible ? '' : ' is-hidden')}
                onClick=${() => selectLayer(L.id)} onDblClick=${() => renameLayer(L)} title="Double-click to rename">
                <${IconButton} icon=${L.visible ? 'eye' : 'eye-off'} size="s" label=${L.visible ? `Hide ${L.name}` : `Show ${L.name}`}
                  onClick=${(e) => { e.stopPropagation(); toggleVisible(L); }} />
                <canvas class="easel-thumb" data-id=${L.id} width="44" height="32"></canvas>
                <span class="easel-layer__name">${L.name}</span>
                ${L.opacity < 1 && html`<span class="easel-hint">${Math.round(L.opacity * 100)}%</span>`}
              </li>`)}
          </ul>
          <div class="easel-layerbar">
            <${IconButton} icon="plus" size="s" label="Add layer" onClick=${addLayer} />
            <${IconButton} icon="copy" size="s" label="Duplicate layer" onClick=${duplicateLayer} />
            <${IconButton} icon="arrow-up" size="s" label="Move layer up" disabled=${s.layers[s.layers.length - 1] === A} onClick=${() => moveLayer(1)} />
            <${IconButton} icon="arrow-down" size="s" label="Move layer down" disabled=${s.layers[0] === A} onClick=${() => moveLayer(-1)} />
            <${IconButton} icon="pencil" size="s" label="Rename layer" onClick=${() => renameLayer(A)} />
            <${MenuButton} size="s" variant="quiet" items=${[
              { label: 'Merge down', disabled: s.layers[0] === A, onClick: mergeDown },
            ]} aria-label="More layer actions">More<//>
            <${IconButton} icon="trash" size="s" label="Delete layer" disabled=${s.layers.length < 2} onClick=${deleteLayer} />
          </div>
          <${Slider} label=${`Opacity of ${A.name}`} value=${Math.round(A.opacity * 100)} min=${0} max=${100}
            onChange=${(v) => setLayerOpacity(A, v)} format=${(v) => `${v}%`} />
        </section>
      </aside>
    </div>
    <div class="easel-status">
      <span>${s.w} × ${s.h} px</span>
      <span>${zoomPct}</span>
      <span>${s.cursor && s.cursor.x >= 0 && s.cursor.y >= 0 && s.cursor.x < s.w && s.cursor.y < s.h ? `${s.cursor.x}, ${s.cursor.y}` : ''}</span>
      ${sel && html`<span>Selection ${sel.w} × ${sel.h}</span>`}
      <span>Layer: ${A.name}</span>
      <span class="easel-spacer"></span>
      <span class="easel-saved" aria-live="polite">${s.status || (dirty ? 'Not saved' : s.path ? 'Saved' : '')}</span>
      <span class="easel-hint">${s.histPos} of ${s.hist.length} steps</span>
    </div>
    ${dialogNode}
  </div>`;
}
