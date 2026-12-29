// API tests for notifications, reminders, stats and presence.
// Run: node --test tests/api/services.test.mjs   (uses port 18103 unless TEST_PORT is set; no dependencies)
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = Number(process.env.TEST_PORT || 18103);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'studiolo-services-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { _time } = await import(path.join(ROOT, 'server/routes/reminders.js'));

let server = null;
async function startServer() {
  server = spawn(process.execPath, ['server/index.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  server.stdout.on('data', (d) => (log += d));
  server.stderr.on('data', (d) => (log += d));
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`${BASE}/api/health`)).ok) return;
    } catch {
      /* not up yet */
    }
    await sleep(100);
  }
  throw new Error(`server did not start:\n${log}`);
}
async function stopServer() {
  if (!server || server.exitCode !== null) return;
  const done = new Promise((r) => server.once('exit', r));
  server.kill('SIGTERM');
  await done;
}

function client() {
  const c = { cookie: '' };
  c.req = async (method, url, body, headers = {}) => {
    const h = { 'X-Requested-With': 'studiolo', ...headers };
    if (c.cookie) h.cookie = c.cookie;
    let payload;
    if (body !== undefined) {
      h['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const res = await fetch(BASE + url, { method, headers: h, body: payload });
    const set = res.headers.get('set-cookie');
    if (set) c.cookie = set.split(';')[0];
    const text = await res.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { text };
    }
    return { status: res.status, data };
  };
  c.get = (u) => c.req('GET', u);
  c.post = (u, b = {}, h) => c.req('POST', u, b, h);
  c.put = (u, b = {}) => c.req('PUT', u, b);
  c.patch = (u, b = {}) => c.req('PATCH', u, b);
  c.del = (u) => c.req('DELETE', u);
  return c;
}

/** Reads /api/events with fetch and lets a test wait for one event. */
async function openEvents(c) {
  const ac = new AbortController();
  const res = await fetch(`${BASE}/api/events`, { headers: { cookie: c.cookie }, signal: ac.signal });
  assert.equal(res.status, 200);
  const got = [];
  const waiters = new Set();
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const chunk = buf.slice(0, i);
          buf = buf.slice(i + 2);
          let type = 'message';
          let data = '';
          for (const line of chunk.split('\n')) {
            if (line.startsWith('event: ')) type = line.slice(7);
            else if (line.startsWith('data: ')) data += line.slice(6);
          }
          if (!data) continue;
          const ev = { type, data: JSON.parse(data), at: Date.now() };
          got.push(ev);
          for (const w of waiters) {
            if (w.type === type && w.pred(ev.data)) {
              waiters.delete(w);
              w.resolve(ev);
            }
          }
        }
      }
    } catch {
      /* aborted */
    }
  })();
  const stream = {
    got,
    close: () => ac.abort(),
    wait(type, pred = () => true, ms = 6000) {
      const hit = got.find((e) => e.type === type && pred(e.data));
      if (hit) return Promise.resolve(hit);
      return new Promise((resolve, reject) => {
        const w = { type, pred, resolve };
        waiters.add(w);
        setTimeout(() => {
          if (waiters.delete(w)) reject(new Error(`timed out waiting for ${type}`));
        }, ms);
      });
    },
  };
  await stream.wait('hello');
  return stream;
}

const demo = client();
const bob = client();
let demoId = '';
let bobId = '';
let live = null;

before(async () => {
  await startServer();
  const r = await demo.post('/api/auth/login', { username: 'demo', password: 'demo' });
  assert.equal(r.status, 200);
  demoId = r.data.user.id;
  const b = await bob.post('/api/auth/register', { username: 'bob', password: 'bobsecret', displayName: 'Bob' });
  assert.equal(b.status, 200);
  bobId = b.data.user.id;
  live = await openEvents(demo);
});

after(async () => {
  live?.close();
  await stopServer();
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
});

test('notifications: validation', async () => {
  assert.equal((await demo.post('/api/notifications', { body: 'no title' })).status, 400);
  assert.equal((await demo.post('/api/notifications', { title: 'x'.repeat(201) })).status, 400);
  assert.equal((await demo.post('/api/notifications', { title: 'ok', body: 'y'.repeat(2001) })).status, 400);
  assert.equal((await demo.post('/api/notifications', { title: 'ok', level: 'loud' })).status, 400);
  assert.equal((await demo.post('/api/notifications', { title: 'ok', action: { app: 'Bad App!' } })).status, 400);
  assert.equal((await demo.post('/api/notifications', { title: 'ok', action: { app: 'docket', args: [1] } })).status, 400);
  const noHeader = await fetch(`${BASE}/api/notifications`, { method: 'POST', headers: { cookie: demo.cookie, 'Content-Type': 'application/json' }, body: '{"title":"x"}' });
  assert.equal(noHeader.status, 403);
  assert.equal((await fetch(`${BASE}/api/notifications`)).status, 401);
});

test('notifications: create, list, read, read-all, delete, clear, with live events', async () => {
  const a = await demo.post('/api/notifications', { title: 'Hello', body: 'First', app: 'docket', level: 'success', action: { app: 'docket', args: { id: 't1' } } });
  assert.equal(a.status, 200);
  assert.match(a.data.id, /^n_/);
  assert.equal(a.data.read, false);
  assert.deepEqual(a.data.action, { app: 'docket', args: { id: 't1' } });
  const ev = await live.wait('notification', (d) => d.id === a.data.id);
  assert.equal(ev.data.silent, false);
  assert.equal(ev.data.title, 'Hello');
  await live.wait('notifications.changed', (d) => d.unread === 1);

  const b = await demo.post('/api/notifications', { title: 'Second' });
  let list = await demo.get('/api/notifications');
  assert.equal(list.data.unread, 2);
  assert.deepEqual(list.data.items.map((x) => x.id), [b.data.id, a.data.id], 'newest first');

  const read = await demo.post(`/api/notifications/${a.data.id}/read`);
  assert.deepEqual(read.data, { ok: true, unread: 1 });
  await live.wait('notifications.changed', (d) => d.unread === 1);
  assert.equal((await demo.post('/api/notifications/n_nope/read')).status, 404);

  const all = await demo.post('/api/notifications/read-all');
  assert.equal(all.data.unread, 0);
  await live.wait('notifications.changed', (d) => d.unread === 0);
  list = await demo.get('/api/notifications');
  assert.ok(list.data.items.every((x) => x.read));

  assert.equal((await demo.del(`/api/notifications/${a.data.id}`)).status, 200);
  assert.equal((await demo.del(`/api/notifications/${a.data.id}`)).status, 404);
  list = await demo.get('/api/notifications');
  assert.deepEqual(list.data.items.map((x) => x.id), [b.data.id]);

  assert.deepEqual((await demo.del('/api/notifications')).data, { ok: true, unread: 0 });
  list = await demo.get('/api/notifications');
  assert.deepEqual(list.data, { items: [], unread: 0 });
});

test('notifications: only the last 200 are kept', async () => {
  for (let i = 0; i < 205; i++) await demo.post('/api/notifications', { title: `n${i}` });
  const list = await demo.get('/api/notifications');
  assert.equal(list.data.items.length, 200);
  assert.equal(list.data.items[0].title, 'n204');
  assert.equal(list.data.items[199].title, 'n5');
  await demo.del('/api/notifications');
});

test('Do Not Disturb stores the notification but sends silent: true', async () => {
  assert.equal((await demo.patch('/api/settings', { dnd: true })).status, 200);
  const n = await demo.post('/api/notifications', { title: 'Quiet please' });
  const ev = await live.wait('notification', (d) => d.id === n.data.id);
  assert.equal(ev.data.silent, true);
  const list = await demo.get('/api/notifications');
  assert.equal(list.data.items[0].id, n.data.id);
  await demo.patch('/api/settings', { dnd: false });
  const asked = await demo.post('/api/notifications', { title: 'Asked to be quiet', app: null, action: null, silent: true });
  assert.equal(asked.status, 200);
  assert.equal(asked.data.silent, undefined, 'silent is a delivery flag, not stored');
  assert.equal((await live.wait('notification', (d) => d.id === asked.data.id)).data.silent, true);
  assert.equal((await demo.post('/api/notifications', { title: 'x', silent: 'yes' })).status, 400);
  const loud = await demo.post('/api/notifications', { title: 'Loud again' });
  assert.equal((await live.wait('notification', (d) => d.id === loud.data.id)).data.silent, false);
});

test('a reminder 2 seconds ahead fires a notification and reminder.fired', async () => {
  const atMs = Date.now() + 2000;
  const r = await demo.post('/api/reminders', {
    at: new Date(atMs).toISOString(), title: 'Stand up', body: 'Stretch', ref: { app: 'docket', collection: 'tasks', id: 't42' },
  });
  assert.equal(r.status, 200);
  assert.equal(r.data.status, 'scheduled');
  assert.equal(r.data.repeat, 'none');
  const fired = await live.wait('reminder.fired', (d) => d.id === r.data.id, 5000);
  assert.ok(fired.at >= atMs - 20, 'not early');
  assert.ok(fired.at <= atMs + 1500, `on time (late by ${fired.at - atMs} ms)`);
  assert.equal(fired.data.missed, false);
  assert.equal(fired.data.status, 'fired');
  assert.deepEqual(fired.data.ref, { app: 'docket', collection: 'tasks', id: 't42' });
  const note = await live.wait('notification', (d) => d.id === fired.data.notificationId);
  assert.equal(note.data.title, 'Stand up');
  assert.equal(note.data.body, 'Stretch');
  assert.deepEqual(note.data.action, { app: 'docket', args: { ref: { app: 'docket', collection: 'tasks', id: 't42' } } });
  const stored = await demo.get(`/api/reminders/${r.data.id}`);
  assert.equal(stored.data.status, 'fired');
  assert.equal(stored.data.firedCount, 1);
  const list = await demo.get('/api/notifications');
  assert.ok(list.data.items.some((x) => x.id === fired.data.notificationId));
});

test('a daily reminder moves to the next day after firing', async () => {
  const atMs = Date.now() + 1000;
  const r = await demo.post('/api/reminders', { at: new Date(atMs).toISOString(), title: 'Daily tea', repeat: 'daily', tz: 'Europe/Rome' });
  assert.equal(r.status, 200);
  const fired = await live.wait('reminder.fired', (d) => d.id === r.data.id, 4000);
  assert.equal(fired.data.dueAt, new Date(atMs).toISOString());
  const stored = await demo.get(`/api/reminders/${r.data.id}`);
  assert.equal(stored.data.status, 'scheduled');
  assert.equal(stored.data.at, new Date(atMs + 86_400_000).toISOString());
  assert.equal(stored.data.firedCount, 1);
  await demo.del(`/api/reminders/${r.data.id}`);
});

test('repeat rules keep wall-clock time in the user zone', () => {
  const next = (startAt, repeat, tz, after = Date.parse(startAt)) => new Date(_time.nextOccurrence({ startAt, repeat, tz }, Date.parse(startAt), after)).toISOString();
  // Daylight saving in Rome starts 2027-03-28: 09:00 local stays 09:00 (08:00Z, then 07:00Z).
  assert.equal(next('2027-03-27T08:00:00.000Z', 'daily', 'Europe/Rome'), '2027-03-28T07:00:00.000Z');
  // Monthly on the 31st: February has no 31st, so the 28th; the anchor day comes back in March.
  assert.equal(next('2027-01-31T09:00:00.000Z', 'monthly', 'UTC'), '2027-02-28T09:00:00.000Z');
  assert.equal(new Date(_time.nextOccurrence({ startAt: '2027-01-31T09:00:00.000Z', repeat: 'monthly', tz: 'UTC' }, Date.parse('2027-02-28T09:00:00Z'), Date.parse('2027-02-28T09:00:00Z'))).toISOString(), '2027-03-31T09:00:00.000Z');
  // Weekdays: Friday 2027-01-01 -> Monday 2027-01-04. The weekday is judged in the user's zone.
  assert.equal(next('2027-01-01T07:00:00.000Z', 'weekdays', 'Europe/Rome'), '2027-01-04T07:00:00.000Z');
  // 23:30 Friday in New York is already Saturday in UTC; the next weekday is Monday in New York.
  assert.equal(next('2027-01-02T04:30:00.000Z', 'weekdays', 'America/New_York'), '2027-01-05T04:30:00.000Z');
  assert.equal(next('2027-01-01T07:00:00.000Z', 'weekly', '+05:30'), '2027-01-08T07:00:00.000Z');
  assert.equal(next('2028-02-29T12:00:00.000Z', 'yearly', 'UTC'), '2029-02-28T12:00:00.000Z');
});

test('reminders: validation, list order, PATCH, filters and DELETE', async () => {
  const future = (h) => new Date(Date.now() + h * 3_600_000).toISOString();
  assert.equal((await demo.post('/api/reminders', { title: 'no time' })).status, 400);
  assert.equal((await demo.post('/api/reminders', { at: '2027-01-01T09:00:00' })).status, 400, 'a time without a zone is refused');
  assert.equal((await demo.post('/api/reminders', { at: new Date(Date.now() - 3_600_000).toISOString() })).status, 400, 'past one-shot');
  assert.equal((await demo.post('/api/reminders', { at: future(1), repeat: 'hourly' })).status, 400);
  assert.equal((await demo.post('/api/reminders', { at: future(1), tz: 'Mars/Olympus' })).status, 400);
  assert.equal((await demo.post('/api/reminders', { at: future(1), ref: { app: 'almanac' } })).status, 400);

  // A weekdays reminder that starts on a Saturday moves to the Monday.
  const sat = await demo.post('/api/reminders', { at: '2027-01-02T08:00:00+01:00', title: 'Work', repeat: 'weekdays', tz: 'Europe/Rome' });
  assert.equal(sat.data.at, '2027-01-04T07:00:00.000Z');
  // A repeating reminder whose first time has passed starts at its next time.
  const past = await demo.post('/api/reminders', { at: new Date(Date.now() - 3_600_000).toISOString(), title: 'Pills', repeat: 'daily', tz: 'UTC' });
  assert.ok(Date.parse(past.data.at) > Date.now());
  // The offset written in `at` is the zone when no tz is given.
  const off = await demo.post('/api/reminders', { at: '2027-06-01T09:00:00+02:00', title: 'Offset' });
  assert.equal(off.data.tz, '+02:00');
  const hdr = await demo.post('/api/reminders', { at: '2027-06-01T09:00:00Z', title: 'Header' }, { 'X-Time-Zone': 'Asia/Tokyo' });
  assert.equal(hdr.data.tz, 'Asia/Tokyo');

  const later = await demo.post('/api/reminders', { at: future(5), title: 'Later', ref: { app: 'almanac', collection: 'events', id: 'e1' } });
  const sooner = await demo.post('/api/reminders', { at: future(2), title: 'Sooner', ref: { app: 'almanac', collection: 'events', id: 'e1' } });
  const list = await demo.get('/api/reminders?status=scheduled');
  const ats = list.data.items.map((x) => Date.parse(x.at));
  assert.deepEqual(ats, [...ats].sort((a, b) => a - b), 'upcoming first');
  const fired = (await demo.get('/api/reminders')).data.items.filter((x) => x.status === 'fired');
  assert.ok(fired.length >= 1, 'fired reminders are listed after the upcoming ones');

  const byRef = await demo.get('/api/reminders?refApp=almanac&refCollection=events&refId=e1');
  assert.deepEqual(byRef.data.items.map((x) => x.id), [sooner.data.id, later.data.id]);

  const p = await demo.patch(`/api/reminders/${later.data.id}`, { title: 'Renamed', repeat: 'weekly' });
  assert.equal(p.status, 200);
  assert.equal(p.data.title, 'Renamed');
  assert.equal(p.data.repeat, 'weekly');
  assert.equal(p.data.at, later.data.at);
  const moved = await demo.patch(`/api/reminders/${later.data.id}`, { at: future(30) });
  assert.equal(moved.data.status, 'scheduled');
  assert.equal((await demo.patch(`/api/reminders/${later.data.id}`, { repeat: 'sometimes' })).status, 400);
  // A daily reminder that started yesterday, made one-shot: it keeps its upcoming time.
  const once = await demo.patch(`/api/reminders/${past.data.id}`, { repeat: 'none' });
  assert.equal(once.status, 200);
  assert.equal(once.data.at, past.data.at);
  assert.equal(once.data.status, 'scheduled');
  assert.equal((await demo.patch('/api/reminders/r_missing', { title: 'x' })).status, 404);

  assert.equal((await demo.del('/api/reminders')).status, 400, 'clearing needs a ref');
  const gone = await demo.del('/api/reminders?refApp=almanac&refCollection=events&refId=e1');
  assert.deepEqual(gone.data, { ok: true, removed: 2 });
  assert.equal((await demo.get(`/api/reminders/${later.data.id}`)).status, 404);

  for (const r of [sat, past, off, hdr]) assert.equal((await demo.del(`/api/reminders/${r.data.id}`)).status, 200);
  assert.equal((await demo.del(`/api/reminders/${sat.data.id}`)).status, 404);
  await live.wait('reminders.changed', (d) => d.op === 'delete' && d.id === sat.data.id);
});

test('PUT /api/reminders/by-ref creates, replaces and removes the one reminder of a thing', async () => {
  const ref = { app: 'horologe', collection: 'alarms', id: 'a1' };
  const at1 = new Date(Date.now() + 3_600_000).toISOString();
  const first = await demo.put('/api/reminders/by-ref', { ref, at: at1, title: 'Alarm', repeat: 'daily', tz: 'Europe/Rome' });
  assert.equal(first.status, 200);
  assert.equal(first.data.removed, 0);
  assert.equal(first.data.reminder.at, at1);
  const at2 = new Date(Date.now() + 7_200_000).toISOString();
  const second = await demo.put('/api/reminders/by-ref', { ref, at: at2, title: 'Alarm moved' });
  assert.equal(second.data.reminder.id, first.data.reminder.id, 'same reminder, replaced');
  assert.equal(second.data.reminder.at, at2);
  assert.equal(second.data.reminder.repeat, 'none', 'replace, not merge');
  const list = await demo.get('/api/reminders?refApp=horologe&refCollection=alarms&refId=a1');
  assert.equal(list.data.items.length, 1);
  // A one-shot time in the past removes it (an event that already happened needs no reminder).
  const pastOne = await demo.put('/api/reminders/by-ref', { ref, at: new Date(Date.now() - 7_200_000).toISOString() });
  assert.deepEqual(pastOne.data, { reminder: null, removed: 1 });
  await demo.put('/api/reminders/by-ref', { ref, at: at1 });
  const removed = await demo.put('/api/reminders/by-ref', { ref, at: null });
  assert.deepEqual(removed.data, { reminder: null, removed: 1 });
  assert.equal((await demo.put('/api/reminders/by-ref', { at: at1 })).status, 400, 'ref is required');
});

test('another user cannot read or change the first user\'s notifications and reminders', async () => {
  const n = await demo.post('/api/notifications', { title: 'Private note' });
  const r = await demo.post('/api/reminders', { at: new Date(Date.now() + 3_600_000).toISOString(), title: 'Private', ref: { app: 'docket', collection: 'tasks', id: 'secret' } });
  const theirs = await bob.get('/api/notifications');
  assert.ok(!theirs.data.items.some((x) => x.id === n.data.id));
  assert.equal((await bob.post(`/api/notifications/${n.data.id}/read`)).status, 404);
  assert.equal((await bob.del(`/api/notifications/${n.data.id}`)).status, 404);
  await bob.del('/api/notifications');
  await bob.post('/api/notifications/read-all');
  assert.equal((await bob.get(`/api/reminders/${r.data.id}`)).status, 404);
  assert.equal((await bob.patch(`/api/reminders/${r.data.id}`, { title: 'mine now' })).status, 404);
  assert.equal((await bob.del(`/api/reminders/${r.data.id}`)).status, 404);
  assert.deepEqual((await bob.del('/api/reminders?refApp=docket&refCollection=tasks&refId=secret')).data, { ok: true, removed: 0 });
  assert.equal((await bob.get('/api/reminders')).data.items.length, 0);
  // Still there, unread and unchanged, for its owner.
  const mine = await demo.get('/api/notifications');
  assert.equal(mine.data.items.find((x) => x.id === n.data.id).read, false);
  assert.equal((await demo.get(`/api/reminders/${r.data.id}`)).data.title, 'Private');
});

function treeBytes(dir) {
  let n = 0;
  if (!fs.existsSync(dir)) return 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) n += treeBytes(p);
    else if (e.isFile()) n += fs.statSync(p).size;
  }
  return n;
}

test('stats, history and presence report real numbers', async () => {
  // Bob first: asking for stats must not create his files folder, because the files API (when present)
  // seeds the starter folders the first time that folder is missing.
  const bobStats = await bob.get('/api/stats');
  assert.equal(bobStats.status, 200);
  assert.equal(bobStats.data.storage.trashBytes, 0);
  const fsApi = (await bob.get('/api/fs/usage')).status === 200;
  if (fsApi) assert.ok((await bob.get('/api/fs/list?path=/')).data.entries.length > 0, 'files API still seeds the starter folders');
  else assert.equal(fs.existsSync(path.join(DATA_DIR, 'users', bobId, 'files')), false);

  const filesDir = path.join(DATA_DIR, 'users', demoId, 'files', 'Documents');
  fs.mkdirSync(filesDir, { recursive: true });
  fs.writeFileSync(path.join(filesDir, 'stats-check.txt'), 'x'.repeat(1234));
  const expected = treeBytes(path.join(DATA_DIR, 'users', demoId, 'files'));
  const st = await demo.get('/api/stats');
  assert.equal(st.status, 200);
  const d = st.data;
  assert.ok(Math.abs(Date.parse(d.time) - Date.now()) < 5000);
  assert.ok(d.server.uptimeSeconds >= 0);
  assert.equal(d.server.node, process.version);
  assert.equal(d.server.platform, process.platform);
  assert.equal(d.cpu.count, os.cpus().length);
  assert.equal(d.cpu.loadAverage.length, 3);
  assert.ok(d.memory.process.rss > 1_000_000);
  assert.ok(d.memory.process.heapUsed > 0);
  assert.equal(d.memory.system.total, os.totalmem());
  assert.ok(d.memory.system.free > 0 && d.memory.system.used > 0);
  // demo, bob and the residents of every Studiolo (Lorenzo and Bianca, see server/lib/residents.js)
  assert.equal(d.users.total, (await demo.get('/api/users')).data.users.length);
  assert.ok(d.users.sessions >= 2);
  assert.equal(d.users.online, 1, 'demo has an open event stream');
  assert.ok(expected >= 1234);
  assert.equal(d.storage.bytes, expected, 'the bytes really on disk');
  assert.ok(d.storage.files >= 1);
  assert.equal(d.storage.totalBytes, d.storage.bytes + d.storage.trashBytes);
  if (fsApi) assert.equal(d.storage.totalBytes, (await demo.get('/api/fs/usage')).data.used, 'same number as the files API quota');

  const h = await demo.get('/api/stats/history');
  assert.equal(h.data.intervalSeconds, 10);
  assert.ok(h.data.samples.length >= 1);
  const last = h.data.samples.at(-1);
  for (const k of ['t', 'rss', 'heapUsed', 'systemUsed', 'load1', 'online', 'cpuProcess']) assert.equal(typeof last[k], 'number', k);

  const p = await bob.get('/api/presence');
  assert.deepEqual(p.data.users, [{ id: demoId, displayName: 'Demo' }]);
  assert.equal((await fetch(`${BASE}/api/stats`)).status, 401);
});

test('reminders that came due while the server was off fire once at startup, marked missed', async () => {
  const atMs = Date.now() + 1500;
  const at = new Date(atMs).toISOString();
  const one = await demo.post('/api/reminders', { at, title: 'Missed call', body: 'Ring Ana', tz: 'Europe/Rome' });
  const daily = await demo.post('/api/reminders', { at, title: 'Missed daily', repeat: 'daily', tz: 'Europe/Rome' });
  live.close();
  await sleep(100);
  await stopServer();
  await sleep(Math.max(0, atMs - Date.now()) + 800);
  await startServer();

  const hhmm = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(atMs));
  const list = await demo.get('/api/notifications');
  assert.equal(list.status, 200, 'the session survives a restart');
  const calls = list.data.items.filter((x) => x.title === 'Missed call');
  assert.equal(calls.length, 1, 'fires once');
  assert.equal(calls[0].body, `Ring Ana (missed at ${hhmm})`);
  const dailies = list.data.items.filter((x) => x.title === 'Missed daily');
  assert.equal(dailies.length, 1);
  assert.equal(dailies[0].body, `(missed at ${hhmm})`);
  assert.equal((await demo.get(`/api/reminders/${one.data.id}`)).data.status, 'fired');
  const d = await demo.get(`/api/reminders/${daily.data.id}`);
  assert.equal(d.data.status, 'scheduled');
  assert.equal(d.data.at, new Date(atMs + 86_400_000).toISOString());
});
