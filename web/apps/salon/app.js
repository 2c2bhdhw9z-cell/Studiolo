// Salon: chat rooms and direct messages between the people of this Studiolo, live over /api/events.
import { html, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from '/os/lib.js';
import {
  Button, IconButton, Icon, SearchField, TextField, Dialog, EmptyState, Avatar, Spinner, MenuButton, Tooltip,
  confirm, prompt, toast, formatTime, formatDate, cx,
} from '/ui/index.js';
import {
  REACTIONS, PAGE, buildRows, mergeMessages, parseMessage, plainPreview, mentionAt, insertMention, filterPeople,
  typingLabel, whoList, seenBy, dayLabel, firstName,
} from './model.js';

const enc = encodeURIComponent;
const R = (id) => `/api/chat/rooms/${enc(id)}`;
const TYPING_EVERY_MS = 3000;
const fail = (e) => toast(e?.message || 'Something went wrong.', { kind: 'error' });
const REACTION_NAMES = ['Like', 'Love', 'Haha', 'Hooray', 'Wow', 'Thanks'];
const reactionName = (e) => REACTION_NAMES[REACTIONS.indexOf(e)] || '';

// Some systems (a bare Linux, a test sandbox) have no colour emoji font; then reactions also show a word.
let emojiOk = null;
function canDrawEmoji() {
  if (emojiOk != null) return emojiOk;
  emojiOk = true;
  try {
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 24;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.font = '18px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText('😂', 0, 0);
    const d = ctx.getImageData(0, 0, 24, 24).data;
    emojiOk = false;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 0 && (Math.abs(d[i] - d[i + 1]) > 30 || Math.abs(d[i + 1] - d[i + 2]) > 30)) { emojiOk = true; break; }
    }
  } catch {
    emojiOk = true;
  }
  return emojiOk;
}

function debounce(fn, ms) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}

// ---------- message text ----------
function Inline({ tokens, known, me }) {
  return tokens.map((t, i) => {
    switch (t.t) {
      case 'text': return t.v;
      case 'code': return html`<code key=${i}>${t.v}</code>`;
      case 'b': return html`<strong key=${i}><${Inline} tokens=${t.c} known=${known} me=${me} /></strong>`;
      case 'i': return html`<em key=${i}><${Inline} tokens=${t.c} known=${known} me=${me} /></em>`;
      case 's': return html`<del key=${i}><${Inline} tokens=${t.c} known=${known} me=${me} /></del>`;
      case 'link': return html`<a key=${i} href=${t.href} target="_blank" rel="noopener noreferrer">${t.v}</a>`;
      case 'mention':
        return known(t.name) ? html`<span key=${i} class=${cx('salon-mention', t.name === me && 'is-me')}>${t.v}</span>` : t.v;
      default: return null;
    }
  });
}

function Lines({ lines, known, me }) {
  return lines.map((tokens, j) => html`${j ? html`<br />` : null}<${Inline} tokens=${tokens} known=${known} me=${me} />`);
}

function MessageText({ text, known, me, suffix }) {
  const blocks = useMemo(() => parseMessage(text), [text]);
  const lastP = blocks.length && blocks[blocks.length - 1].t === 'p';
  return html`${blocks.map((b, i) => {
    if (b.t === 'pre') return html`<pre key=${i}><code>${b.v}</code></pre>`;
    if (b.t === 'quote') return html`<blockquote key=${i}><${Lines} lines=${b.lines} known=${known} me=${me} /></blockquote>`;
    return html`<p key=${i}><${Lines} lines=${b.lines} known=${known} me=${me} />${lastP && i === blocks.length - 1 ? suffix : null}</p>`;
  })}${lastP ? null : suffix}`;
}

function Person({ user, size = 28, online }) {
  const name = user?.displayName || 'Someone';
  return html`<span class="salon-person">
    <${Avatar} name=${name} size=${size} src=${typeof user?.avatar === 'string' && user.avatar ? user.avatar : undefined} />
    ${online != null ? html`<span class=${cx('salon-dot', online && 'is-on')} title=${online ? 'Online' : 'Offline'} aria-label=${online ? 'Online' : 'Offline'}></span>` : null}
  </span>`;
}

// ---------- inline editor for one of my messages ----------
function EditBox({ value, onChange, onSave, onCancel }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight + 2, 220)}px`;
  }, [value]);
  return html`<div class="salon-edit">
    <textarea ref=${ref} class="salon-input" aria-label="Edit message" value=${value} rows="1"
      onInput=${(e) => onChange(e.target.value)}
      onKeyDown=${(e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); onSave(); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCancel(); }
      }} />
    <div class="salon-edit-actions">
      <span class="salon-hint">Enter saves · Escape cancels</span>
      <${Button} size="s" variant="quiet" onClick=${onCancel}>Cancel<//>
      <${Button} size="s" variant="primary" onClick=${onSave}>Save<//>
    </div>
  </div>`;
}

// ---------- dialogs ----------
function BrowseDialog({ os, onClose, onOpen, onLeave }) {
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState(null);
  const load = useCallback(() => os.api.get('/api/chat/directory').then((r) => setList(r.rooms)).catch((e) => { setList([]); fail(e); }), []);
  useEffect(() => {
    load();
    return os.events.on('chat.room', load);
  }, []);
  async function join(r) {
    setBusy(r.id);
    try {
      await os.api.post(`${R(r.id)}/join`);
      onOpen(r.id);
    } catch (e) { fail(e); } finally { setBusy(null); }
  }
  async function leave(r) {
    setBusy(r.id);
    try {
      if (await onLeave(r)) await load();
    } finally { setBusy(null); }
  }
  return html`<${Dialog} open title="Browse rooms" onClose=${onClose} footer=${html`<${Button} onClick=${onClose}>Close<//>`}>
    <div class="salon-browse">
      ${list == null ? html`<div class="salon-center"><${Spinner} /></div>` : null}
      ${list && !list.length ? html`<p class="salon-muted">There are no public rooms yet. Make one with New room.</p>` : null}
      ${(list || []).map((r) => html`<div class="salon-browse-row" key=${r.id}>
        <span class="salon-hash" aria-hidden="true">#</span>
        <div class="salon-browse-body">
          <div class="salon-browse-name">${r.name}</div>
          <div class="salon-browse-sub">${r.memberCount} ${r.memberCount === 1 ? 'member' : 'members'}${r.topic ? ` · ${r.topic}` : ''}</div>
        </div>
        ${r.joined
          ? html`<${Button} size="s" variant="quiet" disabled=${busy === r.id} onClick=${() => leave(r)}>Leave<//><${Button} size="s" onClick=${() => onOpen(r.id)}>Open<//>`
          : html`<${Button} size="s" variant="primary" disabled=${busy === r.id} onClick=${() => join(r)}>Join<//>`}
      </div>`)}
    </div>
  <//>`;
}

function NewRoomDialog({ os, onClose, onCreated }) {
  const [name, setName] = useState('');
  const [topic, setTopic] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  async function create(e) {
    e?.preventDefault();
    if (busy) return;
    if (!name.trim().replace(/^#+/, '')) { setErr('A room needs a name.'); return; }
    setBusy(true);
    try {
      const room = await os.api.post('/api/chat/rooms', { name, topic });
      onCreated(room.id);
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  }
  return html`<${Dialog} open title="New room" onClose=${onClose} footer=${html`
      <${Button} onClick=${onClose}>Cancel<//>
      <${Button} variant="primary" disabled=${busy} onClick=${create}>Create room<//>`}>
    <form class="salon-form" onSubmit=${create}>
      <${TextField} label="Name" value=${name} onChange=${(v) => { setName(v); setErr(null); }} error=${err} maxlength="41" placeholder="Workshop" data-autofocus="" />
      <${TextField} label="Topic" value=${topic} onChange=${setTopic} maxlength="200" placeholder="What the room is for (optional)" hint="Everyone on this Studiolo can find and join the room." />
      <button type="submit" hidden></button>
    </form>
  <//>`;
}

function NewMessageDialog({ os, users, online, onClose, onPick }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const list = filterPeople(users, q, { exclude: os.user.id, limit: 50 });
  async function pick(u) {
    if (busy) return;
    setBusy(true);
    try {
      const room = await os.api.post('/api/chat/dm', { user: u.id });
      onPick(room.id);
    } catch (e) { fail(e); } finally { setBusy(false); }
  }
  return html`<${Dialog} open title="New message" onClose=${onClose} footer=${html`<${Button} onClick=${onClose}>Cancel<//>`}>
    <div class="salon-form">
      <${SearchField} value=${q} onChange=${setQ} placeholder="Find a person" label="Find a person" data-autofocus=""
        onKeyDown=${(e) => { if (e.key === 'Enter' && list[0]) { e.preventDefault(); pick(list[0]); } }} />
      <div class="salon-people" role="list">
        ${list.length ? null : html`<p class="salon-muted">${q ? `No one called “${q}” on this Studiolo.` : 'You are the only person on this Studiolo.'}</p>`}
        ${list.map((u) => html`<button class="salon-people-row" role="listitem" key=${u.id} disabled=${busy} onClick=${() => pick(u)}>
          <${Person} user=${u} size=${28} online=${online.has(u.id)} />
          <span class="salon-people-name">${u.displayName}</span>
          <span class="salon-muted">@${u.username}</span>
        </button>`)}
      </div>
    </div>
  <//>`;
}

// ---------- the app ----------
export default function Salon({ win, os, args }) {
  const me = os.user;
  const [rooms, setRooms] = useState(null);
  const [users, setUsers] = useState([]);
  const [online, setOnline] = useState(() => new Set());
  const [currentId, setCurrentId] = useState(null);
  const [info, setInfo] = useState(null);
  const [conv, setConv] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [text, setText] = useState('');
  const [reply, setReply] = useState(null);
  const [editing, setEditing] = useState(null);
  const [typing, setTyping] = useState({});
  const [now, setNow] = useState(() => Date.now());
  const [atBottom, setAtBottom] = useState(true);
  const [newBelow, setNewBelow] = useState(0);
  const [highlight, setHighlight] = useState(null);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState(null);
  const [showMembers, setShowMembers] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [mention, setMention] = useState(null);
  const [h24, setH24] = useState(os.settings.get('clock24') !== false);
  const noEmoji = useMemo(() => !canDrawEmoji(), []);

  const listRef = useRef();
  const composerRef = useRef();
  const convRef = useRef(null);
  const currentRef = useRef(null);
  const textRef = useRef('');
  const replyRef = useRef(null);
  const drafts = useRef(new Map());
  const pendingScroll = useRef(null);
  const atBottomRef = useRef(true);
  const olderRef = useRef(false);
  const myReadRef = useRef(0);
  const typingSent = useRef(null);
  const openToken = useRef(0);
  const loading = useRef(null);
  const hlTimer = useRef();
  const editingRef = useRef(null);
  textRef.current = text;
  replyRef.current = reply;
  editingRef.current = editing;

  const putConv = (next) => {
    convRef.current = next;
    setConv(next);
  };
  const focusComposer = () => requestAnimationFrame(() => composerRef.current?.focus());

  // ---------- people ----------
  const usersById = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const people = info?.people || [];
  const nameOf = (id) => usersById.get(id)?.displayName || people.find((p) => p.id === id)?.displayName || 'Someone';
  const memberNames = useMemo(() => new Set(people.map((p) => String(p.username || '').toLowerCase())), [people]);
  const known = (name) => memberNames.has(name);

  // ---------- loading ----------
  const loadRooms = useCallback(async () => {
    try {
      const r = await os.api.get('/api/chat/rooms');
      setRooms(r.rooms);
      return r.rooms;
    } catch (e) {
      setRooms((x) => x || []);
      if (e.status !== 401) fail(e);
      return null;
    }
  }, []);
  const refreshRooms = useMemo(() => debounce(loadRooms, 200), []);
  const loadInfo = (id) => os.api.get(R(id)).then((r) => { if (currentRef.current === id) setInfo(r); }).catch(() => {});

  async function openRoom(id, { messageId = null } = {}) {
    if (!id) return;
    const prev = currentRef.current;
    if (prev === id && !convRef.current && loading.current) {
      // The same room is still loading: wait for it, then jump.
      await loading.current;
    } else if (prev !== id || !convRef.current) {
      if (prev && prev !== id) drafts.current.set(prev, { text: textRef.current, reply: replyRef.current, editing: editingRef.current });
      const d = drafts.current.get(id) || { text: '', reply: null, editing: null };
      setText(d.text);
      setReply(d.reply);
      setEditing(d.editing || null);
      editingRef.current = d.editing || null;
      setMention(null);
      setLoadError(null);
      currentRef.current = id;
      setCurrentId(id);
      putConv(null);
      setInfo(null);
      setNewBelow(0);
      atBottomRef.current = true;
      setAtBottom(true);
      if (args?.roomId !== id || args?.messageId) win.setArgs({ roomId: id });
      const token = ++openToken.current;
      const pending = Promise.all([os.api.get(R(id)), os.api.get(`${R(id)}/messages?limit=${PAGE}`)]);
      loading.current = pending.catch(() => {});
      try {
        const [room, page] = await pending;
        if (token !== openToken.current) return;
        setInfo(room);
        myReadRef.current = page.readSeq || 0;
        pendingScroll.current = { type: 'initial' };
        putConv({ roomId: id, messages: page.messages, hasMore: page.hasMore, reads: page.reads || {}, newAfterSeq: page.readSeq || 0 });
      } catch (e) {
        if (token !== openToken.current) return;
        setLoadError(e.message || 'This conversation could not be opened.');
        return;
      } finally {
        if (token === openToken.current) loading.current = null;
      }
    }
    if (currentRef.current !== id || !convRef.current) return;
    if (messageId) {
      await jumpTo(messageId);
      // Forget the message in args, so the same notification works again and a reload opens the latest.
      if (currentRef.current === id) win.setArgs({ roomId: id });
    }
    // An edit that was open in this room keeps the focus (its box focuses itself when it mounts).
    if (!editingRef.current) focusComposer();
  }

  async function jumpTo(messageId) {
    for (let i = 0; i < 80; i += 1) {
      const c = convRef.current;
      if (!c) return;
      if (c.messages.some((m) => m.id === messageId)) {
        pendingScroll.current = { type: 'message', id: messageId };
        putConv({ ...c });
        setHighlight(messageId);
        clearTimeout(hlTimer.current);
        hlTimer.current = setTimeout(() => setHighlight(null), 4000);
        return;
      }
      if (!c.hasMore || !c.messages.length) {
        toast('That message is no longer here. It may have been deleted.');
        return;
      }
      try {
        const page = await os.api.get(`${R(c.roomId)}/messages?limit=100&before=${c.messages[0].seq}`);
        const cur = convRef.current;
        if (!cur || cur.roomId !== c.roomId) return;
        const el = listRef.current;
        pendingScroll.current = el ? { type: 'anchor', top: el.scrollTop, height: el.scrollHeight } : null;
        putConv({ ...cur, messages: mergeMessages(page.messages, cur.messages), hasMore: page.hasMore });
      } catch (e) {
        fail(e);
        return;
      }
    }
  }

  async function loadOlder() {
    const c = convRef.current;
    if (!c || !c.hasMore || olderRef.current || !c.messages.length) return;
    olderRef.current = true;
    setLoadingOlder(true);
    try {
      const page = await os.api.get(`${R(c.roomId)}/messages?limit=${PAGE}&before=${c.messages[0].seq}`);
      const cur = convRef.current;
      if (!cur || cur.roomId !== c.roomId) return;
      const el = listRef.current;
      pendingScroll.current = el ? { type: 'anchor', top: el.scrollTop, height: el.scrollHeight } : null;
      putConv({ ...cur, messages: mergeMessages(page.messages, cur.messages), hasMore: page.hasMore });
    } catch (e) {
      fail(e);
    } finally {
      olderRef.current = false;
      setLoadingOlder(false);
    }
  }

  // First load: rooms, people, presence; open the room in args, else General, else the newest.
  useEffect(() => {
    (async () => {
      const rs = await loadRooms();
      if (!currentRef.current && !args?.roomId && rs && rs.length) openRoom((rs.find((r) => r.id === 'general') || rs[0]).id);
    })();
    os.api.get('/api/users').then((r) => setUsers(r.users || [])).catch(() => {});
    const presence = () => os.api.get('/api/presence').then((r) => setOnline(new Set((r.users || []).map((u) => u.id)))).catch(() => {});
    presence();
    const t = setInterval(presence, 15000);
    const offClock = os.settings.on('clock24', (v) => setH24(v !== false));
    return () => { clearInterval(t); offClock(); clearTimeout(hlTimer.current); };
  }, []);

  // Args from a notification ({ roomId, messageId }) or a reload ({ roomId }).
  const argsKey = `${args?.roomId || ''}|${args?.messageId || ''}`;
  useEffect(() => {
    if (!args?.roomId) return;
    // Our own setArgs({ roomId }) after opening a room must not reopen it (and drop a pending jump).
    if (args.roomId === currentRef.current && !args.messageId) return;
    openRoom(args.roomId, { messageId: args.messageId || null });
  }, [argsKey]);

  // Window title "Salon — #General".
  useEffect(() => {
    win.setTitle(info ? `Salon — ${info.kind === 'dm' ? info.name : `#${info.name}`}` : 'Salon');
  }, [info?.name, info?.kind]);

  // ---------- live events ----------
  useEffect(() => {
    const dropTyping = (roomId, userId) => setTyping((t) => {
      if (!t[roomId]?.[userId]) return t;
      const room = { ...t[roomId] };
      delete room[userId];
      return { ...t, [roomId]: room };
    });
    const offs = [
      os.events.on('chat.message', (e) => {
        refreshRooms();
        if (e.message) dropTyping(e.roomId, e.message.from);
        const c = convRef.current;
        if (!c || c.roomId !== e.roomId || !e.message) return;
        const isNew = !c.messages.some((m) => m.id === e.message.id);
        if (isNew) {
          if (atBottomRef.current) pendingScroll.current = { type: 'bottom' };
          else if (e.message.from !== me.id) setNewBelow((n) => n + 1);
        }
        putConv({ ...c, messages: mergeMessages(c.messages, [e.message]) });
      }),
      os.events.on('chat.updated', (e) => {
        refreshRooms();
        const c = convRef.current;
        if (!c || c.roomId !== e.roomId) return;
        if (e.deleted) {
          putConv({ ...c, messages: c.messages.filter((m) => m.id !== e.id).map((m) => (m.replyTo === e.id ? { ...m, reply: null } : m)) });
        } else if (e.message) {
          const m2 = e.message;
          putConv({
            ...c,
            messages: c.messages.map((m) => {
              if (m.id === m2.id) return m2;
              if (m.reply && m.reply.id === m2.id) return { ...m, reply: { ...m.reply, text: m2.text.slice(0, 200) } };
              return m;
            }),
          });
        }
      }),
      os.events.on('chat.read', (e) => {
        if (e.userId === me.id) refreshRooms();
        const c = convRef.current;
        if (!c || c.roomId !== e.roomId) return;
        if (e.userId === me.id) myReadRef.current = Math.max(myReadRef.current, e.seq || 0);
        putConv({ ...c, reads: { ...c.reads, [e.userId]: Math.max(Number(e.seq) || 0, c.reads[e.userId] || 0) } });
      }),
      os.events.on('chat.typing', (e) => {
        if (!e.roomId || e.userId === me.id) return;
        const until = Date.now() + (Number(e.ttlMs) || 6000);
        setTyping((t) => ({ ...t, [e.roomId]: { ...(t[e.roomId] || {}), [e.userId]: { name: e.displayName || 'Someone', until } } }));
        setNow(Date.now());
      }),
      os.events.on('chat.room', (e) => {
        refreshRooms();
        if (e.roomId !== currentRef.current) return;
        if (e.reason === 'left' && e.userId === me.id) {
          currentRef.current = null;
          setCurrentId(null);
          putConv(null);
          setInfo(null);
          return;
        }
        loadInfo(e.roomId);
      }),
      os.events.on('connection', (e) => {
        // After the event stream comes back, catch up on what was missed.
        if (!e.online) return;
        refreshRooms();
        const c = convRef.current;
        if (!c) return;
        os.api.get(`${R(c.roomId)}/messages?limit=${PAGE}`).then((page) => {
          const cur = convRef.current;
          if (!cur || cur.roomId !== c.roomId) return;
          if (atBottomRef.current) pendingScroll.current = { type: 'bottom' };
          putConv({ ...cur, messages: mergeMessages(cur.messages, page.messages), reads: { ...cur.reads, ...(page.reads || {}) } });
        }).catch(() => {});
      }),
    ];
    return () => offs.forEach((off) => off());
  }, []);

  // Typing indicators expire on our own clock.
  const anyTyping = Object.values(typing).some((room) => Object.keys(room).length);
  useEffect(() => {
    if (!anyTyping) return undefined;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      setTyping((all) => {
        let changed = false;
        const next = {};
        for (const [roomId, room] of Object.entries(all)) {
          const kept = {};
          for (const [uid, v] of Object.entries(room)) {
            if (v.until > n) kept[uid] = v;
            else changed = true;
          }
          if (Object.keys(kept).length) next[roomId] = kept;
        }
        return changed ? next : all;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [anyTyping]);

  // ---------- scrolling ----------
  function checkBottom() {
    const el = listRef.current;
    if (!el) return;
    const bottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    if (bottom !== atBottomRef.current) {
      atBottomRef.current = bottom;
      setAtBottom(bottom);
    }
    if (bottom) setNewBelow(0);
  }
  function onScroll() {
    checkBottom();
    const el = listRef.current;
    const c = convRef.current;
    if (el && c && c.hasMore && el.scrollTop < 160) loadOlder();
  }
  useLayoutEffect(() => {
    const el = listRef.current;
    const p = pendingScroll.current;
    if (!el || !conv) return;
    if (p) {
      pendingScroll.current = null;
      const topOf = (node) => node.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop;
      if (p.type === 'bottom') el.scrollTop = el.scrollHeight;
      else if (p.type === 'anchor') el.scrollTop = p.top + (el.scrollHeight - p.height);
      else if (p.type === 'initial') {
        const line = el.querySelector('.salon-newline');
        if (line && el.scrollHeight - topOf(line) > el.clientHeight) el.scrollTop = Math.max(0, topOf(line) - 40);
        else el.scrollTop = el.scrollHeight;
      } else if (p.type === 'message') {
        const node = el.querySelector(`[data-mid="${CSS.escape(p.id)}"]`);
        if (node) el.scrollTop = Math.max(0, topOf(node) - el.clientHeight / 2 + node.offsetHeight / 2);
      }
    }
    checkBottom();
    // A short first page that does not fill the view: fetch more so scrolling up is possible.
    if (conv.hasMore && el.scrollHeight <= el.clientHeight + 20) loadOlder();
  }, [conv]);

  function jumpToLatest() {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    checkBottom();
    focusComposer();
  }

  // ---------- read marks ----------
  const lastMsg = conv?.messages.length ? conv.messages[conv.messages.length - 1] : null;
  const lastSeq = lastMsg?.seq || 0;
  useEffect(() => {
    // The ref, not the state: the layout effect may just have scrolled up to the New line in this render.
    if (!conv || !win.focused || !atBottomRef.current || document.hidden) return;
    if (lastSeq <= myReadRef.current) return;
    const id = conv.roomId;
    myReadRef.current = lastSeq;
    os.api.post(`${R(id)}/read`, { seq: lastSeq })
      .then(() => setRooms((rs) => rs && rs.map((r) => (r.id === id ? { ...r, unread: 0, readSeq: lastSeq } : r))))
      .catch(() => {});
  }, [conv?.roomId, lastSeq, win.focused, atBottom]);

  // ---------- search ----------
  useEffect(() => {
    const q = query.trim();
    if (!q) { setHits(null); return undefined; }
    let live = true;
    const t = setTimeout(() => {
      os.api.get(`/api/chat/search?q=${enc(q)}&limit=30`).then((r) => live && setHits(r.messages || [])).catch((e) => { if (live) { setHits([]); fail(e); } });
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [query]);

  // ---------- composer ----------
  useLayoutEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight + 2, 168)}px`;
  }, [text, currentId]);

  const mentionList = mention ? filterPeople(people, mention.query, { exclude: me.id }) : [];

  function sendTyping(v) {
    const id = currentRef.current;
    if (!id || !v.trim()) return;
    const n = Date.now();
    const last = typingSent.current;
    if (last && last.roomId === id && n - last.at < TYPING_EVERY_MS) return;
    typingSent.current = { roomId: id, at: n };
    os.api.post(`${R(id)}/typing`).catch(() => {});
  }
  function onInput(e) {
    const v = e.target.value;
    setText(v);
    const at = mentionAt(v, e.target.selectionStart);
    setMention(at ? { ...at, index: 0 } : null);
    sendTyping(v);
  }
  function onCaret(e) {
    const at = mentionAt(e.target.value, e.target.selectionStart);
    setMention((m) => (at ? { ...at, index: m && m.start === at.start ? m.index : 0 } : null));
  }
  function pickMention(p) {
    const el = composerRef.current;
    if (!el || !mention) return;
    const r = insertMention(el.value, mention, el.selectionStart, p.username);
    setText(r.text);
    setMention(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(r.caret, r.caret);
    });
  }
  async function send() {
    const id = currentRef.current;
    const body = textRef.current.trim();
    if (!id || !body) return;
    const rep = replyRef.current;
    setText('');
    setReply(null);
    setMention(null);
    drafts.current.delete(id);
    typingSent.current = null;
    try {
      const m = await os.api.post(`${R(id)}/messages`, { text: body, replyTo: rep?.id || null });
      const c = convRef.current;
      if (c && c.roomId === id) {
        pendingScroll.current = { type: 'bottom' };
        putConv({ ...c, messages: mergeMessages(c.messages, [m]), newAfterSeq: null });
      }
      refreshRooms();
    } catch (e) {
      fail(e);
      // Give the text back without losing anything typed since.
      if (currentRef.current === id) {
        setText(textRef.current ? `${body}\n${textRef.current}` : body);
        if (!replyRef.current) setReply(rep);
      } else {
        const d = drafts.current.get(id);
        drafts.current.set(id, { text: d?.text ? `${body}\n${d.text}` : body, reply: d?.reply || rep });
      }
    }
  }
  function lastOwn() {
    const c = convRef.current;
    if (!c) return null;
    for (let i = c.messages.length - 1; i >= 0; i -= 1) if (c.messages[i].from === me.id) return c.messages[i];
    return null;
  }
  function onKeyDown(e) {
    // Keys that confirm an input method's composition (Japanese, Chinese...) belong to it.
    if (e.isComposing || e.keyCode === 229) return;
    if (mention && mentionList.length) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const d = e.key === 'ArrowDown' ? 1 : -1;
        setMention({ ...mention, index: (mention.index + d + mentionList.length) % mentionList.length });
        return;
      }
      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
        e.preventDefault();
        pickMention(mentionList[Math.min(mention.index, mentionList.length - 1)]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setMention(null);
        return;
      }
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send();
      return;
    }
    if (e.key === 'ArrowUp' && !e.target.value && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
      const mine = lastOwn();
      if (mine) {
        e.preventDefault();
        startEdit(mine);
      }
      return;
    }
    if (e.key === 'Escape' && replyRef.current) {
      e.preventDefault();
      e.stopPropagation();
      setReply(null);
    }
  }

  // ---------- message actions ----------
  function startReply(m) {
    setReply({ id: m.id, name: m.fromUser?.displayName || 'Someone', text: m.text });
    focusComposer();
  }
  function startEdit(m) {
    setEditing({ id: m.id, roomId: m.roomId, text: m.text });
  }
  function cancelEdit() {
    setEditing(null);
    focusComposer();
  }
  async function saveEdit() {
    const ed = editing;
    if (!ed) return;
    const t = ed.text.trim();
    const orig = convRef.current?.messages.find((m) => m.id === ed.id);
    if (!t) {
      if (orig) await del(orig);
      return;
    }
    if (orig && t === orig.text.trim()) { cancelEdit(); return; }
    try {
      const m = await os.api.patch(`${R(ed.roomId)}/messages/${enc(ed.id)}`, { text: t });
      const c = convRef.current;
      if (c && c.roomId === ed.roomId) putConv({ ...c, messages: c.messages.map((x) => (x.id === m.id ? m : x)) });
      setEditing(null);
      focusComposer();
      refreshRooms();
    } catch (e) { fail(e); }
  }
  async function del(m) {
    const where = info?.kind === 'dm' ? `your conversation with ${info.name}` : `#${info?.name || 'this room'}`;
    const ok = await confirm({ title: 'Delete this message?', message: `It is removed for everyone in ${where}. This cannot be undone.`, confirmLabel: 'Delete', danger: true });
    if (!ok) { focusComposer(); return; }
    try {
      await os.api.del(`${R(m.roomId)}/messages/${enc(m.id)}`);
      const c = convRef.current;
      if (c && c.roomId === m.roomId) putConv({ ...c, messages: c.messages.filter((x) => x.id !== m.id).map((x) => (x.replyTo === m.id ? { ...x, reply: null } : x)) });
      if (editing?.id === m.id) setEditing(null);
      if (replyRef.current?.id === m.id) setReply(null);
      refreshRooms();
    } catch (e) { fail(e); }
    focusComposer();
  }
  async function react(m, emoji) {
    try {
      const u = await os.api.post(`${R(m.roomId)}/messages/${enc(m.id)}/react`, { emoji });
      const c = convRef.current;
      if (u && u.id && c && c.roomId === m.roomId) putConv({ ...c, messages: c.messages.map((x) => (x.id === u.id ? u : x)) });
    } catch (e) { fail(e); }
  }

  // ---------- rooms ----------
  async function leaveRoom(r) {
    const ok = await confirm({ title: `Leave #${r.name}?`, message: 'You stop getting its messages. You can join again from Browse rooms.', confirmLabel: 'Leave room' });
    if (!ok) return false;
    try {
      await os.api.post(`${R(r.id)}/leave`);
      drafts.current.delete(r.id);
      if (currentRef.current === r.id) {
        currentRef.current = null;
        setCurrentId(null);
        putConv(null);
        setInfo(null);
        win.setArgs({});
      }
      const rs = await loadRooms();
      if (!currentRef.current && rs && rs.length) openRoom((rs.find((x) => x.id === 'general') || rs[0]).id);
      return true;
    } catch (e) { fail(e); return false; }
  }
  async function editTopic() {
    if (!info) return;
    const v = await prompt({
      title: `Topic of #${info.name}`, label: 'Topic', value: info.topic || '', confirmLabel: 'Save',
      validate: (s) => (s.trim().length > 200 ? 'A topic can be at most 200 characters.' : null),
    });
    if (v == null) return;
    try { setInfo({ ...info, ...(await os.api.patch(R(info.id), { topic: v.trim() })) }); refreshRooms(); } catch (e) { fail(e); }
  }
  async function renameRoom() {
    if (!info) return;
    const v = await prompt({
      title: `Rename #${info.name}`, label: 'Name', value: info.name, confirmLabel: 'Rename',
      validate: (s) => (!s.trim().replace(/^#+/, '') ? 'A room needs a name.' : s.trim().length > 40 ? 'Room names can be at most 40 characters.' : null),
    });
    if (v == null || v.trim() === info.name) return;
    try { setInfo({ ...info, ...(await os.api.patch(R(info.id), { name: v.trim() })) }); refreshRooms(); } catch (e) { fail(e); }
  }
  async function openDm(user) {
    if (!user || user.id === me.id) return;
    try {
      const room = await os.api.post('/api/chat/dm', { user: user.id });
      await loadRooms();
      openRoom(room.id);
    } catch (e) { fail(e); }
  }

  // ---------- rendering ----------
  const time = (at) => formatTime(new Date(at), { hour24: h24 });
  const fullTime = (at) => `${formatDate(new Date(at), { style: 'medium' })} ${time(at)}`;
  const roomList = (rooms || []).filter((r) => r.kind !== 'dm');
  const dmList = (rooms || []).filter((r) => r.kind === 'dm');
  const isDm = info?.kind === 'dm';
  const title = info ? (isDm ? info.name : `#${info.name}`) : '';
  const typingNames = Object.values(typing[currentId] || {}).filter((v) => v.until > now).map((v) => v.name);
  const rows = useMemo(() => (conv ? buildRows(conv.messages, { newAfterSeq: conv.newAfterSeq, myId: me.id }) : []), [conv]);
  const seen = lastMsg && lastMsg.from === me.id ? seenBy(conv.reads, lastMsg, me.id) : [];

  function lastLine(r) {
    const m = r.lastMessage;
    if (!m) return r.kind === 'dm' ? 'No messages yet' : r.topic || 'No messages yet';
    const who = m.from === me.id ? 'You: ' : r.kind === 'dm' ? '' : `${firstName(m.fromUser?.displayName)}: `;
    return who + plainPreview(m.text, 70);
  }
  function shortWhen(at) {
    if (!at) return '';
    const d = new Date(at);
    const today = new Date();
    if (d.toDateString() === today.toDateString()) return time(at);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  function roomItem(r) {
    const active = r.id === currentId;
    const unread = active && atBottom && win.focused ? 0 : r.unread || 0;
    return html`<button key=${r.id} data-salon-room=${r.id} class=${cx('salon-room', active && 'is-active', unread && 'is-unread')} aria-current=${active ? 'true' : undefined}
        onClick=${() => { setQuery(''); openRoom(r.id); }}>
      <span class="salon-room-icon">${r.kind === 'dm' ? html`<${Person} user=${r.other} size=${30} online=${online.has(r.other?.id)} />` : html`<span class="salon-hash" aria-hidden="true">#</span>`}</span>
      <span class="salon-room-body">
        <span class="salon-room-name">${r.name}</span>
        <span class="salon-room-last">${lastLine(r)}</span>
      </span>
      <span class="salon-room-meta">
        <span class="salon-room-when">${shortWhen(r.lastMessage?.at || r.lastAt)}</span>
        ${unread ? html`<span class="salon-count" aria-label=${`${unread} unread`}>${unread > 99 ? '99+' : unread}</span>` : null}
      </span>
    </button>`;
  }
  function hitItem(m) {
    return html`<button key=${m.id} class="salon-hit" onClick=${() => openRoom(m.roomId, { messageId: m.id })}>
      <span class="salon-hit-head"><span class="salon-hit-room">${m.roomKind === 'dm' ? m.roomName : `#${m.roomName}`}</span><span class="salon-room-when">${shortWhen(m.at)}</span></span>
      <span class="salon-hit-text"><b>${m.fromUser?.displayName || 'Someone'}:</b> ${plainPreview(m.text, 140)}</span>
    </button>`;
  }

  function renderMessage(row) {
    const m = row.m;
    const mine = m.from === me.id;
    const mentionsMe = (m.mentions || []).includes(me.id);
    const reactions = Object.entries(m.reactions || {}).filter(([, ids]) => ids && ids.length);
    const edited = m.editedAt ? html` <span class="salon-edited" title=${`Edited ${fullTime(m.editedAt)}`}>(edited)</span>` : null;
    const isEditing = editing?.id === m.id;
    return html`<div key=${m.id} data-mid=${m.id} class=${cx('salon-msg', row.first && 'is-first', mine && 'is-mine', mentionsMe && 'is-mention', highlight === m.id && 'is-highlight', isEditing && 'is-editing')}>
      <div class="salon-msg-gutter">
        ${row.first ? html`<${Person} user=${m.fromUser} size=${34} />` : html`<time class="salon-msg-hovertime" datetime=${m.at} title=${fullTime(m.at)}>${time(m.at)}</time>`}
      </div>
      <div class="salon-msg-main">
        ${row.first ? html`<div class="salon-msg-head">
          <span class="salon-msg-name">${m.fromUser?.displayName || 'Someone'}</span>
          <time datetime=${m.at} title=${fullTime(m.at)}>${time(m.at)}</time>
        </div>` : null}
        ${m.reply ? html`<button class="salon-quote" title="Show the original message" onClick=${() => jumpTo(m.reply.id)}>
          <span class="salon-quote-name">${m.reply.fromUser?.displayName || 'Someone'}</span>
          <span class="salon-quote-text">${plainPreview(m.reply.text, 140)}</span>
        </button>` : m.replyTo ? html`<div class="salon-quote is-gone">The message this replies to was deleted.</div>` : null}
        ${isEditing
          ? html`<${EditBox} value=${editing.text} onChange=${(v) => setEditing((ed) => (ed ? { ...ed, text: v } : ed))} onSave=${saveEdit} onCancel=${cancelEdit} />`
          : html`<div class="salon-text"><${MessageText} text=${m.text} known=${known} me=${me.username} suffix=${edited} /></div>`}
        ${reactions.length ? html`<div class="salon-reactions">
          ${reactions.map(([emoji, ids]) => html`<${Tooltip} key=${emoji} text=${`${whoList(ids, nameOf, me.id)} reacted with ${emoji}`}>
            <button class=${cx('salon-react', ids.includes(me.id) && 'is-mine')} aria-pressed=${ids.includes(me.id) ? 'true' : 'false'}
              aria-label=${`${emoji} ${ids.length}: ${whoList(ids, nameOf, me.id)}`} onClick=${() => react(m, emoji)}>
              <span class="salon-react-emoji">${emoji}</span>${noEmoji && reactionName(emoji) ? html`<span class="salon-emoji-name">${reactionName(emoji)}</span>` : null}<span class="salon-react-n">${ids.length}</span>
            </button>
          <//>`)}
        </div>` : null}
      </div>
      ${isEditing ? null : html`<div class="salon-tools" role="toolbar" aria-label="Message actions">
        ${REACTIONS.map((e) => html`<button key=${e} class="salon-tool-emoji" title=${`React with ${e}`} aria-label=${`React with ${e}`} onClick=${() => react(m, e)}>${e}${noEmoji ? html`<span class="salon-emoji-name">${reactionName(e)}</span>` : null}</button>`)}
        <span class="salon-tools-sep"></span>
        <${IconButton} icon="reply" label="Reply" size="s" onClick=${() => startReply(m)} />
        ${mine ? html`<${IconButton} icon="pencil" label="Edit" size="s" onClick=${() => startEdit(m)} />
          <${IconButton} icon="trash" label="Delete" size="s" onClick=${() => del(m)} />` : null}
      </div>`}
    </div>`;
  }

  function renderRow(row) {
    if (row.type === 'day') return html`<div key=${row.key} class="salon-day" role="separator"><span>${dayLabel(row.at)}</span></div>`;
    if (row.type === 'new') return html`<div key=${row.key} class="salon-newline" role="separator" aria-label="New messages"><span>New</span></div>`;
    return renderMessage(row);
  }

  const menuItems = info && !isDm ? [
    { label: 'Change topic…', onClick: editTopic },
    info.createdBy === me.id ? { label: 'Rename room…', onClick: renameRoom } : null,
    '-',
    { label: 'Leave room', danger: true, onClick: () => leaveRoom(info) },
  ] : [];

  const conversation = !currentId
    ? html`<div class="salon-conv salon-center"><${EmptyState} icon="chat" title=${rooms && !rooms.length ? 'You are not in any room yet' : 'Pick a room or a person'}
        text="Rooms are open to everyone on this Studiolo; direct messages are between two people."
        action=${{ label: 'Browse rooms', onClick: () => setDialog('browse') }} /></div>`
    : loadError
      ? html`<div class="salon-conv salon-center"><${EmptyState} icon="warning" title="This conversation could not be opened" text=${loadError}
          action=${{ label: 'Browse rooms', onClick: () => setDialog('browse') }} /></div>`
      : html`<section class="salon-conv" aria-label=${title || 'Conversation'}>
      <header class="salon-head">
        ${info ? html`
          ${isDm ? html`<${Person} user=${info.other} size=${30} online=${online.has(info.other?.id)} />` : html`<span class="salon-head-hash" aria-hidden="true">#</span>`}
          <div class="salon-head-text">
            <h2 class="salon-head-name">${info.name}</h2>
            ${isDm
              ? html`<span class="salon-head-topic">${online.has(info.other?.id) ? 'Online' : 'Offline'} · @${info.other?.username || ''}</span>`
              : html`<button class="salon-head-topic is-button" title=${info.topic ? `${info.topic} (click to change)` : 'Change the topic'} onClick=${editTopic}><span class="salon-ellipsis">${info.topic || 'Add a topic'}</span></button>`}
          </div>
          <div class="salon-head-actions">
            ${isDm ? null : html`<${Button} size="s" variant="quiet" icon="users" aria-pressed=${showMembers ? 'true' : 'false'} onClick=${() => setShowMembers(!showMembers)}>Members ${info.memberCount}<//>`}
            ${isDm ? null : html`<${MenuButton} label="Room" items=${menuItems} variant="quiet" size="s" align="end" />`}
          </div>` : html`<${Spinner} size="s" />`}
      </header>
      <div class="salon-body">
        <div class="salon-main">
          <div class="salon-list" ref=${listRef} onScroll=${onScroll} role="log" aria-label=${`Messages in ${title}`} tabindex="-1">
            ${!conv ? html`<div class="salon-center"><${Spinner} /></div>` : html`
              ${conv.hasMore
                ? html`<div class="salon-history">${loadingOlder ? html`<${Spinner} size="s" /> Loading older messages…` : 'Scroll up for older messages'}</div>`
                : html`<div class="salon-start">
                    <div class="salon-start-title">${isDm ? `This is the beginning of your conversation with ${info?.name || ''}.` : `This is the start of #${info?.name || ''}.`}</div>
                    ${!isDm && info?.topic ? html`<div class="salon-muted">${info.topic}</div>` : null}
                  </div>`}
              ${rows.map(renderRow)}
              ${seen.length ? html`<div class="salon-seen">${isDm ? 'Seen' : `Seen by ${whoList(seen, nameOf, me.id)}`}</div>` : null}
            `}
          </div>
          ${conv && !atBottom ? html`<button class="salon-jump" onClick=${jumpToLatest}>
            <${Icon} name="arrow-down" size=${14} /> Jump to latest${newBelow ? ` · ${newBelow} new` : ''}
          </button>` : null}
        </div>
        ${showMembers && info && !isDm ? html`<aside class="salon-members" aria-label="Members">
          <div class="salon-side-heading">Members · ${people.length}</div>
          ${[...people].sort((a, b) => (online.has(b.id) - online.has(a.id)) || String(a.displayName).localeCompare(String(b.displayName))).map((p) => html`
            <button key=${p.id} class="salon-member" disabled=${p.id === me.id} title=${p.id === me.id ? 'You' : `Message ${p.displayName}`} onClick=${() => openDm(p)}>
              <${Person} user=${p} size=${26} online=${online.has(p.id)} />
              <span class="salon-member-name">${p.displayName}${p.id === me.id ? ' (you)' : ''}</span>
            </button>`)}
        </aside>` : null}
      </div>
      <div class="salon-typing" aria-live="polite">${typingLabel(typingNames)}</div>
      <div class="salon-composer">
        ${reply ? html`<div class="salon-replying">
          <${Icon} name="reply" size=${14} />
          <span class="salon-replying-text">Replying to <b>${reply.name}</b>: ${plainPreview(reply.text, 100)}</span>
          <${IconButton} icon="close" label="Cancel reply" size="s" onClick=${() => { setReply(null); focusComposer(); }} />
        </div>` : null}
        ${mention && mentionList.length ? html`<div class="salon-picker" role="listbox" aria-label="Mention someone">
          ${mentionList.map((p, i) => html`<div key=${p.id} role="option" aria-selected=${i === mention.index ? 'true' : 'false'}
              class=${cx('salon-picker-row', i === mention.index && 'is-active')}
              onMouseDown=${(e) => { e.preventDefault(); pickMention(p); }}>
            <${Person} user=${p} size=${22} online=${online.has(p.id)} />
            <span class="salon-people-name">${p.displayName}</span>
            <span class="salon-muted">@${p.username}</span>
          </div>`)}
        </div>` : null}
        <div class="salon-compose-row">
          <textarea ref=${composerRef} class="salon-input" rows="1" value=${text} maxlength="4000"
            placeholder=${title ? `Message ${title}` : 'Message'} aria-label=${title ? `Message ${title}` : 'Message'}
            onInput=${onInput} onKeyDown=${onKeyDown} onKeyUp=${(e) => /^(Arrow|Home|End)/.test(e.key) && onCaret(e)}
            onClick=${onCaret} onBlur=${() => setMention(null)} />
          <${IconButton} icon="send" label="Send" variant=${text.trim() ? 'primary' : 'quiet'} disabled=${!text.trim()} onClick=${() => { send(); focusComposer(); }} />
        </div>
        <div class="salon-hint">Enter sends · Shift+Enter new line · @ mentions · ↑ edits your last message · **bold** *italic* \`code\`</div>
      </div>
    </section>`;

  return html`<div class="salon">
    <aside class="salon-side" aria-label="Rooms and people">
      <div class="salon-side-search">
        <${SearchField} value=${query} onChange=${setQuery} placeholder="Search messages" label="Search messages" />
      </div>
      <nav class="salon-side-lists">
        ${hits ? html`
          <div class="salon-side-heading">${hits.length ? `${hits.length === 30 ? '30+' : hits.length} ${hits.length === 1 ? 'message' : 'messages'}` : 'No messages found'}</div>
          ${hits.length ? hits.map(hitItem) : html`<p class="salon-muted salon-pad">Nothing in your rooms matches “${query.trim()}”.</p>`}`
        : rooms == null ? html`<div class="salon-center"><${Spinner} /></div>` : html`
          <div class="salon-side-heading">Rooms</div>
          ${roomList.map(roomItem)}
          <button class="salon-side-action" data-action="browse" onClick=${() => setDialog('browse')}><${Icon} name="hash" size=${16} /> Browse rooms</button>
          <button class="salon-side-action" data-action="new-room" onClick=${() => setDialog('room')}><${Icon} name="plus" size=${16} /> New room</button>
          <div class="salon-side-heading">Direct messages</div>
          ${dmList.map(roomItem)}
          <button class="salon-side-action" data-action="new-dm" onClick=${() => setDialog('dm')}><${Icon} name="user-plus" size=${16} /> New message</button>`}
      </nav>
    </aside>
    ${conversation}
    ${dialog === 'browse' ? html`<${BrowseDialog} os=${os} onClose=${() => setDialog(null)} onLeave=${leaveRoom}
        onOpen=${async (id) => { setDialog(null); await loadRooms(); openRoom(id); }} />` : null}
    ${dialog === 'room' ? html`<${NewRoomDialog} os=${os} onClose=${() => setDialog(null)}
        onCreated=${async (id) => { setDialog(null); await loadRooms(); openRoom(id); }} />` : null}
    ${dialog === 'dm' ? html`<${NewMessageDialog} os=${os} users=${users} online=${online} onClose=${() => setDialog(null)}
        onPick=${async (id) => { setDialog(null); await loadRooms(); openRoom(id); }} />` : null}
  </div>`;
}
