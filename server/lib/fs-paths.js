// Virtual paths for the files API. A virtual path is absolute and '/'-separated,
// like /Documents/letter.folio; '/' is the user's own root folder.
// Every name is checked, and every resolved path must stay inside the user's root
// with no symbolic link anywhere on the way.
import fs from 'node:fs';
import path from 'node:path';
import { HttpError } from './http.js';

export const MAX_NAME_BYTES = 255;
const MAX_DEPTH = 64;
const CONTROL_RE = /[\u0000-\u001f\u007f]/;

/** Returns a plain sentence describing what is wrong with a file or folder name, or null. */
export function nameProblem(name) {
  if (typeof name !== 'string' || name === '') return 'Names cannot be empty.';
  if (name === '.' || name === '..') return 'Names cannot be "." or "..".';
  if (name.includes('/') || name.includes('\\')) return 'Names cannot contain / or \\.';
  if (CONTROL_RE.test(name)) return 'Names cannot contain control characters.';
  if (Buffer.byteLength(name, 'utf8') > MAX_NAME_BYTES) return 'Names can be at most 255 bytes long.';
  return null;
}

/** '/a//b/' -> { path: '/a/b', parts: ['a', 'b'] }. Throws 400 for anything unsafe. */
export function parsePath(input) {
  if (input === undefined || input === null || input === '') {
    throw new HttpError(400, 'Give a path, for example /Documents.', 'bad_path');
  }
  if (typeof input !== 'string') throw new HttpError(400, 'A path must be text, for example /Documents.', 'bad_path');
  if (input.length > 8192) throw new HttpError(400, 'That path is too long.', 'bad_path');
  const parts = input.split('/').filter((p) => p !== '').map((p) => p.normalize('NFC'));
  if (parts.length > MAX_DEPTH) throw new HttpError(400, 'That path has too many folders in it.', 'bad_path');
  for (const part of parts) {
    const problem = nameProblem(part);
    if (problem) throw new HttpError(400, `"${printable(part)}" is not a valid name. ${problem}`, 'bad_name');
  }
  return { path: '/' + parts.join('/'), parts };
}

/** Joins a parent virtual path and one child name. */
export function joinPath(parent, name) {
  return parent === '/' ? `/${name}` : `${parent}/${name}`;
}

export function parentPath(vpath) {
  const i = vpath.lastIndexOf('/');
  return i <= 0 ? '/' : vpath.slice(0, i);
}

export function baseName(vpath) {
  return vpath === '/' ? '' : vpath.slice(vpath.lastIndexOf('/') + 1);
}

/** True when `child` is `parent` itself or lies somewhere inside it. */
export function isInside(child, parent) {
  if (parent === '/') return true;
  return child === parent || child.startsWith(parent + '/');
}

/**
 * Maps checked parts to a real path inside `root`. Refuses to pass through or land on a
 * symbolic link, so a link planted on disk can never lead outside the user's root.
 */
export function resolveInside(root, parts) {
  const abs = path.join(root, ...parts);
  if (abs !== root && !abs.startsWith(root + path.sep)) {
    throw new HttpError(400, 'That path leads outside your files.', 'bad_path');
  }
  let cur = root;
  for (const part of parts) {
    cur = path.join(cur, part);
    let st;
    try {
      st = fs.lstatSync(cur);
    } catch (err) {
      if (err.code === 'ENOENT' || err.code === 'ENOTDIR') break;
      throw err;
    }
    if (st.isSymbolicLink()) throw new HttpError(403, 'Links to other places are not followed.', 'link');
  }
  return abs;
}

function printable(s) {
  return s.replace(/[\u0000-\u001f\u007f]/g, '?').slice(0, 60);
}
