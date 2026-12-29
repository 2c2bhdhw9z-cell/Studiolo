// Natural-language quick add for Docket (also used by the command bar).
//   parseTask('Pay rent tomorrow 9am !high #home @Personal', now)
//   -> { title: 'Pay rent', due: '2026-12-30', time: '09:00', priority: 3, tags: ['home'], list: 'Personal',
//        repeat: 'none', parts: [{ kind, text, value, start, end }, ...] }
// Dates are local calendar dates (YYYY-MM-DD) and times local wall-clock times (HH:MM) of `now`'s zone.
// Numeric dates are month/day (12/3 = 3 December) unless the first number is above 12 (25/12) or
// `opts.dayFirst` is true. A date that has already passed this year means next year.
// A bare "at 5" means 17:00 for 1 to 6 and the morning for 7 to 11 (people rarely mean 5 in the morning).

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_RE = '(sunday|monday|tuesday|wednesday|thursday|friday|saturday|mon|tues?|thu(?:rs?)?|fri)';
const NUMBERS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const PARTS_OF_DAY = { morning: '09:00', afternoon: '15:00', evening: '19:00', night: '20:00' };
const PRIORITIES = { high: 3, hi: 3, h: 3, 3: 3, medium: 2, med: 2, m: 2, 2: 2, low: 1, lo: 1, l: 1, 1: 1, none: 0, 0: 0 };

const pad = (n) => String(n).padStart(2, '0');
export const toDateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const dayIndex = (word) => DAYS.findIndex((d) => d.startsWith(word.slice(0, 3).toLowerCase()));
const monthIndex = (word) => MONTHS.indexOf(word.slice(0, 3).toLowerCase());

/** The next date (after today, or today too when `allowToday`) that falls on weekday `wd`. */
function nextWeekday(today, wd, allowToday = false) {
  let diff = (wd - today.getDay() + 7) % 7;
  if (diff === 0 && !allowToday) diff = 7;
  return addDays(today, diff);
}

/** A valid local date, or null (31 February is not a date). */
function makeDate(y, m, d) {
  const date = new Date(y, m, d);
  return date.getFullYear() === y && date.getMonth() === m && date.getDate() === d ? date : null;
}

/** Day and month without a year: this year, or next year when it has already passed. */
function upcoming(today, m, d) {
  const date = makeDate(today.getFullYear(), m, d);
  if (date && date >= today) return date;
  return makeDate(today.getFullYear() + 1, m, d);
}

function fullYear(y) {
  if (y === undefined) return undefined;
  const n = Number(y);
  return n < 100 ? 2000 + n : n;
}

function hhmm(h, m = 0) {
  return h >= 0 && h <= 23 && m >= 0 && m <= 59 ? `${pad(h)}:${pad(m)}` : null;
}

function twelveHour(h, m, suffix) {
  if (h < 1 || h > 12) return null;
  const pm = suffix.startsWith('p');
  return hhmm((h % 12) + (pm ? 12 : 0), m);
}

// Each rule: a regex (global, case-insensitive) and a handler that returns { kind, value } or null to skip.
// Rules run in order on the text; a matched span is blanked so later rules cannot use it again.
function rules(today, now, opts) {
  const T = (s) => new RegExp(s, 'giu');
  return [
    {
      re: T('(?<=^|\\s)#([\\p{L}\\p{N}_][\\p{L}\\p{N}_\\-/]*)'),
      fn: (m) => ({ kind: 'tag', value: m[1].toLowerCase() }),
    },
    {
      re: T('(?<=^|\\s)@([\\p{L}\\p{N}_][\\p{L}\\p{N}_\\-]*)'),
      fn: (m) => ({ kind: 'list', value: m[1] }),
    },
    {
      re: T('(?<=^|\\s)!(high|hi|h|medium|med|m|low|lo|l|none|[0-3])(?=\\s|$)'),
      fn: (m) => ({ kind: 'priority', value: PRIORITIES[m[1].toLowerCase()] }),
    },
    {
      re: T('(?<=^|\\s)(!{1,3})(?=\\s|$)'),
      fn: (m) => ({ kind: 'priority', value: m[1].length }),
    },
    {
      re: T(`\\b(?:every\\s+(day|weekday|week|month|${DAY_RE})|(daily|weekdays|weekly|monthly))\\b`),
      fn: (m) => {
        const w = (m[1] || m[3]).toLowerCase();
        if (w === 'day' || w === 'daily') return { kind: 'repeat', value: 'daily' };
        if (w === 'weekday' || w === 'weekdays') return { kind: 'repeat', value: 'weekdays' };
        if (w === 'week' || w === 'weekly') return { kind: 'repeat', value: 'weekly' };
        if (w === 'month' || w === 'monthly') return { kind: 'repeat', value: 'monthly' };
        return { kind: 'repeat', value: 'weekly', weekday: dayIndex(w) };
      },
    },
    {
      re: T('\\bin\\s+(\\d{1,3}|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\\s+(minutes?|mins?|hours?|hrs?|days?|weeks?|wks?|months?)\\b'),
      fn: (m) => {
        const n = /^\d/.test(m[1]) ? Number(m[1]) : NUMBERS[m[1].toLowerCase()];
        const unit = m[2].toLowerCase();
        if (unit.startsWith('min') || unit.startsWith('h')) {
          const at = new Date(now.getTime() + n * (unit.startsWith('h') ? 3_600_000 : 60_000));
          return { kind: 'date', value: toDateKey(at), time: hhmm(at.getHours(), at.getMinutes()) };
        }
        if (unit.startsWith('d')) return { kind: 'date', value: toDateKey(addDays(today, n)) };
        if (unit.startsWith('w')) return { kind: 'date', value: toDateKey(addDays(today, 7 * n)) };
        const d = new Date(today.getFullYear(), today.getMonth() + n, 1);
        const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
        return { kind: 'date', value: toDateKey(new Date(d.getFullYear(), d.getMonth(), Math.min(today.getDate(), last))) };
      },
    },
    {
      re: T('\\b(next\\s+week|next\\s+month|next\\s+weekend|this\\s+weekend|weekend)\\b'),
      fn: (m) => {
        const w = m[1].toLowerCase().replace(/\s+/g, ' ');
        if (w === 'next week') return { kind: 'date', value: toDateKey(nextWeekday(today, 1)) };
        if (w === 'next month') return { kind: 'date', value: toDateKey(new Date(today.getFullYear(), today.getMonth() + 1, 1)) };
        if (w === 'next weekend') return { kind: 'date', value: toDateKey(addDays(nextWeekday(today, 6, true), 7)) };
        return { kind: 'date', value: toDateKey(nextWeekday(today, 6, true)) };
      },
    },
    {
      re: T('\\b(?:(?:on|by|due|for)\\s+)?(today|tonight|tomorrow|tmrw?|tomorow|day\\s+after\\s+tomorrow)(?:\\s+(morning|afternoon|evening|night))?\\b'),
      fn: (m) => {
        const w = m[1].toLowerCase().replace(/\s+/g, ' ');
        if (w === 'tonight') return { kind: 'date', value: toDateKey(today), time: PARTS_OF_DAY.night, evening: true };
        const offset = w === 'today' ? 0 : w === 'day after tomorrow' ? 2 : 1;
        const part = m[2]?.toLowerCase();
        return { kind: 'date', value: toDateKey(addDays(today, offset)), time: part ? PARTS_OF_DAY[part] : undefined, evening: part === 'evening' || part === 'night' || part === 'afternoon' };
      },
    },
    {
      re: T(`\\b(?:(on|by|due|next|this|coming)\\s+)?${DAY_RE}(?:\\s+(morning|afternoon|evening|night))?\\b`),
      fn: (m) => {
        const wd = dayIndex(m[2]);
        if (wd < 0) return null;
        const prefix = (m[1] || '').toLowerCase();
        const part = m[3]?.toLowerCase();
        const date = nextWeekday(today, wd, prefix === 'this');
        return { kind: 'date', value: toDateKey(date), time: part ? PARTS_OF_DAY[part] : undefined, evening: part === 'evening' || part === 'night' || part === 'afternoon' };
      },
    },
    {
      re: T('\\b(?:(?:on|by|due)\\s+)?(\\d{4})-(\\d{2})-(\\d{2})\\b'),
      fn: (m) => {
        const date = makeDate(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        return date ? { kind: 'date', value: toDateKey(date) } : null;
      },
    },
    {
      re: T('(?<![\\d/])(?:(?:on|by|due)\\s+)?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?(?![\\d/])'),
      fn: (m) => {
        let a = Number(m[1]);
        let b = Number(m[2]);
        let [month, day] = opts.dayFirst ? [b, a] : [a, b];
        if (month > 12 && day <= 12) [month, day] = [day, month];
        const y = fullYear(m[3]);
        const date = y ? makeDate(y, month - 1, day) : upcoming(today, month - 1, day);
        return date ? { kind: 'date', value: toDateKey(date) } : null;
      },
    },
    {
      re: T(`\\b(?:(?:on|by|due)\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_RE}\\.?(?:,?\\s+(\\d{4}))?\\b`),
      fn: (m) => {
        const y = fullYear(m[3]);
        const date = y ? makeDate(y, monthIndex(m[2]), Number(m[1])) : upcoming(today, monthIndex(m[2]), Number(m[1]));
        return date ? { kind: 'date', value: toDateKey(date) } : null;
      },
    },
    {
      re: T(`\\b(?:(?:on|by|due)\\s+)?${MONTH_RE}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?\\b`),
      fn: (m) => {
        const y = fullYear(m[3]);
        const date = y ? makeDate(y, monthIndex(m[1]), Number(m[2])) : upcoming(today, monthIndex(m[1]), Number(m[2]));
        return date ? { kind: 'date', value: toDateKey(date) } : null;
      },
    },
    {
      re: T('\\b(?:at\\s+|@\\s*)?(\\d{1,2})(?::([0-5]\\d))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)(?=\\s|$|[,.;!?])'),
      fn: (m) => {
        const t = twelveHour(Number(m[1]), Number(m[2] || 0), m[3].toLowerCase());
        return t ? { kind: 'time', value: t } : null;
      },
    },
    {
      re: T('\\b(?:at\\s+)?([01]?\\d|2[0-3]):([0-5]\\d)\\b'),
      fn: (m) => ({ kind: 'time', value: hhmm(Number(m[1]), Number(m[2])), bare: Number(m[1]) <= 12 }),
    },
    {
      re: T('\\b(?:at\\s+)?(noon|midday|midnight)\\b'),
      fn: (m) => ({ kind: 'time', value: m[1].toLowerCase() === 'midnight' ? '00:00' : '12:00' }),
    },
    {
      re: T('\\bat\\s+(\\d{1,2})(?![\\d:/.])\\b'),
      fn: (m) => {
        const h = Number(m[1]);
        if (h > 23) return null;
        return { kind: 'time', value: hhmm(h >= 1 && h <= 6 ? h + 12 : h), bare: h <= 12 };
      },
    },
  ];
}

export function parseTask(text, now = new Date(), opts = {}) {
  const source = String(text ?? '');
  const today = startOfDay(now);
  const result = { title: '', due: null, time: null, priority: 0, tags: [], list: null, repeat: 'none', parts: [] };
  let work = source;
  let partTime = null; // a time implied by "tonight" or "tomorrow evening"
  let evening = false;
  let repeatWeekday = -1;
  let timePart = null;

  for (const rule of rules(today, now, opts)) {
    rule.re.lastIndex = 0;
    const found = [...work.matchAll(rule.re)];
    for (const m of found) {
      const out = rule.fn(m);
      if (!out || out.value === null || out.value === undefined) continue;
      if (out.kind === 'date' && result.due) continue; // the first date wins; later ones stay in the title
      if (out.kind === 'time' && result.time) continue;
      if (out.kind === 'repeat' && result.repeat !== 'none') continue;
      if (out.kind === 'priority' && result.parts.some((p) => p.kind === 'priority')) continue;
      if (out.kind === 'list' && result.list) continue;
      const start = m.index;
      const end = m.index + m[0].length;
      work = work.slice(0, start) + ' '.repeat(end - start) + work.slice(end);
      const part = { kind: out.kind, text: source.slice(start, end).trim(), value: out.value, start, end };
      result.parts.push(part);
      if (out.kind === 'tag' && !result.tags.includes(out.value)) result.tags.push(out.value);
      if (out.kind === 'list') result.list = out.value;
      if (out.kind === 'priority') result.priority = out.value;
      if (out.kind === 'repeat') {
        result.repeat = out.value;
        if (out.weekday !== undefined) repeatWeekday = out.weekday;
      }
      if (out.kind === 'date') {
        result.due = out.value;
        if (out.time) partTime = out.time;
        if (out.evening) evening = true;
      }
      if (out.kind === 'time') {
        result.time = out.value;
        timePart = { part, bare: out.bare };
      }
    }
  }

  // "tonight at 8" and "tomorrow evening at 7" mean the evening.
  if (result.time && timePart?.bare && evening) {
    const h = Number(result.time.slice(0, 2));
    if (h >= 1 && h < 12) {
      result.time = hhmm(h + 12, Number(result.time.slice(3)));
      timePart.part.value = result.time;
    }
  }
  if (!result.time && partTime) result.time = partTime;

  // A repeat without a date starts today (or on its weekday); a time without a date means the next such time.
  if (!result.due && result.repeat !== 'none') {
    if (repeatWeekday >= 0) result.due = toDateKey(nextWeekday(today, repeatWeekday, true));
    else if (result.repeat === 'weekdays') {
      let d = today;
      while (d.getDay() === 0 || d.getDay() === 6) d = addDays(d, 1);
      result.due = toDateKey(d);
    } else result.due = toDateKey(today);
  }
  if (!result.due && result.time) {
    const [h, m] = result.time.split(':').map(Number);
    const at = new Date(today.getFullYear(), today.getMonth(), today.getDate(), h, m);
    result.due = toDateKey(at > now ? today : addDays(today, 1));
  }

  result.title = work
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/^[\s,;:-]+|[\s,;:-]+$/g, '')
    .replace(/\s+(?:on|at|by|due)$/i, '')
    .trim();
  result.parts.sort((a, b) => a.start - b.start);
  return result;
}

export default parseTask;
