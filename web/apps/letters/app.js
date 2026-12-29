// Letters: mail between the people of this Studiolo. Folders and labels on the left, the list of
// letters in the middle, the reading pane (whole conversations) or the compose panel on the right.
import { html, useState, useEffect, useRef } from '/os/lib.js';
import {
  Button, IconButton, SearchField, MenuButton, Avatar, EmptyState, Spinner, Dialog, TextArea, Icon,
  Sidebar, SidebarHeading, SidebarItem, toast, confirm, prompt, formatBytes, cx,
} from '/ui/index.js';
import { Compose } from './compose.js';
import { renderMarkdown } from './md.js';

const FOLDERS = [
  { id: 'inbox', name: 'Inbox', icon: 'inbox', empty: ['No letters in your Inbox.', 'Letters sent to you arrive here.'] },
  { id: 'starred', name: 'Starred', icon: 'star', empty: ['No starred letters.', 'Star a letter to find it here quickly.'] },
  { id: 'sent', name: 'Sent', icon: 'send', empty: ['Nothing sent yet.', 'Letters you send are kept here.'] },
  { id: 'drafts', name: 'Drafts', icon: 'edit', empty: ['No drafts.', 'A letter you start and do not send waits here.'] },
  { id: 'archive', name: 'Archive', icon: 'archive', empty: ['Nothing archived.', 'Archive a letter to keep it out of your Inbox.'] },
  { id: 'trash', name: 'Trash', icon: 'trash', empty: ['The Trash is empty.', 'Deleted letters wait here until you delete them for good.'] },
];
const HOME = { received: 'inbox', sent: 'sent', draft: 'drafts' };
const FOLDER_NAME = Object.fromEntries(FOLDERS.map((f) => [f.id, f.name]));
const SIG_KEY = 'app.letters.signature';
const enc = encodeURIComponent;

export function timeZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
}
const personName = (p) => (p ? p.displayName || p.username : 'Someone');
const hourOpt = (h24) => (typeof h24 === 'boolean' ? { hour12: !h24 } : {});
function listDate(iso, h24) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', ...hourOpt(h24) });
  if (d.getFullYear() === now.getFullYear()) return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  return d.toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
}
const fullDate = (iso, h24) => (iso ? new Date(iso).toLocaleString([], { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', ...hourOpt(h24) }) : '');
const isTyping = (el) => !!el && ((el.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'submit', 'reset'].includes(el.type)) || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
const names = (list) => (list || []).map(personName).join(', ');
const stamp = (m) => m.sentAt || m.updatedAt || m.createdAt || '';

export default function Letters({ os, win, args }) {
  const [folder, setFolder] = useState('inbox'); // a folder id, or 'label:<name>'
  const [counts, setCounts] = useState({});
  const [labels, setLabels] = useState([]);
  const [messages, setMessages] = useState(null); // null while loading
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [thread, setThread] = useState(null); // { id, messages } for openId
  const [expanded, setExpanded] = useState({});
  const [compose, setCompose] = useState(null); // { id, fresh }
  const [sigOpen, setSigOpen] = useState(false);
  const [sigText, setSigText] = useState('');
  const [h24, setH24] = useState(os.settings.get('clock24'));
  const searchRef = useRef(null);
  const anchorRef = useRef(null);
  const st = useRef({});
  st.current = { folder, query, messages, openId, compose, selected, thread };

  // ---- Loading
  async function loadFolders() {
    try {
      const r = await os.api.get('/api/mail/folders');
      const map = {};
      for (const f of r.folders || []) map[f.id] = f;
      setCounts(map);
      setLabels(r.labels || []);
    } catch { /* the list shows load errors */ }
  }
  const listSeq = useRef(0);
  async function loadList() {
    const seq = ++listSeq.current;
    const { folder: f, query: q } = st.current;
    try {
      let list;
      if (q.trim()) {
        const r = await os.api.get(`/api/mail/search?q=${enc(q.trim())}${f === 'trash' ? '&folder=trash' : ''}&limit=100`);
        list = r.messages || [];
      } else if (f.startsWith('label:')) {
        const name = f.slice(6);
        const rs = await Promise.all(['inbox', 'sent', 'drafts', 'archive'].map((x) => os.api.get(`/api/mail/messages?folder=${x}&label=${enc(name)}&limit=200`)));
        list = rs.flatMap((r) => r.messages || []).sort((a, b) => String(stamp(b)).localeCompare(String(stamp(a))));
      } else {
        const r = await os.api.get(`/api/mail/messages?folder=${enc(f)}&limit=200`);
        list = r.messages || [];
      }
      if (seq !== listSeq.current) return;
      setMessages(list);
      setSelected((s) => s.filter((id) => list.some((m) => m.id === id)));
    } catch (err) {
      if (seq !== listSeq.current) return;
      setMessages([]);
      toast(`Could not load your letters: ${err.message}`, { kind: 'error' });
    }
  }
  async function reloadThread() {
    const t = st.current.thread;
    if (!t || !t.messages.length) return;
    const tid = t.messages[0].threadId;
    if (!tid) return;
    try {
      const r = await os.api.get(`/api/mail/threads/${enc(tid)}`);
      if (st.current.thread !== t) return;
      if (r.messages && r.messages.some((x) => x.id === t.id)) setThread({ id: t.id, messages: r.messages });
    } catch { /* keep what is shown */ }
  }
  function refresh() { loadFolders(); loadList(); reloadThread(); }

  useEffect(() => { loadFolders(); }, []);
  useEffect(() => {
    const t = setTimeout(loadList, query ? 250 : 0);
    return () => clearTimeout(t);
  }, [folder, query]);
  useEffect(() => {
    let t = null;
    const off = os.events.on('mail.changed', () => { clearTimeout(t); t = setTimeout(refresh, 120); });
    return () => { off(); clearTimeout(t); };
  }, []);
  useEffect(() => os.settings.on('clock24', setH24), []);

  const folderName = folder.startsWith('label:') ? folder.slice(6) : FOLDER_NAME[folder];
  useEffect(() => win.setTitle(`Letters — ${query.trim() ? 'Search' : folderName}`), [folderName, query]);

  // ---- Opening letters
  async function openMessage(id) {
    setOpenId(id);
    setThread(null);
    try {
      const m = await os.api.get(`/api/mail/messages/${enc(id)}`);
      if (st.current.openId !== id) return;
      if (!m.read || m.read) setMessages((xs) => xs && xs.map((x) => (x.id === id ? { ...x, read: true } : x)));
      let msgs = [m];
      if (m.threadId) {
        try {
          const t = await os.api.get(`/api/mail/threads/${enc(m.threadId)}`);
          if (t.messages && t.messages.length > 1 && t.messages.some((x) => x.id === id)) msgs = t.messages;
        } catch { /* show the letter alone */ }
      }
      if (st.current.openId !== id) return;
      setThread({ id, messages: msgs });
      setExpanded({ [id]: true, [msgs[msgs.length - 1].id]: true });
    } catch (err) {
      if (st.current.openId === id) setOpenId(null);
      toast(err.status === 404 ? 'That letter is no longer here.' : `Could not open the letter: ${err.message}`, { kind: 'error' });
    }
  }
  function closeReading() { setOpenId(null); setThread(null); }
  function chooseFolder(id) {
    if (st.current.compose) closeCompose();
    const same = id === st.current.folder && !st.current.query.trim();
    if (!same) { setMessages(null); setFolder(id); }
    setQuery('');
    setSelected([]);
    closeReading();
    if (same) loadList();
  }
  function rowClick(e, m) {
    if (e.ctrlKey || e.metaKey) { toggleSel(m.id); return; }
    if (e.shiftKey && st.current.selected.length) {
      const list = st.current.messages || [];
      const a = list.findIndex((x) => x.id === st.current.selected[st.current.selected.length - 1]);
      const b = list.findIndex((x) => x.id === m.id);
      const [lo, hi] = a < b ? [a, b] : [b, a];
      setSelected([...new Set([...st.current.selected, ...list.slice(lo, hi + 1).map((x) => x.id)])]);
      return;
    }
    if (m.kind === 'draft' && m.folder === 'drafts') { openCompose(m.id, false); return; }
    if (st.current.compose) closeCompose();
    openMessage(m.id);
  }
  function step(delta) {
    const list = st.current.messages || [];
    if (!list.length) return;
    const i = list.findIndex((x) => x.id === st.current.openId);
    const j = i < 0 ? 0 : Math.max(0, Math.min(list.length - 1, i + delta));
    const m = list[j];
    if (m.kind === 'draft' && m.folder === 'drafts') { openCompose(m.id, false); return; }
    if (st.current.compose) closeCompose();
    openMessage(m.id);
    setTimeout(() => document.querySelector(`.lt-row[data-id="${CSS.escape(m.id)}"]`)?.scrollIntoView({ block: 'nearest' }), 0);
  }
  const toggleSel = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  // ---- Actions
  async function run(fn) {
    try { return await fn(); } catch (err) { toast(err.message || 'That did not work. Try again.', { kind: 'error' }); return null; }
  }
  function patchShown(r) {
    if (!r) return;
    setMessages((xs) => xs && xs.map((x) => (x.id === r.id ? { ...x, read: r.read, starred: r.starred, labels: r.labels } : x)));
    setThread((t) => t && { ...t, messages: t.messages.map((x) => (x.id === r.id ? { ...x, read: r.read, starred: r.starred, labels: r.labels } : x)) });
  }
  async function move(m, to, message, undo = true) {
    const from = m.folder;
    const r = await run(() => os.api.post(`/api/mail/messages/${enc(m.id)}/move`, { folder: to }));
    if (!r) return;
    if (m.id === st.current.openId) closeReading();
    refresh();
    toast(message, undo ? { action: { label: 'Undo', onClick: () => move({ ...m, folder: to }, from, `Moved back to ${FOLDER_NAME[from] || 'its folder'}.`, false) } } : undefined);
  }
  const archive = (m) => (m.folder === 'archive' ? null : move(m, 'archive', 'Archived.'));
  const restore = (m) => move(m, HOME[m.kind] || 'inbox', `Moved to ${FOLDER_NAME[HOME[m.kind] || 'inbox']}.`, false);
  async function remove(m) {
    if (m.folder !== 'trash') return move(m, 'trash', 'Moved to the Trash.');
    if (!(await confirm({ title: 'Delete this letter for good?', message: `“${m.subject || '(no subject)'}” cannot be brought back.`, confirmLabel: 'Delete forever', danger: true }))) return;
    if (await run(() => os.api.del(`/api/mail/messages/${enc(m.id)}`))) { if (m.id === st.current.openId) closeReading(); refresh(); toast('Deleted for good.'); }
  }
  async function emptyTrash() {
    if (!(await confirm({ title: 'Empty the Trash?', message: 'Every letter in the Trash is deleted for good.', confirmLabel: 'Empty Trash', danger: true }))) return;
    const r = await run(() => os.api.del('/api/mail/trash'));
    if (r) { closeReading(); refresh(); toast(r.removed === 1 ? '1 letter deleted for good.' : `${r.removed || 0} letters deleted for good.`); }
  }
  const star = async (m) => patchShown(await run(() => os.api.patch(`/api/mail/messages/${enc(m.id)}`, { starred: !m.starred })));
  async function markUnread(m) {
    const r = await run(() => os.api.patch(`/api/mail/messages/${enc(m.id)}`, { read: false }));
    if (r) { patchShown(r); closeReading(); loadFolders(); }
  }
  async function setLabelsOf(m, next) {
    const r = await run(() => os.api.patch(`/api/mail/messages/${enc(m.id)}`, { labels: next }));
    if (r) { patchShown(r); loadFolders(); }
  }
  const hasLabel = (m, n) => (m.labels || []).some((l) => l.toLowerCase() === n.toLowerCase());
  function labelItems(m) {
    const all = [...new Set([...labels.map((l) => l.name), ...(m.labels || [])].map((n) => n))];
    return [
      ...all.map((n) => ({ label: n, checked: hasLabel(m, n), onClick: () => setLabelsOf(m, hasLabel(m, n) ? m.labels.filter((l) => l.toLowerCase() !== n.toLowerCase()) : [...(m.labels || []), n]) })),
      all.length ? '-' : null,
      { label: 'New label…', onClick: async () => {
        const name = await prompt({ title: 'New label', label: 'Label', validate: (s) => (!s.trim() ? 'A label needs a name.' : s.trim().length > 32 ? 'A label has at most 32 characters.' : null) });
        if (name && name.trim()) setLabelsOf(m, [...(m.labels || []).filter((l) => l.toLowerCase() !== name.trim().toLowerCase()), name.trim()]);
      } },
    ];
  }
  async function bulk(fields, message) {
    const ids = st.current.selected;
    if (!ids.length) return;
    if (await run(() => os.api.post('/api/mail/bulk', { ids, ...fields }))) {
      if (fields.folder && ids.includes(st.current.openId)) closeReading();
      setSelected([]);
      refresh();
      toast(message);
    }
  }
  async function bulkDeleteForever() {
    const ids = st.current.selected;
    if (!(await confirm({ title: ids.length === 1 ? 'Delete 1 letter for good?' : `Delete ${ids.length} letters for good?`, message: 'They cannot be brought back.', confirmLabel: 'Delete forever', danger: true }))) return;
    for (const id of ids) await run(() => os.api.del(`/api/mail/messages/${enc(id)}`));
    if (ids.includes(st.current.openId)) closeReading();
    setSelected([]);
    refresh();
  }
  async function saveAttachment(m, a) {
    const r = await run(() => os.api.post(`/api/mail/messages/${enc(m.id)}/attachments/${enc(a.id)}/save`, {}));
    if (r && r.entry) toast(`Saved to ${r.entry.path || `/Downloads/${r.entry.name}`}.`);
    return r && r.entry;
  }
  async function openAttachment(m, a) {
    // Reuse a copy saved earlier (same name and size in /Downloads) instead of saving another one.
    let entry = null;
    try {
      const r = await os.api.get('/api/fs/list?path=/Downloads');
      entry = (r.entries || []).find((x) => x.type === 'file' && x.name === a.name && x.size === a.size) || null;
    } catch { /* no Downloads folder yet */ }
    if (!entry) entry = await saveAttachment(m, a);
    if (entry && entry.path && !os.openFile(entry.path)) toast(`No app opens “${a.name}”; it is in ${entry.path}.`);
  }
  function download(m, a) {
    const link = document.createElement('a');
    link.href = `/api/mail/messages/${enc(m.id)}/attachments/${enc(a.id)}?download=1`;
    link.download = a.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  // ---- Compose
  const signature = () => { const s = String(os.settings.get(SIG_KEY) || '').trim(); return s ? `\n\n${s}` : ''; };
  function openCompose(id, fresh) {
    closeReading();
    setCompose({ id, fresh });
    win.setArgs({ compose: id });
  }
  function closeCompose(result) {
    setCompose(null);
    win.setArgs({});
    if (result && result.sent) toast('Letter sent.');
    refresh();
  }
  async function startCompose(kind, m) {
    const d = await run(() => (kind === 'new'
      ? os.api.post('/api/mail/drafts', { to: [], cc: [], subject: '', body: signature() })
      : kind === 'forward'
        ? os.api.post(`/api/mail/messages/${enc(m.id)}/forward`, { send: false, body: signature(), timeZone: timeZone() })
        : os.api.post(`/api/mail/messages/${enc(m.id)}/reply`, { all: kind === 'replyAll', send: false, body: signature(), timeZone: timeZone() })));
    if (d && d.id) openCompose(d.id, true);
  }

  // ---- Arguments from the shell: a draft kept open across a reload, a notification's letter.
  // Re-read args.compose when another app asks Letters (already open) to write a letter;
  // skip our own win.setArgs({ compose }) echo so a fresh compose is not reset.
  useEffect(() => {
    if (!args || !args.compose) return;
    if (st.current.compose && st.current.compose.id === args.compose) return;
    setCompose({ id: args.compose, fresh: false });
  }, [args && args.compose]);
  useEffect(() => {
    const id = args && args.messageId;
    if (!id) return;
    (async () => {
      const m = await run(() => os.api.get(`/api/mail/messages/${enc(id)}?peek=1`));
      if (!m) return;
      if (st.current.compose) closeCompose();
      setQuery('');
      setSelected([]);
      if (st.current.folder !== m.folder) { setMessages(null); setFolder(m.folder); }
      if (m.kind === 'draft' && m.folder === 'drafts') openCompose(m.id, false);
      else openMessage(m.id);
    })();
  }, [args && args.messageId]);

  // ---- Keys (window focused, nobody typing, no dialog or menu open)
  useEffect(() => {
    if (!win.focused) return undefined;
    const onKey = (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      // Shell windows are role="dialog" too, so look only for modal dialogs, menus and popovers.
      if (document.querySelector('[aria-modal="true"], [role="menu"], .st-popover')) return;
      const s = st.current;
      if (s.compose) return;
      const k = e.key;
      const cur = (s.thread && s.thread.messages.find((x) => x.id === s.openId)) || null;
      const go = (fn) => { e.preventDefault(); fn(); };
      if (k === 'c' || k === 'C') go(() => startCompose('new'));
      else if (k === '/') go(() => searchRef.current && searchRef.current.focus());
      else if (k === 'j' || k === 'J' || (k === 'ArrowDown' && !e.target.closest?.('.lt-reading'))) go(() => step(1));
      else if (k === 'k' || k === 'K' || (k === 'ArrowUp' && !e.target.closest?.('.lt-reading'))) go(() => step(-1));
      else if (!cur) return;
      else if (k === 'r' || k === 'R') go(() => startCompose('reply', cur));
      else if (k === 'a' || k === 'A') go(() => startCompose('replyAll', cur));
      else if (k === 'f' || k === 'F') go(() => startCompose('forward', cur));
      else if (k === 'e' || k === 'E') go(() => archive(cur));
      else if (k === '#') go(() => remove(cur));
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [win.focused]);

  // ---- Signature
  function openSignature() { setSigText(String(os.settings.get(SIG_KEY) || '')); setSigOpen(true); }
  async function saveSignature() {
    if (await run(() => os.settings.set(SIG_KEY, sigText.trim()))) { setSigOpen(false); toast(sigText.trim() ? 'Signature saved. It is added to new letters.' : 'Signature removed.'); }
  }

  // ---- Rendering
  const countOf = (id) => {
    const c = counts[id];
    if (!c) return 0;
    return id === 'drafts' ? c.total : id === 'sent' || id === 'trash' ? 0 : c.unread;
  };
  const list = messages || [];
  const allChecked = list.length > 0 && list.every((m) => selected.includes(m.id));
  const who = (m) => (m.kind === 'received' ? personName(m.fromUser) : `To: ${names([...(m.toUsers || []), ...(m.ccUsers || [])]) || '(nobody yet)'}`);
  const searching = query.trim() !== '';
  const emptyText = searching ? [`No letters match “${query.trim()}”.`, 'Search looks in subjects, text, names, attachments and labels.'] : folder.startsWith('label:') ? [`No letters labelled “${folderName}”.`, 'Choose Labels on a letter to add one.'] : FOLDERS.find((f) => f.id === folder).empty;

  function row(m) {
    const checked = selected.includes(m.id);
    return html`<li key=${m.id} data-id=${m.id}
      class=${cx('lt-row', !m.read && m.kind === 'received' && 'is-unread', m.id === openId && 'is-open', checked && 'is-checked')}
      onClick=${(e) => rowClick(e, m)}>
      <input type="checkbox" class="lt-row__check" checked=${checked} aria-label=${`Select “${m.subject || '(no subject)'}”`}
        onClick=${(e) => e.stopPropagation()} onChange=${() => toggleSel(m.id)} />
      <div class="lt-row__main">
        <div class="lt-row__top">
          <span class="lt-row__who">${m.kind === 'draft' ? html`<span class="lt-draftmark">Draft</span> ` : null}${who(m)}</span>
          ${m.attachments && m.attachments.length ? html`<span class="lt-clip" title=${m.attachments.length === 1 ? '1 attachment' : `${m.attachments.length} attachments`} aria-label="Has attachments"><${Icon} name="attach" size=${14} /></span>` : null}
          <span class="lt-row__date">${listDate(stamp(m), h24)}</span>
        </div>
        <div class="lt-row__subject">${m.subject || '(no subject)'}</div>
        <div class="lt-row__snippet">${m.snippet || ''}</div>
        ${m.labels && m.labels.length ? html`<div class="lt-row__labels">${m.labels.map((l) => html`<span class="lt-label" key=${l}>${l}</span>`)}</div>` : null}
      </div>
      <button type="button" class=${cx('lt-star', m.starred && 'is-on')} aria-pressed=${String(!!m.starred)} aria-label=${m.starred ? 'Unstar' : 'Star'} title=${m.starred ? 'Unstar' : 'Star'}
        onClick=${(e) => { e.stopPropagation(); star(m); }}><${Icon} name="star" size=${16} /></button>
    </li>`;
  }

  function messageView(x, cur) {
    const open = !!expanded[x.id];
    return html`<article key=${x.id} class=${cx('lt-msg', open && 'is-expanded', x.id === cur.id && 'is-current')}>
      <header class="lt-msg__head" onClick=${() => setExpanded((s) => ({ ...s, [x.id]: !s[x.id] }))} title=${open ? 'Collapse' : 'Expand'}>
        <${Avatar} name=${personName(x.fromUser)} size=${32} />
        <div class="lt-msg__who">
          <div class="lt-msg__from"><strong>${personName(x.fromUser)}</strong> <span class="lt-msg__user">@${x.fromUser ? x.fromUser.username : ''}</span>${x.kind === 'draft' ? html` <span class="lt-draftmark">Draft</span>` : null}</div>
          ${open
            ? html`<div class="lt-msg__to">To: ${names(x.toUsers) || '(nobody yet)'}${x.ccUsers && x.ccUsers.length ? html`<span> · Cc: ${names(x.ccUsers)}</span>` : null}</div>`
            : html`<div class="lt-msg__snippet">${x.snippet || String(x.body || '').slice(0, 140)}</div>`}
        </div>
        <time class="lt-msg__date" datetime=${stamp(x)}>${fullDate(stamp(x), h24)}</time>
      </header>
      ${open && html`<div class="lt-msg__body" dangerouslySetInnerHTML=${{ __html: renderMarkdown(x.body) }}></div>`}
      ${open && x.attachments && x.attachments.length ? html`<ul class="lt-atts" aria-label="Attachments">
        ${x.attachments.map((a) => html`<li class="lt-att" key=${a.id}>
          <${Icon} name="attach" size=${16} />
          <span class="lt-att__name">${a.name}</span>
          <span class="lt-att__size">${formatBytes(a.size)}</span>
          <span class="lt-att__actions">
            <${Button} size="s" icon="download" onClick=${() => download(x, a)}>Download<//>
            <${Button} size="s" icon="folder" onClick=${() => saveAttachment(x, a)}>Save to my files<//>
            <${Button} size="s" icon="external" onClick=${() => openAttachment(x, a)}>Open<//>
          </span>
        </li>`)}
      </ul>` : null}
      ${open && x.id !== cur.id && x.kind !== 'draft' ? html`<div class="lt-msg__foot"><${Button} size="s" variant="quiet" icon="reply" onClick=${() => startCompose('reply', x)}>Reply to this letter<//></div>` : null}
    </article>`;
  }

  function reading() {
    if (!openId) {
      return html`<div class="lt-read__empty"><${EmptyState} icon="mail" title="Choose a letter to read it." text="Or write one to anybody on this Studiolo." action=${{ label: 'Write a letter', onClick: () => startCompose('new') }} /></div>`;
    }
    if (!thread) return html`<div class="lt-read__empty"><${Spinner} size="m" /></div>`;
    const cur = thread.messages.find((x) => x.id === openId) || thread.messages[thread.messages.length - 1];
    const away = cur.folder === 'archive' || cur.folder === 'trash';
    const home = HOME[cur.kind] || 'inbox';
    return html`<div class="lt-reading">
      <div class="lt-reading__bar" role="toolbar" aria-label="Letter actions">
        ${cur.kind === 'draft'
          ? html`<${Button} size="s" variant="primary" icon="edit" onClick=${() => openCompose(cur.id, false)}>Edit draft<//>`
          : html`<${Button} size="s" icon="reply" onClick=${() => startCompose('reply', cur)} title="Reply (R)">Reply<//>
            <${Button} size="s" icon="reply-all" onClick=${() => startCompose('replyAll', cur)} title="Reply all (A)">Reply all<//>
            <${Button} size="s" icon="forward" onClick=${() => startCompose('forward', cur)} title="Forward (F)">Forward<//>`}
        <span class="lt-bar__sep" aria-hidden="true"></span>
        ${away
          ? html`<${Button} size="s" icon="restore" onClick=${() => restore(cur)}>Move to ${FOLDER_NAME[home]}<//>`
          : html`<${Button} size="s" icon="archive" onClick=${() => archive(cur)} title="Archive (E)">Archive<//>`}
        <${Button} size="s" icon="trash" variant=${cur.folder === 'trash' ? 'danger' : 'default'} onClick=${() => remove(cur)} title="Delete (#)">${cur.folder === 'trash' ? 'Delete forever' : 'Delete'}<//>
        <${IconButton} size="s" icon="star" label=${cur.starred ? 'Unstar' : 'Star'} pressed=${!!cur.starred} onClick=${() => star(cur)} />
        ${cur.kind === 'received' ? html`<${Button} size="s" icon="mail" onClick=${() => markUnread(cur)}>Mark unread<//>` : null}
        <${MenuButton} size="s" icon="tag" label="Labels" items=${() => labelItems(cur)}>Labels<//>
      </div>
      <h2 class="lt-reading__subject">${cur.subject || '(no subject)'}</h2>
      ${cur.labels && cur.labels.length ? html`<div class="lt-reading__labels">${cur.labels.map((l) => html`<span class="lt-label" key=${l}>${l}</span>`)}</div>` : null}
      ${thread.messages.length > 1 ? html`<p class="lt-reading__count">${thread.messages.length} letters in this conversation, oldest first</p>` : null}
      <div class="lt-thread">${thread.messages.map((x) => messageView(x, cur))}</div>
    </div>`;
  }

  return html`<div class="lt-app" ref=${anchorRef}>
    <div class="lt-folders">
      <div class="lt-folders__write"><${Button} variant="primary" icon="edit" onClick=${() => startCompose('new')} title="Write a letter (C)">Write<//></div>
      <${Sidebar} label="Folders">
        ${FOLDERS.map((f) => html`<${SidebarItem} key=${f.id} icon=${f.icon} label=${f.name} count=${countOf(f.id)} active=${folder === f.id} onClick=${() => chooseFolder(f.id)} />`)}
        <${SidebarHeading}>Labels<//>
        ${labels.length
          ? labels.map((l) => html`<${SidebarItem} key=${l.name} icon="tag" label=${l.name} count=${l.unread} active=${folder === `label:${l.name}`} onClick=${() => chooseFolder(`label:${l.name}`)} />`)
          : html`<p class="lt-folders__hint">No labels yet. Open a letter and choose Labels.</p>`}
      <//>
    </div>
    <section class="lt-list" aria-label="Letters">
      <div class="lt-list__bar">
        <${SearchField} value=${query} onChange=${(v) => { setQuery(v); setSelected([]); }} placeholder="Search letters  /" label="Search letters" inputRef=${searchRef} />
        <${MenuButton} variant="quiet" size="s" icon="settings" label="Letters settings" align="end" items=${[{ label: 'Signature…', onClick: openSignature }]} />
      </div>
      <div class="lt-list__head">
        <input type="checkbox" class="lt-row__check" aria-label="Select all letters" checked=${allChecked} disabled=${!list.length}
          ref=${(el) => { if (el) el.indeterminate = selected.length > 0 && !allChecked; }}
          onChange=${() => setSelected(allChecked ? [] : list.map((m) => m.id))} />
        ${selected.length
          ? html`<div class="lt-bulk" role="toolbar" aria-label="Selected letters">
              <span class="lt-bulk__count">${selected.length} selected</span>
              ${folder !== 'archive' && folder !== 'trash' ? html`<${Button} size="s" icon="archive" onClick=${() => bulk({ folder: 'archive' }, selected.length === 1 ? 'Archived 1 letter.' : `Archived ${selected.length} letters.`)}>Archive<//>` : null}
              ${folder === 'trash'
                ? html`<${Button} size="s" variant="danger" icon="trash" onClick=${bulkDeleteForever}>Delete forever<//>`
                : html`<${Button} size="s" icon="trash" onClick=${() => bulk({ folder: 'trash' }, selected.length === 1 ? 'Moved 1 letter to the Trash.' : `Moved ${selected.length} letters to the Trash.`)}>Delete<//>`}
              <${Button} size="s" onClick=${() => bulk({ read: true }, 'Marked as read.')}>Mark read<//>
              <${Button} size="s" onClick=${() => bulk({ read: false }, 'Marked as unread.')}>Mark unread<//>
            </div>`
          : html`<h2 class="lt-list__title">${searching ? 'Search results' : folderName}</h2>
              <span class="lt-list__total">${messages ? (list.length === 1 ? '1 letter' : `${list.length} letters`) : ''}</span>
              ${folder === 'trash' && list.length && !searching ? html`<${Button} size="s" variant="quiet" onClick=${emptyTrash}>Empty Trash<//>` : null}`}
      </div>
      ${messages === null
        ? html`<div class="lt-list__wait"><${Spinner} size="m" /></div>`
        : list.length
          ? html`<ul class="lt-rows">${list.map(row)}</ul>`
          : html`<div class="lt-list__empty"><${EmptyState} icon=${searching ? 'search' : 'inbox'} title=${emptyText[0]} text=${emptyText[1]} /></div>`}
    </section>
    <section class="lt-read" aria-label=${compose ? 'Write a letter' : 'Reading pane'}>
      ${compose ? html`<${Compose} key=${compose.id} os=${os} win=${win} draftId=${compose.id} fresh=${compose.fresh} onClose=${closeCompose} />` : reading()}
    </section>
    <${Dialog} open=${sigOpen} title="Signature" onClose=${() => setSigOpen(false)}
      footer=${html`<${Button} onClick=${() => setSigOpen(false)}>Cancel<//><${Button} variant="primary" onClick=${saveSignature}>Save<//>`}>
      <${TextArea} label="Added at the end of new letters, replies and forwards" value=${sigText} onChange=${setSigText} rows=${4} data-autofocus="" />
    <//>
  </div>`;
}
