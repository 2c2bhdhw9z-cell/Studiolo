// Letters: letter bodies are Markdown, rendered with the vendored marked and sanitised with DOMPurify.
import { Marked } from '/vendor/marked.esm.js';
import createDOMPurify from '/vendor/purify.esm.js';

const md = new Marked({ gfm: true, breaks: true });
const purify = createDOMPurify(window);
purify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  }
});

export function renderMarkdown(text) {
  let out = '';
  try {
    out = md.parse(String(text || ''));
  } catch {
    out = String(text || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  }
  return purify.sanitize(out, { ADD_ATTR: ['target'], FORBID_TAGS: ['style', 'form', 'button', 'textarea', 'select', 'input', 'img', 'iframe'] });
}
