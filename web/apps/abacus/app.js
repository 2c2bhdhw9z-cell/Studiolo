// Abacus: the Studiolo spreadsheet. A workbook is a .abacus file (JSON); .csv files open as one sheet.
import { html, useEffect, useLayoutEffect, useMemo, useRef, useState } from '/os/lib.js';
import { api, clientId } from '/os/api.js';
import { Button, MenuButton, Select, showContextMenu, prompt, confirm, toast, PIGMENTS } from '/ui/index.js';
import * as E from './engine.js';

const MIN_COLS = 52;
const MIN_ROWS = 500;
const DEF_W = 96;
const DEF_H = 24;
const HEAD_W = 46;
const HEAD_H = 24;
const PIGMENT_LABEL = { lapis: 'Lapis', vermilion: 'Vermilion', verdigris: 'Verdigris', ochre: 'Ochre', malachite: 'Malachite', murex: 'Murex' };
const FORMATS = [
  { value: 'general', label: 'General' },
  { value: 'number', label: 'Number 0.00' },
  { value: 'currency', label: 'Currency' },
  { value: 'percent', label: 'Percent' },
  { value: 'date', label: 'Date' },
];
const LOCALE = (typeof navigator !== 'undefined' && navigator.language) || 'en-US';
const enc = encodeURIComponent;
const isFormula = (v) => typeof v === 'string' && v.startsWith('=');
const baseName = (p) => String(p || '').split('/').pop();

export function emptySheet(name) {
  return { name, cells: {}, colWidths: {}, rowHeights: {}, charts: [] };
}
export function emptyWorkbook() {
  return { app: 'abacus', version: 1, sheets: [emptySheet('Sheet1')], active: 0, freezeTop: false };
}
function normalize(wb) {
  const out = wb && typeof wb === 'object' ? wb : {};
  if (!Array.isArray(out.sheets) || !out.sheets.length) out.sheets = [emptySheet('Sheet1')];
  out.sheets = out.sheets.map((s, i) => ({
    name: String(s?.name || `Sheet${i + 1}`),
    cells: s?.cells && typeof s.cells === 'object' ? s.cells : {},
    colWidths: s?.colWidths || {},
    rowHeights: s?.rowHeights || {},
    charts: Array.isArray(s?.charts) ? s.charts : [],
  }));
  out.app = 'abacus';
  out.version = 1;
  out.active = Math.min(Math.max(0, Number(out.active) || 0), out.sheets.length - 1);
  return out;
}
function sheetFromRows(name, rows) {
  const sh = emptySheet(name);
  rows.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v !== '' && c < 702) sh.cells[E.cellId(c, r)] = { v };
    }),
  );
  return sh;
}
function uniqueSheetName(wb, base) {
  const taken = new Set(wb.sheets.map((s) => s.name.toLowerCase()));
  let name = base;
  for (let k = 2; taken.has(name.toLowerCase()); k++) name = `${base} ${k}`;
  return name;
}
function bounds(sheet) {
  let mc = -1;
  let mr = -1;
  for (const id of Object.keys(sheet.cells)) {
    const p = E.parseCellId(id);
    if (p) {
      if (p.c > mc) mc = p.c;
      if (p.r > mr) mr = p.r;
    }
  }
  return { mc, mr };
}
function offsets(n, sizes, def) {
  const xs = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) xs[i + 1] = xs[i] + (sizes[i] ?? def);
  return xs;
}
function indexAt(xs, x) {
  let lo = 0;
  let hi = xs.length - 2;
  if (x <= 0) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (xs[mid] <= x) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}
const norm = (s) => ({ c1: Math.min(s.ac, s.fc), r1: Math.min(s.ar, s.fr), c2: Math.max(s.ac, s.fc), r2: Math.max(s.ar, s.fr) });
function useTheme() {
  const get = () => document.documentElement.dataset.theme || 'day';
  const [theme, setTheme] = useState(get);
  useEffect(() => {
    const mo = new MutationObserver(() => setTheme(get()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  return theme;
}

export default function Abacus({ win, os, args }) {
  const path = args?.path || null;
  if (!path) return html`<${StartScreen} os=${os} win=${win} />`;
  return html`<${Workbook} os=${os} win=${win} path=${path} />`;
}

// ---------- start screen (no file yet) ----------
async function createWorkbook(os) {
  const name = await prompt({
    title: 'New workbook',
    label: 'Name',
    value: 'Untitled',
    validate: (s) => (!s.trim() ? 'A workbook needs a name.' : /[/\\]/.test(s) ? 'A name cannot contain / or \\.' : null),
  });
  if (name === null) return null;
  const file = name.trim().replace(/\.abacus$/i, '') + '.abacus';
  const target = `/Documents/${file}`;
  let exists = false;
  try {
    await api.get(`/api/fs/stat?path=${enc(target)}`);
    exists = true;
  } catch (e) {
    if (e.status !== 404) throw e;
  }
  if (exists && !(await confirm({ title: `Replace “${file}”?`, message: 'A workbook with this name is already in Documents.', confirmLabel: 'Replace', danger: true }))) return null;
  try {
    await api.post('/api/fs/mkdir', { path: '/Documents', parents: true });
  } catch {
    /* already there */
  }
  await api.put(`/api/fs/write?path=${enc(target)}&overwrite=1`, JSON.stringify(emptyWorkbook()));
  os.openFile(target);
  return target;
}

function StartScreen({ os, win }) {
  const [files, setFiles] = useState(null);
  useEffect(() => win.setTitle('Abacus'), []);
  const load = () =>
    api
      .get('/api/fs/list?path=/Documents')
      .then((r) => setFiles(r.entries.filter((e) => e.type === 'file' && /\.(abacus|csv)$/i.test(e.name))))
      .catch(() => setFiles([]));
  useEffect(() => {
    load();
    return os.events.on('fs.changed', load);
  }, []);
  async function create() {
    try {
      if (await createWorkbook(os)) win.close();
    } catch (e) {
      toast(`Could not create the workbook: ${e.message}`, { kind: 'error' });
    }
  }
  function open(p) {
    os.openFile(p);
    win.close();
  }
  return html`<div class="abacus ab-start">
    <h2 class="ab-start__title">Abacus</h2>
    <p class="ab-start__text">Make a new workbook, or open one from Documents.</p>
    <div><${Button} variant="primary" onClick=${create}>New workbook<//></div>
    ${files === null
      ? html`<p class="ab-start__text">Looking in Documents…</p>`
      : files.length
        ? html`<ul class="ab-start__list" aria-label="Workbooks in Documents">
            ${files.map((f) => html`<li key=${f.path}><button class="ab-start__file" onClick=${() => open(f.path)}>${f.name}</button></li>`)}
          </ul>`
        : html`<p class="ab-start__text">There are no workbooks in Documents yet.</p>`}
  </div>`;
}

// ---------- the workbook ----------
function Workbook({ os, win, path }) {
  const isCsv = /\.csv$/i.test(path);
  const wbRef = useRef(null);
  const [rev, setRev] = useState(0);
  const bump = () => setRev((n) => n + 1);
  const undo = useRef([]);
  const redo = useRef([]);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [loadError, setLoadError] = useState('');
  const [saveState, setSaveState] = useState('saved'); // saved | saving | unsaved | error | conflict
  const [si, setSi] = useState(0);
  const [sel, setSel] = useState({ ac: 0, ar: 0, fc: 0, fr: 0 });
  const [edit, setEdit] = useState(null); // { value, mode: 'enter' | 'edit' }
  const [scroll, setScroll] = useState({ x: 0, y: 0, w: 800, h: 400 });
  const [fillDrag, setFillDrag] = useState(null);
  const [chartDrag, setChartDrag] = useState(null);
  const [activeChart, setActiveChart] = useState(null);
  const [find, setFind] = useState(null); // { q, r }
  const theme = useTheme();
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const barRef = useRef(null);
  const clip = useRef(null);
  const saver = useRef({ timer: null, inFlight: false, again: false, mtime: null, promise: null });
  const live = useRef({});

  useEffect(() => win.setTitle(baseName(path)), [path]);

  // ----- load -----
  async function load() {
    setStatus('loading');
    try {
      const st = await api.get(`/api/fs/stat?path=${enc(path)}`);
      const res = await api.request('GET', `/api/fs/read?path=${enc(path)}`, undefined, { raw: true });
      const text = await res.text();
      let wb;
      if (isCsv) {
        wb = emptyWorkbook();
        wb.sheets = [sheetFromRows(baseName(path).replace(/\.csv$/i, '').slice(0, 31) || 'Sheet1', E.parseDelimited(text))];
      } else {
        let parsed = {};
        if (text.trim()) {
          try {
            parsed = JSON.parse(text);
          } catch {
            throw new Error('This file is not a readable Abacus workbook.');
          }
        }
        wb = normalize(parsed);
      }
      wbRef.current = wb;
      clearTimeout(saver.current.timer);
      Object.assign(saver.current, { mtime: st.mtime, conflict: false, again: false, timer: null });
      undo.current = [];
      redo.current = [];
      setSi(wb.active || 0);
      setStatus('ready');
      setSaveState('saved');
      win.setDirty(false);
      bump();
    } catch (e) {
      setLoadError(e.status === 404 ? 'This file is no longer there. It may have been moved or deleted.' : e.message);
      setStatus('error');
    }
  }
  useEffect(() => {
    load();
  }, [path]);

  // ----- save -----
  function serialize() {
    const wb = wbRef.current;
    if (!isCsv) return JSON.stringify({ ...wb, active: live.current.si ?? 0 });
    const sh = wb.sheets[0];
    const { mc, mr } = bounds(sh);
    const calc = E.computeWorkbook(wb);
    const rows = [];
    for (let r = 0; r <= mr; r++) {
      const row = [];
      for (let c = 0; c <= mc; c++) {
        const raw = sh.cells[E.cellId(c, r)]?.v ?? '';
        const v = isFormula(raw) ? calc.valueAt(0, c, r) : null;
        row.push(isFormula(raw) ? (typeof v === 'number' ? E.numText(v) : E.formatValue(v, 'general', 'en-US')) : raw);
      }
      rows.push(row);
    }
    return E.toDelimited(rows) + (rows.length ? '\r\n' : '');
  }
  function scheduleSave() {
    const s = saver.current;
    // The title bar stays quiet while autosave works; it says "unsaved" only when a save failed.
    setSaveState((st) => (st === 'conflict' ? st : 'unsaved'));
    clearTimeout(s.timer);
    s.timer = setTimeout(() => flush(), 700);
  }
  function flush(force = false) {
    const s = saver.current;
    clearTimeout(s.timer);
    s.timer = null;
    if (!wbRef.current) return Promise.resolve();
    if (s.inFlight) {
      s.again = true;
      return s.promise;
    }
    if (s.conflict && !force) return Promise.resolve();
    s.inFlight = true;
    setSaveState('saving');
    const body = serialize();
    s.promise = (async () => {
      try {
        const q = `/api/fs/write?path=${enc(path)}&overwrite=1${s.mtime && !force ? `&ifMtime=${s.mtime}` : ''}`;
        const entry = await api.put(q, body);
        s.mtime = entry.mtime;
        s.conflict = false;
      } catch (e) {
        s.inFlight = false;
        win.setDirty(true);
        if (e.code === 'conflict') {
          s.conflict = true;
          setSaveState('conflict');
        } else {
          setSaveState('error');
          toast(`Abacus could not save “${baseName(path)}”: ${e.message}`, { kind: 'error', action: { label: 'Retry', onClick: () => flush() }, timeout: 0 });
        }
        return;
      }
      s.inFlight = false;
      if (s.again) {
        s.again = false;
        return flush();
      }
      if (!s.timer) {
        setSaveState('saved');
        win.setDirty(false);
      }
    })();
    return s.promise;
  }
  useEffect(
    () =>
      win.onBeforeClose(async () => {
        live.current.commitEdit?.();
        if (saver.current.timer || saver.current.inFlight) await flush();
        if (saver.current.inFlight) await saver.current.promise;
      }),
    [],
  );
  useEffect(() => {
    // Leaving the page: commit a cell being typed and send the last save with keepalive,
    // so a reload right after typing loses nothing.
    const flushNow = () => {
      live.current.commitEdit?.();
      const s = saver.current;
      if ((!s.timer && !s.again) || !wbRef.current) return;
      clearTimeout(s.timer);
      s.timer = null;
      const body = serialize();
      const q = `/api/fs/write?path=${enc(path)}&overwrite=1${s.mtime && !s.inFlight ? `&ifMtime=${s.mtime}` : ''}`;
      try {
        fetch(q, { method: 'PUT', body, keepalive: body.length < 60000, credentials: 'same-origin', headers: { 'X-Requested-With': 'studiolo', 'X-Client-Id': clientId } });
      } catch {
        /* the page is going away */
      }
    };
    window.addEventListener('pagehide', flushNow);
    return () => {
      window.removeEventListener('pagehide', flushNow);
      if (saver.current.timer) flush();
    };
  }, []);
  // Someone changed the file in another tab or app.
  useEffect(
    () =>
      os.events.on('fs.changed', (e) => {
        if (!e || e.origin === clientId || !(e.paths || []).includes(path)) return;
        if (e.op === 'trash' || e.op === 'move') return;
        const s = saver.current;
        if (!s.timer && !s.inFlight && !live.current.editing) load();
        else {
          s.conflict = true;
          win.setDirty(true);
          setSaveState('conflict');
        }
      }),
    [path],
  );

  // ----- changes and undo -----
  function commit(fn) {
    const wb = wbRef.current;
    if (!wb) return;
    const before = JSON.stringify(wb);
    fn(wb);
    if (JSON.stringify(wb) === before) return;
    undo.current.push(before);
    if (undo.current.length > 300) undo.current.shift();
    redo.current = [];
    bump();
    scheduleSave();
  }
  function restore(from, to) {
    if (!from.current.length) return;
    to.current.push(JSON.stringify(wbRef.current));
    wbRef.current = normalize(JSON.parse(from.current.pop()));
    setSi((i) => Math.min(i, wbRef.current.sheets.length - 1));
    bump();
    scheduleSave();
  }
  const doUndo = () => restore(undo, redo);
  const doRedo = () => restore(redo, undo);

  const wb = wbRef.current;
  const calc = useMemo(() => (wb ? E.computeWorkbook(wb) : null), [rev, wb]);
  const sheet = wb?.sheets[Math.min(si, wb.sheets.length - 1)];
  const geom = useMemo(() => {
    if (!sheet) return null;
    const { mc, mr } = bounds(sheet);
    const nCols = Math.max(MIN_COLS, mc + 2);
    const nRows = Math.max(MIN_ROWS, mr + 2);
    return { nCols, nRows, xs: offsets(nCols, sheet.colWidths, DEF_W), ys: offsets(nRows, sheet.rowHeights, DEF_H) };
  }, [rev, si, sheet]);

  // ----- viewport -----
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const measure = () => setScroll({ x: el.scrollLeft, y: el.scrollTop, w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [status]);
  const raf = useRef(0);
  function onScroll() {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) setScroll({ x: el.scrollLeft, y: el.scrollTop, w: el.clientWidth, h: el.clientHeight });
    });
  }
  function focusGrid() {
    setTimeout(() => requestAnimationFrame(() => {
      const a = document.activeElement;
      const root = scrollRef.current?.closest('.abacus');
      // Never pull focus out of a dialog, menu or another window.
      const frame = root?.closest('.st-window');
      if (a && a !== document.body && root && !root.contains(a) && a !== frame) return;
      inputRef.current?.focus({ preventScroll: true });
    }), 0);
  }
  useEffect(() => {
    if (status !== 'ready' || !win.focused) return;
    const root = scrollRef.current?.closest('.abacus');
    if (!root || !root.contains(document.activeElement)) focusGrid();
  }, [status, win.focused]);

  function scrollIntoView(c, r) {
    const el = scrollRef.current;
    if (!el || !geom) return;
    const { xs, ys } = geom;
    const top = sheet && wb.freezeTop ? ys[1] - ys[0] : 0;
    const vw = el.clientWidth - HEAD_W;
    const vh = el.clientHeight - HEAD_H - top;
    if (xs[c] < el.scrollLeft) el.scrollLeft = xs[c];
    else if (xs[c + 1] > el.scrollLeft + vw) el.scrollLeft = xs[c + 1] - vw;
    if (!(wb.freezeTop && r === 0)) {
      if (ys[r] - top < el.scrollTop) el.scrollTop = ys[r] - top;
      else if (ys[r + 1] > el.scrollTop + vh + top) el.scrollTop = ys[r + 1] - vh - top;
    }
  }

  // ----- cells -----
  const rawAt = (c, r) => sheet?.cells[E.cellId(c, r)]?.v ?? '';
  function setCellRaw(sh, c, r, raw) {
    const id = E.cellId(c, r);
    const cur = sh.cells[id] || {};
    const next = { ...cur, v: raw };
    if (raw === '' || raw === null) delete next.v;
    else if (!cur.fmt) {
      const f = E.inferFormat(raw);
      if (f) next.fmt = f;
    }
    if (Object.keys(next).length) sh.cells[id] = next;
    else delete sh.cells[id];
  }
  function move(dc, dr, extend = false) {
    if (!geom) return;
    setSel((s) => {
      if (extend) {
        const fc = Math.min(Math.max(0, s.fc + dc), geom.nCols - 1);
        const fr = Math.min(Math.max(0, s.fr + dr), geom.nRows - 1);
        scrollIntoView(fc, fr);
        return { ...s, fc, fr };
      }
      const ac = Math.min(Math.max(0, s.ac + dc), geom.nCols - 1);
      const ar = Math.min(Math.max(0, s.ar + dr), geom.nRows - 1);
      scrollIntoView(ac, ar);
      return { ac, ar, fc: ac, fr: ar };
    });
  }
  function startEdit(value, mode) {
    live.current.pointing = false;
    setActiveChart(null);
    setEdit({ value, mode });
    if (inputRef.current) inputRef.current.value = value;
    focusGrid();
  }
  function commitEdit(dc = 0, dr = 0) {
    if (!edit) return;
    const value = edit.value;
    live.current.pointing = false;
    setEdit(null);
    if (inputRef.current) inputRef.current.value = '';
    if (value !== rawAt(sel.ac, sel.ar)) commit((w) => setCellRaw(w.sheets[si], sel.ac, sel.ar, value));
    if (dc || dr) move(dc, dr);
    focusGrid();
  }
  function cancelEdit() {
    live.current.pointing = false;
    setEdit(null);
    if (inputRef.current) inputRef.current.value = '';
    focusGrid();
  }
  live.current = { ...live.current, commitEdit: () => commitEdit(), editing: !!edit, si };

  function forRange(r, fn) {
    for (let row = r.r1; row <= r.r2; row++) for (let col = r.c1; col <= r.c2; col++) fn(col, row);
  }
  function clearSelection() {
    const r = norm(sel);
    commit((w) => forRange(r, (c, row) => setCellRaw(w.sheets[si], c, row, '')));
  }
  function setStyle(key, value) {
    focusGrid();
    const r = norm(sel);
    commit((w) =>
      forRange(r, (c, row) => {
        const sh = w.sheets[si];
        const id = E.cellId(c, row);
        const cell = { ...(sh.cells[id] || {}) };
        if (value === null || value === false || value === 'general' || value === '') delete cell[key];
        else cell[key] = value;
        if (Object.keys(cell).length) sh.cells[id] = cell;
        else delete sh.cells[id];
      }),
    );
  }
  const activeCell = sheet?.cells[E.cellId(sel.ac, sel.ar)] || {};
  const toggle = (key) => setStyle(key, !activeCell[key]);

  // ----- clipboard -----
  function selectionMatrix() {
    const r = norm(sel);
    const cells = [];
    const text = [];
    for (let row = r.r1; row <= r.r2; row++) {
      const cr = [];
      const tr = [];
      for (let c = r.c1; c <= r.c2; c++) {
        const cell = sheet.cells[E.cellId(c, row)];
        cr.push(cell ? { ...cell } : null);
        tr.push(E.formatValue(calc.valueAt(si, c, row), cell?.fmt, LOCALE));
      }
      cells.push(cr);
      text.push(tr);
    }
    return { r, cells, text: E.toDelimited(text, '\t') };
  }
  const refText = (p) => `${p.ac ? '$' : ''}${E.colName(p.c)}${p.ar ? '$' : ''}${p.r + 1}`;
  function qualifyRefs(raw, sheetName) {
    return E.rewriteFormula(raw, (t) => (t.sheet === undefined ? E.sheetPrefix(sheetName) + refText(t.a) + (t.b ? ':' + refText(t.b) : '') : null));
  }
  function moveRefs(wbk, srcName, r, dstName, dr, dc) {
    const src = String(srcName).toLowerCase();
    const inside = (p) => p.c >= r.c1 && p.c <= r.c2 && p.r >= r.r1 && p.r <= r.r2;
    for (const s2 of wbk.sheets)
      for (const cell of Object.values(s2.cells)) {
        if (!isFormula(cell.v)) continue;
        cell.v = E.rewriteFormula(cell.v, (t) => {
          if (String(t.sheet ?? s2.name).toLowerCase() !== src) return null;
          if (!inside(t.a) || (t.b && !inside(t.b))) return null;
          const mv = (p) => ({ ...p, c: p.c + dc, r: p.r + dr });
          const prefix = t.sheet !== undefined || dstName.toLowerCase() !== s2.name.toLowerCase() ? E.sheetPrefix(dstName) : '';
          return prefix + refText(mv(t.a)) + (t.b ? ':' + refText(mv(t.b)) : '');
        });
      }
  }
  function copy(cut = false) {
    const m = selectionMatrix();
    clip.current = { ...m, cut, si, sheetName: sheet.name };
    return m.text;
  }
  function paste(text) {
    const at = norm(sel);
    let internal = clip.current && (text === undefined || text === clip.current.text) ? clip.current : null;
    if (internal && internal.cut) {
      const srcIndex = wbRef.current.sheets.findIndex((x) => x.name === internal.sheetName);
      internal = srcIndex < 0 ? { ...internal, cut: false } : { ...internal, si: srcIndex };
    }
    if (internal) {
      const h = internal.cells.length;
      const w = internal.cells[0].length;
      const tile = h === 1 && w === 1 && (at.r2 > at.r1 || at.c2 > at.c1);
      const target = tile ? at : { c1: at.c1, r1: at.r1, c2: at.c1 + w - 1, r2: at.r1 + h - 1 };
      commit((wbk) => {
        const sh = wbk.sheets[si];
        const srcName = wbk.sheets[internal.si]?.name;
        if (internal.cut) {
          const src = wbk.sheets[internal.si];
          forRange(internal.r, (c, row) => delete src.cells[E.cellId(c, row)]);
        }
        forRange(target, (c, row) => {
          const i = (row - target.r1) % h;
          const j = (c - target.c1) % w;
          const cell = internal.cells[i][j];
          const id = E.cellId(c, row);
          if (!cell) {
            delete sh.cells[id];
            return;
          }
          const next = { ...cell };
          if (isFormula(next.v) && !internal.cut) next.v = E.shiftFormula(next.v, row - (internal.r.r1 + i), c - (internal.r.c1 + j));
          // A cut formula moved to another sheet keeps reading its old sheet.
          if (isFormula(next.v) && internal.cut && internal.si !== si) next.v = qualifyRefs(next.v, srcName);
          sh.cells[id] = next;
        });
        // Moving cells: formulas everywhere that point into the cut block follow it.
        if (internal.cut) moveRefs(wbk, srcName, internal.r, sh.name, target.r1 - internal.r.r1, target.c1 - internal.r.c1);
      });
      if (internal.cut) clip.current = null;
      setSel({ ac: target.c1, ar: target.r1, fc: target.c2, fr: target.r2 });
      return;
    }
    const rows = E.parseDelimited(String(text).replace(/\r?\n$/, ''), '\t');
    if (!rows.length) return;
    commit((wbk) => rows.forEach((row, i) => row.forEach((v, j) => setCellRaw(wbk.sheets[si], at.c1 + j, at.r1 + i, v))));
    const w = Math.max(...rows.map((r) => r.length));
    setSel({ ac: at.c1, ar: at.r1, fc: at.c1 + w - 1, fr: at.r1 + rows.length - 1 });
  }
  function onCopy(e) {
    if (edit) return;
    e.preventDefault();
    e.clipboardData.setData('text/plain', copy(false));
  }
  function onCut(e) {
    if (edit) return;
    e.preventDefault();
    e.clipboardData.setData('text/plain', copy(true));
  }
  function onPaste(e) {
    if (edit) return;
    e.preventDefault();
    paste(e.clipboardData.getData('text/plain'));
  }
  async function menuCopy(cut) {
    const text = copy(cut);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* the internal clipboard still works inside Abacus */
    }
  }
  async function menuPaste() {
    let text;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      text = undefined;
    }
    if (text === undefined && !clip.current) {
      toast('Press Ctrl+V to paste from other programs.');
      return;
    }
    paste(text || undefined);
  }

  // ----- fill -----
  // Two or more plain numbers in the fill direction continue as a series (1, 2 -> 3, 4, 5).
  function seriesStep(sh, src, vertical) {
    const n = vertical ? src.r2 - src.r1 + 1 : src.c2 - src.c1 + 1;
    if (n < 2) return null;
    const steps = [];
    const lines = vertical ? src.c2 - src.c1 + 1 : src.r2 - src.r1 + 1;
    for (let l = 0; l < lines; l++) {
      const vals = [];
      for (let k = 0; k < n; k++) {
        const raw = sh.cells[vertical ? E.cellId(src.c1 + l, src.r1 + k) : E.cellId(src.c1 + k, src.r1 + l)]?.v;
        const num = typeof raw === 'string' && !isFormula(raw) ? E.parseNumberStrict(raw) : null;
        if (num === null) return null;
        vals.push(num);
      }
      const step = (vals[n - 1] - vals[0]) / (n - 1);
      if (vals.some((v, k) => Math.abs(v - (vals[0] + step * k)) > 1e-9 * Math.max(1, Math.abs(v)))) return null;
      steps.push({ first: vals[0], step });
    }
    return steps;
  }
  function fill(src, dest) {
    const h = src.r2 - src.r1 + 1;
    const w = src.c2 - src.c1 + 1;
    const vertical = dest.r1 < src.r1 || dest.r2 > src.r2;
    commit((wbk) => {
      const sh = wbk.sheets[si];
      const series = seriesStep(sh, src, vertical);
      forRange(dest, (c, row) => {
        if (row >= src.r1 && row <= src.r2 && c >= src.c1 && c <= src.c2) return;
        if (series) {
          const line = series[vertical ? c - src.c1 : row - src.r1];
          const k = vertical ? row - src.r1 : c - src.c1;
          const base = sh.cells[vertical ? E.cellId(c, src.r1) : E.cellId(src.c1, row)] || {};
          sh.cells[E.cellId(c, row)] = { ...base, v: E.numText(line.first + line.step * k) };
          return;
        }
        const sr = src.r1 + ((((row - src.r1) % h) + h) % h);
        const sc = src.c1 + ((((c - src.c1) % w) + w) % w);
        const cell = sh.cells[E.cellId(sc, sr)];
        const id = E.cellId(c, row);
        if (!cell) delete sh.cells[id];
        else sh.cells[id] = { ...cell, ...(isFormula(cell.v) ? { v: E.shiftFormula(cell.v, row - sr, c - sc) } : {}) };
      });
    });
  }
  function fillDown() {
    const r = norm(sel);
    if (r.r2 > r.r1) fill({ ...r, r2: r.r1 }, r);
    else if (r.r1 > 0) fill({ ...r, r1: r.r1 - 1, r2: r.r1 - 1 }, { ...r, r1: r.r1 - 1 });
  }
  function fillRight() {
    const r = norm(sel);
    if (r.c2 > r.c1) fill({ ...r, c2: r.c1 }, r);
    else if (r.c1 > 0) fill({ ...r, c1: r.c1 - 1, c2: r.c1 - 1 }, { ...r, c1: r.c1 - 1 });
  }

  // ----- structure -----
  function shiftAxis(axis, at, count) {
    focusGrid();
    commit((wbk) => {
      const sh = wbk.sheets[si];
      const key = axis === 'row' ? 'r' : 'c';
      const cells = {};
      for (const [id, cell] of Object.entries(sh.cells)) {
        const p = E.parseCellId(id);
        if (!p) continue;
        let k = p[key];
        if (count < 0 && k >= at && k < at - count) continue;
        if (k >= at) k += count;
        cells[key === 'r' ? E.cellId(p.c, k) : E.cellId(k, p.r)] = cell;
      }
      sh.cells = cells;
      const sizesKey = axis === 'row' ? 'rowHeights' : 'colWidths';
      const sizes = {};
      for (const [k0, px] of Object.entries(sh[sizesKey])) {
        let k = Number(k0);
        if (count < 0 && k >= at && k < at - count) continue;
        if (k >= at) k += count;
        sizes[k] = px;
      }
      sh[sizesKey] = sizes;
      for (const s of wbk.sheets)
        for (const cell of Object.values(s.cells)) if (isFormula(cell.v)) cell.v = E.adjustFormula(cell.v, { formulaSheet: s.name, targetSheet: sh.name, axis, at, count });
      for (const ch of sh.charts) {
        const r = E.adjustFormula('=' + ch.range, { formulaSheet: sh.name, targetSheet: sh.name, axis, at, count }).slice(1);
        ch.range = r;
      }
    });
  }
  function resize(axis, index, px) {
    commit((wbk) => {
      const sh = wbk.sheets[si];
      const k = axis === 'row' ? 'rowHeights' : 'colWidths';
      sh[k] = { ...sh[k], [index]: Math.round(px) };
    });
  }
  function sort(desc) {
    focusGrid();
    const r = norm(sel);
    if (r.r2 === r.r1) {
      toast('Select at least two rows to sort.');
      return;
    }
    const rows = [];
    for (let row = r.r1; row <= r.r2; row++) rows.push(row);
    const key = (row) => calc.valueAt(si, r.c1, row);
    rows.sort((a, b) => {
      const x = key(a);
      const y = key(b);
      if (x === null || x === '') return y === null || y === '' ? a - b : 1;
      if (y === null || y === '') return -1;
      const ex = E.isError(x);
      const ey = E.isError(y);
      if (ex || ey) return ex && ey ? a - b : ex ? 1 : -1;
      return (desc ? -1 : 1) * E.compare(x, y) || a - b;
    });
    commit((wbk) => {
      const sh = wbk.sheets[si];
      const snapshot = {};
      forRange(r, (c, row) => (snapshot[E.cellId(c, row)] = sh.cells[E.cellId(c, row)]));
      rows.forEach((srcRow, i) => {
        const row = r.r1 + i;
        for (let c = r.c1; c <= r.c2; c++) {
          const cell = snapshot[E.cellId(c, srcRow)];
          const id = E.cellId(c, row);
          if (!cell) delete sh.cells[id];
          else sh.cells[id] = { ...cell, ...(isFormula(cell.v) ? { v: E.shiftFormula(cell.v, row - srcRow, 0) } : {}) };
        }
      });
    });
  }

  // ----- sheets -----
  function switchSheet(i) {
    if (i === si && wbRef.current.sheets[i]) return;
    if (edit) commitEdit();
    setSi(i);
    setSel({ ac: 0, ar: 0, fc: 0, fr: 0 });
    setActiveChart(null);
    if (scrollRef.current) {
      scrollRef.current.scrollLeft = 0;
      scrollRef.current.scrollTop = 0;
    }
    focusGrid();
  }
  function addSheet() {
    if (isCsv) {
      toast('A CSV file holds one sheet. Make a workbook to use several sheets.');
      return;
    }
    const name = uniqueSheetName(wbRef.current, `Sheet${wbRef.current.sheets.length + 1}`);
    commit((wbk) => wbk.sheets.push(emptySheet(name)));
    switchSheet(wbRef.current.sheets.length - 1);
  }
  const nameCheck = (i) => (s) => {
    const t = s.trim();
    if (!t) return 'A sheet needs a name.';
    if (t.length > 31) return 'Keep the name to 31 characters.';
    if (/[\[\]*?/\\:!]/.test(t)) return 'A sheet name cannot contain [ ] * ? / \\ : or !';
    if (wbRef.current.sheets.some((s2, j) => j !== i && s2.name.toLowerCase() === t.toLowerCase())) return 'Another sheet has this name.';
    return null;
  };
  async function renameSheet(i) {
    const old = wbRef.current.sheets[i].name;
    const name = await prompt({ title: 'Rename sheet', label: 'Name', value: old, validate: nameCheck(i) });
    if (name === null || name.trim() === old) return focusGrid();
    commit((wbk) => {
      wbk.sheets[i].name = name.trim();
      for (const s of wbk.sheets) for (const cell of Object.values(s.cells)) if (isFormula(cell.v)) cell.v = E.renameSheetRefs(cell.v, old, name.trim());
    });
    focusGrid();
  }
  async function deleteSheet(i) {
    if (wbRef.current.sheets.length < 2) {
      toast('A workbook keeps at least one sheet.');
      return;
    }
    const name = wbRef.current.sheets[i].name;
    if (!(await confirm({ title: `Delete sheet “${name}”?`, message: 'Formulas that use it will show #REF!. Undo brings it back.', confirmLabel: 'Delete', danger: true }))) return focusGrid();
    clip.current = null;
    commit((wbk) => {
      wbk.sheets.splice(i, 1);
      for (const s of wbk.sheets) for (const cell of Object.values(s.cells)) if (isFormula(cell.v)) cell.v = E.dropSheetRefs(cell.v, name);
    });
    switchSheet(Math.max(0, Math.min(si > i ? si - 1 : si, wbRef.current.sheets.length - 1)));
  }

  // ----- CSV import / export -----
  function exportCsv() {
    const calcNow = E.computeWorkbook(wbRef.current);
    const { mc, mr } = bounds(sheet);
    const rows = [];
    for (let r = 0; r <= mr; r++) {
      const row = [];
      for (let c = 0; c <= mc; c++) {
        const cell = sheet.cells[E.cellId(c, r)];
        const v = calcNow.valueAt(si, c, r);
        row.push(cell?.fmt === 'date' ? E.formatValue(v, 'date', LOCALE) : typeof v === 'number' ? E.numText(v) : E.formatValue(v, 'general', 'en-US'));
      }
      rows.push(row);
    }
    const blob = new Blob([E.toDelimited(rows) + '\r\n'], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${baseName(path).replace(/\.(abacus|csv)$/i, '')}${wbRef.current.sheets.length > 1 ? ' - ' + sheet.name : ''}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function importCsv() {
    if (isCsv) {
      toast('A CSV file holds one sheet. Import into a workbook instead.');
      return;
    }
    const p = await prompt({
      title: 'Import CSV',
      label: 'Path of a CSV file in your files',
      value: '/Documents/',
      validate: (s) => (/\.csv$/i.test(s.trim()) ? null : 'Give the path of a .csv file, like /Documents/accounts.csv.'),
    });
    if (p === null) return focusGrid();
    try {
      const res = await api.request('GET', `/api/fs/read?path=${enc(p.trim())}`, undefined, { raw: true });
      const rows = E.parseDelimited(await res.text());
      const name = uniqueSheetName(wbRef.current, baseName(p.trim()).replace(/\.csv$/i, '').replace(/[\[\]*?/\\:!]/g, ' ').slice(0, 28) || 'Imported');
      commit((wbk) => wbk.sheets.push(sheetFromRows(name, rows)));
      switchSheet(wbRef.current.sheets.length - 1);
      toast(`Imported ${rows.length} rows into the sheet “${name}”.`, { kind: 'success' });
    } catch (e) {
      toast(e.status === 404 ? `There is no file at ${p.trim()}.` : `Could not import: ${e.message}`, { kind: 'error' });
    }
  }

  // ----- charts -----
  function insertChart(type) {
    focusGrid();
    if (isCsv) {
      toast('A CSV file keeps only values. Make a workbook to keep charts.');
      return;
    }
    const r = norm(sel);
    if (r.r1 === r.r2 && r.c1 === r.c2) {
      toast('Select the numbers for the chart first, with their labels.');
      return;
    }
    const { xs, ys } = geom;
    const id = Math.random().toString(36).slice(2, 10);
    commit((wbk) => wbk.sheets[si].charts.push({ id, type, range: E.rangeId(r), x: Math.round(xs[r.c2 + 1] + 16), y: Math.round(ys[r.r1]), w: 380, h: 250 }));
    setActiveChart(id);
  }
  function chartDragStart(e, ch, mode) {
    e.preventDefault();
    e.stopPropagation();
    setActiveChart(ch.id);
    const start = { x: e.clientX, y: e.clientY, ch: { ...ch } };
    let cur = null;
    const mv = (ev) => {
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      cur =
        mode === 'move'
          ? { id: ch.id, x: Math.max(0, start.ch.x + dx), y: Math.max(0, start.ch.y + dy), w: start.ch.w, h: start.ch.h }
          : { id: ch.id, x: start.ch.x, y: start.ch.y, w: Math.max(200, start.ch.w + dx), h: Math.max(150, start.ch.h + dy) };
      setChartDrag(cur);
    };
    const up = () => {
      document.removeEventListener('pointermove', mv);
      document.removeEventListener('pointerup', up);
      setChartDrag(null);
      if (cur)
        commit((wbk) => {
          const c = wbk.sheets[si].charts.find((x) => x.id === ch.id);
          if (c) Object.assign(c, { x: Math.round(cur.x), y: Math.round(cur.y), w: Math.round(cur.w), h: Math.round(cur.h) });
        });
      focusGrid();
    };
    document.addEventListener('pointermove', mv);
    document.addEventListener('pointerup', up);
  }
  function deleteChart(id) {
    commit((wbk) => (wbk.sheets[si].charts = wbk.sheets[si].charts.filter((c) => c.id !== id)));
    setActiveChart(null);
    focusGrid();
  }
  function setChartType(id, type) {
    commit((wbk) => {
      const c = wbk.sheets[si].charts.find((x) => x.id === id);
      if (c) c.type = type;
    });
  }

  // ----- find and replace -----
  function findNext(q, from = sel) {
    if (!q) return;
    const needle = q.toLowerCase();
    const ids = Object.keys(sheet.cells)
      .map((id) => ({ id, p: E.parseCellId(id) }))
      .filter((x) => x.p)
      .sort((a, b) => a.p.r - b.p.r || a.p.c - b.p.c);
    const hits = ids.filter(({ p }) => {
      const raw = String(sheet.cells[E.cellId(p.c, p.r)]?.v ?? '');
      const shown = E.formatValue(calc.valueAt(si, p.c, p.r), sheet.cells[E.cellId(p.c, p.r)]?.fmt, LOCALE);
      return raw.toLowerCase().includes(needle) || shown.toLowerCase().includes(needle);
    });
    if (!hits.length) {
      toast(`“${q}” is not on this sheet.`);
      return;
    }
    const next = hits.find(({ p }) => p.r > from.ar || (p.r === from.ar && p.c > from.ac)) || hits[0];
    setSel({ ac: next.p.c, ar: next.p.r, fc: next.p.c, fr: next.p.r });
    scrollIntoView(next.p.c, next.p.r);
  }
  function replaceAll(q, rep) {
    if (!q) return;
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    let n = 0;
    commit((wbk) => {
      for (const cell of Object.values(wbk.sheets[si].cells)) {
        if (typeof cell.v === 'string' && re.test(cell.v)) {
          re.lastIndex = 0;
          cell.v = cell.v.replace(re, () => (n++, rep));
        }
        re.lastIndex = 0;
      }
    });
    toast(n ? `Replaced ${n} ${n === 1 ? 'time' : 'times'}.` : `“${q}” is not on this sheet.`);
  }
  function replaceOne(q, rep) {
    const raw = String(rawAt(sel.ac, sel.ar));
    const i = raw.toLowerCase().indexOf(q.toLowerCase());
    if (q && i >= 0) commit((w) => setCellRaw(w.sheets[si], sel.ac, sel.ar, raw.slice(0, i) + rep + raw.slice(i + q.length)));
    findNext(q);
  }

  // ----- keyboard -----
  function onKeyDown(e) {
    const ctrl = e.ctrlKey || e.metaKey;
    const k = e.key;
    if (edit) {
      if (k === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        cancelEdit();
      } else if (k === 'Enter' && !e.altKey) {
        e.preventDefault();
        commitEdit(0, e.shiftKey ? -1 : 1);
      } else if (k === 'Tab') {
        e.preventDefault();
        commitEdit(e.shiftKey ? -1 : 1, 0);
      } else if (k === 'F2') {
        e.preventDefault();
        setEdit({ ...edit, mode: edit.mode === 'edit' ? 'enter' : 'edit' });
      } else if (edit.mode === 'enter' && k.startsWith('Arrow') && !ctrl) {
        e.preventDefault();
        commitEdit(k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : 0, k === 'ArrowUp' ? -1 : k === 'ArrowDown' ? 1 : 0);
      }
      return;
    }
    if (ctrl && !e.altKey) {
      const lk = k.toLowerCase();
      const handlers = {
        z: () => (e.shiftKey ? doRedo() : doUndo()),
        y: doRedo,
        b: () => toggle('b'),
        i: () => toggle('i'),
        d: fillDown,
        r: fillRight,
        a: () => setSel({ ac: 0, ar: 0, fc: geom.nCols - 1, fr: geom.nRows - 1 }),
        f: () => setFind((f) => f || { q: '', r: '' }),
        h: () => setFind((f) => f || { q: '', r: '' }),
      };
      if (handlers[lk]) {
        e.preventDefault();
        handlers[lk]();
      }
      const dirs = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      if (dirs[k]) {
        e.preventDefault();
        const [dc, dr] = dirs[k];
        const from = e.shiftKey ? { c: sel.fc, r: sel.fr } : { c: sel.ac, r: sel.ar };
        const to = jump(from.c, from.r, dc, dr);
        move(to.c - from.c, to.r - from.r, e.shiftKey);
        return;
      }
      if (k === 'Home') {
        e.preventDefault();
        setSel({ ac: 0, ar: 0, fc: 0, fr: 0 });
        if (scrollRef.current) {
          scrollRef.current.scrollTop = 0;
          scrollRef.current.scrollLeft = 0;
        }
      }
      return;
    }
    const arrows = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (arrows[k]) {
      e.preventDefault();
      move(...arrows[k], e.shiftKey);
    } else if (k === 'Enter') {
      e.preventDefault();
      move(0, e.shiftKey ? -1 : 1);
    } else if (k === 'Tab') {
      e.preventDefault();
      move(e.shiftKey ? -1 : 1, 0);
    } else if (k === 'F2') {
      e.preventDefault();
      startEdit(String(rawAt(sel.ac, sel.ar)), 'edit');
    } else if (k === 'Delete' || k === 'Backspace') {
      e.preventDefault();
      if (activeChart) deleteChart(activeChart);
      else clearSelection();
    } else if (k === 'Escape') {
      if (clip.current || activeChart) {
        e.stopPropagation();
        clip.current = null;
        setActiveChart(null);
        bump();
      }
    } else if (k === 'PageDown' || k === 'PageUp') {
      e.preventDefault();
      move(0, (k === 'PageDown' ? 1 : -1) * Math.max(1, Math.floor((scroll.h - HEAD_H) / DEF_H) - 1), e.shiftKey);
    } else if (k === 'Home') {
      e.preventDefault();
      setSel((s) => ({ ...s, ac: 0, fc: 0, fr: s.ar }));
      scrollIntoView(0, sel.ar);
    }
  }
  // Ctrl+arrow: to the end of the block of filled cells, or to the next filled cell, or to the edge.
  function jump(c, r, dc, dr) {
    const filled = (x, y) => rawAt(x, y) !== '';
    const inside = (x, y) => x >= 0 && y >= 0 && x < geom.nCols && y < geom.nRows;
    let x = c;
    let y = r;
    if (filled(x, y) && inside(x + dc, y + dr) && filled(x + dc, y + dr)) {
      while (inside(x + dc, y + dr) && filled(x + dc, y + dr)) {
        x += dc;
        y += dr;
      }
      return { c: x, r: y };
    }
    while (inside(x + dc, y + dr)) {
      x += dc;
      y += dr;
      if (filled(x, y)) return { c: x, r: y };
    }
    return { c: x, r: y };
  }
  function onInput(e) {
    live.current.pointing = false;
    const value = e.target.value;
    if (!edit) startEdit(value, 'enter');
    else setEdit({ ...edit, value });
  }

  // ----- mouse on the grid -----
  function cellFromEvent(e) {
    const el = scrollRef.current;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left - HEAD_W + el.scrollLeft;
    const vy = e.clientY - rect.top - HEAD_H;
    const frozenH = wb.freezeTop ? geom.ys[1] : 0;
    const y = wb.freezeTop && vy < frozenH ? vy : vy + el.scrollTop;
    return { c: Math.min(indexAt(geom.xs, x), geom.nCols - 1), r: Math.min(indexAt(geom.ys, y), geom.nRows - 1) };
  }
  function insertRefWhileEditing(c, r, c2 = c, r2 = r) {
    const ref = E.rangeId({ c1: Math.min(c, c2), r1: Math.min(r, r2), c2: Math.max(c, c2), r2: Math.max(r, r2) });
    const v = edit.value.replace(/(\$?[A-Za-z]{1,3}\$?\d+(:\$?[A-Za-z]{1,3}\$?\d+)?)$/, (m) => (live.current.pointing ? '' : m));
    const base = live.current.pointing ? v : edit.value;
    const next = base + ref;
    live.current.pointing = true;
    setEdit({ ...edit, value: next });
    if (inputRef.current) inputRef.current.value = next;
  }
  function onGridPointerDown(e) {
    if (e.button !== 0) return;
    const { c, r } = cellFromEvent(e);
    e.preventDefault();
    setActiveChart(null);
    if (edit && isFormula(edit.value) && /[(,=+\-*/^&<>:]$/.test(edit.value) || (edit && live.current.pointing)) {
      insertRefWhileEditing(c, r);
      const mv = (ev) => {
        const p = cellFromEvent(ev);
        insertRefWhileEditing(c, r, p.c, p.r);
      };
      const up = () => {
        document.removeEventListener('pointermove', mv);
        document.removeEventListener('pointerup', up);
        focusGrid();
      };
      document.addEventListener('pointermove', mv);
      document.addEventListener('pointerup', up);
      focusGrid();
      return;
    }
    if (edit) commitEdit();
    if (e.shiftKey) setSel((s) => ({ ...s, fc: c, fr: r }));
    else setSel({ ac: c, ar: r, fc: c, fr: r });
    inputRef.current?.focus({ preventScroll: true });
    const mv = (ev) => {
      const p = cellFromEvent(ev);
      setSel((s) => (s.fc === p.c && s.fr === p.r ? s : { ...s, fc: p.c, fr: p.r }));
    };
    const up = () => {
      document.removeEventListener('pointermove', mv);
      document.removeEventListener('pointerup', up);
    };
    document.addEventListener('pointermove', mv);
    document.addEventListener('pointerup', up);
  }
  function onGridDoubleClick(e) {
    const { c, r } = cellFromEvent(e);
    setSel({ ac: c, ar: r, fc: c, fr: r });
    startEdit(String(rawAt(c, r)), 'edit');
  }
  function onFillPointerDown(e) {
    e.preventDefault();
    e.stopPropagation();
    const src = norm(sel);
    let dest = src;
    const mv = (ev) => {
      const { c, r } = cellFromEvent(ev);
      let d = src;
      if (r > src.r2) d = { ...src, r2: r };
      else if (r < src.r1) d = { ...src, r1: r };
      else if (c > src.c2) d = { ...src, c2: c };
      else if (c < src.c1) d = { ...src, c1: c };
      dest = d;
      setFillDrag(d);
    };
    const up = () => {
      document.removeEventListener('pointermove', mv);
      document.removeEventListener('pointerup', up);
      setFillDrag(null);
      if (dest !== src) {
        fill(src, dest);
        setSel({ ac: dest.c1, ar: dest.r1, fc: dest.c2, fr: dest.r2 });
      }
      focusGrid();
    };
    document.addEventListener('pointermove', mv);
    document.addEventListener('pointerup', up);
  }
  function onHeaderPointerDown(e, axis, index) {
    if (e.button !== 0) return;
    e.preventDefault();
    if (edit) commitEdit();
    const last = axis === 'col' ? geom.nRows - 1 : geom.nCols - 1;
    const pick = (i, extend) =>
      setSel((s) =>
        axis === 'col'
          ? extend
            ? { ...s, fc: i, fr: last }
            : { ac: i, ar: 0, fc: i, fr: last }
          : extend
            ? { ...s, fr: i, fc: last }
            : { ac: 0, ar: i, fc: last, fr: i },
      );
    pick(index, e.shiftKey);
    inputRef.current?.focus({ preventScroll: true });
    const mv = (ev) => {
      const p = cellFromEvent(ev);
      pick(axis === 'col' ? p.c : p.r, true);
    };
    const up = () => {
      document.removeEventListener('pointermove', mv);
      document.removeEventListener('pointerup', up);
    };
    document.addEventListener('pointermove', mv);
    document.addEventListener('pointerup', up);
  }
  const [sizing, setSizing] = useState(null); // { axis, index, px }
  function onResizePointerDown(e, axis, index) {
    e.preventDefault();
    e.stopPropagation();
    const start = axis === 'col' ? e.clientX : e.clientY;
    const base = axis === 'col' ? geom.xs[index + 1] - geom.xs[index] : geom.ys[index + 1] - geom.ys[index];
    let px = base;
    const mv = (ev) => {
      px = Math.max(axis === 'col' ? 24 : 16, base + (axis === 'col' ? ev.clientX : ev.clientY) - start);
      setSizing({ axis, index, px });
    };
    const up = () => {
      document.removeEventListener('pointermove', mv);
      document.removeEventListener('pointerup', up);
      setSizing(null);
      if (px !== base) resize(axis, index, px);
      focusGrid();
    };
    document.addEventListener('pointermove', mv);
    document.addEventListener('pointerup', up);
  }
  function headerMenu(e, axis, index) {
    e.preventDefault();
    const r = norm(sel);
    const whole = axis === 'col' ? r.r1 === 0 && r.r2 === geom.nRows - 1 : r.c1 === 0 && r.c2 === geom.nCols - 1;
    const inSel = whole && (axis === 'col' ? index >= r.c1 && index <= r.c2 : index >= r.r1 && index <= r.r2);
    if (!inSel) setSel(axis === 'col' ? { ac: index, ar: 0, fc: index, fr: geom.nRows - 1 } : { ac: 0, ar: index, fc: geom.nCols - 1, fr: index });
    const first = inSel ? (axis === 'col' ? r.c1 : r.r1) : index;
    const n = inSel ? (axis === 'col' ? r.c2 - r.c1 + 1 : r.r2 - r.r1 + 1) : 1;
    const label = axis === 'col' ? (n > 1 ? `${n} columns` : 'column') : n > 1 ? `${n} rows` : 'row';
    const items =
      axis === 'col'
        ? [
            { label: `Insert ${label} left`, onClick: () => shiftAxis('col', first, n) },
            { label: `Insert ${label} right`, onClick: () => shiftAxis('col', first + n, n) },
            { label: `Delete ${label}`, danger: true, onClick: () => shiftAxis('col', first, -n) },
            '-',
            { label: 'Reset width', onClick: () => commit((w) => { for (let i = first; i < first + n; i++) delete w.sheets[si].colWidths[i]; }) },
          ]
        : [
            { label: `Insert ${label} above`, onClick: () => shiftAxis('row', first, n) },
            { label: `Insert ${label} below`, onClick: () => shiftAxis('row', first + n, n) },
            { label: `Delete ${label}`, danger: true, onClick: () => shiftAxis('row', first, -n) },
            '-',
            { label: 'Reset height', onClick: () => commit((w) => { for (let i = first; i < first + n; i++) delete w.sheets[si].rowHeights[i]; }) },
          ];
    showContextMenu(e, items);
  }
  function cellMenu(e) {
    e.preventDefault();
    const p = cellFromEvent(e);
    const r = norm(sel);
    if (!(p.c >= r.c1 && p.c <= r.c2 && p.r >= r.r1 && p.r <= r.r2)) setSel({ ac: p.c, ar: p.r, fc: p.c, fr: p.r });
    const row = p.r;
    const col = p.c;
    showContextMenu(e, [
      { label: 'Cut', shortcut: 'Ctrl+X', onClick: () => menuCopy(true) },
      { label: 'Copy', shortcut: 'Ctrl+C', onClick: () => menuCopy(false) },
      { label: 'Paste', shortcut: 'Ctrl+V', onClick: menuPaste },
      '-',
      { label: 'Insert row above', onClick: () => shiftAxis('row', row, 1) },
      { label: 'Insert column left', onClick: () => shiftAxis('col', col, 1) },
      { label: 'Delete row', onClick: () => shiftAxis('row', row, -1) },
      { label: 'Delete column', onClick: () => shiftAxis('col', col, -1) },
      '-',
      { label: 'Sort A to Z', onClick: () => sort(false) },
      { label: 'Sort Z to A', onClick: () => sort(true) },
      { label: 'Clear contents', shortcut: 'Delete', danger: true, onClick: clearSelection },
    ]);
  }

  // ----- render -----
  if (status === 'loading' && !wb) return html`<div class="abacus ab-message">Opening ${baseName(path)}…</div>`;
  if (status === 'error')
    return html`<div class="abacus ab-message" role="alert">
      <p>${loadError}</p>
      <${Button} onClick=${load}>Try again<//>
    </div>`;
  if (!wb || !geom) return null;

  const { xs, ys, nCols, nRows } = geom;
  const colW = (c) => (sizing && sizing.axis === 'col' && sizing.index === c ? sizing.px : xs[c + 1] - xs[c]);
  const rowH = (r) => (sizing && sizing.axis === 'row' && sizing.index === r ? sizing.px : ys[r + 1] - ys[r]);
  const sizeDeltaX = sizing && sizing.axis === 'col' ? sizing.px - (xs[sizing.index + 1] - xs[sizing.index]) : 0;
  const sizeDeltaY = sizing && sizing.axis === 'row' ? sizing.px - (ys[sizing.index + 1] - ys[sizing.index]) : 0;
  const X = (c) => xs[c] + (sizing && sizing.axis === 'col' && c > sizing.index ? sizeDeltaX : 0);
  const Y = (r) => ys[r] + (sizing && sizing.axis === 'row' && r > sizing.index ? sizeDeltaY : 0);
  const freeze = !!wb.freezeTop;
  const frozenH = freeze ? rowH(0) : 0;
  const c0 = indexAt(xs, scroll.x);
  const c1 = Math.min(nCols - 1, indexAt(xs, scroll.x + scroll.w - HEAD_W) + 1);
  const r0 = Math.max(freeze ? 1 : 0, indexAt(ys, scroll.y + frozenH));
  const r1 = Math.min(nRows - 1, indexAt(ys, scroll.y + scroll.h - HEAD_H) + 1);
  const totalW = xs[nCols] + sizeDeltaX;
  const totalH = ys[nRows] + sizeDeltaY;
  const range = norm(sel);
  const activeRaw = String(rawAt(sel.ac, sel.ar));

  function renderCell(c, r, top) {
    const id = E.cellId(c, r);
    const cell = sheet.cells[id];
    if (!cell) return html`<div key=${id} class="ab-cell ab-cell--empty" style=${`left:${X(c)}px;top:${top}px;width:${colW(c)}px;height:${rowH(r)}px`}></div>`;
    const v = calc.valueAt(si, c, r);
    const shown = E.formatValue(v, cell.fmt, LOCALE);
    const align = cell.align || (typeof v === 'number' ? 'right' : typeof v === 'boolean' || E.isError(v) ? 'center' : 'left');
    const cls = ['ab-cell', `is-${align}`, cell.b && 'is-bold', cell.i && 'is-italic', E.isError(v) && 'is-error', typeof v === 'number' && v < 0 && 'is-negative']
      .filter(Boolean)
      .join(' ');
    return html`<div key=${id} class=${cls} data-cell=${id} style=${`left:${X(c)}px;top:${top}px;width:${colW(c)}px;height:${rowH(r)}px`}>
      ${cell.fill && html`<span class="ab-cell__fill" data-theme=${theme} data-accent=${cell.fill}></span>`}
      <span class="ab-cell__text" data-theme=${cell.color ? theme : undefined} data-accent=${cell.color || undefined}>${shown}</span>
    </div>`;
  }
  const cells = [];
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const el = renderCell(c, r, Y(r));
    if (el) cells.push(el);
  }
  const frozenCells = [];
  if (freeze) for (let c = c0; c <= c1; c++) {
    const el = renderCell(c, 0, 0);
    if (el) frozenCells.push(el);
  }
  const colHeads = [];
  for (let c = c0; c <= c1; c++) {
    const on = c >= range.c1 && c <= range.c2;
    colHeads.push(html`<div key=${c} class=${`ab-colhead${on ? ' is-on' : ''}`} style=${`left:${X(c)}px;width:${colW(c)}px`}
      onPointerDown=${(e) => onHeaderPointerDown(e, 'col', c)} onContextMenu=${(e) => headerMenu(e, 'col', c)}>
      ${E.colName(c)}
      <span class="ab-colhead__grip" title="Drag to resize" onPointerDown=${(e) => onResizePointerDown(e, 'col', c)}></span>
    </div>`);
  }
  const rowHeads = [];
  for (let r = r0; r <= r1; r++) {
    const on = r >= range.r1 && r <= range.r2;
    rowHeads.push(html`<div key=${r} class=${`ab-rowhead${on ? ' is-on' : ''}`} style=${`top:${Y(r)}px;height:${rowH(r)}px`}
      onPointerDown=${(e) => onHeaderPointerDown(e, 'row', r)} onContextMenu=${(e) => headerMenu(e, 'row', r)}>
      ${r + 1}
      <span class="ab-rowhead__grip" title="Drag to resize" onPointerDown=${(e) => onResizePointerDown(e, 'row', r)}></span>
    </div>`);
  }
  const rect = (r) => ({ left: X(r.c1), top: Y(r.r1), width: X(r.c2) + colW(r.c2) - X(r.c1), height: Y(r.r2) + rowH(r.r2) - Y(r.r1) });
  const sr = rect(range);
  const ar = rect({ c1: sel.ac, r1: sel.ar, c2: sel.ac, r2: sel.ar });
  const box = (b) => `left:${b.left}px;top:${b.top}px;width:${b.width}px;height:${b.height}px`;
  const fr = fillDrag ? rect(fillDrag) : null;
  const clipR = clip.current && clip.current.si === si ? rect(clip.current.r) : null;
  const inFrozen = freeze && sel.ar === 0;
  const editorBox = { ...ar, top: inFrozen ? 0 : ar.top };
  const multi = range.c1 !== range.c2 || range.r1 !== range.r2;
  const saveLabel = { saved: 'Saved', saving: 'Saving…', unsaved: 'Saving…', error: 'Not saved', conflict: 'Changed elsewhere' }[saveState];
  const chartsHere = sheet.charts.map((ch) => (chartDrag && chartDrag.id === ch.id ? { ...ch, ...chartDrag } : ch));

  return html`<div class="abacus" onKeyDownCapture=${(e) => {
    if (e.key === 'Escape' && find && e.target.closest?.('.ab-find')) {
      e.preventDefault();
      setFind(null);
      focusGrid();
    }
  }}>
    <div class="ab-toolbar" role="toolbar" aria-label="Format">
      <${Button} size="s" variant="quiet" onClick=${doUndo} disabled=${!undo.current.length} title="Undo (Ctrl+Z)">Undo<//>
      <${Button} size="s" variant="quiet" onClick=${doRedo} disabled=${!redo.current.length} title="Redo (Ctrl+Y)">Redo<//>
      <span class="ab-sep"></span>
      <button class=${`ab-tool ab-tool--bold${activeCell.b ? ' is-on' : ''}`} aria-pressed=${!!activeCell.b} title="Bold (Ctrl+B)" aria-label="Bold" onClick=${() => toggle('b')}>B</button>
      <button class=${`ab-tool ab-tool--italic${activeCell.i ? ' is-on' : ''}`} aria-pressed=${!!activeCell.i} title="Italic (Ctrl+I)" aria-label="Italic" onClick=${() => toggle('i')}>I</button>
      <${MenuButton} size="s" variant="quiet" label="Text colour" items=${() => [
        { label: 'Default', checked: !activeCell.color, onClick: () => setStyle('color', null) },
        ...PIGMENTS.map((p) => ({ label: PIGMENT_LABEL[p], checked: activeCell.color === p, onClick: () => setStyle('color', p) })),
      ]}>Text colour<//>
      <${MenuButton} size="s" variant="quiet" label="Fill colour" items=${() => [
        { label: 'No fill', checked: !activeCell.fill, onClick: () => setStyle('fill', null) },
        ...PIGMENTS.map((p) => ({ label: PIGMENT_LABEL[p], checked: activeCell.fill === p, onClick: () => setStyle('fill', p) })),
      ]}>Fill colour<//>
      <${MenuButton} size="s" variant="quiet" label="Align" items=${() => [
        { label: 'Automatic', checked: !activeCell.align, onClick: () => setStyle('align', null) },
        { label: 'Left', checked: activeCell.align === 'left', onClick: () => setStyle('align', 'left') },
        { label: 'Center', checked: activeCell.align === 'center', onClick: () => setStyle('align', 'center') },
        { label: 'Right', checked: activeCell.align === 'right', onClick: () => setStyle('align', 'right') },
      ]}>Align<//>
      <div class="ab-format"><${Select} aria-label="Number format" value=${activeCell.fmt || 'general'} options=${FORMATS} onChange=${(v) => {
        setStyle('fmt', v);
        focusGrid();
      }} /></div>
      <span class="ab-sep"></span>
      <${MenuButton} size="s" variant="quiet" label="Sort" items=${[
        { label: 'Sort A to Z (by first column)', onClick: () => sort(false) },
        { label: 'Sort Z to A (by first column)', onClick: () => sort(true) },
      ]}>Sort<//>
      <${MenuButton} size="s" variant="quiet" label="Chart" items=${[
        { label: 'Bar chart', onClick: () => insertChart('bar') },
        { label: 'Line chart', onClick: () => insertChart('line') },
        { label: 'Pie chart', onClick: () => insertChart('pie') },
      ]}>Chart<//>
      <${MenuButton} size="s" variant="quiet" label="Workbook" items=${() => [
        { label: 'New workbook…', onClick: () => createWorkbook(os).catch((e) => toast(`Could not create the workbook: ${e.message}`, { kind: 'error' })) },
        '-',
        { label: 'Import CSV as a new sheet…', disabled: isCsv, onClick: importCsv },
        { label: 'Export this sheet as CSV', onClick: exportCsv },
        '-',
        { label: 'Find and replace', shortcut: 'Ctrl+F', onClick: () => setFind({ q: '', r: '' }) },
        { label: 'Freeze first row', checked: freeze, onClick: () => commit((w) => (w.freezeTop = !w.freezeTop)) },
      ]}>Workbook<//>
      <span class="ab-spacer"></span>
      <span class=${`ab-save is-${saveState}`} role="status">${isCsv ? 'CSV, values only · ' : ''}${saveLabel}</span>
    </div>
    ${saveState === 'conflict' &&
    html`<div class="ab-conflict" role="alert">
      <span>This workbook was changed somewhere else.</span>
      <${Button} size="s" onClick=${() => load()}>Load their version<//>
      <${Button} size="s" variant="primary" onClick=${() => {
        saver.current.conflict = false;
        flush(true);
      }}>Keep mine<//>
    </div>`}
    ${find &&
    html`<div class="ab-find" role="search">
      <input class="ab-find__input" aria-label="Find" placeholder="Find" value=${find.q} data-autofocus ref=${(el) => el && !el.dataset.done && (el.focus(), (el.dataset.done = '1'))}
        onInput=${(e) => setFind({ ...find, q: e.target.value })} onKeyDown=${(e) => e.key === 'Enter' && (e.preventDefault(), findNext(find.q))} />
      <input class="ab-find__input" aria-label="Replace with" placeholder="Replace with" value=${find.r} onInput=${(e) => setFind({ ...find, r: e.target.value })}
        onKeyDown=${(e) => e.key === 'Enter' && (e.preventDefault(), replaceOne(find.q, find.r))} />
      <${Button} size="s" onClick=${() => findNext(find.q)}>Find next<//>
      <${Button} size="s" onClick=${() => replaceOne(find.q, find.r)}>Replace<//>
      <${Button} size="s" onClick=${() => replaceAll(find.q, find.r)}>Replace all<//>
      <${Button} size="s" variant="quiet" onClick=${() => (setFind(null), focusGrid())}>Close<//>
    </div>`}
    <div class="ab-bar">
      <input class="ab-bar__name" aria-label="Cell address" value=${multi ? E.rangeId(range) : E.cellId(sel.ac, sel.ar)} key=${`${sel.ac}:${sel.ar}:${sel.fc}:${sel.fr}`}
        onFocus=${(e) => e.target.select()}
        onKeyDown=${(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            const p = E.parseRangeId(e.target.value.toUpperCase());
            if (p && p.c2 < nCols && p.r2 < nRows) {
              setSel({ ac: p.c1, ar: p.r1, fc: p.c2, fr: p.r2 });
              scrollIntoView(p.c1, p.r1);
            } else toast('Type a cell like B3 or a range like A1:C5.');
            focusGrid();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            focusGrid();
          }
        }} />
      <span class="ab-bar__fx" aria-hidden="true">fx</span>
      <input ref=${barRef} class="ab-bar__input" aria-label="Formula bar" spellcheck="false" value=${edit ? edit.value : activeRaw}
        onFocus=${() => !edit && setEdit({ value: activeRaw, mode: 'edit' })}
        onInput=${(e) => {
          live.current.pointing = false;
          const value = e.target.value;
          setEdit((ed) => ({ ...(ed || { mode: 'edit' }), value }));
          if (inputRef.current) inputRef.current.value = value;
        }}
        onKeyDown=${(e) => {
          if (e.key === 'Enter' || e.key === 'Tab') {
            e.preventDefault();
            commitEdit(e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0, e.key === 'Enter' ? (e.shiftKey ? -1 : 1) : 0);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            cancelEdit();
          }
        }} />
    </div>
    <div class="ab-scroll" ref=${scrollRef} onScroll=${onScroll}>
      <div class="ab-content" style=${`width:${HEAD_W + totalW}px;height:${HEAD_H + totalH}px`}>
        <div class="ab-top" style=${`height:${HEAD_H + frozenH}px;width:${HEAD_W + totalW}px`}>
          <div class="ab-colheads" style=${`left:${HEAD_W}px;width:${totalW}px`}>${colHeads}</div>
          ${freeze &&
          html`<div class="ab-frozen" style=${`left:${HEAD_W}px;top:${HEAD_H}px;width:${totalW}px;height:${frozenH}px`}
            onPointerDown=${onGridPointerDown} onDblClick=${onGridDoubleClick} onContextMenu=${cellMenu}>
            ${frozenCells}
            ${range.r1 === 0 && html`<div class="ab-sel" style=${box({ ...sr, top: 0, height: Math.min(sr.height, frozenH) })}></div>`}
          </div>`}
          <div class="ab-corner" style=${`width:${HEAD_W}px;height:${HEAD_H + frozenH}px`} onPointerDown=${(e) => {
            e.preventDefault();
            setSel({ ac: 0, ar: 0, fc: nCols - 1, fr: nRows - 1 });
            focusGrid();
          }} title="Select all">
            ${freeze && html`<div class="ab-rowhead ab-rowhead--frozen" style=${`top:${HEAD_H}px;height:${frozenH}px`}>1</div>`}
          </div>
        </div>
        <div class="ab-rowheads" style=${`width:${HEAD_W}px;height:${totalH - frozenH}px`}>
          <div style=${`position:absolute;left:0;top:${-frozenH}px;width:100%`}>${rowHeads}</div>
        </div>
        <div class="ab-cells" style=${`left:${HEAD_W}px;top:${HEAD_H}px;width:${totalW}px;height:${totalH}px`}
          onPointerDown=${onGridPointerDown} onDblClick=${onGridDoubleClick} onContextMenu=${cellMenu}>
          ${cells}
          ${clipR && html`<div class="ab-clip" style=${box(clipR)}></div>`}
          <div class="ab-sel" style=${box(sr)}></div>
          <div class="ab-active" style=${box(ar)}></div>
          ${fr && html`<div class="ab-filling" style=${box(fr)}></div>`}
          ${!edit && html`<div class="ab-handle" title="Drag to fill" style=${`left:${sr.left + sr.width - 4}px;top:${sr.top + sr.height - 4}px`} onPointerDown=${onFillPointerDown}></div>`}
          ${chartsHere.map(
            (ch) => html`<${Chart} key=${ch.id} chart=${ch} calc=${calc} si=${si} theme=${theme} active=${activeChart === ch.id}
              onMove=${(e) => chartDragStart(e, ch, 'move')} onResize=${(e) => chartDragStart(e, ch, 'size')}
              onDelete=${() => deleteChart(ch.id)} onType=${(t) => setChartType(ch.id, t)} onSelect=${() => (setActiveChart(ch.id), focusGrid())} />`,
          )}
        </div>
        <input ref=${inputRef} class=${`ab-editor${edit ? ' is-editing' : ''}`} aria-label=${`Cell ${E.cellId(sel.ac, sel.ar)}`}
          spellcheck="false" autocomplete="off"
          style=${`left:${HEAD_W + editorBox.left}px;top:${HEAD_H + editorBox.top + (inFrozen ? scroll.y : 0)}px;min-width:${editorBox.width}px;height:${editorBox.height}px;${
            edit ? `width:${Math.max(editorBox.width, Math.min(480, (edit.value.length + 2) * 8))}px` : `width:${editorBox.width}px`
          }`}
          onKeyDown=${onKeyDown} onInput=${onInput} onCopy=${onCopy} onCut=${onCut} onPaste=${onPaste}
          onBlur=${() => (live.current.pointing = false)} />
      </div>
    </div>
    <div class="ab-tabs" role="tablist" aria-label="Sheets">
      ${wb.sheets.map(
        (s, i) => html`<button key=${s.name + i} role="tab" aria-selected=${i === si} class=${`ab-tab${i === si ? ' is-on' : ''}`}
          onClick=${() => switchSheet(i)} onDblClick=${() => renameSheet(i)}
          onContextMenu=${(e) => {
            e.preventDefault();
            showContextMenu(e, [
              { label: 'Rename…', onClick: () => renameSheet(i) },
              { label: 'Delete sheet', danger: true, disabled: wb.sheets.length < 2, onClick: () => deleteSheet(i) },
            ]);
          }}>${s.name}</button>`,
      )}
      <button class="ab-tab ab-tab--add" title="Add a sheet" aria-label="Add a sheet" onClick=${addSheet}>+</button>
      <span class="ab-spacer"></span>
      <span class="ab-status">${statusText(range, calc, si, sheet)}</span>
    </div>
  </div>`;
}

function statusText(range, calc, si, sheet) {
  if (range.c1 === range.c2 && range.r1 === range.r2) return '';
  let sum = 0;
  let count = 0;
  let nums = 0;
  const maxCells = 20000;
  let seen = 0;
  for (let r = range.r1; r <= range.r2 && seen < maxCells; r++)
    for (let c = range.c1; c <= range.c2 && seen < maxCells; c++, seen++) {
      if (!sheet.cells[E.cellId(c, r)]) continue;
      const v = calc.valueAt(si, c, r);
      if (v === null) continue;
      count++;
      if (typeof v === 'number') {
        sum += v;
        nums++;
      }
    }
  if (!nums) return count ? `Count ${count}` : '';
  return `Sum ${E.formatValue(sum, 'general', LOCALE)} · Average ${E.formatValue(sum / nums, 'general', LOCALE)} · Count ${count}`;
}

// ---------- charts ----------
function chartSeries(chart, calc, si) {
  const r = E.parseRangeId(chart.range);
  if (!r) return null;
  const grid = [];
  for (let row = r.r1; row <= r.r2; row++) {
    const line = [];
    for (let c = r.c1; c <= r.c2; c++) line.push(calc.valueAt(si, c, row));
    grid.push(line);
  }
  const width = grid[0].length;
  const hasLabels = width > 1 && grid.some((line) => typeof line[0] === 'string');
  const firstData = hasLabels ? 1 : 0;
  const header = grid.length > 1 && grid[0].slice(firstData).every((v) => typeof v === 'string' || v === null) && grid[0].slice(firstData).some((v) => typeof v === 'string');
  const body = (header ? grid.slice(1) : grid).filter((line) => line.some((v) => v !== null && v !== ''));
  const labels = body.map((line, i) => (hasLabels ? E.formatValue(line[0], 'general', LOCALE) : String(i + 1)));
  const series = [];
  for (let c = firstData; c < width; c++)
    series.push({
      name: header ? String(grid[0][c] ?? '') : width - firstData > 1 ? `Series ${c - firstData + 1}` : '',
      values: body.map((line) => (typeof line[c] === 'number' ? line[c] : 0)),
    });
  return { labels, series, title: header && series.length === 1 ? series[0].name : '' };
}
function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}
function Chart({ chart, calc, si, theme, active, onMove, onResize, onDelete, onType, onSelect }) {
  const data = chartSeries(chart, calc, si);
  const W = chart.w;
  const H = chart.h - 30;
  let body;
  if (!data || !data.labels.length) body = html`<p class="ab-chart__empty">The cells for this chart were deleted.</p>`;
  else if (chart.type === 'pie') {
    const vals = data.series[0].values.map((v) => Math.max(0, v));
    const total = vals.reduce((s, v) => s + v, 0);
    const cx = Math.min(W * 0.36, H / 2);
    const cy = H / 2;
    const rad = Math.max(10, Math.min(cx, cy) - 10);
    let a0 = -Math.PI / 2;
    const slices = vals.map((v, i) => {
      const a = total ? (v / total) * Math.PI * 2 : 0;
      const a1 = a0 + a;
      const large = a > Math.PI ? 1 : 0;
      const p0 = [cx + rad * Math.cos(a0), cy + rad * Math.sin(a0)];
      const p1 = [cx + rad * Math.cos(a1), cy + rad * Math.sin(a1)];
      const d = a >= Math.PI * 2 - 1e-9 ? `M ${cx - rad} ${cy} a ${rad} ${rad} 0 1 0 ${2 * rad} 0 a ${rad} ${rad} 0 1 0 ${-2 * rad} 0` : `M ${cx} ${cy} L ${p0[0]} ${p0[1]} A ${rad} ${rad} 0 ${large} 1 ${p1[0]} ${p1[1]} Z`;
      a0 = a1;
      return html`<path key=${i} class="ab-chart__shape" data-theme=${theme} data-accent=${PIGMENTS[i % PIGMENTS.length]} d=${d} style=${i >= PIGMENTS.length ? 'opacity:0.6' : ''}><title>${data.labels[i]}: ${E.formatValue(v, 'general', LOCALE)}</title></path>`;
    });
    const legendX = cx * 2 + 16;
    body = html`<svg width=${W} height=${H} role="img" aria-label="Pie chart">
      ${slices}
      ${data.labels.slice(0, Math.floor(H / 18)).map(
        (l, i) => html`<g key=${'l' + i}>
          <rect x=${legendX} y=${8 + i * 18} width="10" height="10" class="ab-chart__shape" data-theme=${theme} data-accent=${PIGMENTS[i % PIGMENTS.length]} style=${i >= PIGMENTS.length ? 'opacity:0.6' : ''} />
          <text x=${legendX + 16} y=${17 + i * 18} class="ab-chart__label">${l} ${total ? Math.round((vals[i] / total) * 100) : 0}%</text>
        </g>`,
      )}
    </svg>`;
  } else {
    const all = data.series.flatMap((s) => s.values);
    const max = niceMax(Math.max(0, ...all));
    const minV = Math.min(0, ...all);
    const min = minV < 0 ? -niceMax(-minV) : 0;
    const left = 48;
    const bottom = 22;
    const top = data.series.length > 1 ? 22 : 10;
    const pw = Math.max(10, W - left - 10);
    const ph = Math.max(10, H - top - bottom);
    const y = (v) => top + ph - ((v - min) / (max - min || 1)) * ph;
    const n = data.labels.length;
    const step = pw / n;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => min + (max - min) * t);
    const grid = ticks.map(
      (t, i) => html`<g key=${'t' + i}><line x1=${left} x2=${left + pw} y1=${y(t)} y2=${y(t)} class="ab-chart__grid" />
        <text x=${left - 6} y=${y(t) + 4} text-anchor="end" class="ab-chart__label">${E.formatValue(Math.round(t * 100) / 100, 'general', LOCALE)}</text></g>`,
    );
    const xl = data.labels.map((l, i) =>
      n <= Math.max(1, pw / 28) ? html`<text key=${'x' + i} x=${left + step * (i + 0.5)} y=${H - 6} text-anchor="middle" class="ab-chart__label">${l.length > Math.max(3, step / 7) ? l.slice(0, Math.max(3, Math.floor(step / 7))) + '…' : l}</text>` : null,
    );
    let shapes;
    if (chart.type === 'line') {
      shapes = data.series.map((s, k) => {
        const pts = s.values.map((v, i) => `${left + step * (i + 0.5)},${y(v)}`).join(' ');
        return html`<g key=${'s' + k} data-theme=${theme} data-accent=${PIGMENTS[k % PIGMENTS.length]}>
          <polyline points=${pts} class="ab-chart__line" />
          ${s.values.map((v, i) => html`<circle key=${i} cx=${left + step * (i + 0.5)} cy=${y(v)} r="3" class="ab-chart__shape"><title>${data.labels[i]}: ${E.formatValue(v, 'general', LOCALE)}</title></circle>`)}
        </g>`;
      });
    } else {
      const k = data.series.length;
      const bw = Math.max(2, (step * 0.8) / k);
      shapes = data.series.map(
        (s, j) => html`<g key=${'s' + j} data-theme=${theme} data-accent=${PIGMENTS[j % PIGMENTS.length]}>
          ${s.values.map((v, i) => {
            const x = left + step * i + step * 0.1 + bw * j;
            const y0 = y(Math.max(0, v));
            const hgt = Math.abs(y(v) - y(0));
            return html`<rect key=${i} x=${x} y=${y0} width=${Math.max(1, bw - 1)} height=${Math.max(0, hgt)} class="ab-chart__shape"><title>${data.labels[i]}: ${E.formatValue(v, 'general', LOCALE)}</title></rect>`;
          })}
        </g>`,
      );
    }
    const legend =
      data.series.length > 1
        ? data.series.map(
            (s, k) => html`<g key=${'g' + k}><rect x=${left + k * 110} y="4" width="10" height="10" class="ab-chart__shape" data-theme=${theme} data-accent=${PIGMENTS[k % PIGMENTS.length]} />
              <text x=${left + k * 110 + 14} y="13" class="ab-chart__label">${s.name.slice(0, 14)}</text></g>`,
          )
        : null;
    body = html`<svg width=${W} height=${H} role="img" aria-label=${`${chart.type === 'line' ? 'Line' : 'Bar'} chart`}>
      ${grid}${shapes}${xl}${legend}
      <line x1=${left} x2=${left + pw} y1=${y(0)} y2=${y(0)} class="ab-chart__axis" />
    </svg>`;
  }
  return html`<div class=${`ab-chart${active ? ' is-active' : ''}`} style=${`left:${chart.x}px;top:${chart.y}px;width:${chart.w}px;height:${chart.h}px`}
    onPointerDown=${(e) => {
      e.stopPropagation();
      onSelect();
    }} onDblClick=${(e) => e.stopPropagation()} onContextMenu=${(e) => e.stopPropagation()}>
    <div class="ab-chart__head" onPointerDown=${onMove} title="Drag to move">
      <span class="ab-chart__title">${data?.title || `${chart.type === 'pie' ? 'Pie' : chart.type === 'line' ? 'Line' : 'Bar'} chart`} · ${chart.range}</span>
      <select class="ab-chart__type" aria-label="Chart type" value=${chart.type} onPointerDown=${(e) => e.stopPropagation()} onChange=${(e) => onType(e.target.value)}>
        <option value="bar">Bar</option><option value="line">Line</option><option value="pie">Pie</option>
      </select>
      <button class="ab-chart__close" aria-label="Delete chart" title="Delete chart" onPointerDown=${(e) => e.stopPropagation()} onClick=${onDelete}>×</button>
    </div>
    ${body}
    <span class="ab-chart__grip" title="Drag to resize" onPointerDown=${onResize}></span>
  </div>`;
}
