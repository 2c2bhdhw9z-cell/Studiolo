// Unit tests for Coffer's cryptography: node --test tests/unit/coffer-crypto.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ITERATIONS, createVault, openVault, sealItem, openItem, openAll, rekey, checkVault, WrongPassphrase,
  fromB64, toB64, strength, generatePassword, generatePassphrase, generatorBits, SETS,
} from '../../web/apps/coffer/crypto.js';
import { WORDS } from '../../web/apps/coffer/words.js';

const SECRET = { type: 'login', title: 'Bank', username: 'ana', password: 'hunter2-Very-Secret!', notes: 'PIN 4321' };

test('round trip: create, seal, open with the same passphrase', async () => {
  const { key, vault } = await createVault('correct horse battery staple');
  assert.equal(vault.iterations, ITERATIONS);
  assert.ok(vault.iterations >= 310000);
  assert.equal(fromB64(vault.salt).length, 16);
  vault.items.push(await sealItem(key, 'a1', SECRET));
  assert.deepEqual(Object.keys(vault.items[0]).sort(), ['ciphertext', 'id', 'iv']);
  assert.equal(fromB64(vault.items[0].iv).length, 12, '96-bit IV');
  const stored = JSON.stringify(vault);
  for (const plain of ['hunter2', 'Bank', 'ana', 'PIN 4321', 'correct horse']) assert.ok(!stored.includes(plain), `${plain} is not stored in clear`);

  const again = await openVault(JSON.parse(stored), 'correct horse battery staple');
  assert.deepEqual(await openItem(again, vault.items[0]), SECRET);
  assert.deepEqual(await openAll(again, vault.items), [{ ...SECRET, id: 'a1' }]);
});

test('every seal uses a fresh IV and salt', async () => {
  const a = await createVault('same passphrase here');
  const b = await createVault('same passphrase here');
  assert.notEqual(a.vault.salt, b.vault.salt);
  const x = await sealItem(a.key, 'x', SECRET);
  const y = await sealItem(a.key, 'x', SECRET);
  assert.notEqual(x.iv, y.iv);
  assert.notEqual(x.ciphertext, y.ciphertext);
});

test('wrong passphrase fails and decrypts nothing', async () => {
  const { key, vault } = await createVault('the right passphrase');
  vault.items.push(await sealItem(key, 'a1', SECRET));
  await assert.rejects(openVault(vault, 'the wrong passphrase'), WrongPassphrase);
  await assert.rejects(openVault(vault, 'The right passphrase'), WrongPassphrase, 'case matters');
  // A key from another vault cannot open this vault's items either.
  const other = await createVault('the wrong passphrase');
  await assert.rejects(openItem(other.key, vault.items[0]));
});

test('tampered ciphertext, IV or id fails', async () => {
  const { key } = await createVault('tamper test passphrase');
  const item = await sealItem(key, 'a1', SECRET);
  const flip = (b64, at) => { const b = fromB64(b64); b[at] ^= 1; return toB64(b); };
  await assert.rejects(openItem(key, { ...item, ciphertext: flip(item.ciphertext, 3) }), 'one flipped bit in the body');
  await assert.rejects(openItem(key, { ...item, ciphertext: flip(item.ciphertext, fromB64(item.ciphertext).length - 1) }), 'one flipped bit in the tag');
  await assert.rejects(openItem(key, { ...item, iv: flip(item.iv, 0) }), 'changed IV');
  await assert.rejects(openItem(key, { ...item, id: 'a2' }), 'ciphertext moved to another id');
  await assert.rejects(openItem(key, { ...item, ciphertext: item.ciphertext.slice(0, 20) }), 'truncated');
  assert.deepEqual(await openItem(key, item), SECRET, 'the untouched item still opens');
});

test('changing the passphrase re-encrypts every item', async () => {
  const { key, vault } = await createVault('old passphrase words');
  vault.items.push(await sealItem(key, 'a1', SECRET), await sealItem(key, 'b2', { type: 'note', title: 'N', notes: 'x' }));
  const { key: k2, vault: v2 } = await rekey(vault, key, 'new passphrase words');
  assert.notEqual(v2.salt, vault.salt);
  assert.deepEqual(v2.items.map((i) => i.id), ['a1', 'b2']);
  assert.notEqual(v2.items[0].ciphertext, vault.items[0].ciphertext);
  await assert.rejects(openVault(v2, 'old passphrase words'), WrongPassphrase);
  const k3 = await openVault(v2, 'new passphrase words');
  assert.equal((await openItem(k3, v2.items[0])).password, SECRET.password);
  await assert.rejects(openItem(key, v2.items[0]), 'the old key no longer opens items');
  assert.ok(k2);
});

test('damaged or unsafe vaults are refused before any work', async () => {
  const { vault } = await createVault('shape check passphrase');
  assert.throws(() => checkVault({ ...vault, iterations: 1000 }), /unsafe/);
  assert.throws(() => checkVault({ ...vault, iterations: 1e9 }), /unsafe/);
  assert.throws(() => checkVault({ ...vault, items: [{ id: '../x', iv: 'a', ciphertext: 'b' }] }), /damaged/);
  assert.throws(() => checkVault(null));
  assert.equal(checkVault(vault), vault);
});

test('strength meter', () => {
  assert.equal(strength('').score, 0);
  assert.equal(strength('password').score, 0);
  assert.equal(strength('aaaaaaaaaaaa').score, 0);
  assert.ok(strength('demo1234').score <= 1);
  assert.ok(strength('correct horse battery staple').score >= 3);
  assert.ok(strength('t7#Qv9!pL2@xR4').score >= 3);
});

test('generator: length, character sets, words mode', () => {
  for (let i = 0; i < 50; i++) {
    const p = generatePassword({ length: 16, lower: true, upper: true, digits: true, symbols: false });
    assert.equal(p.length, 16);
    assert.match(p, /[a-z]/); assert.match(p, /[A-Z]/); assert.match(p, /[0-9]/);
    assert.doesNotMatch(p, /[^A-Za-z0-9]/);
  }
  assert.match(generatePassword({ length: 12, lower: false, upper: false, digits: true, symbols: false }), /^[0-9]{12}$/);
  const sym = generatePassword({ length: 30, lower: false, upper: false, digits: false, symbols: true });
  assert.ok([...sym].every((c) => SETS.symbols.includes(c)));
  assert.throws(() => generatePassword({ lower: false, upper: false, digits: false, symbols: false }));
  for (const n of [4, 5, 6]) {
    const words = generatePassphrase({ words: n, separator: '-' }).split('-');
    assert.equal(words.length, n);
    assert.ok(words.every((w) => WORDS.includes(w)));
  }
  assert.equal(generatePassphrase({ words: 9 }).split('-').length, 6, 'at most 6 words');
  assert.equal(generatePassphrase({ words: 2 }).split('-').length, 4, 'at least 4 words');
  assert.match(generatePassphrase({ words: 4, separator: ' ', capitalize: true }), /^[A-Z][a-z]+( [A-Z][a-z]+){3}$/);
  assert.ok(generatorBits({ mode: 'words', words: 5 }) >= 45);
  assert.ok(generatorBits({ mode: 'chars', length: 20, lower: true, upper: true, digits: true, symbols: true }) > 100);
});

test('word list: unique lowercase words, enough of them', () => {
  assert.ok(WORDS.length >= 512);
  assert.equal(new Set(WORDS).size, WORDS.length);
  assert.ok(WORDS.every((w) => /^[a-z]{3,9}$/.test(w)));
});
