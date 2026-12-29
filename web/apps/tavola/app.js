// Tavola, the whiteboard: an endless table of sticky notes, shapes, freehand lines and
// connected arrows. A board is a .tavola file (JSON) saved about a second after every change.
import { html, useEffect, useMemo, useRef, useState } from '/os/lib.js';
import { api, clientId } from '/os/api.js';
import { Button, IconButton, MenuButton, ColorSwatches, Segmented, EmptyState, Spinner, prompt, confirm, toast, showContextMenu } from '/ui/index.js';
import { openFileDialog } from '/ui/files.js';
import {
  GRID, PIGMENTS, SHAPES, TEXTY, DEFAULT_STYLE, uid, snap, clamp, emptyBoard, parseBoard, serialize, readPalette,
  fitText, textBox, center, connEnds, contains, bboxOf, contentBox, boardNodes, exportSvg, exportPng, download, PIGMENT_NAMES, mix,
} from './board.js';

const enc = encodeURIComponent;
const DIR = '/Documents';
const EXT = '.tavola';
const SAVE_DELAY = 600;
const TOOLS = [
  { id: 'select', key: 'v', icon: 'select', label: 'Select' },
  { id: 'hand', key: 'h', icon: 'hand', label: 'Hand' },
  { id: 'pen', key: 'p', icon: 'pencil', label: 'Pen' },
  { id: 'rect', key: 'r', icon: 'rect', label: 'Rectangle' },
  { id: 'ellipse', key: 'o', icon: 'ellipse', label: 'Ellipse' },
  { id: 'diamond', key: 'd', icon: 'rect', label: 'Diamond', cls: 'tv-tool-diamond' },
  { id: 'line', key: 'l', icon: 'line', label: 'Line' },
  { id: 'arrow', key: 'a', icon: 'arrow', label: 'Arrow' },
  { id: 'text', key: 't', icon: 'text', label: 'Text' },
  { id: 'note', key: 'n', icon: 'sticky', label: 'Sticky note' },
  { id: 'image', key: 'i', icon: 'image', label: 'Image' },
  { id: 'frame', key: 'f', icon: 'crop', label: 'Frame' },
];
const baseName = (p) => String(p || '').split('/').pop();
let CLIP = null; // { items, connectors } copied in any Tavola window

export default function Tavola({ win, os, args }) {
  const origin = useMemo(() => `${clientId}.${win.id}`.slice(0, 100), []);
  const mut = { headers: { 'X-Client-Id': origin } };
  const rootRef = useRef();
  const svgRef = useRef();
  const editRef = useRef();
  const [, setTick] = useState(0);
  const bump = () => setTick((t) => t + 1);
  // Everything mutable lives here; bump() redraws.
  const R = useRef(null);
  if (!R.current) {
    R.current = {
      doc: null, path: null, mtime: null, savedKey: null, running: null, again: false, timer: null, readOnly: false,
      sel: new Set(), tool: 'select', drag: null, edit: null, past: [], future: [], space: false,
      noteColor: 'ochre', style: { ...DEFAULT_STYLE }, size: { w: 800, h: 500 }, present: null, hover: null,
    };
  }
  const S = R.current;
  const [pal, setPal] = useState(null);
  const [status, setStatus] = useState({ state: 'saved', message: '' });
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [external, setExternal] = useState(null); // 'conflict' | 'gone'
  const [boards, setBoards] = useState(null);

  // ---------- theme colours ----------
  useEffect(() => {
    const update = () => setPal(readPalette(rootRef.current));
    update();
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent'] });
    return () => mo.disconnect();
  }, []);

  // ---------- size of the stage ----------
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      S.size = { w: r.width, h: r.height };
      bump();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [!!S.doc]);

  // ---------- saving ----------
  const keyOf = () => (S.doc ? serialize(S.doc) : '');
  const isDirty = () => !!S.doc && !S.readOnly && keyOf() !== S.savedKey;
  function show(state, message = '') {
    setStatus((s) => (s.state === state && s.message === message ? s : { state, message }));
    win.setDirty(state !== 'saved');
  }
  function saveSoon() {
    if (!S.doc || S.readOnly) return;
    if (S.conflict) return show('conflict', 'Changed somewhere else');
    show('saving');
    clearTimeout(S.timer);
    S.timer = setTimeout(() => saveNow(), SAVE_DELAY);
  }
  function saveNow() {
    clearTimeout(S.timer);
    S.timer = null;
    if (S.running) {
      S.again = true;
      return S.running;
    }
    if (!S.doc || S.readOnly || (S.conflict && !S.force)) return Promise.resolve();
    const path = S.path;
    S.running = (async () => {
      await null;
      try {
        do {
          if (S.path !== path) break;
          S.again = false;
          const key = keyOf();
          if (key === S.savedKey && !S.force) break;
          show('saving');
          const q = S.force || S.mtime == null ? '&overwrite=1' : '&ifMtime=' + S.mtime;
          const entry = await api.put('/api/fs/write?path=' + enc(path) + q, key, mut);
          S.force = false;
          S.mtime = entry.mtime;
          S.savedKey = key;
        } while (S.path === path && (S.again || keyOf() !== S.savedKey));
        if (S.path === path) show(isDirty() ? 'saving' : 'saved');
      } catch (err) {
        if (S.path !== path) return;
        if (err.code === 'conflict' || err.status === 409) {
          S.conflict = true;
          setExternal('conflict');
          show('conflict', 'Changed somewhere else');
        } else {
          show('error', err.status === 0 ? 'Cannot reach the server; trying again.' : err.message);
          clearTimeout(S.retry);
          S.retry = setTimeout(() => S.path === path && saveNow(), 3000);
        }
      } finally {
        S.running = null;
      }
    })();
    return S.running;
  }
  useEffect(() => {
    const flush = () => {
      if (!isDirty()) return;
      const q = S.mtime == null ? '&overwrite=1' : '&ifMtime=' + S.mtime;
      try {
        fetch('/api/fs/write?path=' + enc(S.path) + q, {
          method: 'PUT', keepalive: true, credentials: 'same-origin',
          headers: { 'X-Requested-With': 'studiolo', 'X-Client-Id': origin, 'Content-Type': 'text/plain;charset=utf-8' },
          body: keyOf(),
        }).catch(() => {});
      } catch {
        /* too big for keepalive; the debounced save has run */
      }
    };
    window.addEventListener('pagehide', flush);
    const offClose = win.onBeforeClose(async () => {
      if (S.edit) commitEdit();
      await saveNow();
      if (S.running) await S.running;
      if (!isDirty()) win.setDirty(false);
      return true;
    });
    return () => {
      window.removeEventListener('pagehide', flush);
      offClose?.();
      if (isDirty()) saveNow();
    };
  }, []);

  // ---------- opening ----------
  async function openBoard(p) {
    if (S.path === p && S.doc) return;
    if (S.doc) {
      if (S.edit) commitEdit();
      await saveNow();
    }
    setLoading(true);
    setLoadError('');
    try {
      const st = await api.get('/api/fs/stat?path=' + enc(p));
      const res = await api.request('GET', '/api/fs/read?path=' + enc(p), undefined, { raw: true });
      const text = await res.text();
      let doc, readOnly = false;
      try {
        doc = parseBoard(text);
      } catch {
        doc = emptyBoard();
        readOnly = true;
      }
      Object.assign(S, { doc, path: p, mtime: st.mtime, readOnly, conflict: false, force: false, sel: new Set(), past: [], future: [], edit: null, drag: null, present: null });
      S.savedKey = readOnly ? null : keyOf();
      if (readOnly) setLoadError(`“${baseName(p)}” is not a Tavola board, so Tavola will not change it.`);
      setExternal(null);
      show('saved');
      win.setArgs({ path: p });
      if (doc.items.length && text.indexOf('"view"') < 0) setTimeout(() => fit(), 0);
      bump();
      setTimeout(() => rootRef.current?.focus({ preventScroll: true }), 0);
    } catch (err) {
      setLoadError(err.status === 404 ? `“${baseName(p)}” is no longer there. It may have been moved or deleted.` : `The board could not be opened: ${err.message}`);
      S.doc = null;
      S.path = null;
      bump();
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (args.path) openBoard(args.path);
    else listBoards();
  }, [args.path]);
  useEffect(() => win.setTitle(S.path ? `Tavola — ${baseName(S.path)}` : 'Tavola'), [S.path]);

  async function listBoards() {
    try {
      const { entries } = await api.get('/api/fs/list?path=' + enc(DIR));
      setBoards(entries.filter((e) => e.type === 'file' && e.name.endsWith(EXT)).sort((a, b) => b.mtime - a.mtime));
    } catch {
      setBoards([]);
    }
  }

  async function newBoard() {
    const name = await prompt({
      title: 'New board', label: 'Name', value: 'Untitled board', confirmLabel: 'Create',
      validate: (s) => (!s.trim() ? 'A board needs a name.' : /[/\\]/.test(s) ? 'A name cannot contain / or \\.' : null),
    });
    if (name == null) return;
    const file = name.trim().endsWith(EXT) ? name.trim() : name.trim() + EXT;
    const p = `${DIR}/${file}`;
    let exists = false;
    try {
      await api.get('/api/fs/stat?path=' + enc(p));
      exists = true;
    } catch {
      /* free */
    }
    if (exists && !(await confirm({ title: `Replace “${file}”?`, message: 'A board with this name is already in Documents. Replacing it loses what is on it.', confirmLabel: 'Replace', danger: true }))) return;
    try {
      await api.post('/api/fs/mkdir', { path: DIR, parents: true }).catch(() => {});
      await api.put('/api/fs/write?path=' + enc(p) + (exists ? '&overwrite=1' : ''), serialize(emptyBoard()), mut);
      await openBoard(p);
    } catch (err) {
      toast(`The board could not be made: ${err.message}`, { kind: 'error' });
    }
  }
  async function openDialog() {
    const [p] = (await openFileDialog({ title: 'Open board', startIn: DIR, accept: [EXT] })) || [];
    if (p) openBoard(p);
  }

  // Changes made somewhere else.
  useEffect(
    () =>
      os.events.on('fs.changed', (e) => {
        if (!e || e.origin === origin) return;
        const paths = e.paths || [];
        if (!S.path) {
          if (paths.some((p) => p.endsWith(EXT))) listBoards();
          return;
        }
        if (!paths.includes(S.path)) return;
        if (e.op === 'move' && paths[0] === S.path && paths[1]) {
          S.path = paths[1];
          win.setArgs({ path: S.path });
          bump();
        } else if (e.op === 'trash') {
          S.readOnly = true;
          setExternal('gone');
        } else if (e.op === 'write' && !S.running) {
          if (isDirty() || S.edit) {
            S.conflict = true;
            setExternal('conflict');
            show('conflict', 'Changed somewhere else');
          } else reloadTheirs(true);
        }
      }),
    []
  );
  async function reloadTheirs(quiet) {
    try {
      const st = await api.get('/api/fs/stat?path=' + enc(S.path));
      const res = await api.request('GET', '/api/fs/read?path=' + enc(S.path), undefined, { raw: true });
      const doc = parseBoard(await res.text());
      const view = S.doc?.view;
      doc.view = view || doc.view;
      Object.assign(S, { doc, mtime: st.mtime, conflict: false, force: false, edit: null, drag: null });
      S.sel = new Set([...S.sel].filter((id) => doc.items.some((i) => i.id === id) || doc.connectors.some((c) => c.id === id)));
      S.savedKey = keyOf();
      setExternal(null);
      show('saved');
      bump();
      if (!quiet) toast('Loaded the newer version of the board.');
    } catch (err) {
      toast(`Could not load the other version: ${err.message}`, { kind: 'error' });
    }
  }
  function keepMine() {
    S.conflict = false;
    S.force = true;
    setExternal(null);
    saveNow();
  }

  // ---------- model helpers ----------
  const doc = S.doc;
  const idx = () => new Map(S.doc.items.map((i) => [i.id, i]));
  const view = () => S.doc.view;
  const snapOn = () => !!S.doc?.view.grid;
  const snapshot = () => JSON.stringify({ items: S.doc.items, connectors: S.doc.connectors });
  function record(before) {
    if (before == null || before === snapshot()) return;
    S.past.push(before);
    if (S.past.length > 200) S.past.shift();
    S.future = [];
  }
  function changed() {
    bump();
    saveSoon();
  }
  function act(fn) {
    if (!S.doc || S.readOnly) return;
    const before = snapshot();
    fn();
    record(before);
    changed();
  }
  function restore(json) {
    const d = JSON.parse(json);
    S.doc.items = d.items;
    S.doc.connectors = d.connectors;
    const ids = new Set([...d.items.map((i) => i.id), ...d.connectors.map((c) => c.id)]);
    S.sel = new Set([...S.sel].filter((id) => ids.has(id)));
    changed();
  }
  function undo() {
    if (S.edit) commitEdit();
    if (!S.past.length) return;
    S.future.push(snapshot());
    restore(S.past.pop());
  }
  function redo() {
    if (!S.future.length) return;
    S.past.push(snapshot());
    restore(S.future.pop());
  }
  const selItems = () => S.doc.items.filter((i) => S.sel.has(i.id));
  const selConns = () => S.doc.connectors.filter((c) => S.sel.has(c.id));

  // ---------- view ----------
  function toWorld(e) {
    const r = svgRef.current.getBoundingClientRect();
    const v = view();
    return { x: (e.clientX - r.left) / v.zoom + v.x, y: (e.clientY - r.top) / v.zoom + v.y };
  }
  function zoomAt(z, sx, sy) {
    const v = view();
    const nz = clamp(z, 0.1, 4);
    const wx = sx / v.zoom + v.x, wy = sy / v.zoom + v.y;
    v.x = wx - sx / nz;
    v.y = wy - sy / nz;
    v.zoom = nz;
    changed();
  }
  const zoomBy = (k) => zoomAt(view().zoom * k, S.size.w / 2, S.size.h / 2);
  const zoomTo = (z) => zoomAt(z, S.size.w / 2, S.size.h / 2);
  function fitBox(b, maxZ = 2) {
    const v = view();
    const pad = 48;
    const z = clamp(Math.min((S.size.w - pad * 2) / Math.max(b.w, 1), (S.size.h - pad * 2) / Math.max(b.h, 1), maxZ), 0.1, 4);
    v.zoom = z;
    v.x = b.x + b.w / 2 - S.size.w / 2 / z;
    v.y = b.y + b.h / 2 - S.size.h / 2 / z;
    changed();
  }
  function fit() {
    if (!S.doc) return;
    const b = contentBox(S.doc, idx());
    if (b) fitBox(b, 1);
    else {
      Object.assign(view(), { x: -S.size.w / 2, y: -S.size.h / 2, zoom: 1 });
      changed();
    }
  }
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e) => {
      if (!S.doc) return;
      e.preventDefault();
      if (S.present) return;
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        const k = Math.exp(-clamp(e.deltaY, -60, 60) * 0.01);
        zoomAt(view().zoom * k, e.clientX - r.left, e.clientY - r.top);
      } else {
        const v = view();
        const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
        const dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
        v.x += dx / v.zoom;
        v.y += dy / v.zoom;
        changed();
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [!!S.doc]);

  // ---------- hit testing ----------
  function itemAt(p, exclude) {
    const z = view().zoom;
    const list = S.doc.items;
    for (let i = list.length - 1; i >= 0; i--) {
      const it = list[i];
      if (it.type === 'frame' || it.id === exclude) continue;
      if (contains(it, p, 4 / z)) return it;
    }
    return null;
  }

  // ---------- editing text ----------
  function startEdit(id) {
    if (S.readOnly) return;
    const it = S.doc.items.find((i) => i.id === id);
    const c = !it && S.doc.connectors.find((x) => x.id === id);
    if (!it && !c) return;
    if (it && !TEXTY.has(it.type)) return;
    S.edit = { id, conn: !!c, before: S.editBefore || snapshot() };
    S.editBefore = null;
    S.sel = new Set([id]);
    bump();
    setTimeout(() => {
      const ta = editRef.current;
      if (ta) {
        ta.focus();
        ta.setSelectionRange(ta.value.length, ta.value.length);
      }
    }, 0);
  }
  // Enter, Escape and a click outside all end here: the text is always kept.
  function commitEdit() {
    const ed = S.edit;
    if (!ed) return;
    S.edit = null;
    const it = S.doc.items.find((i) => i.id === ed.id);
    if (it && it.type === 'text' && !it.text.trim()) {
      S.doc.items = S.doc.items.filter((i) => i !== it);
      S.doc.connectors = S.doc.connectors.filter((c) => c.a.id !== it.id && c.b.id !== it.id);
      S.sel.delete(it.id);
    }
    record(ed.before);
    changed();
    rootRef.current?.focus({ preventScroll: true });
  }
  function onEditInput(e) {
    const ed = S.edit;
    if (!ed) return;
    const value = e.target.value;
    if (ed.conn) {
      const c = S.doc.connectors.find((x) => x.id === ed.id);
      if (c) c.label = value;
    } else {
      const it = S.doc.items.find((i) => i.id === ed.id);
      if (it) {
        it.text = value;
        fitText(it, pal);
      }
    }
    changed();
  }
  function onEditKey(e) {
    e.stopPropagation();
    if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
      e.preventDefault();
      commitEdit();
    }
  }

  // ---------- creating ----------
  function newItem(type, x, y, w, h, extra = {}) {
    const style = { ...S.style };
    if (type === 'note') {
      style.fill = S.noteColor;
      style.align = 'left';
    }
    if (type === 'text') style.align = 'left';
    if (type === 'frame') style.size = 16;
    return { id: uid(), type, x, y, w, h, text: '', style, ...extra };
  }
  async function insertImage() {
    S.tool = 'select';
    bump();
    if (S.readOnly) return;
    const [p] = (await openFileDialog({ title: 'Insert a picture', startIn: '/Pictures', accept: ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'] })) || [];
    if (!p) return;
    const size = await new Promise((ok) => {
      const img = new Image();
      img.onload = () => ok({ w: img.naturalWidth || 320, h: img.naturalHeight || 240 });
      img.onerror = () => ok(null);
      img.src = '/api/fs/read?path=' + enc(p);
    });
    if (!size) return toast('That picture could not be read.', { kind: 'error' });
    const k = Math.min(1, 420 / Math.max(size.w, size.h));
    const v = view();
    const w = Math.round(size.w * k), h = Math.round(size.h * k);
    const x = snap(v.x + S.size.w / 2 / v.zoom - w / 2, snapOn()), y = snap(v.y + S.size.h / 2 / v.zoom - h / 2, snapOn());
    act(() => {
      const it = newItem('image', x, y, w, h, { src: p });
      S.doc.items.push(it);
      S.sel = new Set([it.id]);
    });
  }
  function setTool(id) {
    if (S.edit) commitEdit();
    if (id === 'image') return insertImage();
    S.tool = id;
    if (id !== 'select') S.sel = new Set();
    bump();
  }

  // ---------- pointer ----------
  function onPointerDown(e) {
    if (!S.doc || S.present) return;
    if (S.edit) commitEdit();
    rootRef.current?.focus({ preventScroll: true });
    const svg = svgRef.current;
    const p = toWorld(e);
    const v = view();
    if (e.button === 1 || (e.button === 0 && (S.space || S.tool === 'hand'))) {
      e.preventDefault();
      svg.setPointerCapture(e.pointerId);
      S.drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, vx: v.x, vy: v.y };
      bump();
      return;
    }
    if (e.button !== 0) return;
    svg.setPointerCapture(e.pointerId);
    const before = snapshot();
    const tool = S.tool;
    const t = e.target;
    const hitId = t.closest?.('[data-hit]')?.getAttribute('data-hit');
    if (S.readOnly && tool !== 'select') return;
    if (tool === 'select') {
      if (t.dataset?.handle && !S.readOnly) {
        const items = selItems();
        S.drag = { kind: 'resize', handle: t.dataset.handle, b0: bboxOf(items), orig: new Map(items.map((i) => [i.id, { x: i.x, y: i.y, w: i.w, h: i.h }])), before };
        return;
      }
      if (t.dataset?.end && !S.readOnly) {
        S.drag = { kind: 'end', id: t.dataset.conn, which: t.dataset.end, before };
        return;
      }
      if (hitId) {
        if (e.shiftKey) {
          if (S.sel.has(hitId)) S.sel.delete(hitId);
          else S.sel.add(hitId);
          bump();
          return;
        }
        if (!S.sel.has(hitId)) S.sel = new Set([hitId]);
        if (!S.readOnly) startMove(p, before);
        bump();
        return;
      }
      S.drag = { kind: 'marquee', start: p, cur: p, base: e.shiftKey ? new Set(S.sel) : new Set() };
      if (!e.shiftKey) S.sel = new Set();
      bump();
      return;
    }
    const sp = { x: snap(p.x, snapOn()), y: snap(p.y, snapOn()) };
    if (tool === 'pen') {
      S.drag = { kind: 'pen', pts: [[p.x, p.y]], before };
    } else if (SHAPES.has(tool) || tool === 'frame') {
      const it = newItem(tool, sp.x, sp.y, 0, 0);
      S.doc.items.push(it);
      if (tool === 'frame') moveToBack([it.id]);
      S.drag = { kind: 'create', id: it.id, start: sp, before };
    } else if (tool === 'line' || tool === 'arrow') {
      const from = itemAt(p);
      const c = { id: uid(), type: tool, a: from ? { id: from.id, x: p.x, y: p.y } : { x: sp.x, y: sp.y }, b: { x: p.x, y: p.y }, label: '', style: { ...S.style, size: 14 } };
      S.doc.connectors.push(c);
      S.drag = { kind: 'connect', id: c.id, start: sp, before };
    } else if (tool === 'text') {
      const it = newItem('text', sp.x, sp.y - 14, 40, 30, { auto: true });
      S.doc.items.push(it);
      fitText(it, pal);
      S.tool = 'select';
      S.editBefore = before;
      startEdit(it.id);
      return;
    } else if (tool === 'note') {
      const it = newItem('note', snap(p.x - 90, snapOn()), snap(p.y - 90, snapOn()), 180, 180);
      S.doc.items.push(it);
      S.tool = 'select';
      S.editBefore = before;
      startEdit(it.id);
      return;
    }
    bump();
  }
  function startMove(p, before) {
    const items = selItems();
    const moving = new Set(items.map((i) => i.id));
    // A frame carries what lies inside it.
    for (const f of items.filter((i) => i.type === 'frame')) {
      for (const it of S.doc.items) {
        if (!moving.has(it.id) && it.type !== 'frame' && it.x >= f.x && it.y >= f.y && it.x + it.w <= f.x + f.w && it.y + it.h <= f.y + f.h) moving.add(it.id);
      }
    }
    const orig = new Map(S.doc.items.filter((i) => moving.has(i.id)).map((i) => [i.id, { x: i.x, y: i.y }]));
    const conns = new Map(selConns().map((c) => [c.id, { a: { ...c.a }, b: { ...c.b } }]));
    S.drag = { kind: 'move', start: p, orig, conns, b0: bboxOf([...orig.keys()].map((id) => S.doc.items.find((i) => i.id === id))), before, moved: false };
  }
  function onPointerMove(e) {
    const d = S.drag;
    if (!d || !S.doc) return;
    const v = view();
    if (d.kind === 'pan') {
      v.x = d.vx - (e.clientX - d.sx) / v.zoom;
      v.y = d.vy - (e.clientY - d.sy) / v.zoom;
      bump();
      return;
    }
    const p = toWorld(e);
    const on = snapOn();
    if (d.kind === 'move') {
      let dx = p.x - d.start.x, dy = p.y - d.start.y;
      if (!d.moved && Math.hypot(dx, dy) * v.zoom < 3) return;
      d.moved = true;
      if (on && d.b0) {
        dx = snap(d.b0.x + dx, true) - d.b0.x;
        dy = snap(d.b0.y + dy, true) - d.b0.y;
      }
      for (const [id, o] of d.orig) {
        const it = S.doc.items.find((i) => i.id === id);
        if (it) {
          it.x = o.x + dx;
          it.y = o.y + dy;
        }
      }
      for (const [id, o] of d.conns) {
        const c = S.doc.connectors.find((x) => x.id === id);
        if (!c) continue;
        if (!c.a.id) c.a = { x: o.a.x + dx, y: o.a.y + dy };
        if (!c.b.id) c.b = { x: o.b.x + dx, y: o.b.y + dy };
      }
    } else if (d.kind === 'resize') {
      resizeTo(d, p, e.shiftKey);
    } else if (d.kind === 'marquee') {
      d.cur = p;
      const x1 = Math.min(d.start.x, p.x), y1 = Math.min(d.start.y, p.y), x2 = Math.max(d.start.x, p.x), y2 = Math.max(d.start.y, p.y);
      const inside = (b) => b.x >= x1 && b.y >= y1 && b.x + b.w <= x2 && b.y + b.h <= y2;
      const sel = new Set(d.base);
      for (const it of S.doc.items) if (inside(it)) sel.add(it.id);
      const ix = idx();
      for (const c of S.doc.connectors) {
        const [a, b] = connEnds(c, ix);
        if (inside({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) })) sel.add(c.id);
      }
      S.sel = sel;
    } else if (d.kind === 'pen') {
      const last = d.pts[d.pts.length - 1];
      if (Math.hypot(p.x - last[0], p.y - last[1]) * v.zoom >= 2) d.pts.push([p.x, p.y]);
    } else if (d.kind === 'create') {
      const it = S.doc.items.find((i) => i.id === d.id);
      let ex = snap(p.x, on), ey = snap(p.y, on);
      let w = Math.abs(ex - d.start.x), h = Math.abs(ey - d.start.y);
      if (e.shiftKey) w = h = Math.max(w, h);
      it.x = ex < d.start.x ? d.start.x - w : d.start.x;
      it.y = ey < d.start.y ? d.start.y - h : d.start.y;
      it.w = w;
      it.h = h;
    } else if (d.kind === 'connect' || d.kind === 'end') {
      const c = S.doc.connectors.find((x) => x.id === d.id);
      const which = d.kind === 'connect' ? 'b' : d.which;
      const other = which === 'a' ? c.b : c.a;
      const target = itemAt(p, other.id);
      S.hover = target ? target.id : null;
      c[which] = { x: on && !target ? snap(p.x, true) : p.x, y: on && !target ? snap(p.y, true) : p.y };
    }
    bump();
  }
  function resizeTo(d, p, keep) {
    const b0 = d.b0;
    if (!b0) return;
    const on = snapOn();
    const h = d.handle;
    const r = b0.x + b0.w, btm = b0.y + b0.h;
    let L = b0.x, T = b0.y, Rt = r, B = btm;
    if (h.includes('w')) L = Math.min(snap(p.x, on), r - 4);
    if (h.includes('e')) Rt = Math.max(snap(p.x, on), b0.x + 4);
    if (h.includes('n')) T = Math.min(snap(p.y, on), btm - 4);
    if (h.includes('s')) B = Math.max(snap(p.y, on), b0.y + 4);
    let sx = (Rt - L) / Math.max(b0.w, 1), sy = (B - T) / Math.max(b0.h, 1);
    const single = d.orig.size === 1 ? S.doc.items.find((i) => d.orig.has(i.id)) : null;
    if (keep || (single && single.type === 'image' && h.length === 2)) {
      if (h.length === 2) sx = sy = Math.max(sx, sy);
      else if (h === 'e' || h === 'w') sy = sx;
      else sx = sy;
    }
    const nx = h.includes('w') ? r - b0.w * sx : b0.x;
    const ny = h.includes('n') ? btm - b0.h * sy : b0.y;
    for (const [id, o] of d.orig) {
      const it = S.doc.items.find((i) => i.id === id);
      if (!it) continue;
      it.x = nx + (o.x - b0.x) * sx;
      it.y = ny + (o.y - b0.y) * sy;
      it.w = Math.max(4, o.w * sx);
      it.h = Math.max(4, o.h * sy);
      if (it.type === 'text') {
        it.auto = false;
        fitText(it, pal);
      }
    }
  }
  function onPointerUp(e) {
    const d = S.drag;
    if (!d) return;
    S.drag = null;
    S.hover = null;
    try {
      svgRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
    if (d.kind === 'pan' || d.kind === 'marquee') {
      if (d.kind === 'pan') saveSoon();
      bump();
      return;
    }
    const p = toWorld(e);
    if (d.kind === 'pen') {
      const pts = d.pts.length > 1 ? d.pts : [d.pts[0], [d.pts[0][0] + 0.5, d.pts[0][1] + 0.5]];
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
      const x = Math.min(...xs), y = Math.min(...ys);
      const w = Math.max(1, Math.max(...xs) - x), h = Math.max(1, Math.max(...ys) - y);
      const it = newItem('pen', x, y, w, h, { points: pts.map((q) => [+(q[0] - x).toFixed(1), +(q[1] - y).toFixed(1)]), pw: w, ph: h });
      it.style.fill = 'none';
      S.doc.items.push(it);
    } else if (d.kind === 'create') {
      const it = S.doc.items.find((i) => i.id === d.id);
      if (it.w * view().zoom < 6 && it.h * view().zoom < 6) {
        const [w, h] = it.type === 'frame' ? [480, 320] : it.type === 'diamond' ? [160, 120] : [160, 100];
        it.w = w;
        it.h = h;
        it.x = snap(d.start.x - w / 2, snapOn());
        it.y = snap(d.start.y - h / 2, snapOn());
      }
      it.w = Math.max(it.w, 8);
      it.h = Math.max(it.h, 8);
      S.sel = new Set([it.id]);
      S.tool = 'select';
    } else if (d.kind === 'connect' || d.kind === 'end') {
      const c = S.doc.connectors.find((x) => x.id === d.id);
      const which = d.kind === 'connect' ? 'b' : d.which;
      const other = which === 'a' ? c.b : c.a;
      const target = itemAt(p, other.id);
      if (target) c[which] = { id: target.id, x: p.x, y: p.y };
      const [a, b] = connEnds(c, idx());
      if (d.kind === 'connect' && Math.hypot(a.x - b.x, a.y - b.y) * view().zoom < 6) {
        S.doc.connectors = S.doc.connectors.filter((x) => x !== c);
      } else if (d.kind === 'connect') {
        S.sel = new Set([c.id]);
        S.tool = 'select';
      }
    } else if (d.kind === 'move' && !d.moved) {
      bump();
      return;
    }
    record(d.before);
    changed();
  }
  function onDblClick(e) {
    if (!S.doc || S.present || S.readOnly) return;
    // With pointer capture the dblclick lands on the svg itself, so look at what is under the pointer.
    const under = document.elementFromPoint(e.clientX, e.clientY) || e.target;
    const hitId = under.closest?.('[data-hit]')?.getAttribute('data-hit');
    if (hitId) return startEdit(hitId);
    if (S.tool !== 'select') return;
    const p = toWorld(e);
    const before = snapshot();
    const it = newItem('text', snap(p.x, snapOn()), snap(p.y, snapOn()) - 14, 40, 30, { auto: true });
    S.doc.items.push(it);
    fitText(it, pal);
    S.editBefore = before;
    startEdit(it.id);
  }

  // ---------- commands ----------
  function deleteSel() {
    if (!S.sel.size) return;
    act(() => {
      const gone = S.sel;
      S.doc.items = S.doc.items.filter((i) => !gone.has(i.id));
      S.doc.connectors = S.doc.connectors.filter((c) => !gone.has(c.id) && !gone.has(c.a.id) && !gone.has(c.b.id));
      S.sel = new Set();
    });
  }
  function cloneInto(clip, dx, dy) {
    const map = new Map();
    const items = clip.items.map((it) => {
      const n = { ...JSON.parse(JSON.stringify(it)), id: uid(), x: it.x + dx, y: it.y + dy };
      map.set(it.id, n.id);
      return n;
    });
    const ends = (e) => (e.id && map.has(e.id) ? { id: map.get(e.id), x: e.x + dx, y: e.y + dy } : { x: e.x + dx, y: e.y + dy });
    const conns = clip.connectors.map((c) => ({ ...JSON.parse(JSON.stringify(c)), id: uid(), a: ends(c.a), b: ends(c.b) }));
    S.doc.items.push(...items);
    S.doc.connectors.push(...conns);
    S.sel = new Set([...items.map((i) => i.id), ...conns.map((c) => c.id)]);
  }
  function clipOfSel() {
    const items = selItems();
    const ids = new Set(items.map((i) => i.id));
    const ix = idx();
    // Connectors between copied shapes come along; loose ends keep where they are drawn.
    const conns = S.doc.connectors
      .filter((c) => S.sel.has(c.id) || (ids.has(c.a.id) && ids.has(c.b.id)))
      .map((c) => {
        const [a, b] = connEnds(c, ix);
        return { ...c, a: c.a.id && ids.has(c.a.id) ? c.a : { x: a.x, y: a.y }, b: c.b.id && ids.has(c.b.id) ? c.b : { x: b.x, y: b.y } };
      });
    return JSON.parse(JSON.stringify({ items, connectors: conns }));
  }
  function duplicate() {
    if (!S.sel.size) return;
    const clip = clipOfSel();
    act(() => cloneInto(clip, 20, 20));
  }
  function copy() {
    if (!S.sel.size) return;
    CLIP = clipOfSel();
    CLIP.n = 0;
  }
  function cut() {
    if (!S.sel.size) return;
    copy();
    deleteSel();
  }
  function paste() {
    if (!CLIP || (!CLIP.items.length && !CLIP.connectors.length)) return;
    CLIP.n = (CLIP.n || 0) + 1;
    act(() => cloneInto(CLIP, 24 * CLIP.n, 24 * CLIP.n));
  }
  function selectAll() {
    S.sel = new Set([...S.doc.items.map((i) => i.id), ...S.doc.connectors.map((c) => c.id)]);
    bump();
  }
  function moveToBack(ids) {
    const set = new Set(ids);
    S.doc.items = [...S.doc.items.filter((i) => set.has(i.id)), ...S.doc.items.filter((i) => !set.has(i.id))];
  }
  function reorder(where) {
    if (!S.sel.size) return;
    act(() => {
      const list = S.doc.items;
      const sel = (i) => S.sel.has(list[i].id);
      if (where === 'front') S.doc.items = [...list.filter((i) => !S.sel.has(i.id)), ...list.filter((i) => S.sel.has(i.id))];
      else if (where === 'back') moveToBack([...S.sel]);
      else if (where === 'forward') {
        for (let i = list.length - 2; i >= 0; i--) if (sel(i) && !sel(i + 1)) [list[i], list[i + 1]] = [list[i + 1], list[i]];
      } else {
        for (let i = 1; i < list.length; i++) if (sel(i) && !sel(i - 1)) [list[i], list[i - 1]] = [list[i - 1], list[i]];
      }
    });
  }
  function nudge(dx, dy) {
    act(() => {
      for (const it of selItems()) {
        it.x += dx;
        it.y += dy;
      }
      for (const c of selConns()) {
        if (!c.a.id) c.a = { x: c.a.x + dx, y: c.a.y + dy };
        if (!c.b.id) c.b = { x: c.b.x + dx, y: c.b.y + dy };
      }
    });
  }
  function setStyle(key, value) {
    S.style = { ...S.style, [key]: value };
    if (key === 'fill' && PIGMENTS.includes(value)) S.noteColor = value;
    if (!S.sel.size) return bump();
    act(() => {
      for (const it of selItems()) {
        if (key === 'fill' && it.type === 'note' && !PIGMENTS.includes(value)) continue;
        it.style = { ...it.style, [key]: value };
        fitText(it, pal);
      }
      for (const c of selConns()) if (key !== 'fill' && key !== 'align') c.style = { ...c.style, [key]: value };
    });
  }
  function align(how) {
    const items = selItems();
    if (items.length < 2) return;
    const b = bboxOf(items);
    act(() => {
      for (const it of items) {
        if (how === 'left') it.x = b.x;
        if (how === 'right') it.x = b.x + b.w - it.w;
        if (how === 'center') it.x = b.x + b.w / 2 - it.w / 2;
        if (how === 'top') it.y = b.y;
        if (how === 'bottom') it.y = b.y + b.h - it.h;
        if (how === 'middle') it.y = b.y + b.h / 2 - it.h / 2;
      }
    });
  }
  function distribute(axis) {
    const items = selItems();
    if (items.length < 3) return;
    const X = axis === 'h' ? 'x' : 'y', W = axis === 'h' ? 'w' : 'h';
    const sorted = [...items].sort((a, b) => a[X] - b[X]);
    const first = sorted[0], last = sorted[sorted.length - 1];
    const span = last[X] + last[W] - first[X];
    const gap = (span - sorted.reduce((s, it) => s + it[W], 0)) / (sorted.length - 1);
    act(() => {
      let pos = first[X];
      for (const it of sorted) {
        it[X] = pos;
        pos += it[W] + gap;
      }
    });
  }
  function toggleGrid() {
    view().grid = !view().grid;
    changed();
  }

  // ---------- frames: presenting ----------
  const frames = () => S.doc.items.filter((i) => i.type === 'frame');
  function present(i = 0) {
    const list = frames();
    if (!list.length) return toast('Draw a frame first (F), then present the frames one by one.');
    if (S.edit) commitEdit();
    if (!S.present) S.present = { view: { ...view() } };
    S.present.i = clamp(i, 0, list.length - 1);
    S.sel = new Set();
    const f = list[S.present.i];
    fitBox({ x: f.x - 12, y: f.y - 36, w: f.w + 24, h: f.h + 48 }, 4);
    rootRef.current?.focus({ preventScroll: true });
  }
  function endPresent() {
    if (!S.present) return;
    Object.assign(view(), S.present.view);
    S.present = null;
    changed();
  }

  // ---------- export ----------
  async function doExport(kind) {
    if (!S.doc) return;
    if (S.edit) commitEdit();
    const name = baseName(S.path).replace(/\.tavola$/, '') || 'board';
    try {
      if (kind === 'svg') {
        const { svg } = await exportSvg(S.doc, pal);
        download(new Blob([svg], { type: 'image/svg+xml' }), name + '.svg');
      } else download(await exportPng(S.doc, pal), name + '.png');
      toast(`Exported “${name}.${kind}” to your downloads.`, { kind: 'success' });
    } catch (err) {
      toast(`The export failed: ${err.message}`, { kind: 'error' });
    }
  }

  // ---------- keys ----------
  function onKeyDown(e) {
    if (!S.doc) return;
    const tag = e.target.tagName;
    if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT' || e.target.isContentEditable) return;
    // Buttons, swatches and segmented controls keep their own Enter, Space and arrow keys.
    if (e.target.closest?.('.tv-panel, .tv-bar, .tv-mini, .tv-present') && /^(Enter| |Arrow|Home|End|Delete|Backspace)/.test(e.key)) return;
    const k = e.key.toLowerCase();
    const mod = e.ctrlKey || e.metaKey;
    if (S.present) {
      if (k === 'escape') endPresent();
      else if (k === 'arrowright' || k === ' ' || k === 'pagedown' || k === 'enter') present(S.present.i + 1);
      else if (k === 'arrowleft' || k === 'pageup' || k === 'backspace') present(S.present.i - 1);
      else return;
      e.preventDefault();
      return;
    }
    if (k === ' ' && !mod) {
      e.preventDefault();
      if (!S.space) {
        S.space = true;
        bump();
      }
      return;
    }
    let done = true;
    if (mod && k === 'z' && !e.shiftKey) undo();
    else if ((mod && k === 'z' && e.shiftKey) || (mod && k === 'y')) redo();
    else if (mod && k === 'd') duplicate();
    else if (mod && k === 'c') copy();
    else if (mod && k === 'x') cut();
    else if (mod && k === 'v') paste();
    else if (mod && k === 'a') selectAll();
    else if (mod && (e.key === ']' || e.code === 'BracketRight')) reorder(e.shiftKey ? 'front' : 'forward');
    else if (mod && (e.key === '[' || e.code === 'BracketLeft')) reorder(e.shiftKey ? 'back' : 'backward');
    else if (mod && (k === '=' || k === '+')) zoomBy(1.25);
    else if (mod && k === '-') zoomBy(0.8);
    else if (mod && k === '0') fit();
    else if (mod) done = false;
    else if (e.altKey) done = false;
    else if (k === 'delete' || k === 'backspace') deleteSel();
    else if (k === 'escape') {
      if (S.drag) {
        // Escape while drawing or dragging puts the board back as it was before the drag.
        const d0 = S.drag;
        S.drag = null;
        S.hover = null;
        if (d0.before && d0.before !== snapshot()) restore(d0.before);
      } else if (S.sel.size) S.sel = new Set();
      else S.tool = 'select';
      bump();
    } else if (k === 'enter' && S.sel.size === 1) startEdit([...S.sel][0]);
    else if (k === '+' || k === '=') zoomBy(1.25);
    else if (k === '-' || k === '_') zoomBy(0.8);
    else if (k === '0' || e.code === 'Digit0') fit();
    else if (k === '1' && e.shiftKey === false) zoomTo(1);
    else if (k === 'g') toggleGrid();
    else if (k.startsWith('arrow') && S.sel.size) {
      const n = e.shiftKey ? 10 : 1;
      nudge(k === 'arrowleft' ? -n : k === 'arrowright' ? n : 0, k === 'arrowup' ? -n : k === 'arrowdown' ? n : 0);
    } else {
      const t = TOOLS.find((x) => x.key === k);
      if (t && !e.shiftKey) setTool(t.id);
      else done = false;
    }
    if (done) e.preventDefault();
  }
  function onKeyUp(e) {
    if (e.key === ' ' && S.space) {
      S.space = false;
      bump();
    }
  }

  // ---------- context menu ----------
  function onContextMenu(e) {
    if (!S.doc || S.present) return;
    e.preventDefault();
    if (S.edit) commitEdit();
    const hitId = e.target.closest?.('[data-hit]')?.getAttribute('data-hit');
    if (hitId && !S.sel.has(hitId)) S.sel = new Set([hitId]);
    bump();
    const one = S.sel.size === 1 ? [...S.sel][0] : null;
    const canEdit = one && (S.doc.connectors.some((c) => c.id === one) || TEXTY.has(S.doc.items.find((i) => i.id === one)?.type));
    const items = hitId
      ? [
          canEdit && { label: 'Edit text', shortcut: 'Enter', onClick: () => startEdit(one) },
          { label: 'Duplicate', shortcut: 'Ctrl+D', onClick: duplicate },
          { label: 'Copy', shortcut: 'Ctrl+C', onClick: copy },
          { label: 'Cut', shortcut: 'Ctrl+X', onClick: cut },
          '-',
          { label: 'Bring forward', shortcut: 'Ctrl+]', onClick: () => reorder('forward') },
          { label: 'Send backward', shortcut: 'Ctrl+[', onClick: () => reorder('backward') },
          { label: 'Bring to front', shortcut: 'Ctrl+Shift+]', onClick: () => reorder('front') },
          { label: 'Send to back', shortcut: 'Ctrl+Shift+[', onClick: () => reorder('back') },
          '-',
          { label: 'Delete', shortcut: 'Del', danger: true, onClick: deleteSel },
        ]
      : [
          { label: 'Paste', shortcut: 'Ctrl+V', disabled: !CLIP, onClick: paste },
          { label: 'Select all', shortcut: 'Ctrl+A', onClick: selectAll },
          '-',
          { label: 'Zoom to fit', shortcut: '0', onClick: fit },
          { label: 'Dot grid and snapping', checked: !!view().grid, onClick: toggleGrid },
        ];
    showContextMenu(e, items);
  }

  // ---------- minimap ----------
  const miniRef = useRef();
  function miniGeom() {
    const v = view();
    const vb = { x: v.x, y: v.y, w: S.size.w / v.zoom, h: S.size.h / v.zoom };
    const cb = contentBox(S.doc, idx());
    const all = bboxOf(cb ? [cb, vb] : [vb]);
    const W = 180, H = 120, pad = 8;
    const k = Math.min((W - pad * 2) / Math.max(all.w, 1), (H - pad * 2) / Math.max(all.h, 1));
    const ox = pad + (W - pad * 2 - all.w * k) / 2 - all.x * k, oy = pad + (H - pad * 2 - all.h * k) / 2 - all.y * k;
    return { W, H, k, ox, oy, vb };
  }
  function miniMove(e, g) {
    const r = miniRef.current.getBoundingClientRect();
    const wx = (e.clientX - r.left - g.ox) / g.k, wy = (e.clientY - r.top - g.oy) / g.k;
    const v = view();
    v.x = wx - S.size.w / 2 / v.zoom;
    v.y = wy - S.size.h / 2 / v.zoom;
    bump();
  }
  function onMiniDown(e) {
    e.preventDefault();
    e.stopPropagation();
    const g = miniGeom();
    S.mini = g;
    miniRef.current.setPointerCapture(e.pointerId);
    miniMove(e, g);
  }

  // ---------- render ----------
  if (!pal) return html`<div class="tv" ref=${rootRef}></div>`;
  if (!S.doc) {
    return html`<div class="tv tv--start" ref=${rootRef}>
      ${loading
        ? html`<div class="tv-center"><${Spinner} label="Opening the board" /></div>`
        : html`<div class="tv-start">
            ${loadError && html`<p class="tv-error" role="alert">${loadError}</p>`}
            <${EmptyState} icon="sticky" title="No board open" text="A board is an endless table for notes, shapes and arrows." action=${{ label: 'New board', onClick: newBoard }} />
            <div class="tv-start__more"><${Button} icon="folder" onClick=${openDialog}>Open a board…<//></div>
            ${boards && boards.length > 0 &&
            html`<div class="tv-start__list">
              <h3 class="tv-start__head">Boards in Documents</h3>
              <ul>${boards.slice(0, 8).map((b) => html`<li key=${b.path}><button type="button" class="tv-start__item" onClick=${() => openBoard(b.path)}>${b.name.replace(/\.tavola$/, '')}</button></li>`)}</ul>
            </div>`}
          </div>`}
    </div>`;
  }

  const v = doc.view;
  const z = v.zoom;
  const ix = new Map(doc.items.map((i) => [i.id, i]));
  const sItems = doc.items.filter((i) => S.sel.has(i.id));
  const sConns = doc.connectors.filter((c) => S.sel.has(c.id));
  const sb = sItems.length && !S.drag?.kind?.match(/^(create|pen)$/) ? bboxOf(sItems) : null;
  const d = S.drag;
  const editing = S.edit?.id;
  const cursor = S.drag?.kind === 'pan' ? 'grabbing' : S.space || S.tool === 'hand' ? 'grab' : S.tool === 'select' ? 'default' : S.tool === 'text' ? 'text' : 'crosshair';
  const gridStep = GRID * z < 10 ? GRID * 5 * z : GRID * z;
  const gid = `tvgrid-${win.id}`;
  const handles = sb && !S.readOnly && !S.present && !(sItems.length === 1 && sItems[0].type === 'pen' && false)
    ? [['nw', sb.x, sb.y], ['n', sb.x + sb.w / 2, sb.y], ['ne', sb.x + sb.w, sb.y], ['e', sb.x + sb.w, sb.y + sb.h / 2], ['se', sb.x + sb.w, sb.y + sb.h], ['s', sb.x + sb.w / 2, sb.y + sb.h], ['sw', sb.x, sb.y + sb.h], ['w', sb.x, sb.y + sb.h / 2]]
    : [];
  const hs = 8 / z;

  // The editor over the item being edited.
  let editor = null;
  if (S.edit) {
    const it = ix.get(S.edit.id);
    const c = !it && doc.connectors.find((x) => x.id === S.edit.id);
    if (it) {
      const tb = textBox(it, pal);
      const style = {
        left: `${(tb.x - v.x) * z}px`, top: `${(tb.y - v.y) * z}px`, width: `${tb.w * z + 2}px`, height: `${Math.max(1, tb.lines.length) * tb.lh * z + 2}px`,
        fontSize: `${tb.size * z}px`, lineHeight: `${tb.lh * z}px`, textAlign: it.type === 'frame' ? 'left' : tb.align, fontFamily: tb.family,
        color: it.type === 'text' ? (PIGMENTS.includes(it.style.stroke) ? pal[it.style.stroke] : pal.ink) : it.type === 'frame' ? pal.ink2 : pal.ink,
      };
      editor = html`<textarea ref=${editRef} class="tv-editor" aria-label=${it.type === 'frame' ? 'Frame title' : 'Text'} spellcheck="true" value=${it.text} style=${style} onInput=${onEditInput} onKeyDown=${onEditKey} onBlur=${commitEdit}></textarea>`;
    } else if (c) {
      const [a, b] = connEnds(c, ix);
      const size = Number(c.style.size) || 14;
      const lines = Math.max(1, String(c.label || '').split('\n').length);
      const w = 200;
      const style = { left: `${((a.x + b.x) / 2 - w / 2 - v.x) * z}px`, top: `${((a.y + b.y) / 2 - (lines * size * 1.3) / 2 - v.y) * z}px`, width: `${w * z}px`, height: `${lines * Math.round(size * 1.3) * z + 4}px`, fontSize: `${size * z}px`, lineHeight: `${Math.round(size * 1.3) * z}px`, textAlign: 'center', fontFamily: pal.ui, color: pal.ink, background: pal.surface };
      editor = html`<textarea ref=${editRef} class="tv-editor tv-editor--label" aria-label="Label" value=${c.label} style=${style} onInput=${onEditInput} onKeyDown=${onEditKey} onBlur=${commitEdit}></textarea>`;
    }
  }

  // Style panel for the selection (or the defaults of the current drawing tool).
  const types = new Set([...sItems.map((i) => i.type), ...sConns.map(() => 'conn')]);
  const toolType = S.tool === 'line' || S.tool === 'arrow' ? 'conn' : S.tool;
  if (!types.size && !['select', 'hand', 'image'].includes(S.tool)) types.add(toolType);
  const first = sItems[0] || sConns[0];
  const cur = first ? first.style : { ...S.style, fill: S.tool === 'note' ? S.noteColor : S.style.fill };
  const has = (...t) => t.some((x) => types.has(x));
  const showPanel = types.size > 0 && !S.present && !S.readOnly;
  const strokeOpts = [{ value: 'ink', label: 'Ink', color: pal.ink }, ...PIGMENTS];
  const fillOpts = [{ value: 'none', label: 'No fill', color: 'transparent' }, { value: 'paper', label: 'Paper', color: pal.surface }, ...PIGMENTS];
  const panel = showPanel &&
    html`<div class="tv-panel" role="region" aria-label="Style" onPointerDown=${(e) => e.stopPropagation()}>
      ${has('rect', 'ellipse', 'diamond', 'pen', 'conn', 'text') && html`<div class="tv-panel__row"><span class="tv-panel__label">${has('text') && !has('rect', 'ellipse', 'diamond', 'pen', 'conn') ? 'Text colour' : 'Stroke'}</span><${ColorSwatches} label="Stroke colour" options=${strokeOpts} value=${cur.stroke} onChange=${(x) => setStyle('stroke', x)} /></div>`}
      ${has('rect', 'ellipse', 'diamond') && html`<div class="tv-panel__row"><span class="tv-panel__label">Fill</span><${ColorSwatches} label="Fill colour" options=${fillOpts} value=${cur.fill} onChange=${(x) => setStyle('fill', x)} /></div>`}
      ${has('note') && !has('rect', 'ellipse', 'diamond') && html`<div class="tv-panel__row"><span class="tv-panel__label">Colour</span><${ColorSwatches} label="Note colour" value=${PIGMENTS.includes(cur.fill) ? cur.fill : S.noteColor} onChange=${(x) => setStyle('fill', x)} /></div>`}
      ${has('rect', 'ellipse', 'diamond', 'pen', 'conn') && html`<div class="tv-panel__row"><span class="tv-panel__label">Width</span><${Segmented} size="s" label="Stroke width" value=${Number(cur.width)} onChange=${(x) => setStyle('width', x)} options=${[{ value: 1, label: 'Fine' }, { value: 2, label: 'Thin' }, { value: 4, label: 'Bold' }, { value: 6, label: 'Heavy' }]} /></div>`}
      ${has('rect', 'ellipse', 'diamond', 'pen', 'conn') && html`<div class="tv-panel__row"><span class="tv-panel__label">Dash</span><${Segmented} size="s" label="Dash" value=${cur.dash} onChange=${(x) => setStyle('dash', x)} options=${[{ value: 'solid', label: 'Solid' }, { value: 'dashed', label: 'Dashed' }, { value: 'dotted', label: 'Dotted' }]} /></div>`}
      ${has('rect', 'ellipse', 'diamond', 'note', 'text', 'conn', 'frame') && html`<div class="tv-panel__row"><span class="tv-panel__label">Text size</span><${Segmented} size="s" label="Font size" value=${Number(cur.size)} onChange=${(x) => setStyle('size', x)} options=${[{ value: 14, label: 'S' }, { value: 18, label: 'M' }, { value: 24, label: 'L' }, { value: 36, label: 'XL' }]} /></div>`}
      ${has('rect', 'ellipse', 'diamond', 'note', 'text') && html`<div class="tv-panel__row"><span class="tv-panel__label">Align</span><div class="tv-panel__btns">
        <${IconButton} icon="align-left" label="Align text left" pressed=${cur.align === 'left'} onClick=${() => setStyle('align', 'left')} />
        <${IconButton} icon="align-center" label="Centre text" pressed=${cur.align === 'center'} onClick=${() => setStyle('align', 'center')} />
        <${IconButton} icon="align-right" label="Align text right" pressed=${cur.align === 'right'} onClick=${() => setStyle('align', 'right')} />
      </div></div>`}
      ${S.sel.size > 0 && html`<div class="tv-panel__row"><span class="tv-panel__label">Layer</span><div class="tv-panel__btns">
        <${Button} size="s" variant="quiet" onClick=${() => reorder('forward')} title="Bring forward (Ctrl+])">Forward<//>
        <${Button} size="s" variant="quiet" onClick=${() => reorder('backward')} title="Send backward (Ctrl+[)">Back<//>
        <${IconButton} icon="copy" label="Duplicate (Ctrl+D)" onClick=${duplicate} />
        <${IconButton} icon="trash" label="Delete (Del)" onClick=${deleteSel} />
      </div></div>`}
      ${sItems.length >= 2 && html`<div class="tv-panel__row"><span class="tv-panel__label">Arrange</span><div class="tv-panel__btns tv-panel__btns--wrap">
        <${Button} size="s" variant="quiet" onClick=${() => align('left')}>Left<//>
        <${Button} size="s" variant="quiet" onClick=${() => align('center')}>Centre<//>
        <${Button} size="s" variant="quiet" onClick=${() => align('right')}>Right<//>
        <${Button} size="s" variant="quiet" onClick=${() => align('top')}>Top<//>
        <${Button} size="s" variant="quiet" onClick=${() => align('middle')}>Middle<//>
        <${Button} size="s" variant="quiet" onClick=${() => align('bottom')}>Bottom<//>
        ${sItems.length >= 3 && html`<${Button} size="s" variant="quiet" onClick=${() => distribute('h')}>Space across<//><${Button} size="s" variant="quiet" onClick=${() => distribute('v')}>Space down<//>`}
      </div></div>`}
    </div>`;

  const mg = miniGeom();
  const saveLabel = { saved: 'Saved', saving: 'Saving…', error: 'Not saved', conflict: 'Not saved' }[status.state];
  const fl = frames();

  return html`<div class="tv" ref=${rootRef} tabindex="-1" onKeyDown=${onKeyDown} onKeyUp=${onKeyUp} onBlur=${(e) => { if (!rootRef.current?.contains(e.relatedTarget)) S.space = false; }}>
    ${!S.present && html`<div class="tv-bar" role="toolbar" aria-label="Board tools">
      <${MenuButton} label="Board" size="s" variant="quiet" items=${() => [
        { label: 'New board…', onClick: newBoard },
        { label: 'Open board…', onClick: openDialog },
        '-',
        { label: 'Export as PNG', onClick: () => doExport('png') },
        { label: 'Export as SVG', onClick: () => doExport('svg') },
        '-',
        { label: 'Present frames', disabled: !fl.length, onClick: () => present(0) },
      ]} />
      <span class="tv-sep"></span>
      <div class="tv-tools" role="group" aria-label="Tools">
        ${TOOLS.map((t) => html`<${IconButton} key=${t.id} icon=${t.icon} class=${t.cls} label=${`${t.label} (${t.key.toUpperCase()})`} pressed=${S.tool === t.id} disabled=${S.readOnly && t.id !== 'select' && t.id !== 'hand'} onClick=${() => setTool(t.id)} />`)}
      </div>
      <span class="tv-sep"></span>
      <${IconButton} icon="undo" label="Undo (Ctrl+Z)" disabled=${!S.past.length} onClick=${undo} />
      <${IconButton} icon="redo" label="Redo (Ctrl+Shift+Z)" disabled=${!S.future.length} onClick=${redo} />
      <span class="tv-sep"></span>
      <${IconButton} icon="grid" label="Dot grid and snapping (G)" pressed=${!!v.grid} onClick=${toggleGrid} />
      <${MenuButton} label=${`${Math.round(z * 100)}%`} size="s" variant="quiet" class="tv-zoom" aria-label="Zoom" items=${() => [
        { label: 'Zoom in', shortcut: '+', onClick: () => zoomBy(1.25) },
        { label: 'Zoom out', shortcut: '−', onClick: () => zoomBy(0.8) },
        { label: 'Zoom to fit', shortcut: '0', onClick: fit },
        '-',
        { label: '50%', onClick: () => zoomTo(0.5) },
        { label: '100%', shortcut: '1', onClick: () => zoomTo(1) },
        { label: '200%', onClick: () => zoomTo(2) },
      ]} />
      ${fl.length > 0 && html`<${Button} size="s" variant="quiet" icon="presentation" onClick=${() => present(0)}>Present<//>`}
      <span class="tv-spacer"></span>
      <span class=${`tv-status tv-status--${status.state}`} role="status" title=${status.message}>${S.readOnly ? 'Read only' : saveLabel}</span>
    </div>`}
    ${external === 'conflict' && html`<div class="tv-banner" role="alert">
      <span>This board was changed somewhere else. Your latest changes are not saved yet.</span>
      <${Button} size="s" onClick=${() => reloadTheirs(false)}>Load the other version<//>
      <${Button} size="s" variant="primary" onClick=${keepMine}>Keep mine<//>
    </div>`}
    ${external === 'gone' && html`<div class="tv-banner" role="alert"><span>This board was moved to the Trash. Restore it from Cabinet to keep working on it.</span></div>`}
    ${loadError && S.readOnly && html`<div class="tv-banner" role="alert"><span>${loadError}</span></div>`}
    <div class="tv-stage">
      <svg ref=${svgRef} class="tv-svg" style=${{ cursor, background: pal.surface }} role="application" aria-label="Board"
        onPointerDown=${onPointerDown} onPointerMove=${onPointerMove} onPointerUp=${onPointerUp} onPointerCancel=${onPointerUp}
        onDblClick=${onDblClick} onContextMenu=${onContextMenu} onAuxClick=${(e) => e.button === 1 && e.preventDefault()}>
        ${v.grid && !S.present && html`<defs><pattern id=${gid} width=${gridStep} height=${gridStep} patternUnits="userSpaceOnUse" x=${-((v.x * z) % gridStep)} y=${-((v.y * z) % gridStep)}>
          <circle cx=${gridStep / 2} cy=${gridStep / 2} r="1.1" fill=${pal.lineStrong} /></pattern></defs>
          <rect x="0" y="0" width="100%" height="100%" fill=${`url(#${gid})`} pointer-events="none" />`}
        <g transform=${`scale(${z}) translate(${-v.x} ${-v.y})`}>
          ${boardNodes(doc, pal, ix, { live: true, zoom: z, editing })}
          ${d?.kind === 'pen' && html`<polyline points=${d.pts.map((q) => q.join(',')).join(' ')} fill="none" stroke=${PIGMENTS.includes(S.style.stroke) ? pal[S.style.stroke] : pal.ink} stroke-width=${S.style.width} stroke-linecap="round" stroke-linejoin="round" />`}
          ${S.hover && ix.get(S.hover) && html`<rect x=${ix.get(S.hover).x - 4 / z} y=${ix.get(S.hover).y - 4 / z} width=${ix.get(S.hover).w + 8 / z} height=${ix.get(S.hover).h + 8 / z} fill="none" stroke=${pal.accent} stroke-width=${2 / z} rx=${4 / z} pointer-events="none" />`}
          ${!S.present && sItems.map((it) => html`<rect key=${'s' + it.id} class="tv-selbox" x=${it.x - 3 / z} y=${it.y - 3 / z} width=${it.w + 6 / z} height=${it.h + 6 / z} fill="none" stroke=${pal.accent} stroke-width=${1.5 / z} stroke-dasharray=${sItems.length > 1 ? `${4 / z} ${3 / z}` : undefined} pointer-events="none" />`)}
          ${!S.present && sConns.map((c) => {
            const [a, b] = connEnds(c, ix);
            return html`<g key=${'s' + c.id}>
              <line x1=${a.x} y1=${a.y} x2=${b.x} y2=${b.y} stroke=${pal.accent} stroke-width=${(Number(c.style.width) + 4) / z} stroke-opacity="0.35" pointer-events="none" />
              ${sConns.length === 1 && !S.readOnly && [['a', a], ['b', b]].map(([w, q]) => html`<circle key=${w} class="tv-end" data-end=${w} data-conn=${c.id} cx=${q.x} cy=${q.y} r=${6 / z} fill=${pal.surface} stroke=${pal.accent} stroke-width=${2 / z} />`)}
            </g>`;
          })}
          ${sb && sItems.length > 1 && html`<rect x=${sb.x - 6 / z} y=${sb.y - 6 / z} width=${sb.w + 12 / z} height=${sb.h + 12 / z} fill="none" stroke=${pal.accent} stroke-width=${1 / z} pointer-events="none" />`}
          ${!S.present && !editing && handles.map(([h, x, y]) => html`<rect key=${h} class=${`tv-handle tv-handle--${h}`} data-handle=${h} x=${x - hs / 2} y=${y - hs / 2} width=${hs} height=${hs} rx=${1.5 / z} fill=${pal.surface} stroke=${pal.accent} stroke-width=${1.5 / z} />`)}
          ${d?.kind === 'marquee' && html`<rect x=${Math.min(d.start.x, d.cur.x)} y=${Math.min(d.start.y, d.cur.y)} width=${Math.abs(d.cur.x - d.start.x)} height=${Math.abs(d.cur.y - d.start.y)} fill=${mix(pal.accent, pal.surface, 0.1)} fill-opacity="0.6" stroke=${pal.accent} stroke-width=${1 / z} pointer-events="none" />`}
        </g>
      </svg>
      ${editor}
      ${panel}
      ${!doc.items.length && !doc.connectors.length && !S.drag && html`<p class="tv-hint">Press N for a sticky note, R for a rectangle, A to draw an arrow from one shape to another. Space-drag or the wheel moves the table; Ctrl+wheel zooms.</p>`}
      ${!S.present && html`<div class="tv-mini" aria-label="Minimap: drag to move around the board" role="img">
        <svg ref=${miniRef} width=${mg.W} height=${mg.H} onPointerDown=${onMiniDown} onPointerMove=${(e) => S.mini && miniMove(e, S.mini)} onPointerUp=${() => { S.mini = null; saveSoon(); }}>
          ${doc.items.map((it) => html`<rect key=${it.id} x=${mg.ox + it.x * mg.k} y=${mg.oy + it.y * mg.k} width=${Math.max(1.5, it.w * mg.k)} height=${Math.max(1.5, it.h * mg.k)} fill=${it.type === 'note' ? mix(pal[PIGMENTS.includes(it.style.fill) ? it.style.fill : 'ochre'], pal.surface, 0.6) : it.type === 'frame' ? 'none' : pal.ink3} stroke=${it.type === 'frame' ? pal.ink3 : 'none'} stroke-width="0.8" opacity="0.8" />`)}
          <rect class="tv-mini__view" x=${mg.ox + mg.vb.x * mg.k} y=${mg.oy + mg.vb.y * mg.k} width=${mg.vb.w * mg.k} height=${mg.vb.h * mg.k} fill=${mix(pal.accent, pal.surface, 0.12)} fill-opacity="0.5" stroke=${pal.accent} stroke-width="1.5" />
        </svg>
      </div>`}
      ${S.present && html`<div class="tv-present" role="toolbar" aria-label="Presenting frames">
        <${IconButton} icon="chevron-left" label="Previous frame (Left)" disabled=${S.present.i <= 0} onClick=${() => present(S.present.i - 1)} />
        <span class="tv-present__label">${S.present.i + 1} of ${fl.length}${fl[S.present.i]?.text ? ` · ${fl[S.present.i].text}` : ''}</span>
        <${IconButton} icon="chevron-right" label="Next frame (Right)" disabled=${S.present.i >= fl.length - 1} onClick=${() => present(S.present.i + 1)} />
        <${Button} size="s" onClick=${endPresent}>Done (Esc)<//>
      </div>`}
    </div>
  </div>`;
}
