// Generic per-user document collections for app data (tasks, events, contacts, layout...).
//   GET    /api/data/:app/:collection            -> { items }
//   POST   /api/data/:app/:collection            -> item (body = fields; optional id)
//   GET    /api/data/:app/:collection/:id        -> item
//   PUT    /api/data/:app/:collection/:id        -> item (replace; send rev to detect conflicts)
//   PATCH  /api/data/:app/:collection/:id        -> item (merge fields)
//   DELETE /api/data/:app/:collection/:id
// Every change publishes `data.changed` { app, collection, id, op, item, origin } to the user's tabs.
// `origin` echoes the X-Client-Id request header so a tab can ignore its own changes.
import crypto from 'node:crypto';

const NAME_RE = /^[a-z0-9][a-z0-9-]{0,31}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_ITEM_BYTES = 256 * 1024;
const MAX_ITEMS = 5000;

export default function dataRoutes(router, s) {
  const { HttpError } = s;

  function collection(ctx) {
    const { app, collection: name } = ctx.params;
    if (!NAME_RE.test(app) || !NAME_RE.test(name)) throw new HttpError(400, 'App and collection names are lowercase letters, digits and dashes.');
    const doc = s.store.userDoc(ctx.user.id, `data-${app}`, {});
    if (!doc.data[name]) doc.data[name] = {};
    return { doc, items: doc.data[name], app, name };
  }

  function clean(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'Send a JSON object.');
    const item = { ...body };
    delete item.createdAt;
    delete item.updatedAt;
    delete item.rev;
    if (Buffer.byteLength(JSON.stringify(item)) > MAX_ITEM_BYTES) throw new HttpError(413, 'That item is too large.');
    return item;
  }

  function changed(ctx, c, id, op, item) {
    s.events.publish(ctx.user.id, 'data.changed', {
      app: c.app,
      collection: c.name,
      id,
      op,
      item: item || null,
      origin: String(ctx.req.headers['x-client-id'] || ''),
    });
  }

  router.get('/api/data/:app/:collection', (ctx) => {
    const c = collection(ctx);
    return { items: Object.values(c.items) };
  });

  router.post('/api/data/:app/:collection', async (ctx) => {
    const c = collection(ctx);
    const body = clean(await ctx.body());
    const id = body.id === undefined ? crypto.randomBytes(8).toString('hex') : String(body.id);
    if (!ID_RE.test(id)) throw new HttpError(400, 'Ids are letters, digits, dash and underscore.');
    if (c.items[id]) throw new HttpError(409, 'An item with that id already exists.');
    if (Object.keys(c.items).length >= MAX_ITEMS) throw new HttpError(413, 'This collection is full.');
    const now = new Date().toISOString();
    const item = { ...body, id, createdAt: now, updatedAt: now, rev: 1 };
    c.items[id] = item;
    c.doc.save();
    changed(ctx, c, id, 'create', item);
    return item;
  });

  router.get('/api/data/:app/:collection/:id', (ctx) => {
    const c = collection(ctx);
    const item = c.items[ctx.params.id];
    if (!item) throw new HttpError(404, 'Not found.');
    return item;
  });

  async function write(ctx, merge) {
    const c = collection(ctx);
    const { id } = ctx.params;
    if (!ID_RE.test(id)) throw new HttpError(400, 'Bad id.');
    const raw = await ctx.body();
    const prev = c.items[id];
    if (raw && raw.rev !== undefined && prev && Number(raw.rev) !== prev.rev) {
      throw new HttpError(409, 'This item was changed somewhere else. Reload it and try again.', 'conflict');
    }
    const body = clean(raw);
    if (!prev && Object.keys(c.items).length >= MAX_ITEMS) throw new HttpError(413, 'This collection is full.');
    const now = new Date().toISOString();
    const base = merge && prev ? prev : {};
    const item = { ...base, ...body, id, createdAt: prev?.createdAt || now, updatedAt: now, rev: (prev?.rev || 0) + 1 };
    c.items[id] = item;
    c.doc.save();
    changed(ctx, c, id, prev ? 'update' : 'create', item);
    return item;
  }

  router.put('/api/data/:app/:collection/:id', (ctx) => write(ctx, false));
  router.patch('/api/data/:app/:collection/:id', (ctx) => write(ctx, true));

  router.delete('/api/data/:app/:collection/:id', (ctx) => {
    const c = collection(ctx);
    const { id } = ctx.params;
    if (!c.items[id]) throw new HttpError(404, 'Not found.');
    delete c.items[id];
    c.doc.save();
    changed(ctx, c, id, 'delete');
    return { ok: true };
  });
}
