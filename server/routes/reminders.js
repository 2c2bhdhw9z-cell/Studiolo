// Reminders that fire on time even when the app that made them is closed.
//   POST   /api/reminders { at, title, body, app, action, repeat, ref, tz }  -> reminder
//   GET    /api/reminders[?status=scheduled|fired&refApp=&refCollection=&refId=] -> { items } (upcoming first)
//   GET    /api/reminders/:id                          -> reminder
//   PATCH  /api/reminders/:id { any of the fields }    -> reminder
//   DELETE /api/reminders/:id                          -> { ok }
//   DELETE /api/reminders?refApp=&refCollection=&refId= -> { ok, removed }   (every reminder of one thing)
//   PUT    /api/reminders/by-ref { ref, at, title, ... } -> { reminder, removed }
//          Creates or replaces the single reminder of `ref`. `at: null`, or a one-shot time that has
//          already passed, removes it instead and returns { reminder: null }.
//
// `at` is an absolute instant: ISO 8601 with Z or an offset ("2026-12-29T09:00:00+01:00").
// `repeat`: none | daily | weekdays | weekly | monthly | yearly. Repeats keep the same wall-clock time in
// `tz`, the user's IANA zone ("Europe/Rome"). When `tz` is not sent we use the X-Time-Zone request header,
// then the offset written in `at`, then UTC. The server's own time zone is never used.
// `ref` is { app, collection, id }: the calendar event, task or alarm the reminder belongs to.
//
// Due reminders call services.notify() and publish `reminder.fired` { ...reminder, dueAt, missed, notificationId }.
// One-shot reminders become status "fired"; repeating ones move to their next time. Every change publishes
// `reminders.changed` { op, id, reminder }. Reminders that came due while the server was off fire once at
// startup with "(missed at HH:MM)" in the notification body.
import crypto from 'node:crypto';

const REPEATS = ['none', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly'];
const APP_RE = /^[a-z0-9][a-z0-9-]{0,31}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})$/i;
const MAX_PER_USER = 1000;
const MAX_TITLE = 200;
const MAX_BODY = 2000;
const MAX_ARGS_BYTES = 8 * 1024;
const GRACE_MS = 60_000; // a time up to a minute in the past still counts as "now"
const LATE_MS = 60_000; // firing later than this (machine asleep, server busy) is reported as missed
const MAX_WAIT_MS = 10 * 60_000; // re-check at least every 10 minutes: below setTimeout's 24.8-day limit and safe if the clock jumps
const DAY_MS = 86_400_000;

// ---- Wall-clock arithmetic in a zone: an IANA name ("Europe/Rome", "UTC") or a fixed offset ("+01:00").
function fixedOffset(tz) {
  const m = /^([+-])(\d{2}):?(\d{2})$/.exec(tz);
  return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : null;
}

const formatters = new Map();
const WEEKDAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
function partsIn(ms, tz) {
  const fixed = fixedOffset(tz);
  if (fixed !== null) {
    const d = new Date(ms + fixed * 60_000);
    return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), s: d.getUTCSeconds(), ms: d.getUTCMilliseconds(), wd: d.getUTCDay() };
  }
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', weekday: 'short', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
    formatters.set(tz, f);
  }
  const p = {};
  for (const { type, value } of f.formatToParts(new Date(ms))) p[type] = value;
  return { y: Number(p.year), mo: Number(p.month), d: Number(p.day), h: Number(p.hour) % 24, mi: Number(p.minute), s: Number(p.second), ms: ((ms % 1000) + 1000) % 1000, wd: WEEKDAYS[p.weekday] };
}

function offsetAt(ms, tz) {
  const p = partsIn(ms, tz);
  return Math.round((Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s, p.ms) - ms) / 60_000);
}

function fromWall(p, tz) {
  const guess = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s, p.ms);
  const fixed = fixedOffset(tz);
  if (fixed !== null) return guess - fixed * 60_000;
  const first = guess - offsetAt(guess, tz) * 60_000;
  return guess - offsetAt(first, tz) * 60_000; // second pass settles daylight-saving changes
}

// One calendar date (no zone) moved by whole days, months or years, keeping the anchor day when it exists.
function calendarStep(p, repeat, anchorDay) {
  const at = (y, mo0, d) => {
    const n = new Date(Date.UTC(y, mo0, d));
    return { y: n.getUTCFullYear(), mo: n.getUTCMonth() + 1, d: n.getUTCDate(), wd: n.getUTCDay() };
  };
  const daysIn = (y, mo0) => new Date(Date.UTC(y, mo0 + 1, 0)).getUTCDate();
  switch (repeat) {
    case 'daily': return at(p.y, p.mo - 1, p.d + 1);
    case 'weekly': return at(p.y, p.mo - 1, p.d + 7);
    case 'weekdays': {
      let n = at(p.y, p.mo - 1, p.d + 1);
      while (n.wd === 0 || n.wd === 6) n = at(n.y, n.mo - 1, n.d + 1);
      return n;
    }
    case 'monthly': {
      const y = p.y + Math.floor(p.mo / 12);
      const mo0 = p.mo % 12;
      return at(y, mo0, Math.min(anchorDay, daysIn(y, mo0)));
    }
    case 'yearly': return at(p.y + 1, p.mo - 1, Math.min(anchorDay, daysIn(p.y + 1, p.mo - 1)));
    default: return null;
  }
}

/** The first occurrence of a repeating reminder strictly after `afterMs`, stepping from the occurrence at `fromMs`. */
function nextOccurrence(r, fromMs, afterMs) {
  const anchor = partsIn(Date.parse(r.startAt), r.tz);
  let day = partsIn(fromMs, r.tz);
  for (let i = 0; i < 200_000; i++) {
    day = calendarStep(day, r.repeat, anchor.d);
    if (!day) return NaN;
    const t = fromWall({ ...day, h: anchor.h, mi: anchor.mi, s: anchor.s, ms: anchor.ms }, r.tz);
    if (t > afterMs) return t;
  }
  return NaN;
}

function validZone(tz) {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return false;
  if (fixedOffset(tz) !== null) return Math.abs(fixedOffset(tz)) <= 14 * 60;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export default function reminderRoutes(router, s) {
  const { HttpError } = s;
  const docs = new Map(); // userId -> JsonDoc { items: { id: reminder } }
  let timer = null;

  function docFor(userId) {
    let d = docs.get(userId);
    if (!d) {
      d = s.store.userDoc(userId, 'reminders', { items: {} });
      if (!d.data.items || typeof d.data.items !== 'object') d.data.items = {};
      docs.set(userId, d);
    }
    return d;
  }

  const iso = (ms) => new Date(ms).toISOString();
  const clock = (ms, tz, userId) => {
    const p = partsIn(ms, tz);
    const mm = String(p.mi).padStart(2, '0');
    const h24 = s.getSettings ? s.getSettings(userId).clock24 !== false : true;
    return h24 ? `${String(p.h).padStart(2, '0')}:${mm}` : `${p.h % 12 || 12}:${mm} ${p.h < 12 ? 'AM' : 'PM'}`;
  };

  // ---- Input checks (client requests: every problem is a plain-words 400).
  function text(v, max, label) {
    if (v === undefined || v === null) return '';
    if (typeof v !== 'string') throw new HttpError(400, `${label} must be text.`);
    const t = v.trim();
    if (t.length > max) throw new HttpError(400, `${label} is at most ${max} characters.`);
    return t;
  }

  function parseAt(v) {
    if (typeof v !== 'string' || !ISO_RE.test(v.trim())) {
      throw new HttpError(400, 'Give "at" as an ISO time with a zone, for example 2026-12-29T09:00:00Z or 2026-12-29T10:00:00+01:00.');
    }
    const ms = Date.parse(v.trim());
    const year = new Date(ms).getUTCFullYear();
    if (!Number.isFinite(ms) || year < 2000 || year > 2200) throw new HttpError(400, 'That is not a real date and time.');
    return ms;
  }

  function parseRef(v) {
    if (v === undefined || v === null) return null;
    if (typeof v !== 'object' || Array.isArray(v)) throw new HttpError(400, 'ref is { app, collection, id }.');
    const app = String(v.app ?? '');
    const collection = v.collection === undefined || v.collection === null ? '' : String(v.collection);
    const id = v.id === undefined || v.id === null ? '' : String(v.id);
    if (!APP_RE.test(app)) throw new HttpError(400, 'ref.app is an app id: lowercase letters, digits and dashes.');
    if (collection && !APP_RE.test(collection)) throw new HttpError(400, 'ref.collection is lowercase letters, digits and dashes.');
    if (!id || id.length > 200) throw new HttpError(400, 'ref.id is required (at most 200 characters).');
    return { app, collection, id };
  }

  function parseAction(v) {
    if (v === undefined || v === null) return null;
    const args = v && v.args !== undefined && v.args !== null ? v.args : {};
    if (typeof v !== 'object' || Array.isArray(v) || !APP_RE.test(String(v.app || ''))) throw new HttpError(400, 'action is { app, args } with an app id.');
    if (typeof args !== 'object' || Array.isArray(args)) throw new HttpError(400, 'action.args must be an object.');
    if (Buffer.byteLength(JSON.stringify(args)) > MAX_ARGS_BYTES) throw new HttpError(400, 'action.args is too large.');
    return { app: v.app, args };
  }

  function defaultZone(ctx, atText) {
    const header = String(ctx.req.headers['x-time-zone'] || '');
    if (validZone(header)) return header;
    const m = /(Z|[+-]\d{2}:?\d{2})$/i.exec(String(atText || '').trim());
    if (m && m[1].toUpperCase() !== 'Z' && validZone(m[1])) return m[1];
    return 'UTC';
  }

  const sameRef = (a, b) => !!a && !!b && a.app === b.app && a.collection === b.collection && a.id === b.id;

  /**
   * Apply client fields to a new or existing reminder. Returns the reminder, or null when the result
   * is a one-shot time in the past and `pastIsRemoval` is set (used by PUT /by-ref).
   */
  function build(ctx, input, prev, { pastIsRemoval = false } = {}) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new HttpError(400, 'Send a JSON object.');
    const now = Date.now();
    const r = prev
      ? { ...prev }
      : { id: `r_${crypto.randomBytes(8).toString('hex')}`, status: 'scheduled', createdAt: iso(now), lastFiredAt: null, firedCount: 0 };
    const has = (k) => Object.prototype.hasOwnProperty.call(input, k);

    if (has('title') || !prev) r.title = text(input.title, MAX_TITLE, 'The title') || 'Reminder';
    if (has('body') || !prev) r.body = text(input.body, MAX_BODY, 'The body');
    if (has('app') || !prev) {
      const app = input.app === undefined || input.app === null ? '' : String(input.app);
      if (app && !APP_RE.test(app)) throw new HttpError(400, 'app is an app id: lowercase letters, digits and dashes.');
      r.app = app;
    }
    if (has('action') || !prev) r.action = parseAction(input.action);
    if (has('ref') || !prev) r.ref = parseRef(input.ref);

    let timing = !prev;
    if (has('repeat') || !prev) {
      const repeat = input.repeat === undefined || input.repeat === null || input.repeat === '' ? 'none' : input.repeat;
      if (!REPEATS.includes(repeat)) throw new HttpError(400, `repeat is one of ${REPEATS.join(', ')}.`);
      if (repeat !== r.repeat) timing = true;
      r.repeat = repeat;
    }
    if (has('at')) {
      r.startAt = iso(parseAt(input.at));
      timing = true;
    } else if (!prev) {
      throw new HttpError(400, 'A reminder needs a time ("at").');
    }
    // The zone: sent explicitly (kept until changed), or guessed again whenever the time changes.
    if (has('tz') && input.tz) {
      if (!validZone(input.tz)) throw new HttpError(400, 'tz is a time zone such as "Europe/Rome" or "+01:00".');
      if (input.tz !== r.tz) timing = true;
      r.tz = input.tz;
      r.tzSent = true;
    } else if (!prev || has('tz') || (has('at') && !prev.tzSent)) {
      const tz = defaultZone(ctx, has('at') ? input.at : r.startAt);
      if (tz !== r.tz) timing = true;
      r.tz = tz;
      r.tzSent = false;
    }

    if (timing) {
      // Turning a repeating reminder into a one-shot without a new time keeps its upcoming time.
      if (prev && !has('at') && r.repeat === 'none' && prev.repeat !== 'none' && Number.isFinite(Date.parse(prev.at))) {
        r.startAt = prev.at;
      }
      let at = Date.parse(r.startAt);
      if (r.repeat !== 'none') {
        if (r.repeat === 'weekdays') {
          const wd = partsIn(at, r.tz).wd;
          if (wd === 0 || wd === 6) at = nextOccurrence(r, at, at);
        }
        if (at < now - GRACE_MS) at = nextOccurrence(r, at, now);
        if (!Number.isFinite(at)) throw new HttpError(400, 'Could not work out the next time for that repeat.');
      } else if (at < now - GRACE_MS) {
        if (pastIsRemoval) return null;
        throw new HttpError(400, 'That time has already passed. Pick a time in the future.');
      }
      r.at = iso(at);
      r.status = 'scheduled';
    }
    r.updatedAt = iso(now);
    return r;
  }

  function publishChange(userId, op, id, reminder) {
    s.events.publish(userId, 'reminders.changed', { op, id, reminder: reminder || null });
  }

  function owned(ctx) {
    const { id } = ctx.params;
    const doc = docFor(ctx.user.id);
    const r = ID_RE.test(id) ? doc.data.items[id] : null;
    if (!r) throw new HttpError(404, 'No such reminder.');
    return { doc, r };
  }

  function sorted(items) {
    const t = (x) => Date.parse(x.at) || 0;
    const up = items.filter((x) => x.status === 'scheduled').sort((a, b) => t(a) - t(b));
    const done = items
      .filter((x) => x.status !== 'scheduled')
      .sort((a, b) => (Date.parse(b.lastFiredAt) || 0) - (Date.parse(a.lastFiredAt) || 0));
    return [...up, ...done];
  }

  function refFilter(q) {
    return (x) =>
      (!q.refApp || x.ref?.app === q.refApp) &&
      (!q.refCollection || x.ref?.collection === q.refCollection) &&
      (!q.refId || x.ref?.id === q.refId);
  }

  // ---- Scheduler: one timer for the earliest due reminder of every user, re-armed after every change.
  function arm() {
    if (timer) clearTimeout(timer);
    timer = null;
    let next = Infinity;
    for (const doc of docs.values()) {
      for (const r of Object.values(doc.data.items)) {
        if (r.status !== 'scheduled') continue;
        const t = Date.parse(r.at);
        if (t < next) next = t;
      }
    }
    if (next === Infinity) return;
    timer = setTimeout(() => tick(false), Math.max(0, Math.min(next - Date.now(), MAX_WAIT_MS)));
  }

  function fire(userId, doc, r, missed) {
    const dueMs = Date.parse(r.at);
    const dueAt = r.at;
    // Update the reminder first, so a failure below can never make it fire in a loop.
    if (r.repeat !== 'none') {
      const next = nextOccurrence(r, dueMs, Date.now());
      if (Number.isFinite(next)) r.at = iso(next);
      else r.status = 'fired';
    } else {
      r.status = 'fired';
    }
    r.lastFiredAt = iso(Date.now());
    r.firedCount = (r.firedCount || 0) + 1;
    r.updatedAt = r.lastFiredAt;
    doc.save();

    let notification = null;
    try {
      const note = missed ? `(missed at ${clock(dueMs, r.tz, userId)})` : '';
      notification = s.notify
        ? s.notify(userId, {
          title: r.title,
          body: [r.body, note].filter(Boolean).join(' '),
          app: r.app || r.ref?.app || '',
          action: r.action || (r.ref ? { app: r.ref.app, args: { ref: r.ref } } : null),
          level: 'info',
        })
        : null;
    } catch (err) {
      console.error(`[reminders] could not notify for ${r.id}:`, err);
    }
    s.events.publish(userId, 'reminder.fired', { ...r, dueAt, missed, notificationId: notification?.id || null });
    publishChange(userId, 'fired', r.id, r);
  }

  function tick(startup) {
    timer = null;
    const now = Date.now();
    for (const [userId, doc] of docs) {
      if (!s.auth.getUser(userId)) continue;
      for (const r of Object.values(doc.data.items)) {
        if (r.status !== 'scheduled') continue;
        const due = Date.parse(r.at);
        if (!(due <= now)) continue;
        fire(userId, doc, r, startup || now - due > LATE_MS);
      }
    }
    arm();
  }

  s.bus.once('server:ready', () => {
    for (const userId of Object.keys(s.auth.users.data.byId)) docFor(userId);
    tick(true); // everything that came due while the server was off fires once now, marked as missed
  });

  // ---- Routes
  router.get('/api/reminders', (ctx) => {
    const q = ctx.query;
    let items = Object.values(docFor(ctx.user.id).data.items).filter(refFilter(q));
    if (q.status) items = items.filter((x) => x.status === q.status);
    return { items: sorted(items) };
  });

  router.post('/api/reminders', async (ctx) => {
    const doc = docFor(ctx.user.id);
    if (Object.keys(doc.data.items).length >= MAX_PER_USER) throw new HttpError(413, `You can keep at most ${MAX_PER_USER} reminders.`);
    const r = build(ctx, await ctx.body(), null);
    doc.data.items[r.id] = r;
    doc.save();
    publishChange(ctx.user.id, 'create', r.id, r);
    arm();
    return r;
  });

  router.put('/api/reminders/by-ref', async (ctx) => {
    const input = await ctx.body();
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new HttpError(400, 'Send a JSON object.');
    const ref = parseRef(input.ref);
    if (!ref) throw new HttpError(400, 'ref is required: { app, collection, id }.');
    const doc = docFor(ctx.user.id);
    const existing = Object.values(doc.data.items).filter((x) => sameRef(x.ref, ref));
    const [keep, ...extra] = existing;
    let reminder = null;
    if (input.at !== null && input.at !== undefined) {
      if (!keep && Object.keys(doc.data.items).length >= MAX_PER_USER) throw new HttpError(413, `You can keep at most ${MAX_PER_USER} reminders.`);
      // Replace: start from a fresh reminder but keep the id and creation time of the old one.
      const fresh = build(ctx, { ...input, ref }, null, { pastIsRemoval: true });
      if (fresh && keep) {
        fresh.id = keep.id;
        fresh.createdAt = keep.createdAt;
        fresh.firedCount = keep.firedCount || 0;
        fresh.lastFiredAt = keep.lastFiredAt || null;
      }
      reminder = fresh;
    }
    let removed = 0;
    for (const x of reminder ? extra : existing) {
      delete doc.data.items[x.id];
      publishChange(ctx.user.id, 'delete', x.id);
      removed += 1;
    }
    if (reminder) {
      doc.data.items[reminder.id] = reminder;
      publishChange(ctx.user.id, keep ? 'update' : 'create', reminder.id, reminder);
    }
    doc.save();
    arm();
    return { reminder, removed };
  });

  router.get('/api/reminders/:id', (ctx) => owned(ctx).r);

  router.patch('/api/reminders/:id', async (ctx) => {
    const { doc, r } = owned(ctx);
    const next = build(ctx, await ctx.body(), r);
    doc.data.items[r.id] = next;
    doc.save();
    publishChange(ctx.user.id, 'update', r.id, next);
    arm();
    return next;
  });

  router.delete('/api/reminders/:id', (ctx) => {
    const { doc, r } = owned(ctx);
    delete doc.data.items[r.id];
    doc.save();
    publishChange(ctx.user.id, 'delete', r.id);
    arm();
    return { ok: true };
  });

  router.delete('/api/reminders', (ctx) => {
    const q = ctx.query;
    if (!q.refApp || !q.refId) throw new HttpError(400, 'Say which thing: ?refApp=&refCollection=&refId=');
    const doc = docFor(ctx.user.id);
    const gone = Object.values(doc.data.items).filter(refFilter(q));
    for (const x of gone) {
      delete doc.data.items[x.id];
      publishChange(ctx.user.id, 'delete', x.id);
    }
    if (gone.length) doc.save();
    arm();
    return { ok: true, removed: gone.length };
  });
}

// Exported for tests and for other modules that need the same repeat rules.
export const _time = { partsIn, fromWall, nextOccurrence, calendarStep, validZone, DAY_MS };
