// Notification centre: one list per user (newest first, the last 200 are kept).
//   services.notify(userId, { title, body, app, action, level, silent }) -> stored item (null for an unknown user)
//     level: info | success | warning | error; action: { app, args } that the shell can open;
//     silent: true stores it without asking the shell to pop it up (Do Not Disturb does the same).
//   GET    /api/notifications              -> { items, unread }
//   POST   /api/notifications              -> item          (a client notifies its own user)
//   POST   /api/notifications/:id/read     -> { ok, unread }
//   POST   /api/notifications/read-all     -> { ok, unread }
//   DELETE /api/notifications/:id          -> { ok, unread }
//   DELETE /api/notifications              -> { ok, unread } (clear all)
// Events: `notification` = the stored item plus `silent` (true when asked for, or while the user's Do Not Disturb is on),
//         `notifications.changed` { unread } after every change, so every tab's bell badge updates.
import crypto from 'node:crypto';

const KEEP = 200;
const LEVELS = ['info', 'success', 'warning', 'error'];
const APP_RE = /^[a-z0-9][a-z0-9-]{0,31}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_TITLE = 200;
const MAX_BODY = 2000;
const MAX_ARGS_BYTES = 8 * 1024;

export default function notificationRoutes(router, s) {
  const { HttpError } = s;
  const docFor = (userId) => s.store.userDoc(userId, 'notifications', { items: [] });
  const unreadOf = (doc) => doc.data.items.reduce((n, x) => n + (x.read ? 0 : 1), 0);

  // strict = a client request (bad input is a 400); otherwise a server module (bad input is trimmed or dropped).
  function normalize(input, strict) {
    const bad = (message) => {
      if (strict) throw new HttpError(400, message);
    };
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      bad('Send a JSON object.');
      input = {};
    }
    const str = (v) => (v === undefined || v === null ? '' : String(v).trim());

    let title = str(input.title);
    if (strict && typeof input.title !== 'string') bad('A notification needs a title.');
    if (!title) bad('A notification needs a title.');
    if (title.length > MAX_TITLE) bad(`Titles are at most ${MAX_TITLE} characters.`);
    title = title.slice(0, MAX_TITLE) || 'Studiolo';

    let body = str(input.body);
    if (input.body !== undefined && input.body !== null && typeof input.body !== 'string') bad('The body must be text.');
    if (body.length > MAX_BODY) bad(`The body is at most ${MAX_BODY} characters.`);
    body = body.slice(0, MAX_BODY);

    let app = str(input.app);
    if (app && !APP_RE.test(app)) {
      bad('app is an app id: lowercase letters, digits and dashes.');
      app = '';
    }

    let level = str(input.level) || 'info';
    if (!LEVELS.includes(level)) {
      bad(`level is one of ${LEVELS.join(', ')}.`);
      level = 'info';
    }

    let action = null;
    if (input.action !== undefined && input.action !== null) {
      const a = input.action;
      const args = a && a.args !== undefined && a.args !== null ? a.args : {};
      if (!a || typeof a !== 'object' || Array.isArray(a) || !APP_RE.test(String(a.app || ''))) {
        bad('action is { app, args } with an app id.');
      } else if (typeof args !== 'object' || Array.isArray(args)) {
        bad('action.args must be an object.');
      } else if (Buffer.byteLength(JSON.stringify(args)) > MAX_ARGS_BYTES) {
        bad('action.args is too large.');
      } else {
        action = { app: a.app, args };
      }
    }
    if (input.silent !== undefined && input.silent !== null && typeof input.silent !== 'boolean') bad('silent is true or false.');
    return { title, body, app, level, action, silent: input.silent === true };
  }

  function changed(userId, doc) {
    s.events.publish(userId, 'notifications.changed', { unread: unreadOf(doc) });
  }

  function store(userId, { silent: quiet, ...fields }) {
    const doc = docFor(userId);
    const item = {
      id: `n_${crypto.randomBytes(8).toString('hex')}`,
      ...fields,
      read: false,
      createdAt: new Date().toISOString(),
    };
    doc.data.items.unshift(item);
    if (doc.data.items.length > KEEP) doc.data.items.length = KEEP;
    doc.save();
    const silent = quiet || !!(s.getSettings && s.getSettings(userId).dnd);
    s.events.publish(userId, 'notification', { ...item, silent });
    changed(userId, doc);
    return item;
  }

  /** For other server modules: services.notify(userId, { title, body, app, action, level }). */
  s.notify = (userId, input = {}) => {
    if (!s.auth.getUser(userId)) return null;
    return store(userId, normalize(input, false));
  };

  function find(ctx) {
    const { id } = ctx.params;
    const doc = docFor(ctx.user.id);
    const item = ID_RE.test(id) ? doc.data.items.find((x) => x.id === id) : null;
    if (!item) throw new HttpError(404, 'No such notification.');
    return { doc, item };
  }

  router.get('/api/notifications', (ctx) => {
    const doc = docFor(ctx.user.id);
    return { items: doc.data.items, unread: unreadOf(doc) };
  });

  router.post('/api/notifications', async (ctx) => store(ctx.user.id, normalize(await ctx.body(), true)));

  router.post('/api/notifications/read-all', (ctx) => {
    const doc = docFor(ctx.user.id);
    let n = 0;
    for (const x of doc.data.items) {
      if (!x.read) {
        x.read = true;
        n += 1;
      }
    }
    if (n) doc.save();
    changed(ctx.user.id, doc);
    return { ok: true, unread: 0 };
  });

  router.post('/api/notifications/:id/read', (ctx) => {
    const { doc, item } = find(ctx);
    if (!item.read) {
      item.read = true;
      doc.save();
    }
    changed(ctx.user.id, doc);
    return { ok: true, unread: unreadOf(doc) };
  });

  router.delete('/api/notifications/:id', (ctx) => {
    const { doc, item } = find(ctx);
    doc.data.items = doc.data.items.filter((x) => x !== item);
    doc.save();
    changed(ctx.user.id, doc);
    return { ok: true, unread: unreadOf(doc) };
  });

  router.delete('/api/notifications', (ctx) => {
    const doc = docFor(ctx.user.id);
    doc.data.items = [];
    doc.save();
    changed(ctx.user.id, doc);
    return { ok: true, unread: 0 };
  });
}
