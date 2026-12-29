// Formatting helpers. All dates and times use the person's local time zone (the browser's).
//   formatBytes(1536) -> "1.5 KB"      formatDate(new Date()) -> "29 Dec 2026" (locale order)
//   formatTime(d, { hour24: true }) -> "14:05"   formatRelative(Date.now() - 300000) -> "5 min ago"

function toDate(value) {
  if (value instanceof Date) return value;
  if (value == null || value === '') return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return '';
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v < 10 ? Math.round(v * 10) / 10 : Math.round(v)} ${units[i]}`;
}

// style: 'short' (29/12/2026), 'medium' (29 Dec 2026), 'long' (29 December 2026), 'full' (with weekday)
export function formatDate(value, { style = 'medium' } = {}) {
  const d = toDate(value);
  if (!d) return '';
  return new Intl.DateTimeFormat(undefined, { dateStyle: style }).format(d);
}

// hour24: true -> "14:05", false -> "2:05 PM", undefined -> the locale's habit. seconds: include seconds.
export function formatTime(value, { hour24, seconds = false } = {}) {
  const d = toDate(value);
  if (!d) return '';
  const opts = { hour: 'numeric', minute: '2-digit' };
  if (seconds) opts.second = '2-digit';
  if (hour24 === true) {
    opts.hourCycle = 'h23';
    opts.hour = '2-digit';
  } else if (hour24 === false) opts.hourCycle = 'h12';
  return new Intl.DateTimeFormat(undefined, opts).format(d);
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

// "just now", "5 min ago", "3 hours ago", "yesterday", "4 days ago", "in 10 min", "tomorrow"; older -> formatDate.
export function formatRelative(value, now = Date.now()) {
  const d = toDate(value);
  if (!d) return '';
  const nowDate = toDate(now);
  const diff = nowDate.getTime() - d.getTime(); // > 0 means in the past
  const past = diff >= 0;
  const abs = Math.abs(diff);
  const min = Math.round(abs / 60000);
  const ago = (s) => (past ? `${s} ago` : `in ${s}`);
  if (abs < 45000) return 'just now';
  if (min < 60) return ago(`${Math.max(1, min)} min`);
  const hours = Math.round(abs / 3600000);
  if (hours < 24 && (sameDay(d, nowDate) || hours < 6)) return ago(hours === 1 ? '1 hour' : `${hours} hours`);
  const dayStart = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((dayStart(nowDate) - dayStart(d)) / 86400000);
  if (days === 1) return 'yesterday';
  if (days === -1) return 'tomorrow';
  if (days === 0) return ago(hours === 1 ? '1 hour' : `${hours} hours`);
  if (Math.abs(days) < 7) return past ? `${days} days ago` : `in ${-days} days`;
  return formatDate(d);
}
