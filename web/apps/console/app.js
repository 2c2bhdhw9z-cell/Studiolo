// Console: a command line over the person's own Studiolo files. The interpreter is shell.js;
// this file is the screen (scrollback, prompt, keys) and the bridge to the Studiolo APIs.
import { html, useEffect, useLayoutEffect, useRef, useState } from '/os/lib.js';
import { api, clientId } from '/os/api.js';
import { createShell, displayPath, quoteArg } from './shell.js';

const enc = encodeURIComponent;
const HISTORY_URL = '/api/data/console/history/lines';
const MAX_HISTORY = 500;
const MAX_BLOCKS = 4000;

// One history per signed-in person, shared by every Console window of this tab.
const histories = new Map(); // userId -> { lines, loaded: Promise }

// Each new window loads the history again (another tab may have added lines). While a load has
// failed, nothing is saved, so a bad moment never wipes the saved history; the next command retries.
function historyFor(userId) {
  let h = histories.get(userId);
  if (!h) {
    h = { lines: [], failed: false };
    h.refresh = () => {
      h.loaded = api.get(HISTORY_URL).then(
        (item) => { h.failed = false; h.lines.splice(0, h.lines.length, ...(Array.isArray(item.lines) ? item.lines : [])); },
        (err) => {
          if (err.status === 404) { h.failed = false; return; }
          h.failed = true;
          console.warn('[console] history not loaded:', err.message);
        },
      );
      return h.loaded;
    };
    histories.set(userId, h);
  }
  h.refresh();
  return h;
}

async function serverMessage(res) {
  const text = await res.text().catch(() => '');
  try { return JSON.parse(text).error || text; } catch { return text || res.statusText; }
}

function makeSys(os, win, getColumns) {
  const fail = (e) => { throw e; };
  return {
    user: os.user,
    now: () => new Date(),
    clock24: () => os.settings.get('clock24') !== false,
    columns: getColumns,
    fs: {
      list: (p) => api.get('/api/fs/list?path=' + enc(p)).then((r) => r.entries),
      stat: (p) => api.get('/api/fs/stat?path=' + enc(p)),
      async read(p) {
        const res = await fetch('/api/fs/read?path=' + enc(p), { headers: { 'X-Requested-With': 'studiolo', 'X-Client-Id': clientId }, credentials: 'same-origin' }).catch(() => fail(Object.assign(new Error('Cannot reach the Studiolo server.'), { status: 0 })));
        if (!res.ok) throw Object.assign(new Error(await serverMessage(res)), { status: res.status });
        return res.text();
      },
      write: (p, text, { overwrite } = {}) => api.put('/api/fs/write?path=' + enc(p) + (overwrite ? '&overwrite=1' : ''), text, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }),
      mkdir: (p, parents) => api.post('/api/fs/mkdir', { path: p, parents: !!parents }),
      move: (from, to) => api.post('/api/fs/move', { from, to }),
      copy: (from, to) => api.post('/api/fs/copy', { from, to }),
      trash: (p) => api.post('/api/fs/trash', { path: p }),
      usage: () => api.get('/api/fs/usage'),
    },
    stats: () => api.get('/api/stats'),
    presence: () => api.get('/api/presence').then((r) => r.users || []),
    apps: () => api.get('/api/apps').then((r) => r.apps || []),
    notify: ({ title, body }) => os.notify({ title, body, app: 'console' }),
    openFile: (p, opts) => os.openFile(p, opts),
    openFolder: (p) => os.openApp('cabinet', { path: p }),
    openApp: (id, args) => os.openApp(id, args),
    getTheme: () => os.settings.get('theme') || 'auto',
    setTheme: (v) => os.settings.set('theme', v),
    close: () => win.close(),
  };
}

let blockSeq = 0;
const nextId = () => ++blockSeq;

function Spans({ text, spans, onLink }) {
  if (!spans || !spans.length) return text;
  const parts = [];
  let at = 0;
  for (const s of spans) {
    if (s.from > at) parts.push(text.slice(at, s.from));
    const t = text.slice(s.from, s.to);
    if (s.path || s.app) {
      parts.push(html`<a href="#" class=${'cn-link' + (s.dir ? ' cn-dir' : s.app ? ' cn-app' : ' cn-file') + (s.cls ? ' cn-' + s.cls : '')}
        title=${s.app ? 'Open ' + s.app : s.dir ? 'Go into this folder' : 'Open this file'}
        onClick=${(e) => { e.preventDefault(); onLink(s); }}>${t}</a>`);
    } else parts.push(html`<span class=${'cn-' + s.cls}>${t}</span>`);
    at = s.to;
  }
  if (at < text.length) parts.push(text.slice(at));
  return parts;
}

export default function Console({ win, os, args }) {
  const [blocks, setBlocks] = useState(() => [{ id: nextId(), kind: 'note', text: 'Studiolo Console. Your own files, nothing else. Type help to see the commands.' }]);
  const [line, setLine] = useState('');
  const [cwd, setCwd] = useState(args.cwd || '/');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState(null); // Ctrl+R: { q, at (history index or -1), draft }
  const inputRef = useRef(null);
  const screenRef = useRef(null);
  const measureRef = useRef(null);
  const hist = useRef(null);
  if (!hist.current) hist.current = historyFor(os.user.id);
  const lineRef = useRef('');
  lineRef.current = line;
  const walk = useRef({ pos: -1, draft: '' });
  const tabs = useRef(0);
  const runToken = useRef(0);
  const pendingCursor = useRef(null);

  const columns = () => {
    const el = screenRef.current;
    const m = measureRef.current;
    if (!el || !m) return 80;
    const ch = m.getBoundingClientRect().width / 10 || 8;
    return Math.max(20, Math.floor((el.clientWidth - 24) / ch));
  };

  const shellRef = useRef(null);
  if (!shellRef.current) {
    shellRef.current = createShell(makeSys(os, win, columns), { cwd: args.cwd || '/', history: hist.current.lines });
  }
  const shell = shellRef.current;

  // Start in args.cwd if it is a real folder; otherwise say so and start at home.
  useEffect(() => {
    if (!args.cwd || args.cwd === '/') return;
    api.get('/api/fs/stat?path=' + enc(args.cwd)).then(
      (e) => { if (e.type !== 'dir') throw new Error('not a folder'); },
      () => { throw new Error('missing'); },
    ).catch(() => {
      shell.state.cwd = '/';
      setCwd('/');
      push([{ kind: 'err', text: `The folder ${args.cwd} is not there any more, so Console starts at home.` }]);
    });
  }, []);

  // Another window or tab opened Console with a new folder: go there.
  useEffect(() => {
    if (args.cwd && args.cwd !== shell.state.cwd) {
      shell.state.oldCwd = shell.state.cwd;
      shell.state.cwd = args.cwd;
      setCwd(args.cwd);
    }
  }, [args.cwd]);

  useEffect(() => {
    win.setTitle('Console — ' + displayPath(cwd));
    if ((args.cwd || '/') !== cwd) win.setArgs({ cwd });
  }, [cwd]);

  // History typed in another tab arrives through data.changed.
  useEffect(() => os.events.on('data.changed', (e) => {
    if (e.app !== 'console' || e.collection !== 'history' || e.origin === clientId) return;
    const lines = e.op === 'delete' ? [] : (e.item && Array.isArray(e.item.lines) ? e.item.lines : null);
    if (lines) hist.current.lines.splice(0, hist.current.lines.length, ...lines);
  }), []);

  function push(newBlocks, clear = false) {
    setBlocks((prev) => {
      const next = (clear ? [] : prev).concat(newBlocks.map((b) => ({ ...b, id: nextId() })));
      return next.length > MAX_BLOCKS ? next.slice(next.length - MAX_BLOCKS) : next;
    });
  }

  // Keep the newest line in view.
  useLayoutEffect(() => {
    const el = screenRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [blocks, busy]);

  // Put new text in the line with the cursor at `at`. When the text does not change there is no
  // render to wait for, so the cursor moves at once (and no stale position is left behind).
  function setLineAt(text, at) {
    if (text === lineRef.current) {
      pendingCursor.current = null;
      inputRef.current?.setSelectionRange(at, at);
      return;
    }
    pendingCursor.current = at;
    lineRef.current = text;
    setLine(text);
  }

  useLayoutEffect(() => {
    if (pendingCursor.current !== null && inputRef.current) {
      inputRef.current.setSelectionRange(pendingCursor.current, pendingCursor.current);
      pendingCursor.current = null;
    }
  });

  // Focus the line when the window comes to the front (unless text is being selected). The shell
  // focuses the window frame itself after it mounts, so pass that focus on to the line.
  const rootRef = useRef(null);
  const focusLine = () => {
    if (!String(window.getSelection?.() || '')) inputRef.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    const frame = rootRef.current?.closest('.st-window');
    const onFrameFocus = (e) => { if (e.target === frame) focusLine(); };
    frame?.addEventListener('focus', onFrameFocus);
    const t = setTimeout(focusLine, 0);
    return () => { frame?.removeEventListener('focus', onFrameFocus); clearTimeout(t); };
  }, []);
  useEffect(() => {
    if (!win.focused) return undefined;
    const t = setTimeout(focusLine, 0);
    return () => clearTimeout(t);
  }, [win.focused]);

  async function saveHistory(lines) {
    if (hist.current.failed) return;
    try {
      await api.put(HISTORY_URL, { lines: lines.slice(-MAX_HISTORY) });
    } catch (err) {
      push([{ kind: 'err', text: `History not saved: ${err.message}` }]);
    }
  }
  shell.state.history = hist.current.lines; // `history -c` empties this same list

  const promptText = (dir) => `${os.user.username}@studiolo:${displayPath(dir)}$`;

  async function run(text) {
    const echo = { kind: 'cmd', prompt: promptText(shell.state.cwd), text };
    walk.current = { pos: -1, draft: '' };
    setLine('');
    if (!text.trim()) { push([echo]); return; }
    if (hist.current.failed) await hist.current.refresh();
    await hist.current.loaded;
    const h = hist.current.lines;
    if (!text.startsWith(' ') && h[h.length - 1] !== text) {
      h.push(text);
      if (h.length > MAX_HISTORY) h.splice(0, h.length - MAX_HISTORY);
    }
    push([echo]);
    const token = ++runToken.current;
    setBusy(true);
    let result;
    try {
      result = await shell.run(text);
    } catch (err) {
      result = { blocks: [{ kind: 'err', text: `Something went wrong: ${err.message}` }] };
    }
    if (/^\s*history\s+-c\b/.test(text)) await saveHistory([]);
    else saveHistory(h);
    if (token !== runToken.current) return; // abandoned with Ctrl+C
    setBusy(false);
    setCwd(shell.state.cwd);
    if (result.clear) push(result.blocks, true);
    else if (result.blocks.length) push(result.blocks);
    requestAnimationFrame(() => inputRef.current?.focus({ preventScroll: true }));
  }

  function onLink(s) {
    if (s.app) { os.openApp(s.app, {}); return; }
    if (s.dir) { if (!busy) run('cd ' + quoteArg(s.path) + ' && ls'); return; }
    os.openFile(s.path);
  }

  async function onTab() {
    const el = inputRef.current;
    const cursor = el ? el.selectionStart : line.length;
    tabs.current++;
    const again = tabs.current > 1;
    const asked = line;
    let c;
    try {
      c = await shell.complete(asked, cursor);
    } catch {
      return;
    }
    if (lineRef.current !== asked) return; // typed on while the folder was loading: keep that
    if (c.line !== asked) {
      tabs.current = 0;
      setLineAt(c.line, c.cursor);
      return;
    }
    if (c.choices && c.choices.length && again) {
      tabs.current = 0;
      push([{ kind: 'cmd', prompt: promptText(shell.state.cwd), text: line }, { kind: 'out', text: c.choices.join('   ') + '\n' }]);
    }
  }

  // Ctrl+R: the latest history line at or before `from` that contains q (any case).
  function findMatch(q, from) {
    if (!q) return -1;
    const h = hist.current.lines;
    const needle = q.toLowerCase();
    for (let i = Math.min(from, h.length - 1); i >= 0; i--) if (h[i].toLowerCase().includes(needle)) return i;
    return -1;
  }

  function onSearchKey(e) {
    const h = hist.current.lines;
    const ctrl = e.ctrlKey && !e.altKey && !e.metaKey;
    const k = e.key.toLowerCase();
    const match = search.at >= 0 ? h[search.at] : '';
    if (ctrl && k === 'r') {
      e.preventDefault();
      const at = findMatch(search.q, (search.at >= 0 ? search.at : h.length) - 1);
      if (at >= 0) setSearch({ ...search, at });
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      setSearch(null);
      if (!busy) run(match);
      return;
    }
    if (ctrl && (k === 'c' || k === 'g')) {
      if (String(window.getSelection?.() || '')) return;
      e.preventDefault();
      setSearch(null);
      lineRef.current = '\u0000';
      setLineAt(search.draft, search.draft.length);
      return;
    }
    if (['Escape', 'Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const text = match || search.draft;
      setSearch(null);
      lineRef.current = '\u0000'; // force the new text and cursor in
      setLineAt(text, text.length);
    }
  }

  function onKeyDown(e) {
    const el = e.currentTarget;
    if (search) { onSearchKey(e); return; }
    if (e.key !== 'Tab') tabs.current = 0;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (busy) return;
      run(line);
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      if (!busy) onTab();
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const h = hist.current.lines;
      const w = walk.current;
      if (e.key === 'ArrowUp') {
        if (!h.length) return;
        if (w.pos === -1) { w.draft = line; w.pos = h.length - 1; } else if (w.pos > 0) w.pos--;
        else return;
        setLineAt(h[w.pos], h[w.pos].length);
      } else {
        if (w.pos === -1) return;
        if (w.pos < h.length - 1) { w.pos++; setLineAt(h[w.pos], h[w.pos].length); } else {
          w.pos = -1;
          setLineAt(w.draft, w.draft.length);
        }
      }
      return;
    }
    const ctrl = e.ctrlKey && !e.altKey && !e.metaKey;
    const k = e.key.toLowerCase();
    if (ctrl && k === 'c' && !e.shiftKey) {
      // With text selected (on the screen or in the line), Ctrl+C copies as usual.
      const sel = String(window.getSelection?.() || '');
      if (sel || el.selectionStart !== el.selectionEnd) return;
      e.preventDefault();
      push([{ kind: 'cmd', prompt: promptText(shell.state.cwd), text: line + '^C' }]);
      if (busy) { runToken.current++; setBusy(false); setCwd(shell.state.cwd); }
      walk.current = { pos: -1, draft: '' };
      setLine('');
      return;
    }
    if (ctrl && k === 'l') {
      e.preventDefault();
      setBlocks([]);
      return;
    }
    if (ctrl && k === 'r') {
      // Search the history (and never reload the page by accident).
      e.preventDefault();
      if (!busy) setSearch({ q: '', at: -1, draft: line });
      return;
    }
    if (ctrl && k === 'u') {
      e.preventDefault();
      const cur = el.selectionStart;
      setLineAt(line.slice(cur), 0);
    }
  }

  // A click on the screen puts the cursor in the line, but never spoils a text selection.
  function onScreenMouseUp(e) {
    if (e.target.closest('a')) return;
    if (String(window.getSelection?.() || '')) return;
    inputRef.current?.focus({ preventScroll: true });
  }

  return html`<div class="cn-root" ref=${rootRef} onMouseUp=${onScreenMouseUp}>
    <div class="cn-screen" ref=${screenRef} role="log" aria-label="Console output" aria-live="polite">
      ${blocks.map((b) => b.kind === 'cmd'
        ? html`<div class="cn-cmd" key=${b.id}><span class="cn-prompt">${b.prompt}</span> <span class="cn-typed">${b.text}</span></div>`
        : html`<pre class=${'cn-' + b.kind} key=${b.id}><${Spans} text=${b.text} spans=${b.spans} onLink=${onLink} /></pre>`)}
      <div class=${'cn-cmd cn-current' + (search ? ' is-search' : '')}>
        <label class="cn-prompt" for=${'cn-in-' + win.id}>${search ? '(history search)' : promptText(cwd)}</label>
        <input id=${'cn-in-' + win.id} class="cn-input" ref=${inputRef} value=${search ? search.q : busy ? '' : line} readOnly=${busy && !search}
          placeholder=${search ? 'type part of a command' : busy ? 'Working… Ctrl+C stops waiting' : ''}
          autocomplete="off" autocapitalize="off" spellcheck=${false} aria-label=${search ? 'Search the history' : 'Command'}
          onInput=${(e) => {
            if (search) { const q = e.target.value; setSearch({ ...search, q, at: findMatch(q, hist.current.lines.length - 1) }); return; }
            pendingCursor.current = null; lineRef.current = e.target.value; setLine(e.target.value); walk.current.pos = -1;
          }}
          onKeyDown=${onKeyDown} />
        ${search && html`<span class=${'cn-found' + (search.at < 0 && search.q ? ' is-none' : '')}>${search.at >= 0 ? hist.current.lines[search.at] : search.q ? 'nothing in the history matches' : 'Enter runs the match, Ctrl+R finds an older one, Escape edits it'}</span>`}
      </div>
      <span class="cn-measure" ref=${measureRef} aria-hidden="true">MMMMMMMMMM</span>
    </div>
  </div>`;
}
