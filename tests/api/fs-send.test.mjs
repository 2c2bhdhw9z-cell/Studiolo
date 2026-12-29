// API tests for POST /api/fs/send { path, to }: a copy of my file lands in the other person's
// /Downloads under a free name, they are notified and their open tabs hear fs.changed; errors are
// plain sentences and nobody else sees anything. Starts the real server with a fresh DATA_DIR.
// The port is 18105 (os-backend-4); set FS_SEND_TEST_PORT to use another one.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer, client, openEvents, ROOT } from './lib/harness.mjs';

// Every account starts with the apps' sample files; the quota leaves 1 MB above them so a full
// recipient can be tested. The server inherits this environment.
function treeBytes(dir) {
  let n = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    n += e.isDirectory() ? treeBytes(p) : e.isFile() ? fs.statSync(p).size : 0;
  }
  return n;
}
const SEED_BYTES = fs.readdirSync(path.join(ROOT, 'web', 'apps')).reduce((n, app) => {
  const d = path.join(ROOT, 'web', 'apps', app, 'seed', 'files');
  return fs.existsSync(d) ? n + treeBytes(d) : n;
}, 0);
process.env.STUDIOLO_QUOTA_BYTES = String(SEED_BYTES + 1024 * 1024);

const server = createServer(Number(process.env.FS_SEND_TEST_PORT || 18105), 'studiolo-fs-send-');
const ana = client(server.base);
const ben = client(server.base);
const eve = client(server.base);
let benLive = null;
const q = encodeURIComponent;
const PLAN = Buffer.from('Shelves for the library: 40 florins.\nÀ bientôt.\n');

before(async () => {
  await server.start();
  await ana.register('ana', 'Ana Rossi');
  await ben.register('ben', 'Ben Medici');
  await eve.register('eve', 'Eve Outsider');
  benLive = await openEvents(server.base, ben);
  assert.equal((await ana.req('PUT', `/api/fs/write?path=${q('/Documents/Plan.txt')}`, PLAN)).status, 200);
});

after(async () => {
  benLive?.close();
  await server.stop();
  server.remove();
});

const plain = (r) => {
  assert.equal(typeof r.data.error, 'string', JSON.stringify(r.data));
  assert.match(r.data.error, /^[A-Z“"].*[.!?]$/, r.data.error);
};

test('a sent file lands in their Downloads, unchanged, and mine stays where it was', async () => {
  const changed = benLive.wait('fs.changed', (d) => d.paths?.includes('/Downloads/Plan.txt'));
  const r = await ana.post('/api/fs/send', { path: '/Documents/Plan.txt', to: 'ben' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(r.data, { to: { id: ben.id, username: 'ben', displayName: 'Ben Medici' }, size: PLAN.length }, 'nothing about their files comes back');
  const theirs = await ben.get(`/api/fs/read?path=${q('/Downloads/Plan.txt')}`);
  assert.equal(theirs.status, 200);
  assert.ok(theirs.buf.equals(PLAN), 'same bytes');
  assert.ok((await ana.get(`/api/fs/read?path=${q('/Documents/Plan.txt')}`)).buf.equals(PLAN), 'my file is untouched');
  assert.equal((await ana.get(`/api/fs/stat?path=${q('/Downloads/Plan.txt')}`)).status, 404, 'the copy is not in my own Downloads');
  const ev = await changed;
  assert.equal(ev.data.op, 'write');
});

test('they are notified by name, and the notification opens the file in Cabinet', async () => {
  const items = (await ben.get('/api/notifications')).data.items;
  const n = items.find((x) => x.title === 'Ana Rossi sent you Plan.txt');
  assert.ok(n, JSON.stringify(items.map((x) => x.title)));
  assert.equal(n.app, 'cabinet');
  assert.deepEqual(n.action, { app: 'cabinet', args: { path: '/Downloads/Plan.txt' } });
  assert.match(n.body, /Downloads/);
  assert.ok(!(await ana.get('/api/notifications')).data.items.some((x) => /sent you/.test(x.title)), 'the sender is not notified');
  assert.ok(!(await eve.get('/api/notifications')).data.items.some((x) => /sent you/.test(x.title)), 'nobody else is notified');
});

test('sending again never overwrites: the next copy gets a free name', async () => {
  await ben.req('PUT', `/api/fs/write?path=${q('/Downloads/Plan.txt')}&overwrite=1`, 'Ben edited his copy');
  const r = await ana.post('/api/fs/send', { path: '/Documents/Plan.txt', to: 'ben' });
  assert.equal(r.status, 200);
  assert.equal(r.data.name, undefined, 'the sender does not learn which names were taken');
  assert.equal((await ben.get(`/api/fs/read?path=${q('/Downloads/Plan.txt')}`)).buf.toString(), 'Ben edited his copy');
  assert.ok((await ben.get(`/api/fs/read?path=${q('/Downloads/Plan (2).txt')}`)).buf.equals(PLAN));
  assert.equal((await ana.post('/api/fs/send', { path: '/Documents/Plan.txt', to: 'ben' })).status, 200);
  assert.ok((await ben.get(`/api/fs/read?path=${q('/Downloads/Plan (3).txt')}`)).buf.equals(PLAN));
  const items = (await ben.get('/api/notifications')).data.items;
  assert.ok(items.some((x) => x.action?.args?.path === '/Downloads/Plan (3).txt'));
});

test('the recipient can be given by user id, and a missing Downloads folder is made again', async () => {
  await ben.post('/api/fs/trash', { path: '/Downloads' });
  const r = await ana.post('/api/fs/send', { path: '/Documents/Plan.txt', to: ben.id });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok((await ben.get(`/api/fs/read?path=${q('/Downloads/Plan.txt')}`)).buf.equals(PLAN));
});

test('if their Downloads is a file, the send fails in words about them and changes nothing', async () => {
  await eve.post('/api/fs/trash', { path: '/Downloads' });
  assert.equal((await eve.req('PUT', `/api/fs/write?path=${q('/Downloads')}`, 'not a folder')).status, 200);
  const r = await ana.post('/api/fs/send', { path: '/Documents/Plan.txt', to: 'eve' });
  assert.equal(r.status, 409);
  assert.equal(r.data.code, 'undeliverable');
  assert.equal(r.data.error, 'Eve Outsider cannot receive this file right now.');
  assert.equal((await eve.get(`/api/fs/read?path=${q('/Downloads')}`)).buf.toString(), 'not a folder');
  assert.ok(!(await eve.get('/api/notifications')).data.items.some((x) => /sent you/.test(x.title)));
});

test('mistakes get plain answers and change nothing', async () => {
  const cases = [
    [{ path: '/Documents/Plan.txt', to: 'nobody-here' }, 404, 'no_user'],
    [{ path: '/Documents/Plan.txt', to: 'ana' }, 400, 'self'],
    [{ path: '/Documents/Plan.txt', to: '' }, 400, 'bad_recipient'],
    [{ path: '/Documents/Plan.txt', to: ['ben'] }, 400, 'bad_recipient'],
    [{ path: '/Documents/Plan.txt' }, 400, 'bad_recipient'],
    [{ path: '/Documents', to: 'ben' }, 400, 'is_dir'],
    [{ path: '/Documents/Missing.txt', to: 'ben' }, 404, null],
    [{ path: '/../etc/passwd', to: 'ben' }, 400, null],
  ];
  const before = (await ben.get(`/api/fs/list?path=${q('/Downloads')}`)).data.entries.map((e) => e.name);
  for (const [b, status, code] of cases) {
    const r = await ana.post('/api/fs/send', b);
    assert.equal(r.status, status, JSON.stringify(b));
    if (code) assert.equal(r.data.code, code, JSON.stringify(b));
    plain(r);
  }
  assert.deepEqual((await ben.get(`/api/fs/list?path=${q('/Downloads')}`)).data.entries.map((e) => e.name), before);
  assert.equal((await ana.req('POST', '/api/fs/send', '[1]', { 'Content-Type': 'application/json' })).status, 400);
});

test('a send that does not fit fails, writes nothing, and tells the recipient', async () => {
  const big = Buffer.alloc(700 * 1024, 3);
  assert.equal((await ana.req('PUT', `/api/fs/write?path=${q('/Documents/Big.bin')}`, big)).status, 200);
  assert.equal((await ana.post('/api/fs/send', { path: '/Documents/Big.bin', to: 'ben' })).status, 200);
  await ben.post('/api/fs/trash', { path: '/Downloads' }); // the trash still counts against his quota
  const r = await ana.post('/api/fs/send', { path: '/Documents/Big.bin', to: 'ben' });
  assert.equal(r.status, 413);
  assert.equal(r.data.code, 'quota');
  assert.equal(r.data.error, 'Ben Medici has no room left for this file.');
  assert.equal((await ben.get(`/api/fs/stat?path=${q('/Downloads')}`)).status, 404, 'a failed send does not make his Downloads again');
  const n = (await ben.get('/api/notifications')).data.items.find((x) => x.title === 'Ana Rossi tried to send you Big.bin');
  assert.ok(n, 'the recipient hears about it, so free space cannot be probed quietly');
  assert.equal(n.level, 'warning');
});

test('sending needs a signed-in sender, and only my own files can be sent', async () => {
  const stranger = client(server.base);
  assert.equal((await stranger.post('/api/fs/send', { path: '/Documents/Plan.txt', to: 'ben' })).status, 401);
  // Eve cannot send Ana's file: paths are always her own, and she has no Plan.txt.
  const r = await eve.post('/api/fs/send', { path: '/Documents/Plan.txt', to: 'ben' });
  assert.equal(r.status, 404);
  plain(r);
  assert.match(server.log(), /listening|ready|http/i);
  assert.doesNotMatch(server.log(), /\[api\]/, `server logged an unexpected error:\n${server.log()}`);
});
