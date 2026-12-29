// Unit tests for Reckoner's converter tables and programmer arithmetic: node --test tests/unit/reckoner-units.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convert, CATEGORIES, belowAbsoluteZero } from '../../web/apps/reckoner/units.js';
import { evaluateInt, show, wrap } from '../../web/apps/reckoner/progcalc.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps * Math.max(1, Math.abs(b)), `${a} vs ${b}`);

test('every category converts both ways', () => {
  for (const c of CATEGORIES) {
    for (const a of c.units) for (const b of c.units) {
      if (a.kind !== b.kind) { assert.equal(convert(1, c.id, a.id, b.id), null); continue; }
      near(convert(convert(3.7, c.id, a.id, b.id), c.id, b.id, a.id), 3.7);
    }
  }
});

test('known values', () => {
  near(convert(1, 'length', 'mi', 'm'), 1609.344);
  near(convert(1, 'mass', 'lb', 'kg'), 0.45359237);
  near(convert(100, 'temperature', 'C', 'F'), 212);
  near(convert(-40, 'temperature', 'F', 'C'), -40);
  near(convert(0, 'temperature', 'K', 'C'), -273.15);
  near(convert(1, 'area', 'ha', 'm2'), 10000);
  near(convert(36, 'speed', 'kmh', 'ms'), 10);
  near(convert(1, 'volume', 'gal', 'l'), 3.785411784);
  assert.equal(belowAbsoluteZero(-300, 'temperature', 'C'), true);
});

test('Renaissance corner', () => {
  near(convert(10, 'renaissance', 'braccio', 'm'), 5.83626);
  near(convert(3000, 'renaissance', 'bracciot', 'miglio'), 1);
  near(convert(1, 'renaissance', 'libbra', 'oncia'), 12);
  near(convert(1, 'renaissance', 'oncia', 'denaro'), 24);
  near(convert(1, 'renaissance', 'barile', 'fiasco'), 20);
  assert.equal(convert(1, 'renaissance', 'braccio', 'kg'), null, 'a length is not a mass');
});

test('programmer arithmetic', () => {
  const v = (src, o) => { const r = evaluateInt(src, o); assert.ok(r.ok, r.error); return r.value; };
  assert.equal(v('FF&0F', { base: 'hex' }), 15n);
  assert.equal(v('1|2^3', { base: 'dec' }), 1n, '^ binds tighter than |: 1|(2^3) = 1|1');
  assert.equal(v('1+2<<3', { base: 'dec' }), 24n, 'shift is below +');
  assert.equal(v('7FFFFFFF+1', { base: 'hex', bits: 32, signed: true }), -2147483648n, 'wraps at 32 bits');
  assert.equal(v('FF+1', { base: 'hex', bits: 8, signed: false }), 0n);
  assert.equal(v('~0', { base: 'dec', bits: 16, signed: false }), 65535n);
  assert.equal(v('~0', { base: 'dec', bits: 16, signed: true }), -1n);
  assert.equal(v('-8>>1', { base: 'dec', bits: 8, signed: true }), -4n, 'arithmetic shift when signed');
  assert.equal(v('1010', { base: 'bin' }), 10n);
  assert.equal(v('17', { base: 'oct' }), 15n);
  assert.equal(v('7/2', { base: 'dec' }), 3n);
  assert.equal(evaluateInt('1/0', { base: 'dec' }).error, "Can't divide by zero.");
  assert.equal(evaluateInt('8', { base: 'oct' }).error, '“8” is not an octal digit.');
  assert.equal(show(-1n, 'hex', 8), 'FF');
  assert.equal(show(10n, 'bin', 8), '1010');
  assert.equal(show(255n, 'bin', 16), '1111 1111');
  assert.equal(wrap(300n, 8, false), 44n);
  assert.equal(v('FFFFFFFFFFFFFFFF+1', { base: 'hex', bits: 64, signed: false }), 0n);
});
