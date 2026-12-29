// Proscenio: slides. A deck is a .deck file (JSON) in the person's files.
import { html, render, useEffect, useLayoutEffect, useMemo, useRef, useState } from '/os/lib.js';
import { api, clientId } from '/os/api.js';
import { Button, IconButton, MenuButton, Select, TextArea, EmptyState, Spinner, prompt, confirm, toast, showContextMenu } from '/ui/index.js';
import { openFileDialog, saveFileDialog } from '/ui/files.js';
import {
  EXT, DIR, W, H, IMAGE_EXTS, SIZES, LAYOUTS, LAYOUT_OPTIONS, THEME_OPTIONS,
  newId, newSlide, emptyDeck, cleanHtml, parseDeck, serialize, imgUrl, plainText, Slide, slideCss, deckPage,
} from './deck.js';

const SAVE_DELAY = 700;
const enc = encodeURIComponent;
const baseName = (p) => String(p || '').split('/').pop();
const stem = (p) => baseName(p).replace(/\.deck$/i, '');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const inText = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

function addSlideCss(doc = document) {
  if (doc.querySelector('style[data-proscenio]')) return;
  const st = doc.createElement('style');
  st.setAttribute('data-proscenio', '');
  st.textContent = slideCss();
  doc.head.appendChild(st);
}

// A contentEditable block that never re-renders while the person types (no cursor jumps).
function Editable({ value, ph, onInput, onFocus, onKeyDown }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && el.innerHTML !== (value || '')) el.innerHTML = value || '';
  });
  return html`<div
    ref=${ref}
    class="pr-text"
    contentEditable="true"
    role="textbox"
    aria-multiline="true"
    aria-label=${ph}
    data-ph=${ph}
    spellcheck="true"
    onInput=${(e) => {
      const el = e.currentTarget;
      onInput(el.textContent.trim() === '' && !el.querySelector('li') ? '' : el.innerHTML);
    }}
    onFocus=${onFocus}
    onKeyDown=${onKeyDown}
    onPaste=${(e) => {
      e.preventDefault();
      document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
    }}
  ></div>`;
}

function Scaled({ k, children }) {
  return html`<div class="pr-scaled" style=${{ width: W * k + 'px', height: H * k + 'px' }}>
    <div style=${{ width: W + 'px', height: H + 'px', transform: `scale(${k})`, transformOrigin: '0 0' }}>${children}</div>
  </div>`;
}

export default function Proscenio({ win, os, args }) {
  const origin = useMemo(() => `${clientId}.${win.id}`.slice(0, 100), []);
  const mut = { headers: { 'X-Client-Id': origin } };
  const rootRef = useRef();
  const stageRef = useRef();
  const [, setTick] = useState(0);
  const bump = () => setTick((t) => t + 1);
  const R = useRef(null);
  if (!R.current) {
    R.current = {
      deck: null, path: null, mtime: null, savedKey: null, running: null, again: false, timer: null, readOnly: false,
      conflict: false, force: false, cur: 0, past: [], future: [], typing: null, selImg: null, block: null, drag: null, drop: null,
    };
  }
  const S = R.current;
  const [status, setStatus] = useState({ state: 'saved', message: '' });
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [external, setExternal] = useState(null);
  const [decks, setDecks] = useState(null);
  const [k, setK] = useState(0.5);
  const [show, setShow] = useState(null); // { i, notes, presenter }
  const showRef = useRef(null);
  showRef.current = show;

  useEffect(() => addSlideCss(), []);

  // ---------- size of the canvas ----------
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setK(Math.max(0.1, Math.min((r.width - 48) / W, (r.height - 48) / H)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [!!S.deck]);

  // ---------- saving (whole document, debounced, one queued save, ifMtime) ----------
  const keyOf = () => (S.deck ? serialize(S.deck) : '');
  const isDirty = () => !!S.deck && !S.readOnly && keyOf() !== S.savedKey;
  function showState(state, message = '') {
    setStatus((s) => (s.state === state && s.message === message ? s : { state, message }));
    win.setDirty(state !== 'saved');
  }
  function saveSoon() {
    if (!S.deck || S.readOnly) return;
    if (S.conflict) return showState('conflict', 'Changed somewhere else');
    showState('saving');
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
    if (!S.deck || S.readOnly || (S.conflict && !S.force)) return Promise.resolve();
    const path = S.path;
    S.running = (async () => {
      await null;
      try {
        do {
          if (S.path !== path) break;
          S.again = false;
          const key = keyOf();
          if (key === S.savedKey && !S.force) break;
          showState('saving');
          const q = S.force || S.mtime == null ? '&overwrite=1' : '&ifMtime=' + S.mtime;
          const entry = await api.put('/api/fs/write?path=' + enc(path) + q, key, mut);
          S.force = false;
          S.mtime = entry.mtime;
          S.savedKey = key;
        } while (S.path === path && (S.again || keyOf() !== S.savedKey));
        if (S.path === path) showState(isDirty() ? 'saving' : 'saved');
      } catch (err) {
        if (S.path !== path) return;
        if (err.code === 'conflict' || err.status === 409) {
          S.conflict = true;
          setExternal('conflict');
          showState('conflict', 'Changed somewhere else');
        } else {
          showState('error', err.status === 0 ? 'Cannot reach the server; trying again.' : err.message);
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
      await saveNow();
      if (S.running) await S.running;
      if (!isDirty()) win.setDirty(false);
      closePresenter();
      return true;
    });
    return () => {
      window.removeEventListener('pagehide', flush);
      offClose?.();
      if (isDirty()) saveNow();
      closePresenter();
      endShow();
    };
  }, []);

  // ---------- opening ----------
  async function openDeck(p) {
    if (S.path === p && S.deck) return;
    if (S.deck) await saveNow();
    setLoading(true);
    setLoadError('');
    try {
      const st = await api.get('/api/fs/stat?path=' + enc(p));
      const res = await api.request('GET', '/api/fs/read?path=' + enc(p), undefined, { raw: true });
      const text = await res.text();
      let deck, readOnly = false;
      try {
        deck = parseDeck(text);
      } catch {
        deck = emptyDeck();
        readOnly = true;
      }
      Object.assign(S, { deck, path: p, mtime: st.mtime, readOnly, conflict: false, force: false, cur: 0, past: [], future: [], selImg: null, block: null });
      S.savedKey = readOnly ? null : keyOf();
      if (readOnly) setLoadError(`“${baseName(p)}” is not a Proscenio deck, so Proscenio will not change it.`);
      setExternal(null);
      showState('saved');
      win.setArgs({ path: p });
      bump();
    } catch (err) {
      setLoadError(err.status === 404 ? `“${baseName(p)}” is no longer there. It may have been moved or deleted.` : `The deck could not be opened: ${err.message}`);
      S.deck = null;
      S.path = null;
      listDecks();
      bump();
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (args.path) openDeck(args.path);
    else listDecks();
  }, [args.path]);
  useEffect(() => win.setTitle(S.path ? `Proscenio — ${baseName(S.path)}` : 'Proscenio'), [S.path]);

  async function listDecks() {
    try {
      const { entries } = await api.get('/api/fs/list?path=' + enc(DIR));
      setDecks(entries.filter((e) => e.type === 'file' && e.name.endsWith(EXT)).sort((a, b) => b.mtime - a.mtime));
    } catch {
      setDecks([]);
    }
  }

  async function newDeck() {
    const name = await prompt({
      title: 'New deck', label: 'Name', value: 'Untitled deck', confirmLabel: 'Create',
      validate: (s) => (!s.trim() ? 'A deck needs a name.' : /[/\\]/.test(s) ? 'A name cannot contain / or \\.' : null),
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
    if (exists && !(await confirm({ title: `Replace “${file}”?`, message: 'A deck with this name is already in Documents. Replacing it loses its slides.', confirmLabel: 'Replace', danger: true }))) return;
    try {
      await api.post('/api/fs/mkdir', { path: DIR, parents: true }).catch(() => {});
      const deck = emptyDeck();
      deck.slides[0].blocks.title = { html: cleanHtml(name.trim().replace(/\.deck$/i, '').replace(/[<>&]/g, '')) };
      await api.put('/api/fs/write?path=' + enc(p) + (exists ? '&overwrite=1' : ''), serialize(deck), mut);
      S.path = null;
      await openDeck(p);
    } catch (err) {
      toast(`The deck could not be made: ${err.message}`, { kind: 'error' });
    }
  }
  async function openDialog() {
    const [p] = (await openFileDialog({ title: 'Open deck', startIn: DIR, accept: [EXT] })) || [];
    if (p) openDeck(p);
  }

  // Changes made somewhere else.
  useEffect(
    () =>
      os.events.on('fs.changed', (e) => {
        if (!e || e.origin === origin) return;
        const paths = e.paths || [];
        if (!S.path) {
          if (paths.some((p) => p.endsWith(EXT))) listDecks();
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
          if (isDirty() || document.activeElement?.closest?.('.pr-canvas, .pr-panel')) {
            S.conflict = true;
            setExternal('conflict');
            showState('conflict', 'Changed somewhere else');
          } else reloadTheirs(true);
        }
      }),
    []
  );
  async function reloadTheirs(quiet) {
    try {
      const st = await api.get('/api/fs/stat?path=' + enc(S.path));
      const res = await api.request('GET', '/api/fs/read?path=' + enc(S.path), undefined, { raw: true });
      const deck = parseDeck(await res.text());
      Object.assign(S, { deck, mtime: st.mtime, conflict: false, force: false, cur: clamp(S.cur, 0, deck.slides.length - 1), selImg: null });
      S.savedKey = keyOf();
      setExternal(null);
      showState('saved');
      bump();
      if (!quiet) toast('Loaded the newer version of the deck.');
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

  // ---------- changes and undo ----------
  function snap() {
    S.past.push(keyOf());
    if (S.past.length > 200) S.past.shift();
    S.future = [];
    clearTimeout(S.typing);
    S.typing = null;
  }
  function change(fn, { typing = false } = {}) {
    if (!S.deck || S.readOnly) return;
    if (typing) {
      if (!S.typing) {
        S.past.push(keyOf());
        S.future = [];
      }
      clearTimeout(S.typing);
      S.typing = setTimeout(() => (S.typing = null), 900);
    } else snap();
    fn(S.deck);
    bump();
    saveSoon();
  }
  function restore(text) {
    S.deck = parseDeck(text);
    S.cur = clamp(S.cur, 0, S.deck.slides.length - 1);
    S.selImg = null;
    bump();
    saveSoon();
  }
  function undo() {
    if (!S.past.length) return;
    clearTimeout(S.typing);
    S.typing = null;
    S.future.push(keyOf());
    restore(S.past.pop());
  }
  function redo() {
    if (!S.future.length) return;
    S.past.push(keyOf());
    restore(S.future.pop());
  }

  const slide = () => S.deck?.slides[S.cur];
  function select(i) {
    S.cur = clamp(i, 0, S.deck.slides.length - 1);
    S.selImg = null;
    S.block = null;
    bump();
  }
  function addSlide(layout) {
    change((d) => d.slides.splice(S.cur + 1, 0, newSlide(layout)));
    select(S.cur + 1);
  }
  function duplicateSlide(i = S.cur) {
    change((d) => {
      const copy = JSON.parse(JSON.stringify(d.slides[i]));
      copy.id = newId();
      copy.images = copy.images.map((m) => ({ ...m, id: newId('i') }));
      d.slides.splice(i + 1, 0, copy);
    });
    select(i + 1);
  }
  async function deleteSlide(i = S.cur) {
    if (S.deck.slides.length < 2) return;
    change((d) => d.slides.splice(i, 1));
    select(Math.min(i, S.deck.slides.length - 1));
    toast('Slide deleted.', { action: { label: 'Undo', onClick: undo } });
  }
  function moveSlide(from, to) {
    to = clamp(to, 0, S.deck.slides.length - 1);
    if (from === to) return;
    change((d) => {
      const [s] = d.slides.splice(from, 1);
      d.slides.splice(to, 0, s);
    });
    select(to);
  }
  function setBlock(key, h) {
    change((d) => {
      const s = d.slides[S.cur];
      s.blocks[key] = { ...(s.blocks[key] || {}), html: h };
    }, { typing: true });
  }
  function setBlockSize(size) {
    const key = S.block;
    const L = LAYOUTS[slide().layout];
    if (!key || !L.blocks[key]) return;
    change((d) => {
      const s = d.slides[S.cur];
      s.blocks[key] = { ...(s.blocks[key] || { html: '' }), size };
    });
  }
  function setLayout(layout) {
    change((d) => {
      const s = d.slides[S.cur];
      // Keep the text when the new layout has a block of the same name; carry body text into the first free block.
      const old = s.blocks;
      const next = {};
      const keys = Object.keys(LAYOUTS[layout].blocks);
      for (const key of keys) if (old[key]) next[key] = old[key];
      const left = Object.keys(old).filter((key) => !next[key] && old[key]?.html);
      for (const key of keys) if (!next[key] && left.length) next[key] = old[left.shift()];
      for (const key of left) next[key] = old[key]; // kept in the file so switching back restores it
      s.blocks = next;
      s.layout = layout;
      const spec = LAYOUTS[layout].image;
      if (spec && s.images.length === 1) Object.assign(s.images[0], fitBox(spec, s.images[0].w * W / (s.images[0].h * H)));
    });
  }
  function setTheme(theme) {
    change((d) => (d.theme = theme));
  }
  function setNotes(text) {
    change((d) => (d.slides[S.cur].notes = text), { typing: true });
  }

  // ---------- images ----------
  function fitBox(box, ratio) {
    let w = box.w, h = (box.w * W) / ratio / H;
    if (h > box.h) {
      h = box.h;
      w = (box.h * H * ratio) / W;
    }
    return { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
  }
  async function addImage() {
    const [p] = (await openFileDialog({ title: 'Insert image', startIn: '/Pictures', accept: IMAGE_EXTS })) || [];
    if (!p) return;
    const ratio = await new Promise((res) => {
      const im = new Image();
      im.onload = () => res(im.naturalWidth && im.naturalHeight ? im.naturalWidth / im.naturalHeight : 4 / 3);
      im.onerror = () => res(null);
      im.src = imgUrl(p);
    });
    if (ratio == null) return toast(`“${baseName(p)}” could not be read as a picture.`, { kind: 'error' });
    const s = slide();
    const spec = LAYOUTS[s.layout].image && !s.images.length ? LAYOUTS[s.layout].image : { x: 0.52, y: 0.24, w: 0.42, h: 0.66 };
    const img = { id: newId('i'), path: p, ...fitBox(spec, ratio) };
    change((d) => d.slides[S.cur].images.push(img));
    S.selImg = img.id;
    bump();
  }
  function removeImage(id = S.selImg) {
    if (!id) return;
    change((d) => (d.slides[S.cur].images = d.slides[S.cur].images.filter((m) => m.id !== id)));
    S.selImg = null;
    bump();
  }
  function startImage(e, img, mode) {
    if (e.button !== 0 || S.readOnly) return;
    e.preventDefault();
    e.stopPropagation();
    document.activeElement?.blur?.();
    rootRef.current?.focus({ preventScroll: true });
    S.selImg = img.id;
    const d0 = { px: e.clientX, py: e.clientY, x: img.x, y: img.y, w: img.w, h: img.h, moved: false };
    const move = (ev) => {
      const dx = (ev.clientX - d0.px) / k / W;
      const dy = (ev.clientY - d0.py) / k / H;
      if (!d0.moved && Math.abs(ev.clientX - d0.px) + Math.abs(ev.clientY - d0.py) < 3) return;
      if (!d0.moved) {
        snap();
        d0.moved = true;
      }
      const m = S.deck.slides[S.cur].images.find((x) => x.id === img.id);
      if (!m) return;
      if (mode === 'move') {
        m.x = clamp(d0.x + dx, -m.w + 0.04, 0.96);
        m.y = clamp(d0.y + dy, -m.h + 0.04, 0.96);
      } else {
        const ratio = (d0.w * W) / (d0.h * H);
        const w = clamp(d0.w + dx, 0.05, 1.5);
        m.w = w;
        m.h = (w * W) / ratio / H;
      }
      bump();
    };
    const up = () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      if (d0.moved) saveSoon();
      bump();
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    bump();
  }

  // ---------- sorter drag to reorder ----------
  function startThumb(e, i) {
    if (e.button !== 0) return;
    const y0 = e.clientY;
    const list = e.currentTarget.closest('.pr-sorter__list');
    let moved = false;
    const at = (y) => {
      const rows = [...list.querySelectorAll('.pr-thumb')];
      let to = rows.length - 1;
      for (let j = 0; j < rows.length; j++) {
        const r = rows[j].getBoundingClientRect();
        if (y < r.top + r.height / 2) {
          to = j;
          break;
        }
      }
      return to;
    };
    const move = (ev) => {
      if (!moved && Math.abs(ev.clientY - y0) < 6) return;
      moved = true;
      S.drag = i;
      S.drop = at(ev.clientY);
      bump();
    };
    const up = (ev) => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      if (moved) {
        let to = at(ev.clientY);
        if (to > i) to -= 1;
        S.drag = S.drop = null;
        if (ev.clientY > list.lastElementChild?.getBoundingClientRect().bottom) to = S.deck.slides.length - 1;
        moveSlide(i, to);
      }
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  }
  function thumbMenu(e, i) {
    e.preventDefault();
    select(i);
    showContextMenu(e, [
      { label: 'Duplicate', icon: 'copy', onClick: () => duplicateSlide(i) },
      { label: 'Move up', icon: 'arrow-up', disabled: i === 0, onClick: () => moveSlide(i, i - 1) },
      { label: 'Move down', icon: 'arrow-down', disabled: i === S.deck.slides.length - 1, onClick: () => moveSlide(i, i + 1) },
      '-',
      { label: 'Delete slide', icon: 'trash', danger: true, disabled: S.deck.slides.length < 2, onClick: () => deleteSlide(i) },
    ]);
  }

  // ---------- keyboard in the editor ----------
  useEffect(() => {
    if (!win.focused) return undefined;
    const onKey = (e) => {
      if (showRef.current || !S.deck) return;
      if (!rootRef.current?.contains(document.activeElement) && document.activeElement !== document.body) return;
      const mod = e.ctrlKey || e.metaKey;
      const t = e.target;
      if (mod && !e.altKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      } else if (mod && !e.altKey && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (inText(t)) {
        return;
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && S.selImg) {
        e.preventDefault();
        removeImage();
      } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        moveSlide(S.cur, S.cur + (e.key === 'ArrowUp' ? -1 : 1));
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        select(S.cur - 1);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        select(S.cur + 1);
      } else if (e.key === 'F5' || (mod && e.key === 'Enter')) {
        e.preventDefault();
        startShow(e.shiftKey ? S.cur : 0);
      } else if (e.key === 'Escape' && S.selImg) {
        S.selImg = null;
        bump();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [win.focused]);

  // ---------- present ----------
  const showHost = useRef(null);
  function startShow(i = 0, presenter = false) {
    if (!S.deck) return;
    document.activeElement?.blur?.();
    setShow({ i: clamp(i, 0, S.deck.slides.length - 1), notes: false, started: Date.now() });
    // With the presenter view the browser would leave full screen as soon as the second window opens,
    // so the show stays a page-filling layer there; F makes it full screen on the audience screen.
    if (presenter) openPresenter();
    else fullScreen(true);
  }
  function fullScreen(on) {
    const el = document.documentElement;
    if (on && el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(() => {});
    if (!on && document.fullscreenElement) {
      S.selfExit = true;
      document.exitFullscreen().catch(() => {});
    }
  }
  function endShow() {
    setShow(null);
    fullScreen(false);
  }
  function go(delta) {
    setShow((s) => (s ? { ...s, i: clamp(s.i + delta, 0, S.deck.slides.length) } : s));
  }
  function goTo(i) {
    setShow((s) => (s ? { ...s, i: clamp(i, 0, S.deck.slides.length) } : s));
  }
  useEffect(() => {
    if (!show) return undefined;
    const onKey = (e) => {
      const key = e.key;
      let used = true;
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(key)) go(1);
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(key)) go(-1);
      else if (key === 'Home') goTo(0);
      else if (key === 'End') goTo(S.deck.slides.length - 1);
      else if (key === 'n' || key === 'N') setShow((s) => s && { ...s, notes: !s.notes });
      else if ((key === 'f' || key === 'F') && !e.ctrlKey && !e.metaKey) fullScreen(!document.fullscreenElement);
      else if (key === 'Escape') endShow();
      else used = false;
      if (used) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const onResize = () => bump();
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onResize);
    S.showKey = onKey;
    return () => {
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onResize);
    };
  }, [!!show]);
  // Leaving full screen with the browser's Escape ends the show; an exit we asked for (F, End show) does not.
  useEffect(() => {
    const onFs = () => {
      if (document.fullscreenElement) return;
      if (S.selfExit) S.selfExit = false;
      else if (showRef.current) setShow(null);
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // The show is drawn into a layer on <body>, above every window.
  useLayoutEffect(() => {
    if (!show || !S.deck) {
      if (showHost.current) {
        render(null, showHost.current);
        showHost.current.remove();
        showHost.current = null;
      }
      return;
    }
    if (!showHost.current) {
      showHost.current = document.createElement('div');
      showHost.current.className = 'pr-show-layer';
      document.body.appendChild(showHost.current);
    }
    const n = S.deck.slides.length;
    const s = S.deck.slides[show.i];
    const kk = Math.min(window.innerWidth / W, window.innerHeight / H);
    render(
      html`<div class="pr-show" role="dialog" aria-label="Presentation" onClick=${() => go(1)} onContextMenu=${(e) => { e.preventDefault(); go(-1); }}>
        ${s
          ? html`<${Scaled} k=${kk}><${Slide} deck=${S.deck} slide=${s} /><//>`
          : html`<div class="pr-show__end">End of the presentation. Press Escape to leave.</div>`}
        <div class="pr-show__count" aria-live="polite">${Math.min(show.i + 1, n)} / ${n}</div>
        ${show.notes && s && html`<div class="pr-show__notes"><strong>Notes</strong><div>${s.notes || 'No notes for this slide.'}</div></div>`}
      </div>`,
      showHost.current
    );
  });

  // ---------- presenter view (second window) ----------
  const pres = useRef(null); // { w, timer }
  function openPresenter() {
    let w = pres.current?.w;
    if (!w || w.closed) {
      w = window.open('', `proscenio-presenter-${win.id}`, 'popup,width=1100,height=720');
      if (!w) {
        toast('The browser blocked the presenter window. Allow pop-ups for this site and try again.', { kind: 'warning' });
        return;
      }
      const theme = document.documentElement.getAttribute('data-theme') || '';
      const links = [...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => `<link rel="stylesheet" href="${l.href}">`).join('');
      w.document.open();
      w.document.write(`<!doctype html><html data-theme="${theme}"><head><meta charset="utf-8"><title>Presenter view — ${stem(S.path).replace(/[<>&"]/g, '')}</title>${links}</head><body class="pr-presenter-body"><div id="pv"></div></body></html>`);
      w.document.close();
      addSlideCss(w.document);
      const key = (e) => S.showKey?.(e);
      w.addEventListener('keydown', key, true);
      w.addEventListener('pagehide', () => {
        if (pres.current?.w === w) pres.current = null;
      });
      pres.current = { w, timer: setInterval(() => drawPresenter(), 1000) };
      window.__proscenioPresenter = w;
    }
    w.focus();
    drawPresenter();
  }
  function closePresenter() {
    const p = pres.current;
    if (!p) return;
    clearInterval(p.timer);
    try {
      render(null, p.w.document.getElementById('pv'));
      p.w.close();
    } catch {
      /* gone */
    }
    pres.current = null;
  }
  function drawPresenter() {
    const p = pres.current;
    if (!p || p.w.closed) {
      if (p) clearInterval(p.timer);
      pres.current = null;
      return;
    }
    const host = p.w.document.getElementById('pv');
    const sh = showRef.current;
    if (!host || !S.deck) return;
    const n = S.deck.slides.length;
    const i = sh ? sh.i : S.cur;
    const cur = S.deck.slides[i];
    const next = S.deck.slides[i + 1];
    const secs = sh ? Math.floor((Date.now() - sh.started) / 1000) : 0;
    const clock = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`;
    render(
      html`<div class="pr-pv">
        <div class="pr-pv__bar">
          <strong>${stem(S.path)}</strong>
          <span class="pr-pv__count">Slide ${Math.min(i + 1, n)} of ${n}</span>
          <span class="pr-pv__timer" aria-label="Time presenting">${sh ? clock : 'Not presenting'}</span>
          <span class="pr-pv__spacer"></span>
          ${sh
            ? html`<button type="button" class="st-btn st-btn--default st-btn--s" onClick=${() => go(-1)}>Previous</button>
                <button type="button" class="st-btn st-btn--primary st-btn--s" onClick=${() => go(1)}>Next</button>
                <button type="button" class="st-btn st-btn--default st-btn--s" onClick=${() => setShow((s) => s && { ...s, started: Date.now() })}>Reset timer</button>
                <button type="button" class="st-btn st-btn--danger st-btn--s" onClick=${endShow}>End show</button>`
            : html`<button type="button" class="st-btn st-btn--primary st-btn--s" onClick=${() => startShow(S.cur)}>Start the show</button>`}
        </div>
        <div class="pr-pv__main">
          <div class="pr-pv__now"><div class="pr-pv__label">Now</div>
            ${cur ? html`<${Scaled} k=${0.5}><${Slide} deck=${S.deck} slide=${cur} /><//>` : html`<div class="pr-pv__end">End of the presentation</div>`}
          </div>
          <div class="pr-pv__side">
            <div class="pr-pv__label">Next</div>
            ${next ? html`<${Scaled} k=${0.25}><${Slide} deck=${S.deck} slide=${next} /><//>` : html`<div class="pr-pv__end pr-pv__end--s">${cur ? 'Last slide' : ''}</div>`}
            <div class="pr-pv__label">Notes</div>
            <div class="pr-pv__notes">${cur?.notes || 'No notes for this slide.'}</div>
          </div>
        </div>
      </div>`,
      host
    );
  }
  useEffect(() => {
    drawPresenter();
  });

  // ---------- export ----------
  async function slidesMarkup(inline) {
    const cache = new Map();
    if (inline) {
      for (const s of S.deck.slides)
        for (const m of s.images) {
          if (cache.has(m.path)) continue;
          try {
            const res = await api.request('GET', '/api/fs/read?path=' + enc(m.path), undefined, { raw: true });
            const blob = await res.blob();
            cache.set(m.path, await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); }));
          } catch {
            cache.set(m.path, '');
          }
        }
    }
    const box = document.createElement('div');
    return S.deck.slides.map((s) => {
      render(html`<${Slide} deck=${S.deck} slide=${{ ...s, blocks: Object.fromEntries(Object.entries(s.blocks).map(([kk, b]) => [kk, { ...b, html: cleanHtml(b.html) }])) }} srcFor=${inline ? (p) => cache.get(p) || '' : null} />`, box);
      const out = box.innerHTML;
      render(null, box);
      return out;
    });
  }
  async function exportHtml() {
    await saveNow();
    const target = await saveFileDialog({ title: 'Export as HTML', startIn: DIR, suggestedName: stem(S.path) + '.html', accept: ['.html'] });
    if (!target) return;
    try {
      const page = deckPage(stem(S.path), S.deck, await slidesMarkup(true));
      await api.put('/api/fs/write?path=' + enc(target) + '&overwrite=1', page, mut);
      toast(`Exported to ${target}.`, { kind: 'success' });
    } catch (err) {
      toast(`The export failed: ${err.message}`, { kind: 'error' });
    }
  }
  async function printPdf() {
    const page = deckPage(stem(S.path), S.deck, await slidesMarkup(true), 'print');
    const frame = document.createElement('iframe');
    frame.className = 'pr-print-frame';
    frame.setAttribute('aria-hidden', 'true');
    document.body.appendChild(frame);
    frame.srcdoc = page;
    frame.onload = () => {
      const w = frame.contentWindow;
      const imgs = [...frame.contentDocument.images];
      Promise.all(imgs.map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; })))).then(() => {
        w.focus();
        w.print();
        setTimeout(() => frame.remove(), 1000);
      });
    };
  }

  // ---------- render ----------
  const d = S.deck;
  if (!d) {
    return html`<div class="pr-app pr-start" ref=${rootRef} tabindex="-1">
      ${loading
        ? html`<div class="pr-center"><${Spinner} /></div>`
        : html`<div class="pr-start__inner">
            ${loadError && html`<p class="pr-error" role="alert">${loadError}</p>`}
            <h2 class="pr-start__title">Proscenio</h2>
            <p class="pr-start__text">Slides for talks and lessons. Decks are saved in Documents.</p>
            <div class="pr-start__actions">
              <${Button} variant="primary" icon="plus" onClick=${newDeck}>New deck<//>
              <${Button} icon="folder" onClick=${openDialog}>Open…<//>
            </div>
            ${decks == null
              ? html`<${Spinner} />`
              : decks.length
                ? html`<ul class="pr-start__list" aria-label="Decks in Documents">
                    ${decks.map((f) => html`<li key=${f.path}><button type="button" class="pr-start__deck" onClick=${() => openDeck(f.path)}>
                      <img src="/theme/icons/apps/proscenio.svg" alt="" width="20" height="20" /><span>${stem(f.name)}</span></button></li>`)}
                  </ul>`
                : html`<${EmptyState} icon="presentation" title="No decks yet" text="Make a deck with New deck." />`}
          </div>`}
    </div>`;
  }

  const s = d.slides[S.cur] || d.slides[0];
  const L = LAYOUTS[s.layout];
  const blockKey = S.block && L.blocks[S.block] ? S.block : null;
  const blockSize = blockKey ? s.blocks[blockKey]?.size || L.blocks[blockKey].size : '';
  const selImg = s.images.find((m) => m.id === S.selImg);
  const ro = S.readOnly;
  const editor = {
    renderBlock: (key, spec, style, cls) => html`<div key=${s.id + key} class=${cls + ' pr-editable' + (S.block === key ? ' is-active' : '')} style=${style}>
      ${ro
        ? html`<div class="pr-text" dangerouslySetInnerHTML=${{ __html: s.blocks[key]?.html || '' }}></div>`
        : html`<${Editable}
            value=${s.blocks[key]?.html || ''}
            ph=${spec.ph}
            onInput=${(h) => setBlock(key, h)}
            onFocus=${() => {
              S.block = key;
              S.selImg = null;
              bump();
            }}
            onKeyDown=${(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                e.currentTarget.blur();
                rootRef.current?.focus({ preventScroll: true });
              }
            }}
          />`}
    </div>`,
    renderImage: (img) => html`<div
      key=${img.id}
      class=${'pr-imgbox' + (S.selImg === img.id ? ' is-selected' : '')}
      style=${{ left: img.x * 100 + '%', top: img.y * 100 + '%', width: img.w * 100 + '%', height: img.h * 100 + '%' }}
      onPointerDown=${(e) => startImage(e, img, 'move')}
      title=${baseName(img.path)}
    >
      <img src=${imgUrl(img.path)} alt=${baseName(img.path)} draggable="false" />
      ${S.selImg === img.id && !ro && html`<span class="pr-handle" role="presentation" style=${{ transform: `scale(${1 / k})` }} onPointerDown=${(e) => startImage(e, img, 'resize')}></span>`}
    </div>`,
  };
  const keepFocus = (e) => e.preventDefault();
  const exec = (cmd) => {
    document.execCommand(cmd);
  };
  const saveLabel = { saved: 'Saved', saving: 'Saving…', error: 'Not saved', conflict: 'Not saved' }[status.state];

  return html`<div class="pr-app" ref=${rootRef} tabindex="-1">
    <div class="pr-toolbar" role="toolbar" aria-label="Deck">
      <${MenuButton} label="Add slide" icon="plus" size="s" items=${LAYOUT_OPTIONS.map((o) => ({ label: o.label, onClick: () => addSlide(o.value) }))} disabled=${ro} />
      <${IconButton} icon="copy" label="Duplicate slide" size="s" onClick=${() => duplicateSlide()} disabled=${ro} />
      <${IconButton} icon="trash" label="Delete slide" size="s" onClick=${() => deleteSlide()} disabled=${ro || d.slides.length < 2} />
      <span class="pr-sep"></span>
      <span class="pr-fmt" onMouseDown=${keepFocus}>
        <${IconButton} icon="bold" label="Bold (Ctrl+B)" size="s" onClick=${() => exec('bold')} disabled=${!blockKey} />
        <${IconButton} icon="italic" label="Italic (Ctrl+I)" size="s" onClick=${() => exec('italic')} disabled=${!blockKey} />
        <${IconButton} icon="list-bullet" label="Bullets" size="s" onClick=${() => exec('insertUnorderedList')} disabled=${!blockKey} />
      </span>
      <${Select} class="pr-size" label="Text size" value=${blockSize} onChange=${setBlockSize} disabled=${!blockKey || ro}
        options=${blockKey ? SIZES : [{ value: '', label: 'Text size' }]} />
      <span class="pr-sep"></span>
      <${Button} size="s" icon="image" onClick=${addImage} disabled=${ro}>Image<//>
      <span class="pr-sep"></span>
      <${IconButton} icon="undo" label="Undo (Ctrl+Z)" size="s" onClick=${undo} disabled=${!S.past.length} />
      <${IconButton} icon="redo" label="Redo (Ctrl+Shift+Z)" size="s" onClick=${redo} disabled=${!S.future.length} />
      <span class="pr-spacer"></span>
      <span class=${'pr-status pr-status--' + status.state} role="status" title=${status.message}>${ro ? 'Read only' : saveLabel}</span>
      <${MenuButton} label="Export" icon="export" size="s" items=${[
        { label: 'HTML file…', icon: 'download', onClick: exportHtml },
        { label: 'Print or save as PDF…', icon: 'print', onClick: printPdf },
      ]} />
      <${Button} size="s" icon="monitor" onClick=${() => startShow(S.cur, true)}>Presenter view<//>
      <${Button} size="s" variant="primary" icon="play" onClick=${() => startShow(0)}>Present<//>
    </div>
    ${external === 'conflict' && html`<div class="pr-banner" role="alert">
      <span>This deck was changed somewhere else.</span>
      <${Button} size="s" onClick=${() => reloadTheirs(false)}>Load theirs<//>
      <${Button} size="s" variant="primary" onClick=${keepMine}>Keep mine<//>
    </div>`}
    ${external === 'gone' && html`<div class="pr-banner" role="alert"><span>This deck was moved to the Trash. Changes are no longer saved.</span></div>`}
    ${loadError && html`<div class="pr-banner" role="alert"><span>${loadError}</span></div>`}
    <div class="pr-body">
      <nav class="pr-sorter" aria-label="Slides">
        <ol class="pr-sorter__list">
          ${d.slides.map((sl, i) => html`<li key=${sl.id} class=${'pr-thumb' + (i === S.cur ? ' is-current' : '') + (S.drag === i ? ' is-dragging' : '') + (S.drop === i && S.drag != null ? ' is-drop' : '')}
              onPointerDown=${(e) => startThumb(e, i)} onContextMenu=${(e) => thumbMenu(e, i)}>
            <button type="button" class="pr-thumb__btn" aria-label=${`Slide ${i + 1}: ${plainText(sl.blocks.title?.html || sl.blocks.quote?.html || sl.blocks.caption?.html || '') || LAYOUTS[sl.layout].label}`}
              aria-current=${i === S.cur ? 'true' : undefined} onClick=${() => select(i)}>
              <span class="pr-thumb__n">${i + 1}</span>
              <${Scaled} k=${0.14}><${Slide} deck=${d} slide=${sl} /><//>
            </button>
          </li>`)}
        </ol>
      </nav>
      <main class="pr-stage" ref=${stageRef} onPointerDown=${(e) => {
        if (e.target === e.currentTarget && S.selImg) {
          S.selImg = null;
          bump();
        }
      }}>
        <div class="pr-canvas pr-edit" onPointerDown=${(e) => {
          if (!e.target.closest('.pr-imgbox') && S.selImg) {
            S.selImg = null;
            bump();
          }
        }}>
          <${Scaled} k=${k}><${Slide} deck=${d} slide=${s} editor=${editor} /><//>
        </div>
      </main>
      <aside class="pr-panel" aria-label="Slide settings">
        <${Select} label="Layout" value=${s.layout} onChange=${setLayout} options=${LAYOUT_OPTIONS} disabled=${ro} />
        <${Select} label="Theme (whole deck)" value=${d.theme} onChange=${setTheme} options=${THEME_OPTIONS} disabled=${ro} />
        ${selImg
          ? html`<div class="pr-panel__img">
              <span class="pr-panel__label">Image</span>
              <span class="pr-panel__name" title=${selImg.path}>${baseName(selImg.path)}</span>
              <span class="pr-hint">Drag to move it, drag the corner to resize.</span>
              <${Button} size="s" variant="danger" icon="trash" onClick=${() => removeImage()}>Remove image<//>
            </div>`
          : s.images.length
            ? html`<p class="pr-hint">Click an image on the slide to move, resize or remove it.</p>`
            : null}
        <${TextArea} class="pr-notes" label="Speaker notes" value=${s.notes} onChange=${setNotes} rows=${8} placeholder="What to say on this slide" disabled=${ro} />
        <p class="pr-hint">Present: arrows, Space or click to go on, N shows the notes, F full screen, Escape leaves.</p>
      </aside>
    </div>
  </div>`;
}
