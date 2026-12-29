// API tests for Salon (server/routes/chat.js): rooms and direct messages with live events
// (message, typing, read, updated), mentions, paging, search; an outsider reaches none of it.
// Run: node --test tests/api/chat.test.mjs   (port 18119; set CHAT_TEST_PORT to use another one)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, client, openEvents, sleep } from './lib/harness.mjs';

const server = createServer(Number(process.env.CHAT_TEST_PORT || 18119), 'studiolo-chat-');
const ana = client(server.base);
const ben = client(server.base);
const eve = client(server.base);
let anaLive = null;
let benLive = null;
const ids = {};

before(async () => {
  await server.start();
  await ana.register('ana', 'Ana Rossi');
  await ben.register('ben', 'Ben Medici');
  await eve.register('eve', 'Eve Outsider');
  anaLive = await openEvents(server.base, ana);
  benLive = await openEvents(server.base, ben);
});

after(async () => {
  anaLive?.close();
  benLive?.close();
  await server.stop();
  server.remove();
});

test('a new account is in General with welcoming messages and has a direct message from Bianca', async () => {
  const r = await ana.get('/api/chat/rooms');
  assert.equal(r.status, 200);
  const general = r.data.rooms.find((x) => x.id === 'general');
  assert.ok(general, 'General is in my rooms');
  assert.equal(general.name, 'General');
  assert.ok(general.unread >= 3, `a few messages are new (${general.unread})`);
  const dm = r.data.rooms.find((x) => x.kind === 'dm');
  assert.equal(dm.other.username, 'bianca');
  assert.equal(dm.name, 'Bianca Visconti');
  assert.equal(dm.unread, 1);
  assert.match(dm.lastMessage.text, /^Ciao Ana Rossi!/);
  assert.equal(r.data.unreadTotal, general.unread + dm.unread);

  const h = await ana.get('/api/chat/rooms/general/messages');
  const authors = new Set(h.data.messages.map((m) => m.fromUser.username));
  assert.ok(authors.has('lorenzo') && authors.has('bianca'));
  assert.ok(h.data.messages.some((m) => m.text.includes('please welcome Ana Rossi')));
  const info = await ana.get('/api/chat/rooms/general');
  for (const u of ['lorenzo', 'bianca', 'ana', 'ben', 'eve']) assert.ok(info.data.people.some((p) => p.username === u), u);
  assert.equal((await ana.get('/api/notifications')).data.items.length, 0, 'the welcome does not pop up notifications');
});

test('rooms: create, list in the directory, join; only members read messages', async () => {
  assert.equal((await ana.post('/api/chat/rooms', { name: '' })).status, 400);
  const r = await ana.post('/api/chat/rooms', { name: '#Workshop', topic: 'Tools and benches' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.name, 'Workshop');
  assert.deepEqual(r.data.members, [ana.id]);
  ids.room = r.data.id;
  await benLive.wait('chat.room', (d) => d.reason === 'created' && d.roomId === ids.room);
  assert.equal((await ben.post('/api/chat/rooms', { name: 'workshop' })).status, 409, 'room names are unique');

  const dir = await ben.get('/api/chat/directory');
  const listed = dir.data.rooms.find((x) => x.id === ids.room);
  assert.equal(listed.joined, false);
  assert.equal(listed.topic, 'Tools and benches');
  assert.equal((await ben.get(`/api/chat/rooms/${ids.room}/messages`)).status, 403);
  assert.equal((await ben.post(`/api/chat/rooms/${ids.room}/messages`, { text: 'hi' })).status, 403);
  const j = await ben.post(`/api/chat/rooms/${ids.room}/join`);
  assert.equal(j.status, 200);
  assert.deepEqual(j.data.members.sort(), [ana.id, ben.id].sort());
  await anaLive.wait('chat.room', (d) => d.reason === 'joined' && d.userId === ben.id);

  const topic = await ben.patch(`/api/chat/rooms/${ids.room}`, { topic: 'Chisels, planes and glue' });
  assert.equal(topic.status, 200);
  assert.equal(topic.data.topic, 'Chisels, planes and glue');
  await anaLive.wait('chat.room', (d) => d.reason === 'updated' && d.topic === 'Chisels, planes and glue');
  assert.equal((await ben.patch(`/api/chat/rooms/${ids.room}`, { name: 'Bench' })).status, 403, 'only the creator renames');
  assert.equal((await ana.patch(`/api/chat/rooms/${ids.room}`, { name: 'General' })).status, 409);
  assert.equal((await eve.patch(`/api/chat/rooms/${ids.room}`, { topic: 'mine now' })).status, 403);
});

test('messages arrive live; an @mention notifies; typing goes to the others; reading sends chat.read', async () => {
  const sent = await ana.post(`/api/chat/rooms/${ids.room}/messages`, { text: 'Morning @ben, the new chisels are here.' }, {});
  assert.equal(sent.status, 200, JSON.stringify(sent.data));
  assert.equal(sent.data.roomId, ids.room);
  assert.deepEqual(sent.data.mentions, [ben.id]);
  ids.msg = sent.data.id;
  const ev = await benLive.wait('chat.message', (d) => d.message.id === ids.msg);
  assert.equal(ev.data.message.text, 'Morning @ben, the new chisels are here.');
  assert.equal(ev.data.message.fromUser.displayName, 'Ana Rossi');
  const n = (await ben.get('/api/notifications')).data.items.find((x) => x.app === 'salon');
  assert.equal(n.title, 'Ana Rossi mentioned you in #Workshop');
  assert.deepEqual(n.action, { app: 'salon', args: { roomId: ids.room, messageId: ids.msg } });
  let rooms = (await ben.get('/api/chat/rooms')).data.rooms;
  assert.equal(rooms.find((x) => x.id === ids.room).unread, 1);
  assert.equal(rooms[0].id, ids.room, 'the room with the latest message comes first');

  const t = await ben.post(`/api/chat/rooms/${ids.room}/typing`);
  assert.equal(t.status, 200);
  const typing = await anaLive.wait('chat.typing', (d) => d.roomId === ids.room);
  assert.equal(typing.data.userId, ben.id);
  assert.equal(typing.data.displayName, 'Ben Medici');
  assert.ok(Date.parse(typing.data.expiresAt) > Date.now());
  assert.equal(typing.data.ttlMs, 6000);
  await sleep(150);
  assert.ok(!benLive.got.some((e) => e.type === 'chat.typing'), 'you do not see your own typing');

  const reply = await ben.post(`/api/chat/rooms/${ids.room}/messages`, { text: 'Wonderful, thank you!', replyTo: ids.msg });
  assert.equal(reply.data.reply.id, ids.msg);
  assert.match(reply.data.reply.text, /chisels/);
  assert.equal((await ben.post(`/api/chat/rooms/${ids.room}/messages`, { text: '   ' })).status, 400);

  const read = await ana.post(`/api/chat/rooms/${ids.room}/read`, {});
  assert.equal(read.data.unread, 0);
  const rev = await benLive.wait('chat.read', (d) => d.roomId === ids.room && d.userId === ana.id);
  assert.equal(rev.data.seq, reply.data.seq);
  const h = await ben.get(`/api/chat/rooms/${ids.room}/messages`);
  assert.equal(h.data.reads[ana.id], reply.data.seq, 'read receipts are in the history');
  rooms = (await ana.get('/api/chat/rooms')).data.rooms;
  assert.equal(rooms.find((x) => x.id === ids.room).unread, 0);
});

test('edit, react and delete: only your own messages change; every change is a chat.updated event', async () => {
  const e = await ana.patch(`/api/chat/rooms/${ids.room}/messages/${ids.msg}`, { text: 'Morning @ben, the new chisels and planes are here.' });
  assert.equal(e.status, 200);
  assert.ok(e.data.editedAt);
  await benLive.wait('chat.updated', (d) => d.message?.id === ids.msg && d.message.editedAt);
  assert.equal((await ben.patch(`/api/chat/rooms/${ids.room}/messages/${ids.msg}`, { text: 'hacked' })).status, 403);
  assert.equal((await ben.del(`/api/chat/rooms/${ids.room}/messages/${ids.msg}`)).status, 403);

  const r1 = await ben.post(`/api/chat/rooms/${ids.room}/messages/${ids.msg}/react`, { emoji: '👍' });
  assert.deepEqual(r1.data.reactions, { '👍': [ben.id] });
  await anaLive.wait('chat.updated', (d) => d.message?.reactions?.['👍']?.includes(ben.id));
  const r2 = await ana.post(`/api/chat/rooms/${ids.room}/messages/${ids.msg}/react`, { emoji: '👍' });
  assert.deepEqual(r2.data.reactions, { '👍': [ben.id, ana.id] });
  const r3 = await ben.post(`/api/chat/rooms/${ids.room}/messages/${ids.msg}/react`, { emoji: '👍' });
  assert.deepEqual(r3.data.reactions, { '👍': [ana.id] }, 'reacting again takes it back');
  assert.equal((await ben.post(`/api/chat/rooms/${ids.room}/messages/${ids.msg}/react`, { emoji: 'not an emoji' })).status, 400);
  for (const odd of ['valueOf', 'toString']) {
    const r = await ben.post(`/api/chat/rooms/${ids.room}/messages/${ids.msg}/react`, { emoji: odd });
    assert.equal(r.status, 200, `${odd}: ${JSON.stringify(r.data)}`);
    await ben.post(`/api/chat/rooms/${ids.room}/messages/${ids.msg}/react`, { emoji: odd });
  }
  assert.equal((await ana.post('/api/chat/rooms', { name: 'x'.repeat(42) })).data.error, 'Room names can be at most 40 characters.');

  // A mention added by an edit is notified once.
  const plain = await ana.post(`/api/chat/rooms/${ids.room}/messages`, { text: 'Lunch at noon.' });
  const before = (await ben.get('/api/notifications')).data.items.filter((x) => x.app === 'salon').length;
  await ana.patch(`/api/chat/rooms/${ids.room}/messages/${plain.data.id}`, { text: 'Lunch at noon, @ben?' });
  await ana.patch(`/api/chat/rooms/${ids.room}/messages/${plain.data.id}`, { text: 'Lunch at one, @ben?' });
  const after = (await ben.get('/api/notifications')).data.items.filter((x) => x.app === 'salon');
  assert.equal(after.length, before + 1);
  assert.equal(after[0].action.args.messageId, plain.data.id);

  const tmp = await ben.post(`/api/chat/rooms/${ids.room}/messages`, { text: 'oops, wrong room' });
  const d = await ben.del(`/api/chat/rooms/${ids.room}/messages/${tmp.data.id}`);
  assert.equal(d.status, 200);
  await anaLive.wait('chat.updated', (x) => x.id === tmp.data.id && x.deleted === true);
  const h = await ana.get(`/api/chat/rooms/${ids.room}/messages`);
  assert.ok(!h.data.messages.some((m) => m.id === tmp.data.id));
});

test('direct messages: one conversation per pair, live, paged history', async () => {
  assert.equal((await ana.post('/api/chat/dm', { user: 'nobody-here' })).status, 400);
  assert.equal((await ana.post('/api/chat/dm', { user: 'ana' })).status, 400);
  const a = await ana.post('/api/chat/dm', { user: 'ben' });
  assert.equal(a.status, 200);
  assert.equal(a.data.kind, 'dm');
  assert.equal(a.data.name, 'Ben Medici');
  const b = await ben.post('/api/chat/dm', { user: ana.id });
  assert.equal(b.data.id, a.data.id, 'the same conversation from both sides');
  assert.equal(b.data.name, 'Ana Rossi');
  ids.dm = a.data.id;

  for (let i = 1; i <= 5; i++) await ana.post(`/api/chat/rooms/${ids.dm}/messages`, { text: `secret plan part ${i}` });
  await benLive.wait('chat.message', (d) => d.roomId === ids.dm && d.message.text === 'secret plan part 5');
  await ana.post(`/api/chat/rooms/${ids.dm}/typing`);
  await benLive.wait('chat.typing', (d) => d.roomId === ids.dm && d.userId === ana.id);
  const rooms = (await ben.get('/api/chat/rooms')).data.rooms;
  assert.equal(rooms.find((x) => x.id === ids.dm).unread, 5);

  const p1 = await ben.get(`/api/chat/rooms/${ids.dm}/messages?limit=2`);
  assert.deepEqual(p1.data.messages.map((m) => m.text), ['secret plan part 4', 'secret plan part 5']);
  assert.equal(p1.data.hasMore, true);
  const p2 = await ben.get(`/api/chat/rooms/${ids.dm}/messages?limit=2&before=${p1.data.messages[0].seq}`);
  assert.deepEqual(p2.data.messages.map((m) => m.text), ['secret plan part 2', 'secret plan part 3']);
  const p3 = await ben.get(`/api/chat/rooms/${ids.dm}/messages?limit=2&before=${p2.data.messages[0].seq}`);
  assert.deepEqual(p3.data.messages.map((m) => m.text), ['secret plan part 1']);
  assert.equal(p3.data.hasMore, false);

  const read = await ben.post(`/api/chat/rooms/${ids.dm}/read`, { seq: p2.data.messages[1].seq });
  assert.equal(read.data.unread, 2, 'reading up to part 3 leaves two new');
  await anaLive.wait('chat.read', (d) => d.roomId === ids.dm && d.userId === ben.id);
});

test('search finds words in my own rooms and conversations', async () => {
  const s = await ben.get('/api/chat/search?q=secret%20plan');
  assert.equal(s.status, 200);
  assert.equal(s.data.messages.length, 5);
  assert.equal(s.data.messages[0].text, 'secret plan part 5', 'newest first');
  assert.equal(s.data.messages[0].roomName, 'Ana Rossi');
  const c = await ana.get('/api/chat/search?q=chisels');
  assert.equal(c.data.messages[0].roomName, 'Workshop');
  assert.deepEqual((await ana.get('/api/chat/search?q=')).data.messages, []);
});

test('an outsider can reach none of their direct messages and cannot read a room without joining', async () => {
  const room = ids.room;
  const dm = ids.dm;
  for (const r of [
    await eve.get(`/api/chat/rooms/${dm}/messages`),
    await eve.get(`/api/chat/rooms/${dm}`),
    await eve.post(`/api/chat/rooms/${dm}/messages`, { text: 'let me in' }),
    await eve.post(`/api/chat/rooms/${dm}/typing`),
    await eve.post(`/api/chat/rooms/${dm}/read`, {}),
    await eve.post(`/api/chat/rooms/${dm}/join`),
    await eve.patch(`/api/chat/rooms/${dm}/messages/${ids.msg}`, { text: 'x' }),
  ]) assert.equal(r.status, 404, JSON.stringify(r.data));
  for (const r of [
    await eve.get(`/api/chat/rooms/${room}/messages`),
    await eve.post(`/api/chat/rooms/${room}/messages`, { text: 'hello?' }),
    await eve.post(`/api/chat/rooms/${room}/typing`),
    await eve.post(`/api/chat/rooms/${room}/messages/${ids.msg}/react`, { emoji: '👎' }),
  ]) assert.equal(r.status, 403, JSON.stringify(r.data));
  const mine = (await eve.get('/api/chat/rooms')).data.rooms;
  assert.ok(!mine.some((r) => r.id === dm || r.id === room));
  assert.deepEqual((await eve.get('/api/chat/search?q=secret')).data.messages, []);
  assert.deepEqual((await eve.get(`/api/chat/search?q=chisels&roomId=${room}`)).data.messages, []);
  assert.ok(!anaLive.got.some((e) => e.type === 'chat.typing' && e.data.userId === eve.id));
  // Anyone in General can mention the others there; Ana's only Salon notification so far is this one.
  await eve.post('/api/chat/rooms/general/messages', { text: 'Hello @ana and @ben!' });
  const p = (await ana.get('/api/notifications')).data.items.filter((x) => x.app === 'salon');
  assert.equal(p.length, 1, 'Ana is in General, so she is notified');
  assert.equal((await fetch(`${server.base}/api/chat/rooms`)).status, 401);
});

test('leaving a room stops reading it; everything survives a restart', async () => {
  const l = await ben.post(`/api/chat/rooms/${ids.room}/leave`);
  assert.equal(l.status, 200);
  assert.equal((await ben.get(`/api/chat/rooms/${ids.room}/messages`)).status, 403);
  assert.equal((await ben.post(`/api/chat/rooms/${ids.dm}/leave`)).status, 400, 'a direct conversation cannot be left');
  anaLive.close();
  benLive.close();
  await server.stop();
  await server.start();
  const h = await ana.get(`/api/chat/rooms/${ids.room}/messages`);
  assert.equal(h.status, 200);
  assert.ok(h.data.messages.some((m) => m.id === ids.msg && m.editedAt));
  const dm = await ben.get(`/api/chat/rooms/${ids.dm}/messages`);
  assert.equal(dm.data.messages.length, 5);
  const rooms = (await ben.get('/api/chat/rooms')).data.rooms;
  assert.equal(rooms.find((x) => x.id === ids.dm).unread, 2, 'read positions are kept');
  const general = await ana.get('/api/chat/rooms/general/messages');
  assert.equal(general.data.messages.filter((m) => m.text.includes('please welcome Ana Rossi')).length, 1, 'no second welcome after a restart');
});
