// Studiolo server: static web/ files plus the JSON API under /api/.
// Route modules live in server/routes/*.js and are loaded automatically.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Router } from './lib/router.js';
import { createStore } from './lib/store.js';
import { createAuth } from './lib/auth.js';
import { createEvents } from './lib/events.js';
import { serveStatic } from './lib/static.js';
import { HttpError, sendJson, readJson, readBody, parseCookies, serializeCookie } from './lib/http.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '127.0.0.1';
const DATA_DIR = path.resolve(root, process.env.DATA_DIR || 'data');
const WEB_ROOT = path.join(root, 'web');
const VERSION = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
export const SESSION_COOKIE = 'studiolo_session';

const bus = new EventEmitter();
bus.setMaxListeners(100);
const store = createStore(DATA_DIR);
const events = createEvents();
const auth = createAuth(store, bus);
const router = new Router();
const startedAt = Date.now();

const services = {
  root,
  dataDir: DATA_DIR,
  version: VERSION,
  startedAt,
  bus,
  store,
  events,
  auth,
  HttpError,
  readJson,
  readBody,
  sendJson,
  setSessionCookie(res, token) {
    res.setHeader('Set-Cookie', serializeCookie(SESSION_COOKIE, token, { maxAge: 30 * 24 * 3600 }));
  },
  clearSessionCookie(res) {
    res.setHeader('Set-Cookie', serializeCookie(SESSION_COOKIE, '', { maxAge: 0 }));
  },
};

// Load every route module (alphabetical). Each exports default (router, services).
const routeDir = path.join(here, 'routes');
for (const file of fs.readdirSync(routeDir).filter((f) => f.endsWith('.js')).sort()) {
  const mod = await import(pathToFileURL(path.join(routeDir, file)).href);
  if (typeof mod.default === 'function') await mod.default(router, services);
}
bus.emit('server:ready', services);

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'SAMEORIGIN',
};

async function handleApi(req, res, url) {
  const found = router.match(req.method, url.pathname);
  if (!found) throw new HttpError(404, 'No such endpoint.');
  if (found.methodNotAllowed) throw new HttpError(405, 'Method not allowed.');
  const { route, params } = found;

  // CSRF guard: state-changing requests must carry our header (cross-site forms cannot set it).
  if (!['GET', 'HEAD'].includes(req.method) && req.headers['x-requested-with'] !== 'studiolo') {
    throw new HttpError(403, 'Missing X-Requested-With: studiolo header.');
  }

  const cookies = parseCookies(req.headers.cookie);
  const session = auth.getSession(cookies[SESSION_COOKIE]);
  const user = session ? auth.getUser(session.userId) : null;
  if (route.options.auth && !user) throw new HttpError(401, 'Please sign in.', 'signed_out');
  if (route.options.auth && session?.locked && !route.options.allowLocked) {
    throw new HttpError(423, 'The screen is locked.', 'locked');
  }

  const ctx = {
    req,
    res,
    url,
    params,
    query: Object.fromEntries(url.searchParams),
    session,
    user,
    ip: req.socket.remoteAddress,
    body: () => readJson(req),
    raw: (limit) => readBody(req, limit),
  };
  const result = await route.handler(ctx);
  if (!res.headersSent && !res.writableEnded) sendJson(res, 200, result === undefined ? { ok: true } : result);
}

const server = http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v);
  let url;
  try {
    url = new URL(req.url, 'http://localhost');
  } catch {
    res.writeHead(400);
    return res.end('Bad request');
  }
  if (!url.pathname.startsWith('/api/')) return serveStatic(req, res, WEB_ROOT, url.pathname);
  try {
    await handleApi(req, res, url);
  } catch (err) {
    if (err instanceof HttpError) {
      sendJson(res, err.status, { error: err.message, code: err.code });
    } else {
      console.error(`[api] ${req.method} ${url.pathname}:`, err);
      sendJson(res, 500, { error: 'Something went wrong on the server.' });
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Studiolo ${VERSION} is running at http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}/`);
});

function shutdown() {
  store.flushAll();
  server.close();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('exit', () => store.flushAll());
