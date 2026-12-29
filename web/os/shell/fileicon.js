// File-type icons from /theme/icons/files/ (mapping suggested in /theme/icons/README.md).
const EXT = {
  md: 'markdown', markdown: 'markdown', txt: 'text', folio: 'folio', abacus: 'abacus', csv: 'csv',
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', svg: 'image',
  wav: 'audio', mp3: 'audio', ogg: 'audio', m4a: 'audio', flac: 'audio',
  mp4: 'video', webm: 'video', mov: 'video', pdf: 'pdf',
  js: 'code', mjs: 'code', css: 'code', py: 'code', sh: 'code', html: 'html', htm: 'html',
  epub: 'book', ics: 'calendar', vcf: 'contact', json: 'json', zip: 'archive', tar: 'archive', gz: 'archive',
  tavola: 'tavola', deck: 'deck', mono: 'mono',
};
const FOLDERS = { documents: 'folder-documents', notes: 'folder-notes', pictures: 'folder-pictures', music: 'folder-music', library: 'folder-library' };

/** Icon URL for a file entry ({ name, type }) or a path. */
export function fileIcon(entry) {
  const name = String(entry?.name || String(entry?.path || '').split('/').pop() || '');
  if (entry?.type === 'dir') return `/theme/icons/files/${FOLDERS[name.toLowerCase()] || 'folder'}.svg`;
  const m = /\.([^.]+)$/.exec(name.toLowerCase());
  return `/theme/icons/files/${(m && EXT[m[1]]) || 'file'}.svg`;
}

/** "/Documents/Letters" for "/Documents/Letters/x.md". */
export function parentOf(path) {
  const p = String(path || '');
  const i = p.lastIndexOf('/');
  return i <= 0 ? '/' : p.slice(0, i);
}
