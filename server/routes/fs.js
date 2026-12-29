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
//   POST   /api/fs/send    { path, to }          -> { to: { id, username, displayName }, size }
//          copies one of my files into their /Downloads (free name, their quota) and notifies them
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

  // Send a copy of one of my files to someone else on this server: it lands in their /Downloads
  // under a free name ("Plan (2).txt" when "Plan.txt" is taken), counts against their quota, and
  // they get a notification "<my name> sent you <file>" that opens it in Cabinet.
  router.post('/api/fs/send', async (ctx) => {
    const { path: from, to } = await body(ctx);
    if (typeof to !== 'string' || !to.trim()) throw new HttpError(400, 'Say who should get the file: their username.', 'bad_recipient');
    const target = s.auth.findByUsername(to) || (/^u_[0-9a-f]{6,32}$/.test(to) ? s.auth.getUser(to) : null);
    if (!target) throw new HttpError(404, `Nobody called "${to.trim().slice(0, 40)}" has an account here.`, 'no_user');
    if (target.id === ctx.user.id) throw new HttpError(400, 'That is you. Use Copy to keep a second copy of your own file.', 'self');
    const src = files.stat(ctx.user.id, from);
    if (src.type !== 'file') throw new HttpError(400, `"${src.name}" is a folder. Only files can be sent.`, 'is_dir');
    const data = files.readBuffer(ctx.user.id, src.path);
    // The sender learns nothing about the recipient's files: no chosen name, no folder state. A send
    // that does not fit tells the recipient too, so nobody can quietly probe their free space.
    const full = () => {
      s.notify?.(target.id, {
        title: `${ctx.user.displayName} tried to send you ${src.name}`,
        body: 'It did not fit: your storage is full. Empty the trash or remove some files, then ask again.',
        app: 'cabinet',
        level: 'warning',
      });
      return new HttpError(413, `${target.displayName} has no room left for this file.`, 'quota');
    };
    const room = files.usage(target.id);
    if (room.used + data.length > room.quota) throw full();
    const undeliverable = () => new HttpError(409, `${target.displayName} cannot receive this file right now.`, 'undeliverable');
    try {
      files.mkdir(target.id, '/Downloads', { parents: true });
    } catch {
      throw undeliverable();
    }
    const exists = (p) => {
      try {
        files.stat(target.id, p);
        return true;
      } catch {
        return false;
      }
    };
    const dot = src.name.lastIndexOf('.');
    const [stem, ext] = dot > 0 ? [src.name.slice(0, dot), src.name.slice(dot)] : [src.name, ''];
    let dest = `/Downloads/${src.name}`;
    for (let n = 2; exists(dest); n += 1) {
      if (n > 999) throw undeliverable();
      dest = `/Downloads/${stem} (${n})${ext}`;
    }
    let entry;
    try {
      entry = files.writeBuffer(target.id, dest, data, {});
    } catch (err) {
      if (err?.code === 'quota') throw full();
      throw err;
    }
    s.notify?.(target.id, {
      title: `${ctx.user.displayName} sent you ${src.name}`,
      body: `It is in your Downloads folder as ${entry.name}.`,
      app: 'cabinet',
      action: { app: 'cabinet', args: { path: entry.path } },
    });
    return { to: { id: target.id, username: target.username, displayName: target.displayName }, size: entry.size };
  });
}
