// File types for the files API: the `mime` shown in entries, the Content-Type used when
// streaming, and which files are searched by content.
import path from 'node:path';

const TYPES = {
  // text
  '.txt': 'text/plain',
  '.text': 'text/plain',
  '.log': 'text/plain',
  '.md': 'text/markdown',
  '.markdown': 'text/markdown',
  '.csv': 'text/csv',
  '.tsv': 'text/tab-separated-values',
  '.html': 'text/html',
  '.htm': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.json': 'application/json',
  '.xml': 'application/xml',
  '.yaml': 'text/yaml',
  '.yml': 'text/yaml',
  // Studiolo documents (text based)
  '.folio': 'text/plain',
  '.abacus': 'text/plain',
  '.tavola': 'text/plain',
  '.deck': 'text/plain',
  // images
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  // audio
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.weba': 'audio/webm',
  // video
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.ogv': 'video/ogg',
  '.mov': 'video/quicktime',
  // other documents
  '.pdf': 'application/pdf',
  '.epub': 'application/epub+zip',
  '.zip': 'application/zip',
};

const SEARCHABLE = new Set(['.txt', '.md', '.folio', '.abacus', '.csv', '.json', '.html', '.css', '.js', '.tavola', '.deck', '.mono']);
// Types a browser could run scripts in when opened directly; they get a sandbox policy.
const ACTIVE = new Set(['text/html', 'image/svg+xml', 'application/xml']);

export function mimeFor(name) {
  return TYPES[path.extname(String(name)).toLowerCase()] || 'application/octet-stream';
}

export function contentTypeFor(name) {
  const mime = mimeFor(name);
  if (mime.startsWith('text/') || mime === 'application/json' || mime === 'application/xml') return `${mime}; charset=utf-8`;
  return mime;
}

export function isActiveType(mime) {
  return ACTIVE.has(mime);
}

export function isSearchable(name) {
  return SEARCHABLE.has(path.extname(String(name)).toLowerCase());
}

export function isImage(mime) {
  return mime.startsWith('image/');
}
