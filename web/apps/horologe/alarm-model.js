// Alarm rules: next ring time and the server reminders an alarm needs. Pure module.
export const DAYS = [
  { d: 1, short: 'Mon', long: 'Monday' }, { d: 2, short: 'Tue', long: 'Tuesday' }, { d: 3, short: 'Wed', long: 'Wednesday' },
  { d: 4, short: 'Thu', long: 'Thursday' }, { d: 5, short: 'Fri', long: 'Friday' }, { d: 6, short: 'Sat', long: 'Saturday' },
  { d: 0, short: 'Sun', long: 'Sunday' },
];

export function parseHM(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h > 23 || min > 59 ? null : { h, m: min };
}

const norm = (days) => [...new Set((days || []).map(Number).filter((d) => d >= 0 && d <= 6))].sort((a, b) => a - b);

// The next time after `now` the alarm rings (local time), or null for a bad time.
export function nextOccurrence(time, days, now = new Date()) {
  const hm = parseHM(time);
  if (!hm) return null;
  const set = norm(days);
  for (let i = 0; i <= 7; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, hm.h, hm.m, 0, 0);
    if (d <= now) continue;
    if (!set.length || set.includes(d.getDay())) return d;
  }
  return null;
}

// none | daily | weekdays | weekly | perday (several days: one weekly reminder per day)
export function repeatKind(days) {
  const s = norm(days);
  if (!s.length) return 'none';
  if (s.length === 7) return 'daily';
  if (s.join(',') === '1,2,3,4,5') return 'weekdays';
  if (s.length === 1) return 'weekly';
  return 'perday';
}

// Every reminder ref an alarm may own: its id, and one per weekday.
export const refIds = (id) => [id, ...[0, 1, 2, 3, 4, 5, 6].map((d) => `${id}-d${d}`)];
// The alarm a fired reminder belongs to ("abc-d3" and "abc-snooze" belong to "abc").
export const alarmIdOf = (refId) => String(refId || '').replace(/-(d[0-6]|snooze)$/, '');

// The reminders for an alarm: [{ refId, at: Date|null, repeat }]; at null removes that reminder.
export function reminderPlan(alarm, now = new Date()) {
  const plan = new Map(refIds(alarm.id).map((refId) => [refId, { refId, at: null, repeat: 'none' }]));
  if (alarm.on && parseHM(alarm.time)) {
    const kind = repeatKind(alarm.days);
    if (kind === 'perday') {
      for (const d of norm(alarm.days)) plan.set(`${alarm.id}-d${d}`, { refId: `${alarm.id}-d${d}`, at: nextOccurrence(alarm.time, [d], now), repeat: 'weekly' });
    } else {
      plan.set(alarm.id, { refId: alarm.id, at: nextOccurrence(alarm.time, alarm.days, now), repeat: kind });
    }
  }
  return [...plan.values()];
}

// "Every day", "Weekdays", "Mon, Wed", "Once".
export function daysText(days) {
  const s = norm(days);
  const kind = repeatKind(s);
  if (kind === 'none') return 'Once';
  if (kind === 'daily') return 'Every day';
  if (kind === 'weekdays') return 'Weekdays';
  if (s.join(',') === '0,6') return 'Weekends';
  return DAYS.filter((x) => s.includes(x.d)).map((x) => (s.length === 1 ? `Every ${x.long}` : x.short)).join(', ');
}

// "in 7 h 12 min", "in 3 min", "in 2 days"
export function untilText(at, now = new Date()) {
  const mins = Math.max(0, Math.round((at - now) / 60000));
  if (mins < 1) return 'in less than a minute';
  if (mins < 60) return `in ${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `in ${h} h${mins % 60 ? ` ${mins % 60} min` : ''}`;
  const d = Math.round(h / 24);
  return `in ${d} day${d === 1 ? '' : 's'}`;
}
