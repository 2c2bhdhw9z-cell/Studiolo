// The file system API: every user's private files, trash, stars and tags.
// Paths are virtual and absolute, like /Documents/letter.folio ("/" is the user's own root).
// Encode them with encodeURIComponent in query strings. Times are milliseconds since 1970.
//
//   GET    /api/fs/list?path=/Documents          -> { path, entries: [entry] }  (folders first, then by name)
//   GET    /api/fs/stat?path=                    -> entry                        (404 if missing)
//   GET    /api/fs/read?path=[&download=1]       -> the bytes, right Content-Type, Range for seeking
//   GET    /api/fs/thumb?path=&size=256          -> the picture itself (no resizing yet; 415 for non-pictures)
//   PUT    /api/fs/write?path=[&overwrite=1][&ifMtime=ms]   raw body, max 50 MB -> entry
//   POST   /api/fs/mkdir   { path, parents? }    -> entry
//   POST   /api/fs/move    { from, to }          -> entry (rename or move)
//   POST   /api/fs/copy    { from, to }          -> entry (folders too)
//   POST   /api/fs/trash   { path }              -> trash item
//   GET    /api/fs/trash                         -> { items: [{ id, name, originalPath, deletedAt, size, type }] }
//   POST   /api/fs/restore { id }                -> { path, entry }
//   DELETE /api/fs/trash/:id                     -> { ok }   (delete one item forever)
//   DELETE /api/fs/trash                         -> { ok, removed }   (empty the trash)
//   GET    /api/fs/search?q=&path=/[&limit=50]   -> { query, path, entries: [entry + { match, snippet }] }
//   GET    /api/fs/recent?limit=20               -> { entries }   (files, newest first)
//   POST   /api/fs/meta    { path, starred?, tags? }  -> entry
//   GET    /api/fs/starred                       -> { entries }
//   GET    /api/fs/usage                         -> { used, quota, trash }
// entry = { name, path, type: "file"|"dir", size, mtime, ctime, mime, starred, tags }
// Every change publishes `fs.changed` { op, paths, origin } (op: write, mkdir, move, copy, trash,
// restore, purge, empty, meta); `origin` echoes the X-Client-Id header.
import { createFiles, DEFAULT_QUOTA } from '../lib/fs-core.js';

export default function fsRoutes(router, s) {
  const { HttpError } = s;
  const quota = Number(process.env.STUDIOLO_QUOTA_BYTES) > 0 ? Number(process.env.STUDIOLO_QUOTA_BYTES) : DEFAULT_QUOTA;
  const files = createFiles({ store: s.store, events: s.events, quota });
  s.files = files; // for other server modules (seeding, Console...)

  // Seed every new account (the demo account too, which is created when the server is ready).
  s.bus.on('user:created', (user) => {
    try {
      files.ensureRoot(user.id);
    } catch (err) {
      console.error(`[fs] could not seed files for ${user.id}: ${err.message}`);
    }
  });

  const origin = (ctx) => String(ctx.req.headers['x-client-id'] || '').slice(0, 100);
  const flag = (v) => v === '1' || v === 'true' || v === 'yes';

  async function body(ctx) {
    const b = await ctx.body();
    if (!b || typeof b !== 'object' || Array.isArray(b)) throw new HttpError(400, 'Send a JSON object.');
    return b;
  }

  router.get('/api/fs/list', (ctx) => files.list(ctx.user.id, ctx.query.path || '/'));
  router.get('/api/fs/stat', (ctx) => files.stat(ctx.user.id, ctx.query.path || '/'));

  router.get('/api/fs/read', (ctx) => files.read(ctx.user.id, ctx.query.path, ctx.req, ctx.res, { download: flag(ctx.query.download) }));
  router.get('/api/fs/thumb', (ctx) => files.read(ctx.user.id, ctx.query.path, ctx.req, ctx.res, { imageOnly: true }));

  router.put('/api/fs/write', (ctx) => files.writeStream(ctx.user.id, ctx.query.path, ctx.req, {
    overwrite: flag(ctx.query.overwrite),
    ifMtime: ctx.query.ifMtime,
    origin: origin(ctx),
  }));

  router.post('/api/fs/mkdir', async (ctx) => {
    const { path, parents } = await body(ctx);
    return files.mkdir(ctx.user.id, path, { parents: parents === true, origin: origin(ctx) });
  });

  router.post('/api/fs/move', async (ctx) => {
    const { from, to } = await body(ctx);
    return files.move(ctx.user.id, from, to, { origin: origin(ctx) });
  });

  router.post('/api/fs/copy', async (ctx) => {
    const { from, to } = await body(ctx);
    return files.copy(ctx.user.id, from, to, { origin: origin(ctx) });
  });

  router.get('/api/fs/trash', (ctx) => files.trashList(ctx.user.id));
  router.post('/api/fs/trash', async (ctx) => {
    const { path } = await body(ctx);
    return files.trash(ctx.user.id, path, { origin: origin(ctx) });
  });
  router.delete('/api/fs/trash', (ctx) => files.emptyTrash(ctx.user.id, { origin: origin(ctx) }));
  router.delete('/api/fs/trash/:id', (ctx) => files.purge(ctx.user.id, ctx.params.id, { origin: origin(ctx) }));
  router.post('/api/fs/restore', async (ctx) => {
    const { id } = await body(ctx);
    return files.restore(ctx.user.id, id, { origin: origin(ctx) });
  });

  router.get('/api/fs/search', (ctx) => files.search(ctx.user.id, ctx.query.q, ctx.query.path || '/', { limit: ctx.query.limit }));
  router.get('/api/fs/recent', (ctx) => files.recent(ctx.user.id, ctx.query.limit));

  router.post('/api/fs/meta', async (ctx) => {
    const { path, starred, tags } = await body(ctx);
    return files.setMeta(ctx.user.id, path, { starred, tags, origin: origin(ctx) });
  });
  router.get('/api/fs/starred', (ctx) => files.starred(ctx.user.id));

  router.get('/api/fs/usage', (ctx) => files.usage(ctx.user.id));
}
