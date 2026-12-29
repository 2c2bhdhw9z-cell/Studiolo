// Markdown for Commonplace: rendering (marked + DOMPurify), wikilinks, #tags, checklists, and
// the small text helpers the app uses (counts, outline, list continuation, link renames).
import { Marked } from '/vendor/marked.esm.js';
import createDOMPurify from '/vendor/purify.esm.js';

import { WIKI_RE, TAG_ANY, TASK_LINE, FENCE } from './text.js';
export * from './text.js';

const WIKI_HEAD = /^\[\[([^\[\]|\n]+?)(?:\|([^\[\]\n]+?))?\]\]/;
const TAG_HEAD = /^#([\p{L}\p{N}_][\p{L}\p{N}_\-/]*)/u;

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
