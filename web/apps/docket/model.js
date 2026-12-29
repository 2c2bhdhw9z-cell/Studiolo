// Pure helpers for Docket: local dates, views, sorting, repeats and reminder times. No DOM, no network.
import { toDateKey } from './parse.js';

export { toDateKey };

export const VIEWS = ['inbox', 'today', 'upcoming', 'overdue', 'completed'];
export const PRIORITY_LABELS = ['None', 'Low', 'Medium', 'High'];
export const REPEAT_LABELS = { none: 'Does not repeat', daily: 'Every day', weekdays: 'Every weekday', weekly: 'Every week', monthly: 'Every month' };
export const REMIND_OPTIONS = [
  { value: 'none', label: 'No reminder' },
  { value: '0', label: 'At the due time' },
  { value: '5', label: '5 minutes before' },
  { value: '10', label: '10 minutes before' },
  { value: '15', label: '15 minutes before' },
  { value: '30', label: '30 minutes before' },
  { value: '60', label: '1 hour before' },
  { value: '1440', label: '1 day before' },
];
export const DEFAULT_TIME = '09:00'; // reminders of tasks without a time

export function dateFromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function addDaysKey(key, n) {
  const d = dateFromKey(key);
  return toDateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}
/** Whole days from a to b (b - a). */
export function daysBetween(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

/** The task's due date as a local YYYY-MM-DD (seeded tasks may carry an ISO instant). */
export function dueKey(t) {
  const d = t?.due;
  if (!d) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
  const x = new Date(d);
  return Number.isNaN(x.getTime()) ? null : toDateKey(x);
}

/** The local Date of the task's due time (its time, or `fallback` for date-only tasks). */
export function dueAt(t, fallback = null) {
  const key = dueKey(t);
  if (!key) return null;
  const time = t.time || fallback;
  if (!time) return null;
  const [h, m] = time.split(':').map(Number);
  const d = dateFromKey(key);
  d.setHours(h, m, 0, 0);
  return d;
}

/** "2 days late", "1 day late", "25 min late", "3 h late", or null when the task is not late. */
export function lateness(t, now = new Date()) {
  if (!t || t.done) return null;
  const key = dueKey(t);
  if (!key) return null;
  const diff = daysBetween(key, toDateKey(now));
  if (diff > 0) return diff === 1 ? '1 day late' : `${diff} days late`;
  if (diff === 0 && t.time) {
    const mins = Math.floor((now - dueAt(t)) / 60_000);
    if (mins >= 1) return mins < 60 ? `${mins} min late` : `${Math.floor(mins / 60)} h late`;
  }
  return null;
}

export function isOverdue(t, now = new Date()) {
  return lateness(t, now) !== null;
}

/** "Today", "Tomorrow", "Yesterday", "Friday", "3 Jan", "3 Jan 2028". */
export function dueLabel(key, now = new Date()) {
  if (!key) return '';
  const diff = daysBetween(toDateKey(now), key);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  const d = dateFromKey(key);
  if (diff > 1 && diff < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
  const opts = { day: 'numeric', month: 'short' };
  if (d.getFullYear() !== now.getFullYear()) opts.year = 'numeric';
  return d.toLocaleDateString(undefined, opts);
}

export function dayHeading(key, now = new Date()) {
  const d = dateFromKey(key);
  const long = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const diff = daysBetween(toDateKey(now), key);
  if (diff === 0) return `Today · ${long}`;
  if (diff === 1) return `Tomorrow · ${long}`;
  return long;
}

/** Does task t belong in view v ({ kind, id })? Done tasks only show in Completed. */
export function inView(t, v, now = new Date()) {
  const today = toDateKey(now);
  const key = dueKey(t);
  switch (v.kind) {
    case 'completed': return !!t.done;
    case 'inbox': return !t.done && !t.listId;
    case 'today': return !t.done && !!key && key <= today;
    case 'upcoming': return !t.done && !!key && key >= today && key <= addDaysKey(today, 6);
    case 'overdue': return !t.done && isOverdue(t, now);
    case 'list': return !t.done && t.listId === v.id;
    case 'tag': return !t.done && (t.tags || []).includes(v.id);
    default: return false;
  }
}

/** Board scope: like inView, but done tasks of the same list, tag or inbox (or done today) are included. */
export function inBoard(t, v, now = new Date()) {
  if (!t.done) return inView(t, v, now);
  switch (v.kind) {
    case 'inbox': return !t.listId;
    case 'list': return t.listId === v.id;
    case 'tag': return (t.tags || []).includes(v.id);
    case 'completed': return true;
    default: return !!t.doneAt && toDateKey(new Date(t.doneAt)) === toDateKey(now);
  }
}

export function matches(t, q) {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  const hay = [t.title, t.notes, ...(t.tags || []).map((x) => '#' + x), ...(t.subtasks || []).map((x) => x.title)].join('\n').toLowerCase();
  return s.split(/\s+/).every((w) => hay.includes(w));
}

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
function byDue(a, b) {
  const ka = dueKey(a) || '9999-99-99';
  const kb = dueKey(b) || '9999-99-99';
  return ka.localeCompare(kb) || (a.time || '99:99').localeCompare(b.time || '99:99') || byOrder(a, b);
}
export const SORTS = {
  manual: byOrder,
  due: byDue,
  priority: (a, b) => (b.priority || 0) - (a.priority || 0) || byDue(a, b),
  title: (a, b) => String(a.title).localeCompare(String(b.title), undefined, { sensitivity: 'base', numeric: true }) || byOrder(a, b),
};
export const SORT_LABELS = { manual: 'Manual', due: 'Due date', priority: 'Priority', title: 'Title' };

/** The next due date of a repeating task: one step after its due date, and never on or before today. */
export function nextDue(key, repeat, now = new Date()) {
  const today = toDateKey(now);
  let d = dateFromKey(key || today);
  const anchor = d.getDate();
  const step = () => {
    if (repeat === 'daily') d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    else if (repeat === 'weekly') d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7);
    else if (repeat === 'weekdays') {
      do d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
      while (d.getDay() === 0 || d.getDay() === 6);
    } else if (repeat === 'monthly') {
      const first = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
      d = new Date(first.getFullYear(), first.getMonth(), Math.min(anchor, last));
    }
  };
  step();
  for (let i = 0; i < 5000 && toDateKey(d) <= today; i++) step();
  return toDateKey(d);
}

/** The instant a task's reminder should fire, or null for none. */
export function reminderAt(t) {
  if (!t || t.done || t.remind === null || t.remind === undefined || t.remind === 'none' || !dueKey(t)) return null;
  const at = dueAt(t, DEFAULT_TIME);
  return at ? new Date(at.getTime() - Number(t.remind) * 60_000) : null;
}

/** The fields a new task copied from a repeating one gets. */
export function nextOccurrence(t, now = new Date()) {
  const { id, createdAt, updatedAt, rev, done, doneAt, ...rest } = t;
  return {
    ...rest,
    due: nextDue(dueKey(t), t.repeat, now),
    done: false,
    doneAt: null,
    doing: false,
    subtasks: (t.subtasks || []).map((s) => ({ ...s, done: false })),
  };
}
