// Folio, the writer: rich documents (.folio JSON) on a paper page, saved as you type.
import { html, useEffect, useState, useRef, useMemo } from '/os/lib.js';
import { api, clientId } from '/os/api.js';
import { Button, IconButton, MenuButton, Dialog, TextField, Checkbox, prompt, confirm, toast, Spinner, formatRelative, formatDate, formatTime } from '/ui/index.js';
import { openFileDialog, saveFileDialog } from '/ui/files.js';
import {
  clean, cleanForeign, esc, importToHtml, templateHtml, TEMPLATES, INK, MARK, FACES, PIGMENTS,
  resolveForExport, standaloneHtml, htmlToMarkdown, htmlToText,
} from './convert.js';

const enc = encodeURIComponent;
const DIR = '/Documents';
const AUTO_VERSION_MS = 10 * 60 * 1000;
const SAVE_DELAY = 700;
const PAGE_MM = { a4: [210, 297], letter: [215.9, 279.4] };
const MARGIN_MM = { narrow: 12.7, normal: 25.4, wide: 38.1 };
const STYLES = [
  { value: 'h1', label: 'Title' },
  { value: 'h2', label: 'Heading 1' },
  { value: 'h3', label: 'Heading 2' },
  { value: 'h4', label: 'Heading 3' },
  { value: 'p', label: 'Body' },
  { value: 'blockquote', label: 'Quote' },
  { value: 'pre', label: 'Code' },
];
const FONT_OPTS = [
  { value: 'serif', label: 'Serif' },
  { value: 'sans', label: 'Sans' },
  { value: 'mono', label: 'Mono' },
];
const SIZE_OPTS = [
  { value: '2', label: 'Small' },
  { value: '3', label: 'Normal' },
  { value: '4', label: 'Large' },
  { value: '5', label: 'Larger' },
  { value: '6', label: 'Huge' },
  { value: '7', label: 'Display' },
];
const PIGMENT_LABEL = { lapis: 'Lapis', vermilion: 'Vermilion', verdigris: 'Verdigris', ochre: 'Ochre', malachite: 'Malachite', murex: 'Murex' };
const BLOCKS = 'h1,h2,h3,h4,h5,h6,p,blockquote,pre,li,div,td,th';

const baseName = (p) => (p ? p.split('/').pop() : '');
const stem = (name) => name.replace(/\.folio$/i, '');
const parentOf = (p) => p.slice(0, p.lastIndexOf('/')) || '/';
const nameError = (s) => (!s.trim() ? 'A document needs a name.' : /[\/\\]/.test(s) ? 'A name cannot contain / or \\.' : s.trim().length > 120 ? 'That name is too long.' : null);

function countWords(text) {
  const m = text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu);
  return m ? m.length : 0;
}

function parseDoc(text) {
  try {
    const d = JSON.parse(text);
    if (d && typeof d === 'object' && typeof d.html === 'string') {
      const page = { size: d.page?.size === 'letter' ? 'letter' : 'a4', margins: MARGIN_MM[d.page?.margins] ? d.page.margins : 'normal' };
      return { html: d.html, page };
    }
  } catch {
    /* not JSON: show it as text */
  }
  return { html: esc(String(text)).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>') || '<br>'}</p>`).join(''), page: { size: 'a4', margins: 'normal' } };
}

// Real colours and fonts from the design tokens, for the current theme (screen) or Day (export, print).
function tokenColors(theme) {
  const out = {};
  for (const p of PIGMENTS) {
    const probe = document.createElement('div');
    probe.setAttribute('data-theme', theme);
    probe.setAttribute('data-accent', p);
    probe.style.display = 'none';
    document.body.append(probe);
    out[p] = getComputedStyle(probe).getPropertyValue('--st-accent').trim();
    probe.remove();
  }
  return out;
}
function tokenFonts() {
  const cs = getComputedStyle(document.documentElement);
  return { serif: cs.getPropertyValue('--st-font-display').trim(), sans: cs.getPropertyValue('--st-font-ui').trim(), mono: cs.getPropertyValue('--st-font-mono').trim() };
}

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function inlineImages(htmlText) {
  const box = document.createElement('div');
  box.innerHTML = htmlText;
  for (const img of box.querySelectorAll('img')) {
    const src = img.getAttribute('src') || '';
    if (!src.startsWith('/api/fs/')) continue;
    try {
      const res = await fetch(src, { credentials: 'same-origin' });
      const blob = await res.blob();
      img.src = await new Promise((ok, no) => {
        const r = new FileReader();
        r.onload = () => ok(r.result);
        r.onerror = no;
        r.readAsDataURL(blob);
      });
    } catch {
      /* keep the link */
    }
  }
  return box.innerHTML;
}

export default function Folio({ win, os, args }) {
  const origin = useMemo(() => `${clientId}.${win.id}`.slice(0, 100), []);
  const mut = { headers: { 'X-Client-Id': origin } };
  const ed = useMemo(() => {
    const el = document.createElement('div');
    el.className = 'fo-doc';
    el.contentEditable = 'true';
    el.spellcheck = true;
    el.setAttribute('role', 'textbox');
    el.setAttribute('aria-multiline', 'true');
    el.setAttribute('aria-label', 'Document');
    return el;
  }, []);
  const host = useRef();
  const pageEl = useRef();
  const doc = useRef(null); // { path, mtime, savedKey, running, again, timer, editSince, paused }
  const pageRef = useRef({ size: 'a4', margins: 'normal' });
  const savedRange = useRef(null);
  const loadSeq = useRef(0);
  const findRef = useRef();
  const H = useRef({});

  const [path, setPath] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [page, setPageState] = useState(pageRef.current);
  const [save, setSave] = useState({ state: 'saved', message: '' });
  const [external, setExternal] = useState(null); // 'write' | 'trash'
  const [fmt, setFmt] = useState({});
  const [stats, setStats] = useState({ words: 0, chars: 0, pages: 1 });
  const [outline, setOutline] = useState([]);
  const [comments, setComments] = useState([]);
  const [showOutline, setShowOutline] = useState(true);
  const [panel, setPanel] = useState(null); // 'history'
  const [versions, setVersions] = useState(null);
  const [preview, setPreview] = useState(null);
  const [find, setFind] = useState({ open: false, q: '', rep: '', matchCase: false, idx: 0, count: 0, replace: false });
  const [linkDlg, setLinkDlg] = useState(null);
  const [tableDlg, setTableDlg] = useState(null);
  const [img, setImg] = useState(null);
  const [imgBox, setImgBox] = useState(null);
  const [recent, setRecent] = useState(null);
  const [theme, setTheme] = useState(document.documentElement.dataset.theme || 'day');

  // ---------- mount the editor ----------
  const hostRef = (el) => {
    host.current = el;
    if (el && ed.parentNode !== el) el.append(ed);
  };
  useEffect(() => {
    const on = (type, fn, opts) => {
      const h = (e) => H.current[fn]?.(e);
      ed.addEventListener(type, h, opts);
      return () => ed.removeEventListener(type, h, opts);
    };
    const offs = [on('input', 'onInput'), on('keydown', 'onEditorKey'), on('paste', 'onPaste'), on('click', 'onClick'), on('drop', 'onDrop'), on('scroll', 'placeImg')];
    const sel = () => H.current.onSelection?.();
    document.addEventListener('selectionchange', sel);
    const mo = new MutationObserver(() => setTheme(document.documentElement.dataset.theme || 'day'));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
      offs.forEach((f) => f());
      document.removeEventListener('selectionchange', sel);
      mo.disconnect();
    };
  }, []);

  // Pigment colours for the page in the current theme.
  const colors = useMemo(() => tokenColors(theme), [theme]);
  const pageVars = useMemo(() => Object.fromEntries(PIGMENTS.map((p) => [`--fo-${p}`, colors[p]])), [colors]);

  // ---------- saving ----------
  const keyOf = (htmlText) => htmlText + '\u0001' + JSON.stringify(pageRef.current);
  const snapshot = () => {
    const h = clean(ed.innerHTML);
    return { html: h, key: keyOf(h) };
  };
  const isDirty = () => {
    const d = doc.current;
    return !!d && snapshot().key !== d.savedKey;
  };
  function show(state, message = '') {
    setSave((s) => (s.state === state && s.message === message ? s : { state, message }));
    win.setDirty(state !== 'saved');
  }

  function saveSoon() {
    const d = doc.current;
    if (!d) return;
    if (!d.editSince) d.editSince = Date.now();
    show(d.error?.code === 'conflict' ? 'conflict' : 'saving', d.error?.code === 'conflict' ? save.message : '');
    clearTimeout(d.timer);
    d.timer = setTimeout(() => saveNow(), SAVE_DELAY);
  }

  function saveNow() {
    const d = doc.current;
    if (!d) return Promise.resolve();
    clearTimeout(d.timer);
    d.timer = null;
    if (d.running) {
      d.again = true;
      return d.running;
    }
    if (d.paused || (d.error?.code === 'conflict' && !d.force)) return Promise.resolve();
    d.running = (async () => {
      // Yield first: without it a save with nothing to do would finish (and clear d.running)
      // before d.running is assigned, leaving a settled promise there that blocks every later save.
      await null;
      try {
        do {
          if (doc.current !== d) break; // the editor shows another document now
          d.again = false;
          const snap = snapshot();
          if (snap.key === d.savedKey && !d.force) break;
          show('saving');
          const body = JSON.stringify({ version: 1, html: snap.html, page: pageRef.current, updatedAt: Date.now() });
          const q = d.force || d.mtime == null ? '&overwrite=1' : '&ifMtime=' + d.mtime;
          const entry = await api.put('/api/fs/write?path=' + enc(d.path) + q, body, mut);
          d.force = false;
          d.mtime = entry.mtime;
          d.savedKey = snap.key;
          d.error = null;
          if (d.editSince && Date.now() - d.editSince >= AUTO_VERSION_MS) {
            d.editSince = null;
            addVersion(d.path, snap.html, { name: 'Automatic version', kind: 'auto' }).catch(() => {});
          }
        } while (doc.current === d && (d.again || snapshot().key !== d.savedKey));
        if (doc.current === d) show(isDirty() ? 'saving' : 'saved');
      } catch (err) {
        d.error = err;
        if (doc.current !== d) return;
        if (err.code === 'conflict') {
          show('conflict', 'This document was changed somewhere else since you opened it.');
          setExternal('write');
        } else {
          show('error', err.status === 0 ? 'Cannot reach the server. Folio keeps trying.' : err.message);
          clearTimeout(d.retry);
          d.retry = setTimeout(() => doc.current === d && saveNow(), 3000);
        }
      } finally {
        d.running = null;
      }
    })();
    return d.running;
  }

  // Leaving the page: send the last edits with keepalive.
  useEffect(() => {
    const flush = () => {
      const d = doc.current;
      if (!d || !isDirty()) return;
      const snap = snapshot();
      const q = d.force || d.mtime == null ? '&overwrite=1' : '&ifMtime=' + d.mtime;
      try {
        fetch('/api/fs/write?path=' + enc(d.path) + q, {
          method: 'PUT',
          keepalive: true,
          credentials: 'same-origin',
          headers: { 'X-Requested-With': 'studiolo', 'X-Client-Id': origin, 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ version: 1, html: snap.html, page: pageRef.current, updatedAt: Date.now() }),
        }).catch(() => {});
      } catch {
        /* too big for keepalive; the debounced save has run or the close dialog asks */
      }
    };
    window.addEventListener('pagehide', flush);
    const offClose = win.onBeforeClose(async () => {
      if (doc.current) await saveNow();
      if (doc.current && doc.current.running) await doc.current.running;
      if (!doc.current || !isDirty()) win.setDirty(false);
      return true;
    });
    return () => {
      window.removeEventListener('pagehide', flush);
      offClose?.();
      if (doc.current && isDirty()) saveNow();
    };
  }, []);

  // ---------- opening ----------
  async function openDoc(p, { quiet = false } = {}) {
    if (doc.current && doc.current.path === p) return;
    if (doc.current) {
      await saveNow();
      if (isDirty()) {
        const ok = await confirm({ title: 'Leave unsaved changes?', message: `“${baseName(doc.current.path)}” could not be saved: ${save.message || 'the server did not answer'}.`, confirmLabel: 'Open anyway', danger: true });
        if (!ok) return;
      }
    }
    const seq = ++loadSeq.current; // only the latest open wins
    setLoading(true);
    setLoadError('');
    // No typing into the old document while the new one loads: it would be swapped away.
    ed.contentEditable = 'false';
    try {
      const st = await api.get('/api/fs/stat?path=' + enc(p));
      const res = await api.request('GET', '/api/fs/read?path=' + enc(p), undefined, { raw: true });
      const parsed = parseDoc(await res.text());
      if (seq !== loadSeq.current) return;
      const cur = doc.current;
      if (cur) {
        await saveNow();
        if (cur.running) await cur.running;
        clearTimeout(cur.timer);
      }
      if (seq !== loadSeq.current) return;
      pageRef.current = parsed.page;
      setPageState(parsed.page);
      ed.innerHTML = clean(parsed.html) || '<p><br></p>';
      doc.current = { path: p, mtime: st.mtime, savedKey: snapshot().key, editSince: null };
      setPath(p);
      setExternal(null);
      setImg(null);
      setPanel((x) => (x === 'history' ? x : null));
      setVersions(null);
      setPreview(null);
      show('saved');
      win.setArgs({ path: p });
      requestAnimationFrame(() => {
        refreshInfo();
        ed.focus();
        const r = document.createRange();
        r.setStart(ed, 0);
        r.collapse(true);
        const s = getSelection();
        s.removeAllRanges();
        s.addRange(r);
        host.current?.parentElement?.scrollTo?.(0, 0);
      });
    } catch (err) {
      if (!quiet) setLoadError(err.status === 404 ? `“${baseName(p)}” is not there any more. It may have been moved or deleted.` : err.message);
      if (!doc.current) setPath(null);
    } finally {
      if (seq === loadSeq.current) {
        ed.contentEditable = 'true';
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    if (args?.path && args.path !== doc.current?.path) openDoc(args.path);
  }, [args?.path]);

  useEffect(() => {
    win.setTitle(path ? `Folio — ${baseName(path)}` : 'Folio');
    if (path && panel === 'history') loadVersions();
  }, [path]);

  // The start screen lists recent documents.
  useEffect(() => {
    if (path) return;
    api.get('/api/fs/recent?limit=60').then((r) => setRecent((r.entries || []).filter((e) => /\.folio$/i.test(e.name)).slice(0, 8)), () => setRecent([]));
  }, [path]);

  // Changes from elsewhere.
  useEffect(() => {
    return os.events.on('fs.changed', (e) => {
      const d = doc.current;
      if (!d || e.origin === origin || !Array.isArray(e.paths)) return;
      if (e.op === 'move' && e.paths[0] === d.path && e.paths[1]) {
        d.path = e.paths[1];
        setPath(d.path);
        win.setArgs({ path: d.path });
        return;
      }
      if (!e.paths.includes(d.path)) return;
      if (e.op === 'trash') setExternal('trash');
      else if (e.op === 'write') {
        if (!isDirty() && document.activeElement !== ed) reloadFromServer();
        else setExternal('write');
      }
    });
  }, []);

  async function reloadFromServer() {
    const d = doc.current;
    if (!d) return;
    try {
      if (isDirty()) {
        // Never drop the text on the page: keep it as a version first.
        await addVersion(d.path, snapshot().html, { name: 'Your text before showing the other version', kind: 'backup' });
        toast('Your unsaved text is kept in Version history.');
      }
      const st = await api.get('/api/fs/stat?path=' + enc(d.path));
      const res = await api.request('GET', '/api/fs/read?path=' + enc(d.path), undefined, { raw: true });
      const parsed = parseDoc(await res.text());
      pageRef.current = parsed.page;
      setPageState(parsed.page);
      ed.innerHTML = clean(parsed.html) || '<p><br></p>';
      d.mtime = st.mtime;
      d.savedKey = snapshot().key;
      d.error = null;
      d.force = false;
      setExternal(null);
      show('saved');
      refreshInfo();
    } catch (err) {
      toast(err.message, { kind: 'error' });
    }
  }

  function keepMine() {
    const d = doc.current;
    if (!d) return;
    d.force = true;
    d.error = null;
    setExternal(null);
    saveNow();
  }

  // ---------- new, open, copy, rename, import ----------
  async function ensureDir() {
    try {
      await api.post('/api/fs/mkdir', { path: DIR, parents: true }, mut);
    } catch {
      /* already there */
    }
  }

  async function freePath(name) {
    const target = `${DIR}/${name}.folio`;
    try {
      await api.get('/api/fs/stat?path=' + enc(target));
    } catch (err) {
      if (err.status === 404) return target;
      throw err;
    }
    const ok = await confirm({ title: `Replace “${name}.folio”?`, message: 'A document with this name is already in Documents. Replacing it overwrites its text.', confirmLabel: 'Replace', danger: true });
    return ok ? target : null;
  }

  async function createDoc(bodyHtml, suggested, pageSetup) {
    const name = await prompt({ title: 'New document', label: 'Name', value: suggested, confirmLabel: 'Create', validate: nameError });
    if (name == null) return;
    try {
      await ensureDir();
      const target = await freePath(name.trim());
      if (!target) return;
      const pg = pageSetup || { size: 'a4', margins: 'normal' };
      await api.put('/api/fs/write?path=' + enc(target) + '&overwrite=1', JSON.stringify({ version: 1, html: clean(bodyHtml), page: pg, updatedAt: Date.now() }), mut);
      if (doc.current && doc.current.path === target) doc.current = null;
      await openDoc(target);
    } catch (err) {
      toast(`Could not create the document: ${err.message}`, { kind: 'error' });
    }
  }

  const newFrom = (t) => createDoc(templateHtml(t.id, { name: os.user?.displayName || '' }), t.id === 'blank' ? 'Untitled' : t.name, pageRef.current);

  async function openPicker() {
    const [p] = (await openFileDialog({ title: 'Open a document', startIn: DIR, accept: ['.folio'] })) || [];
    if (p) openDoc(p);
  }

  async function importPicker() {
    const [p] = (await openFileDialog({ title: 'Import a text, Markdown or HTML file', startIn: DIR, accept: ['.txt', '.md', '.html', '.htm'] })) || [];
    if (!p) return;
    try {
      const res = await api.request('GET', '/api/fs/read?path=' + enc(p), undefined, { raw: true });
      const body = importToHtml(await res.text(), baseName(p));
      await createDoc(body, baseName(p).replace(/\.[^.]+$/, ''));
    } catch (err) {
      toast(`Could not import: ${err.message}`, { kind: 'error' });
    }
  }

  async function saveCopy() {
    const d = doc.current;
    if (!d) return;
    const target = await saveFileDialog({ title: 'Save a copy', startIn: parentOf(d.path), suggestedName: `${stem(baseName(d.path))} copy.folio`, accept: ['.folio'] });
    if (!target) return;
    try {
      const snap = snapshot();
      await api.put('/api/fs/write?path=' + enc(target) + '&overwrite=1', JSON.stringify({ version: 1, html: snap.html, page: pageRef.current, updatedAt: Date.now() }), mut);
      toast(`Saved a copy as “${baseName(target)}”.`, { kind: 'success', action: { label: 'Open it', onClick: () => openDoc(target) } });
    } catch (err) {
      toast(`Could not save the copy: ${err.message}`, { kind: 'error' });
    }
  }

  async function rename() {
    const d = doc.current;
    if (!d) return;
    const name = await prompt({ title: 'Rename document', label: 'Name', value: stem(baseName(d.path)), confirmLabel: 'Rename', validate: nameError });
    if (name == null || name.trim() === stem(baseName(d.path))) return;
    const to = `${parentOf(d.path)}/${name.trim()}.folio`.replace('//', '/');
    await saveNow();
    d.paused = true;
    const from = d.path;
    try {
      const entry = await api.post('/api/fs/move', { from, to }, mut);
      d.path = to;
      d.mtime = entry.mtime ?? d.mtime;
      setPath(to);
      win.setArgs({ path: to });
      // Versions follow the document.
      api.get('/api/data/folio/versions').then((r) => {
        for (const v of r.items || []) if (v.path === from) api.patch(`/api/data/folio/versions/${enc(v.id)}`, { path: to }, mut).catch(() => {});
      }, () => {});
      toast(`Renamed to “${baseName(to)}”.`);
    } catch (err) {
      toast(err.code === 'exists' ? `There is already a document named “${baseName(to)}” there.` : `Could not rename: ${err.message}`, { kind: 'error' });
    } finally {
      d.paused = false;
      if (isDirty()) saveNow();
    }
  }

  // ---------- versions ----------
  async function addVersion(p, htmlText, { name, kind }) {
    const words = countWords(htmlToText(htmlText));
    return api.post('/api/data/folio/versions', { path: p, name, kind, html: htmlText, page: pageRef.current, words, savedAt: Date.now() }, mut);
  }

  async function loadVersions() {
    const d = doc.current;
    if (!d) return;
    try {
      const r = await api.get('/api/data/folio/versions');
      setVersions((r.items || []).filter((v) => v.path === d.path).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0)));
    } catch (err) {
      setVersions([]);
      toast(`Could not load versions: ${err.message}`, { kind: 'error' });
    }
  }

  async function saveVersion() {
    const d = doc.current;
    if (!d) return;
    const now = new Date();
    const name = await prompt({ title: 'Save a version', label: 'Name', value: `Version of ${formatDate(now, { style: 'medium' })}, ${formatTime(now)}`, confirmLabel: 'Save version', validate: (s) => (s.trim() ? null : 'A version needs a name.') });
    restoreSelection();
    if (name == null) return;
    try {
      await saveNow();
      await addVersion(d.path, snapshot().html, { name: name.trim(), kind: 'named' });
      d.editSince = null;
      toast(`Saved the version “${name.trim()}”.`, { kind: 'success', action: { label: 'History', onClick: () => openHistory() } });
      if (panel === 'history') loadVersions();
    } catch (err) {
      toast(`Could not save the version: ${err.message}`, { kind: 'error' });
    }
  }

  function openHistory() {
    setPanel('history');
    setPreview(null);
    loadVersions();
  }

  async function restoreVersion(v) {
    const d = doc.current;
    if (!d) return;
    try {
      await saveNow();
      await addVersion(d.path, snapshot().html, { name: `Before restoring “${v.name}”`, kind: 'backup' });
      ed.innerHTML = clean(v.html) || '<p><br></p>';
      if (v.page) {
        pageRef.current = { size: v.page.size === 'letter' ? 'letter' : 'a4', margins: MARGIN_MM[v.page.margins] ? v.page.margins : 'normal' };
        setPageState(pageRef.current);
      }
      setPreview(null);
      refreshInfo();
      await saveNow();
      loadVersions();
      toast(`Restored “${v.name}”. The text before it is kept as a version.`, { kind: 'success' });
    } catch (err) {
      toast(`Could not restore: ${err.message}`, { kind: 'error' });
    }
  }

  async function deleteVersion(v) {
    if (!(await confirm({ title: `Delete “${v.name}”?`, message: 'This version is deleted for good. The document itself is not changed.', confirmLabel: 'Delete', danger: true }))) return;
    try {
      await api.del(`/api/data/folio/versions/${enc(v.id)}`, mut);
      setPreview(null);
      loadVersions();
    } catch (err) {
      toast(err.message, { kind: 'error' });
    }
  }

  // ---------- export and print ----------
  function exportBody() {
    return resolveForExport(snapshot().html, { colors: tokenColors('day'), fonts: tokenFonts() });
  }
  async function exportAs(kind) {
    const d = doc.current;
    if (!d) return;
    const title = stem(baseName(d.path));
    try {
      if (kind === 'html') download(`${title}.html`, standaloneHtml(title, await inlineImages(exportBody()), pageRef.current, tokenFonts()), 'text/html;charset=utf-8');
      if (kind === 'md') download(`${title}.md`, htmlToMarkdown(snapshot().html), 'text/markdown;charset=utf-8');
      if (kind === 'txt') download(`${title}.txt`, htmlToText(snapshot().html), 'text/plain;charset=utf-8');
      toast(`Downloaded “${title}.${kind}”.`);
    } catch (err) {
      toast(`Could not export: ${err.message}`, { kind: 'error' });
    }
  }

  function printDoc() {
    const d = doc.current;
    if (!d) return;
    const frame = document.createElement('iframe');
    frame.className = 'fo-print-frame';
    frame.setAttribute('aria-hidden', 'true');
    frame.srcdoc = standaloneHtml(stem(baseName(d.path)), exportBody(), pageRef.current, tokenFonts(), { base: location.origin + '/' });
    frame.onload = () => {
      const w = frame.contentWindow;
      const done = () => setTimeout(() => frame.remove(), 500);
      w.addEventListener('afterprint', done);
      const imgs = [...w.document.images].filter((i) => !i.complete);
      const fonts = w.document.fonts ? w.document.fonts.ready.catch(() => {}) : Promise.resolve();
      Promise.all([fonts, ...imgs.map((i) => new Promise((ok) => (i.onload = i.onerror = ok)))]).then(() => {
        w.focus();
        w.print();
      });
    };
    document.body.append(frame);
  }

  // ---------- page setup ----------
  function setPage(next) {
    pageRef.current = { ...pageRef.current, ...next };
    setPageState(pageRef.current);
    saveSoon();
    requestAnimationFrame(refreshInfo);
  }

  // ---------- selection and commands ----------
  function inEditor(node) {
    return node && (node === ed || ed.contains(node));
  }
  function restoreSelection() {
    const r = savedRange.current;
    ed.focus({ preventScroll: true });
    if (r && inEditor(r.startContainer)) {
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
    }
  }
  // Dialogs give focus back to the button that opened them; put it back in the page.
  function refocus(range) {
    setTimeout(() => {
      ed.focus({ preventScroll: true });
      const r = range || savedRange.current;
      if (r && inEditor(r.startContainer)) {
        const s = getSelection();
        s.removeAllRanges();
        s.addRange(r);
      }
    }, 60);
  }
  const caretRange = () => {
    const s = getSelection();
    return s.rangeCount && inEditor(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null;
  };
  function cmd(name, value = null) {
    restoreSelection();
    document.execCommand('styleWithCSS', false, false);
    document.execCommand(name, false, value);
    if (name === 'justifyLeft') {
      // Left is the default: drop the inline style so lists and quotes stay clean.
      for (const b of ed.querySelectorAll('[style*="text-align: left"]')) {
        b.style.removeProperty('text-align');
        if (!b.getAttribute('style')) b.removeAttribute('style');
      }
    }
    H.current.onSelection();
    afterEdit();
  }
  // Font and size with only a cursor: like word processors, style the word at the cursor (or the
  // whole paragraph when the cursor is not next to a word) and keep the cursor where it was, inside
  // the styled text, so typing goes on in that style. An empty paragraph keeps the browser's own
  // behaviour: the style applies to what is typed next.
  function fontCmd(name, value) {
    restoreSelection();
    const s = getSelection();
    const caret = s.rangeCount && s.isCollapsed && inEditor(s.anchorNode) ? s.getRangeAt(0) : null;
    const el = caret && (caret.startContainer.nodeType === 1 ? caret.startContainer : caret.startContainer.parentElement);
    const block = el?.closest(BLOCKS);
    if (!caret || !block || block === ed || !ed.contains(block)) return cmd(name, value);
    // Only the block's own text (a nested list inside a list item is left alone); a <br> counts as "\n".
    const own = () => {
      const w = document.createTreeWalker(block, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
        acceptNode: (n) => (n.nodeType === 3 || n.tagName === 'BR' ? NodeFilter.FILTER_ACCEPT : n.matches(BLOCKS) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP),
      });
      const nodes = [];
      while (w.nextNode()) nodes.push(w.currentNode);
      return nodes;
    };
    const lenOf = (n) => (n.nodeType === 3 ? n.data.length : 1);
    const after = (n) => [n.parentNode, [...n.parentNode.childNodes].indexOf(n) + 1];
    let pos = 0;
    let text = '';
    for (const n of own()) {
      if (n === caret.startContainer) pos = text.length + caret.startOffset;
      else if (caret.comparePoint(...(n.nodeType === 3 ? [n, n.data.length] : after(n))) <= 0) pos = text.length + lenOf(n);
      text += n.nodeType === 3 ? n.data : '\n';
    }
    const isWord = (ch) => !!ch && /[\p{L}\p{M}\p{N}'’]/u.test(ch);
    let from = pos;
    let to = pos;
    while (from > 0 && isWord(text[from - 1])) from -= 1;
    while (to < text.length && isWord(text[to])) to += 1;
    if (from === to) {
      if (!text.trim()) return cmd(name, value);
      from = 0;
      to = text.length;
    }
    const point = (at, later) => {
      let seen = 0;
      let last = null;
      for (const n of own()) {
        const len = lenOf(n);
        if (n.nodeType !== 3) {
          if (at === seen) return [n.parentNode, after(n)[1] - 1];
          if (at === seen + 1 && !later) return after(n);
        } else if (at < seen + len || (at === seen + len && !later && len)) return [n, at - seen];
        seen += len;
        last = n;
      }
      return last ? (last.nodeType === 3 ? [last, last.data.length] : after(last)) : [block, block.childNodes.length];
    };
    const r = document.createRange();
    r.setStart(...point(from, true));
    r.setEnd(...point(to, false));
    s.removeAllRanges();
    s.addRange(r);
    document.execCommand('styleWithCSS', false, false);
    document.execCommand(name, false, value);
    const back = document.createRange();
    back.setStart(...point(pos, pos === from));
    back.collapse(true);
    s.removeAllRanges();
    s.addRange(back);
    savedRange.current = back.cloneRange();
    H.current.onSelection();
    afterEdit();
  }
  function closestInEditor(sel) {
    const s = getSelection();
    let n = s.rangeCount ? s.getRangeAt(0).startContainer : null;
    if (!inEditor(n)) n = savedRange.current?.startContainer;
    if (!inEditor(n)) return null;
    const el = n.nodeType === 1 ? n : n.parentElement;
    const hit = el?.closest(sel);
    return hit && ed.contains(hit) ? hit : null;
  }

  function setBlock(tag) {
    restoreSelection();
    const quote = closestInEditor('blockquote');
    if (quote && tag !== 'blockquote' && !quote.querySelector('p,h1,h2,h3,h4,pre')) {
      // A plain quote: turning it into something else unwraps it.
      document.execCommand('formatBlock', false, `<${tag}>`);
    } else document.execCommand('formatBlock', false, `<${tag}>`);
    H.current.onSelection();
    afterEdit();
  }

  function setList(kind) {
    restoreSelection();
    const ul = closestInEditor('ul');
    const ol = closestInEditor('ol');
    if (kind === 'check') {
      if (ul && !ul.classList.contains('fo-check')) ul.classList.add('fo-check');
      else if (ul) document.execCommand('insertUnorderedList');
      else {
        document.execCommand('insertUnorderedList');
        closestInEditor('ul')?.classList.add('fo-check');
      }
    } else if (kind === 'bullet') {
      if (ul && ul.classList.contains('fo-check')) {
        ul.classList.remove('fo-check');
        for (const li of ul.children) li.removeAttribute('data-checked');
      } else document.execCommand('insertUnorderedList');
    } else document.execCommand('insertOrderedList');
    void ol;
    H.current.onSelection();
    afterEdit();
  }

  function setInk(p) {
    cmd('foreColor', INK[p]);
  }
  function setMark(p) {
    restoreSelection();
    document.execCommand('styleWithCSS', false, true);
    document.execCommand('hiliteColor', false, p ? MARK[p] : 'transparent');
    document.execCommand('styleWithCSS', false, false);
    afterEdit();
  }

  function afterEdit() {
    saveSoon();
    scheduleInfo();
    if (find.open) scheduleFind();
  }

  // ---------- links ----------
  function openLink() {
    const a = closestInEditor('a');
    const s = getSelection();
    const text = a ? a.textContent : s.rangeCount && inEditor(s.anchorNode) ? s.toString() : '';
    if (s.rangeCount && inEditor(s.anchorNode)) savedRange.current = s.getRangeAt(0).cloneRange();
    setLinkDlg({ href: a ? a.getAttribute('href') || '' : 'https://', text, editing: !!a, error: '' });
  }
  function normUrl(u) {
    const v = u.trim();
    if (/^(https?:|mailto:)/i.test(v)) return v;
    if (/^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(v)) return 'https://' + v;
    if (/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(v)) return 'mailto:' + v;
    return null;
  }
  function applyLink() {
    const dlg = linkDlg;
    const href = normUrl(dlg.href);
    if (!href) {
      setLinkDlg({ ...dlg, error: 'Enter a web address (https://…) or an email address.' });
      return;
    }
    setLinkDlg(null);
    restoreSelection();
    const a = closestInEditor('a');
    if (a) {
      a.setAttribute('href', href);
      if (dlg.text.trim() && dlg.text !== a.textContent) a.textContent = dlg.text;
    } else {
      const s = getSelection();
      if (s.rangeCount && !s.isCollapsed) document.execCommand('createLink', false, href);
      else document.execCommand('insertHTML', false, `<a href="${esc(href)}">${esc(dlg.text.trim() || href)}</a>&nbsp;`);
    }
    afterEdit();
    refocus(caretRange());
  }
  function removeLink() {
    setLinkDlg(null);
    restoreSelection();
    const a = closestInEditor('a');
    if (a) {
      const r = document.createRange();
      r.selectNodeContents(a);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
    }
    document.execCommand('unlink');
    afterEdit();
    refocus(caretRange());
  }

  // ---------- images ----------
  async function insertImage() {
    const sel = getSelection();
    if (sel.rangeCount && inEditor(sel.anchorNode)) savedRange.current = sel.getRangeAt(0).cloneRange();
    const [p] = (await openFileDialog({ title: 'Insert a picture', startIn: '/Pictures', accept: ['.svg', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif'] })) || [];
    if (!p) return restoreSelection();
    restoreSelection();
    document.execCommand('insertHTML', false, `<img src="/api/fs/read?path=${enc(p)}" alt="${esc(baseName(p).replace(/\.[^.]+$/, ''))}" style="width: 50%;">`);
    afterEdit();
    refocus(caretRange());
  }
  function placeImg() {
    if (!img || !img.isConnected || !pageEl.current) return setImgBox(null);
    const pr = pageEl.current.getBoundingClientRect();
    const r = img.getBoundingClientRect();
    setImgBox({ left: r.left - pr.left, top: r.top - pr.top, width: r.width, height: r.height });
  }
  useEffect(() => {
    placeImg();
  }, [img, page]);
  function sizeImg(pct) {
    if (!img) return;
    img.style.width = pct + '%';
    img.style.height = '';
    afterEdit();
    requestAnimationFrame(placeImg);
  }
  function dragImg(e) {
    if (!img) return;
    e.preventDefault();
    const startX = e.clientX;
    const startW = img.getBoundingClientRect().width;
    const full = ed.clientWidth || 1;
    const move = (ev) => {
      const w = Math.max(32, Math.min(full, startW + (ev.clientX - startX)));
      img.style.width = Math.round((w / full) * 1000) / 10 + '%';
      placeImg();
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      afterEdit();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
  function removeImg() {
    if (!img) return;
    const r = document.createRange();
    r.selectNode(img);
    ed.focus();
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
    document.execCommand('delete');
    setImg(null);
    afterEdit();
  }

  // ---------- tables ----------
  function insertTable(rows, cols) {
    setTableDlg(null);
    restoreSelection();
    const r = Math.max(1, Math.min(40, parseInt(rows, 10) || 3));
    const c = Math.max(1, Math.min(12, parseInt(cols, 10) || 3));
    const head = `<tr>${'<th><br></th>'.repeat(c)}</tr>`;
    const body = `<tr>${'<td><br></td>'.repeat(c)}</tr>`.repeat(Math.max(0, r - 1));
    document.execCommand('insertHTML', false, `<table class="fo-table" data-new="1"><tbody>${head}${body}</tbody></table><p><br></p>`);
    const t = ed.querySelector('table[data-new]');
    let rg = null;
    if (t) {
      t.removeAttribute('data-new');
      rg = document.createRange();
      rg.selectNodeContents(t.querySelector('th,td'));
      rg.collapse(true);
    }
    afterEdit();
    refocus(rg);
  }
  function tableOp(op) {
    restoreSelection();
    const cell = closestInEditor('td,th');
    const table = cell?.closest('table');
    if (!cell || !table) return;
    const row = cell.parentElement;
    const idx = [...row.children].indexOf(cell);
    const rows = [...table.querySelectorAll('tr')];
    let focus = cell;
    if (op === 'rowAbove' || op === 'rowBelow') {
      const tr = document.createElement('tr');
      for (let i = 0; i < row.children.length; i++) tr.append(Object.assign(document.createElement('td'), { innerHTML: '<br>' }));
      row.parentElement.insertBefore(tr, op === 'rowAbove' ? row : row.nextSibling);
      focus = tr.children[idx] || tr.firstChild;
    } else if (op === 'colLeft' || op === 'colRight') {
      for (const tr of rows) {
        const ref = tr.children[idx];
        const n = document.createElement(ref?.tagName === 'TH' ? 'th' : 'td');
        n.innerHTML = '<br>';
        if (ref) tr.insertBefore(n, op === 'colLeft' ? ref : ref.nextSibling);
        else tr.append(n);
        if (tr === row) focus = n;
      }
    } else if (op === 'delRow') {
      if (rows.length <= 1) return tableOp('delTable');
      const next = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      focus = next?.children[Math.min(idx, next.children.length - 1)];
    } else if (op === 'delCol') {
      if (row.children.length <= 1) return tableOp('delTable');
      for (const tr of rows) tr.children[idx]?.remove();
      focus = row.children[Math.min(idx, row.children.length - 1)];
    } else if (op === 'delTable') {
      const p = document.createElement('p');
      p.innerHTML = '<br>';
      table.replaceWith(p);
      focus = p;
    }
    if (focus) {
      const rg = document.createRange();
      rg.selectNodeContents(focus);
      rg.collapse(true);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(rg);
      savedRange.current = rg.cloneRange();
    }
    H.current.onSelection();
    afterEdit();
  }

  // ---------- comments ----------
  async function addComment() {
    const s = getSelection();
    const r = s.rangeCount && inEditor(s.anchorNode) && !s.isCollapsed ? s.getRangeAt(0).cloneRange() : null;
    if (!r) return toast('Select the words you want to comment on first.');
    const blockOf = (n) => (n.nodeType === 1 ? n : n.parentElement).closest(BLOCKS);
    // A triple-click ends at the start of the next paragraph: keep it to the first one.
    if (r.endOffset === 0 && blockOf(r.startContainer) !== blockOf(r.endContainer) && blockOf(r.startContainer)) {
      const b = blockOf(r.startContainer);
      r.setEnd(b, b.childNodes.length);
    }
    if (blockOf(r.startContainer) !== blockOf(r.endContainer)) return toast('Select words within one paragraph to comment on them.');
    const text = await prompt({ title: 'Add a comment', label: 'Comment', value: '', confirmLabel: 'Add comment', validate: (v) => (v.trim() ? null : 'Write the comment first.') });
    if (text == null) return refocus(r);
    // Inserted with an editing command so Ctrl+Z takes it back; the zero-width space after it keeps
    // the next typed words outside the comment (clean() drops it on save).
    const who = os.user?.displayName || os.user?.username || '';
    const note = text.trim().slice(0, 2000);
    const box = document.createElement('div');
    box.append(r.cloneContents());
    ed.focus({ preventScroll: true });
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
    document.execCommand('insertHTML', false, `<span class="fo-comment" data-comment="${esc(note)}" data-who="${esc(who)}" data-at="${Date.now()}" title="${esc((who ? who + ': ' : '') + note)}">${box.innerHTML}</span>\u200B`);
    afterEdit();
    refreshInfo();
    setPanel('comments');
    refocus(caretRange());
  }
  function resolveComment(c) {
    if (!c.el.isConnected) return refreshInfo();
    c.el.replaceWith(...c.el.childNodes); // the browser's insertHTML would keep the mark, so unwrap directly
    afterEdit();
    refreshInfo();
  }
  function gotoComment(c) {
    if (!c.el.isConnected) return refreshInfo();
    c.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const r = document.createRange();
    r.selectNodeContents(c.el);
    ed.focus({ preventScroll: true });
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
  }

  // ---------- outline, counts ----------
  const infoTimer = useRef();
  function scheduleInfo() {
    clearTimeout(infoTimer.current);
    infoTimer.current = setTimeout(refreshInfo, 250);
  }
  function refreshInfo() {
    const heads = [...ed.querySelectorAll('h1,h2,h3,h4')].map((el, i) => ({ el, i, level: Number(el.tagName[1]), text: el.textContent.trim() })).filter((h) => h.text);
    setOutline(heads);
    setComments([...ed.querySelectorAll('span.fo-comment')].map((el, i) => ({ el, i, text: el.dataset.comment || '', quote: el.textContent.trim().slice(0, 90), who: el.dataset.who || '', at: Number(el.dataset.at) || 0 })));
    const text = htmlToText(ed.innerHTML);
    const words = countWords(text);
    const chars = (ed.innerText || '').replace(/\n/g, '').length;
    // Pages: the editor's height in content-area heights, counting forced breaks.
    const pg = pageRef.current;
    const [, hmm] = PAGE_MM[pg.size] || PAGE_MM.a4;
    const contentPx = ((hmm - 2 * (MARGIN_MM[pg.margins] || 25.4)) * 96) / 25.4;
    let pages = 1;
    let start = ed.getBoundingClientRect().top;
    const breaks = [...ed.querySelectorAll('hr.fo-break')];
    for (const b of breaks) {
      const top = b.getBoundingClientRect().top;
      pages += Math.max(0, Math.ceil((top - start) / contentPx) - 1) + 1;
      start = b.getBoundingClientRect().bottom;
    }
    pages += Math.max(0, Math.ceil((ed.getBoundingClientRect().bottom - start) / contentPx) - 1);
    setStats({ words, chars, pages: Math.max(1, pages) });
  }
  function jumpTo(h) {
    if (!h.el.isConnected) return refreshInfo();
    h.el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    const r = document.createRange();
    r.selectNodeContents(h.el);
    r.collapse(true);
    ed.focus({ preventScroll: true });
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
  }

  // ---------- find and replace ----------
  const findTimer = useRef();
  const matches = useRef([]);
  function scheduleFind() {
    clearTimeout(findTimer.current);
    findTimer.current = setTimeout(() => runFind(), 200);
  }
  function collectMatches(q, matchCase) {
    const out = [];
    if (!q) return out;
    const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
    const parts = [];
    let text = '';
    let lastBlock = null;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const block = n.parentElement.closest(BLOCKS);
      if (block !== lastBlock && text) text += '\n';
      lastBlock = block;
      parts.push({ node: n, start: text.length });
      text += n.data;
    }
    const hay = matchCase ? text : text.toLowerCase();
    const needle = matchCase ? q : q.toLowerCase();
    let i = hay.indexOf(needle);
    const locate = (pos, end) => {
      for (let k = parts.length - 1; k >= 0; k--) {
        const p = parts[k];
        if (pos > p.start || (pos === p.start && !end) || (end && pos === p.start && k === 0)) {
          if (pos <= p.start + p.node.data.length) return { node: p.node, offset: pos - p.start };
        }
      }
      return null;
    };
    while (i >= 0 && out.length < 5000) {
      const a = locate(i, false);
      const b = locate(i + needle.length, true);
      if (a && b) {
        const r = document.createRange();
        r.setStart(a.node, a.offset);
        r.setEnd(b.node, b.offset);
        out.push(r);
      }
      i = hay.indexOf(needle, i + Math.max(1, needle.length));
    }
    return out;
  }
  function paintFind(list, idx) {
    if (!globalThis.CSS?.highlights || typeof Highlight === 'undefined') return;
    CSS.highlights.set('fo-find', new Highlight(...list));
    CSS.highlights.set('fo-find-now', new Highlight(...(list[idx] ? [list[idx]] : [])));
  }
  function clearFind() {
    if (!globalThis.CSS?.highlights) return;
    CSS.highlights.delete('fo-find');
    CSS.highlights.delete('fo-find-now');
  }
  function runFind(next = find, { scroll = false } = {}) {
    const list = collectMatches(next.q, next.matchCase);
    matches.current = list;
    const idx = list.length ? Math.min(next.idx, list.length - 1) : 0;
    paintFind(list, idx);
    if (scroll && list[idx]) list[idx].startContainer.parentElement?.scrollIntoView({ block: 'center' });
    setFind((f) => ({ ...f, ...next, idx, count: list.length }));
  }
  function updateFind(patch) {
    const next = { ...find, ...patch };
    setFind(next);
    runFind(next, { scroll: true });
  }
  function step(dir) {
    const n = matches.current.length;
    if (!n) return;
    const idx = (find.idx + dir + n) % n;
    paintFind(matches.current, idx);
    matches.current[idx].startContainer.parentElement?.scrollIntoView({ block: 'center' });
    setFind((f) => ({ ...f, idx }));
  }
  function openFind(replace = false) {
    const s = getSelection();
    const picked = s.rangeCount && inEditor(s.anchorNode) && !s.isCollapsed ? s.toString().slice(0, 200) : '';
    if (s.rangeCount && inEditor(s.anchorNode)) savedRange.current = s.getRangeAt(0).cloneRange();
    const next = { ...find, open: true, replace: replace || find.replace, q: picked && !picked.includes('\n') ? picked : find.q, idx: 0 };
    setFind(next);
    runFind(next);
    requestAnimationFrame(() => {
      const el = findRef.current?.querySelector(replace ? 'input[name=replace]' : 'input[name=find]');
      el?.focus();
      el?.select();
    });
  }
  function closeFind() {
    clearFind();
    setFind((f) => ({ ...f, open: false }));
    const r = matches.current[find.idx];
    ed.focus({ preventScroll: true });
    if (r) {
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
    } else restoreSelection();
    matches.current = [];
  }
  function replaceRange(r, text) {
    ed.focus({ preventScroll: true });
    const s = getSelection();
    s.removeAllRanges();
    s.addRange(r);
    if (text) document.execCommand('insertText', false, text);
    else document.execCommand('delete');
  }
  function replaceOne() {
    const r = matches.current[find.idx];
    if (!r) return;
    replaceRange(r, find.rep);
    afterEdit();
    runFind({ ...find });
    requestAnimationFrame(() => findRef.current?.querySelector('input[name=replace]')?.focus());
  }
  function replaceAll() {
    const list = collectMatches(find.q, find.matchCase);
    if (!list.length) return;
    for (let i = list.length - 1; i >= 0; i--) replaceRange(list[i], find.rep);
    afterEdit();
    toast(`Replaced ${list.length} ${list.length === 1 ? 'match' : 'matches'}.`);
    runFind({ ...find, idx: 0 });
    requestAnimationFrame(() => findRef.current?.querySelector('input[name=replace]')?.focus());
  }
  useEffect(() => () => clearFind(), []);

  // ---------- editor events ----------
  H.current.onInput = () => {
    if (img && !img.isConnected) setImg(null);
    afterEdit();
    if (img) requestAnimationFrame(placeImg);
  };
  H.current.placeImg = () => img && placeImg();
  H.current.onSelection = () => {
    const s = getSelection();
    if (!s.rangeCount || !inEditor(s.anchorNode)) return;
    savedRange.current = s.getRangeAt(0).cloneRange();
    const el = s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement;
    const block = el?.closest('h1,h2,h3,h4,p,blockquote,pre,li,div');
    const quote = el?.closest('blockquote');
    const pre = el?.closest('pre');
    const head = el?.closest('h1,h2,h3,h4');
    const font = el?.closest('font[face]');
    const size = el?.closest('font[size]');
    const list = el?.closest('ul,ol');
    const align = (block && block !== ed ? getComputedStyle(block).textAlign : 'left').replace('start', 'left').replace('end', 'right');
    const q = (c) => {
      try {
        return document.queryCommandState(c);
      } catch {
        return false;
      }
    };
    const next = {
      bold: q('bold'), italic: q('italic'), underline: q('underline'), strike: q('strikeThrough'),
      block: head && ed.contains(head) ? head.tagName.toLowerCase() : pre && ed.contains(pre) ? 'pre' : quote && ed.contains(quote) ? 'blockquote' : 'p',
      face: font && ed.contains(font) ? Object.keys(FACES).find((k) => FACES[k] === font.getAttribute('face')) || 'serif' : 'serif',
      size: size && ed.contains(size) ? size.getAttribute('size') : '3',
      list: list && ed.contains(list) ? (list.tagName === 'OL' ? 'number' : list.classList.contains('fo-check') ? 'check' : 'bullet') : '',
      table: !!(el?.closest('td,th') && ed.contains(el.closest('td,th'))),
      link: !!(el?.closest('a') && ed.contains(el.closest('a'))),
      align,
    };
    setFmt((f) => (Object.keys(next).every((k) => f[k] === next[k]) ? f : next));
  };
  H.current.onClick = (e) => {
    const t = e.target;
    if (t.tagName === 'IMG') {
      setImg(t);
      return;
    }
    if (img) setImg(null);
    const li = t.closest?.('ul.fo-check > li');
    if (li && e.clientX - li.getBoundingClientRect().left < 22 && e.target === li) {
      li.dataset.checked = li.dataset.checked === 'true' ? 'false' : 'true';
      afterEdit();
      return;
    }
    const a = t.closest?.('a[href]');
    if (a && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      window.open(a.getAttribute('href'), '_blank', 'noopener,noreferrer');
    }
  };
  H.current.onPaste = (e) => {
    const dt = e.clipboardData;
    if (!dt) return;
    e.preventDefault();
    const htmlText = dt.getData('text/html');
    if (htmlText) document.execCommand('insertHTML', false, cleanForeign(htmlText));
    else document.execCommand('insertText', false, dt.getData('text/plain'));
  };
  H.current.onDrop = (e) => {
    if (e.dataTransfer?.files?.length) e.preventDefault();
  };
  H.current.onEditorKey = (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (img && (e.key === 'Delete' || e.key === 'Backspace') && !mod) {
      e.preventDefault();
      removeImg();
      return;
    }
    if (img) setImg(null);
    if (e.key === 'Tab' && !mod && !e.altKey) {
      const cell = closestInEditor('td,th');
      if (cell) {
        e.preventDefault();
        const cells = [...cell.closest('table').querySelectorAll('td,th')];
        let i = cells.indexOf(cell) + (e.shiftKey ? -1 : 1);
        if (i >= cells.length) {
          tableOp('rowBelow');
          return;
        }
        i = Math.max(0, i);
        const r = document.createRange();
        r.selectNodeContents(cells[i]);
        const s = getSelection();
        s.removeAllRanges();
        s.addRange(r);
        return;
      }
      if (closestInEditor('li')) {
        e.preventDefault();
        cmd(e.shiftKey ? 'outdent' : 'indent');
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey && !mod) {
      // Enter at the end of a heading continues with body text.
      const head = closestInEditor('h1,h2,h3,h4');
      const s = getSelection();
      if (head && s.isCollapsed) {
        const r = document.createRange();
        r.selectNodeContents(head);
        r.setStart(s.getRangeAt(0).endContainer, s.getRangeAt(0).endOffset);
        if (!r.toString()) {
          e.preventDefault();
          document.execCommand('insertParagraph');
          document.execCommand('formatBlock', false, '<p>');
          afterEdit();
          return;
        }
      }
    }
    if (!mod) return;
    const k = e.key.toLowerCase();
    const shift = e.shiftKey;
    let done = true;
    if (k === 'z' && !shift) cmd('undo');
    else if ((k === 'z' && shift) || (k === 'y' && !shift)) cmd('redo');
    else if (k === 'b' && !shift) cmd('bold');
    else if (k === 'i' && !shift) cmd('italic');
    else if (k === 'u' && !shift) cmd('underline');
    else if (k === 'x' && shift) cmd('strikeThrough');
    else if (k === 'k' && shift) openLink();
    else if (e.code === 'Digit7' && shift) setList('number');
    else if (e.code === 'Digit8' && shift) setList('bullet');
    else if (e.code === 'Digit9' && shift) setList('check');
    else if (e.code === 'Digit0' && e.altKey) setBlock('p');
    else if (e.code === 'BracketRight') cmd('indent');
    else if (e.code === 'BracketLeft') cmd('outdent');
    else if (k === 'l' && shift) cmd('justifyLeft');
    else if (k === 'e' && shift) cmd('justifyCenter');
    else if (k === 'r' && shift) cmd('justifyRight');
    else if (k === 'j' && shift) cmd('justifyFull');
    else if (e.altKey && e.code === 'KeyM' && !shift) addComment();
    else if (e.altKey && /^Digit[1-4]$/.test(e.code) && shift) setBlock(['h1', 'h2', 'h3', 'h4'][Number(e.code[5]) - 1]);
    else done = false;
    if (done) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  // Shortcuts for the whole app (not only the page).
  function onAppKey(e) {
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === 'Escape' && find.open && findRef.current?.contains(e.target)) {
      e.preventDefault();
      closeFind();
      return;
    }
    if (!mod || e.altKey || !doc.current) return;
    const k = e.key.toLowerCase();
    if (k === 'f' && !e.shiftKey) openFind(false);
    else if (k === 'h' && !e.shiftKey) openFind(true);
    else if (k === 's' && !e.shiftKey) saveVersion();
    else if (k === 'p' && !e.shiftKey) printDoc();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  // ---------- render ----------
  const keep = (e) => e.preventDefault(); // toolbar clicks keep the caret in the page
  const tb = (icon, label, onClick, pressed, extra = {}) =>
    html`<${IconButton} icon=${icon} label=${label} pressed=${pressed} onClick=${onClick} onMouseDown=${keep} ...${extra} />`;

  const saveLabel = { saved: 'Saved', saving: 'Saving…', error: 'Not saved', conflict: 'Not saved' }[save.state];
  const styleLabel = (STYLES.find((s) => s.value === fmt.block) || STYLES[4]).label;
  const fontLabel = (FONT_OPTS.find((f) => f.value === fmt.face) || FONT_OPTS[0]).label;
  const sizeLabel = (SIZE_OPTS.find((s) => s.value === fmt.size) || SIZE_OPTS[1]).label;
  const [pw, ph] = PAGE_MM[page.size] || PAGE_MM.a4;
  const mm = MARGIN_MM[page.margins] || 25.4;
  const minutes = Math.ceil(stats.words / 230);

  if (!path) {
    return html`<div class="fo-app fo-start" onKeyDown=${onAppKey}>
      <div ref=${hostRef} hidden></div>
      <div class="fo-start-inner">
        <h2 class="fo-start-title">Folio</h2>
        <p class="fo-start-sub">Letters, reports and essays on a paper page. Every word is saved as you type.</p>
        ${loadError && html`<p class="fo-error" role="alert">${loadError}</p>`}
        ${loading && html`<p class="fo-start-sub"><${Spinner} size="s" /> Opening…</p>`}
        <h3 class="fo-start-head">Start a document</h3>
        <div class="fo-templates">
          ${TEMPLATES.map(
            (t) => html`<button type="button" class="fo-template" key=${t.id} onClick=${() => newFrom(t)}>
              <span class=${`fo-template-sheet fo-t-${t.id}`} aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
              <span class="fo-template-name">${t.label}</span>
              <span class="fo-template-text">${t.text}</span>
            </button>`
          )}
        </div>
        <div class="fo-start-actions">
          <${Button} icon="folder" onClick=${openPicker}>Open…<//>
          <${Button} icon="import" onClick=${importPicker}>Import a text, Markdown or HTML file…<//>
        </div>
        <h3 class="fo-start-head">Recent documents</h3>
        ${recent == null
          ? html`<p class="fo-start-sub"><${Spinner} size="s" /></p>`
          : recent.length
            ? html`<ul class="fo-recent">
                ${recent.map(
                  (r) => html`<li key=${r.path}><button type="button" onClick=${() => openDoc(r.path)}>
                    <span class="fo-recent-name">${stem(r.name)}</span><span class="fo-recent-meta">${parentOf(r.path)} · ${formatRelative(r.mtime)}</span>
                  </button></li>`
                )}
              </ul>`
            : html`<p class="fo-start-sub">No documents yet. Start one above.</p>`}
      </div>
    </div>`;
  }

  const fileMenu = [
    { label: 'New document', items: TEMPLATES.map((t) => ({ label: t.label, onClick: () => newFrom(t) })) },
    { label: 'Open…', onClick: openPicker },
    { label: 'Import a text, Markdown or HTML file…', onClick: importPicker },
    '-',
    { label: 'Rename…', onClick: rename },
    { label: 'Save a copy…', onClick: saveCopy },
    { label: 'Save a version…', shortcut: 'Ctrl+S', onClick: saveVersion },
    { label: 'Version history', onClick: openHistory },
    '-',
    { label: 'Download as HTML', onClick: () => exportAs('html') },
    { label: 'Download as Markdown', onClick: () => exportAs('md') },
    { label: 'Download as plain text', onClick: () => exportAs('txt') },
    { label: 'Print or save as PDF…', shortcut: 'Ctrl+P', onClick: printDoc },
  ];
  const pageMenu = [
    { label: 'A4', checked: page.size === 'a4', onClick: () => setPage({ size: 'a4' }) },
    { label: 'Letter', checked: page.size === 'letter', onClick: () => setPage({ size: 'letter' }) },
    '-',
    { label: 'Narrow margins', checked: page.margins === 'narrow', onClick: () => setPage({ margins: 'narrow' }) },
    { label: 'Normal margins', checked: page.margins === 'normal', onClick: () => setPage({ margins: 'normal' }) },
    { label: 'Wide margins', checked: page.margins === 'wide', onClick: () => setPage({ margins: 'wide' }) },
  ];
  const inkMenu = [
    { label: 'Ink (automatic)', onClick: () => setInk('ink') },
    ...PIGMENTS.map((p) => ({ label: PIGMENT_LABEL[p], onClick: () => setInk(p) })),
  ];
  const markMenu = [{ label: 'No highlight', onClick: () => setMark(null) }, ...PIGMENTS.map((p) => ({ label: PIGMENT_LABEL[p], onClick: () => setMark(p) }))];
  const insertMenu = [
    { label: 'Link…', shortcut: 'Ctrl+Shift+K', onClick: openLink },
    { label: 'Picture from your files…', onClick: insertImage },
    { label: 'Table…', onClick: () => setTableDlg({ rows: 3, cols: 3 }) },
    { label: 'Horizontal line', onClick: () => cmd('insertHorizontalRule') },
    { label: 'Page break', onClick: () => cmd('insertHTML', '<hr class="fo-break"><p><br></p>') },
  ];
  const tableMenu = [
    { label: 'Insert row above', onClick: () => tableOp('rowAbove') },
    { label: 'Insert row below', onClick: () => tableOp('rowBelow') },
    { label: 'Insert column left', onClick: () => tableOp('colLeft') },
    { label: 'Insert column right', onClick: () => tableOp('colRight') },
    '-',
    { label: 'Delete row', onClick: () => tableOp('delRow') },
    { label: 'Delete column', onClick: () => tableOp('delCol') },
    { label: 'Delete table', danger: true, onClick: () => tableOp('delTable') },
  ];

  return html`<div class="fo-app" onKeyDown=${onAppKey}>
    <div class="fo-bar" role="toolbar" aria-label="Formatting">
      <${MenuButton} label="File" items=${fileMenu} variant="quiet" size="s" align="start" />
      <button type="button" class="fo-name" title="Rename" onClick=${rename}>${stem(baseName(path))}</button>
      <span class="fo-sep"></span>
      ${tb('undo', 'Undo (Ctrl+Z)', () => cmd('undo'))}
      ${tb('redo', 'Redo (Ctrl+Shift+Z)', () => cmd('redo'))}
      <span class="fo-sep"></span>
      <${MenuButton} label=${styleLabel} items=${STYLES.map((s) => ({ label: s.label, checked: fmt.block === s.value, onClick: () => setBlock(s.value) }))} variant="quiet" size="s" align="start" class="fo-pick fo-pick-style" />
      <${MenuButton} label=${fontLabel} items=${FONT_OPTS.map((f) => ({ label: f.label, checked: fmt.face === f.value, onClick: () => fontCmd('fontName', FACES[f.value]) }))} variant="quiet" size="s" align="start" class="fo-pick" />
      <${MenuButton} label=${sizeLabel} items=${SIZE_OPTS.map((s) => ({ label: s.label, checked: fmt.size === s.value, onClick: () => fontCmd('fontSize', s.value) }))} variant="quiet" size="s" align="start" class="fo-pick" />
      <span class="fo-sep"></span>
      ${tb('bold', 'Bold (Ctrl+B)', () => cmd('bold'), !!fmt.bold)}
      ${tb('italic', 'Italic (Ctrl+I)', () => cmd('italic'), !!fmt.italic)}
      ${tb('underline', 'Underline (Ctrl+U)', () => cmd('underline'), !!fmt.underline)}
      ${tb('strike', 'Strikethrough (Ctrl+Shift+X)', () => cmd('strikeThrough'), !!fmt.strike)}
      <${MenuButton} label="Colour" items=${inkMenu} variant="quiet" size="s" align="start" icon="palette" class="fo-pick" />
      <${MenuButton} label="Highlight" items=${markMenu} variant="quiet" size="s" align="start" icon="highlight" class="fo-pick" />
      <span class="fo-sep"></span>
      ${tb('align-left', 'Align left (Ctrl+Shift+L)', () => cmd('justifyLeft'), fmt.align === 'left')}
      ${tb('align-center', 'Centre (Ctrl+Shift+E)', () => cmd('justifyCenter'), fmt.align === 'center')}
      ${tb('align-right', 'Align right (Ctrl+Shift+R)', () => cmd('justifyRight'), fmt.align === 'right')}
      ${tb('text', 'Justify (Ctrl+Shift+J)', () => cmd('justifyFull'), fmt.align === 'justify')}
      <span class="fo-sep"></span>
      ${tb('list-bullet', 'Bulleted list (Ctrl+Shift+8)', () => setList('bullet'), fmt.list === 'bullet')}
      ${tb('list-number', 'Numbered list (Ctrl+Shift+7)', () => setList('number'), fmt.list === 'number')}
      ${tb('checklist', 'Check list (Ctrl+Shift+9)', () => setList('check'), fmt.list === 'check')}
      ${tb('arrow-left', 'Outdent (Ctrl+[)', () => cmd('outdent'))}
      ${tb('arrow-right', 'Indent (Ctrl+])', () => cmd('indent'))}
      <span class="fo-sep"></span>
      ${tb('link', fmt.link ? 'Edit link (Ctrl+Shift+K)' : 'Link (Ctrl+Shift+K)', openLink, fmt.link)}
      ${tb('image', 'Picture', insertImage)}
      ${tb('table', 'Insert table', () => setTableDlg({ rows: 3, cols: 3 }))}
      ${tb('line', 'Horizontal line', () => cmd('insertHorizontalRule'))}
      <${MenuButton} label="Insert" items=${insertMenu} variant="quiet" size="s" align="start" class="fo-pick" />
      ${fmt.table && html`<${MenuButton} label="Table" items=${tableMenu} variant="quiet" size="s" align="start" class="fo-pick fo-pick-table" />`}
      <span class="fo-spacer"></span>
      ${tb('search', 'Find and replace (Ctrl+F)', () => (find.open ? closeFind() : openFind(false)), find.open)}
      ${tb('sidebar', showOutline ? 'Hide outline' : 'Show outline', () => setShowOutline(!showOutline), showOutline)}
      ${tb('chat', 'Comment on the selection (Ctrl+Alt+M)', addComment)}
      ${tb('sticky', comments.length ? `Comments (${comments.length})` : 'Comments', () => setPanel(panel === 'comments' ? null : 'comments'), panel === 'comments')}
      ${tb('history', 'Version history', () => (panel === 'history' ? setPanel(null) : openHistory()), panel === 'history')}
    </div>

    ${find.open &&
    html`<div class="fo-find" ref=${findRef} role="search">
      <input class="fo-field" name="find" aria-label="Find" placeholder="Find" value=${find.q} onInput=${(e) => updateFind({ q: e.target.value, idx: 0 })}
        onKeyDown=${(e) => e.key === 'Enter' && (e.preventDefault(), step(e.shiftKey ? -1 : 1))} />
      <span class="fo-find-count" aria-live="polite">${find.q ? (find.count ? `${find.idx + 1} of ${find.count}` : 'No matches') : ''}</span>
      <${IconButton} icon="chevron-up" label="Previous match (Shift+Enter)" onClick=${() => step(-1)} disabled=${!find.count} />
      <${IconButton} icon="chevron-down" label="Next match (Enter)" onClick=${() => step(1)} disabled=${!find.count} />
      <${Checkbox} label="Match case" checked=${find.matchCase} onChange=${(v) => updateFind({ matchCase: v, idx: 0 })} />
      <input class="fo-field" name="replace" aria-label="Replace with" placeholder="Replace with" value=${find.rep} onInput=${(e) => setFind({ ...find, rep: e.target.value })}
        onKeyDown=${(e) => e.key === 'Enter' && (e.preventDefault(), replaceOne())} />
      <${Button} size="s" onClick=${replaceOne} disabled=${!find.count}>Replace<//>
      <${Button} size="s" onClick=${replaceAll} disabled=${!find.count}>Replace all<//>
      <${IconButton} icon="close" label="Close (Escape)" onClick=${closeFind} />
    </div>`}

    ${external &&
    html`<div class="fo-banner" role="alert">
      <span>${external === 'trash' ? 'This document was moved to the Trash somewhere else.' : 'This document was changed somewhere else.'}</span>
      ${external === 'write' && html`<${Button} size="s" onClick=${reloadFromServer}>Show that version<//>`}
      <${Button} size="s" variant="primary" onClick=${keepMine}>${external === 'trash' ? 'Keep it here' : 'Keep mine'}<//>
    </div>`}

    <div class="fo-body">
      ${showOutline &&
      html`<nav class="fo-outline" aria-label="Outline">
        <h3 class="fo-panel-head">Outline</h3>
        ${outline.length
          ? html`<ul>${outline.map((h) => html`<li key=${h.i}><button type="button" class=${`fo-ol fo-ol-${h.level}`} onClick=${() => jumpTo(h)}>${h.text}</button></li>`)}</ul>`
          : html`<p class="fo-hint">Headings appear here. Choose Title or Heading 1 to 3 from the style menu.</p>`}
      </nav>`}
      <div class="fo-desk" onScroll=${() => img && placeImg()}>
        <div class="fo-page" ref=${pageEl} style=${{ ...pageVars, width: `${pw}mm`, minHeight: `${ph}mm`, padding: `${mm}mm` }} data-size=${page.size}>
          <div ref=${hostRef} class="fo-host"></div>
          ${img && imgBox &&
          html`<div class="fo-imgbox" style=${{ left: imgBox.left + 'px', top: imgBox.top + 'px', width: imgBox.width + 'px', height: imgBox.height + 'px' }}>
            <div class="fo-imgbar" role="toolbar" aria-label="Picture size">
              ${[25, 50, 75, 100].map((p) => html`<button type="button" key=${p} onMouseDown=${keep} onClick=${() => sizeImg(p)}>${p}%</button>`)}
              <button type="button" onMouseDown=${keep} onClick=${removeImg}>Remove</button>
            </div>
            <span class="fo-imghandle" title="Drag to resize" onPointerDown=${dragImg}></span>
          </div>`}
        </div>
      </div>
      ${panel === 'comments' &&
      html`<aside class="fo-history fo-comments" aria-label="Comments">
        <div class="fo-history-head">
          <h3 class="fo-panel-head">Comments</h3>
          <${IconButton} icon="close" label="Close comments" onClick=${() => setPanel(null)} />
        </div>
        ${comments.length
          ? html`<ul class="fo-versions">${comments.map(
              (c) => html`<li key=${c.i} class="fo-comment-card">
                <button type="button" onClick=${() => gotoComment(c)}>
                  <span class="fo-c-quote">“${c.quote}”</span>
                  <span class="fo-c-text">${c.text}</span>
                  <span class="fo-v-meta">${c.who}${c.at ? ' · ' + formatRelative(c.at) : ''}</span>
                </button>
                <${Button} size="s" variant="quiet" onClick=${() => resolveComment(c)}>Resolve<//>
              </li>`
            )}</ul>`
          : html`<p class="fo-hint">Select some words and press Ctrl+Alt+M (or the speech-bubble button) to comment on them.</p>`}
      </aside>`}
      ${panel === 'history' &&
      html`<aside class="fo-history" aria-label="Version history">
        <div class="fo-history-head">
          <h3 class="fo-panel-head">${preview ? preview.name : 'Versions'}</h3>
          <${IconButton} icon="close" label="Close history" onClick=${() => (preview ? setPreview(null) : setPanel(null))} />
        </div>
        ${preview
          ? html`<div class="fo-preview-meta">${formatDate(preview.savedAt, { style: 'medium' })}, ${formatTime(preview.savedAt)} · ${preview.words ?? 0} words</div>
              <div class="fo-preview fo-doc" dangerouslySetInnerHTML=${{ __html: clean(preview.html) }}></div>
              <div class="fo-preview-actions">
                <${Button} size="s" onClick=${() => setPreview(null)}>Back<//>
                <${Button} size="s" variant="danger" onClick=${() => deleteVersion(preview)}>Delete<//>
                <${Button} size="s" variant="primary" onClick=${() => restoreVersion(preview)}>Restore this version<//>
              </div>`
          : html`<p class="fo-hint">Ctrl+S saves a named version. Folio also keeps one every 10 minutes of editing.</p>
              <${Button} size="s" icon="plus" onClick=${saveVersion}>Save a version…<//>
              ${versions == null
                ? html`<${Spinner} size="s" />`
                : versions.length
                  ? html`<ul class="fo-versions">${versions.map(
                      (v) => html`<li key=${v.id}><button type="button" onClick=${() => setPreview(v)}>
                        <span class="fo-v-name">${v.name}</span>
                        <span class="fo-v-meta">${v.kind === 'auto' ? 'Automatic · ' : v.kind === 'backup' ? 'Kept before a restore · ' : ''}${formatRelative(v.savedAt)} · ${v.words ?? 0} words</span>
                      </button></li>`
                    )}</ul>`
                  : html`<p class="fo-hint">No versions of this document yet.</p>`}`}
      </aside>`}
    </div>

    <div class="fo-status" aria-live="off">
      <span>${stats.words} ${stats.words === 1 ? 'word' : 'words'}</span>
      <span>${stats.chars} ${stats.chars === 1 ? 'character' : 'characters'}</span>
      <span>${stats.words ? (minutes <= 1 ? '1 min read' : `${minutes} min read`) : '0 min read'}</span>
      <span>${stats.pages} ${stats.pages === 1 ? 'page' : 'pages'}</span>
      <${MenuButton} label=${`${page.size === 'letter' ? 'Letter' : 'A4'} · ${page.margins} margins`} items=${pageMenu} variant="quiet" size="s" align="end" class="fo-pagepick" />
      <span class="fo-spacer"></span>
      <span class=${`fo-save fo-save-${save.state}`} title=${save.message} role="status">${saveLabel}${save.message ? ` — ${save.message}` : ''}</span>
      ${save.state === 'error' && html`<${Button} size="s" variant="quiet" onClick=${() => saveNow()}>Retry<//>`}
    </div>

    <${Dialog} open=${!!linkDlg} title=${linkDlg?.editing ? 'Edit link' : 'Insert link'} onClose=${() => (setLinkDlg(null), refocus())}
      footer=${html`${linkDlg?.editing && html`<${Button} variant="danger" onClick=${removeLink}>Remove link<//>`}
        ${linkDlg?.editing && normUrl(linkDlg.href) && html`<${Button} icon="external" onClick=${() => window.open(normUrl(linkDlg.href), '_blank', 'noopener,noreferrer')}>Open link<//>`}
        <${Button} onClick=${() => (setLinkDlg(null), refocus())}>Cancel<//><${Button} variant="primary" onClick=${applyLink}>${linkDlg?.editing ? 'Save' : 'Insert'}<//>`}>
      ${linkDlg &&
      html`<form class="fo-form" onSubmit=${(e) => (e.preventDefault(), applyLink())}>
        <${TextField} label="Web or email address" name="href" value=${linkDlg.href} onChange=${(v) => setLinkDlg({ ...linkDlg, href: v, error: '' })} error=${linkDlg.error} data-autofocus="" />
        <${TextField} label="Text to show" name="text" value=${linkDlg.text} onChange=${(v) => setLinkDlg({ ...linkDlg, text: v })} hint="Leave as it is to keep the selected text." />
        <button type="submit" hidden></button>
      </form>`}
    <//>

    <${Dialog} open=${!!tableDlg} title="Insert table" onClose=${() => (setTableDlg(null), refocus())}
      footer=${html`<${Button} onClick=${() => (setTableDlg(null), refocus())}>Cancel<//><${Button} variant="primary" onClick=${() => insertTable(tableDlg.rows, tableDlg.cols)}>Insert<//>`}>
      ${tableDlg &&
      html`<form class="fo-form fo-form-row" onSubmit=${(e) => (e.preventDefault(), insertTable(tableDlg.rows, tableDlg.cols))}>
        <${TextField} label="Rows" type="number" name="rows" min="1" max="40" value=${String(tableDlg.rows)} onChange=${(v) => setTableDlg({ ...tableDlg, rows: v })} onFocus=${(e) => e.target.select()} data-autofocus="" />
        <${TextField} label="Columns" type="number" name="cols" min="1" max="12" value=${String(tableDlg.cols)} onChange=${(v) => setTableDlg({ ...tableDlg, cols: v })} onFocus=${(e) => e.target.select()} />
        <button type="submit" hidden></button>
      </form>`}
    <//>
  </div>`;
}
