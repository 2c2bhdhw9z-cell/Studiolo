// Loggia's editor: rotate, flip, crop with handles and preset ratios, light and colour, named looks.
// Nothing touches the file until the person saves: "Save a copy" writes "<name> (edited).<ext>" next
// to the original; "Replace original" overwrites it only after a confirm (and only for JPG, PNG, WebP).
import { html, useEffect, useState, useRef } from '/os/lib.js';
import { Button, IconButton, Slider, Select, confirm, toast } from '/ui/index.js';

const enc = encodeURIComponent;
const FULL = { x: 0, y: 0, w: 1, h: 1 };
export const LOOKS = [
  { id: '', label: 'None' },
  { id: 'fresco', label: 'Fresco' },
  { id: 'sepia', label: 'Sepia' },
  { id: 'ink', label: 'Ink' },
];
const RATIOS = [
  { value: 'free', label: 'Free' },
  { value: 'orig', label: 'Original' },
  { value: '1', label: 'Square 1:1' },
  { value: '1.3333', label: '4:3' },
  { value: '0.75', label: '3:4' },
  { value: '1.5', label: '3:2' },
  { value: '0.6667', label: '2:3' },
  { value: '1.7778', label: '16:9' },
];
export const fresh = () => ({ rot: 0, flipH: false, flipV: false, crop: { ...FULL }, ratio: 'free', look: '', b: 0, c: 0, s: 0, w: 0 });
const changed = (st) => st.rot || st.flipH || st.flipV || st.look || st.b || st.c || st.s || st.w
  || st.crop.x > 0.0005 || st.crop.y > 0.0005 || st.crop.w < 0.9995 || st.crop.h < 0.9995;

function natural(img) {
  // An SVG without width/height has no natural size: draw it at 1200 px on its long side.
  let w = img.naturalWidth, h = img.naturalHeight;
  if (!w || !h) { w = 1200; h = 1200; }
  return { w, h };
}
export function oriented(img, st) {
  const { w, h } = natural(img);
  return st.rot % 2 ? { w: h, h: w } : { w, h };
}

// Draws the picture with the edits into a new canvas whose long side is at most maxSide.
export function renderEdit(img, st, maxSide, withCrop = true) {
  const { w: nw, h: nh } = natural(img);
  const { w: ow, h: oh } = oriented(img, st);
  const c = withCrop ? st.crop : FULL;
  const cw = Math.max(1, c.w * ow), ch = Math.max(1, c.h * oh);
  const scale = Math.min(1, maxSide / Math.max(cw, ch));
  const W = Math.max(1, Math.round(cw * scale)), H = Math.max(1, Math.round(ch * scale));
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.save();
  g.scale(scale, scale);
  g.translate(-c.x * ow, -c.y * oh);
  g.translate(ow / 2, oh / 2);
  g.scale(st.flipH ? -1 : 1, st.flipV ? -1 : 1); // flips act on what the person sees
  g.rotate((st.rot * Math.PI) / 2);
  g.drawImage(img, -nw / 2, -nh / 2, nw, nh);
  g.restore();
  adjust(g, W, H, st);
  return cv;
}

function adjust(g, W, H, st) {
  if (!st.look && !st.b && !st.c && !st.s && !st.w) return;
  const im = g.getImageData(0, 0, W, H);
  const d = im.data;
  const bf = 1 + (st.b / 100) * 0.8;
  const cf = (100 + st.c) / 100;
  const sf = 1 + st.s / 100;
  const wr = st.w * 0.35, wg = st.w * 0.05, wb = -st.w * 0.35;
  const lut = new Float32Array(256);
  for (let i = 0; i < 256; i++) lut[i] = (i * bf - 128) * cf + 128;
  const look = st.look;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i], gg = d[i + 1], b = d[i + 2];
    if (look === 'sepia') {
      const r2 = 0.393 * r + 0.769 * gg + 0.189 * b, g2 = 0.349 * r + 0.686 * gg + 0.168 * b, b2 = 0.272 * r + 0.534 * gg + 0.131 * b;
      r = r2; gg = g2; b = b2;
    } else if (look === 'ink') {
      const y = (0.299 * r + 0.587 * gg + 0.114 * b - 128) * 1.45 + 128;
      r = y; gg = y; b = y * 1.03 + 2;
    } else if (look === 'fresco') {
      const y = 0.299 * r + 0.587 * gg + 0.114 * b;
      r = (y + (r - y) * 0.7) * 0.86 + 30; gg = (y + (gg - y) * 0.7) * 0.86 + 26; b = (y + (b - y) * 0.7) * 0.84 + 18;
    }
    r = r < 0 ? 0 : r > 255 ? 255 : r; gg = gg < 0 ? 0 : gg > 255 ? 255 : gg; b = b < 0 ? 0 : b > 255 ? 255 : b;
    r = lut[r | 0]; gg = lut[gg | 0]; b = lut[b | 0];
    if (sf !== 1) {
      const y = 0.299 * r + 0.587 * gg + 0.114 * b;
      r = y + (r - y) * sf; gg = y + (gg - y) * sf; b = y + (b - y) * sf;
    }
    d[i] = r + wr; d[i + 1] = gg + wg; d[i + 2] = b + wb; // Uint8ClampedArray clamps
  }
  g.putImageData(im, 0, 0);
}

// The largest centred rectangle of `ratio` (pixel width / height) inside the oriented picture.
function ratioRect(ratio, ow, oh) {
  if (ow / oh > ratio) { const w = (oh * ratio) / ow; return { x: (1 - w) / 2, y: 0, w, h: 1 }; }
  const h = ow / (oh * ratio);
  return { x: 0, y: (1 - h) / 2, w: 1, h };
}
function ratioOf(st, img) {
  if (st.ratio === 'free') return 0;
  const { w, h } = oriented(img, st);
  return st.ratio === 'orig' ? w / h : Number(st.ratio);
}

const MIN = 0.03;
function dragCrop(start, handle, dx, dy, ratio, ow, oh) {
  let { x, y, w, h } = start;
  if (handle === 'move') {
    x = Math.min(Math.max(0, x + dx), 1 - w);
    y = Math.min(Math.max(0, y + dy), 1 - h);
    return { x, y, w, h };
  }
  let l = x, t = y, r = x + w, b = y + h;
  if (handle.includes('w')) l = Math.min(Math.max(0, l + dx), r - MIN);
  if (handle.includes('e')) r = Math.max(Math.min(1, r + dx), l + MIN);
  if (handle.includes('n')) t = Math.min(Math.max(0, t + dy), b - MIN);
  if (handle.includes('s')) b = Math.max(Math.min(1, b + dy), t + MIN);
  if (ratio) {
    // Keep the ratio: the dragged edge leads, the opposite corner or edge stays put.
    const k = ow / (oh * ratio); // normalised h = w * k
    let nw = r - l, nh = (r - l) * k;
    if (handle === 'n' || handle === 's') { nh = b - t; nw = nh / k; }
    const maxW = handle.includes('w') ? r : handle.includes('e') ? 1 - l : Math.min(1, 2 * Math.min(l + (r - l) / 2, 1 - (l + (r - l) / 2)));
    const maxH = handle.includes('n') ? b : handle.includes('s') ? 1 - t : Math.min(1, 2 * Math.min(t + (b - t) / 2, 1 - (t + (b - t) / 2)));
    const f = Math.min(1, maxW / nw, maxH / nh);
    nw *= f; nh *= f;
    const cx = (l + r) / 2, cy = (t + b) / 2;
    if (handle.includes('w')) l = r - nw; else if (handle.includes('e')) r = l + nw; else { l = cx - nw / 2; r = cx + nw / 2; }
    if (handle.includes('n')) t = b - nh; else if (handle.includes('s')) b = t + nh; else { t = cy - nh / 2; b = cy + nh / 2; }
  }
  return { x: l, y: t, w: r - l, h: b - t };
}

export function Editor({ entry, os, win, onClose }) {
  const [img, setImg] = useState(null);
  const [error, setError] = useState(null);
  const [st, setSt] = useState(fresh);
  const [tool, setTool] = useState('adjust'); // adjust | crop
  const [busy, setBusy] = useState(false);
  const canvasHost = useRef();
  const stage = useRef();
  const [box, setBox] = useState({ w: 800, h: 560 });
  const [shown, setShown] = useState({ w: 0, h: 0 });
  const rootRef = useRef();
  const dirty = changed(st);

  useEffect(() => {
    let off = false;
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => { if (!off) setImg(im); };
    im.onerror = () => { if (!off) setError('This picture could not be opened for editing.'); };
    im.src = `/api/fs/read?path=${enc(entry.path)}&v=${entry.mtime}`;
    return () => { off = true; };
  }, [entry.path, entry.mtime]);
  useEffect(() => { win.setDirty(dirty); }, [dirty]);
  useEffect(() => () => win.setDirty(false), []);
  useEffect(() => { rootRef.current?.focus(); }, []);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Draw the preview (the whole picture while cropping, the cropped result otherwise).
  useEffect(() => {
    if (!img || !canvasHost.current) return;
    const cropping = tool === 'crop';
    const raf = requestAnimationFrame(() => {
      const cv = renderEdit(img, st, Math.min(1600, Math.max(box.w, box.h) * (window.devicePixelRatio || 1)), !cropping);
      const f = Math.min((box.w - 48) / cv.width, (box.h - 48) / cv.height, natural(img).w > 1 ? 4 : 1);
      const w = Math.max(1, Math.floor(cv.width * f)), h = Math.max(1, Math.floor(cv.height * f));
      cv.style.width = w + 'px'; cv.style.height = h + 'px';
      cv.className = 'lg-ed-canvas';
      canvasHost.current.replaceChildren(cv);
      setShown({ w, h });
    });
    return () => cancelAnimationFrame(raf);
  }, [img, st, tool, box.w, box.h]);

  const set = (patch) => setSt((s) => ({ ...s, ...patch }));
  function rotate(dir) {
    setSt((s) => {
      const c = s.crop;
      const crop = dir > 0 ? { x: 1 - (c.y + c.h), y: c.x, w: c.h, h: c.w } : { x: c.y, y: 1 - (c.x + c.w), w: c.h, h: c.w };
      return { ...s, rot: (s.rot + (dir > 0 ? 1 : 3)) % 4, flipH: s.flipV, flipV: s.flipH, crop };
    });
  }
  const flipH = () => setSt((s) => ({ ...s, flipH: !s.flipH, crop: { ...s.crop, x: 1 - s.crop.x - s.crop.w } }));
  const flipV = () => setSt((s) => ({ ...s, flipV: !s.flipV, crop: { ...s.crop, y: 1 - s.crop.y - s.crop.h } }));
  function chooseRatio(v) {
    setSt((s) => {
      const next = { ...s, ratio: v };
      if (v === 'free' || !img) return next;
      const { w, h } = oriented(img, s);
      return { ...next, crop: ratioRect(v === 'orig' ? w / h : Number(v), w, h) };
    });
  }

  function startDrag(e, handle) {
    if (e.button !== 0 || !img) return;
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget;
    el.setPointerCapture?.(e.pointerId);
    const start = { ...st.crop }, x0 = e.clientX, y0 = e.clientY;
    const { w: ow, h: oh } = oriented(img, st);
    const ratio = ratioOf(st, img);
    const move = (ev) => {
      const crop = dragCrop(start, handle, (ev.clientX - x0) / shown.w, (ev.clientY - y0) / shown.h, ratio, ow, oh);
      setSt((s) => ({ ...s, crop }));
    };
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
  function cropKeys(e) {
    // Arrow keys move the crop box (Shift: 10x); Alt+arrows resize it.
    const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!k || !img) return;
    e.preventDefault();
    e.stopPropagation();
    const step = e.shiftKey ? 0.05 : 0.005;
    const { w: ow, h: oh } = oriented(img, st);
    const handle = e.altKey ? (k[0] ? 'e' : 's') : 'move';
    set({ crop: dragCrop(st.crop, handle, k[0] * step, k[1] * step, ratioOf(st, img), ow, oh) });
  }

  const ext = (entry.name.match(/\.[^.]+$/) || [''])[0].toLowerCase();
  const canReplace = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);
  function encode() {
    const type = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png';
    const cv = renderEdit(img, st, 8000, true);
    return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('The browser could not encode the picture.'))), type, 0.92));
  }
  async function saveCopy() {
    if (!img || busy) return;
    setBusy(true);
    try {
      const blob = await encode();
      const dir = entry.path.slice(0, entry.path.lastIndexOf('/'));
      const stem = entry.name.replace(/\.[^.]+$/, '');
      const outExt = canReplace ? (ext === '.jpeg' ? '.jpeg' : ext) : '.png';
      // Find a free name first: the server answers an existing name before reading the upload.
      let name = null;
      for (let n = 1; n < 200 && !name; n++) {
        const cand = `${stem} (edited${n > 1 ? ' ' + n : ''})${outExt}`;
        try { await os.api.get(`/api/fs/stat?path=${enc(`${dir}/${cand}`)}`); } catch (err) {
          if (err.status === 404) name = cand; else throw err;
        }
      }
      if (!name) throw new Error('There are too many edited copies already.');
      const saved = await os.api.put(`/api/fs/write?path=${enc(`${dir}/${name}`)}`, blob);
      win.setDirty(false);
      toast(`Saved a copy as “${name}”.`, { kind: 'success', action: { label: 'Show in Cabinet', onClick: () => os.openApp('cabinet', { path: saved.path }) } });
      onClose(saved);
    } catch (err) {
      toast(`Could not save the copy: ${err.message}`, { kind: 'error' });
    } finally {
      setBusy(false);
    }
  }
  async function replace() {
    if (!img || busy || !canReplace) return;
    const ok = await confirm({
      title: `Replace “${entry.name}”?`,
      message: 'The original picture is overwritten with the edited one. Save a copy instead to keep both.',
      confirmLabel: 'Replace',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const blob = await encode();
      const saved = await os.api.put(`/api/fs/write?path=${enc(entry.path)}&overwrite=1&ifMtime=${entry.mtime}`, blob);
      win.setDirty(false);
      toast(`Replaced “${entry.name}”.`, { kind: 'success' });
      onClose(saved);
    } catch (err) {
      toast(err.code === 'conflict' ? 'This picture was changed somewhere else, so it was not replaced. Save a copy instead.' : `Could not replace the picture: ${err.message}`, { kind: 'error' });
    } finally {
      setBusy(false);
    }
  }
  async function leave() {
    if (dirty && !(await confirm({ title: 'Discard your edits?', message: 'The picture stays as it was.', confirmLabel: 'Discard', danger: true }))) return;
    win.setDirty(false);
    onClose(null);
  }
  function keys(e) {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); leave(); return; }
    if (e.target.closest('input, select, textarea')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); e.stopPropagation(); saveCopy(); return; }
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); e.stopPropagation(); rotate(e.shiftKey ? -1 : 1); }
    else if (e.key === 'c') { e.preventDefault(); e.stopPropagation(); setTool((t) => (t === 'crop' ? 'adjust' : 'crop')); }
    else if (tool === 'crop' && e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); setTool('adjust'); }
  }

  const c = st.crop;
  const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  const pct = (v) => `${(v * 100).toFixed(3)}%`;
  const dimsText = img ? (() => { const o = oriented(img, st); return `${Math.round(c.w * o.w)} × ${Math.round(c.h * o.h)} px`; })() : '';
  return html`<div class="lg-editor" ref=${rootRef} tabindex="-1" onKeyDown=${keys} aria-label=${`Edit ${entry.name}`}>
    <div class="lg-ed-stage" ref=${stage}>
      ${error && html`<p class="lg-error">${error}</p>`}
      ${!img && !error && html`<p class="lg-muted">Opening…</p>`}
      <div class="lg-ed-frame" style=${`width:${shown.w}px;height:${shown.h}px`}>
        <div ref=${canvasHost} class="lg-ed-host"></div>
        ${img && tool === 'crop' && html`<div class="lg-crop" tabindex="0" role="group" aria-label="Crop box: drag to move, drag the handles to resize, arrow keys move it" onKeyDown=${cropKeys}
            style=${`left:${pct(c.x)};top:${pct(c.y)};width:${pct(c.w)};height:${pct(c.h)}`} onPointerDown=${(e) => startDrag(e, 'move')}>
          <div class="lg-crop-grid"></div>
          ${handles.map((hd) => html`<span key=${hd} class=${`lg-handle lg-handle--${hd}`} data-handle=${hd} onPointerDown=${(e) => startDrag(e, hd)}></span>`)}
        </div>`}
      </div>
    </div>
    <aside class="lg-ed-panel" aria-label="Edit tools">
      <div class="lg-ed-tools">
      <h3 class="lg-ed-title">${entry.name}</h3>
      <p class="lg-muted lg-ed-dims">${dimsText}</p>
      <div class="lg-ed-section">
        <div class="lg-ed-heading">Turn</div>
        <div class="lg-ed-row">
          <${IconButton} icon="undo" label="Rotate left (Shift+R)" onClick=${() => rotate(-1)} />
          <${IconButton} icon="rotate" label="Rotate right (R)" onClick=${() => rotate(1)} />
          <${Button} size="s" variant=${st.flipH ? 'primary' : 'default'} aria-pressed=${String(st.flipH)} onClick=${flipH}>Flip horizontal<//>
          <${Button} size="s" variant=${st.flipV ? 'primary' : 'default'} aria-pressed=${String(st.flipV)} onClick=${flipV}>Flip vertical<//>
        </div>
      </div>
      <div class="lg-ed-section">
        <div class="lg-ed-heading">Crop</div>
        <div class="lg-ed-row">
          <${Button} size="s" icon="crop" variant=${tool === 'crop' ? 'primary' : 'default'} aria-pressed=${String(tool === 'crop')} onClick=${() => setTool(tool === 'crop' ? 'adjust' : 'crop')}>${tool === 'crop' ? 'Done cropping' : 'Crop'}<//>
          <${Button} size="s" variant="quiet" disabled=${c.w > 0.9995 && c.h > 0.9995 && c.x < 0.0005 && c.y < 0.0005} onClick=${() => set({ crop: { ...FULL }, ratio: 'free' })}>Uncrop<//>
        </div>
        <${Select} label="Ratio" value=${st.ratio} onChange=${(v) => { chooseRatio(v); setTool('crop'); }} options=${RATIOS} />
      </div>
      <div class="lg-ed-section">
        <div class="lg-ed-heading">Light and colour</div>
        <${Slider} label="Brightness" min=${-100} max=${100} value=${st.b} onChange=${(v) => set({ b: v })} />
        <${Slider} label="Contrast" min=${-100} max=${100} value=${st.c} onChange=${(v) => set({ c: v })} />
        <${Slider} label="Saturation" min=${-100} max=${100} value=${st.s} onChange=${(v) => set({ s: v })} />
        <${Slider} label="Warmth" min=${-100} max=${100} value=${st.w} onChange=${(v) => set({ w: v })} />
      </div>
      <div class="lg-ed-section">
        <div class="lg-ed-heading">Looks</div>
        <div class="lg-ed-looks" role="radiogroup" aria-label="Looks">
          ${LOOKS.map((l) => html`<button key=${l.id} type="button" role="radio" aria-checked=${String(st.look === l.id)}
            class=${'lg-look' + (st.look === l.id ? ' is-on' : '')} onClick=${() => set({ look: l.id })}>${l.label}</button>`)}
        </div>
      </div>
      ${!canReplace && html`<p class="lg-muted lg-small">The copy is saved as PNG; ${ext.slice(1).toUpperCase()} pictures are never overwritten.</p>`}
      </div>
      <div class="lg-ed-actions">
        <${Button} variant="quiet" disabled=${!dirty} onClick=${() => setSt(fresh())}>Reset<//>
        <${Button} onClick=${leave}>Cancel<//>
        ${canReplace && html`<${Button} variant="danger" disabled=${!dirty || busy || !img} onClick=${replace}>Replace original…<//>`}
        <${Button} variant="primary" disabled=${!dirty || busy || !img} onClick=${saveCopy}>${busy ? 'Saving…' : 'Save a copy'}<//>
      </div>
    </aside>
  </div>`;
}
