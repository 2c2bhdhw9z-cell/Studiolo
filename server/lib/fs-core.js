// The private file system behind /api/fs. Each user has:
//   data/users/<id>/files/   their tree (virtual path "/" is this folder)
//   data/users/<id>/trash/   trashed items, one entry per trash id
//   data/users/<id>/tmp/     uploads in progress (renamed into place when complete)
//   fs-meta.json             { byPath: { "/Documents/a.md": { starred, tags } } }
//   fs-trash.json            { items: { <id>: { id, name, originalPath, deletedAt, size, type, meta } } }
// All times are milliseconds since 1970. Every change publishes `fs.changed` { op, paths, origin }.
// Other route modules can use these functions through `services.files`.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { HttpError } from './http.js';
import { parsePath, resolveInside, joinPath, parentPath, baseName, isInside, nameProblem, MAX_NAME_BYTES } from './fs-paths.js';
import { mimeFor, contentTypeFor, isActiveType, isSearchable, isImage } from './fs-mime.js';
import { seedRoot } from './fs-seed.js';

export const DEFAULT_QUOTA = 1024 ** 3; // 1 GB per user
export const MAX_FILE_BYTES = 50 * 1024 ** 2; // 50 MB per file
const SEARCH_TEXT_LIMIT = 1024 * 1024;
const WALK_LIMIT = 50_000;
const TRASH_ID_RE = /^[a-z0-9]{8,40}$/;
const MAX_TAGS = 8;
const MAX_TAG_CHARS = 32;

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const byFolderThenName = (a, b) =>
  (a.type === b.type ? 0 : a.type === 'dir' ? -1 : 1) || collator.compare(a.name, b.name) || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

function lstatOrNull(abs) {
  try {
    return fs.lstatSync(abs);
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return null;
    throw err;
  }
}

const isPlain = (st) => st && (st.isFile() || st.isDirectory());

/** Sum of file sizes below `abs` (or the size of the file itself). Links are not counted. */
function treeSize(abs) {
  const st = lstatOrNull(abs);
  if (!st) return 0;
  if (st.isFile()) return st.size;
  if (!st.isDirectory()) return 0;
  let total = 0;
  for (const d of fs.readdirSync(abs, { withFileTypes: true })) {
    if (d.isFile() || d.isDirectory()) total += treeSize(path.join(abs, d.name));
  }
  return total;
}

/** Copies files and folders; links and special files are skipped. */
function copyTree(src, dst) {
  const st = fs.lstatSync(src);
  if (st.isFile()) {
    fs.copyFileSync(src, dst, fs.constants.COPYFILE_EXCL);
    return;
  }
  if (!st.isDirectory()) return;
  fs.mkdirSync(dst);
  for (const d of fs.readdirSync(src, { withFileTypes: true })) {
    if (d.isFile() || d.isDirectory()) copyTree(path.join(src, d.name), path.join(dst, d.name));
  }
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Studiolo's own documents are JSON. Search reads only the words a person sees in them, so a
// match inside the file's plumbing ("stroke", "x") is not a hit and snippets read as prose.
const ENTITIES = new Map([['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"], ['nbsp', ' ']]);
const ENTITY = /&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z]{2,8});/gi;
const BLOCK_TAGS = new Set('address article aside blockquote br dd div dl dt figcaption figure footer h1 h2 h3 h4 h5 h6 header hr li ol p pre section table td th tr ul'.split(' '));

function decodeEntity(all, e) {
  if (e[0] !== '#') return ENTITIES.get(e.toLowerCase()) ?? all;
  const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : all;
}

/** The ">" that ends the tag opened at `lt`, skipping quoted attribute values; -1 if a quote never closes. */
function quotedTagEnd(html, lt) {
  let quote = '';
  let last = '';
  for (let j = lt + 1; j < html.length; j++) {
    const c = html[j];
    if (quote) {
      if (c === quote) {
        quote = '';
        last = c;
      }
    } else if (c === '>') return j;
    else if ((c === '"' || c === "'") && last === '=') quote = c;
    else if (c !== ' ' && c !== '\t' && c !== '\n' && c !== '\r' && c !== '\f') last = c;
  }
  return -1;
}

/**
 * The words of an HTML fragment: tags dropped, block tags read as line breaks, comments, scripts
 * and styles skipped, entities decoded. One forward pass (no regex over the whole fragment), so a
 * hostile 1 MB file costs linear time, not minutes.
 */
function htmlText(html) {
  if (typeof html !== 'string') return '';
  const out = [];
  let quotes = true; // read quoted attribute values until one never closes, then plain ">" (stays linear)
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) {
      out.push(html.slice(i));
      break;
    }
    out.push(html.slice(i, lt));
    if (html.startsWith('!--', lt + 1)) {
      const end = html.indexOf('-->', lt + 4);
      if (end < 0) break;
      i = end + 3;
      continue;
    }
    let gt = quotes ? quotedTagEnd(html, lt) : -1;
    if (gt < 0) {
      quotes = false;
      gt = html.indexOf('>', lt + 1);
    }
    if (gt < 0) {
      out.push(html.slice(lt)); // a "<" that opens no tag is text
      break;
    }
    const head = html.slice(lt + 1, Math.min(gt, lt + 16)).toLowerCase();
    const name = /^\/?([a-z][a-z0-9]*)/.exec(head)?.[1] || '';
    i = gt + 1;
    if ((name === 'script' || name === 'style') && head[0] !== '/') {
      let close = html.indexOf('</', i);
      while (close >= 0 && html.slice(close + 2, close + 2 + name.length).toLowerCase() !== name) close = html.indexOf('</', close + 2);
      const closeEnd = close < 0 ? -1 : html.indexOf('>', close);
      if (closeEnd < 0) break;
      i = closeEnd + 1;
      continue;
    }
    if (BLOCK_TAGS.has(name)) out.push('\n');
  }
  return out.join('').replace(ENTITY, decodeEntity);
}

const asList = (x) => (Array.isArray(x) ? x : []);
const asRecord = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
// "B12" -> [12, "B"]; cells read row by row, left to right.
const cellOrder = (k) => {
  const m = /^([A-Z]+)(\d+)$/.exec(k);
  return m ? [Number(m[2]), m[1].length, m[1]] : [Infinity, 0, k];
};
const byCell = (a, b) => {
  const x = cellOrder(a);
  const y = cellOrder(b);
  return x[0] - y[0] || x[1] - y[1] || (x[2] < y[2] ? -1 : x[2] > y[2] ? 1 : 0);
};

const READABLE = new Map([
  ['.folio', (d) => [htmlText(d.html)]],
  ['.abacus', (d) => asList(d.sheets).flatMap((s) => {
    const cells = asRecord(asRecord(s).cells);
    return Object.keys(cells).sort(byCell).map((k) => (cells[k] && typeof cells[k] === 'object' ? cells[k].v : cells[k]));
  })],
  ['.tavola', (d) => [...asList(d.items).map((it) => asRecord(it).text), ...asList(d.connectors).map((c) => asRecord(c).label)]],
  ['.deck', (d) => asList(d.slides).flatMap((s) => [
    ...Object.values(asRecord(asRecord(s).blocks)).map((b) => htmlText(typeof b === 'string' ? b : asRecord(b).html)),
    asRecord(s).notes,
  ])],
  ['.mono', (d) => [d.name]],
]);

/** The text a search looks in: the file itself, or for a Studiolo document only its readable words. */
function searchText(name, raw) {
  const pick = READABLE.get(path.extname(name).toLowerCase());
  if (!pick) return raw;
  let doc;
  try {
    doc = JSON.parse(raw);
  } catch {
    return raw; // not JSON after all: search it as plain text, as before
  }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return raw;
  return pick(doc)
    .filter((v) => (typeof v === 'string' && v) || (typeof v === 'number' && Number.isFinite(v)))
    .join('\n');
}

function snippetAround(text, index, length) {
  const start = Math.max(0, index - 40);
  const end = Math.min(text.length, index + length + 80);
  let s = text.slice(start, end).replace(/\s+/g, ' ').trim();
  if (start > 0) s = `…${s}`;
  if (end < text.length) s = `${s}…`;
  return s;
}

/** "letter.md" -> "letter (restored).md", then "letter (restored 2).md", ... */
function restoredName(name, type, n) {
  const suffix = n === 1 ? ' (restored)' : ` (restored ${n})`;
  const extStr = type === 'file' ? path.extname(name) : '';
  const base = [...(extStr ? name.slice(0, -extStr.length) : name)];
  const ext = [...extStr];
  const fits = () => Buffer.byteLength(base.join('') + suffix + ext.join('')) <= MAX_NAME_BYTES;
  while (!fits() && base.length > 1) base.pop();
  while (!fits() && ext.length > 1) ext.pop();
  return base.join('') + suffix + ext.join('');
}

function cleanTags(tags) {
  if (!Array.isArray(tags)) throw new HttpError(400, 'Tags must be a list of short words.', 'bad_tags');
  const out = [];
  const seen = new Set();
  for (const t of tags) {
    if (typeof t !== 'string') throw new HttpError(400, 'Each tag must be text.', 'bad_tags');
    const tag = t.trim().replace(/\s+/g, ' ');
    if (!tag) continue;
    if ([...tag].length > MAX_TAG_CHARS) throw new HttpError(400, `Tags can be at most ${MAX_TAG_CHARS} characters long.`, 'bad_tags');
    if (/[\u0000-\u001f\u007f]/.test(tag)) throw new HttpError(400, 'Tags cannot contain control characters.', 'bad_tags');
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  if (out.length > MAX_TAGS) throw new HttpError(400, `A file can have at most ${MAX_TAGS} tags.`, 'bad_tags');
  return out;
}

/** Streams a request body into `file`; `check(size, chunkBytes)` returns an error to stop it. */
function receive(req, file, check) {
  return new Promise((resolve, reject) => {
    const out = fs.createWriteStream(file, { flags: 'wx' });
    let size = 0;
    let done = false;
    const fail = (err) => {
      if (done) return;
      done = true;
      req.unpipe(out);
      out.destroy();
      req.resume(); // keep reading (and dropping) the rest so the client still gets our answer
      reject(err);
    };
    req.on('data', (chunk) => {
      if (done) return; // the rest of a refused upload is read and dropped, not counted
      size += chunk.length;
      const err = check(size, chunk.length);
      if (err) fail(err);
    });
    req.on('aborted', () => fail(new HttpError(400, 'The upload was cut off before it finished.', 'aborted')));
    req.on('error', fail);
    out.on('error', fail);
    out.on('finish', () => {
      if (done) return;
      done = true;
      resolve(size);
    });
    req.pipe(out);
  });
}

export function createFiles({ store, events, quota = DEFAULT_QUOTA }) {
  const usageCache = new Map(); // userId -> bytes in files + trash
  const inflight = new Map(); // userId -> bytes of uploads still streaming
  const tmpCleaned = new Set(); // users whose tmp/ was emptied by this process

  // ---------- per-user places ----------
  function userRoot(userId) {
    const base = store.userDir(userId); // validates the id
    return path.join(base, 'files');
  }

  /** The user's root folder; seeded with the starter folders the first time it is needed. */
  function ensureRoot(userId) {
    const root = userRoot(userId);
    if (!fs.existsSync(root)) {
      seedRoot(root);
      usageCache.delete(userId);
    }
    if (!tmpCleaned.has(userId)) {
      tmpCleaned.add(userId); // uploads cut off by an earlier crash leave .part files behind
      fs.rmSync(path.join(path.dirname(root), 'tmp'), { recursive: true, force: true });
    }
    return root;
  }

  const trashDir = (userId) => store.userDir(userId, 'trash');
  const metaDoc = (userId) => store.userDoc(userId, 'fs-meta', { byPath: {} });
  const trashDoc = (userId) => store.userDoc(userId, 'fs-trash', { items: {} });

  function locate(userId, input) {
    const { path: vpath, parts } = parsePath(input);
    const root = ensureRoot(userId);
    const abs = resolveInside(root, parts);
    return { vpath, parts, abs, root, name: baseName(vpath) };
  }

  function changed(userId, op, paths, origin = '', extra = {}) {
    events.publish(userId, 'fs.changed', { op, paths, origin, ...extra });
  }

  // ---------- usage ----------
  function usage(userId) {
    if (!usageCache.has(userId)) usageCache.set(userId, treeSize(ensureRoot(userId)) + treeSize(trashDir(userId)));
    return usageCache.get(userId);
  }
  function adjustUsage(userId, delta) {
    if (usageCache.has(userId)) usageCache.set(userId, Math.max(0, usageCache.get(userId) + delta));
  }
  function usageReport(userId) {
    usageCache.delete(userId); // recount from disk so the answer is always exact
    const used = usage(userId);
    return { used, quota, trash: treeSize(trashDir(userId)) };
  }
  const quotaText = quota >= 1024 ** 3 ? `${Math.round((quota / 1024 ** 3) * 10) / 10} GB` : `${Math.round((quota / 1024 ** 2) * 10) / 10} MB`;
  const quotaError = () => new HttpError(413, `There is not enough room left in your storage (${quotaText} per account). Empty the trash or remove some files.`, 'quota');
  const tooBigError = () => new HttpError(413, 'Files can be at most 50 MB.', 'too_large');

  // ---------- entries ----------
  function entryOf(userId, vpath, st, meta) {
    const name = baseName(vpath);
    const isDir = st.isDirectory();
    const m = meta !== undefined ? meta : metaDoc(userId).data.byPath[vpath];
    return {
      name,
      path: vpath,
      type: isDir ? 'dir' : 'file',
      size: isDir ? 0 : st.size,
      mtime: Math.floor(st.mtimeMs),
      ctime: Math.floor(st.birthtimeMs > 0 ? st.birthtimeMs : st.ctimeMs),
      mime: isDir ? 'inode/directory' : mimeFor(name),
      starred: !!m?.starred,
      tags: m?.tags ? [...m.tags] : [],
    };
  }

  function existing(userId, input, what = 'file or folder') {
    const loc = locate(userId, input);
    const st = lstatOrNull(loc.abs);
    if (!isPlain(st)) throw new HttpError(404, `There is no ${what} at ${loc.vpath}.`, 'not_found');
    return { ...loc, st };
  }

  function stat(userId, input = '/') {
    const { vpath, st } = existing(userId, input);
    return entryOf(userId, vpath, st);
  }

  function list(userId, input = '/') {
    const loc = existing(userId, input, 'folder');
    if (!loc.st.isDirectory()) throw new HttpError(400, `"${loc.vpath}" is a file, not a folder.`, 'not_dir');
    const meta = metaDoc(userId).data.byPath;
    const entries = [];
    for (const d of fs.readdirSync(loc.abs, { withFileTypes: true })) {
      if (!(d.isFile() || d.isDirectory()) || nameProblem(d.name)) continue;
      const st = lstatOrNull(path.join(loc.abs, d.name));
      if (!isPlain(st)) continue;
      const child = joinPath(loc.vpath, d.name);
      entries.push(entryOf(userId, child, st, meta[child] || null));
    }
    entries.sort(byFolderThenName);
    return { path: loc.vpath, entries };
  }

  /** Visits every file and folder below `abs` (depth first). Stops after WALK_LIMIT entries. */
  function walk(abs, vpath, visit) {
    let count = 0;
    const stack = [[abs, vpath]];
    while (stack.length && count < WALK_LIMIT) {
      const [dir, vdir] = stack.pop();
      let items;
      try {
        items = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const d of items) {
        if (!(d.isFile() || d.isDirectory()) || nameProblem(d.name)) continue;
        const childAbs = path.join(dir, d.name);
        const childV = joinPath(vdir, d.name);
        const st = lstatOrNull(childAbs);
        if (!isPlain(st)) continue;
        count += 1;
        visit(childAbs, childV, st, d.name);
        if (st.isDirectory()) stack.push([childAbs, childV]);
      }
    }
  }

  // ---------- reading ----------
  /** Streams a file to `res`, with Range support for audio and video seeking. */
  function read(userId, input, req, res, { download = false, imageOnly = false } = {}) {
    const loc = existing(userId, input, 'file');
    if (loc.st.isDirectory()) throw new HttpError(400, `"${loc.vpath}" is a folder, not a file.`, 'is_dir');
    const { st, abs, name } = loc;
    const mime = mimeFor(name);
    if (imageOnly && !isImage(mime)) throw new HttpError(415, 'Only pictures have thumbnails.', 'not_image');
    const etag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
    const headers = {
      'Content-Type': contentTypeFor(name),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, no-cache',
      'Last-Modified': st.mtime.toUTCString(),
      ETag: etag,
    };
    if (isActiveType(mime)) headers['Content-Security-Policy'] = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox";
    if (download) {
      const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
      headers['Content-Disposition'] = `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
    }
    if (req.headers['if-none-match'] === etag && !req.headers.range) {
      res.writeHead(304, headers);
      res.end();
      return;
    }
    let start = 0;
    let end = st.size - 1;
    let status = 200;
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
      let ok = !!m && (m[1] !== '' || m[2] !== '');
      if (ok) {
        if (m[1] === '') {
          start = Math.max(0, st.size - Number(m[2]));
        } else {
          start = Number(m[1]);
          if (m[2] !== '') end = Math.min(Number(m[2]), st.size - 1);
        }
        ok = start <= end && start < st.size;
      }
      if (!ok) {
        res.writeHead(416, { ...headers, 'Content-Range': `bytes */${st.size}`, 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: 'That part of the file does not exist.', code: 'bad_range' }));
        return;
      }
      status = 206;
      headers['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
    }
    headers['Content-Length'] = st.size === 0 ? 0 : end - start + 1;
    res.writeHead(status, headers);
    if (req.method === 'HEAD' || st.size === 0) {
      res.end();
      return;
    }
    return new Promise((resolve) => {
      const stream = fs.createReadStream(abs, { start, end });
      stream.on('error', () => {
        res.destroy();
        resolve();
      });
      res.on('close', () => {
        stream.destroy();
        resolve();
      });
      stream.pipe(res);
    });
  }

  /** Reads a whole file as a Buffer (for other server modules). */
  function readBuffer(userId, input) {
    const loc = existing(userId, input, 'file');
    if (loc.st.isDirectory()) throw new HttpError(400, `"${loc.vpath}" is a folder, not a file.`, 'is_dir');
    return fs.readFileSync(loc.abs);
  }

  // ---------- writing ----------
  function writeChecks(loc, { overwrite, ifMtime }) {
    const parent = lstatOrNull(path.dirname(loc.abs));
    if (!parent || !parent.isDirectory()) {
      throw new HttpError(409, `The folder ${parentPath(loc.vpath)} does not exist. Make it first.`, 'no_parent');
    }
    const cur = lstatOrNull(loc.abs);
    if (cur && !cur.isFile()) throw new HttpError(409, `There is already a folder named "${loc.name}" here.`, 'exists');
    if (ifMtime !== undefined) {
      if (!cur || Math.floor(cur.mtimeMs) !== Number(ifMtime)) {
        throw new HttpError(409, 'This file was changed somewhere else since you opened it.', 'conflict');
      }
    } else if (cur && !overwrite) {
      throw new HttpError(409, `A file named "${loc.name}" already exists here.`, 'exists');
    }
    return cur;
  }

  /** Makes sure a replaced file gets a newer mtime, so `ifMtime` always notices the change. */
  function bumpMtime(abs, prev) {
    if (!prev) return;
    const now = fs.statSync(abs);
    if (Math.floor(now.mtimeMs) <= Math.floor(prev.mtimeMs)) {
      const t = (Math.floor(prev.mtimeMs) + 1.5) / 1000;
      fs.utimesSync(abs, t, t);
    }
  }

  function finishWrite(userId, loc, tmp, opts) {
    const cur = writeChecks(loc, opts); // checked again: something may have changed during the upload
    const size = fs.statSync(tmp).size;
    const delta = size - (cur ? cur.size : 0);
    if (delta > 0 && usage(userId) + delta > quota) throw quotaError();
    fs.renameSync(tmp, loc.abs);
    bumpMtime(loc.abs, cur);
    adjustUsage(userId, delta);
    const entry = entryOf(userId, loc.vpath, fs.lstatSync(loc.abs));
    changed(userId, 'write', [loc.vpath], opts.origin, { created: !cur });
    return entry;
  }

  function normalizeWriteOpts(opts) {
    const ifMtime = opts.ifMtime === undefined || opts.ifMtime === null || opts.ifMtime === '' ? undefined : Number(opts.ifMtime);
    if (ifMtime !== undefined && !Number.isFinite(ifMtime)) throw new HttpError(400, 'ifMtime must be a time in milliseconds.', 'bad_mtime');
    return { overwrite: !!opts.overwrite, ifMtime, origin: opts.origin || '' };
  }

  /** Writes the raw request body to a file. `ifMtime` implies overwrite when it matches. */
  async function writeStream(userId, input, req, options = {}) {
    const opts = normalizeWriteOpts(options);
    const loc = locate(userId, input);
    if (loc.vpath === '/') throw new HttpError(400, 'Give the file a name, for example /Desk/note.txt.', 'bad_path');
    const cur = writeChecks(loc, opts);
    const replaced = cur ? cur.size : 0;
    const room = quota - usage(userId) - (inflight.get(userId) || 0) + replaced;
    const declared = Number(req.headers['content-length']);
    if (declared > MAX_FILE_BYTES) throw tooBigError();
    if (declared > room) throw quotaError();
    const tmp = path.join(store.userDir(userId, 'tmp'), `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.part`);
    let mine = 0; // bytes this upload holds in tmp/, counted against the quota while it streams
    const check = (size, bytes) => {
      mine += bytes;
      inflight.set(userId, (inflight.get(userId) || 0) + bytes);
      if (size > MAX_FILE_BYTES) return tooBigError();
      if (usage(userId) + inflight.get(userId) - replaced > quota) return quotaError();
      return null;
    };
    try {
      await receive(req, tmp, check);
      return finishWrite(userId, loc, tmp, opts);
    } finally {
      const left = (inflight.get(userId) || 0) - mine;
      if (left > 0) inflight.set(userId, left);
      else inflight.delete(userId);
      fs.rmSync(tmp, { force: true });
    }
  }

  /** Writes a Buffer or string to a file (for other server modules). */
  function writeBuffer(userId, input, data, options = {}) {
    const opts = normalizeWriteOpts(options);
    const loc = locate(userId, input);
    if (loc.vpath === '/') throw new HttpError(400, 'Give the file a name, for example /Desk/note.txt.', 'bad_path');
    const buf = Buffer.isBuffer(data) ? data : Buffer.from(String(data));
    if (buf.length > MAX_FILE_BYTES) throw tooBigError();
    writeChecks(loc, opts);
    const tmp = path.join(store.userDir(userId, 'tmp'), `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.part`);
    try {
      fs.writeFileSync(tmp, buf, { flag: 'wx' });
      return finishWrite(userId, loc, tmp, opts);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }

  function mkdir(userId, input, { parents = false, origin = '' } = {}) {
    const loc = locate(userId, input);
    if (loc.vpath === '/') throw new HttpError(409, 'Your home folder already exists.', 'exists');
    const cur = lstatOrNull(loc.abs);
    if (cur) {
      if (parents && cur.isDirectory()) return entryOf(userId, loc.vpath, cur);
      throw new HttpError(409, `Something named "${loc.name}" already exists here.`, 'exists');
    }
    if (parents) {
      let dir = loc.root;
      for (const part of loc.parts) {
        dir = path.join(dir, part);
        const st = lstatOrNull(dir);
        if (!st) fs.mkdirSync(dir);
        else if (!st.isDirectory()) throw new HttpError(409, `"${part}" is a file, so a folder cannot go inside it.`, 'no_parent');
      }
    } else {
      const parent = lstatOrNull(path.dirname(loc.abs));
      if (!parent || !parent.isDirectory()) {
        throw new HttpError(409, `The folder ${parentPath(loc.vpath)} does not exist. Make it first.`, 'no_parent');
      }
      fs.mkdirSync(loc.abs);
    }
    changed(userId, 'mkdir', [loc.vpath], origin);
    return entryOf(userId, loc.vpath, fs.lstatSync(loc.abs));
  }

  // ---------- meta (stars and tags) ----------
  /** Moves meta keys of `from` and everything inside it to `to`. */
  function rekeyMeta(userId, from, to) {
    const doc = metaDoc(userId);
    let dirty = false;
    for (const key of Object.keys(doc.data.byPath)) {
      if (isInside(key, from)) {
        doc.data.byPath[to + key.slice(from.length)] = doc.data.byPath[key];
        delete doc.data.byPath[key];
        dirty = true;
      }
    }
    if (dirty) doc.save();
  }

  /** Removes and returns meta of `vpath` and everything inside it, keyed by the rest of the path. */
  function takeMeta(userId, vpath) {
    const doc = metaDoc(userId);
    const taken = {};
    for (const key of Object.keys(doc.data.byPath)) {
      if (isInside(key, vpath)) {
        taken[key.slice(vpath.length)] = doc.data.byPath[key];
        delete doc.data.byPath[key];
      }
    }
    if (Object.keys(taken).length) doc.save();
    return taken;
  }

  function putMeta(userId, vpath, taken) {
    if (!taken || !Object.keys(taken).length) return;
    const doc = metaDoc(userId);
    for (const [rest, m] of Object.entries(taken)) doc.data.byPath[vpath + rest] = m;
    doc.save();
  }

  function setMeta(userId, input, { starred, tags, origin = '' } = {}) {
    const loc = existing(userId, input);
    if (loc.vpath === '/') throw new HttpError(400, 'Your home folder cannot be starred or tagged.', 'bad_path');
    if (starred !== undefined && typeof starred !== 'boolean') throw new HttpError(400, 'starred must be true or false.', 'bad_meta');
    const doc = metaDoc(userId);
    const cur = doc.data.byPath[loc.vpath] || { starred: false, tags: [] };
    const next = {
      starred: starred === undefined ? !!cur.starred : starred,
      tags: tags === undefined ? cur.tags || [] : cleanTags(tags),
    };
    if (!next.starred && !next.tags.length) delete doc.data.byPath[loc.vpath];
    else doc.data.byPath[loc.vpath] = next;
    doc.save();
    changed(userId, 'meta', [loc.vpath], origin);
    return entryOf(userId, loc.vpath, loc.st);
  }

  function starred(userId) {
    const doc = metaDoc(userId);
    const root = ensureRoot(userId);
    const entries = [];
    for (const [vpath, m] of Object.entries(doc.data.byPath)) {
      if (!m.starred) continue;
      let st = null;
      try {
        st = lstatOrNull(resolveInside(root, parsePath(vpath).parts));
      } catch {
        st = null;
      }
      if (isPlain(st)) entries.push(entryOf(userId, vpath, st, m));
    }
    entries.sort(byFolderThenName);
    return { entries };
  }

  // ---------- move and copy ----------
  function targetChecks(loc, what) {
    if (loc.vpath === '/') throw new HttpError(400, `Give a full path to ${what} to, for example /Documents/new name.`, 'bad_path');
    const parent = lstatOrNull(path.dirname(loc.abs));
    if (!parent || !parent.isDirectory()) {
      throw new HttpError(409, `The folder ${parentPath(loc.vpath)} does not exist.`, 'no_parent');
    }
  }

  function move(userId, from, to, { origin = '' } = {}) {
    const a = existing(userId, from);
    if (a.vpath === '/') throw new HttpError(400, 'Your home folder cannot be moved.', 'bad_path');
    const b = locate(userId, to);
    if (b.vpath === a.vpath) return entryOf(userId, a.vpath, a.st);
    if (a.st.isDirectory() && isInside(b.vpath, a.vpath)) {
      throw new HttpError(400, 'A folder cannot be moved into itself.', 'into_itself');
    }
    targetChecks(b, 'move it');
    const there = lstatOrNull(b.abs);
    const sameFile = there && there.ino === a.st.ino && there.dev === a.st.dev; // case-only rename
    if (there && !sameFile) throw new HttpError(409, `Something named "${b.name}" already exists there.`, 'exists');
    fs.renameSync(a.abs, b.abs);
    rekeyMeta(userId, a.vpath, b.vpath);
    changed(userId, 'move', [a.vpath, b.vpath], origin);
    return entryOf(userId, b.vpath, fs.lstatSync(b.abs));
  }

  function copy(userId, from, to, { origin = '' } = {}) {
    const a = existing(userId, from);
    if (a.vpath === '/') throw new HttpError(400, 'Your home folder cannot be copied. Copy the folders inside it instead.', 'bad_path');
    const b = locate(userId, to);
    if (a.st.isDirectory() && b.vpath !== a.vpath && isInside(b.vpath, a.vpath)) {
      throw new HttpError(400, 'A folder cannot be copied into itself.', 'into_itself');
    }
    targetChecks(b, 'copy it');
    if (lstatOrNull(b.abs)) throw new HttpError(409, `Something named "${b.name}" already exists there.`, 'exists');
    const size = treeSize(a.abs);
    if (size > 0 && usage(userId) + size > quota) throw quotaError();
    try {
      copyTree(a.abs, b.abs);
    } catch (err) {
      fs.rmSync(b.abs, { recursive: true, force: true });
      throw err;
    }
    adjustUsage(userId, size);
    changed(userId, 'copy', [b.vpath], origin, { from: a.vpath });
    return entryOf(userId, b.vpath, fs.lstatSync(b.abs));
  }

  // ---------- trash ----------
  const publicTrash = ({ id, name, originalPath, deletedAt, size, type }) => ({ id, name, originalPath, deletedAt, size, type });

  function trash(userId, input, { origin = '' } = {}) {
    const a = existing(userId, input);
    if (a.vpath === '/') throw new HttpError(400, 'Your home folder cannot go to the trash.', 'bad_path');
    const id = `${Date.now().toString(36)}${crypto.randomBytes(5).toString('hex')}`;
    const type = a.st.isDirectory() ? 'dir' : 'file';
    const size = type === 'dir' ? treeSize(a.abs) : a.st.size;
    fs.renameSync(a.abs, path.join(trashDir(userId), id));
    const doc = trashDoc(userId);
    const item = { id, name: a.name, originalPath: a.vpath, deletedAt: Date.now(), size, type, meta: takeMeta(userId, a.vpath) };
    doc.data.items[id] = item;
    doc.save();
    changed(userId, 'trash', [a.vpath], origin, { trashId: id });
    return publicTrash(item);
  }

  function trashList(userId) {
    const items = Object.values(trashDoc(userId).data.items).map(publicTrash);
    items.sort((x, y) => y.deletedAt - x.deletedAt);
    return { items };
  }

  function trashItem(userId, id) {
    const doc = trashDoc(userId);
    const item = TRASH_ID_RE.test(String(id || '')) && Object.hasOwn(doc.data.items, id) ? doc.data.items[id] : null;
    if (!item) throw new HttpError(404, 'That item is not in the trash.', 'not_found');
    const abs = path.join(trashDir(userId), id);
    return { doc, item, abs };
  }

  function restore(userId, id, { origin = '' } = {}) {
    const { doc, item, abs } = trashItem(userId, id);
    if (!isPlain(lstatOrNull(abs))) {
      delete doc.data.items[id];
      doc.save();
      throw new HttpError(404, 'That item is not in the trash any more.', 'not_found');
    }
    const { parts } = parsePath(item.originalPath);
    const root = ensureRoot(userId);
    const folders = parts.slice(0, -1);
    const missing = [];
    let dir = root;
    for (const part of folders) {
      dir = path.join(dir, part);
      const st = missing.length ? null : lstatOrNull(dir);
      if (!st) missing.push(dir);
      else if (st.isSymbolicLink()) throw new HttpError(403, 'Links to other places are not followed.', 'link');
      else if (!st.isDirectory()) throw new HttpError(409, `It cannot go back because "${part}" is now a file.`, 'blocked');
    }
    for (const m of missing) fs.mkdirSync(m); // only once nothing is in the way
    let name = parts[parts.length - 1];
    for (let n = 1; lstatOrNull(path.join(dir, name)); n++) name = restoredName(parts[parts.length - 1], item.type, n);
    fs.renameSync(abs, path.join(dir, name));
    const vpath = '/' + [...folders, name].join('/');
    putMeta(userId, vpath, item.meta);
    delete doc.data.items[id];
    doc.save();
    changed(userId, 'restore', [vpath], origin, { trashId: id });
    return { path: vpath, entry: entryOf(userId, vpath, fs.lstatSync(path.join(dir, name))) };
  }

  function purge(userId, id, { origin = '' } = {}) {
    const { doc, item, abs } = trashItem(userId, id);
    fs.rmSync(abs, { recursive: true, force: true });
    delete doc.data.items[id];
    doc.save();
    usageCache.delete(userId);
    changed(userId, 'purge', [], origin, { trashId: id });
    return { ok: true };
  }

  function emptyTrash(userId, { origin = '' } = {}) {
    const dir = trashDir(userId);
    for (const name of fs.readdirSync(dir)) fs.rmSync(path.join(dir, name), { recursive: true, force: true });
    const doc = trashDoc(userId);
    const count = Object.keys(doc.data.items).length;
    doc.data.items = {};
    doc.save();
    usageCache.delete(userId);
    changed(userId, 'empty', [], origin);
    return { ok: true, removed: count };
  }

  // ---------- finding ----------
  function search(userId, q, input = '/', { limit = 50 } = {}) {
    const query = String(q ?? '').trim();
    if (!query) throw new HttpError(400, 'Type something to search for.', 'empty_query');
    if (query.length > 200) throw new HttpError(400, 'That search is too long.', 'bad_query');
    const base = existing(userId, input, 'folder');
    if (!base.st.isDirectory()) throw new HttpError(400, `"${base.vpath}" is a file, not a folder.`, 'not_dir');
    const re = new RegExp(escapeRegExp(query.normalize('NFC')), 'iu');
    const meta = metaDoc(userId).data.byPath;
    const byName = [];
    const byContent = [];
    walk(base.abs, base.vpath, (abs, vpath, st, name) => {
      if (re.test(name)) {
        byName.push({ ...entryOf(userId, vpath, st, meta[vpath] || null), match: 'name', snippet: null });
      } else if (st.isFile() && st.size <= SEARCH_TEXT_LIMIT && isSearchable(name)) {
        let text;
        try {
          text = searchText(name, fs.readFileSync(abs, 'utf8'));
        } catch {
          return;
        }
        const m = re.exec(text);
        if (m) byContent.push({ ...entryOf(userId, vpath, st, meta[vpath] || null), match: 'content', snippet: snippetAround(text, m.index, m[0].length) });
      }
    });
    const recentFirst = (x, y) => y.mtime - x.mtime;
    byName.sort(recentFirst);
    byContent.sort(recentFirst);
    const max = Math.min(Math.max(Number(limit) || 50, 1), 200);
    return { query, path: base.vpath, entries: [...byName, ...byContent].slice(0, max) };
  }

  function recent(userId, limit = 20) {
    const root = ensureRoot(userId);
    const meta = metaDoc(userId).data.byPath;
    const files = [];
    walk(root, '/', (abs, vpath, st) => {
      if (st.isFile()) files.push(entryOf(userId, vpath, st, meta[vpath] || null));
    });
    files.sort((x, y) => y.mtime - x.mtime || collator.compare(x.name, y.name));
    const max = Math.min(Math.max(Number(limit) || 20, 1), 200);
    return { entries: files.slice(0, max) };
  }

  return {
    quota,
    ensureRoot,
    stat,
    list,
    read,
    readBuffer,
    writeStream,
    writeBuffer,
    mkdir,
    move,
    copy,
    trash,
    trashList,
    restore,
    purge,
    emptyTrash,
    search,
    recent,
    setMeta,
    starred,
    usage: usageReport,
  };
}
