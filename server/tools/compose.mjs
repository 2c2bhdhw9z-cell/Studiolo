#!/usr/bin/env node
// Writes the sample music for Cantoria: four short dances in the style of the Italian
// Renaissance (original compositions by the Studiolo team, no recordings used), played by a
// synthetic consort: a plucked lute (Karplus-Strong), a theorbo-like plucked bass, recorders
// (sine-like tone with breath, chiff and vibrato) and a tabor, in quarter-comma meantone.
// Each file is a 22.05 kHz mono 16-bit PCM WAV with a LIST/INFO chunk (INAM title,
// IART artist, IPRD album, IGNR genre, ICRD year, ITRK track, ICMT, ISFT).
//
//   node server/tools/compose.mjs [outDir]      default: web/apps/cantoria/seed/files/Music
//
// No dependencies. Deterministic: the same code always writes the same bytes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SR = 22050;
export const ARTIST = 'Studiolo Consort';
export const ALBUM = 'Dances for the Studiolo';

// ---- tuning: quarter-comma meantone, A4 = 440 Hz ------------------------------------------
const MEANTONE = [0, 76.05, 193.16, 310.26, 386.31, 503.42, 579.47, 696.58, 772.63, 889.74, 1006.84, 1082.89];
const C4 = 440 / 2 ** (MEANTONE[9] / 1200);
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function midi(name) {
  const m = /^([A-G])(#|b)?(\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  return 12 * (Number(m[3]) + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
export function freq(n) {
  const pc = ((n % 12) + 12) % 12;
  return C4 * 2 ** (Math.floor(n / 12) - 5) * 2 ** (MEANTONE[pc] / 1200);
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- voices: each adds into `out` (Float32Array) starting at time t (seconds) ---------------
function pluck(out, t, f, ring, amp, rand, { bright = 0.5, decay = 1.0, pos = 0.17, damp = 0.12 } = {}) {
  const start = Math.round(t * SR);
  const P = SR / f;
  const N = Math.max(2, Math.floor(P - 0.6));
  const d = P - 0.5 - N; // fractional delay left for the allpass (0.1 .. 1.1)
  const C = (1 - d) / (1 + d);
  const line = new Float32Array(N);
  let lp = 0;
  for (let i = 0; i < N; i++) {
    lp += (rand() * 2 - 1 - lp) * bright;
    line[i] = lp;
  }
  const M = Math.max(1, Math.round(pos * N)); // pluck position: comb out some harmonics
  const exc = Float32Array.from(line, (v, i) => v - line[(i + M) % N]);
  let mean = 0, peak = 1e-9;
  for (const v of exc) mean += v / N;
  for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs((exc[i] -= mean)));
  for (let i = 0; i < N; i++) line[i] = exc[i] / peak;
  const g = Math.exp(-1 / (decay * f));
  const len = Math.round((ring + damp * 3) * SR);
  const ringEnd = ring * SR;
  let idx = 0, lastX = 0, apX = 0, apY = 0;
  for (let n = 0; n < len && start + n < out.length; n++) {
    const x = line[idx];
    const avg = 0.5 * (x + lastX);
    lastX = x;
    const ap = C * avg + apX - C * apY;
    apX = avg;
    apY = ap;
    line[idx] = ap * g;
    idx = idx + 1 === N ? 0 : idx + 1;
    const env = n < ringEnd ? 1 : Math.exp(-(n - ringEnd) / (damp * SR)); // finger damps the string
    if (start + n >= 0) out[start + n] += x * amp * env * (n < 24 ? n / 24 : 1);
  }
}

function recorder(out, t, f, dur, amp, rand, { vib = 0.0035, breath = 0.035, chiff = 0.12 } = {}) {
  const start = Math.round(t * SR);
  const att = 0.03, rel = 0.05;
  const len = Math.round((dur + rel) * SR);
  let ph = 0, noise = 0, hp = 0, prev = 0;
  const vibRate = 5 + rand() * 0.6;
  for (let n = 0; n < len && start + n < out.length; n++) {
    const s = n / SR;
    const scoop = 1 - 0.006 * Math.exp(-s / 0.025); // the pitch settles from slightly flat
    const v = 1 + vib * Math.sin(2 * Math.PI * vibRate * s) * Math.min(1, Math.max(0, (s - 0.12) / 0.25));
    ph += (2 * Math.PI * f * scoop * v) / SR;
    const env = s < att ? s / att : s < dur ? 1 - 0.08 * Math.min(1, (s - att) / 0.4) : 0.92 * Math.max(0, 1 - (s - dur) / rel);
    const w = rand() * 2 - 1;
    noise += (w - noise) * 0.25;
    hp = w - prev;
    prev = w;
    const tone = Math.sin(ph) + 0.16 * Math.sin(2 * ph) + 0.07 * Math.sin(3 * ph) + 0.02 * Math.sin(4 * ph);
    const ch = chiff * Math.exp(-s / 0.012) * hp;
    if (start + n >= 0) out[start + n] += amp * (env * (tone + breath * noise * (1 + Math.sin(ph))) + ch);
  }
}

function tabor(out, t, amp, rand, { pitch = 105, decay = 0.16 } = {}) {
  const start = Math.round(t * SR);
  const len = Math.round(0.6 * SR);
  let ph = 0, lp = 0, prev = 0;
  for (let n = 0; n < len && start + n < out.length; n++) {
    const s = n / SR;
    ph += (2 * Math.PI * pitch * (1 + 0.6 * Math.exp(-s / 0.015))) / SR;
    const w = rand() * 2 - 1;
    lp += (w - lp) * 0.3;
    const snare = (w - prev) * 0.5;
    prev = w;
    const v = Math.sin(ph) * Math.exp(-s / decay) + 0.5 * lp * Math.exp(-s / 0.03) + 0.18 * snare * Math.exp(-s / 0.08);
    if (start + n >= 0) out[start + n] += amp * v;
  }
}

// Small Schroeder room: four damped combs and two allpasses.
function room(dry, wet = 0.16) {
  const k = SR / 44100;
  const combs = [1116, 1188, 1277, 1356].map((d) => ({ buf: new Float32Array(Math.round(d * k)), i: 0, lp: 0 }));
  const alls = [556, 441].map((d) => ({ buf: new Float32Array(Math.round(d * k)), i: 0 }));
  const out = new Float32Array(dry.length);
  for (let n = 0; n < dry.length; n++) {
    const x = dry[n] * 0.25;
    let y = 0;
    for (const c of combs) {
      const o = c.buf[c.i];
      c.lp = o * 0.7 + c.lp * 0.3;
      c.buf[c.i] = x + c.lp * 0.8;
      c.i = (c.i + 1) % c.buf.length;
      y += o;
    }
    for (const a of alls) {
      const o = a.buf[a.i];
      a.buf[a.i] = y + o * 0.5;
      a.i = (a.i + 1) % a.buf.length;
      y = o - y * 0.5;
    }
    out[n] = dry[n] + wet * y;
  }
  return out;
}

// ---- notation -------------------------------------------------------------------------------
// A strain is bars separated by "|"; a note is "D5:2" (pitch:length in beats), a rest "r:1".
// Chords: "Dm:2" (minor), "D:2" (major), "D5:6" (bare fifth, for drones).
function parseStrain(s, barLen, what) {
  const bars = s.split('|').map((b) => b.trim()).filter(Boolean);
  return bars.flatMap((b, i) => {
    const notes = b.split(/\s+/).map((tok) => {
      const [p, d] = tok.split(':');
      return { p: p === 'r' ? null : midi(p), d: Number(d) };
    });
    const sum = notes.reduce((a, n) => a + n.d, 0);
    if (Math.abs(sum - barLen) > 1e-9) throw new Error(`${what} bar ${i + 1} has ${sum} beats, not ${barLen}`);
    return notes;
  });
}
function parseChords(s, barLen, what) {
  const bars = s.split('|').map((b) => b.trim()).filter(Boolean);
  return bars.flatMap((b, i) => {
    const chords = b.split(/\s+/).map((tok) => {
      const [name, d] = tok.split(':');
      const m = /^([A-G])(#|b)?(m|5)?$/.exec(name);
      if (!m) throw new Error(`bad chord ${tok}`);
      const root = PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
      const iv = m[3] === 'm' ? [0, 3, 7] : m[3] === '5' ? [0, 7] : [0, 4, 7];
      return { root: (root + 12) % 12, pcs: iv.map((x) => (root + x + 12) % 12), d: Number(d) };
    });
    const sum = chords.reduce((a, c) => a + c.d, 0);
    if (Math.abs(sum - barLen) > 1e-9) throw new Error(`${what} chord bar ${i + 1} has ${sum} beats`);
    return chords;
  });
}

// Divisions: on a repeat, long notes are broken into quicker running notes, as players did.
function scaleStep(n, dir, scale) {
  let x = n + dir;
  while (!scale.includes(((x % 12) + 12) % 12)) x += dir;
  return x;
}
function steps(a, b, scale) {
  if (a === b) return 0;
  const dir = b > a ? 1 : -1;
  let k = 0, x = a;
  while (dir > 0 ? x < b : x > b) {
    x = scaleStep(x, dir, scale);
    k++;
  }
  return dir * k;
}
function divide(line, { scale, unit, barLen }, rand) {
  const out = [];
  line.forEach((n, i) => {
    const next = line.slice(i + 1).find((x) => x.p !== null);
    const slots = Math.round(n.d / unit);
    if (n.p === null || !next || slots < 2 || n.d >= barLen || rand() > 0.85) return out.push(n);
    const st = steps(n.p, next.p, scale);
    const dir = Math.sign(st) || 1;
    if (Math.abs(st) >= 2) {
      const k = Math.min(Math.abs(st) - 1, slots - 1);
      out.push({ p: n.p, d: n.d - k * unit });
      let x = n.p;
      for (let j = 0; j < k; j++) out.push({ p: (x = scaleStep(x, dir, scale)), d: unit });
    } else {
      const nb = scaleStep(n.p, st === 0 ? (rand() < 0.5 ? 1 : -1) : -dir, scale);
      if (slots === 2) out.push({ p: n.p, d: unit }, { p: nb, d: unit });
      else out.push({ p: n.p, d: n.d - 2 * unit }, { p: nb, d: unit }, { p: n.p, d: unit });
    }
  });
  return out;
}

function voicing(ch, lo, hi) {
  const notes = [];
  for (let n = lo; n <= hi; n++) if (ch.pcs.includes(n % 12)) notes.push(n);
  return notes.slice(0, 4);
}
function bassNote(ch, lo = 38) {
  let n = lo;
  while (n % 12 !== ch.root) n++;
  return n;
}

// ---- the pieces -----------------------------------------------------------------------------
export const PIECES = [
  {
    file: '01 Pavana La Studiola.wav',
    title: 'Pavana La Studiola',
    genre: 'Renaissance dance (pavane)',
    tempo: 160, barLen: 4, unit: 0.5, scale: [2, 4, 5, 7, 9, 10, 0], seed: 11,
    strains: {
      A: 'A4:2 D5:1 D5:1 | E5:2 F5:2 | G5:2 F5:1 E5:1 | D5:2 C#5:2 | D5:2 F5:1 A5:1 | G5:2 F5:1 E5:1 | F5:2 E5:2 | D5:4',
      B: 'F5:2 F5:1 G5:1 | A5:2 G5:1 F5:1 | E5:2 D5:1 E5:1 | F5:4 | A5:2 G5:2 | F5:2 E5:1 D5:1 | G5:2 E5:2 | D5:4',
    },
    chords: {
      A: 'Dm:4 | C:2 F:2 | Gm:2 Dm:2 | Dm:2 A:2 | Dm:4 | C:4 | Bb:2 A:2 | Dm:4',
      B: 'F:4 | F:2 C:2 | C:4 | F:4 | Dm:2 C:2 | Bb:2 C:2 | Gm:2 A:2 | Dm:4',
      Bfinal: 'F:4 | F:2 C:2 | C:4 | F:4 | Dm:2 C:2 | Bb:2 C:2 | Gm:2 A:2 | D:4',
    },
    strum: [[0, 1], [2, 0.7], [3, 0.55]],
    plan: [
      { s: 'A', lead: 'recorder' }, { s: 'A', lead: 'recorder', div: true },
      { s: 'B', lead: 'recorder' }, { s: 'B', lead: 'recorder', div: true, chords: 'Bfinal' },
    ],
  },
  {
    file: '02 Gagliarda del Duca.wav',
    title: 'Gagliarda del Duca',
    genre: 'Renaissance dance (galliard)',
    tempo: 276, barLen: 6, unit: 1, scale: [7, 9, 11, 0, 2, 4, 6], seed: 23,
    strains: {
      A: 'G4:3 A4:1 B4:2 | C5:2 B4:2 A4:2 | B4:3 C5:1 D5:2 | A4:6 | B4:2 D5:2 G5:2 | F#5:2 E5:2 D5:2 | C5:3 A4:3 | G4:6',
      B: 'D5:3 C5:1 B4:2 | E5:2 D5:2 C5:2 | B4:3 A4:1 G4:2 | F#4:6 | G4:2 B4:2 D5:2 | E5:3 D5:1 C5:2 | B4:3 A4:3 | G4:6',
    },
    chords: {
      A: 'G:6 | C:2 G:2 D:2 | G:6 | D:6 | G:6 | D:2 C:2 G:2 | C:3 D:3 | G:6',
      B: 'G:6 | C:2 G:2 Am:2 | Em:6 | D:6 | G:6 | C:6 | G:3 D:3 | G:6',
    },
    strum: [[0, 1], [2, 0.55], [4, 0.65]],
    drum: [[0, 1], [3, 0.5], [4, 0.7]],
    plan: [
      { s: 'A', lead: 'lute' }, { s: 'A', lead: 'recorder', div: true, drum: true },
      { s: 'B', lead: 'lute', drum: true }, { s: 'B', lead: 'recorder', div: true, drum: true },
    ],
  },
  {
    file: '03 Saltarello di Urbino.wav',
    title: 'Saltarello di Urbino',
    genre: 'Renaissance dance (saltarello)',
    tempo: 348, barLen: 6, unit: 1, scale: [9, 11, 0, 2, 4, 5, 7], seed: 37,
    strains: {
      A: 'E5:2 A5:1 E5:2 C5:1 | D5:2 E5:1 F5:2 E5:1 | D5:2 C5:1 B4:2 A4:1 | B4:3 E4:3 | E5:2 A5:1 E5:2 C5:1 | D5:2 E5:1 F5:2 D5:1 | C5:1 B4:1 A4:1 B4:2 G#4:1 | A4:6',
      B: 'G5:2 E5:1 C5:2 E5:1 | G5:2 A5:1 G5:2 E5:1 | F5:2 D5:1 E5:2 C5:1 | D5:3 G4:3 | C5:2 D5:1 E5:2 F5:1 | G5:2 F5:1 E5:2 D5:1 | C5:1 B4:1 A4:1 B4:2 G#4:1 | A4:6',
    },
    chords: {
      A: 'A5:6 | A5:6 | A5:6 | E5:6 | A5:6 | A5:6 | A5:3 E5:3 | A5:6',
      B: 'C5:6 | C5:6 | F5:3 C5:3 | G5:6 | C5:6 | C5:3 G5:3 | A5:3 E5:3 | A5:6',
    },
    strum: [[0, 1], [3, 0.75]],
    drum: [[0, 1], [2, 0.45], [3, 0.8], [5, 0.45]],
    plan: [
      { s: 'A', lead: 'recorder', drum: true }, { s: 'A', lead: 'recorder', div: true, drum: true },
      { s: 'B', lead: 'recorder', drum: true }, { s: 'B', lead: 'recorder', div: true, drum: true },
      { s: 'A', lead: 'lute', drum: true },
    ],
  },
  {
    file: '04 Bassa danza La Gubbiese.wav',
    title: 'Bassa danza La Gubbiese',
    genre: 'Renaissance dance (basse danse)',
    tempo: 205, barLen: 6, unit: 1, scale: [5, 7, 9, 10, 0, 2, 4], seed: 41,
    strains: {
      A: 'C5:2 A4:1 Bb4:1 C5:2 | F5:3 E5:1 D5:1 C5:1 | D5:2 F5:2 D5:2 | C5:3 D5:1 E5:2 | D5:2 Bb4:2 E5:2 | F5:6',
      B: 'C5:2 E5:2 F5:2 | D5:3 C5:1 D5:2 | E5:2 G5:2 E5:2 | F5:2 E5:1 D5:1 C5:2 | D5:2 Bb4:2 E5:2 | F5:6',
    },
    tenor: {
      A: 'F4:6 | A4:6 | Bb4:6 | A4:6 | G4:6 | F4:6',
      B: 'A4:6 | Bb4:6 | C5:6 | A4:6 | G4:6 | F4:6',
    },
    chords: {
      A: 'F:6 | F:6 | Bb:6 | Am:6 | Gm:4 C:2 | F:6',
      B: 'Am:6 | Bb:6 | C:6 | F:6 | Gm:4 C:2 | F:6',
    },
    strum: [[0, 1], [3, 0.5]],
    plan: [
      { s: 'A', lead: 'lute', tenor: true }, { s: 'A', lead: 'recorder', div: true, tenor: true },
      { s: 'B', lead: 'recorder', tenor: true }, { s: 'B', lead: 'recorder', div: true, tenor: true },
    ],
  },
];

export function render(piece) {
  const rand = rng(piece.seed);
  const beat = 60 / piece.tempo;
  const strainLen = (s) => parseStrain(piece.strains[s], piece.barLen, `${piece.title} ${s}`).reduce((a, n) => a + n.d, 0);
  const total = piece.plan.reduce((a, p) => a + strainLen(p.s), 0) * beat;
  const tail = 1.0;
  const out = new Float32Array(Math.ceil((total + tail) * SR));
  let t0 = 0.05;
  for (const step of piece.plan) {
    let line = parseStrain(piece.strains[step.s], piece.barLen, `${piece.title} ${step.s}`);
    if (step.div) line = divide(line, piece, rand);
    const chords = parseChords(piece.chords[step.chords || step.s], piece.barLen, `${piece.title} ${step.s}`);
    // melody
    let t = t0;
    for (const n of line) {
      const dur = n.d * beat;
      if (n.p !== null) {
        if (step.lead === 'recorder') recorder(out, t + (rand() - 0.5) * 0.008, freq(n.p), Math.max(0.05, dur * 0.9 - 0.02), 0.3, rand);
        else pluck(out, t, freq(n.p), dur + 0.12, 0.8, rand, { bright: 0.55, decay: 0.9 });
      }
      t += dur;
    }
    // tenor (cantus firmus) on a second, lower recorder
    if (step.tenor) {
      let tt = t0;
      for (const n of parseStrain(piece.tenor[step.s], piece.barLen, `${piece.title} tenor`)) {
        if (n.p !== null) recorder(out, tt, freq(n.p), n.d * beat * 0.95, 0.17, rand, { chiff: 0.06, vib: 0.002 });
        tt += n.d * beat;
      }
    }
    // lute chords and plucked bass
    let tc = t0;
    const lens = line.reduce((a, n) => a + n.d, 0);
    const bars = Math.round(lens / piece.barLen);
    let ci = 0, cStart = 0;
    for (let bar = 0; bar < bars; bar++) {
      for (const [off, acc] of piece.strum) {
        const at = bar * piece.barLen + off;
        while (ci < chords.length - 1 && cStart + chords[ci].d <= at) cStart += chords[ci++].d;
        const ch = chords[ci];
        const ring = Math.min(cStart + ch.d - at, piece.barLen) * beat;
        const notes = voicing(ch, 50, 69);
        notes.forEach((n, k) => pluck(out, tc + at * beat + k * 0.016, freq(n), ring, 0.15 * acc, rand, { bright: 0.35, decay: 1.1 }));
        if (at === cStart || off === 0) pluck(out, tc + at * beat, freq(bassNote(ch)), ring, 0.34 * acc, rand, { bright: 0.3, decay: 1.6, damp: 0.2 });
      }
      if (step.drum && piece.drum) for (const [off, acc] of piece.drum) tabor(out, tc + (bar * piece.barLen + off) * beat, 0.22 * acc, rand);
    }
    t0 += lens * beat;
  }
  const wet = room(out);
  let peak = 1e-9;
  for (const v of wet) peak = Math.max(peak, Math.abs(v));
  const fadeIn = Math.round(0.01 * SR), fadeOut = Math.round(0.8 * SR);
  const pcm = new Int16Array(wet.length);
  for (let n = 0; n < wet.length; n++) {
    let v = (wet[n] / peak) * 0.89;
    if (n < fadeIn) v *= n / fadeIn;
    if (n > wet.length - fadeOut) v *= (wet.length - n) / fadeOut;
    pcm[n] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
  }
  return pcm;
}

// ---- WAV with a LIST/INFO chunk -------------------------------------------------------------
function infoChunk(fields) {
  const parts = Object.entries(fields).map(([id, text]) => {
    const body = Buffer.from(`${text}\0`, 'utf8');
    const head = Buffer.alloc(8);
    head.write(id, 0, 'ascii');
    head.writeUInt32LE(body.length, 4);
    return Buffer.concat([head, body, Buffer.alloc(body.length % 2)]);
  });
  const list = Buffer.concat([Buffer.from('INFO', 'ascii'), ...parts]);
  const head = Buffer.alloc(8);
  head.write('LIST', 0, 'ascii');
  head.writeUInt32LE(list.length, 4);
  return Buffer.concat([head, list]);
}

export function wav(pcm, fields) {
  const fmt = Buffer.alloc(24);
  fmt.write('fmt ', 0, 'ascii');
  fmt.writeUInt32LE(16, 4);
  fmt.writeUInt16LE(1, 8); // PCM
  fmt.writeUInt16LE(1, 10); // mono
  fmt.writeUInt32LE(SR, 12);
  fmt.writeUInt32LE(SR * 2, 16);
  fmt.writeUInt16LE(2, 20);
  fmt.writeUInt16LE(16, 22);
  const info = infoChunk(fields);
  const data = Buffer.alloc(8 + pcm.length * 2);
  data.write('data', 0, 'ascii');
  data.writeUInt32LE(pcm.length * 2, 4);
  for (let i = 0; i < pcm.length; i++) data.writeInt16LE(pcm[i], 8 + i * 2);
  const riff = Buffer.alloc(12);
  riff.write('RIFF', 0, 'ascii');
  riff.writeUInt32LE(4 + fmt.length + info.length + data.length, 4);
  riff.write('WAVE', 8, 'ascii');
  return Buffer.concat([riff, fmt, info, data]);
}

export function compose(outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  return PIECES.map((p, i) => {
    const pcm = render(p);
    const bytes = wav(pcm, {
      INAM: p.title,
      IART: ARTIST,
      IPRD: ALBUM,
      IGNR: p.genre,
      ICRD: '2026',
      ITRK: String(i + 1),
      ICMT: 'Original composition in Renaissance style, synthesised by Studiolo (server/tools/compose.mjs).',
      ISFT: 'Studiolo compose.mjs',
    });
    fs.writeFileSync(path.join(outDir, p.file), bytes);
    return { file: p.file, title: p.title, seconds: pcm.length / SR, bytes: bytes.length };
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  const outDir = path.resolve(process.argv[2] || path.join(root, 'web', 'apps', 'cantoria', 'seed', 'files', 'Music'));
  let sum = 0;
  for (const r of compose(outDir)) {
    sum += r.bytes;
    console.log(`${r.file}  ${r.seconds.toFixed(1)} s  ${(r.bytes / 1e6).toFixed(2)} MB`);
  }
  console.log(`total ${(sum / 1e6).toFixed(2)} MB in ${outDir}`);
}
