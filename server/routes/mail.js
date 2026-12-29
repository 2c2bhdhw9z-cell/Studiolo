// Letters: mail between the people of this Studiolo.
// Every user has a private mailbox (data/users/<id>/mail.json) with their own copy of each letter
// they sent, received or drafted. Attachment bytes are stored once in data/mail/attachments/<id>
// and are only reachable through a letter in the asking user's own mailbox.
//
// Folders: inbox, sent, drafts, archive, trash; "starred" is a view of starred letters outside the trash.
// message = { id, threadId, letterId, folder, kind: "received"|"sent"|"draft", from, to: [userId], cc: [userId],
//             subject, body (plain text or simple Markdown), attachments: [{ id, name, size, mime }],
//             sentAt (null for drafts), read, starred, labels, inReplyTo, forwardOf, createdAt, updatedAt,
//             fromUser, toUsers, ccUsers ({ id, username, displayName, avatar }), snippet }
// Lists and search leave out `body` (they carry `snippet`); reading one letter gives everything.
//
//   GET    /api/mail/folders                         -> { folders: [{ id, name, total, unread }], counts, labels: [{ name, total, unread }] }
//   GET    /api/mail/messages?folder=inbox[&label=][&limit=50&offset=0]  -> { folder, label, total, messages, counts } newest first
//   GET    /api/mail/messages/:id[?peek=1]           -> message (marks it read unless peek)
//   POST   /api/mail/messages  { to, cc, subject, body, attachments: [filePath] }  -> message (your sent copy)
//            to/cc: usernames or user ids (a list, or one string separated by commas); unknown names -> 400
//   POST   /api/mail/messages/:id/reply   { body, all?, send?, attachments?, timeZone? }  -> message
//   POST   /api/mail/messages/:id/forward { to, cc, body, send?, keepAttachments?, attachments?, timeZone? } -> message
//            reply and forward keep threadId and quote the original; send: false makes a draft instead
//   PATCH  /api/mail/messages/:id  { read?, starred?, labels? }       -> message
//   POST   /api/mail/messages/:id/move  { folder }   -> message   (its home folder, archive or trash)
//   POST   /api/mail/bulk  { ids, read?, starred?, folder? }          -> { updated }
//   DELETE /api/mail/messages/:id                    -> { ok }   (only from the trash: delete forever)
//   DELETE /api/mail/trash                           -> { ok, removed }
//   POST   /api/mail/drafts  { to, cc, subject, body, attachments }   -> draft
//   PUT    /api/mail/drafts/:id  { to?, cc?, subject?, body?, attachments?: [filePath] (added), removeAttachments?: [id] } -> draft
//   POST   /api/mail/drafts/:id/send  { same optional fields as PUT }  -> message (the draft becomes your sent copy)
//   GET    /api/mail/search?q=[&folder=][&limit=50]  -> { query, messages }   (subject, body, sender, recipients, labels)
//   GET    /api/mail/threads/:threadId               -> { threadId, subject, messages } oldest first, full
//   GET    /api/mail/messages/:id/attachments/:attId[?download=1]  -> the bytes
//   POST   /api/mail/messages/:id/attachments/:attId/save  { folder? = "/Downloads" } -> { entry } (a free name is chosen)
// Events: `mail.changed` { reason: new|sent|draft|read|update|move|delete, ids, counts, origin } to every
// user whose mailbox changed (sender and recipients). A delivered letter also notifies each recipient.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ensureResidents, isResident } from '../lib/residents.js';
import { contentTypeFor, isActiveType, mimeFor } from '../lib/fs-mime.js';

const FOLDERS = ['inbox', 'sent', 'drafts', 'archive', 'trash'];
const FOLDER_NAMES = { inbox: 'Inbox', sent: 'Sent', drafts: 'Drafts', archive: 'Archive', trash: 'Trash', starred: 'Starred' };
const HOME = { received: 'inbox', sent: 'sent', draft: 'drafts' };
const MAX_SUBJECT = 200;
const MAX_BODY = 200_000;
const MAX_RECIPIENTS = 50;
const MAX_ATTACHMENTS = 10;
const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;
const MAX_LABELS = 8;
const MAX_LABEL_CHARS = 32;
const ID_RE = /^[a-z]_[0-9a-f]{16}$/;
const USER_ID_RE = /^u_[0-9a-f]{6,32}$/;
const newId = (prefix) => `${prefix}_${crypto.randomBytes(8).toString('hex')}`;

function formatWhen(iso, timeZone) {
  let zone = 'UTC';
  if (typeof timeZone === 'string' && timeZone) {
    try {
      new Intl.DateTimeFormat('en-GB', { timeZone });
      zone = timeZone;
    } catch {
      /* unknown zone: UTC */
    }
  }
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: zone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short',
  }).format(new Date(iso));
}

const WELCOME_GUIDE = `# A short guide to your Studiolo

- **Rooms**: the tabs at the top are rooms (Study, Workshop, Library). Each keeps its own windows.
- **Ctrl+K** opens Search: find apps, files and notes from anywhere.
- **Cabinet** keeps your files, **Commonplace** your notes, **Docket** your tasks and **Abacus** your sums.
- **Letters** sends mail to anyone on this Studiolo; **Salon** is for chat rooms and direct messages.
- Everything you make is saved on the server under your own account, so it is still here tomorrow, in any browser.
`;

function welcomeBody(user) {
  return `Dear ${user.displayName},

Welcome to the Studiolo! I am Lorenzo Ghiberti. Bianca Visconti and I live here and keep the lamps lit.

This little palace is yours to work in. A few things to try first:

- **Cabinet** keeps your files, **Commonplace** your notes and **Docket** your tasks.
- Press **Ctrl+K** to search for apps, files and notes.
- Write to anyone here from **Letters**. They can save your attachments straight into their own files.
- Say hello to everyone in **Salon**, in the room called General.

I have attached a short guide. Choose "Save to my files" to keep it in your Downloads.

With warm regards from the workshop,
Lorenzo`;
}

export default function mailRoutes(router, s) {
  const { HttpError, auth } = s;
  const attDir = path.join(s.dataDir, 'mail', 'attachments');
  fs.mkdirSync(attDir, { recursive: true });
  const attDoc = s.store.doc(path.join('mail', 'attachments.json'), { byId: {} });
  const box = (userId) => {
    const doc = s.store.userDoc(userId, 'mail', { messages: [] });
    if (!Array.isArray(doc.data.messages)) doc.data.messages = [];
    return doc;
  };
  const origin = (ctx) => String(ctx.req.headers['x-client-id'] || '').slice(0, 100);
  const res = ensureResidents(s);

  // ---------- attachments (bytes stored once, counted by reference) ----------
  const attFile = (id) => path.join(attDir, id);
  function addRefs(atts) {
    for (const a of atts) if (attDoc.data.byId[a.id]) attDoc.data.byId[a.id].refs += 1;
    if (atts.length) attDoc.save();
  }
  function dropRefs(atts) {
    for (const a of atts) {
      const rec = attDoc.data.byId[a.id];
      if (!rec) continue;
      rec.refs -= 1;
      if (rec.refs <= 0) {
        delete attDoc.data.byId[a.id];
        fs.rmSync(attFile(a.id), { force: true });
      }
    }
    if (atts.length) attDoc.save();
  }
  function storeAttachment(name, buf, mime) {
    const id = newId('a');
    fs.writeFileSync(attFile(id), buf);
    attDoc.data.byId[id] = { id, name, size: buf.length, mime: mime || mimeFor(name), refs: 0, createdAt: new Date().toISOString() };
    attDoc.save();
    return { id, name, size: buf.length, mime: attDoc.data.byId[id].mime };
  }
  // Attachments that no letter holds any more (for example after a crash between storing and sending).
  for (const rec of Object.values(attDoc.data.byId)) {
    if (!(rec.refs > 0)) {
      delete attDoc.data.byId[rec.id];
      fs.rmSync(attFile(rec.id), { force: true });
      attDoc.save();
    }
  }

  /** Copies files from the user's own files into the mail store. Call only after every other check passed. */
  function attachFromFiles(userId, paths, already = 0) {
    if (paths === undefined || paths === null) return [];
    if (!Array.isArray(paths)) throw new HttpError(400, 'attachments is a list of paths from your files, like ["/Documents/plan.folio"].', 'bad_attachments');
    if (!paths.length) return [];
    if (!s.files) throw new HttpError(503, 'Files are not available on this server, so nothing can be attached.');
    if (paths.length + already > MAX_ATTACHMENTS) throw new HttpError(400, `A letter can carry at most ${MAX_ATTACHMENTS} attachments.`, 'too_many_attachments');
    const entries = paths.map((p) => {
      if (typeof p !== 'string' || !p.trim()) throw new HttpError(400, 'Each attachment is the path of one of your files.', 'bad_attachments');
      const entry = s.files.stat(userId, p);
      if (entry.type !== 'file') throw new HttpError(400, `"${entry.name}" is a folder. Attach the files inside it one by one.`, 'is_dir');
      if (entry.size > MAX_ATTACHMENT_BYTES) throw new HttpError(413, `"${entry.name}" is larger than 25 MB, the most one attachment can be.`, 'too_large');
      return entry;
    });
    return entries.map((entry) => storeAttachment(entry.name, s.files.readBuffer(userId, entry.path), entry.mime));
  }

  // ---------- people ----------
  function person(id) {
    const u = auth.getUser(id);
    return u ? { id: u.id, username: u.username, displayName: u.displayName, avatar: u.avatar || null } : { id, username: null, displayName: 'Former member', avatar: null };
  }
  const nameOf = (id) => person(id).displayName;
  function findUser(token) {
    const t = String(token ?? '').trim().replace(/^@/, '');
    if (!t) return null;
    if (USER_ID_RE.test(t) && Object.hasOwn(auth.users.data.byId, t)) return auth.getUser(t);
    return auth.findByUsername(t);
  }
  /** Usernames or ids -> user ids. Unknown names are a 400 that names them. */
  function recipients(list, line) {
    if (list === undefined || list === null || list === '') return [];
    if (!Array.isArray(list) && typeof list !== 'string') throw new HttpError(400, `The ${line} line is a list of usernames.`, 'bad_recipients');
    const items = Array.isArray(list) ? list : list.split(/[,;\s]+/);
    const ids = [];
    const unknown = [];
    for (const raw of items) {
      if (typeof raw !== 'string' || !raw.trim()) continue;
      const u = findUser(raw);
      if (!u) unknown.push(raw.trim());
      else if (!ids.includes(u.id)) ids.push(u.id);
    }
    if (unknown.length) {
      const names = unknown.map((x) => `"${x}"`).join(', ');
      throw new HttpError(400, `${unknown.length === 1 ? 'There is no one' : 'There are no people'} called ${names} on this Studiolo. Check the ${line} line.`, 'unknown_recipient');
    }
    if (ids.length > MAX_RECIPIENTS) throw new HttpError(400, `A letter can go to at most ${MAX_RECIPIENTS} people.`, 'too_many_recipients');
    return ids;
  }

  // ---------- validation ----------
  function textField(v, max, what, { oneLine = false } = {}) {
    if (v === undefined || v === null) return '';
    if (typeof v !== 'string') throw new HttpError(400, `The ${what} must be text.`, 'bad_input');
    const out = oneLine ? v.replace(/[\r\n\t]+/g, ' ').trim() : v.replace(/\r\n?/g, '\n');
    if (out.length > max) throw new HttpError(400, `The ${what} can be at most ${max.toLocaleString('en-US')} characters.`, 'too_long');
    return out;
  }
  function labelsOf(v) {
    if (!Array.isArray(v)) throw new HttpError(400, 'labels is a list of short words.', 'bad_labels');
    const out = [];
    for (const l of v) {
      if (typeof l !== 'string') throw new HttpError(400, 'Each label must be text.', 'bad_labels');
      const t = l.trim().replace(/\s+/g, ' ');
      if (!t) continue;
      if (t.length > MAX_LABEL_CHARS) throw new HttpError(400, `Labels can be at most ${MAX_LABEL_CHARS} characters.`, 'bad_labels');
      if (!out.some((x) => x.toLowerCase() === t.toLowerCase())) out.push(t);
    }
    if (out.length > MAX_LABELS) throw new HttpError(400, `A letter can have at most ${MAX_LABELS} labels.`, 'bad_labels');
    return out;
  }
  async function body(ctx) {
    const b = await ctx.body();
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw new HttpError(400, 'Send a JSON object.');
    return b;
  }

  // ---------- views ----------
  function snippetOf(text, at = 0) {
    const flat = String(text || '').replace(/\s+/g, ' ').trim();
    if (!at) return flat.length > 160 ? `${flat.slice(0, 160)}…` : flat;
    const start = Math.max(0, at - 50);
    let out = flat.slice(start, start + 160);
    if (start > 0) out = `…${out}`;
    if (start + 160 < flat.length) out = `${out}…`;
    return out;
  }
  function view(m, { full = true } = {}) {
    const v = {
      id: m.id, threadId: m.threadId, letterId: m.letterId, folder: m.folder, kind: m.kind,
      from: m.from, to: [...m.to], cc: [...m.cc], subject: m.subject,
      attachments: m.attachments.map((a) => ({ ...a })),
      sentAt: m.sentAt, read: m.read, starred: m.starred, labels: [...m.labels],
      inReplyTo: m.inReplyTo, forwardOf: m.forwardOf, createdAt: m.createdAt, updatedAt: m.updatedAt,
      fromUser: person(m.from), toUsers: m.to.map(person), ccUsers: m.cc.map(person),
      snippet: snippetOf(m.body),
    };
    if (full) v.body = m.body;
    return v;
  }
  const when = (m) => Date.parse(m.sentAt || m.updatedAt || m.createdAt) || 0;
  const newestFirst = (a, b) => when(b) - when(a) || (a.id < b.id ? 1 : -1);

  function counts(userId) {
    const c = Object.fromEntries([...FOLDERS, 'starred'].map((f) => [f, { total: 0, unread: 0 }]));
    for (const m of box(userId).data.messages) {
      const f = c[m.folder];
      if (!f) continue;
      f.total += 1;
      if (!m.read) f.unread += 1;
      if (m.starred && m.folder !== 'trash') {
        c.starred.total += 1;
        if (!m.read) c.starred.unread += 1;
      }
    }
    return c;
  }
  function changed(userId, reason, ids, from = '') {
    s.events.publish(userId, 'mail.changed', { reason, ids, counts: counts(userId), origin: from });
  }

  function find(userId, id) {
    const m = ID_RE.test(String(id)) ? box(userId).data.messages.find((x) => x.id === id) : null;
    if (!m) throw new HttpError(404, 'There is no such letter in your mailbox.', 'not_found');
    return m;
  }

  // ---------- delivery ----------
  /**
   * Sends a letter from `sender`. `draft` (a draft copy) becomes the sent copy; otherwise one is made.
   * Options: senderCopy (false for seeded letters), notify, origin.
   */
  function deliver(sender, letter, { draft = null, senderCopy = true, notify = true, from = '' } = {}) {
    const { to, cc } = letter;
    if (!to.length && !cc.length) throw new HttpError(400, 'Add at least one person to send this letter to.', 'no_recipients');
    const now = new Date().toISOString();
    const base = {
      letterId: newId('l'),
      threadId: letter.threadId || newId('t'),
      from: sender.id,
      to: [...to],
      cc: cc.filter((id) => !to.includes(id)),
      subject: letter.subject,
      body: letter.body,
      attachments: letter.attachments,
      sentAt: now,
      inReplyTo: letter.inReplyTo || null,
      forwardOf: letter.forwardOf || null,
      updatedAt: now,
    };
    let sent = null;
    if (draft) {
      Object.assign(draft, base, { folder: 'sent', kind: 'sent', read: true });
      sent = draft;
      box(sender.id).save();
    } else if (senderCopy) {
      sent = { id: newId('m'), ...base, folder: 'sent', kind: 'sent', read: true, starred: false, labels: [], createdAt: now };
      const mine = box(sender.id);
      mine.data.messages.push(sent);
      mine.save();
      addRefs(base.attachments);
    }
    const copies = [];
    for (const userId of new Set([...base.to, ...base.cc])) {
      const theirs = box(userId);
      const copy = { id: newId('m'), ...base, attachments: base.attachments.map((a) => ({ ...a })), folder: 'inbox', kind: 'received', read: false, starred: false, labels: [], createdAt: now };
      theirs.data.messages.push(copy);
      theirs.save();
      addRefs(base.attachments);
      copies.push(copy);
      changed(userId, 'new', [copy.id]);
      if (notify && userId !== sender.id && s.notify) {
        s.notify(userId, {
          title: `New letter from ${sender.displayName}`,
          body: base.subject || '(no subject)',
          app: 'letters',
          action: { app: 'letters', args: { messageId: copy.id } },
        });
      }
    }
    if (sent) changed(sender.id, 'sent', [sent.id], from);
    return { sent, copies };
  }

  function makeDraft(user, fields, from) {
    const now = new Date().toISOString();
    const draft = {
      id: newId('m'), letterId: newId('l'), threadId: fields.threadId || newId('t'), folder: 'drafts', kind: 'draft',
      from: user.id, to: fields.to, cc: fields.cc, subject: fields.subject, body: fields.body,
      attachments: fields.attachments, sentAt: null, read: true, starred: false, labels: [],
      inReplyTo: fields.inReplyTo || null, forwardOf: fields.forwardOf || null, createdAt: now, updatedAt: now,
    };
    const mine = box(user.id);
    mine.data.messages.push(draft);
    mine.save();
    addRefs(draft.attachments);
    changed(user.id, 'draft', [draft.id], from);
    return draft;
  }

  // ---------- welcome letter from Lorenzo ----------
  function guideAttachment() {
    const doc = s.store.doc(path.join('mail', 'welcome.json'), {});
    const rec = doc.data.guideId && attDoc.data.byId[doc.data.guideId];
    if (rec && fs.existsSync(attFile(rec.id))) return { id: rec.id, name: rec.name, size: rec.size, mime: rec.mime };
    const a = storeAttachment('Studiolo guide.md', Buffer.from(WELCOME_GUIDE), 'text/markdown');
    attDoc.data.byId[a.id].refs = 1; // the welcome record holds one reference, so the guide is never collected
    attDoc.save();
    doc.data.guideId = a.id;
    doc.save();
    return a;
  }
  function welcome(user) {
    const lorenzo = res.lorenzo && auth.getUser(res.lorenzo.id);
    if (!lorenzo || user.id === lorenzo.id || isResident(s, user.id)) return;
    const mine = box(user.id);
    if (mine.data.welcomed) return;
    mine.data.welcomed = true;
    deliver(lorenzo, {
      to: [user.id], cc: [], subject: 'Welcome to your Studiolo', body: welcomeBody(user), attachments: [guideAttachment()],
    }, { senderCopy: false, notify: false });
    mine.save();
  }
  s.bus.on('user:created', (user) => {
    try {
      welcome(user);
    } catch (err) {
      console.error(`[mail] could not write the welcome letter for ${user.id}: ${err.message}`);
    }
  });
  // Accounts made before Letters existed get their welcome letter at the next start.
  s.bus.once('server:ready', () => {
    for (const user of Object.values(auth.users.data.byId)) {
      try {
        welcome(user);
      } catch (err) {
        console.error(`[mail] could not write the welcome letter for ${user.id}: ${err.message}`);
      }
    }
  });

  // ---------- folders and lists ----------
  router.get('/api/mail/folders', (ctx) => {
    const c = counts(ctx.user.id);
    const labels = new Map(); // lower-case name -> { name, total, unread }, letters outside the trash
    for (const m of box(ctx.user.id).data.messages) {
      if (m.folder === 'trash') continue;
      for (const l of m.labels) {
        const key = l.toLowerCase();
        if (!labels.has(key)) labels.set(key, { name: l, total: 0, unread: 0 });
        const e = labels.get(key);
        e.total += 1;
        if (!m.read) e.unread += 1;
      }
    }
    return {
      folders: [...FOLDERS, 'starred'].map((id) => ({ id, name: FOLDER_NAMES[id], ...c[id] })),
      counts: c,
      labels: [...labels.values()].sort((a, b) => a.name.localeCompare(b.name)),
    };
  });

  router.get('/api/mail/messages', (ctx) => {
    const folder = String(ctx.query.folder || 'inbox');
    if (!FOLDERS.includes(folder) && folder !== 'starred') throw new HttpError(400, `folder is one of ${[...FOLDERS, 'starred'].join(', ')}.`, 'bad_folder');
    const limit = Math.min(Math.max(Number(ctx.query.limit) || 50, 1), 200);
    const offset = Math.max(Number(ctx.query.offset) || 0, 0);
    const label = String(ctx.query.label || '').trim().toLowerCase();
    const all = box(ctx.user.id).data.messages
      .filter((m) => (folder === 'starred' ? m.starred && m.folder !== 'trash' : m.folder === folder))
      .filter((m) => !label || m.labels.some((l) => l.toLowerCase() === label))
      .sort(newestFirst);
    return { folder, label: label || null, total: all.length, messages: all.slice(offset, offset + limit).map((m) => view(m, { full: false })), counts: counts(ctx.user.id) };
  });

  router.get('/api/mail/messages/:id', (ctx) => {
    const m = find(ctx.user.id, ctx.params.id);
    if (!m.read && ctx.query.peek !== '1') {
      m.read = true;
      box(ctx.user.id).save();
      changed(ctx.user.id, 'read', [m.id], origin(ctx));
    }
    return view(m);
  });

  // ---------- sending ----------
  router.post('/api/mail/messages', async (ctx) => {
    const b = await body(ctx);
    const to = recipients(b.to, 'To');
    const cc = recipients(b.cc, 'Cc');
    const subject = textField(b.subject, MAX_SUBJECT, 'subject', { oneLine: true });
    const text = textField(b.body, MAX_BODY, 'letter');
    if (!to.length && !cc.length) throw new HttpError(400, 'Add at least one person to send this letter to.', 'no_recipients');
    const attachments = attachFromFiles(ctx.user.id, b.attachments);
    const { sent } = deliver(ctx.user, { to, cc, subject, body: text, attachments }, { from: origin(ctx) });
    return view(sent);
  });

  function replyRecipients(user, orig, all) {
    const mineOrig = orig.from === user.id;
    const to = mineOrig ? [...orig.to] : [orig.from];
    let cc = [];
    if (all) cc = [...orig.to, ...orig.cc].filter((id) => id !== user.id && !to.includes(id));
    if (mineOrig && all) cc = [...orig.cc];
    return { to: to.filter((id) => auth.getUser(id)), cc: [...new Set(cc)].filter((id) => auth.getUser(id)) };
  }

  router.post('/api/mail/messages/:id/reply', async (ctx) => {
    const orig = find(ctx.user.id, ctx.params.id);
    const b = await body(ctx);
    if (orig.kind === 'draft') throw new HttpError(409, 'This letter has not been sent yet, so there is nothing to reply to.', 'is_draft');
    const typed = textField(b.body, MAX_BODY, 'letter');
    const { to, cc } = replyRecipients(ctx.user, orig, b.all === true);
    const quote = `On ${formatWhen(orig.sentAt, b.timeZone)}, ${nameOf(orig.from)} wrote:\n${String(orig.body).split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n')}`;
    const letter = {
      to, cc,
      subject: (/^re:/i.test(orig.subject) ? orig.subject : `Re: ${orig.subject}`).slice(0, MAX_SUBJECT),
      body: `${typed.trimEnd()}\n\n${quote}`.slice(0, MAX_BODY),
      threadId: orig.threadId, inReplyTo: orig.letterId,
    };
    if (b.send === false) {
      letter.attachments = attachFromFiles(ctx.user.id, b.attachments);
      return view(makeDraft(ctx.user, letter, origin(ctx)));
    }
    if (!to.length) throw new HttpError(400, 'The person who wrote this letter is no longer on this Studiolo.', 'no_recipients');
    letter.attachments = attachFromFiles(ctx.user.id, b.attachments);
    return view(deliver(ctx.user, letter, { from: origin(ctx) }).sent);
  });

  router.post('/api/mail/messages/:id/forward', async (ctx) => {
    const orig = find(ctx.user.id, ctx.params.id);
    const b = await body(ctx);
    if (orig.kind === 'draft') throw new HttpError(409, 'This letter has not been sent yet. Open the draft instead.', 'is_draft');
    const to = recipients(b.to, 'To');
    const cc = recipients(b.cc, 'Cc');
    const typed = textField(b.body, MAX_BODY, 'letter');
    if (b.send !== false && !to.length && !cc.length) throw new HttpError(400, 'Add at least one person to forward this letter to.', 'no_recipients');
    const kept = b.keepAttachments === false ? [] : orig.attachments.filter((a) => attDoc.data.byId[a.id] && fs.existsSync(attFile(a.id)));
    const header = [
      '---------- Forwarded letter ----------',
      `From: ${nameOf(orig.from)}`,
      `Date: ${formatWhen(orig.sentAt, b.timeZone)}`,
      `Subject: ${orig.subject}`,
      `To: ${orig.to.map(nameOf).join(', ')}`,
      ...(orig.cc.length ? [`Cc: ${orig.cc.map(nameOf).join(', ')}`] : []),
      '',
    ].join('\n');
    const added = attachFromFiles(ctx.user.id, b.attachments, kept.length);
    const letter = {
      to, cc,
      subject: (/^(fwd?|fw):/i.test(orig.subject) ? orig.subject : `Fwd: ${orig.subject}`).slice(0, MAX_SUBJECT),
      body: `${typed.trimEnd()}\n\n${header}\n${orig.body}`.slice(0, MAX_BODY),
      attachments: [...kept.map((a) => ({ ...a })), ...added],
      threadId: orig.threadId, forwardOf: orig.letterId,
    };
    if (b.send === false) return view(makeDraft(ctx.user, letter, origin(ctx)));
    return view(deliver(ctx.user, letter, { from: origin(ctx) }).sent);
  });

  // ---------- drafts ----------
  router.post('/api/mail/drafts', async (ctx) => {
    const b = await body(ctx);
    const fields = {
      to: recipients(b.to, 'To'),
      cc: recipients(b.cc, 'Cc'),
      subject: textField(b.subject, MAX_SUBJECT, 'subject', { oneLine: true }),
      body: textField(b.body, MAX_BODY, 'letter'),
    };
    fields.attachments = attachFromFiles(ctx.user.id, b.attachments);
    return view(makeDraft(ctx.user, fields, origin(ctx)));
  });

  function draftOf(ctx) {
    const d = find(ctx.user.id, ctx.params.id);
    if (d.kind !== 'draft') throw new HttpError(409, 'This letter was already sent; it is not a draft.', 'not_draft');
    if (d.folder === 'trash') throw new HttpError(409, 'This draft is in the trash. Move it back to Drafts first.', 'in_trash');
    return d;
  }
  /** Applies the optional fields of a PUT or send body to a draft (checks everything before changing it). */
  function updateDraft(ctx, d, b) {
    const next = {};
    if (b.to !== undefined) next.to = recipients(b.to, 'To');
    if (b.cc !== undefined) next.cc = recipients(b.cc, 'Cc');
    if (b.subject !== undefined) next.subject = textField(b.subject, MAX_SUBJECT, 'subject', { oneLine: true });
    if (b.body !== undefined) next.body = textField(b.body, MAX_BODY, 'letter');
    let removed = [];
    if (b.removeAttachments !== undefined) {
      if (!Array.isArray(b.removeAttachments)) throw new HttpError(400, 'removeAttachments is a list of attachment ids.', 'bad_attachments');
      removed = d.attachments.filter((a) => b.removeAttachments.includes(a.id));
    }
    const added = attachFromFiles(ctx.user.id, b.attachments, d.attachments.length - removed.length);
    Object.assign(d, next);
    if (removed.length) {
      d.attachments = d.attachments.filter((a) => !removed.includes(a));
      dropRefs(removed);
    }
    if (added.length) {
      d.attachments.push(...added);
      addRefs(added);
    }
    d.updatedAt = new Date().toISOString();
    box(ctx.user.id).save();
  }

  router.put('/api/mail/drafts/:id', async (ctx) => {
    const d = draftOf(ctx);
    updateDraft(ctx, d, await body(ctx));
    changed(ctx.user.id, 'draft', [d.id], origin(ctx));
    return view(d);
  });

  router.post('/api/mail/drafts/:id/send', async (ctx) => {
    const d = draftOf(ctx);
    const b = await body(ctx);
    if (!(b.to !== undefined ? recipients(b.to, 'To') : d.to).length && !(b.cc !== undefined ? recipients(b.cc, 'Cc') : d.cc).length) {
      throw new HttpError(400, 'Add at least one person to send this letter to.', 'no_recipients');
    }
    updateDraft(ctx, d, b);
    const alive = (ids) => ids.filter((id) => auth.getUser(id));
    const { sent } = deliver(ctx.user, { ...d, to: alive(d.to), cc: alive(d.cc) }, { draft: d, from: origin(ctx) });
    return view(sent);
  });

  // ---------- flags, folders, deleting ----------
  function applyFlags(m, b) {
    if (b.read !== undefined && typeof b.read !== 'boolean') throw new HttpError(400, 'read is true or false.', 'bad_input');
    if (b.starred !== undefined && typeof b.starred !== 'boolean') throw new HttpError(400, 'starred is true or false.', 'bad_input');
    const labels = b.labels !== undefined ? labelsOf(b.labels) : undefined;
    if (b.read !== undefined) m.read = b.read;
    if (b.starred !== undefined) m.starred = b.starred;
    if (labels) m.labels = labels;
  }
  function checkMove(m, folder) {
    if (typeof folder !== 'string' || !FOLDERS.includes(folder)) throw new HttpError(400, `folder is one of ${FOLDERS.join(', ')}.`, 'bad_folder');
    const home = HOME[m.kind];
    if (folder !== home && folder !== 'archive' && folder !== 'trash') {
      throw new HttpError(400, `This letter can go to ${FOLDER_NAMES[home]}, Archive or Trash.`, 'bad_folder');
    }
  }
  function moveTo(m, folder) {
    checkMove(m, folder);
    m.folder = folder;
  }

  router.patch('/api/mail/messages/:id', async (ctx) => {
    const m = find(ctx.user.id, ctx.params.id);
    applyFlags(m, await body(ctx));
    box(ctx.user.id).save();
    changed(ctx.user.id, 'update', [m.id], origin(ctx));
    return view(m);
  });

  router.post('/api/mail/messages/:id/move', async (ctx) => {
    const m = find(ctx.user.id, ctx.params.id);
    moveTo(m, (await body(ctx)).folder);
    box(ctx.user.id).save();
    changed(ctx.user.id, 'move', [m.id], origin(ctx));
    return view(m);
  });

  router.post('/api/mail/bulk', async (ctx) => {
    const b = await body(ctx);
    if (!Array.isArray(b.ids) || !b.ids.length || b.ids.length > 1000) throw new HttpError(400, 'ids is a list of letter ids.', 'bad_input');
    const list = [...new Set(b.ids)].map((id) => find(ctx.user.id, id));
    if (b.read !== undefined && typeof b.read !== 'boolean') throw new HttpError(400, 'read is true or false.', 'bad_input');
    if (b.starred !== undefined && typeof b.starred !== 'boolean') throw new HttpError(400, 'starred is true or false.', 'bad_input');
    if (b.folder !== undefined) for (const m of list) checkMove(m, b.folder); // all or nothing
    for (const m of list) {
      applyFlags(m, { read: b.read, starred: b.starred });
      if (b.folder !== undefined) moveTo(m, b.folder);
    }
    box(ctx.user.id).save();
    changed(ctx.user.id, b.folder !== undefined ? 'move' : 'update', list.map((m) => m.id), origin(ctx));
    return { updated: list.length };
  });

  function purge(userId, list) {
    const mine = box(userId);
    const gone = new Set(list);
    mine.data.messages = mine.data.messages.filter((m) => !gone.has(m));
    mine.save();
    for (const m of list) dropRefs(m.attachments);
  }

  router.delete('/api/mail/messages/:id', (ctx) => {
    const m = find(ctx.user.id, ctx.params.id);
    if (m.folder !== 'trash') throw new HttpError(409, 'Move the letter to the trash first; only letters in the trash can be deleted forever.', 'not_in_trash');
    purge(ctx.user.id, [m]);
    changed(ctx.user.id, 'delete', [m.id], origin(ctx));
    return { ok: true };
  });

  router.delete('/api/mail/trash', (ctx) => {
    const list = box(ctx.user.id).data.messages.filter((m) => m.folder === 'trash');
    purge(ctx.user.id, list);
    changed(ctx.user.id, 'delete', list.map((m) => m.id), origin(ctx));
    return { ok: true, removed: list.length };
  });

  // ---------- search and threads ----------
  router.get('/api/mail/search', (ctx) => {
    const query = String(ctx.query.q || '').trim().slice(0, 200);
    const folder = ctx.query.folder ? String(ctx.query.folder) : '';
    if (folder && !FOLDERS.includes(folder) && folder !== 'starred') throw new HttpError(400, `folder is one of ${[...FOLDERS, 'starred'].join(', ')}.`, 'bad_folder');
    const limit = Math.min(Math.max(Number(ctx.query.limit) || 50, 1), 200);
    if (!query) return { query, messages: [] };
    const inFolder = (m) => {
      if (folder === 'starred') return m.starred && m.folder !== 'trash';
      return folder ? m.folder === folder : m.folder !== 'trash';
    };
    const terms = query.toLowerCase().split(/\s+/);
    const hits = [];
    for (const m of box(ctx.user.id).data.messages) {
      if (!inFolder(m)) continue;
      const sender = person(m.from);
      const hay = [m.subject, m.body, sender.displayName, sender.username || '', ...[...m.to, ...m.cc].map(nameOf), ...m.attachments.map((a) => a.name), ...m.labels].join('\n').toLowerCase();
      if (!terms.every((t) => hay.includes(t))) continue;
      const v = view(m, { full: false });
      const flat = String(m.body || '').replace(/\s+/g, ' ').trim().toLowerCase();
      const at = Math.min(...terms.map((term) => flat.indexOf(term)).filter((i) => i >= 0), Infinity);
      if (at > 0 && at !== Infinity) v.snippet = snippetOf(m.body, at);
      hits.push([m, v]);
    }
    hits.sort((a, b) => newestFirst(a[0], b[0]));
    return { query, messages: hits.slice(0, limit).map(([, v]) => v) };
  });

  router.get('/api/mail/threads/:threadId', (ctx) => {
    const threadId = String(ctx.params.threadId);
    const seen = new Map();
    for (const m of box(ctx.user.id).data.messages) {
      if (m.threadId !== threadId || m.folder === 'trash') continue;
      const prev = seen.get(m.letterId);
      if (!prev || (prev.kind !== 'received' && m.kind === 'received')) seen.set(m.letterId, m);
    }
    const list = [...seen.values()].sort((a, b) => when(a) - when(b));
    if (!list.length) throw new HttpError(404, 'There is no such conversation in your mailbox.', 'not_found');
    return { threadId, subject: list[0].subject, messages: list.map((m) => view(m)) };
  });

  // ---------- attachments ----------
  function attachmentOf(ctx) {
    const m = find(ctx.user.id, ctx.params.id);
    const a = m.attachments.find((x) => x.id === ctx.params.attId);
    const rec = a && attDoc.data.byId[a.id];
    if (!rec || !fs.existsSync(attFile(a.id))) throw new HttpError(404, 'This letter has no such attachment.', 'not_found');
    return { m, a };
  }

  router.get('/api/mail/messages/:id/attachments/:attId', (ctx) => {
    const { a } = attachmentOf(ctx);
    const file = attFile(a.id);
    const size = fs.statSync(file).size;
    const headers = { 'Content-Type': contentTypeFor(a.name), 'Content-Length': size, 'Cache-Control': 'private, no-cache' };
    const active = isActiveType(mimeFor(a.name));
    if (active) headers['Content-Security-Policy'] = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox";
    if (ctx.query.download === '1' || active) {
      const ascii = a.name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
      headers['Content-Disposition'] = `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(a.name)}`;
    }
    ctx.res.writeHead(200, headers);
    if (ctx.req.method === 'HEAD') return ctx.res.end();
    return new Promise((resolve) => {
      const stream = fs.createReadStream(file);
      stream.on('error', () => {
        ctx.res.destroy();
        resolve();
      });
      ctx.res.on('close', resolve);
      stream.pipe(ctx.res);
    });
  });

  router.post('/api/mail/messages/:id/attachments/:attId/save', async (ctx) => {
    const { a } = attachmentOf(ctx);
    const b = await body(ctx);
    if (!s.files) throw new HttpError(503, 'Files are not available on this server.');
    const folder = b.folder === undefined || b.folder === null || b.folder === '' ? '/Downloads' : b.folder;
    if (typeof folder !== 'string') throw new HttpError(400, 'folder is a folder path, like /Downloads.', 'bad_path');
    if (folder === '/Downloads') s.files.mkdir(ctx.user.id, '/Downloads', { parents: true });
    const dir = s.files.stat(ctx.user.id, folder);
    if (dir.type !== 'dir') throw new HttpError(400, `${dir.path} is a file, not a folder.`, 'not_dir');
    const ext = path.extname(a.name);
    const stem = ext ? a.name.slice(0, -ext.length) : a.name;
    const exists = (p) => {
      try {
        s.files.stat(ctx.user.id, p);
        return true;
      } catch {
        return false;
      }
    };
    const join = (n) => (dir.path === '/' ? `/${n}` : `${dir.path}/${n}`);
    let target = join(a.name);
    for (let n = 2; exists(target); n += 1) {
      if (n > 999) throw new HttpError(409, 'There are too many files with this name in that folder already.', 'exists');
      target = join(`${stem} (${n})${ext}`);
    }
    const entry = s.files.writeBuffer(ctx.user.id, target, fs.readFileSync(attFile(a.id)), { origin: origin(ctx) });
    return { entry };
  });
}
