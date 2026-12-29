// Proscenio: the deck model, themes, layouts and the slide renderer shared by the editor,
// the presentation, the presenter view and the HTML export.
import { html } from '/os/lib.js';

export const EXT = '.deck';
export const DIR = '/Documents';
export const W = 1280;
export const H = 720;
export const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg'];

const D = '"EB Garamond", Garamond, "Iowan Old Style", Georgia, serif';
const U = '"Alegreya Sans", "Gill Sans", "Segoe UI", system-ui, sans-serif';

// Sizes are px on the 1280 x 720 slide; every theme has its own scale.
export const THEMES = {
  intarsia: { label: 'Intarsia', bg: '#3b2a1e', bg2: '#4a3626', ink: '#f3e7d3', ink2: '#d7c3a4', accent: '#d9a441', line: 'rgba(243,231,211,.25)', display: D, body: U, sizes: { s: 24, m: 32, l: 50, xl: 76 } },
  fresco: { label: 'Fresco', bg: '#f1e6d6', bg2: '#e8d8c2', ink: '#3a2a22', ink2: '#6e5446', accent: '#b5523b', line: 'rgba(58,42,34,.22)', display: D, body: U, sizes: { s: 24, m: 32, l: 52, xl: 80 } },
  lapis: { label: 'Lapis Night', bg: '#14213d', bg2: '#1c2d52', ink: '#eef1f8', ink2: '#b8c2da', accent: '#e3b54a', line: 'rgba(238,241,248,.22)', display: D, body: U, sizes: { s: 24, m: 32, l: 50, xl: 78 } },
  parchment: { label: 'Parchment', bg: '#f7efd9', bg2: '#efe2c0', ink: '#2b2118', ink2: '#5b4a39', accent: '#8e2a1d', line: 'rgba(43,33,24,.25)', display: D, body: D, sizes: { s: 26, m: 34, l: 52, xl: 80 } },
};
export const SIZES = [
  { value: 's', label: 'Small' },
  { value: 'm', label: 'Body' },
  { value: 'l', label: 'Heading' },
  { value: 'xl', label: 'Display' },
];

// Block boxes in slide px. role: 'title' uses the display face.
export const LAYOUTS = {
  title: {
    label: 'Title',
    blocks: {
      title: { x: 120, y: 210, w: 1040, h: 190, size: 'xl', align: 'center', role: 'title', ph: 'Presentation title', valign: 'end' },
      subtitle: { x: 160, y: 420, w: 960, h: 120, size: 'm', align: 'center', ph: 'Subtitle', muted: true },
    },
  },
  'title-text': {
    label: 'Title and text',
    blocks: {
      title: { x: 96, y: 56, w: 1088, h: 100, size: 'l', role: 'title', ph: 'Slide title', valign: 'end' },
      body: { x: 96, y: 186, w: 1088, h: 480, size: 'm', ph: 'Text: use the bullet button for a list' },
    },
  },
  'two-columns': {
    label: 'Two columns',
    blocks: {
      title: { x: 96, y: 56, w: 1088, h: 100, size: 'l', role: 'title', ph: 'Slide title', valign: 'end' },
      left: { x: 96, y: 186, w: 520, h: 480, size: 'm', ph: 'Left column' },
      right: { x: 664, y: 186, w: 520, h: 480, size: 'm', ph: 'Right column' },
    },
  },
  'image-caption': {
    label: 'Image with caption',
    image: { x: 0.2, y: 0.07, w: 0.6, h: 0.72 },
    blocks: {
      caption: { x: 96, y: 600, w: 1088, h: 90, size: 's', align: 'center', ph: 'Caption', muted: true },
    },
  },
  quote: {
    label: 'Quote',
    blocks: {
      quote: { x: 170, y: 150, w: 940, h: 340, size: 'l', role: 'title', italic: true, ph: 'Quotation', valign: 'center' },
      attribution: { x: 170, y: 520, w: 940, h: 80, size: 's', align: 'right', ph: '— Who said it', muted: true },
    },
  },
  section: {
    label: 'Section',
    blocks: {
      title: { x: 120, y: 250, w: 1040, h: 150, size: 'xl', role: 'title', ph: 'Section title', valign: 'end', rule: true },
      subtitle: { x: 120, y: 430, w: 1040, h: 100, size: 'm', ph: 'What this part is about', muted: true },
    },
  },
};
export const LAYOUT_OPTIONS = Object.entries(LAYOUTS).map(([value, l]) => ({ value, label: l.label }));
export const THEME_OPTIONS = Object.entries(THEMES).map(([value, t]) => ({ value, label: t.label }));

let n = 0;
export const newId = (p = 's') => `${p}${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function newSlide(layout = 'title-text') {
  return { id: newId(), layout, blocks: {}, images: [], notes: '' };
}
export function emptyDeck() {
  return { type: 'proscenio.deck', version: 1, theme: 'intarsia', slides: [newSlide('title')] };
}

// Only simple formatting survives: b/strong, i/em, u, br, ul/ol/li, div/p.
const ALLOWED = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'BR', 'UL', 'OL', 'LI', 'DIV', 'P']);
export function cleanHtml(src) {
  const box = document.createElement('div');
  box.innerHTML = String(src || '');
  const walk = (node) => {
    for (const c of [...node.childNodes]) {
      if (c.nodeType === 3) continue;
      if (c.nodeType !== 1 || /^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|LINK|META)$/.test(c.tagName)) { c.remove(); continue; }
      walk(c);
      if (!ALLOWED.has(c.tagName)) { c.replaceWith(...c.childNodes); continue; }
      for (const a of [...c.attributes]) c.removeAttribute(a.name);
    }
  };
  walk(box);
  return box.innerHTML;
}

export function parseDeck(text) {
  const d = JSON.parse(text);
  if (!d || typeof d !== 'object' || !Array.isArray(d.slides)) throw new Error('not a deck');
  const deck = { type: 'proscenio.deck', version: 1, theme: THEMES[d.theme] ? d.theme : 'intarsia', slides: [] };
  for (const s of d.slides) {
    if (!s || typeof s !== 'object') continue;
    const blocks = {};
    for (const [k, b] of Object.entries(s.blocks || {})) {
      if (!b) continue;
      blocks[k] = { html: cleanHtml(typeof b === 'string' ? b : b.html), ...(SIZES.some((z) => z.value === b.size) ? { size: b.size } : {}) };
    }
    const images = (Array.isArray(s.images) ? s.images : [])
      .filter((i) => i && typeof i.path === 'string')
      .map((i) => ({ id: String(i.id || newId('i')), path: i.path, x: num(i.x, 0.1), y: num(i.y, 0.1), w: num(i.w, 0.4), h: num(i.h, 0.4) }));
    deck.slides.push({ id: String(s.id || newId()), layout: LAYOUTS[s.layout] ? s.layout : 'title-text', blocks, images, notes: typeof s.notes === 'string' ? s.notes : '' });
  }
  if (!deck.slides.length) deck.slides.push(newSlide('title'));
  return deck;
}
const num = (v, d) => (Number.isFinite(+v) ? Math.max(0, Math.min(1, +v)) : d);
export const serialize = (deck) => JSON.stringify(deck, null, 1);

export const imgUrl = (p) => '/api/fs/read?path=' + encodeURIComponent(p);
export const plainText = (h) => {
  const box = document.createElement('div');
  box.innerHTML = h || '';
  return box.textContent.trim();
};

export function blockStyle(theme, spec, block) {
  const t = THEMES[theme] || THEMES.intarsia;
  const size = t.sizes[block?.size || spec.size] || t.sizes.m;
  return {
    left: spec.x + 'px', top: spec.y + 'px', width: spec.w + 'px', height: spec.h + 'px',
    fontSize: size + 'px',
    textAlign: spec.align || 'left',
    justifyContent: spec.valign === 'end' ? 'flex-end' : spec.valign === 'center' ? 'center' : 'flex-start',
  };
}

// One slide at 1280 x 720. `editor` gives { renderBlock(key, spec, style), renderImage(img) } to make parts editable.
export function Slide({ deck, slide, editor, srcFor }) {
  const theme = deck.theme;
  const L = LAYOUTS[slide.layout] || LAYOUTS['title-text'];
  return html`<div class=${`pr-slide pr-theme-${theme} pr-layout-${slide.layout}`}>
    ${Object.entries(L.blocks).map(([key, spec]) => {
      const style = blockStyle(theme, spec, slide.blocks[key]);
      const cls = `pr-block pr-b-${key}${spec.role === 'title' ? ' pr-display' : ''}${spec.italic ? ' pr-italic' : ''}${spec.muted ? ' pr-muted' : ''}${spec.rule ? ' pr-rule' : ''}`;
      if (editor) return editor.renderBlock(key, spec, style, cls);
      return html`<div key=${key} class=${cls} style=${style}><div class="pr-text" dangerouslySetInnerHTML=${{ __html: slide.blocks[key]?.html || '' }}></div></div>`;
    })}
    ${slide.images.map((img) =>
      editor
        ? editor.renderImage(img)
        : html`<img key=${img.id} class="pr-img" alt="" src=${srcFor ? srcFor(img.path) : imgUrl(img.path)} style=${{ left: img.x * 100 + '%', top: img.y * 100 + '%', width: img.w * 100 + '%', height: img.h * 100 + '%' }} />`
    )}
  </div>`;
}

// The slide look, used in the app, the presenter window and the exported file.
export function slideCss() {
  const themes = Object.entries(THEMES)
    .map(([id, t]) => `.pr-theme-${id}{--pr-bg:${t.bg};--pr-bg2:${t.bg2};--pr-ink:${t.ink};--pr-ink2:${t.ink2};--pr-accent:${t.accent};--pr-line:${t.line};--pr-display:${t.display};--pr-body:${t.body}}`)
    .join('\n');
  return `${themes}
.pr-slide{position:relative;width:${W}px;height:${H}px;overflow:hidden;background:var(--pr-bg);color:var(--pr-ink);font-family:var(--pr-body);box-sizing:border-box}
.pr-slide *{box-sizing:border-box}
.pr-theme-intarsia{background:linear-gradient(135deg,#3b2a1e 0%,#3b2a1e 60%,#45311f 100%)}
.pr-theme-intarsia::after{content:"";position:absolute;inset:18px;border:2px solid var(--pr-line);pointer-events:none}
.pr-theme-fresco{background:radial-gradient(ellipse at 20% 10%,#f6eddf 0%,#f1e6d6 45%,#e9d9c3 100%)}
.pr-theme-fresco::after{content:"";position:absolute;left:0;right:0;bottom:0;height:14px;background:linear-gradient(90deg,#b5523b,#c98b4a,#6f8fa8);pointer-events:none}
.pr-theme-lapis{background:radial-gradient(ellipse at 80% 0%,#22396b 0%,#14213d 55%,#0f1a31 100%)}
.pr-theme-lapis::after{content:"";position:absolute;left:96px;top:30px;width:120px;height:4px;background:var(--pr-accent);pointer-events:none}
.pr-theme-parchment{background:linear-gradient(180deg,#f7efd9,#f1e5c8)}
.pr-theme-parchment::after{content:"";position:absolute;inset:26px;border:1px solid var(--pr-line);outline:1px solid var(--pr-line);outline-offset:6px;pointer-events:none}
.pr-block{position:absolute;display:flex;flex-direction:column;line-height:1.25;overflow:hidden;z-index:2}
.pr-text{outline:none;min-height:1.25em;overflow-wrap:break-word}
.pr-display{font-family:var(--pr-display);line-height:1.1;font-weight:600}
.pr-italic{font-style:italic;font-weight:500}
.pr-muted{color:var(--pr-ink2)}
.pr-rule .pr-text{padding-bottom:18px;border-bottom:4px solid var(--pr-accent)}
.pr-layout-quote .pr-b-quote .pr-text::before{content:"\\201C";position:absolute;left:-70px;top:-40px;font-size:160px;color:var(--pr-accent);font-style:normal;line-height:1}
.pr-layout-quote .pr-b-quote{overflow:visible}
.pr-text ul,.pr-text ol{margin:.2em 0;padding-left:1.2em}
.pr-text li{margin:.25em 0}
.pr-text li::marker{color:var(--pr-accent)}
.pr-text p{margin:0}
.pr-img{position:absolute;object-fit:contain;z-index:3;display:block}
`;
}

// A self-contained page: every slide, images inlined. mode 'show' (arrow keys) or 'print' (one slide per page).
export function deckPage(title, deck, slidesHtml, mode = 'show') {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  // Without scripts (for example when the file is viewed from the server) every slide shows, one under the other.
  const show = `body{margin:0;background:#111}
.frame{width:${W}px;height:${H}px;margin:24px auto}
body.js{height:100vh;overflow:hidden}
body.js .frame{position:absolute;left:50%;top:50%;margin:0;transform-origin:center;display:none}
body.js .frame.on{display:block}
.count{position:fixed;right:16px;bottom:10px;color:#bbb;font:14px system-ui,sans-serif}`;
  const print = `@page{size:${W}px ${H}px;margin:0}
html,body{margin:0;background:#fff}
.frame{width:${W}px;height:${H}px;break-after:page;page-break-after:always;overflow:hidden}
.frame:last-child{break-after:auto;page-break-after:auto}
*{-webkit-print-color-adjust:exact;print-color-adjust:exact}`;
  const script = `<script>
(function(){document.body.classList.add('js');var f=[].slice.call(document.querySelectorAll('.frame')),i=0,c=document.querySelector('.count');
function fit(){var k=Math.min(innerWidth/${W},innerHeight/${H});f.forEach(function(e){e.style.transform='translate(-50%,-50%) scale('+k+')'})}
function go(n){i=Math.max(0,Math.min(f.length-1,n));f.forEach(function(e,j){e.classList.toggle('on',j===i)});c.textContent=(i+1)+' / '+f.length}
addEventListener('keydown',function(e){if(['ArrowRight','ArrowDown','PageDown',' ','Enter'].indexOf(e.key)>=0){e.preventDefault();go(i+1)}else if(['ArrowLeft','ArrowUp','PageUp','Backspace'].indexOf(e.key)>=0){e.preventDefault();go(i-1)}else if(e.key==='Home')go(0);else if(e.key==='End')go(f.length-1)});
addEventListener('click',function(){go(i+1)});addEventListener('resize',fit);fit();go(0)})();
</script>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>${slideCss()}
${mode === 'print' ? print : show}</style></head>
<body>
${slidesHtml.map((s) => `<div class="frame">${s}</div>`).join('\n')}
${mode === 'print' ? '' : `<div class="count"></div>${script}`}
</body></html>`;
}
