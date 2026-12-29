// Cantoria: the music player. A library of every audio file in the person's files (title and artist
// from the WAV LIST/INFO chunk), a player with queue, shuffle and repeat, playlists stored in
// /api/data/cantoria/playlists, and a Now playing panel with a live Web Audio visualiser.
import { html, useState, useEffect, useRef, useMemo } from '/os/lib.js';
import { clientId } from '/os/api.js';
import {
  Button, IconButton, SearchField, Sidebar, SidebarHeading, SidebarItem, ListView, EmptyState,
  MenuButton, showContextMenu, prompt, confirm, toast, Spinner,
} from '/ui/index.js';

const AUDIO = /\.(wav|mp3|ogg|m4a|flac)$/i;
const enc = encodeURIComponent;
const readUrl = (p) => `/api/fs/read?path=${enc(p)}`;
const baseName = (p) => p.split('/').pop();
const stem = (p) => baseName(p).replace(/\.[^.]+$/, '');
const folderOf = (p) => p.slice(0, p.lastIndexOf('/')) || '/';
const tagCache = new Map(); // `${path}|${mtime}` -> { title, artist, album, track, duration }
const PL = '/api/data/cantoria/playlists';
const SORTS = [
  { key: 'title', label: 'Title' }, { key: 'artist', label: 'Artist' }, { key: 'album', label: 'Album' },
  { key: 'duration', label: 'Duration' }, { key: 'folder', label: 'Folder' },
];

export function fmtTime(t) {
  if (!Number.isFinite(t) || t < 0) t = 0;
  t = Math.floor(t);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return (h ? `${h}:${String(m).padStart(2, '0')}` : `${m}`) + ':' + String(s).padStart(2, '0');
}

async function walk(api) {
  const out = [];
  let level = ['/'];
  for (let depth = 0; level.length && depth < 40; depth++) {
    const lists = await Promise.all(level.map((p) => api.get(`/api/fs/list?path=${enc(p)}`).catch(() => null)));
    const next = [];
    for (const l of lists) {
      if (!l) continue;
      for (const e of l.entries || []) {
        if (e.type === 'dir') {
          if (e.name.startsWith('.') || (l.path === '/' && /^trash$/i.test(e.name))) continue;
          next.push(e.path);
        } else if (AUDIO.test(e.name)) out.push(e);
      }
    }
    level = next.slice(0, 400);
  }
  return out;
}

// Reads RIFF/WAVE chunks from the first bytes: fmt (byte rate), LIST/INFO (tags), data (size).
export function parseWav(buf, fileSize) {
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  const str = (o, n) => String.fromCharCode(...u8.subarray(o, o + n));
  const text = (o, n) => new TextDecoder('utf-8').decode(u8.subarray(o, o + n)).replace(/\0+$/g, '').replace(/\0/g, '').trim();
  if (buf.byteLength < 12 || str(0, 4) !== 'RIFF' || str(8, 4) !== 'WAVE') return {};
  const out = {};
  let o = 12, byteRate = 0, dataSize = 0, dataAt = 0;
  while (o + 8 <= buf.byteLength) {
    const id = str(o, 4), size = dv.getUint32(o + 4, true);
    if (id === 'fmt ' && o + 20 <= buf.byteLength) byteRate = dv.getUint32(o + 16, true);
    else if (id === 'LIST' && o + 12 <= buf.byteLength && str(o + 8, 4) === 'INFO') {
      let p = o + 12;
      const end = Math.min(o + 8 + size, buf.byteLength);
      while (p + 8 <= end) {
        const sid = str(p, 4), ssz = dv.getUint32(p + 4, true);
        const v = text(p + 8, Math.min(ssz, end - p - 8));
        if (sid === 'INAM' && v) out.title = v;
        else if (sid === 'IART' && v) out.artist = v;
        else if (sid === 'IPRD' && v) out.album = v;
        else if (sid === 'ITRK' && v) out.track = parseInt(v, 10) || undefined;
        else if (sid === 'IGNR' && v) out.genre = v;
        p += 8 + ssz + (ssz & 1);
      }
    } else if (id === 'data') { dataSize = size; dataAt = o + 8; break; }
    o += 8 + size + (size & 1);
  }
  if (byteRate) {
    const bytes = dataSize && dataSize < 0xfffffff0 ? Math.min(dataSize, (fileSize || Infinity) - dataAt) : (fileSize || 0) - (dataAt || 44);
    if (bytes > 0) out.duration = bytes / byteRate;
  }
  return out;
}

async function wavTags(entry) {
  const res = await fetch(readUrl(entry.path), { headers: { Range: 'bytes=0-16383', 'X-Requested-With': 'studiolo' }, credentials: 'same-origin' });
  if (!res.ok) return {};
  return parseWav(await res.arrayBuffer(), entry.size);
}

function mediaDuration(entry) {
  return new Promise((resolve) => {
    const a = new Audio();
    const done = (d) => { clearTimeout(t); a.removeAttribute('src'); resolve(d); };
    const t = setTimeout(() => done({}), 5000);
    a.preload = 'metadata';
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? { duration: a.duration } : {});
    a.onerror = () => done({});
    a.src = readUrl(entry.path);
  });
}

async function readTags(entry) {
  const key = `${entry.path}|${entry.mtime}`;
  if (tagCache.has(key)) return tagCache.get(key);
  let tags = {};
  try { tags = /\.wav$/i.test(entry.name) ? await wavTags(entry) : await mediaDuration(entry); } catch { tags = {}; }
  tagCache.set(key, tags);
  return tags;
}

async function loadLibrary(api) {
  const files = await walk(api);
  const out = new Array(files.length);
  let next = 0;
  async function worker() {
    while (next < files.length) {
      const i = next++;
      const e = files[i];
      const t = await readTags(e);
      out[i] = {
        path: e.path, name: e.name, folder: folderOf(e.path), mtime: e.mtime, size: e.size,
        title: t.title || stem(e.path), artist: t.artist || '', album: t.album || '', track: t.track || 0, duration: t.duration || 0,
      };
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, files.length) }, worker));
  return out;
}

const cmp = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
function sortTracks(list, { key, dir }) {
  const by = {
    title: (a, b) => cmp(a.title, b.title),
    artist: (a, b) => cmp(a.artist || '\uffff', b.artist || '\uffff') || cmp(a.album, b.album) || (a.track - b.track) || cmp(a.title, b.title),
    album: (a, b) => cmp(a.album || '\uffff', b.album || '\uffff') || (a.track - b.track) || cmp(a.title, b.title),
    duration: (a, b) => (a.duration - b.duration) || cmp(a.title, b.title),
    folder: (a, b) => cmp(a.folder, b.folder) || cmp(a.name, b.name),
  }[key] || ((a, b) => cmp(a.title, b.title));
  return [...list].sort((a, b) => dir * by(a, b));
}

function shuffled(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

function moved(arr, from, to) {
  const a = [...arr];
  const [x] = a.splice(from, 1);
  a.splice(to, 0, x);
  return a;
}

// Pointer-driven reordering (works with mouse, pen and touch; no HTML5 drag and drop).
function useReorder(onMove) {
  const [drag, setDrag] = useState(null);
  function start(e, i) {
    if (e.button !== 0) return;
    e.preventDefault();
    const list = e.currentTarget.closest('.cant-dlist');
    const rects = [...list.querySelectorAll('.cant-drow')].map((r) => r.getBoundingClientRect());
    let over = i;
    setDrag({ from: i, over: i });
    const move = (ev) => {
      over = rects.reduce((n, r, j) => n + (j !== i && r.top + r.height / 2 < ev.clientY ? 1 : 0), 0);
      setDrag({ from: i, over });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      setDrag(null);
      if (over !== i) onMove(i, over);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }
  return { drag, start };
}

function DragList({ rows, onMove, renderRow, label }) {
  const { drag, start } = useReorder(onMove);
  const order = rows.map((_, i) => i);
  const shown = drag ? moved(order, drag.from, drag.over) : order;
  return html`<ol class="cant-dlist" aria-label=${label}>
    ${shown.map((i) => html`<li key=${i} class=${'cant-drow' + (drag && drag.from === i ? ' is-dragging' : '')}>
      <span class="cant-handle" title="Drag to reorder" aria-hidden="true" onPointerDown=${(e) => start(e, i)}>⋮⋮</span>
      ${renderRow(rows[i], i)}
    </li>`)}
  </ol>`;
}

// The visualiser: bars in the accent pigment rising from an inlaid double line, each capped with a lozenge.
function drawViz(canvas, data, colours) {
  if (!canvas) return 0;
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return 0;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const base = Math.round(h * 0.78);
  const n = 28, gap = 4;
  const bw = (w - gap * (n - 1)) / n;
  let peak = 0;
  for (let i = 0; i < n; i++) {
    let v = 0;
    if (data) {
      const lo = Math.floor(Math.pow(data.length * 0.5, i / n)), hi = Math.max(lo + 1, Math.floor(Math.pow(data.length * 0.5, (i + 1) / n)));
      for (let k = lo; k < hi; k++) v = Math.max(v, data[k] || 0);
      v /= 255;
    }
    peak = Math.max(peak, v);
    const x = i * (bw + gap);
    const bh = Math.max(1, v * (base - 12));
    g.fillStyle = colours.accent;
    g.fillRect(x, base - bh, bw, bh);
    g.globalAlpha = 0.18;
    g.fillRect(x, base + 6, bw, Math.min(h - base - 6, bh * 0.25));
    g.globalAlpha = 1;
    const cx = x + bw / 2, cy = base - bh - 5, r = Math.min(3.5, bw / 2);
    g.fillStyle = colours.ink;
    g.beginPath(); g.moveTo(cx, cy - r); g.lineTo(cx + r, cy); g.lineTo(cx, cy + r); g.lineTo(cx - r, cy); g.closePath(); g.fill();
  }
  g.fillStyle = colours.dark; g.fillRect(0, base + 1, w, 1);
  g.fillStyle = colours.light; g.fillRect(0, base + 2, w, 1);
  g.fillStyle = colours.dark; g.fillRect(0, base + 3, w, 1);
  return peak;
}

function readColours(el) {
  const cs = getComputedStyle(el);
  const v = (n, d) => cs.getPropertyValue(n).trim() || d;
  return { accent: v('--st-accent', '#2b4c7e'), ink: v('--st-ink-2', '#555'), dark: v('--st-inlay-dark', '#4a3220'), light: v('--st-inlay-light', '#e8d9b5') };
}

export default function Cantoria({ win, os, args }) {
  const [tracks, setTracks] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [view, setView] = useState('songs'); // songs | artists | folders | queue | pl:<id>
  const [sub, setSub] = useState(null); // the artist or folder chosen in those views
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState({ key: 'title', dir: 1 });
  const [sel, setSel] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [queue, setQueue] = useState({ items: [], index: -1 });
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [seekVal, setSeekVal] = useState(null);
  const [volume, setVolume] = useState(() => { const v = os.settings.get('app.cantoria.volume'); return typeof v === 'number' && v >= 0 && v <= 1 ? v : 0.8; });
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState('off'); // off | all | one
  const rootRef = useRef();
  const audioRef = useRef();
  const lastPrev = useRef(0);
  const canvasRef = useRef();
  const graph = useRef(null);
  const unshuffled = useRef(null);
  const lastArg = useRef(null);
  const qRef = useRef(queue);
  qRef.current = queue;
  const fns = useRef({});

  const byPath = useMemo(() => new Map((tracks || []).map((t) => [t.path, t])), [tracks]);
  const info = (p) => byPath.get(p) || { path: p, name: baseName(p), folder: folderOf(p), title: stem(p), artist: '', album: '', track: 0, duration: 0 };
  const curPath = queue.items[queue.index] || null;
  const cur = curPath ? info(curPath) : null;

  // ---- library ----
  async function reload() {
    try {
      setTracks(await loadLibrary(os.api));
      setLoadError('');
    } catch (err) {
      setLoadError(err.message || 'Could not read your files.');
      setTracks((t) => t || []);
    }
  }
  useEffect(() => { reload(); }, []);
  useEffect(() => {
    let timer = null;
    const off = os.events.on('fs.changed', () => { clearTimeout(timer); timer = setTimeout(reload, 700); });
    return () => { off(); clearTimeout(timer); };
  }, []);

  // ---- playlists ----
  async function loadPlaylists() {
    try {
      const r = await os.api.get(PL);
      setPlaylists((r.items || []).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)));
    } catch (err) { toast(`Could not load playlists: ${err.message}`, { kind: 'error' }); }
  }
  useEffect(() => { loadPlaylists(); }, []);
  useEffect(() => os.events.on('data.changed', (e) => {
    if (e.app === 'cantoria' && e.collection === 'playlists' && e.origin !== clientId) loadPlaylists();
  }), []);

  async function newPlaylist(paths = [], open = true) {
    const name = await prompt({ title: 'New playlist', label: 'Name', value: 'New playlist', confirmLabel: 'Create', validate: (s) => (s.trim() ? null : 'A playlist needs a name.') });
    if (name == null) return;
    try {
      const item = await os.api.post(PL, { name: name.trim(), paths });
      setPlaylists((ps) => [...ps, item]);
      if (open) { setView(`pl:${item.id}`); setSel([]); }
      toast(paths.length ? `Added ${paths.length === 1 ? '1 song' : `${paths.length} songs`} to “${item.name}”.` : `Playlist “${item.name}” created.`);
    } catch (err) { toast(`Could not create the playlist: ${err.message}`, { kind: 'error' }); }
  }
  async function patchPlaylist(id, fields) {
    setPlaylists((ps) => ps.map((p) => (p.id === id ? { ...p, ...fields } : p)));
    try {
      const item = await os.api.patch(`${PL}/${id}`, fields);
      setPlaylists((ps) => ps.map((p) => (p.id === id ? item : p)));
    } catch (err) {
      toast(`Could not save the playlist: ${err.message}`, { kind: 'error' });
      loadPlaylists();
    }
  }
  async function addToPlaylist(pl, paths) {
    await patchPlaylist(pl.id, { paths: [...(pl.paths || []), ...paths] });
    toast(`Added ${paths.length === 1 ? '1 song' : `${paths.length} songs`} to “${pl.name}”.`);
  }
  async function renamePlaylist(pl) {
    const name = await prompt({ title: 'Rename playlist', label: 'Name', value: pl.name, confirmLabel: 'Rename', validate: (s) => (s.trim() ? null : 'A playlist needs a name.') });
    if (name != null && name.trim() !== pl.name) patchPlaylist(pl.id, { name: name.trim() });
  }
  async function deletePlaylist(pl) {
    if (!(await confirm({ title: `Delete “${pl.name}”?`, message: 'The playlist goes away; the songs stay in your files.', confirmLabel: 'Delete', danger: true }))) return;
    try {
      await os.api.del(`${PL}/${pl.id}`);
      setPlaylists((ps) => ps.filter((p) => p.id !== pl.id));
      if (view === `pl:${pl.id}`) setView('songs');
      toast(`Deleted “${pl.name}”.`);
    } catch (err) { toast(`Could not delete the playlist: ${err.message}`, { kind: 'error' }); }
  }

  // ---- audio ----
  function ensureGraph() {
    if (graph.current || !window.AudioContext) return;
    try {
      const ctx = new AudioContext();
      const src = ctx.createMediaElementSource(audioRef.current);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.78;
      src.connect(analyser);
      analyser.connect(ctx.destination);
      graph.current = { ctx, analyser, data: new Uint8Array(analyser.frequencyBinCount) };
    } catch { graph.current = null; }
  }
  async function startPlay() {
    const a = audioRef.current;
    if (!a.getAttribute('src')) return;
    ensureGraph();
    graph.current?.ctx.resume().catch(() => { /* the browser may refuse without a click */ });
    try { await a.play(); } catch (err) {
      if (err.name === 'NotAllowedError') setPlaying(false);
      else if (err.name !== 'AbortError') toast(`Could not play “${info(qRef.current.items[qRef.current.index] || '').title}”.`, { kind: 'error' });
    }
  }
  function loadPath(p, autoplay) {
    const a = audioRef.current;
    a.src = readUrl(p);
    setTime(0);
    setDur(info(p).duration || 0);
    if (autoplay) startPlay(); else { a.load(); setPlaying(false); }
  }
  function go(i, autoplay) {
    const q = qRef.current;
    if (i < 0 || i >= q.items.length) return;
    const nq = { items: q.items, index: i };
    qRef.current = nq;
    setQueue(nq);
    loadPath(q.items[i], autoplay);
  }
  function playList(paths, i = 0) {
    if (!paths.length) return;
    let items = paths, index = i;
    unshuffled.current = null;
    if (shuffle) {
      unshuffled.current = paths;
      items = [paths[i], ...shuffled(paths.filter((_, j) => j !== i))];
      index = 0;
    }
    const nq = { items, index };
    qRef.current = nq;
    setQueue(nq);
    loadPath(items[index], true);
  }
  function toggle() {
    const a = audioRef.current;
    if (!curPath) { const list = visibleSongs(); if (list.length) playList(list.map((t) => t.path), 0); return; }
    if (a.paused) startPlay(); else a.pause();
  }
  function next(auto = false) {
    const q = qRef.current;
    if (auto && repeat === 'one') { audioRef.current.currentTime = 0; startPlay(); return; }
    if (q.index + 1 < q.items.length) go(q.index + 1, auto || !audioRef.current.paused);
    else if (repeat === 'all' && q.items.length) go(0, auto || !audioRef.current.paused);
    else if (auto) { setPlaying(false); audioRef.current.currentTime = 0; }
  }
  // Past 3 seconds the first press restarts the song; a second press within 2 seconds goes back a song.
  function prev() {
    const a = audioRef.current, q = qRef.current;
    const now = Date.now();
    const twice = now - lastPrev.current < 2000;
    lastPrev.current = now;
    if ((a.currentTime > 3 && !twice) || (q.index <= 0 && repeat !== 'all')) { a.currentTime = 0; return; }
    go(q.index > 0 ? q.index - 1 : q.items.length - 1, !a.paused);
  }
  function seekTo(t) {
    const a = audioRef.current;
    if (!curPath) return;
    const d = Number.isFinite(a.duration) ? a.duration : dur;
    a.currentTime = Math.max(0, Math.min(d || 0, t));
    setTime(a.currentTime);
  }
  function toggleShuffle() {
    const q = qRef.current;
    if (!shuffle) {
      if (q.items.length > 1) {
        unshuffled.current = q.items;
        const curP = q.items[q.index];
        const rest = shuffled(q.items.filter((_, j) => j !== q.index));
        const nq = q.index >= 0 ? { items: [curP, ...rest], index: 0 } : { items: rest, index: -1 };
        qRef.current = nq;
        setQueue(nq);
      }
      setShuffle(true);
    } else {
      const orig = unshuffled.current;
      if (orig && orig.length === q.items.length) {
        const curP = q.items[q.index];
        const nq = { items: orig, index: curP ? orig.indexOf(curP) : -1 };
        qRef.current = nq;
        setQueue(nq);
      }
      unshuffled.current = null;
      setShuffle(false);
    }
  }
  const cycleRepeat = () => setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'));

  // queue edits
  function enqueue(paths, nextUp) {
    if (!paths.length) return;
    const q = qRef.current;
    let nq;
    if (q.index < 0 || !q.items.length) {
      nq = { items: [...paths, ...q.items], index: 0 };
      qRef.current = nq;
      setQueue(nq);
      loadPath(paths[0], false);
    } else {
      const items = [...q.items];
      items.splice(nextUp ? q.index + 1 : items.length, 0, ...paths);
      nq = { items, index: q.index };
      qRef.current = nq;
      setQueue(nq);
    }
    if (unshuffled.current) unshuffled.current = [...unshuffled.current, ...paths];
    const what = paths.length === 1 ? `“${info(paths[0]).title}”` : `${paths.length} songs`;
    toast(nextUp ? `${what} will play next.` : `Added ${what} to the queue.`);
  }
  function removeFromQueue(j) {
    const q = qRef.current;
    const items = q.items.filter((_, k) => k !== j);
    let index = q.index;
    if (unshuffled.current) { const k = unshuffled.current.indexOf(q.items[j]); unshuffled.current = unshuffled.current.filter((_, m) => m !== k); }
    if (j < index) index--;
    if (j === index) {
      const wasPlaying = !audioRef.current.paused;
      if (!items.length) {
        audioRef.current.pause(); audioRef.current.removeAttribute('src'); audioRef.current.load();
        const nq = { items: [], index: -1 }; qRef.current = nq; setQueue(nq); setTime(0); setDur(0); return;
      }
      index = Math.min(index, items.length - 1);
      const nq = { items, index }; qRef.current = nq; setQueue(nq);
      loadPath(items[index], wasPlaying);
      return;
    }
    const nq = { items, index }; qRef.current = nq; setQueue(nq);
  }
  function moveInQueue(from, to) {
    const q = qRef.current;
    if (to < 0 || to >= q.items.length || from === to) return;
    let idx = q.index;
    if (from === idx) idx = to;
    else if (from < idx && to >= idx) idx--;
    else if (from > idx && to <= idx) idx++;
    const nq = { items: moved(q.items, from, to), index: idx };
    qRef.current = nq;
    setQueue(nq);
  }
  function clearQueue() {
    const q = qRef.current;
    const nq = q.index >= 0 ? { items: [q.items[q.index]], index: 0 } : { items: [], index: -1 };
    unshuffled.current = null;
    qRef.current = nq;
    setQueue(nq);
  }

  // audio element events
  useEffect(() => {
    const a = audioRef.current;
    a.volume = volume;
    const on = {
      timeupdate: () => { setTime(a.currentTime); fns.current.position?.(); },
      durationchange: () => { if (Number.isFinite(a.duration)) setDur(a.duration); },
      play: () => setPlaying(true),
      playing: () => setPlaying(true),
      pause: () => setPlaying(false),
      ended: () => fns.current.next(true),
      error: () => {
        if (!a.getAttribute('src')) return;
        setPlaying(false);
        toast(`“${fns.current.title()}” cannot be played here.`, { kind: 'error' });
      },
    };
    for (const [k, f] of Object.entries(on)) a.addEventListener(k, f);
    return () => {
      for (const [k, f] of Object.entries(on)) a.removeEventListener(k, f);
      a.pause();
      try { graph.current?.ctx.close(); } catch { /* already closed */ }
      if (navigator.mediaSession) navigator.mediaSession.metadata = null;
    };
  }, []);
  fns.current = {
    next, prev, toggle, startPlay, seekTo,
    title: () => (cur ? cur.title : ''),
    position: () => {
      const a = audioRef.current;
      try { if (navigator.mediaSession?.setPositionState && Number.isFinite(a.duration) && a.duration > 0) navigator.mediaSession.setPositionState({ duration: a.duration, position: Math.min(a.currentTime, a.duration), playbackRate: a.playbackRate || 1 }); } catch { /* not supported */ }
    },
  };

  // volume
  useEffect(() => { audioRef.current.volume = volume; audioRef.current.muted = muted; }, [volume, muted]);
  useEffect(() => {
    const t = setTimeout(() => { if (os.settings.get('app.cantoria.volume') !== volume) os.settings.set('app.cantoria.volume', volume).catch(() => {}); }, 600);
    return () => clearTimeout(t);
  }, [volume]);

  // Media Session: metadata and the browser's media keys
  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms) return;
    const h = {
      play: () => fns.current.startPlay(),
      pause: () => audioRef.current.pause(),
      previoustrack: () => fns.current.prev(),
      nexttrack: () => fns.current.next(),
      seekbackward: (d) => fns.current.seekTo(audioRef.current.currentTime - (d.seekOffset || 10)),
      seekforward: (d) => fns.current.seekTo(audioRef.current.currentTime + (d.seekOffset || 10)),
      seekto: (d) => fns.current.seekTo(d.seekTime),
      stop: () => { audioRef.current.pause(); fns.current.seekTo(0); },
    };
    for (const [k, f] of Object.entries(h)) { try { ms.setActionHandler(k, f); } catch { /* unsupported action */ } }
    return () => { for (const k of Object.keys(h)) { try { ms.setActionHandler(k, null); } catch { /* unsupported */ } } };
  }, []);
  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms || !window.MediaMetadata) return;
    ms.metadata = cur ? new MediaMetadata({ title: cur.title, artist: cur.artist, album: cur.album, artwork: [{ src: '/theme/icons/apps/cantoria.svg', sizes: '512x512', type: 'image/svg+xml' }] }) : null;
  }, [cur?.path, cur?.title, cur?.artist]);
  useEffect(() => { if (navigator.mediaSession) navigator.mediaSession.playbackState = curPath ? (playing ? 'playing' : 'paused') : 'none'; }, [playing, curPath]);

  // title and args
  useEffect(() => { win.setTitle(cur ? `Cantoria — ${cur.title}` : 'Cantoria'); }, [cur?.title]);
  useEffect(() => {
    if (curPath && curPath !== (args && args.path)) { lastArg.current = curPath; win.setArgs({ path: curPath }); }
  }, [curPath]);
  useEffect(() => {
    const p = args && args.path;
    if (!p || p === lastArg.current || !AUDIO.test(p)) return;
    lastArg.current = p;
    const q = qRef.current;
    const at = q.items.indexOf(p);
    if (at >= 0) { go(at, true); return; }
    const siblings = tracks ? sortTracks(tracks.filter((t) => t.folder === folderOf(p)), { key: 'folder', dir: 1 }).map((t) => t.path) : [];
    const items = siblings.includes(p) ? siblings : [p];
    const nq = { items, index: items.indexOf(p) };
    unshuffled.current = null;
    qRef.current = nq;
    setQueue(nq);
    loadPath(p, true);
  }, [args && args.path]);

  // keys while the window is focused
  useEffect(() => {
    if (!win.focused) return;
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      const t = e.target;
      const root = rootRef.current;
      const inside = !!root && (t === document.body || root.contains(t) || (t.contains && t.contains(root)));
      if (!inside) return;
      if (t.closest && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role=menu], [role=alertdialog]')) return;
      if (e.key === ' ' && !e.shiftKey) {
        if (t.closest && t.closest('button, a')) return;
        e.preventDefault(); e.stopPropagation(); fns.current.toggle();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault(); e.stopPropagation();
        const fwd = e.key === 'ArrowRight';
        if (e.shiftKey) (fwd ? fns.current.next() : fns.current.prev());
        else fns.current.seekTo(audioRef.current.currentTime + (fwd ? 5 : -5));
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [win.focused]);

  // the visualiser loop
  useEffect(() => {
    let raf = 0, colours = null, frame = 0;
    const paint = () => {
      const c = canvasRef.current;
      if (!c) return;
      if (!colours || frame++ % 30 === 0) colours = readColours(c);
      const gph = graph.current;
      let data = null;
      if (playing && gph) { gph.analyser.getByteFrequencyData(gph.data); data = gph.data; }
      const peak = drawViz(c, data, colours);
      c.dataset.peak = peak.toFixed(2);
      if (playing) raf = requestAnimationFrame(paint);
    };
    paint();
    const ro = window.ResizeObserver ? new ResizeObserver(() => { if (!playing) paint(); }) : null;
    if (ro && canvasRef.current) ro.observe(canvasRef.current);
    const offTheme = os.settings.on((all) => { colours = null; if (!playing) setTimeout(paint, 50); });
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); offTheme?.(); };
  }, [playing]);

  // ---- what the main pane shows ----
  const q = filter.trim().toLowerCase();
  const matches = (t) => !q || [t.title, t.artist, t.album, t.name, t.folder].some((s) => String(s).toLowerCase().includes(q));
  const artists = useMemo(() => {
    const m = new Map();
    for (const t of tracks || []) { const k = t.artist || 'Unknown artist'; m.set(k, (m.get(k) || 0) + 1); }
    return [...m.entries()].sort((a, b) => cmp(a[0], b[0]));
  }, [tracks]);
  const folders = useMemo(() => {
    const m = new Map();
    for (const t of tracks || []) m.set(t.folder, (m.get(t.folder) || 0) + 1);
    return [...m.entries()].sort((a, b) => cmp(a[0], b[0]));
  }, [tracks]);
  const subFor = view === 'artists' ? (artists.some(([k]) => k === sub) ? sub : artists[0]?.[0]) : view === 'folders' ? (folders.some(([k]) => k === sub) ? sub : folders[0]?.[0]) : null;
  function visibleSongs() {
    let list = (tracks || []).filter(matches);
    if (view === 'artists' && subFor) list = list.filter((t) => (t.artist || 'Unknown artist') === subFor);
    if (view === 'folders' && subFor) list = list.filter((t) => t.folder === subFor);
    return sortTracks(list, view === 'artists' && sort.key === 'title' ? { key: 'album', dir: 1 } : sort);
  }
  const songs = visibleSongs();
  const playlist = view.startsWith('pl:') ? playlists.find((p) => `pl:${p.id}` === view) : null;
  useEffect(() => { if (view.startsWith('pl:') && !playlists.some((p) => `pl:${p.id}` === view)) setView('songs'); }, [playlists]); // deleted elsewhere

  const selPaths = sel.filter((p) => byPath.has(p));
  const playlistMenu = (paths) => [
    ...playlists.map((pl) => ({ label: pl.name, onClick: () => addToPlaylist(pl, paths) })),
    playlists.length ? '-' : null,
    { label: 'New playlist…', icon: 'plus', onClick: () => newPlaylist(paths, false) },
  ];
  function songMenu(e, t) {
    let paths = selPaths.includes(t.path) ? songs.filter((s) => selPaths.includes(s.path)).map((s) => s.path) : [t.path];
    if (!selPaths.includes(t.path)) setSel([t.path]);
    showContextMenu(e, [
      { label: 'Play', icon: 'play', onClick: () => playList(songs.map((s) => s.path), songs.indexOf(t)) },
      { label: 'Play next', onClick: () => enqueue(paths, true) },
      { label: 'Add to queue', icon: 'list', onClick: () => enqueue(paths, false) },
      { label: 'Add to playlist', icon: 'playlist', items: playlistMenu(paths) },
    ]);
  }

  function SongHead() {
    const col = (key, label, cls) => html`<button type="button" class=${'cant-col ' + cls + (sort.key === key ? ' is-sorted' : '')}
      onClick=${() => setSort((s) => ({ key, dir: s.key === key ? -s.dir : 1 }))}
      aria-label=${`Sort by ${label.toLowerCase()}`}>${label}${sort.key === key ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}</button>`;
    return html`<div class="cant-row cant-head" role="presentation">
      <span class="cant-c-num"></span>${col('title', 'Title', 'cant-c-title')}${col('artist', 'Artist', 'cant-c-artist')}${col('album', 'Album', 'cant-c-album')}${col('duration', 'Time', 'cant-c-dur')}
    </div>`;
  }
  const songRow = (t, i) => html`<div class=${'cant-row' + (t.path === curPath ? ' is-current' : '')} data-path=${t.path}>
    <span class="cant-c-num">${t.path === curPath ? html`<span class=${'cant-eq' + (playing ? ' is-on' : '')} aria-label=${playing ? 'Playing' : 'Paused'}><i></i><i></i><i></i></span>` : i + 1}</span>
    <span class="cant-c-title" title=${t.path}>${t.title}</span>
    <span class="cant-c-artist">${t.artist || html`<span class="cant-dim">Unknown artist</span>`}</span>
    <span class="cant-c-album">${t.album}</span>
    <span class="cant-c-dur">${t.duration ? fmtTime(t.duration) : ''}</span>
  </div>`;

  function SongList() {
    if (!songs.length) {
      return q ? html`<${EmptyState} icon="search" title="No songs match your search." action=${{ label: 'Clear search', onClick: () => setFilter('') }} />`
        : html`<${EmptyState} icon="music" title="No music in your files yet." text="Audio files (.wav, .mp3, .ogg, .m4a, .flac) anywhere in your files appear here." />`;
    }
    return html`<div class="cant-songs">${SongHead()}
      <${ListView} class="cant-list" label="Songs" items=${songs} getKey=${(t) => t.path} multi selection=${selPaths}
        onSelectionChange=${(keys) => setSel(keys)}
        onOpen=${(t) => playList(songs.map((s) => s.path), songs.indexOf(t))}
        onItemContextMenu=${songMenu}
        renderItem=${(t) => songRow(t, songs.indexOf(t))} /></div>`;
  }

  function GroupPane({ groups, label, render }) {
    return html`<div class="cant-split">
      <div class="cant-groups" role="list" aria-label=${label}>
        ${groups.map(([k, n]) => html`<button type="button" role="listitem" class=${'cant-group' + (k === subFor ? ' is-active' : '')} onClick=${() => { setSub(k); setSel([]); }}>
          <span class="cant-group__name">${render(k)}</span><span class="cant-group__n">${n}</span></button>`)}
      </div>
      <div class="cant-split__main">${SongList()}</div>
    </div>`;
  }

  function QueueView() {
    const items = queue.items;
    if (!items.length) return html`<${EmptyState} icon="list" title="The queue is empty." text="Play a song, or choose “Add to queue” from a song’s menu." />`;
    return html`<div class="cant-qview">
      <div class="cant-subhead"><h3 class="cant-h">Queue</h3><span class="cant-dim">${items.length === 1 ? '1 song' : `${items.length} songs`}</span>
        <span class="cant-grow"></span><${Button} size="s" variant="quiet" onClick=${clearQueue} disabled=${items.length < 2}>Clear upcoming<//></div>
      <${DragList} label="Queue" rows=${items} onMove=${moveInQueue} renderRow=${(p, i) => {
        const t = info(p);
        return html`<div class=${'cant-qrow' + (i === queue.index ? ' is-current' : '') + (i < queue.index ? ' is-past' : '')}
          onDblClick=${() => go(i, true)}
          onContextMenu=${(e) => showContextMenu(e, [
            { label: 'Play', icon: 'play', onClick: () => go(i, true) },
            { label: 'Move up', icon: 'arrow-up', disabled: i === 0, onClick: () => moveInQueue(i, i - 1) },
            { label: 'Move down', icon: 'arrow-down', disabled: i === items.length - 1, onClick: () => moveInQueue(i, i + 1) },
            '-',
            { label: 'Remove from queue', icon: 'trash', danger: true, onClick: () => removeFromQueue(i) },
          ])}>
          <button type="button" class="cant-qplay" onClick=${() => go(i, true)} aria-label=${`Play ${t.title}`}>
            <span class="cant-q-title">${i === queue.index ? html`<span class="cant-now-tag">Now playing</span>` : null}${t.title}</span>
            <span class="cant-q-artist">${t.artist}</span>
            <span class="cant-c-dur">${t.duration ? fmtTime(t.duration) : ''}</span>
          </button>
          <${IconButton} icon="close" size="s" label="Remove from queue" onClick=${() => removeFromQueue(i)} />
        </div>`;
      }} />
    </div>`;
  }

  function PlaylistView({ pl }) {
    const paths = pl.paths || [];
    const live = paths.filter((p) => byPath.has(p));
    const total = live.reduce((s, p) => s + (byPath.get(p).duration || 0), 0);
    const setPaths = (next) => patchPlaylist(pl.id, { paths: next });
    return html`<div class="cant-qview">
      <div class="cant-subhead">
        <h3 class="cant-h">${pl.name}</h3>
        <span class="cant-dim">${paths.length === 1 ? '1 song' : `${paths.length} songs`}${total ? `, ${fmtTime(total)}` : ''}</span>
        <span class="cant-grow"></span>
        <${Button} size="s" variant="primary" icon="play" disabled=${!live.length} onClick=${() => playList(live, 0)}>Play<//>
        <${Button} size="s" onClick=${() => renamePlaylist(pl)}>Rename<//>
        <${Button} size="s" variant="danger" icon="trash" onClick=${() => deletePlaylist(pl)}>Delete<//>
      </div>
      ${!paths.length ? html`<${EmptyState} icon="playlist" title="This playlist is empty." text="Select songs in Songs, then choose Add to playlist." action=${{ label: 'Go to Songs', onClick: () => setView('songs') }} />`
        : html`<${DragList} label=${pl.name} rows=${paths} onMove=${(a, b) => setPaths(moved(paths, a, b))} renderRow=${(p, i) => {
          const t = info(p);
          const missing = !byPath.has(p) && tracks;
          return html`<div class=${'cant-qrow' + (p === curPath ? ' is-current' : '') + (missing ? ' is-missing' : '')}
            onContextMenu=${(e) => showContextMenu(e, [
              { label: 'Play', icon: 'play', disabled: !!missing, onClick: () => playList(live, live.indexOf(p)) },
              { label: 'Play next', disabled: !!missing, onClick: () => enqueue([p], true) },
              { label: 'Add to queue', disabled: !!missing, onClick: () => enqueue([p], false) },
              '-',
              { label: 'Move up', icon: 'arrow-up', disabled: i === 0, onClick: () => setPaths(moved(paths, i, i - 1)) },
              { label: 'Move down', icon: 'arrow-down', disabled: i === paths.length - 1, onClick: () => setPaths(moved(paths, i, i + 1)) },
              '-',
              { label: 'Remove from playlist', icon: 'trash', danger: true, onClick: () => setPaths(paths.filter((_, k) => k !== i)) },
            ])}>
            <button type="button" class="cant-qplay" disabled=${!!missing} onClick=${() => playList(live, live.indexOf(p))} aria-label=${`Play ${t.title}`}>
              <span class="cant-q-title">${t.title}${missing ? html` <span class="cant-dim">(file not found)</span>` : null}</span>
              <span class="cant-q-artist">${t.artist}</span>
              <span class="cant-c-dur">${t.duration ? fmtTime(t.duration) : ''}</span>
            </button>
            <${IconButton} icon="close" size="s" label="Remove from playlist" onClick=${() => setPaths(paths.filter((_, k) => k !== i))} />
          </div>`;
        }} />`}
    </div>`;
  }

  const libraryView = ['songs', 'artists', 'folders'].includes(view);
  const upNext = queue.items.slice(queue.index + 1, queue.index + 6);
  const shownTime = seekVal ?? time;
  const total = dur || cur?.duration || 0;
  const pct = total ? Math.min(100, (shownTime / total) * 100) : 0;

  return html`<div class="cant-wrap" ref=${rootRef}><div class="cant">
    <audio class="cant-audio" preload="auto" ref=${audioRef}></audio>
    <${Sidebar} label="Library" class="cant-side">
      <${SidebarHeading}>Library<//>
      <${SidebarItem} icon="music" label="Songs" count=${tracks ? tracks.length : undefined} active=${view === 'songs'} onClick=${() => { setView('songs'); setSel([]); }} />
      <${SidebarItem} icon="user" label="Artists" active=${view === 'artists'} onClick=${() => { setView('artists'); setSel([]); }} />
      <${SidebarItem} icon="folder" label="Folders" active=${view === 'folders'} onClick=${() => { setView('folders'); setSel([]); }} />
      <${SidebarItem} icon="list" label="Queue" count=${queue.items.length || undefined} active=${view === 'queue'} onClick=${() => setView('queue')} />
      <div class="cant-side__row"><${SidebarHeading}>Playlists<//><${IconButton} icon="plus" size="s" label="New playlist" onClick=${() => newPlaylist([], true)} /></div>
      ${playlists.map((pl) => html`<${SidebarItem} key=${pl.id} icon="playlist" label=${pl.name} count=${(pl.paths || []).length || undefined}
        active=${view === `pl:${pl.id}`} onClick=${() => setView(`pl:${pl.id}`)}
        onContextMenu=${(e) => { e.preventDefault(); showContextMenu(e, [
          { label: 'Play', icon: 'play', disabled: !(pl.paths || []).some((p) => byPath.has(p)), onClick: () => playList((pl.paths || []).filter((p) => byPath.has(p)), 0) },
          { label: 'Rename…', icon: 'edit', onClick: () => renamePlaylist(pl) },
          '-',
          { label: 'Delete', icon: 'trash', danger: true, onClick: () => deletePlaylist(pl) },
        ]); }} />`)}
      ${!playlists.length && html`<p class="cant-side__hint">No playlists yet. Use + to make one.</p>`}
    <//>

    <main class="cant-main">
      ${libraryView && html`<div class="cant-tools">
        <${SearchField} value=${filter} onChange=${setFilter} placeholder="Filter songs" label="Filter songs" class="cant-filter" />
        <${MenuButton} size="s" variant="quiet" icon="sort" label=${`Sort: ${SORTS.find((s) => s.key === sort.key).label}`} items=${() => [
          ...SORTS.map((s) => ({ label: s.label, checked: sort.key === s.key, onClick: () => setSort({ key: s.key, dir: 1 }) })),
          '-',
          { label: 'Ascending', checked: sort.dir > 0, onClick: () => setSort((s) => ({ ...s, dir: 1 })) },
          { label: 'Descending', checked: sort.dir < 0, onClick: () => setSort((s) => ({ ...s, dir: -1 })) },
        ]}>${SORTS.find((s) => s.key === sort.key).label}<//>
        <span class="cant-grow"></span>
        ${selPaths.length ? html`
          <span class="cant-dim cant-selcount" title=${`${selPaths.length} selected`}>${selPaths.length}</span>
          <${Button} size="s" onClick=${() => enqueue(songs.filter((s) => selPaths.includes(s.path)).map((s) => s.path), true)}>Play next<//>
          <${Button} size="s" onClick=${() => enqueue(songs.filter((s) => selPaths.includes(s.path)).map((s) => s.path), false)}>Add to queue<//>
          <${MenuButton} size="s" icon="playlist" label="Add to playlist" items=${() => playlistMenu(songs.filter((s) => selPaths.includes(s.path)).map((s) => s.path))}>Playlist<//>`
        : html`
          <${Button} size="s" variant="primary" icon="play" disabled=${!songs.length} onClick=${() => playList(songs.map((s) => s.path), 0)}>Play all<//>
          <${Button} size="s" icon="shuffle" disabled=${!songs.length} onClick=${() => { const ps = shuffled(songs.map((s) => s.path)); unshuffled.current = null; setShuffle(false); const nq = { items: ps, index: 0 }; qRef.current = nq; setQueue(nq); loadPath(ps[0], true); }}>Shuffle all<//>`}
      </div>`}
      <div class="cant-pane">
        ${tracks === null ? html`<div class="cant-loading"><${Spinner} size="m" /><span>Looking for music in your files…</span></div>`
          : loadError && !tracks.length ? html`<${EmptyState} icon="warning" title="Your files could not be read." text=${loadError} action=${{ label: 'Try again', onClick: reload }} />`
          : view === 'songs' ? SongList()
          : view === 'artists' ? GroupPane({ groups: artists, label: 'Artists', render: (k) => k })
          : view === 'folders' ? GroupPane({ groups: folders, label: 'Folders', render: (k) => (k === '/' ? 'Home' : k.slice(1)) })
          : view === 'queue' ? QueueView()
          : playlist ? PlaylistView({ pl: playlist }) : null}
      </div>
    </main>

    <aside class="cant-now" aria-label="Now playing">
      <h2 class="cant-now__label">Now playing</h2>
      <canvas class="cant-viz" ref=${canvasRef} aria-hidden="true"></canvas>
      ${cur ? html`<div class="cant-now__meta">
          <div class="cant-now__title">${cur.title}</div>
          <div class="cant-now__artist">${cur.artist || 'Unknown artist'}</div>
          ${cur.album && html`<div class="cant-now__album">${cur.album}</div>`}
        </div>`
        : html`<p class="cant-now__empty">Nothing is playing. Double-click a song to start.</p>`}
      ${upNext.length > 0 && html`<div class="cant-upnext">
        <div class="cant-now__label">Up next</div>
        ${upNext.map((p, k) => html`<button type="button" class="cant-upnext__item" onClick=${() => go(queue.index + 1 + k, true)}>
          <span>${info(p).title}</span><span class="cant-dim">${info(p).duration ? fmtTime(info(p).duration) : ''}</span></button>`)}
      </div>`}
    </aside>

    <footer class="cant-bar" aria-label="Player">
      <div class="cant-bar__btns">
        <${IconButton} icon="skip-prev" label="Previous (Shift+Left). Past 3 seconds it restarts the song; press twice to go back a song" onClick=${prev} disabled=${!curPath} class="cant-prev" />
        <${IconButton} icon=${playing ? 'pause' : 'play'} variant="default" label=${playing ? 'Pause (Space)' : 'Play (Space)'} onClick=${toggle} class="cant-play" disabled=${!curPath && !songs.length} />
        <${IconButton} icon="skip-next" label="Next (Shift+Right)" onClick=${() => next()} disabled=${!curPath} class="cant-next" />
      </div>
      <div class="cant-bar__song">
        <div class="cant-bar__title">${cur ? cur.title : 'Not playing'}</div>
        <div class="cant-bar__artist">${cur ? cur.artist : ''}</div>
      </div>
      <div class="cant-bar__seek">
        <span class="cant-time cant-time--now">${fmtTime(shownTime)}</span>
        <input type="range" class="cant-seek" aria-label="Seek" min="0" max=${total || 0} step="0.1" value=${shownTime} disabled=${!curPath}
          style=${`--cant-pct:${pct}%`}
          onInput=${(e) => setSeekVal(Number(e.target.value))}
          onChange=${(e) => { seekTo(Number(e.target.value)); setSeekVal(null); }} />
        <span class="cant-time cant-time--total">${fmtTime(total)}</span>
      </div>
      <div class="cant-bar__modes">
        <${IconButton} icon="shuffle" label=${shuffle ? 'Shuffle on' : 'Shuffle off'} pressed=${shuffle} onClick=${toggleShuffle} class=${'cant-shuffle' + (shuffle ? ' is-on' : '')} />
        <span class="cant-repeat-wrap">
          <${IconButton} icon="repeat" label=${repeat === 'off' ? 'Repeat off' : repeat === 'all' ? 'Repeat all' : 'Repeat one'} pressed=${repeat !== 'off'} onClick=${cycleRepeat} class=${'cant-repeat' + (repeat !== 'off' ? ' is-on' : '')} />
          ${repeat === 'one' && html`<span class="cant-repeat-one" aria-hidden="true">1</span>`}
        </span>
      </div>
      <div class="cant-bar__vol">
        <${IconButton} icon=${muted || volume === 0 ? 'mute' : 'volume'} label=${muted ? 'Unmute' : 'Mute'} pressed=${muted} onClick=${() => setMuted((m) => !m)} class="cant-mute" />
        <input type="range" class="cant-volume" aria-label="Volume" min="0" max="1" step="0.01" value=${volume} style=${`--cant-pct:${volume * 100}%`}
          onInput=${(e) => { setVolume(Number(e.target.value)); if (muted) setMuted(false); }} />
      </div>
    </footer>
  </div></div>`;
}
