// Salon model: pure helpers for message text, grouping, mentions and typing (no DOM, tested in tests/unit).

export const REACTIONS = ['👍', '❤️', '😂', '🎉', '😮', '🙏'];
export const GROUP_GAP_MS = 5 * 60 * 1000;
export const PAGE = 50;

export function dayKey(at) {
  const d = new Date(at);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** "Today", "Yesterday" or a long local date, for the day headings. */
export function dayLabel(at, now = new Date()) {
  const d = new Date(at);
  if (dayKey(d) === dayKey(now)) return 'Today';
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (dayKey(d) === dayKey(y)) return 'Yesterday';
  const opts = { weekday: 'long', month: 'long', day: 'numeric' };
  if (d.getFullYear() !== now.getFullYear()) opts.year = 'numeric';
  return d.toLocaleDateString(undefined, opts);
}

/**
 * Rows of a conversation: day headings, one "New" line before the first message from someone else
 * after `newAfterSeq`, and messages with `first` (true when it starts a group: other sender, other day,
 * more than five minutes later, a reply, or right after the New line).
 */
export function buildRows(messages, { newAfterSeq = null, myId = null } = {}) {
  const rows = [];
  let prev = null;
  let newDone = newAfterSeq == null;
  for (const m of messages) {
    const day = dayKey(m.at);
    const newDay = !prev || dayKey(prev.at) !== day;
    if (newDay) rows.push({ type: 'day', key: `day-${day}`, at: m.at });
    let first = newDay || prev.from !== m.from || new Date(m.at) - new Date(prev.at) > GROUP_GAP_MS || !!m.replyTo;
    if (!newDone && m.seq > newAfterSeq && m.from !== myId) {
      rows.push({ type: 'new', key: 'new-line' });
      newDone = true;
      first = true;
    }
    rows.push({ type: 'msg', key: m.id, m, first });
    prev = m;
  }
  return rows;
}

/** Merges messages by id (later copies win) and keeps them in seq order. */
export function mergeMessages(list, incoming) {
  const byId = new Map(list.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.seq - b.seq);
}

// ---------- text ----------
// Inline marks: `code`, **bold**, *italic* or _italic_, ~~strike~~, http(s) links and @mentions.
const INLINE_RE = /(`+)([^`][\s\S]*?)\1(?!`)|\*\*(?=\S)([\s\S]*?\S)\*\*|(?<![\w*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\w*])|(?<![\p{L}\p{N}_])_(?=[^\s_])([^_\n]*?[^\s_])_(?![\p{L}\p{N}_])|~~(?=\S)([\s\S]*?\S)~~|(https?:\/\/[^\s<>]+)|(?<![\p{L}\p{N}_@.])@([a-z0-9][a-z0-9._-]{1,30})/giu;

function trimUrl(url) {
  let u = url;
  for (;;) {
    const last = u.slice(-1);
    if (/[.,;:!?'"*_]/.test(last)) u = u.slice(0, -1);
    else if (last === ')' && (u.match(/\(/g) || []).length < (u.match(/\)/g) || []).length) u = u.slice(0, -1);
    else break;
  }
  return u;
}

/** Inline tokens: { t: 'text'|'code'|'b'|'i'|'s'|'link'|'mention', v?, c?, href?, name? }. */
export function parseInline(text) {
  const out = [];
  let last = 0;
  const push = (v) => {
    if (!v) return;
    const prev = out[out.length - 1];
    if (prev && prev.t === 'text') prev.v += v;
    else out.push({ t: 'text', v });
  };
  INLINE_RE.lastIndex = 0;
  for (let m = INLINE_RE.exec(text); m; m = INLINE_RE.exec(text)) {
    let end = m.index + m[0].length;
    push(text.slice(last, m.index));
    if (m[1]) out.push({ t: 'code', v: m[2] });
    else if (m[3] != null) out.push({ t: 'b', c: parseInline(m[3]) });
    else if (m[4] != null) out.push({ t: 'i', c: parseInline(m[4]) });
    else if (m[5] != null) out.push({ t: 'i', c: parseInline(m[5]) });
    else if (m[6] != null) out.push({ t: 's', c: parseInline(m[6]) });
    else if (m[7]) {
      const href = trimUrl(m[7]);
      end = m.index + href.length;
      out.push({ t: 'link', href, v: href });
    } else if (m[8]) {
      const name = m[8].replace(/[._-]+$/, '');
      end = m.index + 1 + name.length;
      out.push({ t: 'mention', name: name.toLowerCase(), v: `@${name}` });
    }
    last = end;
    INLINE_RE.lastIndex = end;
  }
  push(text.slice(last));
  return out;
}

/** Blocks: { t: 'pre', v } for ``` fenced code, { t: 'quote', lines } for "> " lines, { t: 'p', lines } otherwise. */
export function parseMessage(text) {
  const blocks = [];
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      const rest = line.replace(/^\s*```/, '');
      i += 1;
      if (rest.includes('```')) {
        blocks.push({ t: 'pre', v: rest.slice(0, rest.indexOf('```')).trim() });
        continue;
      }
      const body = [];
      // "```js" names a language; "```const a = 1;" is code on the opening line.
      if (rest.trim() && !/^[\w+#.-]*$/.test(rest.trim())) body.push(rest);
      let closed = false;
      while (i < lines.length) {
        const close = /^(.*?)```\s*$/.exec(lines[i]);
        if (close) {
          if (close[1].trim()) body.push(close[1]);
          closed = true;
          i += 1;
          break;
        }
        body.push(lines[i]);
        i += 1;
      }
      if (!closed && !body.length) {
        blocks.push({ t: 'p', lines: [parseInline(line)] });
        continue;
      }
      blocks.push({ t: 'pre', v: body.join('\n') });
      continue;
    }
    const kind = /^>\s?/.test(line) ? 'quote' : 'p';
    const group = [];
    while (i < lines.length && !/^\s*```/.test(lines[i]) && (/^>\s?/.test(lines[i]) ? 'quote' : 'p') === kind) {
      group.push(parseInline(kind === 'quote' ? lines[i].replace(/^>\s?/, '') : lines[i]));
      i += 1;
    }
    blocks.push({ t: kind, lines: group });
  }
  return blocks;
}

/** Plain one-line preview of a message for the sidebar and reply quotes. */
export function plainPreview(text, max = 90) {
  const s = String(text || '')
    .replace(/```[\w-]*\n?([\s\S]*?)```/g, '$1')
    .replace(/[*_~`]+/g, '')
    .replace(/^>\s?/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

// ---------- mentions ----------
/** The @word being typed at the caret: { start, query } or null. */
export function mentionAt(text, caret) {
  const before = String(text).slice(0, caret);
  const m = /(^|[^\p{L}\p{N}_@.])@([\p{L}\p{N}._-]{0,30})$/u.exec(before);
  if (!m) return null;
  return { start: caret - m[2].length - 1, query: m[2] };
}

/** Replaces the @word at the caret with "@username " and gives the new caret. */
export function insertMention(text, at, caret, username) {
  const after = String(text).slice(caret).replace(/^[\p{L}\p{N}._-]*/u, '');
  const ins = `@${username} `;
  return { text: text.slice(0, at.start) + ins + after.replace(/^ /, ''), caret: at.start + ins.length };
}

/** People whose username or a word of their name starts with the query (then contains it), best first. */
export function filterPeople(people, query, { exclude = null, limit = 6 } = {}) {
  const q = String(query || '').toLowerCase();
  const scored = [];
  for (const p of people) {
    if (!p || !p.username || p.id === exclude) continue;
    const user = p.username.toLowerCase();
    const name = String(p.displayName || '').toLowerCase();
    let score = -1;
    if (!q) score = 1;
    else if (user.startsWith(q)) score = 3;
    else if (name.split(/\s+/).some((w) => w.startsWith(q))) score = 2;
    else if (user.includes(q) || name.includes(q)) score = 1;
    if (score >= 0) scored.push({ p, score });
  }
  scored.sort((a, b) => b.score - a.score || String(a.p.displayName).localeCompare(String(b.p.displayName)));
  return scored.slice(0, limit).map((x) => x.p);
}

// ---------- people ----------
export const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'Someone';

/** "Bianca is typing…", "Bianca and Lorenzo are typing…", "Several people are typing…". */
export function typingLabel(names) {
  const n = names.map(firstName);
  if (!n.length) return '';
  if (n.length === 1) return `${n[0]} is typing…`;
  if (n.length === 2) return `${n[0]} and ${n[1]} are typing…`;
  return 'Several people are typing…';
}

/** "You, Bianca Visconti and Lorenzo Ghiberti" for a reaction's tooltip. */
export function whoList(userIds, nameOf, myId) {
  const names = [...userIds].sort((a, b) => (a === myId ? -1 : b === myId ? 1 : 0)).map((id) => (id === myId ? 'You' : nameOf(id)));
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Ids (not me, not the author) whose read mark reaches message `m`. */
export function seenBy(reads, m, myId) {
  if (!m || !reads) return [];
  return Object.entries(reads)
    .filter(([id, seq]) => id !== myId && id !== m.from && Number(seq) >= m.seq)
    .map(([id]) => id);
}
