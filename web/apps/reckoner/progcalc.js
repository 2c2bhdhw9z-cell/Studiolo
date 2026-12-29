// Programmer-mode arithmetic: integers in a word size (two's complement), bases 2, 8, 10 and 16.
// BigInt throughout; every operation wraps to the word size. Pure module.
export const BASES = { hex: 16, dec: 10, oct: 8, bin: 2 };
export const NAMES = { hex: 'HEX', dec: 'DEC', oct: 'OCT', bin: 'BIN' };
export const PREFIX = { hex: '0x', dec: '', oct: '0o', bin: '0b' };
export const DIGIT_WORD = { hex: 'a hexadecimal', dec: 'a decimal', oct: 'an octal', bin: 'a binary' };
export const DIGITS = '0123456789ABCDEF';

export function wrap(v, bits, signed) {
  const m = 1n << BigInt(bits);
  let r = ((v % m) + m) % m;
  if (signed && r >= m >> 1n) r -= m;
  return r;
}
export function show(v, base, bits) {
  if (base === 'dec') return v.toString(10);
  const u = wrap(v, bits, false).toString(BASES[base]).toUpperCase();
  if (base !== 'bin') return u;
  const padded = u.padStart(Math.ceil(u.length / 4) * 4, '0');
  return padded.replace(/(.{4})(?=.)/g, '$1 ');
}

// Tokens: numbers in the base, + - * / % & | ^ ~ << >> ( ).
export function tokenize(src, base) {
  const radix = BASES[base];
  const out = [];
  let i = 0;
  const s = String(src).replace(/\s+/g, '');
  while (i < s.length) {
    const c = s[i].toUpperCase();
    const d = DIGITS.indexOf(c);
    if (d >= 0) {
      if (d >= radix) throw new Error(`“${s[i]}” is not ${DIGIT_WORD[base]} digit.`);
      let j = i;
      let v = 0n;
      while (j < s.length && DIGITS.indexOf(s[j].toUpperCase()) >= 0 && DIGITS.indexOf(s[j].toUpperCase()) < radix) {
        v = v * BigInt(radix) + BigInt(DIGITS.indexOf(s[j].toUpperCase()));
        j++;
      }
      out.push({ t: 'n', v });
      i = j;
      continue;
    }
    const two = s.slice(i, i + 2);
    if (two === '<<' || two === '>>') { out.push({ t: two }); i += 2; continue; }
    if ('+-*/%&|^~()'.includes(c)) { out.push({ t: c }); i++; continue; }
    throw new Error(`“${s[i]}” cannot be used in Programmer mode.`);
  }
  return out;
}

// C-like precedence: unary - ~ ; * / % ; + - ; << >> ; & ; ^ ; |
export function evaluateInt(src, { base = 'dec', bits = 32, signed = true } = {}) {
  try {
    const k = tokenize(src, base);
    if (!k.length) return { ok: false, error: 'Type a number first.' };
    let i = 0;
    const W = (v) => wrap(v, bits, signed);
    const peek = (...ts) => k[i] && ts.includes(k[i].t);
    const bin = (next, ops, fn) => () => {
      let l = next();
      while (peek(...ops)) { const op = k[i++].t; l = W(fn(op, l, next())); }
      return l;
    };
    const unary = () => {
      if (peek('-')) { i++; return W(-unary()); }
      if (peek('~')) { i++; return W(~unary()); }
      if (peek('+')) { i++; return unary(); }
      const t = k[i++];
      if (!t) throw new Error('The calculation ends too soon: a number is missing.');
      if (t.t === 'n') return W(t.v);
      if (t.t === '(') {
        const v = or();
        if (!peek(')')) throw new Error('Missing a closing parenthesis.');
        i++;
        return v;
      }
      throw new Error(`Something is missing before “${t.t}”.`);
    };
    const mul = bin(unary, ['*', '/', '%'], (op, a, b) => {
      if (op !== '*' && b === 0n) throw new Error("Can't divide by zero.");
      return op === '*' ? a * b : op === '/' ? a / b : a % b;
    });
    const add = bin(mul, ['+', '-'], (op, a, b) => (op === '+' ? a + b : a - b));
    const shift = bin(add, ['<<', '>>'], (op, a, b) => {
      if (b < 0n) throw new Error('A shift needs a count of 0 or more.');
      const n = b > BigInt(bits) ? BigInt(bits) : b;
      return op === '<<' ? a << n : a >> n; // a is already in range: >> is arithmetic when signed, logical when unsigned
    });
    const and = bin(shift, ['&'], (op, a, b) => a & b);
    const xor = bin(and, ['^'], (op, a, b) => a ^ b);
    const or = bin(xor, ['|'], (op, a, b) => a | b);
    const v = or();
    if (i < k.length) throw new Error(k[i].t === ')' ? 'A closing parenthesis has no opening one.' : `Something is missing before “${k[i].t}”.`);
    return { ok: true, value: v };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}
