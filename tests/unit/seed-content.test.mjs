// Checks the sample content that every new account gets for Lectern, Loggia and Cantoria:
// clean Markdown books, sized JPEG pictures, WAV music with LIST/INFO tags that the generator
// reproduces byte for byte, and a CONTENT.md that credits every file.
// Run: node --test tests/unit/seed-content.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compose, PIECES, SR, ARTIST } from '../../server/tools/compose.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SEED = (app) => path.join(ROOT, 'web', 'apps', app, 'seed');
const filesIn = (dir) => fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f)).isFile()).sort();
const bytes = (dir) => filesIn(dir).reduce((n, f) => n + fs.statSync(path.join(dir, f)).size, 0);

function creditsEveryFile(app, folder) {
  const content = fs.readFileSync(path.join(SEED(app), 'CONTENT.md'), 'utf8');
  for (const f of filesIn(path.join(SEED(app), 'files', folder))) assert.ok(content.includes(f), `${app}/CONTENT.md lists ${f}`);
  assert.ok(!fs.existsSync(path.join(SEED(app), 'files', 'CONTENT.md')), 'the credits are not copied into accounts');
}

test('Library: five or six clean Markdown books under 4 MB, each credited', () => {
  const dir = path.join(SEED('lectern'), 'files', 'Library');
  const books = filesIn(dir);
  assert.ok(books.length >= 5 && books.length <= 6, `${books.length} books`);
  assert.ok(bytes(dir) < 4 * 1024 * 1024, `library is ${bytes(dir)} bytes`);
  for (const f of books) {
    assert.match(f, /\.md$/);
    const md = fs.readFileSync(path.join(dir, f), 'utf8');
    const lines = md.split('\n');
    assert.match(lines[0], /^# \S/, `${f} starts with its title`);
    assert.equal(lines.filter((l) => /^# /.test(l)).length, 1, `${f} has one # title`);
    assert.ok(lines.filter((l) => /^## \S/.test(l)).length >= 5, `${f} has ## chapters`);
    assert.match(md.slice(0, 1200), /gutenberg\.org\/ebooks\/\d+/, `${f} credits its Project Gutenberg source in the header`);
    assert.doesNotMatch(md, /\*\*\* ?(START|END) OF (THE|THIS) PROJECT GUTENBERG/i, `${f} has no Gutenberg header or footer`);
    assert.doesNotMatch(md, /Project Gutenberg(™)? License|www\.gutenberg\.org\/license/i, `${f} has no licence text`);
    assert.doesNotMatch(md, /\r/, `${f} uses Unix line ends`);
    assert.doesNotMatch(md, /\n{3,}/, `${f} has no runs of blank lines`);
  }
  creditsEveryFile('lectern', 'Library');
});

function jpegSize(buf) {
  assert.equal(buf.readUInt16BE(0), 0xffd8, 'JPEG magic');
  let o = 2;
  while (o < buf.length) {
    const marker = buf.readUInt16BE(o);
    const len = buf.readUInt16BE(o + 2);
    if (marker >= 0xffc0 && marker <= 0xffcf && ![0xffc4, 0xffc8, 0xffcc].includes(marker)) {
      return { height: buf.readUInt16BE(o + 5), width: buf.readUInt16BE(o + 7) };
    }
    o += 2 + len;
  }
  throw new Error('no SOF marker');
}

test('Pictures: eight to ten JPEGs, about 1600 px on the long side, under 500 KB each, each credited', () => {
  const dir = path.join(SEED('loggia'), 'files', 'Pictures');
  const pics = filesIn(dir);
  assert.ok(pics.length >= 8 && pics.length <= 10, `${pics.length} pictures`);
  for (const f of pics) {
    assert.match(f, /^[^/]+ - [^/]+\.jpg$/, `${f} is named "Artist - Title.jpg"`);
    const buf = fs.readFileSync(path.join(dir, f));
    assert.ok(buf.length < 500 * 1000, `${f} is ${buf.length} bytes`);
    const { width, height } = jpegSize(buf);
    const long = Math.max(width, height);
    assert.ok(long <= 1600 && long >= 1000, `${f} is ${width}×${height}`);
  }
  creditsEveryFile('loggia', 'Pictures');
});

function parseWav(buf) {
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.readUInt32LE(4), buf.length - 8, 'RIFF size');
  assert.equal(buf.toString('ascii', 8, 12), 'WAVE');
  const out = { info: {} };
  for (let o = 12; o + 8 <= buf.length; ) {
    const id = buf.toString('ascii', o, o + 4);
    const size = buf.readUInt32LE(o + 4);
    if (id === 'fmt ') {
      out.format = buf.readUInt16LE(o + 8);
      out.channels = buf.readUInt16LE(o + 10);
      out.rate = buf.readUInt32LE(o + 12);
      out.bits = buf.readUInt16LE(o + 22);
    } else if (id === 'LIST' && buf.toString('ascii', o + 8, o + 12) === 'INFO') {
      for (let p = o + 12; p < o + 8 + size; ) {
        const k = buf.toString('ascii', p, p + 4);
        const n = buf.readUInt32LE(p + 4);
        out.info[k] = buf.toString('utf8', p + 8, p + 8 + n).replace(/\0+$/, '');
        p += 8 + n + (n % 2);
      }
    } else if (id === 'data') out.samples = size / 2;
    o += 8 + size + (size % 2);
  }
  return out;
}

test('Music: four or five WAV dances of 40 to 70 s, 22.05 kHz mono 16-bit, titled, under 8 MB', () => {
  const dir = path.join(SEED('cantoria'), 'files', 'Music');
  const tracks = filesIn(dir);
  assert.ok(tracks.length >= 4 && tracks.length <= 5, `${tracks.length} tracks`);
  assert.ok(bytes(dir) < 8_000_000, `music is ${bytes(dir)} bytes`);
  assert.deepEqual(tracks, PIECES.map((p) => p.file).sort(), 'the committed files are the generator\'s pieces');
  for (const f of tracks) {
    const w = parseWav(fs.readFileSync(path.join(dir, f)));
    assert.deepEqual([w.format, w.channels, w.rate, w.bits], [1, 1, SR, 16], f);
    const seconds = w.samples / w.rate;
    assert.ok(seconds >= 40 && seconds <= 70, `${f} lasts ${seconds} s`);
    const piece = PIECES.find((p) => p.file === f);
    assert.equal(w.info.INAM, piece.title);
    assert.equal(w.info.IART, ARTIST);
    assert.ok(w.info.IPRD && w.info.IGNR && w.info.ITRK, `${f} has album, genre and track`);
  }
  creditsEveryFile('cantoria', 'Music');
});

test('the generator rewrites the committed music byte for byte', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'studiolo-compose-'));
  try {
    const made = compose(out);
    for (const r of made) {
      const fresh = fs.readFileSync(path.join(out, r.file));
      const committed = fs.readFileSync(path.join(SEED('cantoria'), 'files', 'Music', r.file));
      assert.ok(fresh.equals(committed), `${r.file} matches`);
    }
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});
