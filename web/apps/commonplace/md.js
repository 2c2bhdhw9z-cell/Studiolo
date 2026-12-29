// Markdown for Commonplace: rendering (marked + DOMPurify), wikilinks, #tags, checklists, and
// the small text helpers the app uses (counts, outline, list continuation, link renames).
import { Marked } from '/vendor/marked.esm.js';
import createDOMPurify from '/vendor/purify.esm.js';

export const WIKI_RE = /\[\[([^\[\]|\n]+?)(?:\|([^\[\]\n]+?))?\]\]/g;
const WIKI_HEAD = /^\[\[([^\[\]|\n]+?)(?:\|([^\[\]\n]+?))?\]\]/;
const TAG_HEAD = /^#([\p{L}\p{N}_][\p{L}\p{N}_\-/]*)/u;
const TAG_ANY = /(^|[\s(,;])#([\p{L}\p{N}_][\p{L}\p{N}_\-/]*)/gu;
const TASK_LINE = /^((?:\s*>)*\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\])(?=\s|$)/;
const FENCE = /^\s*(```|~~~)/;

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Set for the duration of one render.
let ctx = { resolve: () => null, folder: '/Notes', task: 0, forExport: false };

const md = new Marked({ gfm: true, breaks: false });
md.use({
  extensions: [
    {
      name: 'wikilink',
      level: 'inline',
      start(src) {
        const i = src.indexOf('[[');
        return i < 0 ? undefined : i;
      },
      tokenizer(src) {
        const m = WIKI_HEAD.exec(src);
        if (m) return { type: 'wikilink', raw: m[0], target: m[1].trim(), label: (m[2] || m[1]).trim() };
        return undefined;
      },
      renderer(t) {
        if (ctx.forExport) return `<span class="wikilink">${esc(t.label)}</span>`;
        const found = ctx.resolve(t.target);
        const cls = found ? 'cp-wikilink' : 'cp-wikilink cp-wikilink--missing';
        const tip = found ? `Open “${t.target}”` : `“${t.target}” does not exist yet. Click to create it.`;
        return `<a href="#" class="${cls}" data-note="${esc(t.target)}" title="${esc(tip)}">${esc(t.label)}</a>`;
      },
    },
    {
      name: 'tag',
      level: 'inline',
      start(src) {
        const m = /(^|[\s(,;])#[\p{L}\p{N}_]/u.exec(src);
        return m ? m.index + m[1].length : undefined;
      },
      tokenizer(src) {
        const m = TAG_HEAD.exec(src);
        if (m) return { type: 'tag', raw: m[0], tag: m[1] };
        return undefined;
      },
      renderer(t) {
        if (ctx.forExport) return `<span class="tag">#${esc(t.tag)}</span>`;
        return `<a href="#" class="cp-tag" data-tag="${esc(t.tag.toLowerCase())}" title="Show notes tagged #${esc(t.tag)}">#${esc(t.tag)}</a>`;
      },
    },
  ],
  renderer: {
    checkbox({ checked }) {
      const n = ctx.task++;
      if (ctx.forExport) return `<input type="checkbox" disabled ${checked ? 'checked' : ''}> `;
      return `<input type="checkbox" class="cp-task" data-task="${n}" ${checked ? 'checked' : ''} aria-label="Tick this item"> `;
    },
  },
});

const purify = createDOMPurify(window);
purify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    const href = node.getAttribute('href') || '';
    if (/^(https?:|mailto:)/i.test(href)) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    }
  } else if (node.tagName === 'IMG') {
    const src = node.getAttribute('src') || '';
    node.setAttribute('loading', 'lazy');
    if (src && !/^(https?:|data:|blob:)/i.test(src) && !src.startsWith('/api/')) {
      let p = src;
      try {
        p = decodeURI(src);
      } catch {
        /* keep as written */
      }
      if (!p.startsWith('/')) p = resolveRelative(ctx.folder, p);
      node.setAttribute('src', '/api/fs/read?path=' + encodeURIComponent(p));
    }
  } else if (node.tagName === 'INPUT' && node.getAttribute('type') !== 'checkbox') {
    node.remove();
  }
});

function resolveRelative(folder, rel) {
  const parts = folder.split('/').filter(Boolean);
  for (const seg of rel.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg && seg !== '.') parts.push(seg);
  }
  return '/' + parts.join('/');
}

/** Markdown -> safe HTML. resolve(target) tells whether a wikilink points at an existing note. */
export function renderMarkdown(text, { resolve = () => null, folder = '/Notes', forExport = false } = {}) {
  ctx = { resolve, folder, task: 0, forExport };
  let out = '';
  try {
    out = md.parse(text || '');
  } catch (err) {
    out = `<p>${esc(err.message)}</p>`;
  }
  return purify.sanitize(out, { ADD_ATTR: ['target'], FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select'] });
}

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
  const words = (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’_-]*/gu) || []).length;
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

/** A standalone HTML page for export. */
export function exportHtml(title, text) {
  const body = renderMarkdown(text, { forExport: true });
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
  body { font-family: Georgia, 'Times New Roman', serif; max-width: 44rem; margin: 3rem auto; padding: 0 1.25rem; line-height: 1.6; color: #2b2118; background: #fbf8f1; }
  h1, h2, h3, h4 { line-height: 1.25; }
  a { color: #24508f; }
  code, pre { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 0.92em; background: #f0e9dc; border-radius: 3px; }
  code { padding: 0.1em 0.3em; }
  pre { padding: 0.8em 1em; overflow: auto; }
  pre code { padding: 0; background: none; }
  blockquote { margin: 1em 0; padding: 0.2em 1em; border-left: 3px solid #c9b99a; color: #5a4a3a; }
  table { border-collapse: collapse; margin: 1em 0; }
  th, td { border: 1px solid #d8cbb3; padding: 0.35em 0.7em; text-align: left; }
  th { background: #f0e9dc; }
  img { max-width: 100%; }
  li:has(> input[type=checkbox]) { list-style: none; margin-left: -1.3em; }
  .wikilink { color: #24508f; border-bottom: 1px dotted currentColor; }
  .tag { color: #6b5a45; font-size: 0.92em; }
  header { color: #6b5a45; font-size: 0.85em; margin-bottom: 2rem; border-bottom: 1px solid #d8cbb3; padding-bottom: 0.5rem; }
</style>
</head>
<body>
<header>${esc(title)}</header>
${body}
</body>
</html>
`;
}
