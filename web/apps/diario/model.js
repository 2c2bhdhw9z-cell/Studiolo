// Diario: dates, words, streaks and the Markdown export. Pure functions (no browser storage, no module state).
export const MOODS = [
  { value: 1, name: 'Heavy' },
  { value: 2, name: 'Low' },
  { value: 3, name: 'Even' },
  { value: 4, name: 'Good' },
  { value: 5, name: 'Bright' },
];
export const moodName = (v) => (MOODS.find((m) => m.value === v) || {}).name || '';

const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
export const todayYmd = () => ymd(new Date());
export const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

export const longDate = (s) => parseYmd(s).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
export const shortDate = (s) => parseYmd(s).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
export const monthLabel = (s) => parseYmd(s).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

export function countWords(text) {
  return String(text || '').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/** An entry counts as written when it has words, a mood or tags. */
export const isWritten = (e) => !!e && ((e.words || countWords(e.text)) > 0 || !!e.mood || (e.tags || []).length > 0);

export function stats(entries, today) {
  const written = Object.values(entries).filter(isWritten);
  const days = new Set(written.map((e) => e.id));
  let current = 0;
  let d = days.has(today) ? today : addDays(today, -1);
  while (days.has(d)) { current += 1; d = addDays(d, -1); }
  let longest = 0;
  for (const day of days) {
    if (days.has(addDays(day, -1))) continue; // not the start of a run
    let n = 0; let x = day;
    while (days.has(x)) { n += 1; x = addDays(x, 1); }
    longest = Math.max(longest, n);
  }
  const month = today.slice(0, 7);
  const wordsThisMonth = written.filter((e) => e.id.startsWith(month)).reduce((a, e) => a + (e.words || countWords(e.text)), 0);
  const moods = written.filter((e) => e.mood).map((e) => e.mood);
  const avgMood = moods.length ? moods.reduce((a, b) => a + b, 0) / moods.length : null;
  const last30 = [];
  for (let i = 29; i >= 0; i -= 1) {
    const day = addDays(today, -i);
    last30.push({ day, mood: entries[day]?.mood || null });
  }
  return { count: written.length, current, longest, wordsThisMonth, avgMood, last30 };
}

/** Heat level 0..4 from the number of words. */
export function level(words) {
  if (!words) return 0;
  if (words < 50) return 1;
  if (words < 150) return 2;
  if (words < 300) return 3;
  return 4;
}

export function toMarkdown(list, title) {
  const out = [`# ${title}`, '', `_Exported from Diario on ${longDate(todayYmd())}._`, ''];
  for (const e of list) {
    out.push(`## ${longDate(e.id)}`, '');
    const meta = [];
    if (e.mood) meta.push(`Mood: ${moodName(e.mood)}`);
    if ((e.tags || []).length) meta.push(`Tags: ${e.tags.map((t) => `#${t}`).join(' ')}`);
    if (meta.length) out.push(`_${meta.join(' · ')}_`, '');
    if (String(e.text || '').trim()) out.push(String(e.text).trim(), '');
  }
  return out.join('\n');
}

/** Entries matching a query: words in the text, or "#tag" / a tag name. */
export function searchEntries(entries, q) {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return Object.values(entries).filter(isWritten).filter((e) => {
    const text = String(e.text || '').toLowerCase();
    const tags = (e.tags || []).map((t) => t.toLowerCase());
    return terms.every((t) => (t.startsWith('#') ? tags.includes(t.slice(1)) : text.includes(t) || tags.some((g) => g.includes(t))));
  }).sort((a, b) => (a.id < b.id ? 1 : -1));
}

export function snippet(text, q) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  const term = q.toLowerCase().split(/\s+/).find((t) => t && !t.startsWith('#')) || '';
  const i = term ? s.toLowerCase().indexOf(term) : -1;
  if (i < 0) return s.slice(0, 120) + (s.length > 120 ? '…' : '');
  const start = Math.max(0, i - 40);
  return (start ? '…' : '') + s.slice(start, start + 120) + (start + 120 < s.length ? '…' : '');
}
