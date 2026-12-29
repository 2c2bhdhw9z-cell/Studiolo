// Shared helpers for the mail and chat API tests: a real server on its own port and data folder,
// cookie-keeping clients, and a reader for /api/events that lets a test wait for one event.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createServer(port, prefix) {
  const base = `http://127.0.0.1:${port}`;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  let proc = null;
  let log = '';
  return {
    base,
    dataDir,
    log: () => log,
    async start() {
      proc = spawn(process.execPath, ['server/index.js'], {
        cwd: ROOT,
        env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: dataDir },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      proc.stdout.on('data', (d) => (log += d));
      proc.stderr.on('data', (d) => (log += d));
      for (let i = 0; i < 100; i++) {
        try {
          if ((await fetch(`${base}/api/health`)).ok) return;
        } catch {
          /* not up yet */
        }
        await sleep(100);
      }
      throw new Error(`server did not start:\n${log}`);
    },
    async stop() {
      if (!proc || proc.exitCode !== null) return;
      const done = new Promise((r) => proc.once('exit', r));
      proc.kill('SIGTERM');
      await done;
    },
    remove() {
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

export function client(base) {
  const c = { cookie: '', id: '' };
  c.req = async (method, url, body, headers = {}) => {
    const h = { 'X-Requested-With': 'studiolo', ...headers };
    if (c.cookie) h.cookie = c.cookie;
    let payload;
    if (body !== undefined) {
      if (Buffer.isBuffer(body) || typeof body === 'string') {
        payload = body;
      } else {
        h['Content-Type'] = 'application/json';
        payload = JSON.stringify(body);
      }
    }
    const res = await fetch(base + url, { method, headers: h, body: payload });
    const set = res.headers.get('set-cookie');
    if (set) c.cookie = set.split(';')[0];
    const buf = Buffer.from(await res.arrayBuffer());
    let data = {};
    try {
      data = buf.length ? JSON.parse(buf.toString('utf8')) : {};
    } catch {
      data = { text: buf.toString('utf8') };
    }
    return { status: res.status, data, buf, headers: res.headers };
  };
  c.get = (u) => c.req('GET', u);
  c.post = (u, b = {}) => c.req('POST', u, b);
  c.put = (u, b = {}) => c.req('PUT', u, b);
  c.patch = (u, b = {}) => c.req('PATCH', u, b);
  c.del = (u) => c.req('DELETE', u);
  c.register = async (username, displayName) => {
    const r = await c.post('/api/auth/register', { username, password: 'secret-pass', displayName });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    c.id = r.data.user.id;
    c.username = username;
    return r.data.user;
  };
  c.login = async (username, password = 'secret-pass') => {
    const r = await c.post('/api/auth/login', { username, password });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    c.id = r.data.user.id;
    return r.data.user;
  };
  return c;
}

/** Reads /api/events for one client; `wait(type, pred)` resolves with the first matching event. */
export async function openEvents(base, c) {
  const ac = new AbortController();
  const res = await fetch(`${base}/api/events`, { headers: { cookie: c.cookie }, signal: ac.signal });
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
