// Bad input to every Letters and Salon endpoint gives a clear 4xx answer, never a 500.
// Run: node --test tests/api/mailchat-input.test.mjs   (port 18120; set MAILCHAT_TEST_PORT to use another one)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, client } from './lib/harness.mjs';

test('no Letters or Salon endpoint answers 500 to malformed input', async () => {
  const server = createServer(Number(process.env.MAILCHAT_TEST_PORT || 18120), 'studiolo-mailchat-input-');
  await server.start();
  try {
    const a = client(server.base); const b = client(server.base);
    await a.register('ana', 'Ana'); await b.register('ben', 'Ben');
    const inbox = (await a.get('/api/mail/messages?folder=inbox')).data.messages[0];
    const att = inbox.attachments[0].id;
    const room = (await a.post('/api/chat/rooms', { name: 'Fuzz' })).data.id;
    const msg = (await a.post(`/api/chat/rooms/${room}/messages`, { text: 'x' })).data.id;
    const draft = (await a.post('/api/mail/drafts', {})).data.id;
    const bodies = [null, [], 'str', 5, true, {}, { to: {} }, { to: [{}] }, { to: [null, 5] }, { cc: 7 }, { subject: {} }, { body: [] }, { attachments: 'x' }, { attachments: [5] }, { attachments: [{}] }, { attachments: ['/'] }, { attachments: ['../../etc/passwd'] },
      { folder: 5 }, { folder: '__proto__' }, { folder: 'constructor' }, { ids: 'x' }, { ids: [5] }, { ids: ['__proto__'] }, { labels: 'x' }, { labels: [5] }, { read: 'yes' }, { starred: 1 }, { text: 5 }, { text: {} }, { replyTo: {} }, { replyTo: 5 },
      { emoji: {} }, { emoji: '__proto__' }, { emoji: 'constructor' }, { emoji: 'hasOwnProperty' }, { seq: 'abc' }, { seq: -1 }, { seq: 1e309 }, { user: {} }, { user: '__proto__' }, { user: 5 }, { name: {} }, { name: 5 }, { topic: {} }, { timeZone: {} }, { timeZone: 'Not/AZone' }, { all: 'x', send: 'no' },
      { removeAttachments: 'x' }, { removeAttachments: [{}] }, { keepAttachments: 'no' }, { folder: '/Downloads/../..' }, { folder: {} }, { folder: '/nope' }];
    const routes = [
      ['POST', '/api/mail/messages'], ['POST', `/api/mail/messages/${inbox.id}/reply`], ['POST', `/api/mail/messages/${inbox.id}/forward`], ['PATCH', `/api/mail/messages/${inbox.id}`],
      ['POST', `/api/mail/messages/${inbox.id}/move`], ['POST', '/api/mail/bulk'], ['POST', '/api/mail/drafts'], ['PUT', `/api/mail/drafts/${draft}`], ['POST', `/api/mail/drafts/${draft}/send`],
      ['POST', `/api/mail/messages/${inbox.id}/attachments/${att}/save`], ['POST', '/api/chat/rooms'], ['POST', '/api/chat/dm'], ['POST', `/api/chat/rooms/${room}/messages`], ['PATCH', `/api/chat/rooms/${room}/messages/${msg}`],
      ['POST', `/api/chat/rooms/${room}/messages/${msg}/react`], ['POST', `/api/chat/rooms/${room}/read`], ['POST', `/api/chat/rooms/${room}/typing`], ['POST', `/api/chat/rooms/${room}/join`], ['PATCH', `/api/chat/rooms/${room}`], ['POST', `/api/chat/rooms/${room}/leave`],
    ];
    const bad = [];
    for (const [m, u] of routes) for (const body of bodies) {
      const r = await a.req(m, u, body === null ? 'null' : typeof body === 'string' ? JSON.stringify(body) : body, { 'Content-Type': 'application/json' });
      if (r.status >= 500) bad.push(`${m} ${u} ${JSON.stringify(body)}`);
      if (u.endsWith('/leave') && r.status === 200) await a.post(`/api/chat/rooms/${room}/join`);
    }
    const gets = ['/api/mail/messages?folder=__proto__', '/api/mail/messages?limit=abc&offset=-5', '/api/mail/messages/__proto__', '/api/mail/search?q=%00&folder=__proto__', '/api/mail/search?q=a&limit=1e9', '/api/mail/threads/__proto__', `/api/mail/messages/${inbox.id}/attachments/__proto__`, `/api/mail/messages/${inbox.id}/attachments/constructor`,
      '/api/chat/rooms/__proto__', '/api/chat/rooms/__proto__/messages', `/api/chat/rooms/${room}/messages?before=abc&limit=-1`, `/api/chat/rooms/${room}/messages?before=1e309`, '/api/chat/search?q=x&roomId=__proto__', '/api/chat/search?q=%F0%9F', '/api/chat/rooms/constructor', '/api/mail/messages/hasOwnProperty'];
    for (const u of gets) { const r = await a.get(u); if (r.status >= 500) bad.push(`GET ${u}`); }
    for (const u of [`/api/mail/messages/${inbox.id}`, '/api/mail/messages/__proto__', `/api/chat/rooms/${room}/messages/${msg}`, `/api/chat/rooms/${room}/messages/__proto__`]) { const r = await a.del(u); if (r.status >= 500) bad.push(`DELETE ${u}`); }
    assert.deepEqual(bad, [], 'requests that got a 500');
    assert.ok(!server.log().includes('[api]'), server.log());
  } finally {
    await server.stop();
    server.remove();
  }
});
