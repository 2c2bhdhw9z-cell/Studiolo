// Monochord's instruments: Web Audio only (no samples), so the same code plays live and renders
// offline into a WAV. Every function works on any BaseAudioContext.
export const VOICES = [
  { id: 'lute', name: 'Lute', oct: 0 },
  { id: 'recorder', name: 'Recorder', oct: 12 },
  { id: 'viol', name: 'Viol', oct: -12 },
  { id: 'bell', name: 'Bell', oct: 12 },
  { id: 'tabor', name: 'Tabor', drum: true },
];
export const MELODIC = VOICES.filter((v) => !v.drum).map((v) => v.id);
export const MODES = {
  ionian: { name: 'Ionian', steps: [0, 2, 4, 5, 7, 9, 11] },
  dorian: { name: 'Dorian', steps: [0, 2, 3, 5, 7, 9, 10] },
  phrygian: { name: 'Phrygian', steps: [0, 1, 3, 5, 7, 8, 10] },
  lydian: { name: 'Lydian', steps: [0, 2, 4, 6, 7, 9, 11] },
  mixolydian: { name: 'Mixolydian', steps: [0, 2, 4, 5, 7, 9, 10] },
  aeolian: { name: 'Aeolian', steps: [0, 2, 3, 5, 7, 8, 10] },
};
export const NOTES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const ROWS = 8; // seven degrees of the mode plus the octave
export const STEPS = 16;
export const PATTERNS = ['A', 'B', 'C', 'D'];

export function degreeSemis(mode, d) {
  const s = (MODES[mode] || MODES.dorian).steps;
  return d >= 7 ? 12 : s[d];
}
export function noteName(root, mode, d) {
  return NOTES[(root + degreeSemis(mode, d)) % 12];
}
export function freqOf(root, mode, d, voice) {
  const v = VOICES.find((x) => x.id === voice) || VOICES[0];
  const midi = 60 + root + degreeSemis(mode, d) + (v.oct || 0);
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const noiseCache = new WeakMap();
function noise(ctx) {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const d = b.getChannelData(0);
    let s = 12345;
    for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) % 2147483648; d[i] = (s / 1073741824) - 1; }
    noiseCache.set(ctx, b);
  }
  return b;
}

function impulse(ctx, seconds = 1.8) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let s = 777 + c * 31;
    for (let i = 0; i < len; i++) {
      s = (s * 1103515245 + 12345) % 2147483648;
      d[i] = ((s / 1073741824) - 1) * Math.pow(1 - i / len, 3.2) * 0.5;
    }
  }
  return b;
}

// Master chain: per-voice gains -> dry + small room reverb -> master gain -> destination.
export function buildGraph(ctx, song) {
  const master = ctx.createGain();
  master.gain.value = song.master ?? 0.8;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12; comp.ratio.value = 3;
  master.connect(comp); comp.connect(ctx.destination);
  const verb = ctx.createConvolver();
  verb.buffer = impulse(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  verb.connect(wet); wet.connect(master);
  const voices = {};
  for (const v of VOICES) {
    const g = ctx.createGain();
    const conf = song.voices?.[v.id] || {};
    g.gain.value = conf.muted ? 0 : (conf.volume ?? 0.8);
    g.connect(master); g.connect(verb);
    voices[v.id] = g;
  }
  return { ctx, master, voices, verb };
}
export function applyMix(graph, song) {
  const t = graph.ctx.currentTime;
  graph.master.gain.setTargetAtTime(song.master ?? 0.8, t, 0.02);
  for (const v of VOICES) {
    const conf = song.voices?.[v.id] || {};
    graph.voices[v.id].gain.setTargetAtTime(conf.muted ? 0 : (conf.volume ?? 0.8), t, 0.02);
  }
}

function env(ctx, out, t, a, peak, hold, rel) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.setValueAtTime(peak, t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
  g.connect(out);
  return { g, end: t + a + hold + rel + 0.05 };
}

// Plays one note of `voice` at time t (seconds on ctx's clock); len is the note length in seconds.
export function playNote(graph, voice, t, freq, len = 0.25, vel = 1) {
  const { ctx } = graph;
  const out = graph.voices[voice];
  if (!out) return;
  if (voice === 'lute') {
    const { g, end } = env(ctx, out, t, 0.004, 0.32 * vel, 0.01, 1.1);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass'; f.Q.value = 2;
    f.frequency.setValueAtTime(Math.min(9000, freq * 9), t);
    f.frequency.exponentialRampToValueAtTime(Math.max(200, freq * 1.5), t + 0.35);
    f.connect(g);
    for (const [type, mul, amp] of [['sawtooth', 1, 0.5], ['triangle', 2, 0.35], ['square', 1.003, 0.12]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq * mul;
      const a = ctx.createGain(); a.gain.value = amp; o.connect(a); a.connect(f);
      o.start(t); o.stop(end);
    }
  } else if (voice === 'recorder') {
    const { g, end } = env(ctx, out, t, 0.045, 0.3 * vel, Math.max(0.02, len - 0.06), 0.09);
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = freq * 2;
    const a2 = ctx.createGain(); a2.gain.value = 0.12; o2.connect(a2); a2.connect(g);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5;
    const depth = ctx.createGain(); depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(freq * 0.004, t + 0.25);
    lfo.connect(depth); depth.connect(o.frequency);
    o.connect(g);
    const n = ctx.createBufferSource(); n.buffer = noise(ctx); n.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq * 2; bp.Q.value = 3;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0.25, t); ng.gain.exponentialRampToValueAtTime(0.02, t + 0.12);
    n.connect(bp); bp.connect(ng); ng.connect(g);
    for (const s of [o, o2, lfo, n]) { s.start(t); s.stop(end); }
  } else if (voice === 'viol') {
    const { g, end } = env(ctx, out, t, 0.09, 0.26 * vel, Math.max(0.03, len - 0.06), 0.18);
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.min(2400, freq * 6); f.Q.value = 0.8;
    const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 420; body.gain.value = 5; body.Q.value = 1.2;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 5.5;
    const depth = ctx.createGain(); depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(freq * 0.006, t + 0.3);
    lfo.connect(depth); depth.connect(o.frequency);
    o.connect(f); f.connect(body); body.connect(g);
    o.start(t); o.stop(end); lfo.start(t); lfo.stop(end);
  } else if (voice === 'bell') {
    const parts = [[1, 1, 2.4], [2.76, 0.45, 1.5], [5.4, 0.25, 0.8], [8.93, 0.14, 0.45]];
    for (const [mul, amp, dec] of parts) {
      const { g, end } = env(ctx, out, t, 0.002, 0.16 * amp * vel, 0, dec);
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq * mul;
      o.connect(g); o.start(t); o.stop(end);
    }
  } else if (voice === 'tabor') {
    const thump = env(ctx, out, t, 0.002, 0.7 * vel, 0, 0.28);
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.14);
    o.connect(thump.g); o.start(t); o.stop(thump.end);
    const snare = env(ctx, out, t, 0.001, 0.32 * vel, 0, 0.11);
    const n = ctx.createBufferSource(); n.buffer = noise(ctx);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1900; bp.Q.value = 0.9;
    n.connect(bp); bp.connect(snare.g); n.start(t); n.stop(snare.end);
  }
}

export const stepDur = (song) => 60 / (song.tempo || 96) / 4;
export const swingOffset = (song, step) => (step % 2 ? stepDur(song) * ((song.swing || 0) / 100) * 0.5 : 0);

// Schedules every note of one step of `pattern` at time t.
export function playStep(graph, song, pid, step, t) {
  const pat = song.patterns?.[pid] || {};
  const len = stepDur(song) * 0.92;
  for (const v of MELODIC) {
    const bits = pat[v]?.[step] || 0;
    if (!bits) continue;
    for (let d = 0; d < ROWS; d++) if (bits & (1 << d)) playNote(graph, v, t, freqOf(song.root, song.mode, d, v), len);
  }
  if (pat.tabor?.[step]) playNote(graph, 'tabor', t, 0, len);
}

export function songChain(song, current) {
  return song.song && song.song.length ? song.song : [current || 'A'];
}

// Renders the chain offline. Returns an AudioBuffer.
export async function renderSong(song, current, sampleRate = 44100) {
  const chain = songChain(song, current);
  const sd = stepDur(song);
  const total = chain.length * STEPS * sd + 2.4;
  const ctx = new OfflineAudioContext(2, Math.ceil(total * sampleRate), sampleRate);
  const graph = buildGraph(ctx, song);
  chain.forEach((pid, k) => {
    for (let s = 0; s < STEPS; s++) playStep(graph, song, pid, s, 0.05 + (k * STEPS + s) * sd + swingOffset(song, s));
  });
  return ctx.startRendering();
}

// 16-bit PCM WAV with a LIST/INFO chunk (title, artist, software).
export function encodeWav(buffer, info = {}) {
  const ch = buffer.numberOfChannels, sr = buffer.sampleRate, n = buffer.length;
  const enc = new TextEncoder();
  const sub = Object.entries(info).filter(([, v]) => v).map(([id, v]) => {
    const bytes = enc.encode(String(v) + '\0');
    return { id, bytes, size: bytes.length + (bytes.length & 1) };
  });
  const listSize = sub.length ? 4 + sub.reduce((s, x) => s + 8 + x.size, 0) : 0;
  const dataSize = n * ch * 2;
  const total = 12 + 24 + (listSize ? 8 + listSize : 0) + 8 + dataSize;
  const buf = new ArrayBuffer(total);
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  let o = 0;
  const tag = (s) => { for (let i = 0; i < 4; i++) dv.setUint8(o++, s.charCodeAt(i)); };
  const u32 = (v) => { dv.setUint32(o, v, true); o += 4; };
  const u16 = (v) => { dv.setUint16(o, v, true); o += 2; };
  tag('RIFF'); u32(total - 8); tag('WAVE');
  tag('fmt '); u32(16); u16(1); u16(ch); u32(sr); u32(sr * ch * 2); u16(ch * 2); u16(16);
  if (listSize) {
    tag('LIST'); u32(listSize); tag('INFO');
    for (const x of sub) { tag(x.id); u32(x.bytes.length); u8.set(x.bytes, o); o += x.size; }
  }
  tag('data'); u32(dataSize);
  const chans = Array.from({ length: ch }, (_, c) => buffer.getChannelData(c));
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const v = Math.max(-1, Math.min(1, chans[c][i]));
      dv.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true); o += 2;
    }
  }
  return new Blob([buf], { type: 'audio/wav' });
}

export function emptyPattern() {
  const p = {};
  for (const v of MELODIC) p[v] = new Array(STEPS).fill(0);
  p.tabor = new Array(STEPS).fill(0);
  return p;
}
export function newSong(name) {
  const voices = {};
  for (const v of VOICES) voices[v.id] = { volume: v.id === 'tabor' ? 0.7 : 0.8, muted: false };
  const patterns = {};
  for (const id of PATTERNS) patterns[id] = emptyPattern();
  return { format: 'monochord', version: 1, name, tempo: 96, swing: 0, root: 2, mode: 'dorian', master: 0.8, voices, patterns, song: ['A'] };
}
// Accepts what is on disk, fills in anything missing.
export function normalise(raw, name) {
  const base = newSong(name);
  const s = { ...base, ...(raw && typeof raw === 'object' ? raw : {}) };
  s.tempo = Math.max(40, Math.min(240, Number(s.tempo) || 96));
  s.swing = Math.max(0, Math.min(60, Number(s.swing) || 0));
  s.root = ((Number(s.root) || 0) % 12 + 12) % 12;
  if (!MODES[s.mode]) s.mode = 'dorian';
  s.master = Math.max(0, Math.min(1, s.master ?? 0.8));
  s.voices = { ...base.voices, ...(s.voices || {}) };
  const pats = {};
  for (const id of PATTERNS) {
    const p = (s.patterns || {})[id] || {};
    pats[id] = {};
    for (const v of [...MELODIC, 'tabor']) {
      const arr = Array.isArray(p[v]) ? p[v] : [];
      pats[id][v] = Array.from({ length: STEPS }, (_, i) => (Number(arr[i]) || 0) & 0xff);
    }
  }
  s.patterns = pats;
  s.song = Array.isArray(s.song) ? s.song.filter((x) => PATTERNS.includes(x)).slice(0, 64) : ['A'];
  return s;
}
