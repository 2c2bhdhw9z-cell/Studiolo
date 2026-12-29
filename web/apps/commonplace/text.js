// Plain-text helpers for Commonplace (no DOM, no imports), shared by md.js and app.js and tested in Node.
export const WIKI_RE = /\[\[([^\[\]|\n]+?)(?:\|([^\[\]\n]+?))?\]\]/g;
export const TAG_ANY = /(^|[\s(,;])#([\p{L}\p{N}_][\p{L}\p{N}_\-/]*)/gu;
export const TASK_LINE = /^((?:\s*>)*\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\])(?=\s|$)/;
export const FENCE = /^\s*(```|~~~)/;

/** The text with fenced code blocks and inline code removed (for tags and links). */
export function withoutCode(text) {
  const out = [];
  let fence = null;
  for (const line of (text || '').split('\n')) {
    const m = FENCE.exec(line);
    if (fence) {
      if (m && m[1] === fence) fence = null;
      out.push('');
      continue;
    }
    if (m) {
      fence = m[1];
      out.push('');
      continue;
    }
    out.push(line.replace(/`[^`\n]*`/g, ''));
  }
  return out.join('\n');
}

export function tagsOf(text) {
  const tags = new Set();
  for (const m of withoutCode(text).matchAll(TAG_ANY)) tags.add(m[2].toLowerCase().replace(/[-/]+$/, ''));
  tags.delete('');
  return [...tags];
}

export function wikiTargets(text) {
  return [...withoutCode(text).matchAll(WIKI_RE)].map((m) => m[1].trim());
}

export function counts(text) {
  const plain = withoutCode(text);
  const readable = (text || '')
    .replace(/!?\[([^\]\n]*)\]\([^)\n]*\)/g, '$1')
    .replace(/(?:https?|mailto):\S+/g, ' ');
  const words = (readable.match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu) || []).length;
  const wiki = [...plain.matchAll(WIKI_RE)].length;
  const mdLinks = (plain.match(/(?<!!)\[[^\]\n]+\]\([^)\s]+(?:\s+"[^"]*")?\)/g) || []).length;
  return { words, links: wiki + mdLinks };
}

export function outline(text) {
  const out = [];
  let fence = null;
  let offset = 0;
  for (const line of (text || '').split('\n')) {
    const f = FENCE.exec(line);
    if (fence) {
      if (f && f[1] === fence) fence = null;
    } else if (f) {
      fence = f[1];
    } else {
      const m = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
      if (m) out.push({ level: m[1].length, text: m[2], offset });
    }
    offset += line.length + 1;
  }
  return out;
}

/** Ticks or unticks the n-th checklist item (in document order, outside code). */
export function toggleTask(text, n) {
  const lines = text.split('\n');
  let fence = null;
  let i = 0;
  for (let k = 0; k < lines.length; k++) {
    const f = FENCE.exec(lines[k]);
    if (fence) {
      if (f && f[1] === fence) fence = null;
      continue;
    }
    if (f) {
      fence = f[1];
      continue;
    }
    const m = TASK_LINE.exec(lines[k]);
    if (!m) continue;
    if (i === n) {
      const mark = m[2] === ' ' ? 'x' : ' ';
      lines[k] = m[1] + mark + m[3] + lines[k].slice(m[0].length);
      return lines.join('\n');
    }
    i++;
  }
  return text;
}

/** Rewrites [[old]] links (as decided by isOld(target)) to point at newName, keeping aliases and folders. */
export function renameLinks(text, isOld, newName) {
  return text.replace(WIKI_RE, (m, target, alias) => {
    if (!isOld(target.trim())) return m;
    const t = target.trim();
    const slash = t.lastIndexOf('/');
    const next = slash >= 0 ? t.slice(0, slash + 1) + newName : newName;
    return `[[${next}${alias ? '|' + alias : ''}]]`;
  });
}

/** A short plain-text excerpt (first lines that are not headings). */
export function excerpt(text, max = 110) {
  const body = withoutCode(text)
    .split('\n')
    .filter((l) => l.trim() && !/^#{1,6}\s/.test(l) && !/^\s*\|?\s*:?-{3,}/.test(l))
    .map((l) => l.replace(/^\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, '').replace(/^\s*>\s?/, ''))
    .join(' ')
    .replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (m, a, b) => b || a)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s*([-*+>]|\d+[.)])\s+(\[[ xX]\]\s+)?/gm, '')
    .replace(/[*_~`|>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return body.length > max ? body.slice(0, max - 1).trimEnd() + '…' : body;
}

/** Text around the first match of any search word. */
export function snippet(text, words, max = 110) {
  const lower = text.toLowerCase();
  let at = -1;
  for (const w of words) {
    const i = lower.indexOf(w);
    if (i >= 0 && (at < 0 || i < at)) at = i;
  }
  if (at < 0) return excerpt(text, max);
  const start = Math.max(0, at - 40);
  const s = text.slice(start, start + max).replace(/\s+/g, ' ').trim();
  return (start > 0 ? '…' : '') + s + (start + max < text.length ? '…' : '');
}

/** What Enter should insert to continue the list on the current line, or null. */
export function listContinuation(line) {
  const m = /^(\s*(?:>\s*)*)([-*+]|\d+[.)])(\s+)(\[[ xX]\]\s+)?(.*)$/.exec(line);
  if (!m) return null;
  const [, indent, bullet, space, task, rest] = m;
  if (!rest.trim()) return { end: true, prefixLength: line.length };
  let next = bullet;
  const num = /^(\d+)([.)])$/.exec(bullet);
  if (num) next = String(Number(num[1]) + 1) + num[2];
  return { end: false, insert: '\n' + indent + next + space + (task ? '[ ] ' : '') };
}
