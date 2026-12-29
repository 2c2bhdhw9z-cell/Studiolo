// API tests for the limit on wrong passwords: 10 failures per username (sign-in) or per user
// (lock screen) in 15 minutes, then 429 until the window is over.
// Run: node --test tests/api/auth.test.mjs   (a free port; set AUTH_TEST_PORT to choose one)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { createServer, client } from './lib/harness.mjs';

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

let server;

before(async () => {
  server = createServer(Number(process.env.AUTH_TEST_PORT) || (await freePort()), 'studiolo-auth-');
  await server.start();
});

after(async () => {
  await server?.stop();
  server?.remove();
  assert.doesNotMatch(server?.log() || '', /\[api\]/, `server logged an unexpected error:\n${server?.log()}`);
});

function limited(r) {
  assert.equal(r.status, 429, JSON.stringify(r.data));
  assert.equal(r.data.code, 'rate_limited');
  assert.match(r.data.error, /^[A-Z].*\.$/, 'a plain sentence');
}

test('sign-in: the 11th wrong password for a username answers 429, whatever its spelling', async () => {
  const ines = client(server.base);
  await ines.register('ines');
  const guest = client(server.base);
  for (let i = 1; i <= 10; i++) {
    const r = await guest.post('/api/auth/login', { username: 'ines', password: `wrong-${i}` });
    assert.equal(r.status, 401, `attempt ${i}`);
    assert.equal(r.data.code, 'bad_credentials');
  }
  limited(await guest.post('/api/auth/login', { username: 'ines', password: 'wrong-11' }));
  limited(await guest.post('/api/auth/login', { username: 'ines', password: 'secret-pass' }));
  // The server finds " Ines " as "ines", so the limit must count it as "ines" too.
  for (const spelling of ['Ines', ' ines', 'ines ', '\tINES\n']) {
    limited(await guest.post('/api/auth/login', { username: spelling, password: 'secret-pass' }));
  }
  // Other accounts are not affected, and the existing session keeps working.
  const demo = client(server.base);
  assert.equal((await demo.post('/api/auth/login', { username: 'demo', password: 'demo' })).status, 200);
  assert.equal((await ines.get('/api/auth/me')).data.user.username, 'ines');
});

test('sign-in: a right password clears the count', async () => {
  const joan = client(server.base);
  await joan.register('joan');
  const guest = client(server.base);
  for (let i = 1; i <= 9; i++) assert.equal((await guest.post('/api/auth/login', { username: 'joan', password: 'nope' })).status, 401);
  assert.equal((await guest.post('/api/auth/login', { username: 'joan', password: 'secret-pass' })).status, 200);
  for (let i = 1; i <= 10; i++) assert.equal((await guest.post('/api/auth/login', { username: 'joan', password: 'nope' })).status, 401, `attempt ${i}`);
  limited(await guest.post('/api/auth/login', { username: 'joan', password: 'nope' }));
});

test('sign-in: unknown usernames are limited the same way', async () => {
  const guest = client(server.base);
  for (let i = 1; i <= 10; i++) assert.equal((await guest.post('/api/auth/login', { username: 'nobody-here', password: 'x' })).status, 401);
  limited(await guest.post('/api/auth/login', { username: 'nobody-here', password: 'x' }));
});

test('lock screen: the 11th wrong password answers 429 and the session stays locked', async () => {
  const ugo = client(server.base);
  await ugo.register('ugo');
  assert.equal((await ugo.post('/api/auth/lock')).data.locked, true);
  for (let i = 1; i <= 10; i++) {
    const r = await ugo.post('/api/auth/unlock', { password: `wrong-${i}` });
    assert.equal(r.status, 401, `attempt ${i}`);
    assert.equal(r.data.code, 'bad_password');
  }
  limited(await ugo.post('/api/auth/unlock', { password: 'wrong-11' }));
  limited(await ugo.post('/api/auth/unlock', { password: 'secret-pass' }));
  assert.equal((await ugo.get('/api/auth/me')).data.locked, true);
  assert.equal((await ugo.get('/api/fs/list?path=%2F')).status, 423, 'still locked');
  // The limit is per user: a second locked session of ugo is limited too.
  const other = client(server.base);
  await other.login('ugo');
  await other.post('/api/auth/lock');
  limited(await other.post('/api/auth/unlock', { password: 'secret-pass' }));
});
