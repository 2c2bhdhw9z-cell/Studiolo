// Unit tests for Reckoner's evaluator: node --test tests/unit/reckoner-calc.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, formatNumber } from '../../web/apps/reckoner/calc.js';

const val = (expr, opts) => {
  const r = evaluate(expr, opts);
  assert.ok(r.ok, `${expr}: ${r.error}`);
  return r.text;
};
const err = (expr, opts) => {
  const r = evaluate(expr, opts);
  assert.equal(r.ok, false, `${expr} should fail`);
  return r.error;
};

test('precedence and parentheses', () => {
  assert.equal(val('(2+3)*4'), '20');
  assert.equal(val('2+3*4'), '14');
  assert.equal(val('2^3^2'), '512');
  assert.equal(val('-2^2'), '-4');
  assert.equal(val('2^-1'), '0.5');
  assert.equal(val('10−4−3'), '3');
  assert.equal(val('100÷4÷5'), '5');
  assert.equal(val('7×(1+2)'), '21');
  assert.equal(val('--3'), '3');
});

test('decimals show what a person expects', () => {
  assert.equal(val('0.1+0.2'), '0.3');
  assert.equal(val('1.1*3'), '3.3');
  assert.equal(val('1/3'), '0.33333333333333');
  assert.equal(val('.5+.25'), '0.75');
  assert.equal(val('1-0.9'), '0.1');
  assert.equal(formatNumber(1.5e21), '1.5e+21');
  assert.equal(formatNumber(-0), '0');
  assert.equal(val('2^60'), '1.1529215046068e+18');
});

test('percent', () => {
  assert.equal(val('50%'), '0.5');
  assert.equal(val('200+10%'), '220');
  assert.equal(val('200-10%'), '180');
  assert.equal(val('200×10%'), '20');
  assert.equal(val('10%×200'), '20');
});

test('scientific functions in degrees and radians', () => {
  assert.equal(val('sin(30)'), '0.5');
  assert.equal(val('cos(90)'), '0');
  assert.equal(val('tan(45)'), '1');
  assert.equal(val('sin(-30)'), '-0.5');
  assert.equal(val('asin(1)'), '90');
  assert.equal(val('acos(0.5)'), '60');
  assert.equal(val('atan(1)'), '45');
  assert.equal(val('sin(π/2)', { angle: 'rad' }), '1');
  assert.equal(val('cos(pi)', { angle: 'rad' }), '-1');
  assert.equal(val('sin(pi)', { angle: 'rad' }), '0');
  assert.equal(val('asin(1)', { angle: 'rad' }), '1.5707963267949');
  assert.equal(val('log(1000)'), '3');
  assert.equal(val('ln(e)'), '1');
  assert.equal(val('e^2'), '7.3890560989306');
  assert.equal(val('5!'), '120');
  assert.equal(val('0!'), '1');
  assert.equal(val('3!^2'), '36');
  assert.equal(val('√16'), '4');
  assert.equal(val('√(9)+1'), '4');
  assert.equal(val('cbrt(27)'), '3');
  assert.equal(val('2^0.5'), '1.4142135623731');
  assert.equal(val('abs(-4)'), '4');
  assert.equal(val('ans*2', { ans: 21 }), '42');
});

test('implicit multiplication', () => {
  assert.equal(val('2π'), '6.2831853071796');
  assert.equal(val('2(3+4)'), '14');
  assert.equal(val('(1+2)(3+4)'), '21');
  assert.equal(val('3sin(30)'), '1.5');
});

test('plain-word errors', () => {
  assert.equal(err('1/0'), "Can't divide by zero.");
  assert.equal(err('(2+3'), 'Missing a closing parenthesis.');
  assert.equal(val('(2+3', { autoClose: true }), '5');
  assert.equal(err('2+3)'), 'A closing parenthesis has no opening one.');
  assert.equal(err('foo+1'), 'Unknown name “foo”.');
  assert.equal(err('2+'), 'The calculation ends too soon: a number is missing.');
  assert.equal(err(''), 'Type a calculation first.');
  assert.equal(err('2+*3'), 'Something is missing before “×”.');
  assert.equal(err('171!'), 'The result is too large.');
  assert.equal(err('2.5!'), 'Factorial needs a whole number of 0 or more.');
  assert.equal(err('sqrt(-1)'), "Can't take the square root of a negative number.");
  assert.equal(err('tan(90)'), 'tan is undefined at 90°.');
  assert.equal(err('log(0)'), 'log needs a number above zero.');
  assert.equal(err('asin(2)'), 'asin needs a value from −1 to 1.');
  assert.equal(err('1.2.3'), 'A number has two decimal points.');
  assert.equal(err('10^400'), 'The result is too large.');
  assert.equal(err('2$'), 'Reckoner can\'t calculate with “$”.');
});
