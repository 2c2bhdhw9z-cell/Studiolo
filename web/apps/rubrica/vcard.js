// Rubrica: vCard 3.0 export and a forgiving vCard 2.1/3.0/4.0 import (FN, N, EMAIL, TEL, ADR, BDAY, NOTE, CATEGORIES).
const esc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
const unesc = (s) => String(s || '').replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N' ? '\n' : c));

function fold(line) {
  // Fold long lines at 75 characters (continuation lines start with a space).
  const out = [];
  let s = line;
  while (s.length > 75) { out.push(s.slice(0, 75)); s = ` ${s.slice(75)}`; }
  out.push(s);
  return out.join('\r\n');
}

export function toVcard(c) {
  const words = String(c.name || '').trim().split(/\s+/);
  const family = words.length > 1 ? words.slice(-1)[0] : '';
  const given = words.length > 1 ? words.slice(0, -1).join(' ') : words[0] || '';
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${esc(c.name)}`, `N:${esc(family)};${esc(given)};;;`];
  for (const e of c.emails || []) if (e.value) lines.push(`EMAIL;TYPE=${(e.label || 'other').toUpperCase()}:${esc(e.value)}`);
  for (const p of c.phones || []) if (p.value) lines.push(`TEL;TYPE=${(p.label === 'mobile' ? 'cell' : p.label || 'other').toUpperCase()}:${esc(p.value)}`);
  if (c.address) lines.push(`ADR;TYPE=HOME:;;${esc(c.address)};;;;`);
  if (c.birthday) lines.push(`BDAY:${c.birthday}`);
  if ((c.groups || []).length) lines.push(`CATEGORIES:${c.groups.map(esc).join(',')}`);
  if (c.notes) lines.push(`NOTE:${esc(c.notes)}`);
  lines.push('END:VCARD');
  return lines.map(fold).join('\r\n');
}

export const toVcards = (list) => `${list.map(toVcard).join('\r\n')}\r\n`;

function typeOf(params, kind) {
  const t = params.map((p) => p.toLowerCase()).join(';');
  if (kind === 'tel' && /cell|mobile/.test(t)) return 'mobile';
  if (/work/.test(t)) return 'work';
  if (/home/.test(t)) return 'home';
  return 'other';
}

function normBday(v) {
  const s = String(v || '').trim();
  let m = s.match(/^(\d{4})-?(\d{2})-?(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^--(\d{2})-?(\d{2})/);
  if (m) return `${new Date().getFullYear()}-${m[1]}-${m[2]}`;
  return '';
}

/** Parses the text of a .vcf file into contact objects (without ids). */
export function parseVcards(text) {
  const raw = String(text || '').replace(/\r\n|\r/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const cards = [];
  let cur = null;
  for (const line of raw) {
    const i = line.indexOf(':');
    if (i < 0) continue;
    const head = line.slice(0, i);
    const value = line.slice(i + 1);
    const [nameRaw, ...params] = head.split(';');
    const name = nameRaw.replace(/^[^.]*\./, '').toUpperCase();
    if (name === 'BEGIN' && /vcard/i.test(value)) { cur = { name: '', n: '', emails: [], phones: [], address: '', birthday: '', notes: '', groups: [] }; continue; }
    if (!cur) continue;
    if (name === 'END') { if (!cur.name) cur.name = cur.n; delete cur.n; if (cur.name) cards.push(cur); cur = null; continue; }
    if (name === 'FN') cur.name = unesc(value).trim();
    else if (name === 'N') {
      const [fam, giv, mid, pre, suf] = value.split(/(?<!\\);/).map(unesc);
      cur.n = [pre, giv, mid, fam, suf].filter((x) => x && x.trim()).join(' ').trim();
    } else if (name === 'EMAIL') cur.emails.push({ label: typeOf(params, 'email'), value: unesc(value).trim() });
    else if (name === 'TEL') cur.phones.push({ label: typeOf(params, 'tel'), value: unesc(value).replace(/^tel:/i, '').trim() });
    else if (name === 'ADR') cur.address = value.split(/(?<!\\);/).map(unesc).map((x) => x.trim()).filter(Boolean).join(', ');
    else if (name === 'BDAY') cur.birthday = normBday(value);
    else if (name === 'NOTE') cur.notes = unesc(value);
    else if (name === 'CATEGORIES') cur.groups = value.split(/(?<!\\),/).map(unesc).map((x) => x.trim()).filter(Boolean);
  }
  return cards;
}
