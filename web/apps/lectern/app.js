// Lectern, the reader: a shelf of books from /Library and a calm reading view with pages or scrolling,
// Contents, themes, bookmarks, highlights with notes, find in book and reading progress kept on the server.
//   /api/data/lectern/progress/<bookId>  { path, title, author, block, percent, words, readAt }
//   /api/data/lectern/marks              { book, path, type: 'bookmark'|'highlight', b1, o1, b2, o2, text, colour, note }
// Reader preferences live in settings: app.lectern.size|leading|width|theme|view|pace.
import { html, h, useEffect, useLayoutEffect, useMemo, useRef, useState, Component } from '/os/lib.js';
import { api, clientId } from '/os/api.js';
import {
  Button, IconButton, Toolbar, ToolbarSpacer, ToolbarSeparator, EmptyState, Spinner, ProgressBar, Segmented, Slider,
  Popover, SearchField, Dialog, TextArea, toast, confirm, showContextMenu, openFileDialog, pigmentFor, PIGMENTS,
  formatRelative, formatDate, cx,
} from '/ui/index.js';
import { bookId, parseBook, peekBook, chapterAt } from './book.js';

const enc = encodeURIComponent;
const BOOK_RE = /\.(md|markdown|txt)$/i;
const GAP = 64;
const DEFAULTS = { size: 20, leading: 1.6, width: 66, theme: 'paper', view: 'pages', pace: 230 };
const KEY = (k) => `app.lectern.${k}`;
const THEMES = [{ value: 'paper', label: 'Paper' }, { value: 'sepia', label: 'Sepia' }, { value: 'night', label: 'Night' }];
const VIEWS = [{ value: 'pages', label: 'Pages' }, { value: 'scroll', label: 'Scroll' }];
const COLOUR_NAMES = { lapis: 'lapis blue', vermilion: 'vermilion', verdigris: 'verdigris', ochre: 'ochre', malachite: 'malachite green', murex: 'murex purple' };

const nameOf = (p) => String(p || '').split('/').pop();
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function readPrefs(os) {
  const out = {};
  for (const k of Object.keys(DEFAULTS)) {
    const v = os.settings.get(KEY(k));
    out[k] = v === undefined || v === null ? DEFAULTS[k] : v;
  }
  if (!THEMES.some((t) => t.value === out.theme)) out.theme = DEFAULTS.theme;
  if (!VIEWS.some((t) => t.value === out.view)) out.view = DEFAULTS.view;
  return out;
}

function timeLeft(words, pace) {
  const min = Math.round(words / Math.max(60, pace || DEFAULTS.pace));
  if (words <= 0) return '';
  if (min < 1) return 'less than a minute';
  if (min < 60) return `${min} min`;
  const hrs = Math.floor(min / 60);
  const rest = min % 60;
  return rest ? `${hrs} h ${rest} min` : `${hrs} h`;
}

async function readText(path, range) {
  const headers = range ? { Range: `bytes=0-${range - 1}` } : {};
  const res = await api.request('GET', `/api/fs/read?path=${enc(path)}`, undefined, { raw: true, headers });
  return res.text();
}

async function exists(path) {
  try {
    await api.get(`/api/fs/stat?path=${enc(path)}`);
    return true;
  } catch (err) {
    if (err.status === 404) return false;
    throw err;
  }
}

async function ensureFolder(path) {
  if (await exists(path)) return;
  await api.post('/api/fs/mkdir', { path, parents: true });
}

async function freeName(folder, name) {
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  let candidate = `${folder}/${name}`;
  for (let n = 2; await exists(candidate); n += 1) candidate = `${folder}/${base} (${n})${ext}`;
  return candidate;
}

async function listLibrary() {
  const out = [];
  let top;
  try {
    top = await api.get('/api/fs/list?path=/Library');
  } catch (err) {
    if (err.status === 404) return out;
    throw err;
  }
  const dirs = [];
  for (const e of top.entries) {
    if (e.type === 'file' && BOOK_RE.test(e.name)) out.push(e);
    else if (e.type === 'dir') dirs.push(e);
  }
  const inner = await Promise.all(dirs.slice(0, 20).map((d) => api.get(`/api/fs/list?path=${enc(d.path)}`).catch(() => ({ entries: [] }))));
  for (const r of inner) for (const e of r.entries) if (e.type === 'file' && BOOK_RE.test(e.name)) out.push(e);
  return out;
}

// ---------------------------------------------------------------- Shelf

const peeks = new Map(); // path|mtime -> { title, author }

function Shelf({ os, onOpen }) {
  const [books, setBooks] = useState(null);
  const [error, setError] = useState('');
  const timer = useRef(0);

  async function load() {
    try {
      const [lib, prog] = await Promise.all([listLibrary(), api.get('/api/data/lectern/progress')]);
      const byPath = new Map(prog.items.filter((p) => p.path).map((p) => [p.path, p]));
      const entries = new Map(lib.map((e) => [e.path, e]));
      const others = prog.items.filter((p) => p.path && !entries.has(p.path));
      const stats = await Promise.all(others.map((p) => api.get(`/api/fs/stat?path=${enc(p.path)}`).catch(() => null)));
      for (const st of stats) if (st && st.type === 'file') entries.set(st.path, st);
      const list = await Promise.all([...entries.values()].map(async (e) => {
        const p = byPath.get(e.path);
        // Progress saved before an author was found has author "": peek the book again.
        let meta = p && p.title && p.author ? { title: p.title, author: p.author } : peeks.get(`${e.path}|${e.mtime}`);
        if (!meta) {
          meta = await readText(e.path, 6000).then((t) => peekBook(t, e.path)).catch(() => ({ title: (p && p.title) || nameOf(e.path), author: '' }));
          peeks.set(`${e.path}|${e.mtime}`, meta);
        }
        return { path: e.path, title: meta.title, author: meta.author, percent: p ? p.percent || 0 : 0, readAt: p ? p.readAt || 0 : 0, inLibrary: e.path.startsWith('/Library/'), progressId: p ? p.id : null };
      }));
      list.sort((a, b) => b.readAt - a.readAt || a.title.localeCompare(b.title));
      setBooks(list);
      setError('');
    } catch (err) {
      setError(err.message || 'Could not load the library.');
      setBooks((b) => b || []);
    }
  }
  const soon = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(load, 250);
  };

  useEffect(() => {
    load();
    const off1 = os.events.on('fs.changed', (e) => {
      if ((e.paths || []).some((p) => typeof p === 'string' && (p === '/Library' || p.startsWith('/Library/')))) soon();
    });
    const off2 = os.events.on('data.changed', (e) => {
      if (e.app === 'lectern' && e.collection === 'progress') soon();
    });
    return () => {
      off1();
      off2();
      clearTimeout(timer.current);
    };
  }, []);

  async function add() {
    const picked = await openFileDialog({ title: 'Add to library', startIn: '/Documents', accept: ['.md', '.txt'], multiple: true });
    if (!picked || !picked.length) return;
    try {
      await ensureFolder('/Library');
      let added = 0;
      let last = '';
      for (const from of picked) {
        if (from.startsWith('/Library/')) {
          toast(`“${nameOf(from)}” is already in your library.`);
          continue;
        }
        const to = await freeName('/Library', nameOf(from));
        await api.post('/api/fs/copy', { from, to });
        added += 1;
        last = to;
      }
      if (added) toast(added === 1 ? `Added “${nameOf(last)}” to your library.` : `Added ${added} books to your library.`, { kind: 'success' });
      load();
    } catch (err) {
      toast(`Could not add to the library: ${err.message}`, { kind: 'error' });
    }
  }

  async function forget(b) {
    if (!b.progressId) return;
    const ok = await confirm({ title: `Forget your place in “${b.title}”?`, message: 'The book opens at the beginning next time. Bookmarks and highlights stay.', confirmLabel: 'Forget' });
    if (!ok) return;
    try {
      await api.del(`/api/data/lectern/progress/${b.progressId}`);
      load();
    } catch (err) {
      toast(`Could not forget the place: ${err.message}`, { kind: 'error' });
    }
  }

  const menu = (b) => [
    { label: 'Read', onClick: () => onOpen(b.path) },
    { label: 'Open in Commonplace', disabled: !/\.(md|markdown)$/i.test(b.path), onClick: () => os.openFile(b.path, { app: 'commonplace' }) },
    '-',
    { label: 'Forget reading place', disabled: !b.progressId, onClick: () => forget(b) },
  ];

  const status = (b) => {
    if (!b.readAt) return 'Not started';
    if (b.percent >= 0.995) return 'Finished';
    return `${Math.round(b.percent * 100)}% read`;
  };

  return html`<div class="lec-shelf">
    <${Toolbar} label="Library">
      <span class="lec-shelf__heading">Library</span>
      <${ToolbarSpacer} />
      <${Button} variant="primary" icon="plus" onClick=${add}>Add to library<//>
    <//>
    ${error && html`<p class="lec-error" role="alert">${error}</p>`}
    ${books === null
      ? html`<div class="lec-center"><${Spinner} size="m" /></div>`
      : books.length === 0
        ? html`<${EmptyState} icon="book" title="Your library is empty" text="Add a Markdown or text file and it appears here as a book." action=${{ label: 'Add to library', onClick: add }} />`
        : html`<ul class="lec-books" aria-label="Books">
          ${books.map((b) => html`<li class="lec-book" key=${b.path}>
            <button type="button" class="lec-cover" data-accent=${pigmentFor(b.title)} title=${b.path}
              aria-label=${`${b.title}${b.author ? ' by ' + b.author : ''}. ${status(b)}.`}
              onClick=${() => onOpen(b.path)} onContextMenu=${(e) => { e.preventDefault(); showContextMenu(e, menu(b)); }}>
              <span class="lec-cover__frame">
                <span class="lec-cover__title">${b.title}</span>
                <span class="lec-cover__rule" aria-hidden="true"></span>
                ${b.author && html`<span class="lec-cover__author">${b.author}</span>`}
              </span>
            </button>
            <div class="lec-book__meta">
              <span class="lec-book__title" title=${b.title}>${b.title}</span>
              <span class="lec-book__author">${b.author || nameOf(b.path)}</span>
              <div class="lec-book__bar" aria-hidden="true"><span style=${`width:${Math.round(b.percent * 100)}%`}></span></div>
              <span class="lec-book__status">${status(b)}${b.readAt ? ` · ${formatRelative(b.readAt)}` : ''}${b.inLibrary ? '' : ' · not in Library'}</span>
            </div>
          </li>`)}
        </ul>`}
  </div>`;
}

// ---------------------------------------------------------------- Reader text

function segments(block, ranges, theme) {
  if (!ranges.length) return block.text;
  const len = block.text.length;
  const cuts = new Set([0, len]);
  for (const r of ranges) {
    cuts.add(clamp(r.s, 0, len));
    cuts.add(clamp(r.e, 0, len));
  }
  const pts = [...cuts].sort((a, b) => a - b);
  const out = [];
  for (let k = 0; k < pts.length - 1; k += 1) {
    const s = pts[k];
    const e = pts[k + 1];
    if (e <= s) continue;
    const seg = block.text.slice(s, e);
    let em = false;
    let strong = false;
    let mark = null;
    let hit = 0;
    for (const r of ranges) {
      if (r.s <= s && r.e >= e) {
        if (r.kind === 'em') em = true;
        else if (r.kind === 'strong') strong = true;
        else if (r.kind === 'hl') mark = r.mark;
        else if (r.kind === 'hit') hit = Math.max(hit, r.cur ? 2 : 1);
      }
    }
    if (!em && !strong && !mark && !hit) {
      out.push(seg);
      continue;
    }
    out.push(html`<span class=${cx(em && 'lec-em', strong && 'lec-strong', mark && 'lec-hl', mark && mark.note && 'lec-hl--note', hit && 'lec-hit', hit === 2 && 'lec-hit--cur')}
      data-accent=${mark ? mark.colour : undefined} data-theme=${mark ? theme : undefined} data-mark=${mark ? mark.id : undefined}
      title=${mark && mark.note ? mark.note : undefined}>${seg}</span>`);
  }
  return out;
}

function renderBlocks(book, marks, hits, cur, theme) {
  const per = new Map();
  const add = (b, r) => {
    if (!per.has(b)) per.set(b, []);
    per.get(b).push(r);
  };
  book.blocks.forEach((b, i) => {
    for (const [s, e] of b.em) add(i, { s, e, kind: 'em' });
    for (const [s, e] of b.strong) add(i, { s, e, kind: 'strong' });
  });
  for (const m of marks) {
    if (m.type !== 'highlight') continue;
    for (let b = m.b1; b <= m.b2 && b < book.blocks.length; b += 1) {
      add(b, { s: b === m.b1 ? m.o1 : 0, e: b === m.b2 ? m.o2 : book.blocks[b].text.length, kind: 'hl', mark: m });
    }
  }
  hits.forEach((x, i) => add(x.b, { s: x.s, e: x.e, kind: 'hit', cur: i === cur }));
  const bookmarked = new Set(marks.filter((m) => m.type === 'bookmark').map((m) => m.b1));
  return book.blocks.map((b, i) => {
    const props = { 'data-b': i, key: i, class: cx(`lec-${b.type}`, b.byline && 'lec-byline', bookmarked.has(i) && 'lec-bookmarked') };
    if (b.type === 'hr') return h('hr', props);
    const tag = { h1: 'h1', h2: 'h2', h3: 'h3', quote: 'blockquote' }[b.type] || 'p';
    return h(tag, props, segments(b, per.get(i) || [], theme));
  });
}

// The text column only re-renders when its content or geometry changes, not on every page turn.
class Flow extends Component {
  shouldComponentUpdate(next) {
    return next.content !== this.props.content || next.style !== this.props.style || next.cls !== this.props.cls;
  }

  render({ content, style, cls, frameRef }) {
    return html`<div ref=${frameRef} class=${cls} style=${style} tabindex="-1" data-lec-flow="">${content}</div>`;
  }
}

// ---------------------------------------------------------------- Reader

function Reader({ os, win, path, onShelf }) {
  const id = useMemo(() => bookId(path), [path]);
  const [book, setBook] = useState(null);
  const [error, setError] = useState('');
  const [prefs, setPrefs] = useState(() => readPrefs(os));
  const [panel, setPanel] = useState(null); // 'contents' | 'notes' | null
  const [marks, setMarks] = useState([]);
  const [pos, setPos] = useState({ block: 0, page: 0, pages: 1, end: false, last: 0 });
  const [find, setFind] = useState({ open: false, q: '', at: -1 });
  const [sel, setSel] = useState(null);
  const [markPop, setMarkPop] = useState(null);
  const [note, setNote] = useState(null); // { mark, text }
  const [aa, setAa] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const rootRef = useRef();
  const stageRef = useRef();
  const frameRef = useRef();
  const findRef = useRef();
  const aaRef = useRef();
  const anchor = useRef(0); // the block to keep in view across layout changes
  const restored = useRef(false);
  const pending = useRef(null);
  const saveTimer = useRef(0);
  const prefTimer = useRef(0);
  const pace = useRef({ wpm: prefs.pace, block: null, at: 0 });
  const drafts = useRef(new Map());
  const hitJump = useRef(false);
  const live = useRef({});

  const paged = prefs.view === 'pages';
  const theme = prefs.theme === 'night' ? 'lamplight' : 'day';

  // ---- load the book, its progress and marks
  useEffect(() => {
    let gone = false;
    (async () => {
      try {
        const text = await readText(path);
        const b = parseBook(text, path);
        let prog = null;
        try {
          prog = await api.get(`/api/data/lectern/progress/${id}`);
        } catch (err) {
          if (err.status !== 404) throw err;
        }
        const { items } = await api.get('/api/data/lectern/marks');
        if (gone) return;
        anchor.current = prog ? clamp(Number(prog.block) || 0, 0, Math.max(0, b.blocks.length - 1)) : 0;
        setMarks(items.filter((m) => m.book === id));
        setBook(b);
      } catch (err) {
        if (gone) return;
        setError(err.status === 404 ? 'This book is not there any more. It may have been moved, renamed or put in the Trash.' : `Could not open the book: ${err.message}`);
      }
    })();
    return () => {
      gone = true;
    };
  }, [path]);

  useEffect(() => win.setTitle(book ? `Lectern — ${book.title}` : error ? 'Lectern' : `Lectern — ${nameOf(path)}`), [book, error]);

  // ---- live preferences and marks
  useEffect(() => {
    const offs = Object.keys(DEFAULTS).filter((k) => k !== 'pace').map((k) => os.settings.on(KEY(k), () => setPrefs((p) => ({ ...readPrefs(os), pace: p.pace }))));
    const offData = os.events.on('data.changed', (e) => {
      if (e.app !== 'lectern' || e.collection !== 'marks' || e.origin === clientId) return;
      if (e.op === 'delete') setMarks((ms) => ms.filter((m) => m.id !== e.id));
      else if (e.item && e.item.book === id) setMarks((ms) => [...ms.filter((m) => m.id !== e.id), e.item]);
    });
    return () => {
      offs.forEach((off) => off());
      offData();
    };
  }, [id]);

  const prefPending = useRef({});
  function flushPrefs() {
    clearTimeout(prefTimer.current);
    const all = prefPending.current;
    prefPending.current = {};
    if (Object.keys(all).length) os.settings.set(all).catch((err) => toast(`Could not keep the setting: ${err.message}`, { kind: 'error' }));
  }
  function setPref(k, v) {
    setPrefs((p) => ({ ...p, [k]: v }));
    prefPending.current[KEY(k)] = v;
    clearTimeout(prefTimer.current);
    prefTimer.current = setTimeout(flushPrefs, 300);
  }

  // ---- progress
  async function flushSave() {
    clearTimeout(saveTimer.current);
    const body = pending.current;
    if (!body) return;
    pending.current = null;
    try {
      await api.patch(`/api/data/lectern/progress/${id}`, body);
    } catch (err) {
      if (!pending.current) pending.current = body;
      saveTimer.current = setTimeout(flushSave, 5000);
    }
  }
  function scheduleSave(block, percent) {
    if (!book) return;
    pending.current = { path, title: book.title, author: book.author, block, percent: Math.round(percent * 10000) / 10000, words: book.words, readAt: Date.now() };
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(flushSave, 800);
  }
  useEffect(() => () => {
    flushSave();
    flushPrefs();
  }, []);
  useEffect(() => win.onBeforeClose(async () => {
    await flushSave();
  }), []);

  // ---- geometry
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return undefined;
    const measure = () => setBox((b) => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [!!book]);

  const avail = Math.max(220, box.w - 80);
  const measureW = Math.min(avail, Math.round(prefs.width * prefs.size * 0.5));
  const cols = paged && avail >= 2 * measureW + GAP ? 2 : 1;
  const frameW = cols * measureW + (cols - 1) * GAP;
  const frameH = Math.max(160, box.h - 64);
  const step = frameW + GAP;
  const textStyle = `font-size:${prefs.size}px;line-height:${prefs.leading};`;
  const flowStyle = paged
    ? `${textStyle}width:${frameW}px;height:${frameH}px;column-count:${cols};column-gap:${GAP}px;`
    : `${textStyle}--lec-measure:${measureW}px;`;

  function geo() {
    const f = frameRef.current;
    if (!f) return null;
    return { f, r: f.getBoundingClientRect(), start: paged ? f.scrollLeft : f.scrollTop, size: paged ? step : f.clientHeight };
  }
  function startOf(g, i) {
    const el = g.f.children[i];
    if (!el) return Infinity;
    const b = el.getBoundingClientRect();
    return paged ? b.left - g.r.left + g.f.scrollLeft : b.top - g.r.top + g.f.scrollTop;
  }
  function firstFrom(g, at) {
    let lo = 0;
    let hi = g.f.children.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (startOf(g, mid) >= at - 1) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  }
  function pageCount(g) {
    return paged ? Math.max(1, Math.round((g.f.scrollWidth + GAP) / step)) : 1;
  }

  function update({ jumped = false } = {}) {
    const g = geo();
    if (!g || !book || !book.blocks.length) return;
    const n = g.f.children.length;
    let top = firstFrom(g, g.start);
    // Pages: the first block that starts on this page. Scroll: the block partly visible at the top.
    if (top >= n || startOf(g, top) >= g.start + g.size - 1 || (!paged && top > 0 && startOf(g, top) > g.start + 24)) top = Math.max(0, top - 1);
    const lastIn = Math.max(top, firstFrom(g, g.start + g.size) - 1);
    const pages = pageCount(g);
    const page = paged ? Math.round(g.start / step) : 0;
    const end = paged ? page >= pages - 1 : g.start + g.f.clientHeight >= g.f.scrollHeight - 2;
    anchor.current = top;
    setPos({ block: top, page, pages, end, last: lastIn });
    if (!restored.current) return;
    // Learn the reading pace from page turns (not from jumps).
    const now = Date.now();
    const p = pace.current;
    if (!jumped && p.block !== null && top > p.block) {
      const dw = book.blocks[top].words - book.blocks[p.block].words;
      const dt = (now - p.at) / 60000;
      const wpm = dw / dt;
      if (dt > 0.05 && dt < 10 && wpm > 60 && wpm < 1000) {
        p.wpm = Math.round(p.wpm * 0.8 + wpm * 0.2);
        setPrefs((x) => ({ ...x, pace: p.wpm }));
        os.settings.set(KEY('pace'), p.wpm).catch(() => {});
      }
    }
    p.block = jumped ? null : top;
    p.at = now;
    if (jumped) p.block = top;
    scheduleSave(top, end ? 1 : book.blocks[top].chars / Math.max(1, book.chars));
  }

  function setOffset(v) {
    const f = frameRef.current;
    if (!f) return;
    if (paged) f.scrollLeft = v;
    else f.scrollTop = v;
  }
  function goToBlock(i, opts = {}) {
    const g = geo();
    if (!g) return;
    const at = startOf(g, clamp(i, 0, g.f.children.length - 1));
    if (!Number.isFinite(at)) return;
    setOffset(paged ? Math.floor((at + 1) / step) * step : Math.max(0, at - 12));
    update({ jumped: true, ...opts });
  }
  function goToEl(el) {
    const g = geo();
    if (!g || !el) return;
    const b = el.getBoundingClientRect();
    if (paged) setOffset(Math.floor((b.left - g.r.left + g.f.scrollLeft + 1) / step) * step);
    else setOffset(Math.max(0, b.top - g.r.top + g.f.scrollTop - g.f.clientHeight / 3));
    update({ jumped: true });
  }
  function turn(dir) {
    const g = geo();
    if (!g) return;
    setSel(null);
    setMarkPop(null);
    if (paged) {
      const pages = pageCount(g);
      const page = clamp(Math.round(g.start / step) + dir, 0, pages - 1);
      setOffset(page * step);
    } else {
      const line = prefs.size * prefs.leading;
      setOffset(g.start + dir * Math.max(line, g.f.clientHeight - 2 * line));
    }
    update();
  }

  // Lay out again (and keep the place) when the size, the text settings or the view change.
  useLayoutEffect(() => {
    if (!book || !box.w || !frameRef.current) return undefined;
    let gone = false;
    const keep = anchor.current;
    goToBlock(keep);
    if (!restored.current) {
      // Web fonts change line breaks: settle on the saved place once they are in.
      (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
        if (gone) return;
        requestAnimationFrame(() => {
          if (gone) return;
          goToBlock(keep);
          restored.current = true;
          pace.current = { wpm: pace.current.wpm, block: anchor.current, at: Date.now() };
          update({ jumped: true });
          frameRef.current?.focus({ preventScroll: true });
        });
      });
    }
    return () => {
      gone = true;
    };
  }, [book, box.w, box.h, prefs.size, prefs.leading, prefs.width, prefs.view]);

  // Scrolling view: follow the scroll. Pages view: a drag-selection must not leave the page half turned.
  useEffect(() => {
    const f = frameRef.current;
    if (!f) return undefined;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (live.current.paged) {
          const st = live.current.step;
          const snapped = Math.round(f.scrollLeft / st) * st;
          if (Math.abs(snapped - f.scrollLeft) > 1 && !live.current.selecting) f.scrollLeft = snapped;
        }
        live.current.update();
      });
    };
    f.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      f.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, [book, prefs.view]);

  // ---- find in book
  const hits = useMemo(() => {
    const q = find.q.trim().toLowerCase();
    if (!book || !find.open || q.length < 1) return [];
    const out = [];
    book.blocks.forEach((b, i) => {
      const t = b.text.toLowerCase();
      for (let k = t.indexOf(q); k >= 0 && out.length < 5000; k = t.indexOf(q, k + q.length)) out.push({ b: i, s: k, e: k + q.length });
    });
    return out;
  }, [book, find.q, find.open]);

  function setQuery(q) {
    setFind((f) => ({ ...f, q, at: -1 }));
  }
  useEffect(() => {
    if (!find.open || !hits.length || find.at !== -1) return;
    const from = hits.findIndex((x) => x.b >= anchor.current);
    hitJump.current = true;
    setFind((f) => ({ ...f, at: from < 0 ? 0 : from }));
  }, [hits]);
  function stepHit(dir) {
    if (!hits.length) return;
    hitJump.current = true;
    setFind((f) => ({ ...f, at: ((f.at < 0 ? 0 : f.at + dir) + hits.length) % hits.length }));
  }
  function openFind() {
    setFind((f) => ({ ...f, open: true }));
    setTimeout(() => {
      findRef.current?.focus();
      findRef.current?.select();
    }, 0);
  }
  function closeFind() {
    setFind((f) => ({ ...f, open: false, at: -1 }));
    frameRef.current?.focus({ preventScroll: true });
  }

  const content = useMemo(() => (book ? renderBlocks(book, marks, hits, find.at, theme) : null), [book, marks, hits, find.at, theme]);

  useLayoutEffect(() => {
    if (!hitJump.current || find.at < 0) return;
    hitJump.current = false;
    goToEl(frameRef.current?.querySelector('.lec-hit--cur'));
  }, [content]);

  // ---- selection and highlights
  function pointOf(node, offset) {
    const el = node.nodeType === 1 ? node : node.parentElement;
    const blockEl = el && el.closest('[data-b]');
    if (!blockEl || !frameRef.current.contains(blockEl)) return null;
    const r = document.createRange();
    r.setStart(blockEl, 0);
    r.setEnd(node, offset);
    return { b: Number(blockEl.dataset.b), o: r.toString().length };
  }
  function checkSelection() {
    live.current.selecting = false;
    const s = window.getSelection();
    if (!s || s.isCollapsed || !s.rangeCount || !book) {
      setSel(null);
      return false;
    }
    const r = s.getRangeAt(0);
    const a = pointOf(r.startContainer, r.startOffset);
    const z = pointOf(r.endContainer, r.endOffset);
    if (!a || !z) {
      setSel(null);
      return false;
    }
    if (z.o === 0 && z.b > a.b) {
      z.b -= 1;
      z.o = book.blocks[z.b].text.length;
    }
    if (z.b < a.b || (z.b === a.b && z.o <= a.o)) return false;
    const text = r.toString().replace(/\s+/g, ' ').trim();
    if (!text) return false;
    const rect = r.getClientRects()[r.getClientRects().length - 1] || r.getBoundingClientRect();
    const root = rootRef.current.getBoundingClientRect();
    setMarkPop(null);
    setSel({ b1: a.b, o1: a.o, b2: z.b, o2: z.o, text: text.slice(0, 4000), x: rect.right - root.left, y: rect.bottom - root.top });
    return true;
  }

  async function addMark(fields) {
    try {
      const item = await api.post('/api/data/lectern/marks', { book: id, path, ...fields });
      setMarks((ms) => [...ms.filter((m) => m.id !== item.id), item]);
      return item;
    } catch (err) {
      toast(`Could not save: ${err.message}`, { kind: 'error' });
      return null;
    }
  }
  async function patchMark(m, fields) {
    setMarks((ms) => ms.map((x) => (x.id === m.id ? { ...x, ...fields } : x)));
    try {
      const item = await api.patch(`/api/data/lectern/marks/${m.id}`, fields);
      setMarks((ms) => ms.map((x) => (x.id === item.id ? item : x)));
    } catch (err) {
      toast(`Could not save: ${err.message}`, { kind: 'error' });
    }
  }
  async function removeMark(m) {
    setMarks((ms) => ms.filter((x) => x.id !== m.id));
    try {
      await api.del(`/api/data/lectern/marks/${m.id}`);
    } catch (err) {
      if (err.status !== 404) {
        setMarks((ms) => [...ms, m]);
        toast(`Could not remove it: ${err.message}`, { kind: 'error' });
      }
    }
  }
  async function highlight(colour, withNote) {
    const s = sel;
    if (!s) return;
    window.getSelection()?.removeAllRanges();
    setSel(null);
    const item = await addMark({ type: 'highlight', b1: s.b1, o1: s.o1, b2: s.b2, o2: s.o2, text: s.text, colour, note: '' });
    if (item && withNote) openNote(item);
    frameRef.current?.focus({ preventScroll: true });
  }
  function openNote(m) {
    setMarkPop(null);
    setNote({ mark: m, text: drafts.current.has(m.id) ? drafts.current.get(m.id) : m.note || '' });
  }
  async function saveNote() {
    const n = note;
    if (!n) return;
    drafts.current.delete(n.mark.id);
    setNote(null);
    await patchMark(n.mark, { note: n.text.trim() });
  }
  function cancelNote() {
    if (note) drafts.current.set(note.mark.id, note.text);
    setNote(null);
  }

  const bookmarksHere = marks.filter((m) => m.type === 'bookmark' && m.b1 >= pos.block && m.b1 <= pos.last);
  async function toggleBookmark() {
    if (!book) return;
    if (bookmarksHere.length) {
      for (const m of bookmarksHere) await removeMark(m);
      toast('Bookmark removed.');
      return;
    }
    const b = book.blocks[pos.block];
    const ch = chapterAt(book, pos.block);
    const item = await addMark({ type: 'bookmark', b1: pos.block, o1: 0, b2: pos.block, o2: 0, text: b.text.slice(0, 160), chapter: ch >= 0 ? book.chapters[ch].title : '', colour: 'vermilion', note: '' });
    if (item) toast('Bookmarked this page.', { kind: 'success' });
  }

  function onRootMouseDown(e) {
    if (frameRef.current && frameRef.current.contains(e.target)) live.current.selecting = true;
  }
  function onRootMouseUp(e) {
    if (e.target.closest && e.target.closest('.lec-selbar, .lec-markbar')) return;
    setTimeout(() => {
      if (checkSelection()) return;
      const hl = e.target.closest && e.target.closest('[data-mark]');
      if (hl && frameRef.current.contains(hl)) {
        const m = marks.find((x) => x.id === hl.dataset.mark);
        const r = hl.getBoundingClientRect();
        const root = rootRef.current.getBoundingClientRect();
        if (m) setMarkPop({ mark: m, x: r.left + r.width / 2 - root.left, y: r.bottom - root.top });
      } else {
        setMarkPop(null);
      }
    }, 0);
  }
  function onStageClick(e) {
    // Clicking the margin beside the page turns it, like a real book.
    if (e.target !== stageRef.current || !paged) return;
    const r = stageRef.current.getBoundingClientRect();
    turn(e.clientX < r.left + r.width / 2 ? -1 : 1);
  }
  const wheelAt = useRef(0);
  function onWheel(e) {
    if (!paged || Math.abs(e.deltaY) < 4 || e.ctrlKey) return;
    e.preventDefault();
    const now = Date.now();
    if (now - wheelAt.current < 350) return;
    wheelAt.current = now;
    turn(e.deltaY > 0 ? 1 : -1);
  }

  // ---- keys
  live.current.update = () => update();
  live.current.paged = paged;
  live.current.step = step;
  live.current.key = (e) => {
    if (!book || note) return;
    const t = e.target;
    const inRoot = rootRef.current && rootRef.current.contains(t);
    if (!inRoot && t !== document.body) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && (e.key === 'f' || e.key === 'F')) {
      e.preventDefault();
      openFind();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') {
      if (sel || markPop) {
        setSel(null);
        setMarkPop(null);
        window.getSelection()?.removeAllRanges();
        e.preventDefault();
      }
      return;
    }
    const tag = t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable) return;
    if (t.closest && t.closest('[role=radiogroup], [role=slider], .lec-side, .lec-selbar, .lec-markbar, .st-popover')) return;
    const isButton = tag === 'BUTTON' || tag === 'A';
    switch (e.key) {
      case 'ArrowRight':
      case 'PageDown':
        turn(1);
        break;
      case 'ArrowLeft':
      case 'PageUp':
        turn(-1);
        break;
      case ' ':
        if (isButton) return;
        turn(e.shiftKey ? -1 : 1);
        break;
      case 'ArrowDown':
      case 'ArrowUp': {
        if (isButton) return;
        if (paged) turn(e.key === 'ArrowDown' ? 1 : -1);
        else {
          const g = geo();
          if (g) setOffset(g.start + (e.key === 'ArrowDown' ? 1 : -1) * prefs.size * prefs.leading * 3);
        }
        break;
      }
      case 'Home':
        goToBlock(0);
        break;
      case 'End':
        if (paged) {
          const g = geo();
          if (g) setOffset((pageCount(g) - 1) * step);
          update({ jumped: true });
        } else {
          setOffset(frameRef.current.scrollHeight);
          update({ jumped: true });
        }
        break;
      default:
        return;
    }
    e.preventDefault();
  };
  useEffect(() => {
    if (!win.focused) return undefined;
    const onKey = (e) => live.current.key(e);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [win.focused]);

  // ---- export
  const sorted = useMemo(() => [...marks].sort((a, b) => a.b1 - b.b1 || a.o1 - b.o1), [marks]);
  async function exportNotes() {
    const hls = sorted.filter((m) => m.type === 'highlight');
    if (!hls.length) {
      toast('Highlight some text first: select it and pick a colour.');
      return;
    }
    const safe = book.title.replace(/[\\/:*?"<>|#]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Book';
    const target = `/Notes/${safe} (highlights).md`;
    try {
      if (await exists(target)) {
        const ok = await confirm({ title: `Replace “${nameOf(target)}”?`, message: 'This note is already in Notes. Exporting again replaces it with the current highlights.', confirmLabel: 'Replace' });
        if (!ok) return;
      }
      await ensureFolder('/Notes');
      const lines = [`# Highlights from ${book.title}`, ''];
      lines.push(`${book.author ? `*${book.author}*. ` : ''}Exported from Lectern on ${formatDate(Date.now(), { style: 'medium' })}, ${hls.length} highlight${hls.length === 1 ? '' : 's'}.`, '');
      let chapter = -2;
      for (const m of hls) {
        const ch = chapterAt(book, m.b1);
        if (ch !== chapter && ch >= 0 && book.chapters[ch].level > 0) lines.push(`## ${book.chapters[ch].title}`, '');
        chapter = ch;
        lines.push(...m.text.split('\n').map((l) => `> ${l}`), '');
        if (m.note) lines.push(m.note, '');
      }
      await api.put(`/api/fs/write?path=${enc(target)}&overwrite=1`, lines.join('\n'));
      toast(`Exported ${hls.length} highlight${hls.length === 1 ? '' : 's'} to ${target}.`, { kind: 'success', action: { label: 'Open', onClick: () => os.openFile(target) } });
    } catch (err) {
      toast(`Could not export: ${err.message}`, { kind: 'error' });
    }
  }

  // ---- render
  if (error) {
    return html`<div class="lec-reader lec-reader--error"><${EmptyState} icon="book" title="This book cannot be opened" text=${error} action=${{ label: 'Back to the shelf', onClick: onShelf }} /></div>`;
  }
  if (!book) return html`<div class="lec-reader"><div class="lec-center"><${Spinner} size="m" /></div></div>`;

  const chIndex = chapterAt(book, pos.block);
  const nextCh = book.chapters.find((c) => c.index > pos.block);
  const percent = pos.end ? 1 : book.blocks.length ? book.blocks[pos.block].chars / Math.max(1, book.chars) : 0;
  const leftBook = pos.end ? 0 : book.words - book.blocks[pos.block].words;
  const leftCh = nextCh ? book.blocks[nextCh.index].words - book.blocks[pos.block].words : leftBook;
  const tl = timeLeft(leftBook, prefs.pace);
  const tlc = timeLeft(leftCh, prefs.pace);
  const jump = (i) => {
    goToBlock(i);
    setSel(null);
    frameRef.current?.focus({ preventScroll: true });
  };
  const barAt = (x, y) => {
    const w = rootRef.current ? rootRef.current.clientWidth : 800;
    return `left:${clamp(x - 120, 8, Math.max(8, w - 300))}px;top:${y + 8}px;`;
  };

  return html`<div class=${cx('lec-reader', `lec-theme-${prefs.theme}`)} ref=${rootRef} onMouseDown=${onRootMouseDown} onMouseUp=${onRootMouseUp}>
    <${Toolbar} label="Reader">
      <${IconButton} icon="arrow-left" label="Back to the shelf" onClick=${onShelf} />
      <${ToolbarSeparator} />
      <${IconButton} icon="list" label="Contents" pressed=${panel === 'contents'} onClick=${() => setPanel(panel === 'contents' ? null : 'contents')} />
      <${IconButton} icon="highlight" label="Notes and bookmarks" pressed=${panel === 'notes'} onClick=${() => setPanel(panel === 'notes' ? null : 'notes')} />
      <span class="lec-booktitle" title=${path}>${book.title}${book.author ? html`<span class="lec-booktitle__by"> · ${book.author}</span>` : ''}</span>
      <${ToolbarSpacer} />
      <${IconButton} icon="search" label="Find in book (Ctrl+F)" pressed=${find.open} onClick=${() => (find.open ? closeFind() : openFind())} />
      <${IconButton} icon="bookmark" label=${bookmarksHere.length ? 'Remove bookmark' : 'Bookmark this page'} pressed=${bookmarksHere.length > 0} onClick=${toggleBookmark} />
      <${Button} size="s" variant="quiet" buttonRef=${aaRef} aria-haspopup="dialog" aria-expanded=${aa ? 'true' : 'false'} onClick=${() => setAa(!aa)} class="lec-aa">Aa<//>
    <//>
    <${Popover} open=${aa} anchor=${aaRef} onClose=${() => setAa(false)} placement="bottom-end" label="Text and page">
      <div class="lec-aapanel">
        <${Segmented} label="Layout" value=${prefs.view} onChange=${(v) => { setPref('view', v); setAa(false); frameRef.current?.focus({ preventScroll: true }); }} options=${VIEWS} />
        <${Segmented} label="Theme" value=${prefs.theme} onChange=${(v) => setPref('theme', v)} options=${THEMES} />
        <${Slider} label="Font size" value=${prefs.size} min=${14} max=${32} step=${1} onChange=${(v) => setPref('size', v)} format=${(v) => `${v} px`} />
        <${Slider} label="Line spacing" value=${prefs.leading} min=${1.2} max=${2.2} step=${0.1} onChange=${(v) => setPref('leading', Math.round(v * 10) / 10)} format=${(v) => Number(v).toFixed(1)} />
        <${Slider} label="Line length" value=${prefs.width} min=${40} max=${100} step=${2} onChange=${(v) => setPref('width', v)} format=${(v) => `about ${v} letters`} />
      </div>
    <//>
    ${find.open && html`<div class="lec-findbar" role="search">
      <${SearchField} inputRef=${findRef} value=${find.q} onChange=${setQuery} placeholder="Find in book" label="Find in book"
        onKeyDown=${(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            stepHit(e.shiftKey ? -1 : 1);
          } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            closeFind();
          }
        }} />
      <span class="lec-findbar__count" aria-live="polite">${find.q.trim() ? (hits.length ? `${find.at + 1 || 1} of ${hits.length}${hits.length >= 5000 ? '+' : ''}` : 'No matches') : ''}</span>
      <${IconButton} icon="chevron-up" label="Previous match (Shift+Enter)" disabled=${!hits.length} onClick=${() => stepHit(-1)} />
      <${IconButton} icon="chevron-down" label="Next match (Enter)" disabled=${!hits.length} onClick=${() => stepHit(1)} />
      <${IconButton} icon="close" label="Close find (Escape)" onClick=${closeFind} />
    </div>`}
    <div class="lec-body">
      ${panel === 'contents' && html`<nav class="lec-side" aria-label="Contents">
        <h2 class="lec-side__heading">Contents</h2>
        ${book.chapters.length
          ? html`<ol class="lec-toc">${book.chapters.map((c, i) => html`<li key=${c.index}>
              <button type="button" class=${cx('lec-toc__item', `lec-toc__item--l${c.level}`, i === chIndex && 'is-current')} aria-current=${i === chIndex ? 'true' : undefined} onClick=${() => jump(c.index)}>${c.title}</button>
            </li>`)}</ol>`
          : html`<p class="lec-side__empty">This book has no chapter headings.</p>`}
      </nav>`}
      ${panel === 'notes' && html`<aside class="lec-side" aria-label="Notes and bookmarks">
        <div class="lec-side__head">
          <h2 class="lec-side__heading">Notes</h2>
          <${Button} size="s" icon="export" disabled=${!marks.some((m) => m.type === 'highlight')} onClick=${exportNotes}>Export to Notes<//>
        </div>
        ${sorted.length
          ? html`<ul class="lec-notes">${sorted.map((m) => {
              const ch = chapterAt(book, m.b1);
              return html`<li key=${m.id} class=${cx('lec-note', m.type === 'bookmark' && 'lec-note--bookmark')} data-accent=${m.colour || 'vermilion'}>
                <button type="button" class="lec-note__jump" onClick=${() => jump(m.b1)}>
                  <span class="lec-note__where">${m.type === 'bookmark' ? 'Bookmark' : 'Highlight'}${ch >= 0 ? ` · ${book.chapters[ch].title}` : ''}</span>
                  <span class="lec-note__text">${m.text.length > 220 ? m.text.slice(0, 220) + '…' : m.text}</span>
                  ${m.note && html`<span class="lec-note__note">${m.note}</span>`}
                </button>
                <span class="lec-note__actions">
                  ${m.type === 'highlight' && html`<${IconButton} size="s" icon="pencil" label=${m.note ? 'Edit note' : 'Add note'} onClick=${() => openNote(m)} />`}
                  <${IconButton} size="s" icon="trash" label=${m.type === 'bookmark' ? 'Remove bookmark' : 'Remove highlight'} onClick=${() => removeMark(m)} />
                </span>
              </li>`;
            })}</ul>`
          : html`<p class="lec-side__empty">No bookmarks or highlights yet. Select text to highlight it; the bookmark button marks the page.</p>`}
      </aside>`}
      <div class="lec-paper" data-theme=${theme} data-accent=${prefs.theme === 'sepia' ? 'ochre' : undefined}>
        <div class=${cx('lec-stage', paged ? 'lec-stage--pages' : 'lec-stage--scroll')} ref=${stageRef} onClick=${onStageClick} onWheel=${onWheel}>
          ${bookmarksHere.length > 0 && html`<span class="lec-ribbon" aria-hidden="true"></span>`}
          <${Flow} frameRef=${frameRef} content=${content} style=${flowStyle} cls=${cx('lec-flow', paged ? 'lec-flow--pages' : 'lec-flow--scroll')} />
        </div>
        <div class="lec-foot">
          ${paged && html`<${IconButton} size="s" icon="chevron-left" label="Previous page" disabled=${pos.page <= 0} onClick=${() => turn(-1)} />`}
          <span class="lec-foot__chapter">${chIndex >= 0 ? book.chapters[chIndex].title : book.title}</span>
          <span class="lec-foot__stats">
            <span class="lec-foot__pct">${Math.round(percent * 100)}%</span>
            ${tl ? html`<span>${nextCh ? `${tlc} left in chapter · ` : ''}${tl} left in book</span>` : html`<span>The end</span>`}
            ${paged && html`<span>Page ${pos.page + 1} of ${pos.pages}</span>`}
          </span>
          ${paged && html`<${IconButton} size="s" icon="chevron-right" label="Next page" disabled=${pos.end} onClick=${() => turn(1)} />`}
        </div>
        <div class="lec-progress" aria-hidden="true"><span style=${`width:${(percent * 100).toFixed(2)}%`}></span></div>
      </div>
    </div>
    ${sel && html`<div class="lec-selbar" role="toolbar" aria-label="Highlight" style=${barAt(sel.x, sel.y)} onMouseDown=${(e) => e.preventDefault()}>
      ${PIGMENTS.map((p) => html`<button type="button" class="lec-swatch" data-accent=${p} data-theme=${theme} aria-label=${`Highlight in ${COLOUR_NAMES[p] || p}`} title=${`Highlight in ${COLOUR_NAMES[p] || p}`} onClick=${() => highlight(p, false)}></button>`)}
      <${Button} size="s" icon="pencil" onClick=${() => highlight('ochre', true)}>Note<//>
    </div>`}
    ${markPop && html`<div class="lec-markbar" role="toolbar" aria-label="Highlight" style=${barAt(markPop.x, markPop.y)} onMouseDown=${(e) => e.preventDefault()}>
      ${PIGMENTS.map((p) => html`<button type="button" class=${cx('lec-swatch', markPop.mark.colour === p && 'is-on')} data-accent=${p} data-theme=${theme} aria-pressed=${markPop.mark.colour === p ? 'true' : 'false'} aria-label=${`Colour ${COLOUR_NAMES[p] || p}`} title=${`Colour ${COLOUR_NAMES[p] || p}`}
        onClick=${() => { patchMark(markPop.mark, { colour: p }); setMarkPop({ ...markPop, mark: { ...markPop.mark, colour: p } }); }}></button>`)}
      <${Button} size="s" icon="pencil" onClick=${() => openNote(markPop.mark)}>${markPop.mark.note ? 'Edit note' : 'Note'}<//>
      <${Button} size="s" variant="danger" icon="trash" onClick=${() => { removeMark(markPop.mark); setMarkPop(null); }}>Remove<//>
    </div>`}
    <${Dialog} open=${!!note} title="Note" onClose=${cancelNote} footer=${html`<${Button} onClick=${cancelNote}>Cancel<//><${Button} variant="primary" onClick=${saveNote}>Save note<//>`}>
      ${note && html`<blockquote class="lec-dialogquote">${note.mark.text.length > 300 ? note.mark.text.slice(0, 300) + '…' : note.mark.text}</blockquote>`}
      ${note && html`<${TextArea} label="Your note" value=${note.text} rows=${5} data-autofocus=""
        onChange=${(v) => setNote((n) => (n ? { ...n, text: v } : n))}
        onKeyDown=${(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveNote(); } }} hint="Ctrl+Enter saves." />`}
    <//>
  </div>`;
}

export default function Lectern({ win, os, args }) {
  const path = args && typeof args.path === 'string' ? args.path : '';
  useEffect(() => {
    if (!path) win.setTitle('Lectern');
  }, [path]);
  if (!path) return html`<${Shelf} os=${os} onOpen=${(p) => win.setArgs({ path: p })} />`;
  return html`<${Reader} key=${path} os=${os} win=${win} path=${path} onShelf=${() => win.setArgs({})} />`;
}
