// API tests for Letters (server/routes/mail.js): real accounts send, reply, forward with an attachment,
// draft, archive, search; an outsider reaches none of it. Run: node --test tests/api/mail.test.mjs
// The port is 18104 (os-backend-3); set MAIL_TEST_PORT to use another one.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, client, openEvents } from './lib/harness.mjs';

const server = createServer(Number(process.env.MAIL_TEST_PORT || 18104), 'studiolo-mail-');
const ana = client(server.base);
const ben = client(server.base);
const cy = client(server.base);
const eve = client(server.base);
let anaLive = null;
let benLive = null;
const PLAN = 'Budget for the new library: 40 florins for shelves.\nSecond line.\n';
const ids = {};

before(async () => {
  await server.start();
  await ana.register('ana', 'Ana Rossi');
  await ben.register('ben', 'Ben Medici');
  await cy.register('cyra', 'Cyra Sforza');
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

test('residents exist and every new account finds a welcome letter from Lorenzo with a guide attached', async () => {
  const users = (await ana.get('/api/users')).data.users;
  const lorenzo = users.find((u) => u.username === 'lorenzo');
  assert.equal(lorenzo.displayName, 'Lorenzo Ghiberti');
  assert.ok(users.find((u) => u.username === 'bianca' && u.displayName === 'Bianca Visconti'));
  const bad = await ana.post('/api/auth/login', { username: 'lorenzo', password: 'lorenzo' });
  assert.equal(bad.status, 401, 'nobody can sign in as a resident');
  await ana.login('ana');
  for (const c of [ana, ben, cy, eve]) {
    const inbox = await c.get('/api/mail/messages?folder=inbox');
    assert.equal(inbox.status, 200);
    assert.equal(inbox.data.total, 1);
    const w = inbox.data.messages[0];
    assert.equal(w.subject, 'Welcome to your Studiolo');
    assert.equal(w.fromUser.username, 'lorenzo');
    assert.equal(w.read, false);
    assert.equal(w.body, undefined, 'lists carry a snippet, not the body');
    assert.ok(w.snippet.length > 20);
    assert.equal(w.attachments[0].name, 'Studiolo guide.md');
    assert.equal(inbox.data.counts.inbox.unread, 1);
    const full = await c.get(`/api/mail/messages/${w.id}`);
    assert.match(full.data.body, new RegExp(`Dear ${(await c.get('/api/auth/me')).data.user.displayName}`));
    const guide = await c.get(`/api/mail/messages/${w.id}/attachments/${w.attachments[0].id}`);
    assert.equal(guide.status, 200);
    assert.match(guide.buf.toString(), /A short guide to your Studiolo/);
  }
  // Opening the letter marked it read.
  assert.equal((await ana.get('/api/mail/folders')).data.counts.inbox.unread, 0);
  // Welcome letters do not pop up notifications and leave no copy in anyone's sent folder.
  assert.equal((await ana.get('/api/notifications')).data.items.length, 0);
});

test('send: unknown recipients are a clear 400; a letter with an attachment reaches the inbox, events and a notification', async () => {
  const w = await ana.req('PUT', '/api/fs/write?path=%2FDocuments%2Fplan.txt', PLAN);
  assert.equal(w.status, 200, JSON.stringify(w.data));

  const unknown = await ana.post('/api/mail/messages', { to: ['ben', 'nobody-here'], subject: 'x', body: 'x' });
  assert.equal(unknown.status, 400);
  assert.equal(unknown.data.code, 'unknown_recipient');
  assert.match(unknown.data.error, /"nobody-here"/);
  assert.equal((await ana.post('/api/mail/messages', { to: [], subject: 'x', body: 'x' })).status, 400);
  const missing = await ana.post('/api/mail/messages', { to: 'ben', subject: 'x', attachments: ['/Documents/none.txt'] });
  assert.equal(missing.status, 404, 'an attachment must be one of your own files');
  assert.equal((await ben.get('/api/mail/messages?folder=inbox')).data.total, 1, 'nothing was delivered by the failed sends');

  const sent = await ana.post('/api/mail/messages', {
    to: 'ben', cc: ['cyra'], subject: 'The library plan', body: 'Dear Ben,\n\nhere is the **plan**.', attachments: ['/Documents/plan.txt'],
  });
  assert.equal(sent.status, 200, JSON.stringify(sent.data));
  assert.equal(sent.data.folder, 'sent');
  assert.deepEqual(sent.data.to, [ben.id]);
  assert.deepEqual(sent.data.cc, [cy.id]);
  assert.equal(sent.data.attachments.length, 1);
  assert.equal(sent.data.attachments[0].name, 'plan.txt');
  assert.equal(sent.data.attachments[0].size, Buffer.byteLength(PLAN));
  ids.anaSent = sent.data.id;
  ids.thread = sent.data.threadId;

  const evBen = await benLive.wait('mail.changed', (d) => d.reason === 'new');
  assert.equal(evBen.data.counts.inbox.unread, 1);
  await anaLive.wait('mail.changed', (d) => d.reason === 'sent' && d.ids.includes(sent.data.id));

  const inbox = await ben.get('/api/mail/messages?folder=inbox');
  assert.equal(inbox.data.total, 2);
  const got = inbox.data.messages[0];
  assert.equal(got.subject, 'The library plan', 'newest first');
  assert.equal(got.threadId, ids.thread);
  assert.equal(got.read, false);
  assert.equal(got.fromUser.displayName, 'Ana Rossi');
  ids.benGot = got.id;
  assert.equal((await cy.get('/api/mail/messages?folder=inbox')).data.messages[0].subject, 'The library plan', 'cc gets a copy too');

  const notes = await ben.get('/api/notifications');
  const n = notes.data.items.find((x) => x.app === 'letters');
  assert.equal(n.title, 'New letter from Ana Rossi');
  assert.deepEqual(n.action, { app: 'letters', args: { messageId: got.id } });

  const anaSentList = await ana.get('/api/mail/messages?folder=sent');
  assert.equal(anaSentList.data.total, 1);
  assert.equal(anaSentList.data.messages[0].read, true);
});

test('reading marks read; the recipient downloads the attachment and saves it into /Downloads with a free name', async () => {
  const one = await ben.get(`/api/mail/messages/${ids.benGot}`);
  assert.equal(one.data.read, true);
  assert.equal(one.data.body, 'Dear Ben,\n\nhere is the **plan**.');
  await benLive.wait('mail.changed', (d) => d.reason === 'read' && d.ids.includes(ids.benGot));
  assert.equal((await ben.get('/api/mail/folders')).data.counts.inbox.unread, 0, 'the welcome letter was read in the first test');

  const att = one.data.attachments[0];
  const dl = await ben.get(`/api/mail/messages/${ids.benGot}/attachments/${att.id}?download=1`);
  assert.equal(dl.status, 200);
  assert.equal(dl.buf.toString(), PLAN);
  assert.match(dl.headers.get('content-disposition'), /attachment; filename="plan.txt"/);

  const save1 = await ben.post(`/api/mail/messages/${ids.benGot}/attachments/${att.id}/save`, {});
  assert.equal(save1.status, 200, JSON.stringify(save1.data));
  assert.equal(save1.data.entry.path, '/Downloads/plan.txt');
  const save2 = await ben.post(`/api/mail/messages/${ids.benGot}/attachments/${att.id}/save`, {});
  assert.equal(save2.data.entry.path, '/Downloads/plan (2).txt');
  const file = await ben.get('/api/fs/read?path=%2FDownloads%2Fplan.txt');
  assert.equal(file.buf.toString(), PLAN);

  // The bytes were copied: Ana changing or deleting her file does not change the letter.
  await ana.req('PUT', '/api/fs/write?path=%2FDocuments%2Fplan.txt&overwrite=1', 'changed');
  assert.equal((await ben.get(`/api/mail/messages/${ids.benGot}/attachments/${att.id}`)).buf.toString(), PLAN);
});

test('reply keeps the thread and quotes the original; the thread view shows both letters in order', async () => {
  const r = await ben.post(`/api/mail/messages/${ids.benGot}/reply`, { body: 'Thank you, Ana. Shelves are fine.', timeZone: 'Europe/Rome' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.subject, 'Re: The library plan');
  assert.equal(r.data.threadId, ids.thread);
  assert.deepEqual(r.data.to, [ana.id]);
  assert.match(r.data.body, /^Thank you, Ana\. Shelves are fine\.\n\nOn .+, Ana Rossi wrote:\n> Dear Ben,\n>\n> here is the \*\*plan\*\*\.$/);
  await anaLive.wait('mail.changed', (d) => d.reason === 'new');

  const all = await ben.post(`/api/mail/messages/${ids.benGot}/reply`, { body: 'Agreed by all.', all: true });
  assert.deepEqual(all.data.to, [ana.id]);
  assert.deepEqual(all.data.cc, [cy.id], 'reply all goes to the others on the letter, not to yourself');
  assert.equal(all.data.subject, 'Re: The library plan');

  const anaInbox = await ana.get('/api/mail/messages?folder=inbox');
  const reply = anaInbox.data.messages.find((m) => m.subject === 'Re: The library plan');
  assert.equal(reply.threadId, ids.thread);
  ids.anaReply = reply.id;

  const thread = await ana.get(`/api/mail/threads/${ids.thread}`);
  assert.equal(thread.status, 200);
  assert.equal(thread.data.subject, 'The library plan');
  assert.deepEqual(thread.data.messages.map((m) => m.subject), ['The library plan', 'Re: The library plan', 'Re: The library plan']);
  assert.equal(thread.data.messages[0].folder, 'sent');
  assert.ok(thread.data.messages[1].body.includes('Shelves are fine'));
});

test('forward keeps the thread, quotes the original and carries its attachment to a new person', async () => {
  const bad = await ben.post(`/api/mail/messages/${ids.benGot}/forward`, { to: 'ghost', body: 'x' });
  assert.equal(bad.status, 400);
  const f = await ben.post(`/api/mail/messages/${ids.benGot}/forward`, { to: ['cyra'], body: 'Cyra, see below.' });
  assert.equal(f.status, 200, JSON.stringify(f.data));
  assert.equal(f.data.subject, 'Fwd: The library plan');
  assert.equal(f.data.threadId, ids.thread);
  assert.match(f.data.body, /^Cyra, see below\.\n\n---------- Forwarded letter ----------\nFrom: Ana Rossi\n/);
  assert.match(f.data.body, /here is the \*\*plan\*\*\.$/);
  assert.equal(f.data.attachments.length, 1);
  const cyInbox = await cy.get('/api/mail/messages?folder=inbox');
  const fwd = cyInbox.data.messages.find((m) => m.subject === 'Fwd: The library plan');
  assert.ok(fwd);
  const bytes = await cy.get(`/api/mail/messages/${fwd.id}/attachments/${fwd.attachments[0].id}`);
  assert.equal(bytes.buf.toString(), PLAN);
  ids.cyFwd = fwd.id;
  ids.att = fwd.attachments[0].id;
});

test('drafts are saved and updated, stay private, and become a sent letter when sent', async () => {
  await ana.req('PUT', '/api/fs/write?path=%2FDocuments%2Fnotes.md', '# Notes\n');
  const d = await ana.post('/api/mail/drafts', { to: 'ben', subject: 'Half a thought', body: 'Not finished' });
  assert.equal(d.status, 200, JSON.stringify(d.data));
  assert.equal(d.data.folder, 'drafts');
  assert.equal(d.data.sentAt, null);
  const benBefore = (await ben.get('/api/mail/messages?folder=inbox')).data.total;

  const u = await ana.put(`/api/mail/drafts/${d.data.id}`, { body: 'Finished: the shelves arrive Monday.', attachments: ['/Documents/notes.md'] });
  assert.equal(u.status, 200, JSON.stringify(u.data));
  assert.equal(u.data.body, 'Finished: the shelves arrive Monday.');
  assert.equal(u.data.subject, 'Half a thought', 'fields not sent stay as they were');
  assert.equal(u.data.attachments.length, 1);
  assert.equal((await ana.put(`/api/mail/drafts/${d.data.id}`, { to: ['nobody-here'] })).status, 400);
  const drafts = await ana.get('/api/mail/messages?folder=drafts');
  assert.equal(drafts.data.total, 1);
  assert.equal((await ben.get('/api/mail/messages?folder=inbox')).data.total, benBefore, 'a draft is not delivered');

  // A reply can start as a draft with the quote already in it.
  const rd = await ana.post(`/api/mail/messages/${ids.anaReply}/reply`, { send: false });
  assert.equal(rd.data.folder, 'drafts');
  assert.match(rd.data.body, /^\n\nOn .+, Ben Medici wrote:\n> Agreed by all\.\n>\n> On /);
  assert.equal(rd.data.threadId, ids.thread);

  // An archived draft can still be edited and sent.
  await ana.post(`/api/mail/messages/${d.data.id}/move`, { folder: 'archive' });
  assert.equal((await ana.put(`/api/mail/drafts/${d.data.id}`, { body: 'Finished: the shelves arrive Monday.' })).status, 200);
  await ana.post(`/api/mail/messages/${d.data.id}/move`, { folder: 'drafts' });
  const s = await ana.post(`/api/mail/drafts/${d.data.id}/send`, { subject: 'Shelves' });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  assert.equal(s.data.folder, 'sent');
  assert.equal(s.data.subject, 'Shelves');
  assert.ok(s.data.sentAt);
  assert.equal((await ana.get('/api/mail/messages?folder=drafts')).data.total, 1, 'only the reply draft is left');
  assert.equal((await ana.post(`/api/mail/drafts/${d.data.id}/send`, {})).status, 409, 'a sent letter is not a draft any more');
  const benInbox = await ben.get('/api/mail/messages?folder=inbox');
  const shelves = benInbox.data.messages.find((m) => m.subject === 'Shelves');
  assert.equal(shelves.attachments[0].name, 'notes.md');
});

test('star, unread, archive, trash and delete forever', async () => {
  const st = await ben.patch(`/api/mail/messages/${ids.benGot}`, { starred: true, read: false, labels: ['library', 'Library', ' work '] });
  assert.equal(st.status, 200);
  assert.equal(st.data.starred, true);
  assert.equal(st.data.read, false);
  assert.deepEqual(st.data.labels, ['library', 'work']);
  let f = (await ben.get('/api/mail/folders')).data;
  assert.equal(f.counts.starred.total, 1);
  assert.deepEqual(f.labels, [{ name: 'library', total: 1, unread: 1 }, { name: 'work', total: 1, unread: 1 }]);
  const byLabel = await ben.get('/api/mail/messages?folder=inbox&label=WORK');
  assert.deepEqual(byLabel.data.messages.map((m) => m.id), [ids.benGot]);
  assert.equal((await ben.get('/api/mail/search?q=library%20work')).data.messages.length, 1, 'labels are searched too');
  const starred = await ben.get('/api/mail/messages?folder=starred');
  assert.deepEqual(starred.data.messages.map((m) => m.id), [ids.benGot]);

  assert.equal((await ben.post(`/api/mail/messages/${ids.benGot}/move`, { folder: 'sent' })).status, 400, 'a received letter cannot go to Sent');
  const a = await ben.post(`/api/mail/messages/${ids.benGot}/move`, { folder: 'archive' });
  assert.equal(a.data.folder, 'archive');
  await benLive.wait('mail.changed', (d) => d.reason === 'move');
  assert.ok(!(await ben.get('/api/mail/messages?folder=inbox')).data.messages.some((m) => m.id === ids.benGot));
  assert.deepEqual((await ben.get('/api/mail/messages?folder=archive')).data.messages.map((m) => m.id), [ids.benGot]);
  f = (await ben.get('/api/mail/folders')).data;
  assert.equal(f.counts.archive.unread, 1);

  assert.equal((await ben.del(`/api/mail/messages/${ids.benGot}`)).status, 409, 'only letters in the trash can be deleted forever');
  await ben.post(`/api/mail/messages/${ids.benGot}/move`, { folder: 'trash' });
  const restored = await ben.post(`/api/mail/messages/${ids.benGot}/move`, { folder: 'inbox' });
  assert.equal(restored.data.folder, 'inbox', 'back out of the trash');
  await ben.post('/api/mail/bulk', { ids: [ids.benGot], folder: 'trash', read: true });
  assert.equal((await ben.get('/api/mail/messages?folder=trash')).data.total, 1);
  const del = await ben.del(`/api/mail/messages/${ids.benGot}`);
  assert.equal(del.status, 200);
  assert.equal((await ben.get(`/api/mail/messages/${ids.benGot}`)).status, 404);
  // Cy's forwarded copy still has its attachment: the bytes are shared until the last letter goes.
  assert.equal((await cy.get(`/api/mail/messages/${ids.cyFwd}/attachments/${ids.att}`)).status, 200);
});

test('search finds subject, body and sender words in your own mailbox only', async () => {
  const body = await cy.get('/api/mail/search?q=agreed');
  assert.equal(body.status, 200);
  assert.equal(body.data.messages.length, 1);
  assert.match(body.data.messages[0].snippet, /Agreed by all/);
  assert.equal(body.data.messages[0].subject, 'Re: The library plan');
  const bySender = await ana.get('/api/mail/search?q=ben%20medici');
  assert.ok(bySender.data.messages.length >= 2);
  assert.ok(bySender.data.messages.every((m) => m.fromUser.username === 'ben' || m.to.includes(ben.id)));
  const bySubject = await ana.get('/api/mail/search?q=shelves');
  assert.ok(bySubject.data.messages.some((m) => m.subject === 'Shelves'));
  assert.deepEqual((await ana.get('/api/mail/search?q=')).data.messages, []);
  assert.equal((await ana.get('/api/mail/search?q=shelves&folder=starred')).status, 200);
  assert.deepEqual((await ana.get('/api/mail/search?q=shelves&folder=starred')).data.messages, [], 'nothing of Ana is starred');
});

test('an outsider can reach none of their letters, threads or attachments', async () => {
  const anaSent = (await ana.get('/api/mail/messages?folder=sent')).data.messages[0];
  const att = anaSent.attachments[0];
  const eveWelcome = (await eve.get('/api/mail/messages?folder=inbox')).data.messages[0];
  const checks = [
    await eve.get(`/api/mail/messages/${anaSent.id}`),
    await eve.get(`/api/mail/messages/${ids.cyFwd}`),
    await eve.get(`/api/mail/messages/${anaSent.id}/attachments/${att.id}`),
    await eve.get(`/api/mail/messages/${eveWelcome.id}/attachments/${att.id}`),
    await eve.post(`/api/mail/messages/${anaSent.id}/attachments/${att.id}/save`, {}),
    await eve.get(`/api/mail/threads/${ids.thread}`),
    await eve.post(`/api/mail/messages/${anaSent.id}/reply`, { body: 'x' }),
    await eve.post(`/api/mail/messages/${anaSent.id}/forward`, { to: 'eve' }),
    await eve.patch(`/api/mail/messages/${anaSent.id}`, { starred: true }),
    await eve.post(`/api/mail/messages/${anaSent.id}/move`, { folder: 'trash' }),
    await eve.del(`/api/mail/messages/${anaSent.id}`),
  ];
  for (const r of checks) assert.equal(r.status, 404, JSON.stringify(r.data));
  assert.deepEqual((await eve.get('/api/mail/search?q=agreed')).data.messages, []);
  assert.deepEqual((await eve.get('/api/mail/search?q=ana')).data.messages, []);
  assert.deepEqual((await eve.get('/api/mail/search?q=library')).data.messages, []);
  const mine = await eve.get('/api/mail/messages?folder=inbox');
  assert.equal(mine.data.total, 1, 'eve only has her welcome letter');
  const signedOut = await fetch(`${server.base}/api/mail/messages?folder=inbox`);
  assert.equal(signedOut.status, 401);
  // Ana's letter is untouched by Eve's attempts.
  assert.equal((await ana.get(`/api/mail/messages/${anaSent.id}`)).data.starred, false);
});

test('letters and attachments survive a server restart', async () => {
  anaLive.close();
  benLive.close();
  await server.stop();
  await server.start();
  const inbox = await cy.get('/api/mail/messages?folder=inbox');
  assert.equal(inbox.status, 200);
  const fwd = inbox.data.messages.find((m) => m.id === ids.cyFwd);
  assert.ok(fwd);
  assert.equal((await cy.get(`/api/mail/messages/${ids.cyFwd}/attachments/${ids.att}`)).buf.toString(), PLAN);
  assert.equal((await ana.get('/api/mail/messages?folder=inbox')).data.total, 3, 'welcome plus two replies, no second welcome letter');
});
