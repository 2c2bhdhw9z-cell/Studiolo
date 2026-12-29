// Studiolo UI kit: file dialogs over the files API.
//   const paths = await openFileDialog({ title: 'Open', startIn: '/Documents', accept: ['.md'], multiple: true }); // array or null
//   const path = await saveFileDialog({ title: 'Save as', startIn: '/Documents', suggestedName: 'letter.md', accept: ['.md'] }); // string or null
import { html, render, useState, useEffect, useRef, useLayoutEffect, useMemo } from '/os/lib.js';
import { api } from '/os/api.js';
import { cx, Button } from './controls.js';
import { DialogPanel, confirm, prompt } from './dialog.js';
import { formatBytes, formatDate } from './format.js';

const FOLDER_ICONS = { documents: 'folder-documents', pictures: 'folder-pictures', music: 'folder-music', notes: 'folder-notes', library: 'folder-library' };
const EXT_ICONS = {
  md: 'markdown', markdown: 'markdown', txt: 'text', text: 'text', log: 'text', folio: 'folio', abacus: 'abacus', tavola: 'tavola', deck: 'deck',
  csv: 'csv', tsv: 'csv', json: 'json', html: 'html', htm: 'html', pdf: 'pdf', ics: 'calendar', vcf: 'contact', epub: 'book', mono: 'mono',
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', svg: 'image', avif: 'image', bmp: 'image',
  mp3: 'audio', wav: 'audio', ogg: 'audio', flac: 'audio', m4a: 'audio', opus: 'audio',
  mp4: 'video', webm: 'video', mov: 'video', mkv: 'video',
  zip: 'archive', tar: 'archive', gz: 'archive', tgz: 'archive', '7z': 'archive',
  js: 'code', mjs: 'code', ts: 'code', css: 'code', py: 'code', sh: 'code', c: 'code', rs: 'code', go: 'code', java: 'code', xml: 'code', yml: 'code', yaml: 'code',
};

export function fileIconFor(entry) {
  if (entry.type === 'dir') return `/theme/icons/files/${FOLDER_ICONS[entry.name.toLowerCase()] || 'folder'}.svg`;
  const dot = entry.name.lastIndexOf('.');
  const ext = dot > 0 ? entry.name.slice(dot + 1).toLowerCase() : '';
  return `/theme/icons/files/${EXT_ICONS[ext] || 'file'}.svg`;
}

const join = (dir, name) => (dir === '/' ? `/${name}` : `${dir}/${name}`);
const parentOf = (p) => (p === '/' ? '/' : p.slice(0, p.lastIndexOf('/')) || '/');
const normExts = (accept) => (Array.isArray(accept) ? accept : accept ? [accept] : []).map((x) => String(x).toLowerCase()).filter(Boolean).map((x) => (x.startsWith('.') ? x : `.${x}`));
const matches = (name, exts) => !exts.length || exts.some((x) => name.toLowerCase().endsWith(x) && name.length > x.length);

function nameError(name) {
  if (!name.trim()) return 'Type a name.';
  if (name.includes('/')) return 'A name cannot contain “/”.';
  if (name === '.' || name === '..') return 'That name is not allowed.';
  if (name.length > 255) return 'That name is too long.';
  return null;
}

function FileDialog({ mode, title, startIn, accept, multiple, suggestedName, done }) {
  const exts = useMemo(() => normExts(accept), [accept]);
  const saving = mode === 'save';
  const [path, setPath] = useState(null);
  const [entries, setEntries] = useState([]);
  const [places, setPlaces] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sel, setSel] = useState([]); // selected paths
  const [active, setActive] = useState(0); // keyboard row
  const [name, setName] = useState(suggestedName || '');
  const [nameErr, setNameErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const listRef = useRef();
  const nameRef = useRef();
  const anchor = useRef(-1);
  const seq = useRef(0);

  const shown = useMemo(
    () => entries.filter((e) => !e.name.startsWith('.') && (e.type === 'dir' || matches(e.name, exts))),
    [entries, exts]
  );

  async function load(p, { select, fallback = true } = {}) {
    const n = ++seq.current;
    setLoading(true);
    try {
      const res = await api.get(`/api/fs/list?path=${encodeURIComponent(p)}`);
      if (n !== seq.current) return;
      setPath(res.path || p);
      setEntries(res.entries || []);
      setError(null);
      const list = (res.entries || []).filter((e) => !e.name.startsWith('.') && (e.type === 'dir' || matches(e.name, exts)));
      const i = select ? Math.max(0, list.findIndex((e) => e.path === select)) : 0;
      setActive(i);
      setSel(select ? [select] : []);
      anchor.current = select ? i : -1;
    } catch (err) {
      if (n !== seq.current) return;
      if (fallback && err.status === 404 && p !== '/') return load(parentOf(p), { fallback: true });
      setPath(p);
      setEntries([]);
      setError(err.status === 401 ? 'Sign in to Studiolo to browse your files.' : err.message || 'The files could not be listed.');
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }

  useEffect(() => {
    load(startIn || '/');
    api
      .get('/api/fs/list?path=%2F')
      .then((res) => setPlaces((res.entries || []).filter((e) => e.type === 'dir' && !e.name.startsWith('.'))))
      .catch(() => {});
  }, []);

  // In the save dialog the name field has focus with the name (without its extension) selected.
  useLayoutEffect(() => {
    const el = nameRef.current;
    if (!saving || !el) return;
    el.focus({ preventScroll: true });
    const dot = el.value.lastIndexOf('.');
    el.setSelectionRange(0, dot > 0 ? dot : el.value.length);
  }, []);

  // Keep the keyboard row in view.
  useEffect(() => {
    listRef.current?.querySelector(`[data-row="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, shown]);

  function go(p) {
    load(p);
    if (!saving) listRef.current?.focus({ preventScroll: true });
  }

  function clickRow(e, i) {
    const entry = shown[i];
    setActive(i);
    if (multiple && !saving && (e.shiftKey || e.ctrlKey || e.metaKey)) {
      if (entry.type === 'dir') return;
      if (e.shiftKey && anchor.current >= 0) {
        const [a, b] = [Math.min(anchor.current, i), Math.max(anchor.current, i)];
        setSel(shown.slice(a, b + 1).filter((x) => x.type !== 'dir').map((x) => x.path));
      } else {
        setSel((s) => (s.includes(entry.path) ? s.filter((x) => x !== entry.path) : [...s.filter((x) => shown.find((y) => y.path === x)?.type !== 'dir'), entry.path]));
        anchor.current = i;
      }
      return;
    }
    anchor.current = i;
    setSel([entry.path]);
    if (saving && entry.type !== 'dir') {
      setName(entry.name);
      setNameErr(null);
    }
  }

  async function activate(entry) {
    if (!entry) return;
    if (entry.type === 'dir') return go(entry.path);
    if (saving) {
      setName(entry.name);
      return save(entry.name);
    }
    done([entry.path]);
  }

  function chooseOpen() {
    const chosen = sel.map((p) => shown.find((e) => e.path === p)).filter(Boolean);
    if (chosen.length === 1 && chosen[0].type === 'dir') return go(chosen[0].path);
    const files = chosen.filter((e) => e.type !== 'dir');
    if (files.length) done(files.map((e) => e.path));
  }

  async function save(typed = name) {
    if (!path || error || busy) return;
    let n = typed.trim();
    const msg = nameError(n);
    if (msg) {
      setNameErr(msg);
      nameRef.current?.focus();
      return;
    }
    if (exts.length && !matches(n, exts)) n += exts[0];
    const target = join(path, n);
    setBusy(true);
    try {
      let existing = null;
      try {
        existing = await api.get(`/api/fs/stat?path=${encodeURIComponent(target)}`);
      } catch (err) {
        if (err.status !== 404) throw err;
      }
      if (existing && existing.type === 'dir') {
        setNameErr(`There is a folder called “${n}” here. Choose another name.`);
        return;
      }
      if (existing) {
        const ok = await confirm({
          title: 'Replace existing file?',
          message: `“${n}” already exists in ${path === '/' ? 'Home' : path.split('/').pop()}. Replacing it overwrites what is in it now.`,
          confirmLabel: 'Replace',
          danger: true,
        });
        if (!ok) {
          nameRef.current?.focus();
          return;
        }
      }
      done(target);
    } catch (err) {
      setNameErr(err.message || 'Could not check that name.');
    } finally {
      setBusy(false);
    }
  }

  // After New folder, the keyboard goes where the next thing is typed: the file name field
  // in the save dialog (base name selected), the list in the open dialog.
  function focusMain() {
    const el = saving ? nameRef.current : listRef.current;
    if (!el || !el.isConnected) return;
    el.focus({ preventScroll: true });
    if (saving) {
      const dot = el.value.lastIndexOf('.');
      el.setSelectionRange(0, dot > 0 ? dot : el.value.length);
    }
  }

  async function newFolder() {
    const taken = new Set(entries.map((e) => e.name.toLowerCase()));
    let suggestion = 'New folder';
    for (let i = 2; taken.has(suggestion.toLowerCase()); i++) suggestion = `New folder ${i}`;
    const folder = await prompt({
      title: 'New folder',
      label: 'Name',
      value: suggestion,
      confirmLabel: 'Create',
      validate: (v) => nameError(v.trim()) || (taken.has(v.trim().toLowerCase()) ? 'Something here already has that name.' : null),
    });
    if (folder == null) return; // Escape or Cancel: nothing made, focus back on New folder
    const target = join(path, folder.trim());
    try {
      await api.post('/api/fs/mkdir', { path: target });
      if (path === '/') setPlaces((p) => [...p, { name: folder.trim(), path: target, type: 'dir' }].sort((a, b) => a.name.localeCompare(b.name)));
      if (saving) await load(target);
      else await load(path, { select: target });
      focusMain();
      setTimeout(focusMain, 0); // after the re-render that shows the new folder
    } catch (err) {
      setError(null);
      await confirm({ title: 'Could not create the folder', message: err.message, confirmLabel: 'OK', cancelLabel: 'Close' });
    }
  }

  function onListKey(e) {
    const n = shown.length;
    const move = (i) => {
      const j = Math.max(0, Math.min(n - 1, i));
      setActive(j);
      if (!n) return;
      if (multiple && !saving && e.shiftKey && anchor.current >= 0) {
        const [a, b] = [Math.min(anchor.current, j), Math.max(anchor.current, j)];
        setSel(shown.slice(a, b + 1).filter((x) => x.type !== 'dir').map((x) => x.path));
      } else {
        anchor.current = j;
        setSel([shown[j].path]);
        if (saving && shown[j].type !== 'dir') setName(shown[j].name);
      }
    };
    if (e.key === 'ArrowDown') { e.preventDefault(); move(active + 1); }
    else if (e.key === 'ArrowUp' && e.altKey) { e.preventDefault(); if (path !== '/') load(parentOf(path), { select: path }); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(active - 1); }
    else if (e.key === 'Home') { e.preventDefault(); move(0); }
    else if (e.key === 'End') { e.preventDefault(); move(n - 1); }
    else if (e.key === 'Backspace') { e.preventDefault(); if (path !== '/') load(parentOf(path), { select: path }); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (!n) return;
      const entry = shown[active];
      if (!saving && multiple && sel.length > 1) return chooseOpen();
      activate(entry);
    } else if (e.key === ' ' && multiple && !saving && n) {
      e.preventDefault();
      const entry = shown[active];
      if (entry.type !== 'dir') setSel((s) => (s.includes(entry.path) ? s.filter((x) => x !== entry.path) : [...s, entry.path]));
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && multiple && !saving) {
      e.preventDefault();
      setSel(shown.filter((x) => x.type !== 'dir').map((x) => x.path));
    }
  }

  const crumbs = path ? (path === '/' ? [] : path.slice(1).split('/')) : [];
  const chosenFiles = sel.filter((p) => shown.find((e) => e.path === p && e.type !== 'dir'));
  const chosenDir = sel.length === 1 && shown.find((e) => e.path === sel[0] && e.type === 'dir');
  const filterText = exts.length ? `Showing ${exts.join(', ')} files and folders` : '';

  const footer = html`<div class="st-filedlg__foot">
    ${saving
      ? html`<label class="st-filedlg__name">
          <span>Name</span>
          <input
            ref=${nameRef}
            class=${cx('st-filedlg__nameinput', nameErr && 'is-invalid')}
            value=${name}
            aria-invalid=${nameErr ? 'true' : undefined}
            aria-describedby="st-filedlg-nameerr"
            autocomplete="off"
            spellcheck="false"
            onInput=${(e) => { setName(e.currentTarget.value); setNameErr(null); }}
            onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }}
          />
        </label>`
      : html`<span class="st-filedlg__count">${chosenFiles.length > 1 ? `${chosenFiles.length} files chosen` : ''}</span>`}
    <span class="st-filedlg__filter">${filterText}</span>
    <span class="st-filedlg__spacer"></span>
    <${Button} onClick=${() => done(null)}>Cancel<//>
    ${saving
      ? html`<${Button} variant="primary" disabled=${busy || !name.trim() || !path || !!error} onClick=${() => save()}>Save<//>`
      : html`<${Button} variant="primary" disabled=${!chosenFiles.length && !chosenDir} onClick=${chooseOpen}>${chosenDir && !chosenFiles.length ? 'Open folder' : 'Open'}<//>`}
    ${nameErr && html`<p class="st-filedlg__err" id="st-filedlg-nameerr" role="alert">${nameErr}</p>`}
  </div>`;

  return html`<${DialogPanel} title=${title} size="l" class="st-filedlg" onClose=${() => done(null)} footer=${footer}>
    <div class="st-filedlg__grid">
      <nav class="st-filedlg__places" aria-label="Places">
        <div class="st-filedlg__heading">Places</div>
        ${[{ name: 'Home', path: '/', type: 'dir', home: true }, ...places].map(
          (p) => html`<button
            type="button"
            class=${cx('st-filedlg__place', path === p.path && 'is-current')}
            aria-current=${path === p.path ? 'true' : undefined}
            onClick=${() => go(p.path)}
          >
            <img src=${p.home ? '/theme/icons/files/folder-open.svg' : fileIconFor(p)} alt="" width="16" height="16" />
            <span>${p.name}</span>
          </button>`
        )}
      </nav>
      <div class="st-filedlg__main">
        <div class="st-filedlg__bar">
          <nav class="st-filedlg__crumbs" aria-label="Folder path">
            <button type="button" class="st-filedlg__crumb" onClick=${() => go('/')} aria-current=${path === '/' ? 'true' : undefined}>Home</button>
            ${crumbs.map((c, i) => {
              const p = '/' + crumbs.slice(0, i + 1).join('/');
              return html`<span class="st-filedlg__sep" aria-hidden="true">›</span>
                <button type="button" class="st-filedlg__crumb" onClick=${() => go(p)} aria-current=${i === crumbs.length - 1 ? 'true' : undefined}>${c}</button>`;
            })}
          </nav>
          <${Button} size="s" icon="folder-plus" onClick=${newFolder} disabled=${!path || !!error}>New folder<//>
        </div>
        <div
          ref=${listRef}
          class="st-filedlg__list"
          role="listbox"
          tabindex="0"
          aria-label=${path === '/' ? 'Home' : path ? path.split('/').pop() : 'Files'}
          aria-multiselectable=${multiple && !saving ? 'true' : undefined}
          aria-activedescendant=${shown[active] ? `st-filedlg-row-${active}` : undefined}
          data-autofocus=${saving ? undefined : ''}
          onKeyDown=${onListKey}
        >
          ${error
            ? html`<p class="st-filedlg__empty" role="alert">${error}</p>`
            : !loading && !shown.length
              ? html`<p class="st-filedlg__empty">${entries.length ? `No ${exts.join(', ')} files in this folder.` : 'This folder is empty.'}</p>`
              : shown.map(
                  (e, i) => html`<div
                    key=${e.path}
                    id=${`st-filedlg-row-${i}`}
                    data-row=${i}
                    role="option"
                    aria-selected=${sel.includes(e.path) ? 'true' : 'false'}
                    class=${cx('st-filedlg__row', sel.includes(e.path) && 'is-selected', i === active && 'is-active')}
                    onMouseDown=${(ev) => ev.shiftKey && ev.preventDefault()}
                    onClick=${(ev) => clickRow(ev, i)}
                    onDblClick=${() => activate(e)}
                  >
                    <img src=${fileIconFor(e)} alt="" width="20" height="20" draggable="false" />
                    <span class="st-filedlg__fname">${e.name}</span>
                    <span class="st-filedlg__fsize">${e.type === 'dir' ? '' : formatBytes(e.size)}</span>
                    <span class="st-filedlg__fdate">${e.mtime ? formatDate(e.mtime) : ''}</span>
                  </div>`
                )}
        </div>
      </div>
    </div>
  <//>`;
}

function mountDialog(props) {
  const host = document.createElement('div');
  host.className = 'st-layer st-dialog-layer';
  document.body.appendChild(host);
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      render(null, host);
      host.remove();
      resolve(value);
    };
    render(html`<${FileDialog} ...${props} done=${done} />`, host);
  });
}

// await openFileDialog({ title, startIn, accept: ['.md'], multiple }) -> array of chosen paths, or null when cancelled.
export function openFileDialog({ title = 'Open', startIn = '/', accept, multiple = false } = {}) {
  return mountDialog({ mode: 'open', title, startIn, accept, multiple });
}

// await saveFileDialog({ title, startIn, suggestedName, accept }) -> the chosen path, or null. Writes nothing itself;
// asks "Replace existing file?" first when the name is taken; adds accept[0] when the name has none of the extensions.
export function saveFileDialog({ title = 'Save', startIn = '/', suggestedName = '', accept } = {}) {
  return mountDialog({ mode: 'save', title, startIn, suggestedName, accept });
}
