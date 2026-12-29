// Cabinet helpers: paths, kinds, names, uploads. No UI here.
import { api, clientId } from '/os/api.js';

export const enc = encodeURIComponent;
export const parentOf = (p) => {
  const i = String(p).lastIndexOf('/');
  return i <= 0 ? '/' : p.slice(0, i);
};
export const join = (dir, name) => `${dir === '/' ? '' : dir}/${name}`;
export const baseName = (p) => String(p).slice(String(p).lastIndexOf('/') + 1);
export const extOf = (name) => {
  const m = /\.([^./]+)$/.exec(name || '');
  return m && m.index > 0 ? m[1].toLowerCase() : '';
};
export function splitName(name, isDir = false) {
  const i = name.lastIndexOf('.');
  return !isDir && i > 0 ? [name.slice(0, i), name.slice(i)] : [name, ''];
}
/** true when `p` is `dir` itself or somewhere inside it. */
export const isInside = (p, dir) => p === dir || (dir === '/' ? true : p.startsWith(`${dir}/`));

export const PLACES = [
  { path: '/', label: 'Home' },
  { path: '/Desk', label: 'Desk' },
  { path: '/Documents', label: 'Documents' },
  { path: '/Pictures', label: 'Pictures' },
  { path: '/Music', label: 'Music' },
  { path: '/Notes', label: 'Notes' },
  { path: '/Library', label: 'Library' },
  { path: '/Downloads', label: 'Downloads' },
];

export const TAGS = [
  { id: 'Lapis', pigment: 'lapis' },
  { id: 'Vermilion', pigment: 'vermilion' },
  { id: 'Verdigris', pigment: 'verdigris' },
  { id: 'Ochre', pigment: 'ochre' },
  { id: 'Malachite', pigment: 'malachite' },
  { id: 'Murex', pigment: 'murex' },
];
export const pigmentOfTag = (t) => TAGS.find((x) => x.id === t)?.pigment || null;

const EXT_KIND = {
  txt: 'text', log: 'text', ini: 'text', cfg: 'text', rtf: 'text',
  md: 'markdown', markdown: 'markdown',
  folio: 'folio', abacus: 'abacus', tavola: 'tavola', deck: 'deck', mono: 'mono', pgn: 'pgn', coffer: 'coffer',
  ics: 'calendar', vcf: 'contact',
  csv: 'csv', tsv: 'csv',
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', svg: 'image', bmp: 'image', avif: 'image', ico: 'image',
  mp3: 'audio', wav: 'audio', ogg: 'audio', oga: 'audio', m4a: 'audio', flac: 'audio', aac: 'audio', opus: 'audio',
  mp4: 'video', webm: 'video', mov: 'video', m4v: 'video', ogv: 'video',
  pdf: 'pdf',
  js: 'code', mjs: 'code', ts: 'code', jsx: 'code', tsx: 'code', css: 'code', html: 'code', htm: 'code', py: 'code', sh: 'code',
  c: 'code', h: 'code', cpp: 'code', rs: 'code', go: 'code', java: 'code', rb: 'code', php: 'code', sql: 'code', xml: 'code', yml: 'code', yaml: 'code', toml: 'code',
  zip: 'archive', tar: 'archive', gz: 'archive', tgz: 'archive', '7z': 'archive', rar: 'archive', bz2: 'archive', xz: 'archive',
  json: 'json',
};
const KIND_LABEL = {
  folder: 'Folder', text: 'Text', markdown: 'Markdown', folio: 'Folio document', abacus: 'Abacus sheet', csv: 'Table (CSV)',
  tavola: 'Tavola board', deck: 'Proscenio deck', mono: 'Monochord song', pgn: 'Chess game (PGN)', coffer: 'Coffer backup',
  calendar: 'Calendar (iCalendar)', contact: 'Contacts (vCard)',
  image: 'Picture', audio: 'Audio', video: 'Video', pdf: 'PDF document', code: 'Code', archive: 'Archive', json: 'JSON data',
};

export function kindOf(e) {
  if (e.type === 'dir') return 'folder';
  const k = EXT_KIND[extOf(e.name)];
  if (k) return k;
  const mime = e.mime || '';
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('text/')) return 'text';
  return 'file';
}
// Kinds with no drawing of their own in /theme/icons/files/ use the plain file icon.
const KIND_ICON = { pgn: 'file', coffer: 'file' };
export const kindIcon = (kind) => KIND_ICON[kind] || kind;

export function kindLabel(e) {
  const k = kindOf(e);
  if (KIND_LABEL[k]) return KIND_LABEL[k];
  const ext = extOf(e.name);
  return ext ? `${ext} file` : 'File';
}

/** What Cabinet's own preview can show for this entry: 'image' | 'audio' | 'video' | 'text' | null. */
export function previewKind(e) {
  if (!e || e.type === 'dir') return null;
  const k = kindOf(e);
  if (k === 'image' || k === 'audio' || k === 'video') return k;
  if (['text', 'markdown', 'csv', 'code', 'json'].includes(k)) return 'text';
  if ((e.mime || '').startsWith('text/')) return 'text';
  return null;
}

/** A name that is free in `dir`: the name itself, else "stem copy.ext" (style copy) or "stem (2).ext". */
export async function freeName(dir, name, { style = 'number', isDir = false, alwaysChange = false } = {}) {
  const { entries } = await api.get(`/api/fs/list?path=${enc(dir)}`);
  const taken = new Set(entries.map((x) => x.name.toLowerCase()));
  if (!alwaysChange && !taken.has(name.toLowerCase())) return name;
  const [stem, ext] = splitName(name, isDir);
  let n = 1;
  let candidate;
  do {
    if (style === 'copy') candidate = n === 1 ? `${stem} copy${ext}` : `${stem} copy ${n}${ext}`;
    else candidate = `${stem} (${n + 1})${ext}`;
    n += 1;
  } while (taken.has(candidate.toLowerCase()));
  return candidate;
}

/** PUT a file with upload progress (fetch cannot report it). Resolves to the new entry. */
export function uploadFile(path, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', `/api/fs/write?path=${enc(path)}`);
    xhr.setRequestHeader('X-Requested-With', 'studiolo');
    xhr.setRequestHeader('X-Client-Id', clientId);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total) onProgress?.(e.loaded / e.total);
    };
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(data.error || `The upload failed (${xhr.status}).`));
    };
    xhr.onerror = () => reject(new Error('Cannot reach the Studiolo server. Check that it is running.'));
    xhr.send(file);
  });
}

export function downloadEntry(e) {
  const a = document.createElement('a');
  a.href = `/api/fs/read?path=${enc(e.path)}&download=1`;
  a.download = e.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function sortEntries(list, key, dir) {
  const mul = dir === 'desc' ? -1 : 1;
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  const cmp = {
    name: byName,
    mtime: (a, b) => (a.mtime || 0) - (b.mtime || 0) || byName(a, b),
    size: (a, b) => (a.size || 0) - (b.size || 0) || byName(a, b),
    kind: (a, b) => kindLabel(a).localeCompare(kindLabel(b)) || byName(a, b),
  }[key] || byName;
  return [...list].sort((a, b) => {
    const da = a.type === 'dir' ? 0 : 1;
    const db = b.type === 'dir' ? 0 : 1;
    if (da !== db) return da - db; // folders first, always
    return cmp(a, b) * mul;
  });
}
