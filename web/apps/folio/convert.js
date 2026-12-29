// Folio conversions: sanitising, templates, import (txt, md, html) and export (html, md, txt).
import DOMPurify from '/vendor/purify.esm.js';
import { marked } from '/vendor/marked.esm.js';

export const PIGMENTS = ['lapis', 'vermilion', 'verdigris', 'ochre', 'malachite', 'murex'];
// The editor stores colours as sentinel values that app.css maps to the pigment tokens,
// so a document follows the theme on screen and gets real colours only when exported.
export const INK = { ink: '#0000a0', lapis: '#0000a1', vermilion: '#0000a2', verdigris: '#0000a3', ochre: '#0000a4', malachite: '#0000a5', murex: '#0000a6' };
export const MARK = { lapis: '#fe0001', vermilion: '#fe0002', verdigris: '#fe0003', ochre: '#fe0004', malachite: '#fe0005', murex: '#fe0006' };
export const FACES = { serif: 'fo-serif', sans: 'fo-sans', mono: 'fo-mono' };
export const SIZES = { 2: '10pt', 3: '12pt', 4: '14pt', 5: '18pt', 6: '24pt', 7: '32pt' };

const FORBID = ['style', 'script', 'form', 'input', 'button', 'textarea', 'select', 'option', 'iframe', 'object', 'embed', 'link', 'meta', 'base', 'svg', 'math'];

// Everything that goes into or out of a document passes through here.
export function clean(html) {
  return DOMPurify.sanitize(String(html || '').replace(/\u200B/g, ''), { FORBID_TAGS: FORBID, FORBID_ATTR: ['id', 'name', 'contenteditable', 'tabindex'] });
}

// Pasted or imported HTML keeps its structure but none of its looks.
const PLAIN_TAGS = ['p', 'br', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del', 'a', 'ul', 'ol', 'li',
  'blockquote', 'pre', 'code', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr', 'img', 'sub', 'sup'];
export function cleanForeign(html) {
  const out = DOMPurify.sanitize(String(html || ''), { ALLOWED_TAGS: PLAIN_TAGS, ALLOWED_ATTR: ['href', 'src', 'alt'] });
  const box = document.createElement('div');
  box.innerHTML = out;
  for (const img of box.querySelectorAll('img')) if (!String(img.getAttribute('src') || '').startsWith('/api/fs/')) img.remove();
  for (const h of box.querySelectorAll('h5, h6')) h.replaceWith(Object.assign(document.createElement('h4'), { innerHTML: h.innerHTML }));
  return box.innerHTML;
}

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function textToHtml(text) {
  const paras = String(text).replace(/\r\n?/g, '\n').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  return paras.length ? paras.map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('') : '<p><br></p>';
}

export function importToHtml(text, name) {
  const ext = (name.match(/\.[^.]+$/) || [''])[0].toLowerCase();
  if (ext === '.md') return cleanForeign(marked.parse(String(text), { gfm: true, breaks: false })) || '<p><br></p>';
  if (ext === '.html' || ext === '.htm') {
    const doc = new DOMParser().parseFromString(String(text), 'text/html');
    return cleanForeign(doc.body ? doc.body.innerHTML : '') || '<p><br></p>';
  }
  return textToHtml(text);
}

// ---------- templates ----------
export const TEMPLATES = [
  { id: 'blank', label: 'Blank', name: 'Untitled', text: 'An empty page.' },
  { id: 'letter', label: 'Letter', name: 'Letter', text: 'Address, date, greeting and signature.' },
  { id: 'report', label: 'Report', name: 'Report', text: 'Title, summary, sections and a table.' },
  { id: 'essay', label: 'Essay', name: 'Essay', text: 'Title, introduction, argument, conclusion.' },
];

export function templateHtml(id, { name = '', date = new Date() } = {}) {
  const day = date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  const who = esc(name || 'Your name');
  if (id === 'letter')
    return `<p style="text-align: right;">${who}<br>Street and number<br>Town and postcode</p><p style="text-align: right;">${esc(day)}</p>` +
      `<p>Recipient name<br>Street and number<br>Town and postcode</p><p><br></p><p>Dear …,</p>` +
      `<p>Write the first paragraph here: say why you are writing.</p><p>Add the details in a second paragraph.</p>` +
      `<p>Close with what you would like to happen next.</p><p><br></p><p>Yours sincerely,</p><p><br></p><p>${who}</p>`;
  if (id === 'report')
    return `<h1>Report title</h1><p><i>Prepared by ${who} · ${esc(day)}</i></p><h2>Summary</h2><p>State the findings in two or three sentences.</p>` +
      `<h2>Background</h2><p>Explain what was studied and why.</p><h2>Findings</h2><h3>First finding</h3><p>Describe it.</p>` +
      `<table class="fo-table"><tbody><tr><th>Measure</th><th>Before</th><th>After</th></tr><tr><td>…</td><td>…</td><td>…</td></tr><tr><td>…</td><td>…</td><td>…</td></tr></tbody></table>` +
      `<h2>Recommendations</h2><ol><li>First recommendation</li><li>Second recommendation</li></ol>`;
  if (id === 'essay')
    return `<h1>Essay title</h1><p><i>${who}</i></p><h2>Introduction</h2><p>Open with the question the essay answers.</p>` +
      `<h2>Argument</h2><p>Make the case, one idea per paragraph.</p><blockquote>A quotation that supports the argument.</blockquote>` +
      `<h2>Conclusion</h2><p>Answer the question and say why it matters.</p>`;
  return '<p><br></p>';
}

// ---------- export ----------
function rgba(color, alpha) {
  const m = String(color).trim().match(/^#([0-9a-f]{6})$/i);
  if (!m) return color;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

// Turns the editor's sentinel markup into plain inline styles with real colours and fonts.
export function resolveForExport(html, { colors, fonts }) {
  const box = document.createElement('div');
  box.innerHTML = clean(html);
  const inkBy = Object.fromEntries(Object.entries(INK).map(([k, v]) => [v, k]));
  const markBy = Object.fromEntries(Object.entries(MARK).map(([k, v]) => [hexToRgb(v), k]));
  for (const f of [...box.querySelectorAll('font')]) {
    const span = document.createElement('span');
    const c = (f.getAttribute('color') || '').toLowerCase();
    if (inkBy[c]) span.style.color = inkBy[c] === 'ink' ? 'inherit' : colors[inkBy[c]] || '';
    const face = f.getAttribute('face');
    if (face === FACES.serif) span.style.fontFamily = fonts.serif;
    if (face === FACES.sans) span.style.fontFamily = fonts.sans;
    if (face === FACES.mono) span.style.fontFamily = fonts.mono;
    const size = SIZES[f.getAttribute('size')];
    if (size) span.style.fontSize = size;
    span.append(...f.childNodes);
    f.replaceWith(span);
  }
  for (const el of box.querySelectorAll('[style]')) {
    const bg = el.style.backgroundColor;
    if (bg && markBy[bg]) el.style.backgroundColor = rgba(colors[markBy[bg]], 0.28);
  }
  return box.innerHTML;
}

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}

export function pageCss(page, fonts) {
  const size = page.size === 'letter' ? 'letter' : 'A4';
  const margin = { narrow: '12.7mm', normal: '25.4mm', wide: '38.1mm' }[page.margins] || '25.4mm';
  return `@page { size: ${size}; margin: ${margin}; }
html { background: #fff; }
body { margin: 0 auto; max-width: ${page.size === 'letter' ? '8.5in' : '210mm'}; padding: 0; color: #1c140d; font: 12pt/1.5 ${fonts.serif}; }
@media screen { body { padding: ${margin}; box-sizing: border-box; } }
h1 { font-size: 26pt; font-weight: 500; margin: 0 0 12pt; line-height: 1.15; }
h2 { font-size: 18pt; font-weight: 600; margin: 18pt 0 6pt; break-after: avoid; }
h3 { font-size: 14pt; font-weight: 600; margin: 14pt 0 4pt; break-after: avoid; }
h4 { font-size: 12pt; font-weight: 700; margin: 12pt 0 4pt; break-after: avoid; }
p { margin: 0 0 8pt; }
blockquote { margin: 10pt 0; padding: 0 0 0 14pt; border-left: 2pt solid #b9a588; font-style: italic; }
pre { font: 10pt/1.45 ${fonts.mono}; background: #f3eee4; padding: 8pt 10pt; white-space: pre-wrap; }
table { border-collapse: collapse; width: 100%; margin: 8pt 0 12pt; break-inside: avoid; }
th, td { border: 0.75pt solid #9b8a70; padding: 4pt 6pt; text-align: left; vertical-align: top; }
th { font-weight: 600; background: #f3eee4; }
img { max-width: 100%; height: auto; }
hr { border: 0; border-top: 0.75pt solid #9b8a70; margin: 12pt 0; }
hr.fo-break { border: 0; margin: 0; break-after: page; }
a { color: #2a4d8c; }
ul.fo-check { list-style: none; padding-left: 0; }
ul.fo-check > li::before { content: '☐ '; }
ul.fo-check > li[data-checked="true"]::before { content: '☑ '; }
ul.fo-check > li[data-checked="true"] { text-decoration: line-through; }
.fo-comment { background: rgba(217, 166, 80, 0.25); }`;
}

export function standaloneHtml(title, body, page, fonts, { base = '' } = {}) {
  // For printing inside Studiolo, base points at the server so pictures and the theme fonts load.
  const head = base ? `<base href="${esc(base)}"><link rel="stylesheet" href="${esc(base)}theme/fonts.css">` : '';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>${head}
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${pageCss(page, fonts)}</style></head>
<body>${body}</body></html>`;
}

function inlineMd(node) {
  let out = '';
  for (const n of node.childNodes) {
    if (n.nodeType === 3) {
      out += n.data.replace(/\s+/g, ' ').replace(/([\\`*_[\]])/g, '\\$1');
      continue;
    }
    if (n.nodeType !== 1) continue;
    const tag = n.tagName.toLowerCase();
    const inner = inlineMd(n);
    const wrap = (m) => (inner.trim() ? m + inner.trim() + m + (inner.endsWith(' ') ? ' ' : '') : inner);
    if (tag === 'br') out += '  \n';
    else if (tag === 'b' || tag === 'strong') out += wrap('**');
    else if (tag === 'i' || tag === 'em') out += wrap('*');
    else if (tag === 's' || tag === 'strike' || tag === 'del') out += wrap('~~');
    else if (tag === 'code') out += '`' + n.textContent + '`';
    else if (tag === 'a') out += `[${inner}](${n.getAttribute('href') || ''})`;
    else if (tag === 'img') out += `![${n.getAttribute('alt') || ''}](${imgPath(n.getAttribute('src'))})`;
    else out += inner;
  }
  return out;
}

function imgPath(src) {
  const m = String(src || '').match(/[?&]path=([^&]+)/);
  return m ? decodeURIComponent(m[1]) : src || '';
}

function blockMd(el, depth = 0) {
  const out = [];
  for (const n of el.childNodes) {
    if (n.nodeType === 3) {
      if (n.data.trim()) out.push(inlineMd({ childNodes: [n] }).trim());
      continue;
    }
    if (n.nodeType !== 1) continue;
    const tag = n.tagName.toLowerCase();
    if (/^h[1-6]$/.test(tag)) out.push('#'.repeat(Number(tag[1])) + ' ' + inlineMd(n).trim());
    else if (tag === 'p' || tag === 'div') {
      const t = inlineMd(n).trim();
      if (t) out.push(t);
    } else if (tag === 'blockquote') out.push(blockMd(n).split('\n').map((l) => '> ' + l).join('\n'));
    else if (tag === 'pre') out.push('```\n' + n.textContent.replace(/\n$/, '') + '\n```');
    else if (tag === 'hr') out.push(n.classList.contains('fo-break') ? '<div style="page-break-after: always"></div>' : '---');
    else if (tag === 'ul' || tag === 'ol') out.push(listMd(n, depth));
    else if (tag === 'table') out.push(tableMd(n));
    else if (tag === 'img') out.push(inlineMd({ childNodes: [n] }));
    else {
      const t = inlineMd(n).trim();
      if (t) out.push(t);
    }
  }
  return out.join('\n\n');
}

function listMd(list, depth) {
  const lines = [];
  let i = Number(list.getAttribute('start')) || 1;
  const check = list.classList.contains('fo-check');
  for (const li of list.children) {
    if (li.tagName === 'UL' || li.tagName === 'OL') {
      lines.push(listMd(li, depth + 1));
      continue;
    }
    if (li.tagName !== 'LI') continue;
    const pad = '   '.repeat(depth);
    const mark = list.tagName === 'OL' ? `${i++}.` : check ? (li.dataset.checked === 'true' ? '- [x]' : '- [ ]') : '-';
    const own = document.createElement('div');
    for (const c of [...li.childNodes]) if (!(c.nodeType === 1 && (c.tagName === 'UL' || c.tagName === 'OL'))) own.append(c.cloneNode(true));
    lines.push(`${pad}${mark} ${inlineMd(own).trim()}`);
    for (const c of li.children) if (c.tagName === 'UL' || c.tagName === 'OL') lines.push(listMd(c, depth + 1));
  }
  return lines.join('\n');
}

function tableMd(table) {
  const rows = [...table.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => inlineMd(c).trim().replace(/\|/g, '\\|') || ' '));
  if (!rows.length) return '';
  const cols = Math.max(...rows.map((r) => r.length));
  const fill = (r) => [...r, ...Array(cols - r.length).fill(' ')];
  const head = fill(rows[0]);
  return [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.slice(1).map((r) => `| ${fill(r).join(' | ')} |`)].join('\n');
}

export function htmlToMarkdown(html) {
  const box = document.createElement('div');
  box.innerHTML = clean(html);
  return blockMd(box).replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export function htmlToText(html) {
  const box = document.createElement('div');
  box.innerHTML = clean(html);
  const out = [];
  const walk = (el) => {
    for (const n of el.childNodes) {
      if (n.nodeType === 3) continue;
      if (n.nodeType !== 1) continue;
      const tag = n.tagName.toLowerCase();
      if (tag === 'ul' || tag === 'ol') {
        let i = 1;
        for (const li of n.children) {
          const prefix = tag === 'ol' ? `${i++}. ` : n.classList.contains('fo-check') ? (li.dataset.checked === 'true' ? '[x] ' : '[ ] ') : '• ';
          out.push(prefix + textOf(li));
        }
      } else if (tag === 'table') {
        for (const tr of n.querySelectorAll('tr')) out.push([...tr.children].map((c) => textOf(c)).join('\t'));
      } else if (tag === 'blockquote' && n.querySelector('p, div, h1, h2, h3, h4')) walk(n);
      else if (tag === 'hr') out.push(n.classList.contains('fo-break') ? '\f' : '———');
      else {
        const t = textOf(n);
        if (t) out.push(t);
      }
    }
  };
  walk(box);
  return out.join('\n\n') + '\n';
}

function textOf(el) {
  let s = '';
  for (const n of el.childNodes) {
    if (n.nodeType === 3) s += n.data;
    else if (n.nodeType === 1 && n.tagName === 'BR') s += '\n';
    else if (n.nodeType === 1 && (n.tagName === 'UL' || n.tagName === 'OL')) s += '\n' + htmlToText(n.outerHTML).trim();
    else if (n.nodeType === 1) s += textOf(n);
  }
  return s.replace(/[ \t]+/g, ' ').trim();
}
