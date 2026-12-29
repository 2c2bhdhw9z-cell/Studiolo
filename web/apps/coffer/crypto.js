// Coffer's cryptography, all in the browser through WebCrypto (Node 20+ has the same API for the tests).
// The master passphrase is stretched with PBKDF2-SHA-256 into a non-extractable AES-GCM 256-bit key.
// Every item is sealed on its own with a fresh random 96-bit IV; its id is bound in as additional data,
// so a ciphertext cannot be moved onto another item. The server only ever stores
// { salt, iterations, verifier, items: [{ id, iv, ciphertext }] }.
import { WORDS } from './words.js';

export const ITERATIONS = 310000;
export const WORDS_COUNT = WORDS.length;
export const MAX_ITERATIONS = 5000000; // refuse absurd counts in a tampered backup instead of hanging the tab
const VERIFIER_TEXT = 'coffer-verifier-v1';
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const enc = new TextEncoder();
const dec = new TextDecoder();
const cryptoApi = () => globalThis.crypto;

export class WrongPassphrase extends Error {
  constructor() {
    super('That passphrase does not open this vault. Nothing was decrypted.');
    this.name = 'WrongPassphrase';
  }
}

export function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

export function fromB64(str) {
  const s = atob(String(str));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function randomBytes(n) {
  return cryptoApi().getRandomValues(new Uint8Array(n));
}

export function randomId() {
  return [...randomBytes(9)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Uniform integer in [0, n) without modulo bias.
export function randomInt(n) {
  const limit = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do cryptoApi().getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % n;
}

export async function deriveKey(passphrase, salt, iterations = ITERATIONS) {
  if (!Number.isInteger(iterations) || iterations < ITERATIONS || iterations > MAX_ITERATIONS) {
    throw new Error('This vault uses an unsafe key setting.');
  }
  const subtle = cryptoApi().subtle;
  const base = await subtle.importKey('raw', enc.encode(String(passphrase).normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false, // not extractable: the key cannot be read out of memory by script
    ['encrypt', 'decrypt'],
  );
}

export async function encryptJSON(key, value, aad) {
  const iv = randomBytes(12);
  const ct = await cryptoApi().subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: enc.encode(aad) },
    key,
    enc.encode(JSON.stringify(value)),
  );
  return { iv: toB64(iv), ciphertext: toB64(new Uint8Array(ct)) };
}

// Throws (OperationError) when the key is wrong or a single bit of iv, ciphertext or id was changed.
export async function decryptJSON(key, box, aad) {
  const pt = await cryptoApi().subtle.decrypt(
    { name: 'AES-GCM', iv: fromB64(box.iv), additionalData: enc.encode(aad) },
    key,
    fromB64(box.ciphertext),
  );
  return JSON.parse(dec.decode(pt));
}

export async function sealItem(key, id, data) {
  return { id, ...(await encryptJSON(key, data, `item:${id}`)) };
}

export async function openItem(key, item) {
  return decryptJSON(key, item, `item:${item.id}`);
}

// A new, empty vault for this passphrase.
export async function createVault(passphrase, iterations = ITERATIONS) {
  const salt = randomBytes(16);
  const key = await deriveKey(passphrase, salt, iterations);
  const verifier = await encryptJSON(key, VERIFIER_TEXT, 'verifier');
  return { key, vault: { salt: toB64(salt), iterations, verifier, items: [] } };
}

// Checks the shape of a stored vault or a backup file before any work is done with it.
export function checkVault(v) {
  const box = (b) => b && typeof b.iv === 'string' && typeof b.ciphertext === 'string';
  if (!v || typeof v !== 'object') throw new Error('This is not a Coffer vault.');
  if (typeof v.salt !== 'string' || fromB64(v.salt).length < 16) throw new Error('This vault has no valid salt.');
  if (!Number.isInteger(v.iterations) || v.iterations < ITERATIONS || v.iterations > MAX_ITERATIONS) {
    throw new Error('This vault uses an unsafe key setting.');
  }
  if (!box(v.verifier)) throw new Error('This vault has no passphrase check.');
  if (!Array.isArray(v.items) || !v.items.every((it) => box(it) && ID_RE.test(String(it.id)))) {
    throw new Error('The items in this vault are damaged.');
  }
  return v;
}

// The key for this vault, or WrongPassphrase. Nothing is decrypted unless the verifier opens.
export async function openVault(vault, passphrase) {
  checkVault(vault);
  const key = await deriveKey(passphrase, fromB64(vault.salt), vault.iterations);
  if (await keyOpens(vault, key)) return key;
  throw new WrongPassphrase();
}

export async function keyOpens(vault, key) {
  try {
    return (await decryptJSON(key, vault.verifier, 'verifier')) === VERIFIER_TEXT;
  } catch {
    return false;
  }
}

export async function openAll(key, items) {
  const out = [];
  for (const it of items) out.push({ ...(await openItem(key, it)), id: it.id });
  return out;
}

// New salt, new key, every item sealed again. Everything is decrypted first, so a failure leaves
// the old vault untouched; the caller writes the result in one request.
export async function rekey(vault, oldKey, newPassphrase) {
  const plain = await openAll(oldKey, vault.items);
  const { key, vault: fresh } = await createVault(newPassphrase, Math.max(vault.iterations || 0, ITERATIONS));
  for (const data of plain) fresh.items.push(await sealItem(key, data.id, data));
  return { key, vault: fresh };
}

// ---- Passphrase strength -------------------------------------------------------------------------

const COMMON = ['password', 'passw0rd', 'qwerty', 'azerty', '123456', '12345', 'letmein', 'welcome', 'admin', 'iloveyou',
  'monkey', 'dragon', 'abc123', '111111', '000000', 'secret', 'studiolo', 'coffer', 'master', 'login', 'demo'];

export function strength(pw) {
  const text = String(pw || '');
  if (!text) return { score: 0, bits: 0, label: 'Empty' };
  let pool = 0;
  if (/[a-z]/.test(text)) pool += 26;
  if (/[A-Z]/.test(text)) pool += 26;
  if (/[0-9]/.test(text)) pool += 10;
  if (/[^A-Za-z0-9]/.test(text)) pool += 33;
  let s = text.toLowerCase();
  for (const w of COMMON) s = s.split(w).join('\u0001'); // a well-known word counts as one character
  const chars = [...s];
  const per = Math.log2(Math.max(pool, 2));
  const seen = new Map();
  let bits = 0;
  chars.forEach((c, i) => {
    const n = seen.get(c) || 0;
    seen.set(c, n + 1);
    const prev = chars[i - 1];
    const run = prev !== undefined && Math.abs(c.codePointAt(0) - prev.codePointAt(0)) <= 1; // aa, ab, 12
    bits += (per / (1 + n)) * (run ? 0.5 : 1);
  });
  bits = Math.round(bits);
  const score = bits < 28 ? 0 : bits < 40 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;
  return { score, bits, label: ['Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'][score] };
}

// ---- Generator -------------------------------------------------------------------------------------

export const SETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!#$%&*+-=?@^_~.,:;()[]{}',
};

export function generatePassword({ length = 20, lower = true, upper = true, digits = true, symbols = true } = {}) {
  const sets = [lower && SETS.lower, upper && SETS.upper, digits && SETS.digits, symbols && SETS.symbols].filter(Boolean);
  if (!sets.length) throw new Error('Choose at least one kind of character.');
  const n = Math.max(sets.length, Math.min(128, Math.floor(Number(length) || 20)));
  const all = sets.join('');
  for (;;) {
    let out = '';
    for (let i = 0; i < n; i++) out += all[randomInt(all.length)];
    if (sets.every((set) => [...out].some((c) => set.includes(c)))) return out; // at least one of each chosen kind
  }
}

export function generatePassphrase({ words = 5, separator = '-', capitalize = false } = {}) {
  const n = Math.max(4, Math.min(6, Math.floor(Number(words) || 5)));
  const picked = [];
  for (let i = 0; i < n; i++) {
    const w = WORDS[randomInt(WORDS.length)];
    picked.push(capitalize ? w[0].toUpperCase() + w.slice(1) : w);
  }
  return picked.join(separator);
}

// Entropy of what the generator makes (not of the result string), in bits.
export function generatorBits(opts) {
  if (opts.mode === 'words') return Math.round(Math.max(4, Math.min(6, opts.words)) * Math.log2(WORDS.length));
  const pool = (opts.lower ? 26 : 0) + (opts.upper ? 26 : 0) + (opts.digits ? 10 : 0) + (opts.symbols ? SETS.symbols.length : 0);
  return pool ? Math.round(opts.length * Math.log2(pool)) : 0;
}

export async function sha256(text) {
  const d = await cryptoApi().subtle.digest('SHA-256', enc.encode(String(text)));
  return toB64(new Uint8Array(d));
}
