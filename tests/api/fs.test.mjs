// API tests for the files API (/api/fs): every endpoint, the safety rules and two-user isolation.
// Starts the real server with a fresh DATA_DIR. Run: node --test tests/api/
// The port is 18102 (os-backend-1); set FS_TEST_PORT to use another one.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = Number(process.env.FS_TEST_PORT || 18102);
const BASE = `http://127.0.0.1:${PORT}`;
// Every new account gets the apps' sample files (web/apps/*/seed/files: books, pictures, music);
// the quota leaves 3 MB on top of them, small enough that the limit can be tested.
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
const QUOTA = SEED_BYTES + 3 * 1024 * 1024;
const SEEDED = ['Desk', 'Documents', 'Downloads', 'Library', 'Music', 'Notes', 'Pictures'];
const q = encodeURIComponent;

let server;
let dataDir;
let serverLog = '';
const U = {};

async function call(user, method, url, { json, body, headers = {} } = {}) {
  const h = { ...headers };
  if (user) h.cookie = user.cookie;
  if (!['GET', 'HEAD'].includes(method) && !('x-requested-with' in h)) h['x-requested-with'] = 'studiolo';
  let payload = body;
  if (json !== undefined) {
    h['content-type'] = 'application/json';
    payload = JSON.stringify(json);
  }
  const res = await fetch(BASE + url, { method, headers: h, body: payload });
  const type = res.headers.get('content-type') || '';
  const buf = Buffer.from(await res.arrayBuffer());
  let data = buf;
  if (type.startsWith('application/json') && buf.length) data = JSON.parse(buf.toString('utf8'));
  return { status: res.status, headers: res.headers, data, text: buf.toString('utf8') };
}
const get = (u, url, opts) => call(u, 'GET', url, opts);
const post = (u, url, json) => call(u, 'POST', url, { json });
const del = (u, url) => call(u, 'DELETE', url);
const list = (u, p) => get(u, `/api/fs/list?path=${q(p)}`);
const stat = (u, p) => get(u, `/api/fs/stat?path=${q(p)}`);
const read = (u, p, extra = '', headers) => get(u, `/api/fs/read?path=${q(p)}${extra}`, { headers });
const write = (u, p, content, extra = '') => call(u, 'PUT', `/api/fs/write?path=${q(p)}${extra}`, { body: content });
const mkdir = (u, p, parents) => post(u, '/api/fs/mkdir', { path: p, parents });
const names = (r) => r.data.entries.map((e) => e.name);

function plainSentence(r) {
  assert.equal(typeof r.data.error, 'string', `expected an error message, got ${r.text}`);
  assert.match(r.data.error, /^["A-Z].*[.!?)]$/s, `not a plain sentence: ${r.data.error}`);
  assert.doesNotMatch(r.data.error, /\bat .*\.js:\d+|Error:|ENOENT|EEXIST|undefined/, `leaks internals: ${r.data.error}`);
}

async function register(username) {
  const res = await fetch(`${BASE}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-requested-with': 'studiolo' },
    body: JSON.stringify({ username, password: 'secret-pass', displayName: username }),
  });
  assert.equal(res.status, 200, `register ${username}`);
  const { user } = await res.json();
  const cookie = res.headers.get('set-cookie').split(';')[0];
  return { ...user, cookie, root: path.join(dataDir, 'users', user.id, 'files') };
}

async function login(username, password) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-requested-with': 'studiolo' },
    body: JSON.stringify({ username, password }),
  });
  assert.equal(res.status, 200, `login ${username}`);
  const { user } = await res.json();
  return { ...user, cookie: res.headers.get('set-cookie').split(';')[0] };
}

/** Opens the user's event stream, runs `action`, and returns the first fs.changed payload. */
async function eventDuring(user, action) {
  const ctrl = new AbortController();
  const res = await fetch(`${BASE}/api/events`, { headers: { cookie: user.cookie }, signal: ctrl.signal });
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  const readFor = async (re, ms) => {
    const until = Date.now() + ms;
    while (Date.now() < until) {
      const m = re.exec(buf);
      if (m) return m;
      const chunk = await Promise.race([reader.read(), new Promise((r) => setTimeout(() => r(null), until - Date.now()))]);
      if (!chunk || chunk.done) break;
      buf += dec.decode(chunk.value);
    }
    return re.exec(buf);
  };
  try {
    assert.ok(await readFor(/event: hello/, 3000), 'event stream says hello');
    await action();
    const m = await readFor(/event: fs\.changed\ndata: (.*)\n/, 3000);
    assert.ok(m, 'an fs.changed event arrived');
    return JSON.parse(m[1]);
  } finally {
    ctrl.abort();
  }
}

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'studiolo-fs-test-'));
  server = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: dataDir, STUDIOLO_QUOTA_BYTES: String(QUOTA) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', (d) => (serverLog += d));
  server.stderr.on('data', (d) => (serverLog += d));
  const until = Date.now() + 10000;
  for (;;) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) break;
    } catch {
      /* not up yet */
    }
    if (Date.now() > until) throw new Error(`server did not start:\n${serverLog}`);
    await new Promise((r) => setTimeout(r, 100));
  }
  U.alice = await register('alice');
  U.bob = await register('bob');
  U.carol = await register('carol');
});

after(() => {
  server?.kill();
  if (dataDir) fs.rmSync(dataDir, { recursive: true, force: true });
  assert.doesNotMatch(serverLog, /\[api\]/, `server logged an unexpected error:\n${serverLog}`);
});

test('new accounts and the demo account are seeded', async () => {
  for (const u of [U.alice, await login('demo', 'demo')]) {
    const r = await list(u, '/');
    assert.equal(r.status, 200);
    assert.equal(r.data.path, '/');
    assert.deepEqual(names(r), SEEDED);
    for (const e of r.data.entries) {
      assert.equal(e.type, 'dir');
      assert.equal(e.path, `/${e.name}`);
      for (const k of ['size', 'mtime', 'ctime']) assert.equal(typeof e[k], 'number');
      assert.equal(e.starred, false);
      assert.deepEqual(e.tags, []);
    }
  }
  const docs = await list(U.alice, '/Documents');
  assert.ok(names(docs).includes('Welcome to Studiolo.md'), 'welcome note is seeded');
  const welcome = await read(U.alice, '/Documents/Welcome to Studiolo.md');
  assert.equal(welcome.status, 200);
  assert.match(welcome.text, /^# Welcome to Studiolo/);
  const pics = await list(U.alice, '/Pictures');
  assert.ok(pics.data.entries.length >= 1);
  assert.ok(pics.data.entries.some((e) => e.mime === 'image/svg+xml'));
});

test('write, read, stat and the write rules', async () => {
  const a = U.alice;
  const w = await write(a, '/Desk/letter.txt', 'Dear Ana,\nhello.');
  assert.equal(w.status, 200);
  assert.equal(w.data.name, 'letter.txt');
  assert.equal(w.data.path, '/Desk/letter.txt');
  assert.equal(w.data.type, 'file');
  assert.equal(w.data.size, 16);
  assert.equal(w.data.mime, 'text/plain');

  const r = await read(a, '/Desk/letter.txt');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'text/plain; charset=utf-8');
  assert.equal(r.text, 'Dear Ana,\nhello.');

  const s = await stat(a, '/Desk/letter.txt');
  assert.equal(s.status, 200);
  assert.equal(s.data.size, 16);
  assert.equal((await stat(a, '/Desk/missing.txt')).status, 404);
  plainSentence(await stat(a, '/Desk/missing.txt'));
  assert.equal((await read(a, '/Desk/missing.txt')).status, 404);

  // Never replace without overwrite=1.
  const again = await write(a, '/Desk/letter.txt', 'other');
  assert.equal(again.status, 409);
  assert.equal(again.data.code, 'exists');
  plainSentence(again);
  const over = await write(a, '/Desk/letter.txt', 'Version 2', '&overwrite=1');
  assert.equal(over.status, 200);
  assert.equal((await read(a, '/Desk/letter.txt')).text, 'Version 2');

  // ifMtime: matching time replaces, a stale time is a conflict.
  const m1 = over.data.mtime;
  const v3 = await write(a, '/Desk/letter.txt', 'Version 3', `&ifMtime=${m1}`);
  assert.equal(v3.status, 200);
  assert.ok(v3.data.mtime > m1, 'mtime moves forward on every save');
  const stale = await write(a, '/Desk/letter.txt', 'Lost update', `&overwrite=1&ifMtime=${m1}`);
  assert.equal(stale.status, 409);
  assert.equal(stale.data.code, 'conflict');
  plainSentence(stale);
  assert.equal((await read(a, '/Desk/letter.txt')).text, 'Version 3');

  // Parent must exist; a folder cannot be replaced by a file.
  const orphan = await write(a, '/Nowhere/x.txt', 'x');
  assert.equal(orphan.status, 409);
  assert.equal(orphan.data.code, 'no_parent');
  plainSentence(orphan);
  assert.equal((await write(a, '/Desk', 'x', '&overwrite=1')).status, 409);
  assert.equal((await write(a, '/', 'x')).status, 400);

  // Empty files and binary bytes survive unchanged.
  assert.equal((await write(a, '/Desk/empty.txt', '')).data.size, 0);
  assert.equal((await read(a, '/Desk/empty.txt')).text, '');
  const bytes = Buffer.from([0, 1, 2, 250, 251, 252, 253, 254, 255]);
  await write(a, '/Desk/blob.bin', bytes);
  assert.deepEqual((await read(a, '/Desk/blob.bin')).data, bytes);

  // Reading a folder is refused politely.
  const dirRead = await read(a, '/Desk');
  assert.equal(dirRead.status, 400);
  plainSentence(dirRead);
});

test('read sends the right Content-Type, downloads and byte ranges', async () => {
  const a = U.alice;
  await write(a, '/Desk/pic.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  await write(a, '/Desk/song.mp3', 'ID3fake');
  await write(a, '/Desk/data.unknownext', 'x');
  await write(a, '/Desk/notes.md', '# Notes');
  const cases = [
    ['/Desk/pic.png', 'image/png'],
    ['/Desk/song.mp3', 'audio/mpeg'],
    ['/Desk/data.unknownext', 'application/octet-stream'],
    ['/Desk/notes.md', 'text/markdown; charset=utf-8'],
    ['/Pictures/Intarsia.svg', 'image/svg+xml'],
  ];
  for (const [p, type] of cases) {
    const r = await read(a, p);
    assert.equal(r.status, 200, p);
    assert.equal(r.headers.get('content-type'), type, p);
    assert.equal(r.headers.get('accept-ranges'), 'bytes');
    assert.equal(r.headers.get('content-disposition'), null);
  }
  // SVG and HTML open in a sandbox so a planted script cannot run as Studiolo.
  assert.match((await read(a, '/Pictures/Intarsia.svg')).headers.get('content-security-policy'), /sandbox/);

  const dl = await read(a, '/Desk/notes.md', '&download=1');
  assert.match(dl.headers.get('content-disposition'), /^attachment; filename="notes.md"/);

  await write(a, '/Music/take.wav', 'abcdefghij');
  const mid = await read(a, '/Music/take.wav', '', { range: 'bytes=2-5' });
  assert.equal(mid.status, 206);
  assert.equal(mid.text, 'cdef');
  assert.equal(mid.headers.get('content-range'), 'bytes 2-5/10');
  assert.equal(mid.headers.get('content-length'), '4');
  assert.equal((await read(a, '/Music/take.wav', '', { range: 'bytes=7-' })).text, 'hij');
  assert.equal((await read(a, '/Music/take.wav', '', { range: 'bytes=-2' })).text, 'ij');
  const bad = await read(a, '/Music/take.wav', '', { range: 'bytes=50-60' });
  assert.equal(bad.status, 416);
  assert.equal(bad.headers.get('content-range'), 'bytes */10');

  // Thumbnails stream the picture itself and refuse other files.
  const thumb = await get(a, `/api/fs/thumb?path=${q('/Desk/pic.png')}&size=256`);
  assert.equal(thumb.status, 200);
  assert.equal(thumb.headers.get('content-type'), 'image/png');
  assert.equal((await get(a, `/api/fs/thumb?path=${q('/Desk/notes.md')}`)).status, 415);
});

test('list sorts folders first, then by name', async () => {
  const a = U.alice;
  await mkdir(a, '/Desk/sort');
  for (const f of ['b.txt', 'a.txt', 'file10.txt', 'file2.txt']) await write(a, `/Desk/sort/${f}`, f);
  for (const d of ['z folder', 'A folder']) await mkdir(a, `/Desk/sort/${d}`);
  const r = await list(a, '/Desk/sort');
  assert.equal(r.data.path, '/Desk/sort');
  assert.deepEqual(names(r), ['A folder', 'z folder', 'a.txt', 'b.txt', 'file2.txt', 'file10.txt']);
  assert.equal((await list(a, '/Desk/sort/a.txt')).status, 400);
  assert.equal((await list(a, '/Desk/nothing')).status, 404);
  // Equivalent spellings of a path reach the same folder.
  assert.deepEqual(names(await list(a, 'Desk//sort/')), names(r));
});

test('mkdir', async () => {
  const a = U.alice;
  const r = await mkdir(a, '/Desk/Projects');
  assert.equal(r.status, 200);
  assert.equal(r.data.type, 'dir');
  assert.equal(r.data.path, '/Desk/Projects');
  const dup = await mkdir(a, '/Desk/Projects');
  assert.equal(dup.status, 409);
  assert.equal(dup.data.code, 'exists');
  assert.equal((await mkdir(a, '/No/Such/Place')).status, 409);
  const deep = await mkdir(a, '/Desk/a/b/c', true);
  assert.equal(deep.status, 200);
  assert.equal((await stat(a, '/Desk/a/b')).data.type, 'dir');
});

test('move and rename, with stars and tags following', async () => {
  const a = U.alice;
  await write(a, '/Desk/draft.txt', 'draft');
  await post(a, '/api/fs/meta', { path: '/Desk/draft.txt', starred: true, tags: ['work'] });
  const ren = await post(a, '/api/fs/move', { from: '/Desk/draft.txt', to: '/Desk/final.txt' });
  assert.equal(ren.status, 200);
  assert.equal(ren.data.path, '/Desk/final.txt');
  assert.equal(ren.data.starred, true);
  assert.deepEqual(ren.data.tags, ['work']);
  assert.equal((await stat(a, '/Desk/draft.txt')).status, 404);

  await mkdir(a, '/Desk/Box');
  await write(a, '/Desk/Box/inner.txt', 'inner');
  await post(a, '/api/fs/meta', { path: '/Desk/Box/inner.txt', starred: true });
  const mv = await post(a, '/api/fs/move', { from: '/Desk/Box', to: '/Documents/Box' });
  assert.equal(mv.status, 200);
  assert.equal((await read(a, '/Documents/Box/inner.txt')).text, 'inner');
  assert.equal((await stat(a, '/Documents/Box/inner.txt')).data.starred, true);
  const starredPaths = (await get(a, '/api/fs/starred')).data.entries.map((e) => e.path);
  assert.ok(starredPaths.includes('/Documents/Box/inner.txt'));
  assert.ok(!starredPaths.includes('/Desk/Box/inner.txt'));

  await write(a, '/Desk/taken.txt', 'taken');
  const clash = await post(a, '/api/fs/move', { from: '/Desk/final.txt', to: '/Desk/taken.txt' });
  assert.equal(clash.status, 409);
  assert.equal(clash.data.code, 'exists');
  assert.equal((await read(a, '/Desk/taken.txt')).text, 'taken');

  const into = await post(a, '/api/fs/move', { from: '/Documents/Box', to: '/Documents/Box/Sub' });
  assert.equal(into.status, 400);
  assert.equal(into.data.code, 'into_itself');
  plainSentence(into);
  assert.equal((await post(a, '/api/fs/move', { from: '/Desk/ghost', to: '/Desk/ghost2' })).status, 404);
  assert.equal((await post(a, '/api/fs/move', { from: '/', to: '/Desk/root' })).status, 400);
  assert.equal((await post(a, '/api/fs/move', { from: '/Desk/final.txt', to: '/Missing/final.txt' })).status, 409);
});

test('copy files and folders', async () => {
  const a = U.alice;
  await mkdir(a, '/Desk/Album');
  await mkdir(a, '/Desk/Album/Side B');
  await write(a, '/Desk/Album/one.txt', 'one');
  await write(a, '/Desk/Album/Side B/two.txt', 'two');
  const cf = await post(a, '/api/fs/copy', { from: '/Desk/Album/one.txt', to: '/Desk/one copy.txt' });
  assert.equal(cf.status, 200);
  assert.equal((await read(a, '/Desk/one copy.txt')).text, 'one');
  const cd = await post(a, '/api/fs/copy', { from: '/Desk/Album', to: '/Documents/Album' });
  assert.equal(cd.status, 200);
  assert.equal(cd.data.type, 'dir');
  assert.equal((await read(a, '/Documents/Album/Side B/two.txt')).text, 'two');
  assert.equal((await read(a, '/Desk/Album/Side B/two.txt')).text, 'two', 'the original stays');
  const into = await post(a, '/api/fs/copy', { from: '/Desk/Album', to: '/Desk/Album/Again' });
  assert.equal(into.status, 400);
  assert.equal(into.data.code, 'into_itself');
  const clash = await post(a, '/api/fs/copy', { from: '/Desk/Album', to: '/Documents/Album' });
  assert.equal(clash.status, 409);
  assert.equal(clash.data.code, 'exists');
});

test('trash, restore, delete forever and empty', async () => {
  const a = U.alice;
  await mkdir(a, '/Desk/Old');
  await write(a, '/Desk/Old/keep.md', 'keep me');
  await post(a, '/api/fs/meta', { path: '/Desk/Old/keep.md', starred: true, tags: ['old'] });

  const t = await post(a, '/api/fs/trash', { path: '/Desk/Old' });
  assert.equal(t.status, 200);
  assert.equal(t.data.originalPath, '/Desk/Old');
  assert.equal(t.data.type, 'dir');
  assert.equal(t.data.size, 7);
  assert.ok(!names(await list(a, '/Desk')).includes('Old'));
  assert.ok(!(await get(a, '/api/fs/starred')).data.entries.some((e) => e.path.startsWith('/Desk/Old')));

  const tl = await get(a, '/api/fs/trash');
  assert.equal(tl.status, 200);
  const item = tl.data.items.find((i) => i.id === t.data.id);
  assert.deepEqual(Object.keys(item).sort(), ['deletedAt', 'id', 'name', 'originalPath', 'size', 'type']);
  assert.equal(item.name, 'Old');
  assert.ok(Math.abs(item.deletedAt - Date.now()) < 60_000);

  const back = await post(a, '/api/fs/restore', { id: t.data.id });
  assert.equal(back.status, 200);
  assert.equal(back.data.path, '/Desk/Old');
  const kept = await stat(a, '/Desk/Old/keep.md');
  assert.equal(kept.data.starred, true, 'stars come back with the file');
  assert.deepEqual(kept.data.tags, ['old']);
  assert.ok(!(await get(a, '/api/fs/trash')).data.items.some((i) => i.id === t.data.id));

  // Name taken: " (restored)" goes before the extension.
  const t2 = await post(a, '/api/fs/trash', { path: '/Desk/Old/keep.md' });
  await write(a, '/Desk/Old/keep.md', 'a new one');
  const r2 = await post(a, '/api/fs/restore', { id: t2.data.id });
  assert.equal(r2.data.path, '/Desk/Old/keep (restored).md');
  assert.equal((await read(a, '/Desk/Old/keep (restored).md')).text, 'keep me');
  assert.equal((await read(a, '/Desk/Old/keep.md')).text, 'a new one');

  // Missing parents are made again.
  await mkdir(a, '/Desk/Gone/Deeper', true);
  await write(a, '/Desk/Gone/Deeper/x.txt', 'x');
  const tx = await post(a, '/api/fs/trash', { path: '/Desk/Gone/Deeper/x.txt' });
  const tg = await post(a, '/api/fs/trash', { path: '/Desk/Gone' });
  assert.equal((await del(a, `/api/fs/trash/${tg.data.id}`)).status, 200);
  const rx = await post(a, '/api/fs/restore', { id: tx.data.id });
  assert.equal(rx.status, 200);
  assert.equal(rx.data.path, '/Desk/Gone/Deeper/x.txt');
  assert.equal((await read(a, '/Desk/Gone/Deeper/x.txt')).text, 'x');

  // Delete one forever, then empty the whole trash.
  const t3 = await post(a, '/api/fs/trash', { path: '/Desk/Old/keep (restored).md' });
  const t4 = await post(a, '/api/fs/trash', { path: '/Desk/Gone' });
  const gone = await del(a, `/api/fs/trash/${t3.data.id}`);
  assert.equal(gone.status, 200);
  assert.ok(!(await get(a, '/api/fs/trash')).data.items.some((i) => i.id === t3.data.id));
  assert.equal((await post(a, '/api/fs/restore', { id: t3.data.id })).status, 404);
  assert.equal((await del(a, `/api/fs/trash/${t3.data.id}`)).status, 404);
  assert.equal((await del(a, '/api/fs/trash/..')).status, 404);
  for (const id of ['constructor', 'toString', 'hasownproperty']) {
    assert.equal((await del(a, `/api/fs/trash/${id}`)).status, 404, id);
    assert.equal((await post(a, '/api/fs/restore', { id })).status, 404, id);
  }
  assert.equal((await post(a, '/api/fs/restore', {})).status, 404);
  assert.ok((await get(a, '/api/fs/trash')).data.items.some((i) => i.id === t4.data.id));
  const emptied = await del(a, '/api/fs/trash');
  assert.equal(emptied.status, 200);
  assert.deepEqual((await get(a, '/api/fs/trash')).data.items, []);
  // A long name that is taken still comes back, shortened to fit 255 bytes.
  const long = `/Desk/a.${'x'.repeat(250)}`;
  await write(a, long, 'first');
  const tl1 = await post(a, '/api/fs/trash', { path: long });
  await write(a, long, 'second');
  const rl = await post(a, '/api/fs/restore', { id: tl1.data.id });
  assert.equal(rl.status, 200);
  assert.ok(Buffer.byteLength(rl.data.path.split('/').pop()) <= 255);
  assert.match(rl.data.path, / \(restored\)/);
  assert.equal((await read(a, rl.data.path)).text, 'first');
  // A failed restore leaves no new folders behind.
  await mkdir(a, '/Desk/Blocked/Inner', true);
  await write(a, '/Desk/Blocked/Inner/f.txt', 'f');
  const tb = await post(a, '/api/fs/trash', { path: '/Desk/Blocked/Inner/f.txt' });
  await post(a, '/api/fs/trash', { path: '/Desk/Blocked' });
  await write(a, '/Desk/Blocked', 'now a file');
  const blocked = await post(a, '/api/fs/restore', { id: tb.data.id });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.data.code, 'blocked');
  plainSentence(blocked);
  assert.equal((await stat(a, '/Desk/Blocked')).data.type, 'file');
  assert.equal((await post(a, '/api/fs/trash', { path: '/' })).status, 400);
  assert.equal((await post(a, '/api/fs/trash', { path: '/Desk/never-was' })).status, 404);
});

test('search by name and by content, case-insensitive, with a snippet', async () => {
  const a = U.alice;
  await mkdir(a, '/Notes/Garden');
  await write(a, '/Notes/Garden/Tomatoes.md', 'Plant the seedlings in May.\nWater them every MORNING before the heat.');
  await write(a, '/Notes/shopping.txt', 'bread, milk, tomato sauce');
  await write(a, '/Desk/morning.png', Buffer.from([1, 2, 3]));
  await write(a, '/Desk/big.txt', `${'x'.repeat(1024 * 1024 + 10)} morning`);

  const byName = await get(a, `/api/fs/search?q=${q('TOMATO')}`);
  assert.equal(byName.status, 200);
  const hit = byName.data.entries.find((e) => e.path === '/Notes/Garden/Tomatoes.md');
  assert.ok(hit, 'name match');
  assert.equal(hit.match, 'name');
  const sauce = byName.data.entries.find((e) => e.path === '/Notes/shopping.txt');
  assert.equal(sauce.match, 'content');
  assert.match(sauce.snippet, /tomato sauce/);

  const byText = await get(a, `/api/fs/search?q=morning&path=${q('/Notes')}`);
  const tom = byText.data.entries.find((e) => e.path === '/Notes/Garden/Tomatoes.md');
  assert.ok(tom, 'content match');
  assert.equal(tom.match, 'content');
  assert.match(tom.snippet, /every MORNING before/);
  assert.ok(tom.snippet.length < 200);
  assert.ok(byText.data.entries.every((e) => e.path.startsWith('/Notes/')), 'only inside the given folder');

  const all = await get(a, '/api/fs/search?q=morning');
  const paths = all.data.entries.map((e) => e.path);
  assert.ok(paths.includes('/Desk/morning.png'), 'names of any file match');
  assert.ok(!paths.includes('/Desk/big.txt'), 'files over 1 MB are not read');
  assert.ok(all.data.entries.findIndex((e) => e.match === 'content') > all.data.entries.findIndex((e) => e.match === 'name'));

  const folder = await get(a, '/api/fs/search?q=garden');
  assert.ok(folder.data.entries.some((e) => e.path === '/Notes/Garden' && e.type === 'dir'), 'folders match by name');
  const empty = await get(a, '/api/fs/search?q=');
  assert.equal(empty.status, 400);
  plainSentence(empty);
  assert.deepEqual((await get(a, '/api/fs/search?q=zzzqqq-nothing')).data.entries, []);
});

test('search looks only at the readable words of Studiolo documents and builds the snippet from them', async () => {
  const a = await register('dora'); // her own account, so these files do not change other tests' results
  const dir = '/Desk/Formats';
  await mkdir(a, dir);
  const folio = {
    version: 1,
    html: '<h1>Orchard notes</h1><p>The <b>quince</b> trees&nbsp;need pruning &amp; feeding.</p><p><strong>March</strong> is best.</p>',
    page: { size: 'a4' },
    updatedAt: 1,
  };
  const abacus = {
    app: 'abacus',
    version: 1,
    active: 0,
    sheets: [{ name: 'Sheet1', cells: { B2: { v: '412', fmt: 'currency' }, A2: { v: 'Lantern oil', b: true }, A1: { v: 'Costs', color: 'lapis' } }, charts: [] }],
  };
  const tavola = {
    type: 'tavola',
    version: 1,
    items: [{ id: 'n1', type: 'note', x: 600, y: 250, w: 330, h: 58, text: 'Budget: 1,200 florins, half for the woodwork.', style: { stroke: 'murex' } }],
    connectors: [{ id: 'c1', type: 'arrow', a: { id: 'n1' }, b: { id: 'n2' }, label: 'two days', style: { stroke: 'ink' } }],
  };
  const deck = {
    type: 'proscenio.deck',
    version: 1,
    theme: 'intarsia',
    slides: [{ id: 's1', layout: 'title-text', blocks: { title: { html: 'Cabinets of <i>wonder</i>' }, body: '<ul><li>Shells</li><li>Coins</li></ul>' }, images: [{ path: '/Pictures/tusk.png' }], notes: 'Mention the narwhal.' }],
  };
  const mono = { format: 'monochord', version: 1, name: 'Pavane for a lute', tempo: 96, mode: 'dorian', voices: [{ name: 'Viol' }], song: ['A'] };
  await write(a, `${dir}/f1.folio`, JSON.stringify(folio));
  await write(a, `${dir}/a1.abacus`, JSON.stringify(abacus));
  await write(a, `${dir}/t1.tavola`, JSON.stringify(tavola, null, 1));
  await write(a, `${dir}/d1.deck`, JSON.stringify(deck, null, 1));
  await write(a, `${dir}/m1.mono`, JSON.stringify(mono, null, 1));
  await write(a, `${dir}/raw.json`, '{"version": 3, "stroke": "murex"}');
  await write(a, `${dir}/broken.folio`, 'quince jelly: boil the fruit');

  const hits = async (word) => {
    const r = await get(a, `/api/fs/search?q=${q(word)}&path=${q(dir)}`);
    assert.equal(r.status, 200);
    return Object.fromEntries(r.data.entries.map((e) => [e.path.slice(dir.length + 1), e]));
  };
  const one = async (word, file) => {
    const h = await hits(word);
    assert.deepEqual(Object.keys(h), [file], `"${word}" finds only ${file}`);
    assert.equal(h[file].match, 'content');
    return h[file].snippet;
  };

  assert.equal(await one('quince trees', 'f1.folio'), 'Orchard notes The quince trees need pruning & feeding. March is best.');
  assert.equal(await one('pruning & feeding', 'f1.folio'), 'Orchard notes The quince trees need pruning & feeding. March is best.');
  assert.equal(await one('lantern', 'a1.abacus'), 'Costs Lantern oil 412', 'cell values, row by row');
  assert.equal(await one('florins, half', 't1.tavola'), 'Budget: 1,200 florins, half for the woodwork. two days', 'item texts and arrow labels');
  assert.equal(await one('two days', 't1.tavola'), '…: 1,200 florins, half for the woodwork. two days');
  assert.equal(await one('wonder', 'd1.deck'), 'Cabinets of wonder Shells Coins Mention the narwhal.', 'slide texts and notes');
  assert.match(await one('narwhal', 'd1.deck'), /Shells Coins Mention the narwhal\.$/);
  assert.equal(await one('pavane', 'm1.mono'), 'Pavane for a lute');
  // The plumbing of those files is not searched...
  for (const word of ['strong', 'lapis', 'currency', 'tusk', 'layout', 'dorian', 'viol', 'intarsia', 'html']) {
    assert.deepEqual(Object.keys(await hits(word)), [], `"${word}" is not readable text`);
  }
  assert.deepEqual(Object.keys(await hits('version')), ['raw.json'], 'plain JSON files are searched as before');
  // ...while plain files, and a document that is not JSON after all, are searched as text, as before.
  assert.equal(await one('murex', 'raw.json'), '{"version": 3, "stroke": "murex"}');
  assert.equal(await one('jelly', 'broken.folio'), 'quince jelly: boil the fruit');

  // Comments, scripts, styles, numeric entities and upper-case tags.
  const odd = { version: 1, html: '<P>Fig<!-- not this -->s &#38; d&#x61;tes</P><style>.medlar{}</style><SCRIPT>var medlar</SCRIPT><p>a &lt;b&gt; c &bogus;</p>' };
  await write(a, `${dir}/odd.folio`, JSON.stringify(odd));
  assert.equal(await one('figs', 'odd.folio'), 'Figs & dates a <b> c &bogus;');
  assert.deepEqual(Object.keys(await hits('medlar')), []);
  // A ">" inside a quoted attribute value does not end the tag; an unquoted "'" is no quote.
  const attrs = { version: 1, html: `<p><a href="https://x.test/?q=a>b">Quinces</a> or <img alt="3 > 2"> pears</p><p data-x=it's>Loquats, it's said</p>` };
  await write(a, `${dir}/attrs.folio`, JSON.stringify(attrs));
  assert.equal(await one('pears', 'attrs.folio'), "Quinces or pears Loquats, it's said");
  // Unclosed tags in a large document cost linear time, not minutes (the server has one thread).
  const hostile = (html) => JSON.stringify({ version: 1, html });
  await write(a, `${dir}/h1.folio`, hostile(`${'<p'.repeat(150_000)} needle`));
  await write(a, `${dir}/h2.folio`, hostile(`needle ${'<!--'.repeat(80_000)}`));
  await write(a, `${dir}/h3.folio`, hostile(`<p>needle</p><script>${'</'.repeat(150_000)}`));
  await write(a, `${dir}/h4.folio`, hostile(`<b>needle</b>${'&#x'.repeat(100_000)}${'&amp'.repeat(100_000)}`));
  await write(a, `${dir}/h5.folio`, hostile(`${"<a b='x>'".repeat(60_000)}<a b=" needle`)); // a quote that never closes
  const started = Date.now();
  assert.deepEqual(Object.keys(await hits('needle')).sort(), ['h1.folio', 'h2.folio', 'h3.folio', 'h4.folio', 'h5.folio']);
  assert.ok(Date.now() - started < 3000, `search took ${Date.now() - started} ms`);

  // The case from the quality report: the sample board's budget note reads as a sentence.
  const plan = fs.readFileSync(path.join(ROOT, 'web/apps/tavola/seed/files/Documents/Plan for a studiolo.tavola'));
  await write(a, `${dir}/plan.tavola`, plan);
  const budget = await hits('1,200 florins');
  assert.deepEqual(Object.keys(budget).sort(), ['plan.tavola', 't1.tavola']);
  assert.match(budget['plan.tavola'].snippet, /Budget: 1,200 florins, half for the woodwork\./);
  assert.doesNotMatch(budget['plan.tavola'].snippet, /["{}]|stroke|"x"/);
  assert.ok(budget['plan.tavola'].snippet.length < 200);
});

test('recent files, newest first, without the trash', async () => {
  const a = U.alice;
  for (const n of ['r1', 'r2', 'r3']) {
    await write(a, `/Desk/${n}.txt`, n);
    await new Promise((r) => setTimeout(r, 15));
  }
  await post(a, '/api/fs/trash', { path: '/Desk/r3.txt' });
  const r = await get(a, '/api/fs/recent?limit=2');
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.entries.map((e) => e.path), ['/Desk/r2.txt', '/Desk/r1.txt']);
  assert.ok(r.data.entries.every((e) => e.type === 'file'));
  assert.ok((await get(a, '/api/fs/recent')).data.entries.length <= 20);
});

test('stars and tags', async () => {
  const a = U.alice;
  await write(a, '/Desk/tagged.txt', 't');
  const m = await post(a, '/api/fs/meta', { path: '/Desk/tagged.txt', starred: true, tags: [' Work ', 'work', 'Ideas'] });
  assert.equal(m.status, 200);
  assert.equal(m.data.starred, true);
  assert.deepEqual(m.data.tags, ['Work', 'Ideas']);
  assert.deepEqual((await list(a, '/Desk')).data.entries.find((e) => e.name === 'tagged.txt').tags, ['Work', 'Ideas']);
  const st = await get(a, '/api/fs/starred');
  assert.ok(st.data.entries.some((e) => e.path === '/Desk/tagged.txt'));
  const nine = await post(a, '/api/fs/meta', { path: '/Desk/tagged.txt', tags: ['1', '2', '3', '4', '5', '6', '7', '8', '9'] });
  assert.equal(nine.status, 400);
  plainSentence(nine);
  assert.equal((await post(a, '/api/fs/meta', { path: '/Desk/tagged.txt', tags: ['x'.repeat(33)] })).status, 400);
  assert.equal((await post(a, '/api/fs/meta', { path: '/Desk/tagged.txt', tags: 'work' })).status, 400);
  const un = await post(a, '/api/fs/meta', { path: '/Desk/tagged.txt', starred: false });
  assert.equal(un.data.starred, false);
  assert.deepEqual(un.data.tags, ['Work', 'Ideas'], 'tags stay when only the star changes');
  assert.ok(!(await get(a, '/api/fs/starred')).data.entries.some((e) => e.path === '/Desk/tagged.txt'));
  assert.equal((await post(a, '/api/fs/meta', { path: '/Desk/nope.txt', starred: true })).status, 404);
});

test('usage, the quota and the 50 MB limit', async () => {
  const c = U.carol;
  const u0 = await get(c, '/api/fs/usage');
  assert.equal(u0.status, 200);
  assert.equal(u0.data.quota, QUOTA);
  assert.ok(u0.data.used >= SEED_BYTES && u0.data.used < SEED_BYTES + 500_000, 'the seeded files are counted');
  const two = Buffer.alloc(2 * 1024 * 1024, 7);
  assert.equal((await write(c, '/Desk/one.bin', two)).status, 200);
  assert.equal((await get(c, '/api/fs/usage')).data.used, u0.data.used + two.length);
  const full = await write(c, '/Desk/two.bin', two);
  assert.equal(full.status, 413);
  assert.equal(full.data.code, 'quota');
  plainSentence(full);
  assert.equal((await stat(c, '/Desk/two.bin')).status, 404, 'nothing half-written is left');
  // The trash still counts; emptying it frees the space.
  await post(c, '/api/fs/trash', { path: '/Desk/one.bin' });
  assert.equal((await write(c, '/Desk/two.bin', two)).status, 413);
  await del(c, '/api/fs/trash');
  assert.equal((await write(c, '/Desk/two.bin', two)).status, 200);
  assert.equal((await post(c, '/api/fs/copy', { from: '/Desk/two.bin', to: '/Desk/three.bin' })).status, 413);

  const huge = await write(c, '/Desk/huge.bin', Buffer.alloc(50 * 1024 * 1024 + 1));
  assert.equal(huge.status, 413);
  assert.equal(huge.data.code, 'too_large');
  plainSentence(huge);
});

test('every change publishes fs.changed to the user', async () => {
  const a = U.alice;
  const ev = await eventDuring(a, () => mkdir(a, '/Desk/Evented'));
  assert.equal(ev.op, 'mkdir');
  assert.deepEqual(ev.paths, ['/Desk/Evented']);
  const mv = await eventDuring(a, () => post(a, '/api/fs/move', { from: '/Desk/Evented', to: '/Desk/Evented 2' }));
  assert.equal(mv.op, 'move');
  assert.deepEqual(mv.paths, ['/Desk/Evented', '/Desk/Evented 2']);
  const wr = await eventDuring(a, () => write(a, '/Desk/Evented 2/w.txt', 'w'));
  assert.equal(wr.op, 'write');
  assert.deepEqual(wr.paths, ['/Desk/Evented 2/w.txt']);
  const tr = await eventDuring(a, () => post(a, '/api/fs/trash', { path: '/Desk/Evented 2' }));
  assert.equal(tr.op, 'trash');
});

test('names and paths that are not allowed', async () => {
  const a = U.alice;
  const bad = ['/Desk/..', '/Desk/.', '/../outside.txt', '/Desk/../../outside.txt', '/Desk/back\\slash.txt',
    '/Desk/nul\u0000.txt', '/Desk/ctrl\u0001.txt', '/Desk/tab\t.txt', '/Desk/del\u007f.txt', `/Desk/${'n'.repeat(256)}`, `/Desk/${'é'.repeat(128)}`];
  for (const p of bad) {
    const w = await write(a, p, 'x');
    assert.equal(w.status, 400, `write ${JSON.stringify(p)}`);
    plainSentence(w);
    assert.equal((await mkdir(a, p)).status, 400, `mkdir ${JSON.stringify(p)}`);
    assert.equal((await post(a, '/api/fs/move', { from: '/Desk/letter.txt', to: p })).status, 400, `move to ${JSON.stringify(p)}`);
    assert.equal((await post(a, '/api/fs/copy', { from: '/Desk/letter.txt', to: p })).status, 400, `copy to ${JSON.stringify(p)}`);
  }
  for (const raw of ['%2e%2e%2fusers', '/Desk/%2e%2e/%2e%2e/%2e%2e/users.json', '..%2F..%2Fusers.json']) {
    assert.equal((await get(a, `/api/fs/read?path=${raw}`)).status, 400, raw);
  }
  // 255 bytes is the most a name can have.
  assert.equal((await write(a, `/Desk/${'n'.repeat(251)}.txt`, 'ok')).status, 200);
  // Nothing was created outside the user's root.
  assert.ok(!fs.existsSync(path.join(dataDir, 'users', a.id, 'outside.txt')));
  assert.ok(!fs.existsSync(path.join(dataDir, 'outside.txt')));
  assert.equal((await post(a, '/api/fs/mkdir', { path: 42 })).status, 400);
  assert.equal((await post(a, '/api/fs/mkdir', {})).status, 400);
});

test('symbolic links on disk are never followed', async () => {
  const a = U.alice;
  fs.symlinkSync(U.bob.root, path.join(a.root, 'Desk', 'bob-link'));
  fs.symlinkSync('/etc/passwd', path.join(a.root, 'Desk', 'passwd'));
  assert.ok(!names(await list(a, '/Desk')).includes('bob-link'), 'links are not listed');
  for (const p of ['/Desk/bob-link', '/Desk/bob-link/Documents/Welcome to Studiolo.md', '/Desk/passwd']) {
    const r = await read(a, p);
    assert.equal(r.status, 403, p);
    plainSentence(r);
  }
  assert.equal((await list(a, '/Desk/bob-link')).status, 403);
  assert.equal((await write(a, '/Desk/bob-link/planted.txt', 'x')).status, 403);
  assert.ok(!fs.existsSync(path.join(U.bob.root, 'planted.txt')));
  assert.equal((await post(a, '/api/fs/move', { from: '/Desk/letter.txt', to: '/Desk/bob-link/letter.txt' })).status, 403);
  assert.equal((await post(a, '/api/fs/copy', { from: '/Desk/bob-link', to: '/Desk/stolen' })).status, 403);
  assert.ok(!(await get(a, '/api/fs/search?q=welcome')).data.entries.some((e) => e.path.startsWith('/Desk/bob-link')));
  fs.unlinkSync(path.join(a.root, 'Desk', 'bob-link'));
  fs.unlinkSync(path.join(a.root, 'Desk', 'passwd'));
});

test('one user never reaches another user\'s files, trash or meta', async () => {
  const { alice: a, bob: b } = U;
  await write(a, '/Documents/secret-plan.txt', 'the treasure is under the oak');
  await post(a, '/api/fs/meta', { path: '/Documents/secret-plan.txt', starred: true, tags: ['secret'] });

  assert.equal((await read(b, '/Documents/secret-plan.txt')).status, 404);
  assert.equal((await stat(b, '/Documents/secret-plan.txt')).status, 404);
  assert.ok(!names(await list(b, '/Documents')).includes('secret-plan.txt'));
  // The sample books mention treasure and secrets too: Bob finds exactly Alice's hits minus her own file.
  const hits = async (u, w) => (await get(u, `/api/fs/search?q=${w}`)).data.entries.map((e) => e.path).sort();
  for (const w of ['treasure', 'secret']) {
    const aliceHits = await hits(a, w);
    assert.ok(aliceHits.includes('/Documents/secret-plan.txt'), w);
    assert.deepEqual(await hits(b, w), aliceHits.filter((x) => x !== '/Documents/secret-plan.txt'), w);
  }
  assert.ok(!(await get(b, '/api/fs/starred')).data.entries.some((e) => e.path === '/Documents/secret-plan.txt'));
  assert.ok(!(await get(b, '/api/fs/recent')).data.entries.some((e) => e.path === '/Documents/secret-plan.txt'));
  assert.equal((await post(b, '/api/fs/meta', { path: '/Documents/secret-plan.txt', starred: false })).status, 404);
  assert.equal((await post(b, '/api/fs/move', { from: '/Documents/secret-plan.txt', to: '/Desk/mine.txt' })).status, 404);
  assert.equal((await post(b, '/api/fs/trash', { path: '/Documents/secret-plan.txt' })).status, 404);

  // Bob writing the same path makes his own file and leaves Alice's alone.
  assert.equal((await write(b, '/Documents/secret-plan.txt', 'bob was here')).status, 200);
  assert.equal((await read(a, '/Documents/secret-plan.txt')).text, 'the treasure is under the oak');
  assert.equal((await stat(b, '/Documents/secret-plan.txt')).data.starred, false);

  const t = await post(a, '/api/fs/trash', { path: '/Documents/secret-plan.txt' });
  assert.ok(!(await get(b, '/api/fs/trash')).data.items.some((i) => i.id === t.data.id));
  assert.equal((await post(b, '/api/fs/restore', { id: t.data.id })).status, 404);
  assert.equal((await del(b, `/api/fs/trash/${t.data.id}`)).status, 404);
  await del(b, '/api/fs/trash');
  assert.ok((await get(a, '/api/fs/trash')).data.items.some((i) => i.id === t.data.id), 'Bob emptying his trash leaves Alice\'s');
  assert.equal((await post(a, '/api/fs/restore', { id: t.data.id })).status, 200);
  assert.equal((await stat(a, '/Documents/secret-plan.txt')).data.starred, true);
});

test('signed-out and cross-site requests are refused', async () => {
  const anon = await get(null, '/api/fs/list?path=/');
  assert.equal(anon.status, 401);
  plainSentence(anon);
  assert.equal((await read(null, '/Documents/Welcome to Studiolo.md')).status, 401);
  const noHeader = await call(U.alice, 'PUT', `/api/fs/write?path=${q('/Desk/csrf.txt')}`, { body: 'x', headers: { 'x-requested-with': '' } });
  assert.equal(noHeader.status, 403);
  assert.equal((await stat(U.alice, '/Desk/csrf.txt')).status, 404);
});
