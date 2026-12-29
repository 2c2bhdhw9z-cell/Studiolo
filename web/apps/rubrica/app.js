// Rubrica: your contacts (/api/data/rubrica/contacts), the people on this Studiolo (/api/users),
// upcoming birthdays and vCard import/export. All data is the signed-in person's, kept on the server.
import { html, useEffect, useRef, useState } from '/os/lib.js';
import { clientId } from '/os/api.js';
import {
  Button, IconButton, Icon, Avatar, SearchField, TextField, TextArea, Select, DateField, TagInput, Checkbox, Spinner,
  EmptyState, MenuButton, toast, confirm, openFileDialog, saveFileDialog, pigmentFor,
} from '/ui/index.js';
import { toVcard, toVcards, parseVcards } from './vcard.js';

const API = '/api/data/rubrica/contacts';
const EMBLEMS = ['star', 'sun', 'moon', 'quill', 'book', 'music', 'globe', 'palette', 'key', 'shield', 'dice', 'trophy'];
const EMAIL_LABELS = ['home', 'work', 'other'];
const PHONE_LABELS = ['mobile', 'home', 'work', 'other'];
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const enc = encodeURIComponent;

/** Birthdays are 'YYYY-MM-DD'; seeded ones arrive as ISO times and an optional birthYear. */
function birthdayOf(c) {
  let s = String(c.birthday || '');
  if (!s) return '';
  if (s.includes('T')) {
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) return '';
    s = ymd(d);
    if (c.birthYear) s = `${c.birthYear}-${s.slice(5)}`;
  }
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}
function nextBirthday(c, now = new Date()) {
  const b = birthdayOf(c);
  if (!b) return null;
  const [y, m, d] = b.split('-').map(Number);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(today.getFullYear(), m - 1, d);
  if (next < today) next = new Date(today.getFullYear() + 1, m - 1, d);
  const days = Math.round((next - today) / 86400000);
  const age = y < today.getFullYear() && next.getFullYear() - y < 130 ? next.getFullYear() - y : null;
  return { date: next, days, age };
}
const whenText = (days) => (days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`);
const fmtBirthday = (b) => {
  const [y, m, d] = b.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return y < new Date().getFullYear() ? date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : date.toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
};

function sortContacts(list) {
  return [...list].sort((a, b) => (!!b.favourite - !!a.favourite) || String(a.name).localeCompare(String(b.name), undefined, { sensitivity: 'base' }));
}
function matches(c, q) {
  const hay = [c.name, c.address, c.notes, ...(c.groups || []), ...(c.emails || []).map((e) => e.value), ...(c.phones || []).map((p) => p.value)].join(' ').toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((t) => hay.includes(t));
}

export function Face({ name, emblem, avatar, size = 32 }) {
  const em = emblem || (typeof avatar === 'string' && avatar.startsWith('emblem:') ? avatar.slice(7) : null);
  if (em && EMBLEMS.includes(em)) {
    return html`<span class="st-avatar rb-emblem" data-accent=${pigmentFor(name)} style=${{ '--st-avatar-size': `${size}px` }} role="img" aria-label=${name} title=${name}>
      <${Icon} name=${em} size=${Math.round(size * 0.55)} /></span>`;
  }
  return html`<${Avatar} name=${name} size=${size} />`;
}

const blank = () => ({ name: '', emblem: null, emails: [{ label: 'home', value: '' }], phones: [{ label: 'mobile', value: '' }], address: '', birthday: '', notes: '', groups: [], favourite: false });

function Editor({ initial, isNew, onSave, onCancel }) {
  const [c, setC] = useState(() => ({ ...blank(), ...initial, birthday: birthdayOf(initial), emails: (initial.emails || []).length ? initial.emails.map((e) => ({ ...e })) : blank().emails, phones: (initial.phones || []).length ? initial.phones.map((p) => ({ ...p })) : blank().phones }));
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const first = useRef(JSON.stringify(c));
  const set = (patch) => setC((x) => ({ ...x, ...patch }));
  const setRow = (key, i, patch) => setC((x) => ({ ...x, [key]: x[key].map((r, j) => (j === i ? { ...r, ...patch } : r)) }));
  const dirty = () => JSON.stringify(c) !== first.current;
  async function save(e) {
    e?.preventDefault();
    if (!c.name.trim()) { setErr('A contact needs a name.'); return; }
    setBusy(true);
    const out = { ...c, name: c.name.trim(), emails: c.emails.filter((r) => r.value.trim()), phones: c.phones.filter((r) => r.value.trim()), groups: c.groups.map((g) => g.trim()).filter(Boolean) };
    delete out.birthYear;
    const ok = await onSave(out);
    setBusy(false);
    if (ok === false) return;
  }
  async function cancel() {
    if (dirty() && !(await confirm({ title: 'Discard your changes?', message: 'What you typed in this contact will be lost.', confirmLabel: 'Discard', danger: true }))) return;
    onCancel();
  }
  const rows = (key, labels, kind, placeholder) => html`<fieldset class="rb-rows">
    <legend>${kind === 'email' ? 'Emails' : 'Phones'}</legend>
    ${c[key].map((r, i) => html`<div class="rb-row">
      <${Select} label=${`${kind === 'email' ? 'Email' : 'Phone'} ${i + 1} type`} value=${r.label} onChange=${(v) => setRow(key, i, { label: v })} options=${labels} />
      <${TextField} label=${`${kind === 'email' ? 'Email' : 'Phone'} ${i + 1}`} type=${kind === 'email' ? 'email' : 'tel'} value=${r.value} placeholder=${placeholder} onChange=${(v) => setRow(key, i, { value: v })} />
      <${IconButton} icon="trash" label=${`Remove ${kind} ${i + 1}`} onClick=${() => setC((x) => ({ ...x, [key]: x[key].filter((_, j) => j !== i) }))} />
    </div>`)}
    <${Button} size="s" variant="quiet" icon="plus" onClick=${() => setC((x) => ({ ...x, [key]: [...x[key], { label: labels[0], value: '' }] }))}>${kind === 'email' ? 'Add email' : 'Add phone'}<//>
  </fieldset>`;
  return html`<form class="rb-edit" onSubmit=${save} onKeyDown=${(e) => { if (e.key === 'Enter' && e.target.classList?.contains('st-tags__input')) { e.preventDefault(); return; } if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.st-menu, .st-popover')) { e.preventDefault(); cancel(); } }}>
    <h2 class="rb-h2">${isNew ? 'New contact' : `Edit ${initial.name}`}</h2>
    <div class="rb-edit__top">
      <${Face} name=${c.name || '?'} emblem=${c.emblem} size=${56} />
      <div class="rb-edit__name"><${TextField} label="Name" value=${c.name} error=${err} onChange=${(v) => { set({ name: v }); setErr(''); }} data-autofocus="" placeholder="First and last name" /></div>
      <${Checkbox} label="Favourite" checked=${!!c.favourite} onChange=${(v) => set({ favourite: v })} />
    </div>
    <fieldset class="rb-emblems"><legend>Emblem</legend>
      <button type="button" class=${`rb-emblem-choice${!c.emblem ? ' is-on' : ''}`} aria-pressed=${!c.emblem ? 'true' : 'false'} onClick=${() => set({ emblem: null })} title="Initials"><${Avatar} name=${c.name || '?'} size=${28} /></button>
      ${EMBLEMS.map((em) => html`<button type="button" class=${`rb-emblem-choice${c.emblem === em ? ' is-on' : ''}`} aria-pressed=${c.emblem === em ? 'true' : 'false'} aria-label=${`Emblem ${em}`} title=${em} onClick=${() => set({ emblem: em })}><${Face} name=${c.name || '?'} emblem=${em} size=${28} /></button>`)}
    </fieldset>
    ${rows('emails', EMAIL_LABELS, 'email', 'name@example.com')}
    ${rows('phones', PHONE_LABELS, 'phone', '+39 055 000 0000')}
    <${TextArea} label="Address" value=${c.address} rows=${2} onChange=${(v) => set({ address: v })} />
    <div class="rb-edit__pair">
      <${DateField} label="Birthday" value=${c.birthday} onChange=${(v) => set({ birthday: v || '' })} />
      ${c.birthday ? html`<${Button} size="s" variant="quiet" onClick=${() => set({ birthday: '' })}>Clear birthday<//>` : null}
    </div>
    <${TagInput} label="Groups" value=${c.groups} onChange=${(v) => set({ groups: v })} placeholder="Add a group" />
    <${TextArea} label="Notes" value=${c.notes} rows=${3} onChange=${(v) => set({ notes: v })} />
    <div class="rb-edit__actions">
      <${Button} onClick=${cancel}>Cancel<//>
      <${Button} type="submit" variant="primary" disabled=${busy}>${isNew ? 'Add contact' : 'Save'}<//>
    </div>
  </form>`;
}

export default function Rubrica({ win, os, args }) {
  const [contacts, setContacts] = useState(null);
  const [users, setUsers] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [view, setView] = useState('all'); // all | favourites | birthdays | people | group:<name>
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(null);
  const [editing, setEditing] = useState(null); // { initial, isNew }
  const mapRef = useRef({});
  const me = os.user;

  async function load() {
    try {
      const [{ items }, u] = await Promise.all([os.api.get(API), os.api.get('/api/users').catch(() => ({ users: [] }))]);
      const m = {};
      for (const it of items) m[it.id] = it;
      mapRef.current = m;
      setContacts(m);
      setUsers(u.users || []);
      setLoadError('');
    } catch (err) {
      setLoadError(err.message || 'Your contacts could not be loaded.');
    }
  }
  useEffect(() => { load(); }, []);
  useEffect(() => os.events.on('data.changed', (e) => {
    if (e.app !== 'rubrica' || e.collection !== 'contacts' || e.origin === clientId) return;
    const m = { ...mapRef.current };
    if (e.op === 'delete') delete m[e.id]; else if (e.item) m[e.id] = e.item;
    mapRef.current = m;
    setContacts(m);
  }), []);
  const put = (item) => { mapRef.current = { ...mapRef.current, [item.id]: item }; setContacts(mapRef.current); };
  const drop = (id) => { const m = { ...mapRef.current }; delete m[id]; mapRef.current = m; setContacts(m); };

  useEffect(() => {
    const c = sel && contacts ? contacts[sel] : null;
    win.setTitle(editing ? (editing.isNew ? 'Rubrica — New contact' : `Rubrica — ${editing.initial.name}`) : c ? `Rubrica — ${c.name}` : 'Rubrica');
  }, [sel, contacts, editing]);
  useEffect(() => win.setDirty(!!editing), [editing]);
  useEffect(() => { if (args?.id) { setSel(args.id); setView('all'); } }, [args?.id]);

  // ---- Actions
  async function saveContact(c) {
    try {
      const body = { ...c };
      const id = body.id;
      delete body.id;
      const item = id ? await os.api.put(`${API}/${enc(id)}`, body) : await os.api.post(API, body);
      put(item);
      setEditing(null);
      setSel(item.id);
      toast(id ? `Saved ${item.name}.` : `Added ${item.name}.`, { kind: 'success' });
      return true;
    } catch (err) {
      toast(err.status === 409 ? 'This contact was changed somewhere else. Cancel, then edit it again.' : err.message || 'The contact could not be saved.', { kind: 'error' });
      return false;
    }
  }
  async function remove(c) {
    try {
      await os.api.del(`${API}/${enc(c.id)}`);
      drop(c.id);
      if (sel === c.id) setSel(null);
      toast(`Deleted ${c.name}.`, {
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              const { createdAt, updatedAt, rev, ...rest } = c;
              const item = await os.api.post(API, rest);
              put(item);
              setSel(item.id);
            } catch (err) { toast(err.message || 'The contact could not be restored.', { kind: 'error' }); }
          },
        },
        timeout: 8000,
      });
    } catch (err) {
      toast(err.message || 'The contact could not be deleted.', { kind: 'error' });
    }
  }
  async function toggleFav(c) {
    try { put(await os.api.patch(`${API}/${enc(c.id)}`, { favourite: !c.favourite })); } catch (err) { toast(err.message, { kind: 'error' }); }
  }
  async function writeLetter(u) {
    try {
      const sig = String(os.settings.get('app.letters.signature') || '').trim();
      const draft = await os.api.post('/api/mail/drafts', { to: [u.id], cc: [], subject: '', body: sig ? `\n\n${sig}` : '' });
      os.openApp('letters', { compose: draft.id });
    } catch (err) { toast(err.message || 'Letters could not start a letter.', { kind: 'error' }); }
  }
  async function message(u) {
    try {
      const room = await os.api.post('/api/chat/dm', { user: u.id });
      os.openApp('salon', { roomId: room.id });
    } catch (err) { toast(err.message || 'Salon could not open the conversation.', { kind: 'error' }); }
  }
  async function addFromUser(u) {
    const item = await os.api.post(API, { ...blank(), emails: [], phones: [], name: u.displayName || u.username, emblem: typeof u.avatar === 'string' && u.avatar.startsWith('emblem:') ? u.avatar.slice(7) : null, userId: u.id, notes: `@${u.username} on this Studiolo` }).catch((err) => { toast(err.message, { kind: 'error' }); return null; });
    if (item) { put(item); setView('all'); setSel(item.id); toast(`Added ${item.name} to your contacts.`, { kind: 'success' }); }
  }
  async function exportVcf(list, name) {
    if (!list.length) { toast('There are no contacts to export.', { kind: 'warning' }); return; }
    const path = await saveFileDialog({ title: list.length === 1 ? `Export ${list[0].name}` : 'Export contacts', startIn: '/Documents', suggestedName: name, accept: ['.vcf'] });
    if (!path) return;
    try {
      await os.api.put(`/api/fs/write?path=${enc(path)}&overwrite=1`, list.length === 1 ? `${toVcard(list[0])}\r\n` : toVcards(list));
      toast(`Exported ${list.length} ${list.length === 1 ? 'contact' : 'contacts'} to ${path}.`, { kind: 'success' });
    } catch (err) { toast(err.message || 'The file could not be saved.', { kind: 'error' }); }
  }
  async function importVcf() {
    const paths = await openFileDialog({ title: 'Import contacts', startIn: '/Documents', accept: ['.vcf'], multiple: true });
    if (!paths || !paths.length) return;
    let added = 0; let same = 0; let last = null;
    try {
      for (const p of paths) {
        const res = await fetch(`/api/fs/read?path=${enc(p)}`, { headers: { 'X-Requested-With': 'studiolo' } });
        if (!res.ok) throw new Error(`${p.split('/').pop()} could not be read.`);
        const cards = parseVcards(await res.text());
        for (const card of cards) {
          const dup = Object.values(mapRef.current).some((c) => c.name.toLowerCase() === card.name.toLowerCase() && (c.emails?.[0]?.value || '') === (card.emails[0]?.value || ''));
          if (dup) { same += 1; continue; }
          last = await os.api.post(API, { ...card, emblem: null, favourite: false });
          put(last);
          added += 1;
        }
      }
      if (last) { setView('all'); setSel(last.id); }
      toast(added || same ? `Imported ${added} ${added === 1 ? 'contact' : 'contacts'}${same ? `; ${same} already in your contacts` : ''}.` : 'No contacts were found in that file.', { kind: added ? 'success' : 'warning' });
    } catch (err) { toast(err.message || 'The import stopped.', { kind: 'error' }); }
  }

  // ---- Render
  if (loadError) return html`<div class="rubrica rb-center"><p>${loadError}</p><${Button} onClick=${load}>Try again<//></div>`;
  if (!contacts) return html`<div class="rubrica rb-center"><${Spinner} size="m" /></div>`;

  const all = sortContacts(Object.values(contacts));
  const groups = [...new Set(all.flatMap((c) => c.groups || []))].sort((a, b) => a.localeCompare(b));
  const upcoming = all.map((c) => ({ c, nb: nextBirthday(c) })).filter((x) => x.nb && x.nb.days <= 60).sort((a, b) => a.nb.days - b.nb.days);
  let list = view === 'favourites' ? all.filter((c) => c.favourite) : view.startsWith('group:') ? all.filter((c) => (c.groups || []).includes(view.slice(6))) : all;
  if (q.trim()) list = list.filter((c) => matches(c, q));
  const shown = sel ? contacts[sel] : null;
  const linkedUser = (c) => c && c.userId && users.find((u) => u.id === c.userId);
  const nav = (id, label, icon, count) => html`<button type="button" class=${`rb-nav${view === id ? ' is-on' : ''}`} aria-current=${view === id ? 'page' : undefined} onClick=${() => { setView(id); setEditing(null); }}>
    <${Icon} name=${icon} size=${16} /><span class="rb-nav__label">${label}</span>${count != null ? html`<span class="rb-count">${count}</span>` : null}</button>`;
  const startNew = () => { setEditing({ initial: { ...blank(), groups: view.startsWith('group:') ? [view.slice(6)] : [], favourite: view === 'favourites' }, isNew: true }); if (view === 'birthdays' || view === 'people') setView('all'); };

  const row = (c) => html`<li><button type="button" class=${`rb-item${sel === c.id && !editing ? ' is-on' : ''}`} onClick=${() => { setSel(c.id); setEditing(null); }}>
    <${Face} name=${c.name} emblem=${c.emblem} size=${32} />
    <span class="rb-item__text"><span class="rb-item__name">${c.name}</span><span class="rb-item__sub">${c.emails?.[0]?.value || c.phones?.[0]?.value || (c.groups || []).join(', ') || ''}</span></span>
    ${c.favourite ? html`<span class="rb-star" title="Favourite" aria-label="Favourite"><${Icon} name="star" size=${14} /></span>` : null}
  </button></li>`;

  let middle;
  if (view === 'people') {
    middle = html`<div class="rb-people">
      <h2 class="rb-h2">People on this Studiolo</h2>
      <p class="rb-muted">Everyone with an account here. Write to them in Letters or talk in Salon.</p>
      <ul>${[...users].sort((a, b) => String(a.displayName).localeCompare(String(b.displayName))).map((u) => html`<li class="rb-person">
        <${Face} name=${u.displayName || u.username} avatar=${u.avatar} size=${40} />
        <span class="rb-item__text"><span class="rb-item__name">${u.displayName || u.username}${u.id === me.id ? html`<span class="rb-you">you</span>` : null}</span><span class="rb-item__sub">@${u.username}</span></span>
        ${u.id === me.id ? null : html`<span class="rb-person__actions">
          <${Button} size="s" icon="mail" onClick=${() => writeLetter(u)}>Write a letter<//>
          <${Button} size="s" icon="chat" onClick=${() => message(u)}>Message<//>
          ${all.some((c) => c.userId === u.id) ? null : html`<${IconButton} icon="user-plus" label=${`Add ${u.displayName || u.username} to your contacts`} onClick=${() => addFromUser(u)} />`}
        </span>`}
      </li>`)}</ul>
    </div>`;
  } else if (view === 'birthdays') {
    middle = html`<div class="rb-people">
      <h2 class="rb-h2">Upcoming birthdays</h2>
      <p class="rb-muted">The next 60 days.</p>
      ${upcoming.length ? html`<ul>${upcoming.map(({ c, nb }) => html`<li><button type="button" class="rb-item rb-bday" onClick=${() => { setView('all'); setSel(c.id); }}>
        <${Face} name=${c.name} emblem=${c.emblem} size=${36} />
        <span class="rb-item__text"><span class="rb-item__name">${c.name}</span><span class="rb-item__sub">${nb.date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}${nb.age ? ` · turns ${nb.age}` : ''}</span></span>
        <span class=${`rb-when${nb.days <= 7 ? ' is-soon' : ''}`}>${whenText(nb.days)}</span>
      </button></li>`)}</ul>` : html`<${EmptyState} icon="cake" title="No birthdays in the next 60 days" text="Add a birthday to a contact and it shows here." />`}
    </div>`;
  } else {
    middle = html`<div class="rb-listcol">
      <div class="rb-search"><${SearchField} value=${q} onChange=${setQ} placeholder="Search contacts" aria-label="Search contacts" /></div>
      ${list.length ? html`<ul class="rb-list" aria-label="Contacts">${list.map(row)}</ul>`
        : html`<${EmptyState} icon="user" title=${q.trim() ? 'No contacts match' : view === 'favourites' ? 'No favourites yet' : 'No contacts yet'} text=${q.trim() ? 'Try another name, email or group.' : 'Add the people you write to, call and visit.'} action=${q.trim() ? undefined : { label: 'New contact', onClick: startNew }} />`}
    </div>`;
  }

  let detail = null;
  if (editing) {
    detail = html`<${Editor} key=${editing.initial.id || 'new'} initial=${editing.initial} isNew=${editing.isNew} onSave=${saveContact} onCancel=${() => setEditing(null)} />`;
  } else if (shown && view !== 'people' && view !== 'birthdays') {
    const nb = nextBirthday(shown);
    const lu = linkedUser(shown);
    const b = birthdayOf(shown);
    detail = html`<div class="rb-card">
      <div class="rb-card__head">
        <${Face} name=${shown.name} emblem=${shown.emblem} size=${64} />
        <div class="rb-card__title"><h2 class="rb-h2">${shown.name}</h2>${(shown.groups || []).length ? html`<div class="rb-chips">${shown.groups.map((g) => html`<button type="button" class="rb-chip" onClick=${() => { setView(`group:${g}`); }}>${g}</button>`)}</div>` : null}</div>
        <${IconButton} icon="star" label=${shown.favourite ? 'Remove from favourites' : 'Add to favourites'} pressed=${!!shown.favourite} onClick=${() => toggleFav(shown)} />
      </div>
      <div class="rb-card__actions">
        <${Button} size="s" icon="edit" onClick=${() => setEditing({ initial: shown, isNew: false })}>Edit<//>
        ${lu ? html`<${Button} size="s" icon="mail" onClick=${() => writeLetter(lu)}>Write a letter<//><${Button} size="s" icon="chat" onClick=${() => message(lu)}>Message<//>` : null}
        <${MenuButton} label="More" variant="quiet" size="s" align="end" items=${[
          { label: 'Export as vCard…', icon: 'export', onClick: () => exportVcf([shown], `${shown.name}.vcf`) },
          '-',
          { label: 'Delete', icon: 'trash', danger: true, onClick: () => remove(shown) },
        ]} />
      </div>
      <dl class="rb-facts">
        ${(shown.emails || []).map((e) => html`<dt>${e.label || 'email'}</dt><dd><a href=${`mailto:${e.value}`}>${e.value}</a></dd>`)}
        ${(shown.phones || []).map((p) => html`<dt>${p.label || 'phone'}</dt><dd><a href=${`tel:${p.value.replace(/\s+/g, '')}`}>${p.value}</a></dd>`)}
        ${shown.address ? html`<dt>address</dt><dd class="rb-pre">${shown.address}</dd>` : null}
        ${b ? html`<dt>birthday</dt><dd>${fmtBirthday(b)}${nb ? html` <span class="rb-muted">· ${whenText(nb.days).toLowerCase()}${nb.age ? `, turns ${nb.age}` : ''}</span>` : null}</dd>` : null}
        ${lu ? html`<dt>studiolo</dt><dd>@${lu.username}</dd>` : null}
        ${shown.notes ? html`<dt>notes</dt><dd class="rb-pre">${shown.notes}</dd>` : null}
      </dl>
    </div>`;
  } else if (view !== 'people' && view !== 'birthdays') {
    detail = html`<div class="rb-center rb-muted">${list.length ? 'Choose a contact to see the details.' : ''}</div>`;
  }

  return html`<div class=${`rubrica${view === 'people' || view === 'birthdays' ? (editing ? '' : ' rb-wide') : ''}`}>
    <nav class="rb-side" aria-label="Contacts">
      <${Button} variant="primary" icon="user-plus" onClick=${startNew}>New contact<//>
      <div class="rb-navs">
        ${nav('all', 'All contacts', 'users', all.length)}
        ${nav('favourites', 'Favourites', 'star', all.filter((c) => c.favourite).length)}
        ${nav('birthdays', 'Upcoming birthdays', 'cake', upcoming.length)}
        ${nav('people', 'People on this Studiolo', 'globe', users.length)}
      </div>
      ${groups.length ? html`<h3 class="rb-h3">Groups</h3><div class="rb-navs">${groups.map((g) => nav(`group:${g}`, g, 'tag', all.filter((c) => (c.groups || []).includes(g)).length))}</div>` : null}
      <span class="rb-grow"></span>
      <div class="rb-navs">
        <button type="button" class="rb-nav" onClick=${importVcf}><${Icon} name="import" size=${16} /><span class="rb-nav__label">Import vCard…</span></button>
        <button type="button" class="rb-nav" onClick=${() => exportVcf(all, 'Contacts.vcf')}><${Icon} name="export" size=${16} /><span class="rb-nav__label">Export all as vCard…</span></button>
      </div>
    </nav>
    ${editing && (view === 'people' || view === 'birthdays') ? null : middle}
    ${detail ? html`<section class="rb-detail" aria-label="Contact">${detail}</section>` : null}
  </div>`;
}
