// Reckoner's evaluator: a tokenizer and a recursive-descent parser (no eval). Pure module.
//
// Precedence, lowest first: + −, then × ÷ (and implicit multiplication: 2π, 2(3+4)), then unary
// minus, then ^ (right-associative, so 2^3^2 = 512 and −2^2 = −4), then postfix ! and %.
// Percent: "50%" is 0.5; "a + b%" and "a − b%" add or take b percent of a (200 + 10% = 220);
// "a × b%" is a × b / 100.
// Results are rounded to 14 significant digits, so 0.1 + 0.2 shows 0.3.
export class CalcError extends Error {}

const SYMBOLS = { '+': '+', '-': '-', '−': '-', '–': '-', '*': '*', '×': '*', '·': '*', x: null, '/': '/', '÷': '/', '^': '^', '%': '%', '!': '!', '(': '(', ')': ')', '√': '√', ',': ',' };
const FUNCS = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'log', 'ln', 'sqrt', 'cbrt', 'abs', 'exp'];
const SHOW = { '*': '×', '/': '÷', '-': '−' };

export function tokenize(src) {
  const s = String(src ?? '');
  const out = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(s.slice(i));
    if (num) {
      i += num[0].length;
      if (s[i] === '.') throw new CalcError('A number has two decimal points.');
      out.push({ t: 'num', v: Number(num[0]) });
      continue;
    }
    const id = /^(π|[a-z]+)/i.exec(s.slice(i));
    if (id) {
      out.push({ t: 'id', v: id[0] });
      i += id[0].length;
      continue;
    }
    const op = SYMBOLS[c];
    if (!op) throw new CalcError(`Reckoner can't calculate with “${c}”.`);
    out.push({ t: op });
    i++;
  }
  return out;
}

const RAD = Math.PI / 180;
const snap = (v) => (Math.abs(v) < 1e-12 ? 0 : v);

function factorial(n) {
  if (Math.abs(n - Math.round(n)) < 1e-9) n = Math.round(n);
  if (!Number.isInteger(n) || n < 0) throw new CalcError('Factorial needs a whole number of 0 or more.');
  if (n > 170) throw new CalcError('The result is too large.');
  let r = 1;
  for (let k = 2; k <= n; k++) r *= k;
  return r;
}

function trig(name, x, angle) {
  if (angle === 'deg') {
    const r = ((x % 360) + 360) % 360;
    const exact = {
      sin: { 0: 0, 30: 0.5, 90: 1, 150: 0.5, 180: 0, 210: -0.5, 270: -1, 330: -0.5 },
      cos: { 0: 1, 60: 0.5, 90: 0, 120: -0.5, 180: -1, 240: -0.5, 270: 0, 300: 0.5 },
      tan: { 0: 0, 45: 1, 135: -1, 180: 0, 225: 1, 315: -1 },
    }[name];
    if (name === 'tan' && (r === 90 || r === 270)) throw new CalcError(`tan is undefined at ${x}°.`);
    if (r in exact) return exact[r];
    return snap(Math[name](x * RAD));
  }
  if (name === 'tan' && Math.abs(Math.cos(x)) < 1e-15) throw new CalcError('tan is undefined there.');
  return snap(Math[name](x));
}

function apply(name, x, angle) {
  switch (name) {
    case 'sin': case 'cos': case 'tan': return trig(name, x, angle);
    case 'asin': case 'acos':
      if (x < -1 || x > 1) throw new CalcError(`${name} needs a value from −1 to 1.`);
      return Math[name](x) / (angle === 'deg' ? RAD : 1);
    case 'atan': return Math.atan(x) / (angle === 'deg' ? RAD : 1);
    case 'log': case 'ln':
      if (x <= 0) throw new CalcError(`${name} needs a number above zero.`);
      return name === 'log' ? Math.log10(x) : Math.log(x);
    case 'sqrt':
      if (x < 0) throw new CalcError("Can't take the square root of a negative number.");
      return Math.sqrt(x);
    case 'cbrt': return Math.cbrt(x);
    case 'abs': return Math.abs(x);
    case 'exp': return Math.exp(x);
    default: throw new CalcError(`Unknown name “${name}”.`);
  }
}

class Parser {
  constructor(tokens, opts) {
    this.k = tokens;
    this.i = 0;
    this.angle = opts.angle === 'rad' ? 'rad' : 'deg';
    this.ans = Number(opts.ans) || 0;
  }
  peek(t) { return this.k[this.i] && this.k[this.i].t === t; }
  next() { return this.k[this.i++]; }
  startsOperand() {
    const t = this.k[this.i];
    return t && (t.t === 'num' || t.t === 'id' || t.t === '(' || t.t === '√');
  }
  expr() {
    let left = this.term().v;
    while (this.peek('+') || this.peek('-')) {
      const op = this.next().t;
      const right = this.term();
      const amount = right.pct !== null ? (left * right.pct) / 100 : right.v;
      left = op === '+' ? left + amount : left - amount;
    }
    return left;
  }
  term() {
    let r = this.unary();
    let count = 1;
    for (;;) {
      if (this.peek('*') || this.peek('/')) {
        const op = this.next().t;
        const b = this.unary().v;
        if (op === '/' && b === 0) throw new CalcError("Can't divide by zero.");
        r = { v: op === '*' ? r.v * b : r.v / b, pct: null };
      } else if (this.startsOperand()) {
        if (this.k[this.i - 1].t === 'num' && this.k[this.i].t === 'num') throw new CalcError('Two numbers in a row: put an operator between them.');
        r = { v: r.v * this.unary().v, pct: null };
      } else break;
      count++;
    }
    return count === 1 ? r : { v: r.v, pct: null };
  }
  unary() {
    if (this.peek('-')) {
      this.next();
      const r = this.unary();
      return { v: -r.v, pct: r.pct === null ? null : -r.pct };
    }
    if (this.peek('+')) {
      this.next();
      return this.unary();
    }
    return this.power();
  }
  power() {
    const base = this.postfix();
    if (!this.peek('^')) return base;
    this.next();
    const e = this.unary().v;
    if (base.v === 0 && e < 0) throw new CalcError("Can't divide by zero.");
    const v = Math.pow(base.v, e);
    if (Number.isNaN(v)) throw new CalcError('That power has no real result.');
    return { v, pct: null };
  }
  postfix() {
    let v = this.primary();
    let pct = null;
    for (;;) {
      if (this.peek('!')) { this.next(); v = factorial(v); pct = null; }
      else if (this.peek('%')) { this.next(); pct = v; v /= 100; }
      else break;
    }
    return { v, pct };
  }
  operand() {
    // The argument of √ or of a function written without parentheses (√9, sin 30).
    return this.peek('(') ? this.primary() : this.postfix().v;
  }
  primary() {
    const t = this.next();
    if (!t) throw new CalcError(this.k.length ? 'The calculation ends too soon: a number is missing.' : 'Type a calculation first.');
    if (t.t === 'num') return t.v;
    if (t.t === '(') {
      if (this.peek(')')) throw new CalcError('The parentheses are empty.');
      const v = this.expr();
      if (!this.peek(')')) throw new CalcError('Missing a closing parenthesis.');
      this.next();
      return v;
    }
    if (t.t === '√') return apply('sqrt', this.operand(), this.angle);
    if (t.t === 'id') {
      const name = t.v.toLowerCase();
      if (name === 'pi' || name === 'π') return Math.PI;
      if (name === 'e') return Math.E;
      if (name === 'ans') return this.ans;
      if (FUNCS.includes(name)) {
        if (!this.k[this.i]) throw new CalcError(`${name} needs a number after it.`);
        return apply(name, this.operand(), this.angle);
      }
      throw new CalcError(`Unknown name “${t.v}”.`);
    }
    if (t.t === ')') throw new CalcError('A closing parenthesis has no opening one.');
    if (t.t === ',') throw new CalcError('Use a point for decimals, not a comma.');
    throw new CalcError(`Something is missing before “${SHOW[t.t] || t.t}”.`);
  }
}

// evaluate('(2+3)*4') -> { ok: true, value: 20, text: '20' } | { ok: false, error }
export function evaluate(expr, { angle = 'deg', ans = 0, autoClose = false } = {}) {
  try {
    const tokens = tokenize(expr);
    if (autoClose) {
      let depth = 0;
      for (const t of tokens) depth += t.t === '(' ? 1 : t.t === ')' ? -1 : 0;
      while (depth-- > 0) tokens.push({ t: ')' });
    }
    const p = new Parser(tokens, { angle, ans });
    const value = p.expr();
    if (p.i < tokens.length) {
      const t = tokens[p.i];
      throw new CalcError(t.t === ')' ? 'A closing parenthesis has no opening one.' : `Something is missing before “${SHOW[t.t] || t.v || t.t}”.`);
    }
    if (!Number.isFinite(value)) throw new CalcError('The result is too large.');
    return { ok: true, value, text: formatNumber(value) };
  } catch (e) {
    if (e instanceof CalcError) return { ok: false, error: e.message };
    throw e;
  }
}

// 14 significant digits; exponent form below 1e-6 and from 1e15.
export function formatNumber(n) {
  if (!Number.isFinite(n)) return String(n);
  const r = Number(n.toPrecision(14));
  if (r === 0) return '0';
  const a = Math.abs(r);
  if (a >= 1e15 || a < 1e-6) return r.toExponential();
  return String(r);
}

// "2*3-1" -> "2×3−1" for display.
export const pretty = (s) => String(s).replace(/\*/g, '×').replace(/\//g, '÷').replace(/(^|[^e])-/gi, '$1−');
