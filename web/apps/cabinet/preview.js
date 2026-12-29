// Cabinet's own preview for files no app claims: text (Markdown as text), pictures, SVG, audio, video.
import { html, useEffect, useRef, useState } from '/os/lib.js';
import { api } from '/os/api.js';
import { Button, Glyph, Spinner, formatBytes } from '/ui/index.js';
import { enc, previewKind, downloadEntry } from './util.js';

const MAX_TEXT = 512 * 1024;

export function Preview({ entry, apps = [], os, onClose }) {
  const kind = previewKind(entry);
  const src = `/api/fs/read?path=${enc(entry.path)}&v=${entry.mtime || 0}`;
  const [text, setText] = useState(null);
  const [err, setErr] = useState(null);
  const ref = useRef(null);

  useEffect(() => {
    ref.current?.focus();
  }, []);
  useEffect(() => {
    if (kind !== 'text') return undefined;
    let alive = true;
    setText(null);
    setErr(null);
    api.get(src, { raw: true, headers: entry.size > MAX_TEXT ? { Range: `bytes=0-${MAX_TEXT - 1}` } : {} })
      .then((res) => res.text())
      .then((t) => alive && setText(t))
      .catch((e) => alive && setErr(e.message));
    return () => {
      alive = false;
    };
  }, [entry.path, entry.mtime]);

  function onKeyDown(ev) {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      ev.stopPropagation();
      onClose();
    }
  }

  let content;
  if (kind === 'image') content = html`<img class="cab-preview__img" src=${src} alt=${entry.name} />`;
  else if (kind === 'audio') content = html`<audio class="cab-preview__audio" controls src=${src}></audio>`;
  else if (kind === 'video') content = html`<video class="cab-preview__video" controls src=${src}></video>`;
  else if (kind === 'text') {
    content = err
      ? html`<p class="cab-preview__msg">Cabinet could not read this file: ${err}</p>`
      : text === null
        ? html`<${Spinner} label="Loading" />`
        : html`<pre class="cab-preview__text" tabindex="0">${text}${entry.size > MAX_TEXT ? `\n\n… (only the first ${formatBytes(MAX_TEXT)} of ${formatBytes(entry.size)} are shown)` : ''}</pre>`;
  } else {
    content = html`<p class="cab-preview__msg">Cabinet cannot show a preview of this kind of file. You can download it instead.</p>`;
  }

  return html`<div class="cab-preview" role="dialog" aria-label=${`Preview of ${entry.name}`} tabindex="-1" ref=${ref} onKeyDown=${onKeyDown}>
    <div class="cab-preview__bar">
      <span class="cab-preview__title" title=${entry.path}>${entry.name}</span>
      <span class="cab-preview__meta">${formatBytes(entry.size || 0)}</span>
      ${apps.map((a) => html`<${Button} size="s" key=${a.id} onClick=${() => { os.openApp(a.id, { path: entry.path }); onClose(); }}>Open in ${a.name}<//>`)}
      <${Button} size="s" onClick=${() => downloadEntry(entry)}>Download<//>
      <${Button} variant="quiet" size="s" aria-label="Close preview" title="Close preview (Escape)" onClick=${onClose}><${Glyph} name="close" class="cab-preview__x" /><//>
    </div>
    <div class="cab-preview__body">${content}</div>
  </div>`;
}
