// Salon: chat rooms and direct messages between the people of this Studiolo.
// Rooms are public (anyone can join, like General); a direct conversation ("dm") has exactly two
// members and nobody else can see it. Only members read or write a room's messages.
// Storage: data/chat/rooms.json (rooms and members), data/chat/messages/<roomId>.json (messages),
// data/users/<id>/chat-read.json (how far each person has read, private to them).
//
// room    = { id, kind: "room"|"dm", name, topic, createdBy, createdAt, members: [userId], memberCount,
//             other (dm: the other person), unread, lastMessage, lastAt, readSeq }
// message = { id, roomId, seq, from, fromUser, text, at, editedAt, reactions: { emoji: [userId] },
//             replyTo, reply: { id, from, fromUser, text } | null, mentions: [userId] }
//
//   GET    /api/chat/rooms                         -> { rooms, unreadTotal }   my rooms and dms, latest activity first
//   GET    /api/chat/directory                     -> { rooms: [{ id, name, topic, memberCount, joined, lastAt }] } public rooms
//   POST   /api/chat/rooms         { name, topic? } -> room (you are its first member)
//   GET    /api/chat/rooms/:id                     -> room + people: [{ id, username, displayName, avatar }]
//   PATCH  /api/chat/rooms/:id    { topic?, name? } -> room   (any member sets the topic; only the creator renames)
//   POST   /api/chat/rooms/:id/join                -> room
//   POST   /api/chat/rooms/:id/leave               -> { ok }
//   POST   /api/chat/dm            { user }         -> room   (username or id; opens or creates the conversation)
//   GET    /api/chat/rooms/:id/messages?before=<seq>&limit=50  -> { roomId, messages (oldest first), hasMore, readSeq, reads: { userId: seq } }
//   POST   /api/chat/rooms/:id/messages  { text, replyTo? }    -> message
//   PATCH  /api/chat/rooms/:id/messages/:mid  { text }        -> message   (your own only)
//   DELETE /api/chat/rooms/:id/messages/:mid                  -> { ok }    (your own only)
//   POST   /api/chat/rooms/:id/messages/:mid/react  { emoji } -> message   (adds your reaction, or takes it back)
//   POST   /api/chat/rooms/:id/read   { seq? }      -> { roomId, readSeq, unread }  (default: everything)
//   POST   /api/chat/rooms/:id/typing               -> { ok, expiresAt, ttlMs }
//   GET    /api/chat/search?q=[&roomId=][&limit=50] -> { query, messages: [message + roomName] } newest first
// Events to every member: `chat.message` { roomId, message, origin }, `chat.updated` { roomId, message } or
// { roomId, id, deleted: true }, `chat.read` { roomId, userId, seq, at }, `chat.room` { reason: created|joined|left|updated, roomId, userId };
// to the other members only: `chat.typing` { roomId, userId, displayName, expiresAt, ttlMs } (show it for ttlMs, 6 s).
// An @username of a member notifies them.
import path from 'node:path';
import crypto from 'node:crypto';
import { ensureResidents, isResident } from '../lib/residents.js';

const GENERAL = 'general';
const ROOM_ID_RE = /^(general|[rd]_[0-9a-f]{16})$/;
const MSG_ID_RE = /^c_[0-9a-f]{16}$/;
const MAX_TEXT = 4000;
const MAX_NAME = 40;
const MAX_TOPIC = 200;
const MAX_REACTIONS = 20;
const TYPING_MS = 6000;
const MENTION_RE = /(^|[^A-Za-z0-9_.-])@([a-z0-9][a-z0-9._-]{1,23})/gi;
const newId = (prefix) => `${prefix}_${crypto.randomBytes(8).toString('hex')}`;

export default function chatRoutes(router, s) {
  const { HttpError, auth, events } = s;
  const roomsDoc = s.store.doc(path.join('chat', 'rooms.json'), { byId: {} });
  const msgDoc = (roomId) => s.store.doc(path.join('chat', 'messages', `${roomId}.json`), { messages: [] });
  const readDoc = (userId) => s.store.userDoc(userId, 'chat-read', { byRoom: {} });
  const origin = (ctx) => String(ctx.req.headers['x-client-id'] || '').slice(0, 100);
  const residents = ensureResidents(s);

  // ---------- people ----------
  function person(id) {
    const u = auth.getUser(id);
    return u ? { id: u.id, username: u.username, displayName: u.displayName, avatar: u.avatar || null } : { id, username: null, displayName: 'Former member', avatar: null };
  }
  function findUser(token) {
    const t = String(token ?? '').trim().replace(/^@/, '');
    if (!t) return null;
    if (/^u_[0-9a-f]{6,32}$/.test(t) && Object.hasOwn(auth.users.data.byId, t)) return auth.getUser(t);
    return auth.findByUsername(t);
  }

  // ---------- rooms ----------
  const roomById = (id) => (ROOM_ID_RE.test(String(id)) && Object.hasOwn(roomsDoc.data.byId, id) ? roomsDoc.data.byId[id] : null);
  const isMember = (room, userId) => room.members.includes(userId);
  function readSeqOf(userId, roomId) {
    const v = readDoc(userId).data.byRoom[roomId];
    return Number.isFinite(v) ? v : 0;
  }
  function unreadOf(room, userId) {
    const seq = readSeqOf(userId, room.id);
    if ((room.lastSeq || 0) <= seq) return 0;
    const list = msgDoc(room.id).data.messages;
    let n = 0;
    for (let i = list.length - 1; i >= 0 && list[i].seq > seq; i -= 1) if (list[i].from !== userId) n += 1;
    return n;
  }
  function lastMessageOf(room) {
    const list = msgDoc(room.id).data.messages;
    return list.length ? messageView(room, list[list.length - 1]) : null;
  }
  function roomView(room, userId) {
    const v = {
      id: room.id, kind: room.kind, name: room.name, topic: room.topic || '', createdBy: room.createdBy, createdAt: room.createdAt,
      members: [...room.members], memberCount: room.members.length,
      unread: unreadOf(room, userId), readSeq: readSeqOf(userId, room.id),
      lastMessage: lastMessageOf(room), lastAt: room.lastAt || room.createdAt,
    };
    if (room.kind === 'dm') {
      const otherId = room.members.find((id) => id !== userId) || userId;
      v.other = person(otherId);
      v.name = v.other.displayName;
    }
    return v;
  }
  function toMembers(room, type, data, { except } = {}) {
    for (const id of room.members) if (id !== except) events.publish(id, type, data);
  }
  /** The room, checked: dms of others are 404; public rooms you have not joined are 403 when `member`. */
  function roomFor(ctx, { member = true } = {}) {
    const room = roomById(ctx.params.id);
    if (!room || (room.kind === 'dm' && !isMember(room, ctx.user.id))) throw new HttpError(404, 'There is no such room or conversation.', 'not_found');
    if (member && !isMember(room, ctx.user.id)) throw new HttpError(403, `Join #${room.name} to read and write in it.`, 'not_member');
    return room;
  }
  function addMember(room, userId) {
    if (isMember(room, userId)) return false;
    room.members.push(userId);
    roomsDoc.save();
    // Joining shows the last few messages as new, never a whole history.
    const r = readDoc(userId);
    r.data.byRoom[room.id] = Math.max(readSeqOf(userId, room.id), (room.lastSeq || 0) - 6);
    r.save();
    return true;
  }
  function textOf(v, max, what) {
    if (typeof v !== 'string') throw new HttpError(400, `The ${what} must be text.`, 'bad_input');
    const t = v.replace(/\r\n?/g, '\n').trim();
    if (!t) throw new HttpError(400, `The ${what} is empty.`, 'empty');
    if (t.length > max) throw new HttpError(400, `The ${what} can be at most ${max.toLocaleString('en-US')} characters.`, 'too_long');
    return t;
  }
  function roomName(v) {
    const t = textOf(v, MAX_NAME * 4, 'room name').replace(/^#+/, '').replace(/\s+/g, ' ').trim();
    if (!t) throw new HttpError(400, 'The room name is empty.', 'empty');
    if (t.length > MAX_NAME) throw new HttpError(400, `Room names can be at most ${MAX_NAME} characters.`, 'too_long');
    if (/[\u0000-\u001f\u007f]/.test(t)) throw new HttpError(400, 'Room names cannot contain control characters.', 'bad_input');
    return t;
  }

  // ---------- messages ----------
  function messageView(room, m) {
    const list = msgDoc(room.id).data.messages;
    const parent = m.replyTo ? list.find((x) => x.id === m.replyTo) : null;
    return {
      id: m.id, roomId: room.id, seq: m.seq, from: m.from, fromUser: person(m.from), text: m.text, at: m.at,
      editedAt: m.editedAt || null, reactions: Object.fromEntries(Object.entries(m.reactions || {}).map(([k, v]) => [k, [...v]])),
      replyTo: m.replyTo || null,
      reply: parent ? { id: parent.id, from: parent.from, fromUser: person(parent.from), text: parent.text.slice(0, 200) } : null,
      mentions: [...(m.mentions || [])],
    };
  }
  function mentionsIn(room, text, senderId) {
    const out = [];
    for (const [, , raw] of text.matchAll(MENTION_RE)) {
      const u = findUser(raw) || findUser(raw.replace(/[._-]+$/, ''));
      if (u && u.id !== senderId && isMember(room, u.id) && !out.includes(u.id)) out.push(u.id);
    }
    return out;
  }
  /** Adds a message. Options: at (ISO time, for seeding), notify (mentions), origin. */
  function post(room, sender, text, { replyTo = null, at = null, notify = true, from = '' } = {}) {
    const doc = msgDoc(room.id);
    room.lastSeq = (room.lastSeq || 0) + 1;
    const m = {
      id: newId('c'), seq: room.lastSeq, from: sender.id, text, at: at || new Date().toISOString(), editedAt: null,
      reactions: {}, replyTo, mentions: mentionsIn(room, text, sender.id),
    };
    doc.data.messages.push(m);
    doc.save();
    room.lastAt = m.at;
    roomsDoc.save();
    // The sender has read everything up to their own message.
    const r = readDoc(sender.id);
    r.data.byRoom[room.id] = m.seq;
    r.save();
    const view = messageView(room, m);
    toMembers(room, 'chat.message', { roomId: room.id, message: view, origin: from });
    if (notify) notifyMentions(room, sender, m, m.mentions);
    return view;
  }
  function notifyMentions(room, sender, m, userIds) {
    if (!s.notify) return;
    const where = room.kind === 'dm' ? 'a direct message' : `#${room.name}`;
    for (const id of userIds) {
      s.notify(id, {
        title: `${sender.displayName} mentioned you in ${where}`,
        body: m.text.slice(0, 300),
        app: 'salon',
        action: { app: 'salon', args: { roomId: room.id, messageId: m.id } },
      });
    }
  }
  function messageFor(ctx, room, { own = false } = {}) {
    const list = msgDoc(room.id).data.messages;
    const m = MSG_ID_RE.test(String(ctx.params.mid)) ? list.find((x) => x.id === ctx.params.mid) : null;
    if (!m) throw new HttpError(404, 'There is no such message here.', 'not_found');
    if (own && m.from !== ctx.user.id) throw new HttpError(403, 'You can only change your own messages.', 'not_yours');
    return m;
  }

  // ---------- General, residents and the welcome ----------
  function dmBetween(a, b) {
    const id = `d_${crypto.createHash('sha256').update([a, b].sort().join(':')).digest('hex').slice(0, 16)}`;
    let room = roomsDoc.data.byId[id];
    let created = false;
    if (!room) {
      room = { id, kind: 'dm', name: '', topic: '', createdBy: a, createdAt: new Date().toISOString(), members: [a, b], lastSeq: 0, lastAt: null };
      roomsDoc.data.byId[id] = room;
      roomsDoc.save();
      created = true;
    }
    return { room, created };
  }
  const ago = (min) => new Date(Date.now() - min * 60_000).toISOString();
  function ensureGeneral() {
    let room = roomsDoc.data.byId[GENERAL];
    const { lorenzo, bianca } = residents;
    if (!room) {
      room = {
        id: GENERAL, kind: 'room', name: 'General', topic: 'Everyone on this Studiolo meets here. Say hello!',
        createdBy: lorenzo ? lorenzo.id : null, createdAt: ago(180), members: [], lastSeq: 0, lastAt: null,
      };
      roomsDoc.data.byId[GENERAL] = room;
      for (const r of [lorenzo, bianca]) if (r) room.members.push(r.id);
      roomsDoc.save();
      if (lorenzo && bianca) {
        post(room, lorenzo, 'Welcome to General, the room where everyone on this Studiolo meets. Pull up a chair.', { at: ago(150), notify: false });
        post(room, bianca, "Ciao a tutti! I'm Bianca. Lorenzo and I are the residents here: we keep the room warm until everyone arrives.", { at: ago(140), notify: false });
        post(room, lorenzo, "A tip: type @ and someone's username to get their attention. They receive a notification.", { at: ago(120), notify: false });
        const last = post(room, bianca, 'And in Letters you can attach any file from your Cabinet. The other person can save it straight into their own files.', { at: ago(90), notify: false });
        const m = msgDoc(GENERAL).data.messages.find((x) => x.id === last.id);
        m.reactions = { '👍': [lorenzo.id] };
        msgDoc(GENERAL).save();
      }
    }
    for (const r of [residents.lorenzo, residents.bianca]) if (r) addMember(room, r.id);
    return room;
  }
  ensureGeneral();

  function welcome(user, { greet }) {
    if (isResident(s, user.id)) return;
    const r = readDoc(user.id);
    if (r.data.welcomed) return;
    r.data.welcomed = true;
    r.save();
    const general = ensureGeneral();
    const { lorenzo, bianca } = residents;
    if (greet && bianca) {
      const hello = post(general, bianca, `Everyone, please welcome ${user.displayName}, who has just moved into the Studiolo!`, { notify: false });
      const m = lorenzo && msgDoc(GENERAL).data.messages.find((x) => x.id === hello.id);
      if (m) {
        m.reactions = { '🎉': [lorenzo.id] };
        msgDoc(GENERAL).save();
        toMembers(general, 'chat.updated', { roomId: GENERAL, message: messageView(general, m), origin: '' });
      }
    }
    // Joined after the greeting, so the newcomer sees it plus at most 5 earlier messages as new.
    addMember(general, user.id);
    if (bianca) {
      const { room } = dmBetween(bianca.id, user.id);
      post(room, bianca, `Ciao ${user.displayName}! I'm Bianca, one of the two residents of this Studiolo. This is a direct conversation: only the two people in it can read it. Start one with anyone on this Studiolo, or say hello to everyone in General.`, { notify: false });
    }
  }
  s.bus.on('user:created', (user) => {
    try {
      welcome(user, { greet: true });
    } catch (err) {
      console.error(`[chat] could not welcome ${user.id}: ${err.message}`);
    }
  });
  // Accounts made before Salon existed join General quietly at the next start.
  s.bus.once('server:ready', () => {
    for (const user of Object.values(auth.users.data.byId)) {
      try {
        welcome(user, { greet: false });
      } catch (err) {
        console.error(`[chat] could not welcome ${user.id}: ${err.message}`);
      }
    }
  });

  // ---------- routes: rooms ----------
  router.get('/api/chat/rooms', (ctx) => {
    const rooms = Object.values(roomsDoc.data.byId)
      .filter((r) => isMember(r, ctx.user.id))
      .map((r) => roomView(r, ctx.user.id))
      .sort((a, b) => (Date.parse(b.lastAt) || 0) - (Date.parse(a.lastAt) || 0) || a.name.localeCompare(b.name));
    return { rooms, unreadTotal: rooms.reduce((n, r) => n + r.unread, 0) };
  });

  router.get('/api/chat/directory', (ctx) => ({
    rooms: Object.values(roomsDoc.data.byId)
      .filter((r) => r.kind === 'room')
      .map((r) => ({ id: r.id, name: r.name, topic: r.topic || '', memberCount: r.members.length, joined: isMember(r, ctx.user.id), lastAt: r.lastAt || r.createdAt }))
      .sort((a, b) => (a.id === GENERAL ? -1 : b.id === GENERAL ? 1 : a.name.localeCompare(b.name))),
  }));

  async function body(ctx) {
    const b = await ctx.body();
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw new HttpError(400, 'Send a JSON object.');
    return b;
  }

  router.post('/api/chat/rooms', async (ctx) => {
    const b = await body(ctx);
    const name = roomName(b.name);
    const topic = b.topic === undefined || b.topic === null || b.topic === '' ? '' : textOf(b.topic, MAX_TOPIC, 'topic');
    if (Object.values(roomsDoc.data.byId).some((r) => r.kind === 'room' && r.name.toLowerCase() === name.toLowerCase())) {
      throw new HttpError(409, `There is already a room called #${name}. Join it from the room list.`, 'exists');
    }
    const room = { id: newId('r'), kind: 'room', name, topic, createdBy: ctx.user.id, createdAt: new Date().toISOString(), members: [ctx.user.id], lastSeq: 0, lastAt: null };
    roomsDoc.data.byId[room.id] = room;
    roomsDoc.save();
    events.broadcast('chat.room', { reason: 'created', roomId: room.id, userId: ctx.user.id, name: room.name });
    return roomView(room, ctx.user.id);
  });

  router.get('/api/chat/rooms/:id', (ctx) => {
    const room = roomFor(ctx);
    return { ...roomView(room, ctx.user.id), people: room.members.map(person) };
  });

  router.patch('/api/chat/rooms/:id', async (ctx) => {
    const room = roomFor(ctx);
    if (room.kind === 'dm') throw new HttpError(400, 'A direct conversation has no name or topic to change.', 'is_dm');
    const b = await body(ctx);
    let name;
    if (b.name !== undefined) {
      name = roomName(b.name);
      if (room.createdBy !== ctx.user.id) throw new HttpError(403, 'Only the person who made the room can rename it.', 'not_creator');
      if (Object.values(roomsDoc.data.byId).some((r) => r !== room && r.kind === 'room' && r.name.toLowerCase() === name.toLowerCase())) {
        throw new HttpError(409, `There is already a room called #${name}.`, 'exists');
      }
    }
    const topic = b.topic === undefined ? undefined : b.topic === null || b.topic === '' ? '' : textOf(b.topic, MAX_TOPIC, 'topic');
    if (name !== undefined) room.name = name;
    if (topic !== undefined) room.topic = topic;
    roomsDoc.save();
    toMembers(room, 'chat.room', { reason: 'updated', roomId: room.id, userId: ctx.user.id, name: room.name, topic: room.topic });
    return roomView(room, ctx.user.id);
  });

  router.post('/api/chat/rooms/:id/join', (ctx) => {
    const room = roomFor(ctx, { member: false });
    if (room.kind === 'dm') return roomView(room, ctx.user.id);
    if (addMember(room, ctx.user.id)) toMembers(room, 'chat.room', { reason: 'joined', roomId: room.id, userId: ctx.user.id });
    return roomView(room, ctx.user.id);
  });

  router.post('/api/chat/rooms/:id/leave', (ctx) => {
    const room = roomFor(ctx);
    if (room.kind === 'dm') throw new HttpError(400, 'A direct conversation cannot be left.', 'is_dm');
    const data = { reason: 'left', roomId: room.id, userId: ctx.user.id };
    toMembers(room, 'chat.room', data);
    room.members = room.members.filter((id) => id !== ctx.user.id);
    roomsDoc.save();
    return { ok: true };
  });

  router.post('/api/chat/dm', async (ctx) => {
    const b = await body(ctx);
    const other = findUser(b.user);
    if (!other) throw new HttpError(400, `There is no one called "${String(b.user ?? '').slice(0, 40)}" on this Studiolo.`, 'unknown_user');
    if (other.id === ctx.user.id) throw new HttpError(400, 'Pick someone else to talk to.', 'self');
    const { room, created } = dmBetween(ctx.user.id, other.id);
    if (created) toMembers(room, 'chat.room', { reason: 'created', roomId: room.id, userId: ctx.user.id });
    return roomView(room, ctx.user.id);
  });

  // ---------- routes: messages ----------
  router.get('/api/chat/rooms/:id/messages', (ctx) => {
    const room = roomFor(ctx);
    const list = msgDoc(room.id).data.messages;
    const limit = Math.min(Math.max(Number(ctx.query.limit) || 50, 1), 200);
    const before = Number(ctx.query.before) > 0 ? Number(ctx.query.before) : Infinity;
    let end = list.length;
    while (end > 0 && list[end - 1].seq >= before) end -= 1;
    const start = Math.max(0, end - limit);
    const reads = Object.fromEntries(room.members.map((id) => [id, readSeqOf(id, room.id)]));
    return { roomId: room.id, messages: list.slice(start, end).map((m) => messageView(room, m)), hasMore: start > 0, readSeq: reads[ctx.user.id], reads };
  });

  router.post('/api/chat/rooms/:id/messages', async (ctx) => {
    const room = roomFor(ctx);
    const b = await body(ctx);
    const text = textOf(b.text, MAX_TEXT, 'message');
    let replyTo = null;
    if (b.replyTo !== undefined && b.replyTo !== null && b.replyTo !== '') {
      const parent = MSG_ID_RE.test(String(b.replyTo)) ? msgDoc(room.id).data.messages.find((x) => x.id === b.replyTo) : null;
      if (!parent) throw new HttpError(400, 'The message you are replying to is not in this room any more.', 'bad_reply');
      replyTo = parent.id;
    }
    return post(room, ctx.user, text, { replyTo, from: origin(ctx) });
  });

  router.patch('/api/chat/rooms/:id/messages/:mid', async (ctx) => {
    const room = roomFor(ctx);
    const m = messageFor(ctx, room, { own: true });
    const text = textOf((await body(ctx)).text, MAX_TEXT, 'message');
    if (text !== m.text) {
      const before = m.mentions || [];
      m.text = text;
      m.editedAt = new Date().toISOString();
      m.mentions = mentionsIn(room, text, m.from);
      msgDoc(room.id).save();
      // Someone newly mentioned by the edit is told once; people already mentioned are not told again.
      notifyMentions(room, ctx.user, m, m.mentions.filter((id) => !before.includes(id)));
    }
    const view = messageView(room, m);
    toMembers(room, 'chat.updated', { roomId: room.id, message: view, origin: origin(ctx) });
    return view;
  });

  router.delete('/api/chat/rooms/:id/messages/:mid', (ctx) => {
    const room = roomFor(ctx);
    const m = messageFor(ctx, room, { own: true });
    const doc = msgDoc(room.id);
    doc.data.messages = doc.data.messages.filter((x) => x !== m);
    doc.save();
    const last = doc.data.messages.at(-1);
    room.lastAt = last ? last.at : room.createdAt;
    roomsDoc.save();
    toMembers(room, 'chat.updated', { roomId: room.id, id: m.id, deleted: true, origin: origin(ctx) });
    return { ok: true };
  });

  router.post('/api/chat/rooms/:id/messages/:mid/react', async (ctx) => {
    const room = roomFor(ctx);
    const m = messageFor(ctx, room);
    const { emoji } = await body(ctx);
    if (typeof emoji !== 'string' || !emoji.trim() || [...emoji.trim()].length > 8 || /[\s\u0000-\u001f\u007f<>]/.test(emoji.trim())) {
      throw new HttpError(400, 'emoji is one emoji, like 👍.', 'bad_emoji');
    }
    const e = emoji.trim();
    m.reactions = m.reactions || {};
    const who = Object.hasOwn(m.reactions, e) ? m.reactions[e] : [];
    if (who.includes(ctx.user.id)) {
      m.reactions[e] = who.filter((id) => id !== ctx.user.id);
      if (!m.reactions[e].length) delete m.reactions[e];
    } else {
      if (!Object.hasOwn(m.reactions, e) && Object.keys(m.reactions).length >= MAX_REACTIONS) throw new HttpError(400, 'This message has as many different reactions as it can hold.', 'too_many');
      m.reactions[e] = [...who, ctx.user.id];
    }
    msgDoc(room.id).save();
    const view = messageView(room, m);
    toMembers(room, 'chat.updated', { roomId: room.id, message: view, origin: origin(ctx) });
    return view;
  });

  router.post('/api/chat/rooms/:id/read', async (ctx) => {
    const room = roomFor(ctx);
    const b = await body(ctx);
    const top = room.lastSeq || 0;
    const want = b.seq === undefined || b.seq === null ? top : Number(b.seq);
    if (!Number.isFinite(want) || want < 0) throw new HttpError(400, 'seq is the number of the last message you have read.', 'bad_input');
    const seq = Math.min(Math.floor(want), top);
    const r = readDoc(ctx.user.id);
    const prev = readSeqOf(ctx.user.id, room.id);
    if (seq > prev) {
      r.data.byRoom[room.id] = seq;
      r.save();
      toMembers(room, 'chat.read', { roomId: room.id, userId: ctx.user.id, seq, at: new Date().toISOString() });
    }
    return { roomId: room.id, readSeq: Math.max(seq, prev), unread: unreadOf(room, ctx.user.id) };
  });

  router.post('/api/chat/rooms/:id/typing', (ctx) => {
    const room = roomFor(ctx);
    const expiresAt = new Date(Date.now() + TYPING_MS).toISOString();
    toMembers(room, 'chat.typing', { roomId: room.id, userId: ctx.user.id, displayName: ctx.user.displayName, expiresAt, ttlMs: TYPING_MS }, { except: ctx.user.id });
    return { ok: true, expiresAt, ttlMs: TYPING_MS };
  });

  router.get('/api/chat/search', (ctx) => {
    const query = String(ctx.query.q || '').trim().slice(0, 200);
    const limit = Math.min(Math.max(Number(ctx.query.limit) || 50, 1), 200);
    if (!query) return { query, messages: [] };
    let rooms = Object.values(roomsDoc.data.byId).filter((r) => isMember(r, ctx.user.id));
    if (ctx.query.roomId) rooms = rooms.filter((r) => r.id === ctx.query.roomId);
    const terms = query.toLowerCase().split(/\s+/);
    const hits = [];
    for (const room of rooms) {
      const label = room.kind === 'dm' ? person(room.members.find((id) => id !== ctx.user.id) || ctx.user.id).displayName : room.name;
      for (const m of msgDoc(room.id).data.messages) {
        const hay = `${m.text}\n${person(m.from).displayName}`.toLowerCase();
        if (terms.every((t) => hay.includes(t))) hits.push({ ...messageView(room, m), roomName: label, roomKind: room.kind });
      }
    }
    hits.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
    return { query, messages: hits.slice(0, limit) };
  });
}
