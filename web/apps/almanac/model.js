// Almanac model: local dates, repeating events, default times, reminders and .ics. Pure functions, no DOM.
// Timed events store `start`/`end` as ISO instants; all-day events store local dates 'YYYY-MM-DD'
// (`end` is the last day, inclusive). Everything is computed in the browser's local time zone.

export const pad = (n) => String(n).padStart(2, '0');
export const KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const DAY_MS = 86400000;

export function toKey(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function fromKey(k) {
  const [y, m, d] = String(k).split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
export function addDaysKey(k, n) {
  return toKey(addDays(fromKey(k), n));
}
export function dayDiff(aKey, bKey) {
  // Whole days from a to b (DST-safe: noon to noon).
  const a = fromKey(aKey); const b = fromKey(bKey);
  a.setHours(12); b.setHours(12);
  return Math.round((b - a) / DAY_MS);
}
export function hm(d) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function combine(key, time) {
  const d = fromKey(key);
  const [h, m] = String(time || '00:00').split(':').map(Number);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
}
export function startOfWeek(d, weekStart = 1) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - ((x.getDay() - weekStart + 7) % 7));
  return x;
}
export function daysInMonth(y, m) {
  return new Date(y, m + 1, 0).getDate();
}
// Weeks (arrays of 7 Dates) covering the month of `d`.
export function monthWeeks(d, weekStart = 1) {
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  let cur = startOfWeek(first, weekStart);
  const weeks = [];
  do {
    const w = [];
    for (let i = 0; i < 7; i++) { w.push(cur); cur = addDays(cur, 1); }
    weeks.push(w);
  } while (cur.getMonth() === d.getMonth());
  return weeks;
}
export function minutesOfDay(d) {
  return d.getHours() * 60 + d.getMinutes();
}

// Default start for a new event on `dayKey`: today -> the next full hour after now; another day -> 09:00.
export function defaultStart(dayKey, now = new Date()) {
  if (dayKey === toKey(now)) {
    const d = new Date(now);
    d.setMinutes(0, 0, 0);
    d.setHours(d.getHours() + 1); // 23:30 becomes 00:00 tomorrow, never a past time
    return d;
  }
  return combine(dayKey, '09:00');
}

// Normalise what the server holds (seeded all-day dates may come as ISO instants).
export function normEvent(ev) {
  const e = { repeat: 'none', reminder: null, location: '', notes: '', until: null, ...ev };
  if (e.allDay) {
    if (e.start && !KEY_RE.test(e.start)) e.start = toKey(new Date(e.start));
    if (e.end && !KEY_RE.test(e.end)) e.end = toKey(new Date(e.end));
    if (!e.end || e.end < e.start) e.end = e.start;
  } else {
    if (e.start && KEY_RE.test(e.start)) e.start = combine(e.start, '09:00').toISOString();
    if (!e.end || new Date(e.end) <= new Date(e.start)) e.end = new Date(new Date(e.start).getTime() + 3600000).toISOString();
  }
  if (e.until && !KEY_RE.test(e.until)) e.until = toKey(new Date(e.until));
  return e;
}

// The date key of the n-th repeat step from `baseKey`, or null when the rule skips it.
function stepKey(baseKey, repeat, n) {
  const b = fromKey(baseKey);
  if (repeat === 'daily') return addDaysKey(baseKey, n);
  if (repeat === 'weekly') return addDaysKey(baseKey, 7 * n);
  if (repeat === 'monthly') {
    const y = b.getFullYear() + Math.floor((b.getMonth() + n) / 12);
    const m = (b.getMonth() + n) % 12;
    return toKey(new Date(y, m, Math.min(b.getDate(), daysInMonth(y, m))));
  }
  if (repeat === 'yearly') {
    const y = b.getFullYear() + n;
    return toKey(new Date(y, b.getMonth(), Math.min(b.getDate(), daysInMonth(y, b.getMonth()))));
  }
  return n === 0 ? baseKey : null;
}

// Every occurrence of `ev` that overlaps [from, to) (Dates). Occurrence: { ev, key, start, end, allDay }.
// Timed occurrences keep the wall-clock time of the first one (also across daylight saving).
export function occurrences(ev, from, to, limit = 4000) {
  const e = normEvent(ev);
  const out = [];
  const allDay = !!e.allDay;
  const s0 = allDay ? fromKey(e.start) : new Date(e.start);
  const baseKey = toKey(s0);
  const spanDays = allDay ? dayDiff(e.start, e.end) : 0;
  const durMs = allDay ? 0 : new Date(e.end) - s0;
  const time = hm(s0);
  const make = (key) => {
    if (allDay) return { ev: e, key, allDay, start: fromKey(key), end: fromKey(addDaysKey(key, spanDays + 1)) };
    const start = combine(key, time);
    return { ev: e, key, allDay, start, end: new Date(start.getTime() + durMs) };
  };
  const rep = e.repeat || 'none';
  if (rep === 'none') {
    const o = make(baseKey);
    if (o.start < to && o.end > from) out.push(o);
    return out;
  }
  const untilKey = e.until || null;
  const fromKeyStr = toKey(addDays(from, -Math.max(spanDays, Math.ceil(durMs / DAY_MS)) - 1));
  // Jump close to the range for daily/weekly rules so old series stay cheap.
  let n = 0;
  if ((rep === 'daily' || rep === 'weekly' || rep === 'weekdays') && fromKeyStr > baseKey) {
    const gap = dayDiff(baseKey, fromKeyStr);
    n = rep === 'weekly' ? Math.floor(gap / 7) : rep === 'daily' ? gap : 0;
    if (rep === 'weekdays') n = Math.max(0, gap - 3);
  }
  for (let guard = 0; guard < limit; guard++, n++) {
    const key = rep === 'weekdays' ? addDaysKey(baseKey, n) : stepKey(baseKey, rep, n);
    if (!key) break;
    if (untilKey && key > untilKey) break;
    if (rep === 'weekdays') {
      const wd = fromKey(key).getDay();
      if (wd === 0 || wd === 6) continue;
    }
    const o = make(key);
    if (o.start >= to) break;
    if (o.end > from) out.push(o);
  }
  return out;
}

export function occurrencesAll(events, from, to) {
  const out = [];
  for (const ev of events) out.push(...occurrences(ev, from, to));
  out.sort((a, b) => (a.allDay === b.allDay ? a.start - b.start || (b.end - b.start) - (a.end - a.start) : a.allDay ? -1 : 1));
  return out;
}

// When the reminder of an occurrence fires: timed -> start minus minutes; all-day -> 09:00 of the day minus minutes.
export function reminderTime(occ, minutes) {
  const base = occ.allDay ? combine(occ.key, '09:00') : occ.start;
  return new Date(base.getTime() - (Number(minutes) || 0) * 60000);
}

// The next occurrence whose reminder is still ahead of `now`, or null.
export function nextReminder(ev, now = new Date()) {
  const e = normEvent(ev);
  if (e.reminder === null || e.reminder === undefined || e.reminder === '') return null;
  const from = new Date(now.getTime() - 2 * DAY_MS);
  const to = new Date(now.getTime() + 800 * DAY_MS);
  for (const o of occurrences(e, from, to)) {
    const at = reminderTime(o, e.reminder);
    if (at > now) return { occ: o, at };
  }
  return null;
}

// The repeat rule the reminders server can keep by itself (so every occurrence fires with Almanac closed),
// or 'none' when only the next occurrence's reminder can be sent (Until, a reminder on another day of a
// weekdays/monthly/yearly series, or a day of month the server would shift such as the 29th to 31st).
export function serverRepeat(ev, nx) {
  const e = normEvent(ev);
  if (!nx || e.until || !e.repeat || e.repeat === 'none') return 'none';
  if (e.repeat === 'daily' || e.repeat === 'weekly') return e.repeat;
  const sameDay = toKey(nx.at) === nx.occ.key;
  if (!sameDay) return 'none';
  if (e.repeat === 'weekdays') return 'weekdays';
  const baseDay = (e.allDay ? fromKey(e.start) : new Date(e.start)).getDate();
  return baseDay <= 28 ? e.repeat : 'none';
}

// Laying out timed occurrences of one day in columns so overlapping ones sit side by side.
export function layoutDay(occs) {
  const items = occs.slice().sort((a, b) => a.top - b.top || b.bottom - a.bottom);
  const groups = [];
  let cur = null;
  for (const it of items) {
    if (!cur || it.top >= cur.end) { cur = { end: it.bottom, items: [] }; groups.push(cur); }
    cur.end = Math.max(cur.end, it.bottom);
    cur.items.push(it);
  }
  for (const g of groups) {
    const cols = [];
    for (const it of g.items) {
      let c = cols.findIndex((bottom) => bottom <= it.top);
      if (c === -1) { c = cols.length; cols.push(0); }
      cols[c] = it.bottom;
      it.col = c;
    }
    for (const it of g.items) it.cols = cols.length;
  }
  return items;
}

export function matchesQuery(ev, q) {
  const s = q.trim().toLowerCase();
  if (!s) return false;
  return [ev.title, ev.location, ev.notes].some((x) => String(x || '').toLowerCase().includes(s));
}

// ---------- iCalendar ----------
const RRULE = { daily: 'FREQ=DAILY', weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', weekly: 'FREQ=WEEKLY', monthly: 'FREQ=MONTHLY', yearly: 'FREQ=YEARLY' };
const icsEsc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const icsUnesc = (s) => String(s || '').replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c));
const utcStamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const dateStamp = (key) => key.replace(/-/g, '');
function fold(line) {
  const out = [];
  let s = line;
  while (s.length > 74) { out.push(s.slice(0, 74)); s = ' ' + s.slice(74); }
  out.push(s);
  return out.join('\r\n');
}

export function toICS(calendar, events, now = new Date()) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Studiolo//Almanac//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${icsEsc(calendar.name)}`];
  for (const raw of events) {
    const e = normEvent(raw);
    lines.push('BEGIN:VEVENT', `UID:${e.id}@studiolo.almanac`, `DTSTAMP:${utcStamp(now)}`);
    if (e.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${dateStamp(e.start)}`, `DTEND;VALUE=DATE:${dateStamp(addDaysKey(e.end, 1))}`);
    } else {
      lines.push(`DTSTART:${utcStamp(new Date(e.start))}`, `DTEND:${utcStamp(new Date(e.end))}`);
    }
    lines.push(`SUMMARY:${icsEsc(e.title)}`);
    if (e.location) lines.push(`LOCATION:${icsEsc(e.location)}`);
    if (e.notes) lines.push(`DESCRIPTION:${icsEsc(e.notes)}`);
    if (RRULE[e.repeat]) lines.push(`RRULE:${RRULE[e.repeat]}${e.until ? `;UNTIL=${dateStamp(e.until)}` : ''}`);
    if (e.reminder !== null && e.reminder !== undefined) {
      lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(e.title)}`, `TRIGGER:-PT${Number(e.reminder)}M`, 'END:VALARM');
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

function parseIcsDate(value, params) {
  const v = value.trim();
  if (/VALUE=DATE(?!-)/i.test(params) || /^\d{8}$/.test(v)) return { allDay: true, key: `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}` };
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(v);
  if (!m) return null;
  const [, y, mo, d, h, mi, s = '00', z] = m;
  const date = z ? new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s)) : new Date(+y, +mo - 1, +d, +h, +mi, +s); // TZID: read as local
  return { allDay: false, date };
}

// Returns events (without calendarId) from an .ics text. Unknown repeat rules import as single events.
export function parseICS(text) {
  const raw = String(text || '').replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const out = [];
  let cur = null;
  let inAlarm = false;
  for (const line of raw) {
    if (/^BEGIN:VEVENT/i.test(line)) { cur = {}; inAlarm = false; continue; }
    if (/^END:VEVENT/i.test(line)) {
      if (cur && cur.start) {
        const ev = { title: cur.title || 'Untitled event', allDay: cur.start.allDay, location: cur.location || '', notes: cur.notes || '', repeat: cur.repeat || 'none', until: cur.until || null, reminder: cur.reminder ?? null };
        if (cur.start.allDay) {
          ev.start = cur.start.key;
          ev.end = cur.end && cur.end.allDay ? addDaysKey(cur.end.key, -1) : cur.start.key;
          if (ev.end < ev.start) ev.end = ev.start;
        } else {
          ev.start = cur.start.date.toISOString();
          const end = cur.end && !cur.end.allDay ? cur.end.date : new Date(cur.start.date.getTime() + 3600000);
          ev.end = (end > cur.start.date ? end : new Date(cur.start.date.getTime() + 3600000)).toISOString();
        }
        out.push(ev);
      }
      cur = null;
      continue;
    }
    if (!cur) continue;
    if (/^BEGIN:VALARM/i.test(line)) { inAlarm = true; continue; }
    if (/^END:VALARM/i.test(line)) { inAlarm = false; continue; }
    const i = line.indexOf(':');
    if (i < 0) continue;
    const [name, ...params] = line.slice(0, i).split(';');
    const value = line.slice(i + 1);
    const N = name.toUpperCase();
    if (inAlarm) {
      if (N === 'TRIGGER') {
        const m = /^-?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/i.exec(value.trim());
        if (m) cur.reminder = ((+m[1] || 0) * 7 * 1440) + ((+m[2] || 0) * 1440) + ((+m[3] || 0) * 60) + (+m[4] || 0);
      }
      continue;
    }
    if (N === 'SUMMARY') cur.title = icsUnesc(value);
    else if (N === 'LOCATION') cur.location = icsUnesc(value);
    else if (N === 'DESCRIPTION') cur.notes = icsUnesc(value);
    else if (N === 'DTSTART') cur.start = parseIcsDate(value, params.join(';'));
    else if (N === 'DTEND') cur.end = parseIcsDate(value, params.join(';'));
    else if (N === 'RRULE') {
      const r = Object.fromEntries(value.split(';').map((p) => p.split('=')));
      const f = (r.FREQ || '').toUpperCase();
      const byday = (r.BYDAY || '').toUpperCase();
      const interval = Number(r.INTERVAL || 1);
      if (interval === 1 && !r.COUNT) {
        if (f === 'WEEKLY' && byday === 'MO,TU,WE,TH,FR') cur.repeat = 'weekdays';
        else if (f === 'DAILY' && !byday) cur.repeat = 'daily';
        else if (f === 'WEEKLY' && (!byday || byday.split(',').length === 1)) cur.repeat = 'weekly';
        else if (f === 'MONTHLY' && !byday) cur.repeat = 'monthly';
        else if (f === 'YEARLY' && !byday) cur.repeat = 'yearly';
      }
      if (cur.repeat && r.UNTIL) {
        const u = parseIcsDate(r.UNTIL, '');
        if (u) cur.until = u.allDay ? u.key : toKey(u.date);
      }
    }
  }
  return out;
}
