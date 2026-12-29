// Lectern: turns a Markdown or plain-text book into blocks the reader can lay out, search and highlight.
// A block is { type: 'h1'|'h2'|'h3'|'p'|'quote'|'li'|'hr', text, em: [[start, end]], strong: [[start, end]] }.
// Inline marks are removed from `text`, so highlight and search offsets are plain character offsets.

const NUMBER_WORDS = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|last|final';
const CHAPTER_RE = new RegExp(`^(chapter|book|part|volume|letter|act|canto|stave|section)\\s+([0-9]+|[ivxlcdm]+|(?:the\\s+)?(?:${NUMBER_WORDS})(?:[-\\s](?:${NUMBER_WORDS}))?)\\b[\\s.:—-]*(.*)$`, 'i');
const NAMED_RE = /^(preface|introduction|prologue|epilogue|foreword|afterword|appendix|conclusion|postscript|dedication)\b[\s.:]*$/i;

// A stable data id for a file path: two FNV-1a hashes, 17 characters.
export function bookId(path) {
  let a = 0x811c9dc5;
  let b = 0x9747b28c;
  for (let i = 0; i < path.length; i += 1) {
    const c = path.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
    b ^= b >>> 13;
  }
  return 'b' + a.toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

function isWordChar(ch) {
  return !!ch && /[\p{L}\p{N}]/u.test(ch);
}

// **bold**, *italic*, _italic_, `code`, [text](url) and backslash escapes -> { text, em, strong }.
export function inline(src) {
  let text = '';
  const em = [];
  const strong = [];
  let emAt = -1;
  let emCh = '';
  let strongAt = -1;
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const next = src[i + 1];
    if (c === '\\' && next && /[\\`*_{}[\]()#+\-.!>]/.test(next)) {
      text += next;
      i += 2;
      continue;
    }
    if ((c === '*' || c === '_') && next === c) {
      if (strongAt < 0 && src[i + 2] && src[i + 2] !== ' ') {
        strongAt = text.length;
        i += 2;
        continue;
      }
      if (strongAt >= 0 && src[i - 1] !== ' ') {
        strong.push([strongAt, text.length]);
        strongAt = -1;
        i += 2;
        continue;
      }
    }
    if (c === '*' || c === '_') {
      const opens = emAt < 0 && next && next !== ' ' && !(c === '_' && isWordChar(src[i - 1]));
      const closes = emAt >= 0 && c === emCh && src[i - 1] !== ' ' && !(c === '_' && isWordChar(next));
      if (opens) {
        emAt = text.length;
        emCh = c;
        i += 1;
        continue;
      }
      if (closes) {
        em.push([emAt, text.length]);
        emAt = -1;
        i += 1;
        continue;
      }
    }
    if (c === '[') {
      const m = /^\[([^\]]*)\]\(([^)]*)\)/.exec(src.slice(i));
      if (m) {
        text += m[1];
        i += m[0].length;
        continue;
      }
    }
    if (c === '`') {
      i += 1;
      continue;
    }
    text += c;
    i += 1;
  }
  return { text, em, strong };
}

function block(type, raw) {
  const { text, em, strong } = inline(raw.replace(/\s+/g, ' ').trim());
  return { type, text, em, strong };
}

function plainBlock(type, raw) {
  return { type, text: raw.replace(/\s+/g, ' ').trim(), em: [], strong: [] };
}

// "THE SHORT VOYAGE" -> "The Short Voyage"; "CHAPTER IV." -> "Chapter IV." (Roman numerals stay).
const SMALL = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);
function unshout(s) {
  if (/\p{Ll}/u.test(s) || !/\p{Lu}{2}/u.test(s)) {
    return s.replace(/^(CHAPTER|BOOK|PART|VOLUME|LETTER|ACT|CANTO|STAVE|SECTION|PREFACE|INTRODUCTION|PROLOGUE|EPILOGUE|FOREWORD|AFTERWORD|APPENDIX|CONCLUSION|POSTSCRIPT|DEDICATION)\b/, (w) => w[0] + w.slice(1).toLowerCase());
  }
  const words = s.toLowerCase().split(/(\s+)/);
  return words.map((w, i) => {
    if (i > 1 && /^(chapter|book|part|volume|letter|act|canto|stave|section)$/.test(words[i - 2]) && /^[ivxlcdm]+[.:]?$/.test(w)) return w.toUpperCase();
    if (i > 0 && SMALL.has(w)) return w;
    return w.replace(/^(\P{L}*)(\p{L})/u, (m, pre, ch) => pre + ch.toUpperCase());
  }).join('');
}

const nameOf = (path) => String(path || '').split('/').pop().replace(/\.[^.]+$/, '') || 'Untitled';

function authorFrom(text) {
  const m = /^(?:by|written by|von|par|di|de)\s+(.{2,80})$/i.exec(text.trim()) || /^author\s*:\s*(.{2,80})$/i.exec(text.trim());
  const name = m ? m[1].replace(/[.,;]+$/, '').trim() : '';
  return /^\p{Lu}/u.test(name) && name.split(/\s+/).length <= 8 ? name : '';
}

// An all-italic imprint line right under the title that starts with a name and a comma, as in
// "*Niccolò Machiavelli, written 1513, published 1532. Translated by ...*", names the author.
const NAME_WORD = /^(?:\p{Lu}[\p{L}'’.-]*|da|de|di|del|della|van|von|der|la|le)$/u;
function imprintAuthor(b) {
  if (!b || b.type !== 'p' || !b.em.length || b.em[0][0] !== 0 || b.em[0][1] < b.text.length - 1) return '';
  const m = /^([^,.;:()\d]{2,60}),\s/u.exec(b.text);
  // Only an imprint ("written", "translated", ...), so a subtitle like "*Or, The Modern Prometheus*" is no author.
  if (!m || !/\b(?:written|published|translated|told|edited|composed|compiled)\b/i.test(b.text.slice(m[0].length))) return '';
  const words = m[1].trim().split(/\s+/);
  return words.length <= 5 && /^\p{Lu}/u.test(words[0]) && words.every((w) => NAME_WORD.test(w)) ? m[1].trim() : '';
}

export function parseMarkdown(src, path) {
  const lines = String(src).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const meta = {};
  let start = 0;
  if (lines[0] && lines[0].trim() === '---') {
    for (let j = 1; j < Math.min(lines.length, 40); j += 1) {
      if (lines[j].trim() === '---') {
        for (const l of lines.slice(1, j)) {
          const m = /^(\w+)\s*:\s*(.*)$/.exec(l);
          if (m) meta[m[1].toLowerCase()] = m[2].replace(/^["']|["']$/g, '').trim();
        }
        start = j + 1;
        break;
      }
    }
  }
  const blocks = [];
  let para = [];
  let kind = 'p';
  const flush = () => {
    if (para.length) {
      const b = block(kind, para.join(' '));
      if (b.text) blocks.push(b);
    }
    para = [];
    kind = 'p';
  };
  for (let j = start; j < lines.length; j += 1) {
    const t = lines[j].trim();
    if (!t) {
      flush();
      continue;
    }
    const h = /^(#{1,6})\s+(.*?)\s*#*$/.exec(t);
    if (h) {
      flush();
      const b = block('h' + Math.min(h[1].length, 3), h[2]);
      if (b.text) blocks.push(b);
      continue;
    }
    if (/^([-*_])(\s*\1){2,}$/.test(t)) {
      flush();
      blocks.push({ type: 'hr', text: '', em: [], strong: [] });
      continue;
    }
    const q = /^>\s?(.*)$/.exec(t);
    if (q) {
      if (kind !== 'quote') flush();
      kind = 'quote';
      if (q[1].trim()) para.push(q[1]);
      else flush();
      continue;
    }
    const li = /^([-*+]|\d+[.)])\s+(.*)$/.exec(t);
    if (li) {
      flush();
      kind = 'li';
      para.push(li[2]);
      continue;
    }
    if (kind === 'quote') flush();
    para.push(t);
  }
  flush();
  return finish(blocks, path, meta);
}

export function parseText(src, path) {
  const text = String(src).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const paras = text.split(/\n[ \t]*\n+/).map((p) => p.split('\n').map((l) => l.trim()).filter(Boolean)).filter((p) => p.length);
  const blocks = [];
  for (let j = 0; j < paras.length; j += 1) {
    const p = paras[j];
    const first = p[0];
    const chapter = first.length <= 80 && (CHAPTER_RE.test(first) || NAMED_RE.test(first));
    if (chapter && p.length <= 2) {
      let title = p.join(' ');
      // "CHAPTER I." then a short title line in its own paragraph.
      const nxt = paras[j + 1];
      const own = CHAPTER_RE.exec(first);
      const bare = !!own && !String(own[3] || '').trim();
      const shortTitle = nxt && nxt.length === 1 && nxt[0].length <= 60 && (!/[.!?,;:]$/.test(nxt[0]) || (/[!?]$/.test(nxt[0]) && nxt[0].split(/\s+/).length <= 6));
      if (p.length === 1 && bare && shortTitle && !CHAPTER_RE.test(nxt[0]) && /^[\p{Lu}"'“‘]/u.test(nxt[0])) {
        title = `${unshout(first.replace(/[.:]+$/, ''))}. ${nxt[0]}`;
        j += 1;
      }
      blocks.push(plainBlock('h2', unshout(title)));
      continue;
    }
    blocks.push(plainBlock('p', p.join(' ')));
  }
  // The first short line is the title; "by Someone" near it is the author.
  if (blocks.length && blocks[0].type === 'p' && blocks[0].text.length <= 90 && !/[.!?]$/.test(blocks[0].text)) {
    blocks[0].type = 'h1';
    blocks[0].text = unshout(blocks[0].text);
  }
  return finish(blocks, path, {});
}

function finish(blocks, path, meta) {
  let title = meta.title || '';
  let author = meta.author || '';
  const h1 = blocks.findIndex((b) => b.type === 'h1');
  if (!title && h1 >= 0 && h1 < 6) title = blocks[h1].text;
  if (!author) {
    const from = h1 >= 0 ? h1 + 1 : 0;
    for (let j = from; j < Math.min(blocks.length, from + 4); j += 1) {
      const a = blocks[j].type === 'p' && blocks[j].text.length <= 90 ? authorFrom(blocks[j].text) : '';
      if (a) {
        author = a;
        blocks[j] = { ...blocks[j], byline: true };
        break;
      }
    }
  }
  if (!author && h1 >= 0) author = imprintAuthor(blocks[h1 + 1]);
  if (!title) title = nameOf(path);
  // Cumulative characters and words, for percent read and time left.
  let chars = 0;
  let words = 0;
  for (const b of blocks) {
    b.chars = chars;
    b.words = words;
    chars += b.text.length + 1;
    words += b.text ? b.text.split(/\s+/).length : 0;
  }
  const chapters = [];
  blocks.forEach((b, index) => {
    if (b.type === 'h2' || b.type === 'h3' || (b.type === 'h1' && index !== h1)) chapters.push({ index, title: b.text, level: b.type === 'h3' ? 2 : 1 });
  });
  if (h1 >= 0) chapters.unshift({ index: h1, title: blocks[h1].text, level: 0 });
  return { title, author, blocks, chapters, chars, words };
}

export function parseBook(src, path) {
  return /\.(md|markdown)$/i.test(path || '') ? parseMarkdown(src, path) : parseText(src, path);
}

// Title and author from the first few kilobytes, for covers of books not opened yet.
export function peekBook(head, path) {
  const b = parseBook(head, path);
  return { title: b.title, author: b.author };
}

// The chapter a block belongs to (index into chapters), or -1.
export function chapterAt(book, blockIndex) {
  let found = -1;
  for (let j = 0; j < book.chapters.length; j += 1) {
    if (book.chapters[j].index <= blockIndex) found = j;
    else break;
  }
  return found;
}
