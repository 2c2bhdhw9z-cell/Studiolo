// Abacus formula engine: cell addresses, parsing, evaluation, reference rewriting and CSV.
// Pure JavaScript with no DOM, so it runs in the browser and under `node --test`.
//
//   const calc = computeWorkbook(workbook);       // lazy, memoised for this version of the workbook
//   calc.value(sheetIndex, 'B3')                  // number | string | boolean | CellError | null
//   shiftFormula('=A1+$B$1', 1, 0)                // '=A2+$B$1'   (copy, paste, fill)
//   adjustFormula('=SUM(A1:A5)', { formulaSheet, targetSheet, axis: 'row', at: 2, count: 1 })  // insert / delete
//
// A workbook is { sheets: [{ name, cells: { B3: { v: '=A1*2', fmt, b, i, color, fill, align } } }] }.

export class CellError {
  constructor(code) {
    this.code = code;
  }
  toString() {
    return this.code;
  }
}
export const ERR = {
  DIV0: '#DIV/0!',
  REF: '#REF!',
  NAME: '#NAME?',
  VALUE: '#VALUE!',
  CYCLE: '#CYCLE!',
  NA: '#N/A',
  NUM: '#NUM!',
  ERROR: '#ERROR!',
};
const fail = (code) => new CellError(code);
export const isError = (v) => v instanceof CellError;

// ---------- addresses ----------
export function colName(i) {
  let s = '';
  let n = i + 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}
export function colIndex(name) {
  let n = 0;
  for (const ch of name.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}
export const cellId = (c, r) => colName(c) + (r + 1);
export function parseCellId(id) {
  const m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(String(id).trim());
  if (!m || Number(m[2]) < 1) return null;
  return { c: colIndex(m[1]), r: Number(m[2]) - 1 };
}
export function parseRangeId(s) {
  const [a, b] = String(s).split(':');
  const p = parseCellId(a);
  const q = b === undefined ? p : parseCellId(b);
  if (!p || !q) return null;
  return { c1: Math.min(p.c, q.c), r1: Math.min(p.r, q.r), c2: Math.max(p.c, q.c), r2: Math.max(p.r, q.r) };
}
export const rangeId = ({ c1, r1, c2, r2 }) => (c1 === c2 && r1 === r2 ? cellId(c1, r1) : `${cellId(c1, r1)}:${cellId(c2, r2)}`);

// ---------- literals ----------
export function parseNumberStrict(s) {
  if (typeof s !== 'string') return null;
  let t = s.trim();
  if (!t) return null;
  let neg = false;
  if (t[0] === '-' || t[0] === '+') {
    neg = t[0] === '-';
    t = t.slice(1);
  }
  t = t.replace(/^[$€£¥]/, '');
  let pct = false;
  if (t.endsWith('%')) {
    pct = true;
    t = t.slice(0, -1);
  }
  if (!/^(\d{1,3}(,\d{3})+|\d+)?(\.\d*)?([eE][-+]?\d+)?$/.test(t) || !/\d/.test(t.replace(/[eE].*$/, ''))) return null;
  let n = Number(t.replace(/,/g, ''));
  if (!Number.isFinite(n)) return null;
  if (pct) n /= 100;
  return neg ? -n : n;
}

const DAY_MS = 86400000;
const EPOCH = Date.UTC(1899, 11, 30);
export const dateSerial = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - EPOCH) / DAY_MS);
export function serialToDate(serial) {
  const ms = EPOCH + Math.floor(serial) * DAY_MS;
  const d = new Date(ms);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}
const ISO_DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;

// The value of something typed into a cell that is not a formula.
export function parseInput(raw) {
  if (raw === null || raw === undefined) return null;
  const s = String(raw);
  const t = s.trim();
  if (t === '') return null;
  if (/^(true|false)$/i.test(t)) return t.toUpperCase() === 'TRUE';
  const n = parseNumberStrict(t);
  if (n !== null) return n;
  const iso = ISO_DATE.exec(t);
  if (iso) {
    const [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) return dateSerial(y, m, d);
  }
  return s;
}
// The number format a typed value suggests (used when the cell has no format yet).
export function inferFormat(raw) {
  const t = String(raw ?? '').trim();
  if (t.startsWith('=')) return null;
  if (ISO_DATE.test(t) && typeof parseInput(t) === 'number') return 'date';
  if (/%$/.test(t) && parseNumberStrict(t) !== null) return 'percent';
  if (/^[-+]?[$€£¥]/.test(t) && parseNumberStrict(t) !== null) return 'currency';
  return null;
}

// ---------- tokenizer ----------
const SHEET_PREFIX = String.raw`(?:'((?:[^']|'')+)'|([A-Za-z_][A-Za-z0-9_.]*))!`;
const CELL = String.raw`(\$?)([A-Za-z]{1,3})(\$?)(\d+)`;
const REF_RE = new RegExp(`^(?:${SHEET_PREFIX})?${CELL}(?::${CELL})?(?![A-Za-z0-9_(!])`);
const ERR_RE = /^#(REF!|DIV\/0!|NAME\?|VALUE!|N\/A|NUM!|CYCLE!|ERROR!)/;

export function tokenize(src) {
  const toks = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    const rest = src.slice(i);
    let m;
    if ((m = /^(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?/.exec(rest))) {
      toks.push({ type: 'num', value: Number(m[0]), start: i, end: i + m[0].length });
      i += m[0].length;
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      let s = '';
      for (;;) {
        if (j >= src.length) throw fail(ERR.ERROR);
        if (src[j] === '"') {
          if (src[j + 1] === '"') {
            s += '"';
            j += 2;
            continue;
          }
          break;
        }
        s += src[j++];
      }
      toks.push({ type: 'str', value: s, start: i, end: j + 1 });
      i = j + 1;
      continue;
    }
    if ((m = ERR_RE.exec(rest))) {
      toks.push({ type: 'err', value: m[0], start: i, end: i + m[0].length });
      i += m[0].length;
      continue;
    }
    if ((m = REF_RE.exec(rest)) && Number(m[6]) >= 1 && (m[10] === undefined || Number(m[10]) >= 1)) {
      const sheet = m[1] !== undefined ? m[1].replace(/''/g, "'") : m[2];
      const prefixLen = m[1] !== undefined ? m[1].length + 3 : m[2] !== undefined ? m[2].length + 1 : 0;
      const a = { ac: !!m[3], c: colIndex(m[4]), ar: !!m[5], r: Number(m[6]) - 1 };
      const b = m[8] !== undefined ? { ac: !!m[7], c: colIndex(m[8]), ar: !!m[9], r: Number(m[10]) - 1 } : null;
      toks.push({ type: b ? 'range' : 'ref', sheet, prefix: rest.slice(0, prefixLen), a, b, start: i, end: i + m[0].length });
      i += m[0].length;
      continue;
    }
    if ((m = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(rest))) {
      const word = m[0];
      let j = i + word.length;
      while (j < src.length && /\s/.test(src[j])) j++;
      const up = word.toUpperCase();
      if (src[j] === '(') toks.push({ type: 'func', value: up, start: i, end: i + word.length });
      else if (up === 'TRUE' || up === 'FALSE') toks.push({ type: 'bool', value: up === 'TRUE', start: i, end: i + word.length });
      else toks.push({ type: 'name', value: word, start: i, end: i + word.length });
      i += word.length;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '<>') {
      toks.push({ type: 'op', value: two, start: i, end: i + 2 });
      i += 2;
      continue;
    }
    if ('+-*/^&=<>(),;%:'.includes(ch)) {
      toks.push({ type: 'op', value: ch === ';' ? ',' : ch, start: i, end: i + 1 });
      i++;
      continue;
    }
    throw fail(ERR.ERROR);
  }
  return toks;
}

// ---------- parser ----------
const parseCache = new Map();
export function parseFormula(raw) {
  const src = String(raw).replace(/^=/, '');
  if (parseCache.has(src)) return parseCache.get(src);
  let ast;
  try {
    ast = new Parser(tokenize(src)).parse();
  } catch (e) {
    ast = { t: 'err', v: e instanceof CellError ? e.code : ERR.ERROR };
  }
  if (parseCache.size > 5000) parseCache.clear();
  parseCache.set(src, ast);
  return ast;
}

class Parser {
  constructor(toks) {
    this.toks = toks;
    this.i = 0;
  }
  peek() {
    return this.toks[this.i];
  }
  isOp(v) {
    const t = this.peek();
    return t && t.type === 'op' && t.value === v;
  }
  next() {
    return this.toks[this.i++];
  }
  expect(v) {
    if (!this.isOp(v)) throw fail(ERR.ERROR);
    this.i++;
  }
  parse() {
    if (!this.toks.length) throw fail(ERR.ERROR);
    const e = this.comparison();
    if (this.i < this.toks.length) throw fail(ERR.ERROR);
    return e;
  }
  comparison() {
    let a = this.concat();
    while (['=', '<>', '<', '>', '<=', '>='].some((o) => this.isOp(o))) {
      const op = this.next().value;
      a = { t: 'bin', op, a, b: this.concat() };
    }
    return a;
  }
  concat() {
    let a = this.additive();
    while (this.isOp('&')) {
      this.next();
      a = { t: 'bin', op: '&', a, b: this.additive() };
    }
    return a;
  }
  additive() {
    let a = this.mult();
    while (this.isOp('+') || this.isOp('-')) {
      const op = this.next().value;
      a = { t: 'bin', op, a, b: this.mult() };
    }
    return a;
  }
  mult() {
    let a = this.power();
    while (this.isOp('*') || this.isOp('/')) {
      const op = this.next().value;
      a = { t: 'bin', op, a, b: this.power() };
    }
    return a;
  }
  power() {
    let a = this.unary();
    while (this.isOp('^')) {
      this.next();
      a = { t: 'bin', op: '^', a, b: this.unary() };
    }
    return a;
  }
  unary() {
    if (this.isOp('-')) {
      this.next();
      return { t: 'neg', a: this.unary() };
    }
    if (this.isOp('+')) {
      this.next();
      return this.unary();
    }
    let a = this.primary();
    while (this.isOp('%')) {
      this.next();
      a = { t: 'pct', a };
    }
    return a;
  }
  primary() {
    const t = this.next();
    if (!t) throw fail(ERR.ERROR);
    switch (t.type) {
      case 'num':
        return { t: 'num', v: t.value };
      case 'str':
        return { t: 'str', v: t.value };
      case 'bool':
        return { t: 'bool', v: t.value };
      case 'err':
        return { t: 'err', v: t.value };
      case 'name':
        return { t: 'err', v: ERR.NAME };
      case 'ref':
        return { t: 'range', sheet: t.sheet, c1: t.a.c, r1: t.a.r, c2: t.a.c, r2: t.a.r };
      case 'range':
        return {
          t: 'range',
          sheet: t.sheet,
          c1: Math.min(t.a.c, t.b.c),
          r1: Math.min(t.a.r, t.b.r),
          c2: Math.max(t.a.c, t.b.c),
          r2: Math.max(t.a.r, t.b.r),
        };
      case 'func': {
        this.expect('(');
        const args = [];
        if (!this.isOp(')')) {
          for (;;) {
            if (this.isOp(',') || this.isOp(')')) args.push({ t: 'empty' });
            else args.push(this.comparison());
            if (this.isOp(',')) {
              this.next();
              continue;
            }
            break;
          }
        }
        this.expect(')');
        return { t: 'fn', name: t.value, args };
      }
      case 'op':
        if (t.value === '(') {
          const e = this.comparison();
          this.expect(')');
          return e;
        }
        throw fail(ERR.ERROR);
      default:
        throw fail(ERR.ERROR);
    }
  }
}

// ---------- coercion ----------
const isRange = (v) => v !== null && typeof v === 'object' && v.kind === 'range';
function scalar(v) {
  if (isRange(v)) {
    if (v.rows.length === 1 && v.rows[0].length === 1) v = v.rows[0][0];
    else throw fail(ERR.VALUE);
  }
  if (isError(v)) throw v;
  return v;
}
export function numText(n) {
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return String(n);
  return String(Number(n.toPrecision(15)));
}
function num(v) {
  v = scalar(v);
  if (v === null) return 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = parseNumberStrict(v);
  if (n === null) throw fail(ERR.VALUE);
  return n;
}
function text(v) {
  v = scalar(v);
  if (v === null) return '';
  if (typeof v === 'number') return numText(v);
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return v;
}
function bool(v) {
  v = scalar(v);
  if (v === null) return false;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  const u = v.toUpperCase();
  if (u === 'TRUE') return true;
  if (u === 'FALSE') return false;
  throw fail(ERR.VALUE);
}
const rank = (v) => (typeof v === 'number' ? 0 : typeof v === 'string' ? 1 : 2);
const round15 = (n) => Number(n.toPrecision(15));
export function compare(a, b) {
  if (a === null) a = typeof b === 'string' ? '' : typeof b === 'boolean' ? false : 0;
  if (b === null) b = typeof a === 'string' ? '' : typeof a === 'boolean' ? false : 0;
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra < rb ? -1 : 1;
  if (ra === 1) {
    const x = a.toLowerCase();
    const y = b.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  }
  if (ra === 2) return a === b ? 0 : a ? 1 : -1;
  const x = round15(a);
  const y = round15(b);
  return x < y ? -1 : x > y ? 1 : 0;
}
function finite(n) {
  if (!Number.isFinite(n)) throw fail(ERR.NUM);
  return n;
}
function* each(args) {
  for (const a of args) {
    if (isRange(a)) {
      for (const row of a.rows) for (const v of row) yield { v, ref: true };
    } else yield { v: a, ref: false };
  }
}
function numbers(args) {
  const out = [];
  for (const { v, ref } of each(args)) {
    if (isError(v)) throw v;
    if (ref) {
      if (typeof v === 'number') out.push(v);
    } else if (v !== null) out.push(num(v));
  }
  return out;
}
function wildcard(pattern) {
  let re = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === '~' && (pattern[i + 1] === '*' || pattern[i + 1] === '?')) re += '\\' + pattern[++i];
    else if (ch === '*') re += '[\\s\\S]*';
    else if (ch === '?') re += '[\\s\\S]';
    else re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`, 'i');
}
const testOp = (op, c) => (op === '=' ? c === 0 : op === '<>' ? c !== 0 : op === '<' ? c < 0 : op === '>' ? c > 0 : op === '<=' ? c <= 0 : c >= 0);
function criterion(c) {
  c = scalar(c);
  if (typeof c === 'number') return (v) => typeof v === 'number' && compare(v, c) === 0;
  if (typeof c === 'boolean') return (v) => v === c;
  const s = c === null ? '' : String(c);
  const m = /^(<=|>=|<>|<|>|=)?([\s\S]*)$/.exec(s);
  const op = m[1] || '=';
  const rhs = m[2];
  const n = parseNumberStrict(rhs);
  if (n !== null) {
    return (v) => {
      if (typeof v === 'string') v = parseNumberStrict(v);
      if (typeof v !== 'number') return op === '<>';
      return testOp(op, compare(v, n));
    };
  }
  if (rhs === '') {
    if (op === '=') return (v) => v === null || v === '';
    if (op === '<>') return (v) => v !== null && v !== '';
  }
  const up = rhs.toUpperCase();
  if (up === 'TRUE' || up === 'FALSE') {
    const b = up === 'TRUE';
    return (v) => testOp(op, typeof v === 'boolean' ? compare(v, b) : 1);
  }
  if (op === '=' || op === '<>') {
    const re = wildcard(rhs);
    return (v) => {
      const hit = typeof v === 'string' && re.test(v);
      return op === '=' ? hit : !hit;
    };
  }
  return (v) => typeof v === 'string' && testOp(op, compare(v, rhs));
}
function cellsOf(r) {
  if (!isRange(r)) throw fail(ERR.VALUE);
  return r.rows;
}
function roundTo(x, d) {
  const f = 10 ** d;
  const y = Math.abs(x) * f;
  const r = Math.round(Number(y.toPrecision(15)));
  return (Math.sign(x) * r) / f;
}
function lookupLine(range) {
  const rows = cellsOf(range);
  if (rows.length === 1) return rows[0];
  if (rows[0].length === 1) return rows.map((r) => r[0]);
  throw fail(ERR.NA);
}
function approxIndex(line, value, descending) {
  let found = -1;
  for (let i = 0; i < line.length; i++) {
    const v = line[i];
    if (v === null || rank(v) !== rank(value)) continue;
    const c = compare(v, value);
    if (c === 0) return i;
    if (descending ? c > 0 : c < 0) found = i;
    else break;
  }
  return found;
}

// ---------- functions ----------
const FUNCTIONS = {
  SUM: (a) => numbers(a).reduce((s, n) => s + n, 0),
  AVERAGE: (a) => {
    const n = numbers(a);
    if (!n.length) throw fail(ERR.DIV0);
    return n.reduce((s, x) => s + x, 0) / n.length;
  },
  MIN: (a) => {
    const n = numbers(a);
    return n.length ? Math.min(...n) : 0;
  },
  MAX: (a) => {
    const n = numbers(a);
    return n.length ? Math.max(...n) : 0;
  },
  COUNT: (a) => {
    let k = 0;
    for (const { v, ref } of each(a)) {
      if (typeof v === 'number') k++;
      else if (!ref && (typeof v === 'boolean' || (typeof v === 'string' && parseNumberStrict(v) !== null))) k++;
    }
    return k;
  },
  COUNTA: (a) => {
    let k = 0;
    for (const { v } of each(a)) if (v !== null) k++;
    return k;
  },
  AND: (a) => logical(a, (vals) => vals.every(Boolean)),
  OR: (a) => logical(a, (vals) => vals.some(Boolean)),
  NOT: (a) => {
    arity(a, 1, 1);
    return !bool(a[0]);
  },
  ROUND: (a) => {
    arity(a, 1, 2);
    return roundTo(num(a[0]), Math.trunc(a.length > 1 ? num(a[1]) : 0));
  },
  ABS: (a) => {
    arity(a, 1, 1);
    return Math.abs(num(a[0]));
  },
  SQRT: (a) => {
    arity(a, 1, 1);
    const n = num(a[0]);
    if (n < 0) throw fail(ERR.NUM);
    return Math.sqrt(n);
  },
  POWER: (a) => {
    arity(a, 2, 2);
    return power(num(a[0]), num(a[1]));
  },
  MOD: (a) => {
    arity(a, 2, 2);
    const x = num(a[0]);
    const y = num(a[1]);
    if (y === 0) throw fail(ERR.DIV0);
    return round15(x - y * Math.floor(x / y));
  },
  INT: (a) => {
    arity(a, 1, 1);
    return Math.floor(num(a[0]));
  },
  LEN: (a) => {
    arity(a, 1, 1);
    return text(a[0]).length;
  },
  UPPER: (a) => {
    arity(a, 1, 1);
    return text(a[0]).toUpperCase();
  },
  LOWER: (a) => {
    arity(a, 1, 1);
    return text(a[0]).toLowerCase();
  },
  TRIM: (a) => {
    arity(a, 1, 1);
    return text(a[0]).replace(/ +/g, ' ').trim();
  },
  LEFT: (a) => {
    arity(a, 1, 2);
    const n = a.length > 1 ? num(a[1]) : 1;
    if (n < 0) throw fail(ERR.VALUE);
    return text(a[0]).slice(0, Math.trunc(n));
  },
  RIGHT: (a) => {
    arity(a, 1, 2);
    const n = Math.trunc(a.length > 1 ? num(a[1]) : 1);
    if (n < 0) throw fail(ERR.VALUE);
    const s = text(a[0]);
    return n === 0 ? '' : s.slice(-n);
  },
  MID: (a) => {
    arity(a, 3, 3);
    const s = text(a[0]);
    const start = Math.trunc(num(a[1]));
    const n = Math.trunc(num(a[2]));
    if (start < 1 || n < 0) throw fail(ERR.VALUE);
    return s.substr(start - 1, n);
  },
  CONCAT: (a) => {
    let s = '';
    for (const { v } of each(a)) {
      if (isError(v)) throw v;
      s += text(v);
    }
    return s;
  },
  TODAY: (a, ctx) => {
    arity(a, 0, 0);
    const d = ctx.now;
    return dateSerial(d.getFullYear(), d.getMonth() + 1, d.getDate());
  },
  NOW: (a, ctx) => {
    arity(a, 0, 0);
    const d = ctx.now;
    return dateSerial(d.getFullYear(), d.getMonth() + 1, d.getDate()) + (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()) / 86400;
  },
  DATE: (a) => {
    arity(a, 3, 3);
    let y = Math.trunc(num(a[0]));
    if (y >= 0 && y < 1900) y += 1900;
    if (y < 0 || y > 9999) throw fail(ERR.NUM);
    return dateSerial(y, Math.trunc(num(a[1])), Math.trunc(num(a[2])));
  },
  SUMIF: (a) => {
    arity(a, 2, 3);
    const rows = cellsOf(a[0]);
    const test = criterion(a[1]);
    const sums = a.length > 2 ? cellsOf(a[2]) : rows;
    let s = 0;
    rows.forEach((row, i) =>
      row.forEach((v, j) => {
        if (test(v)) {
          const x = sums[i]?.[j];
          if (isError(x)) throw x;
          if (typeof x === 'number') s += x;
        }
      }),
    );
    return s;
  },
  COUNTIF: (a) => {
    arity(a, 2, 2);
    const test = criterion(a[1]);
    let k = 0;
    for (const row of cellsOf(a[0])) for (const v of row) if (test(v)) k++;
    return k;
  },
  AVERAGEIF: (a) => {
    arity(a, 2, 3);
    const rows = cellsOf(a[0]);
    const test = criterion(a[1]);
    const vals = a.length > 2 ? cellsOf(a[2]) : rows;
    let s = 0;
    let k = 0;
    rows.forEach((row, i) =>
      row.forEach((v, j) => {
        if (test(v)) {
          const x = vals[i]?.[j];
          if (isError(x)) throw x;
          if (typeof x === 'number') {
            s += x;
            k++;
          }
        }
      }),
    );
    if (!k) throw fail(ERR.DIV0);
    return s / k;
  },
  VLOOKUP: (a) => {
    arity(a, 3, 4);
    const value = scalar(a[0]);
    const rows = cellsOf(a[1]);
    const col = Math.trunc(num(a[2]));
    const approx = a.length > 3 ? bool(a[3]) : true;
    if (col < 1) throw fail(ERR.VALUE);
    if (col > rows[0].length) throw fail(ERR.REF);
    const first = rows.map((r) => r[0]);
    let i;
    if (approx) i = approxIndex(first, value, false);
    else if (typeof value === 'string') {
      const re = wildcard(value);
      i = first.findIndex((v) => typeof v === 'string' && re.test(v));
    } else i = first.findIndex((v) => v !== null && compare(v, value) === 0 && rank(v) === rank(value));
    if (i < 0) throw fail(ERR.NA);
    return rows[i][col - 1];
  },
  INDEX: (a) => {
    arity(a, 2, 3);
    const rows = cellsOf(a[0]);
    let r = Math.trunc(num(a[1]));
    let c = a.length > 2 ? Math.trunc(num(a[2])) : 1;
    if (a.length === 2 && rows.length === 1) {
      c = r;
      r = 1;
    }
    if (r < 1 || c < 1) throw fail(ERR.VALUE);
    if (r > rows.length || c > rows[0].length) throw fail(ERR.REF);
    return rows[r - 1][c - 1];
  },
  MATCH: (a) => {
    arity(a, 2, 3);
    const value = scalar(a[0]);
    const line = lookupLine(a[1]);
    const type = a.length > 2 ? Math.sign(num(a[2])) : 1;
    let i;
    if (type === 0) {
      if (typeof value === 'string') {
        const re = wildcard(value);
        i = line.findIndex((v) => typeof v === 'string' && re.test(v));
      } else i = line.findIndex((v) => v !== null && rank(v) === rank(value) && compare(v, value) === 0);
    } else i = approxIndex(line, value, type < 0);
    if (i < 0) throw fail(ERR.NA);
    return i + 1;
  },
};
FUNCTIONS.CONCATENATE = FUNCTIONS.CONCAT;
export const FUNCTION_NAMES = [...Object.keys(FUNCTIONS), 'IF', 'IFERROR'].sort();

function arity(a, min, max) {
  if (a.length < min || a.length > max) throw fail(ERR.VALUE);
}
function logical(args, fn) {
  const vals = [];
  for (const { v, ref } of each(args)) {
    if (isError(v)) throw v;
    if (ref) {
      if (typeof v === 'boolean' || typeof v === 'number') vals.push(typeof v === 'number' ? v !== 0 : v);
    } else if (v !== null) vals.push(bool(v));
  }
  if (!vals.length) throw fail(ERR.VALUE);
  return fn(vals);
}
function power(x, y) {
  if (x === 0 && y < 0) throw fail(ERR.DIV0);
  const r = Math.pow(x, y);
  if (Number.isNaN(r)) throw fail(ERR.NUM);
  return finite(r);
}

// ---------- evaluation ----------
function evaluate(node, ctx) {
  switch (node.t) {
    case 'num':
    case 'str':
    case 'bool':
      return node.v;
    case 'empty':
      return null;
    case 'err':
      throw fail(node.v);
    case 'range':
      return ctx.range(node);
    case 'neg':
      return -num(evaluate(node.a, ctx));
    case 'pct':
      return num(evaluate(node.a, ctx)) / 100;
    case 'bin': {
      const a = evaluate(node.a, ctx);
      const b = evaluate(node.b, ctx);
      switch (node.op) {
        case '+':
          return finite(num(a) + num(b));
        case '-':
          return finite(num(a) - num(b));
        case '*':
          return finite(num(a) * num(b));
        case '/': {
          const x = num(a);
          const y = num(b);
          if (y === 0) throw fail(ERR.DIV0);
          return finite(x / y);
        }
        case '^':
          return power(num(a), num(b));
        case '&':
          return text(a) + text(b);
        default:
          return testOp(node.op, compare(scalar(a), scalar(b)));
      }
    }
    case 'fn': {
      if (node.name === 'IF') {
        if (node.args.length < 2 || node.args.length > 3) throw fail(ERR.VALUE);
        const cond = bool(evaluate(node.args[0], ctx));
        if (cond) return evaluate(node.args[1], ctx);
        return node.args.length > 2 ? evaluate(node.args[2], ctx) : false;
      }
      if (node.name === 'IFERROR') {
        if (node.args.length !== 2) throw fail(ERR.VALUE);
        try {
          const v = evaluate(node.args[0], ctx);
          if (isRange(v) && v.rows.length === 1 && v.rows[0].length === 1 && isError(v.rows[0][0])) throw v.rows[0][0];
          return v;
        } catch (e) {
          if (!isError(e)) throw e;
          return evaluate(node.args[1], ctx);
        }
      }
      const fn = FUNCTIONS[node.name];
      if (!fn) throw fail(ERR.NAME);
      return fn(
        node.args.map((n) => evaluate(n, ctx)),
        ctx,
      );
    }
    default:
      throw fail(ERR.ERROR);
  }
}

// Evaluates a workbook lazily. Every call to computeWorkbook gives a fresh, consistent snapshot.
export function computeWorkbook(wb, { now = new Date() } = {}) {
  const sheets = wb.sheets || [];
  const byName = new Map(sheets.map((s, i) => [String(s.name).toLowerCase(), i]));
  const memo = sheets.map(() => new Map());
  const busy = sheets.map(() => new Set());

  function get(si, c, r) {
    const id = cellId(c, r);
    const cell = sheets[si].cells?.[id];
    const raw = cell?.v;
    if (raw === undefined || raw === null || raw === '') return null;
    if (typeof raw !== 'string' || raw[0] !== '=' || raw.length < 2) return typeof raw === 'string' ? parseInput(raw) : raw;
    const m = memo[si];
    if (m.has(id)) return m.get(id);
    if (busy[si].has(id)) throw fail(ERR.CYCLE);
    busy[si].add(id);
    let v;
    try {
      v = evaluate(parseFormula(raw), makeCtx(si));
      if (isRange(v)) v = scalar(v);
      if (v === null) v = 0;
      if (typeof v === 'number' && !Number.isFinite(v)) v = fail(ERR.NUM);
    } catch (e) {
      if (isError(e)) v = e;
      else if (e instanceof RangeError) v = fail(ERR.CYCLE);
      else throw e;
    } finally {
      busy[si].delete(id);
    }
    m.set(id, v);
    return v;
  }
  function makeCtx(si) {
    return {
      now,
      range(node) {
        let target = si;
        if (node.sheet !== undefined) {
          const t = byName.get(String(node.sheet).toLowerCase());
          if (t === undefined) throw fail(ERR.REF);
          target = t;
        }
        const rows = [];
        for (let r = node.r1; r <= node.r2; r++) {
          const row = [];
          for (let c = node.c1; c <= node.c2; c++) row.push(get(target, c, r));
          rows.push(row);
        }
        return { kind: 'range', rows };
      },
    };
  }
  // Evaluating a sheet's formulas top to bottom first keeps recursion shallow for long
  // fill-down chains (=A1+1, =A2+1, ...), so they never overflow the stack.
  const warmed = new Set();
  function warm(si) {
    if (warmed.has(si) || !sheets[si]) return;
    warmed.add(si);
    const cells = sheets[si].cells || {};
    const order = [];
    for (const id of Object.keys(cells)) {
      const raw = cells[id]?.v;
      if (typeof raw !== 'string' || raw[0] !== '=') continue;
      const p = parseCellId(id);
      if (p) order.push(p);
    }
    order.sort((a, b) => a.r - b.r || a.c - b.c);
    for (const p of order) {
      try {
        get(si, p.c, p.r);
      } catch {
        /* the cell keeps its error */
      }
    }
  }
  return {
    value(si, id) {
      const p = parseCellId(id);
      if (!p || !sheets[si]) return null;
      warm(si);
      try {
        return get(si, p.c, p.r);
      } catch (e) {
        if (isError(e)) return e;
        throw e;
      }
    },
    valueAt(si, c, r) {
      warm(si);
      try {
        return get(si, c, r);
      } catch (e) {
        if (isError(e)) return e;
        throw e;
      }
    },
  };
}

// Evaluate one formula or input on its own (tests and quick checks).
export function evaluateOne(input, cells = {}) {
  const calc = computeWorkbook({ sheets: [{ name: 'Sheet1', cells: { ...cells, ZZZ1: { v: input } } }] });
  return calc.value(0, 'ZZZ1');
}

// ---------- reference rewriting ----------
const fmtRef = (p) => `${p.ac ? '$' : ''}${colName(p.c)}${p.ar ? '$' : ''}${p.r + 1}`;
const PLAIN_SHEET = /^[A-Za-z_][A-Za-z0-9_.]*$/;
export const sheetPrefix = (name) =>
  PLAIN_SHEET.test(name) && !/^[A-Za-z]{1,3}\d+$/.test(name) && !/^(TRUE|FALSE)$/i.test(name) ? `${name}!` : `'${String(name).replace(/'/g, "''")}'!`;

export function rewriteFormula(raw, fn) {
  if (typeof raw !== 'string' || raw[0] !== '=') return raw;
  const src = raw.slice(1);
  let toks;
  try {
    toks = tokenize(src);
  } catch {
    return raw;
  }
  let out = '';
  let pos = 0;
  for (const t of toks) {
    if (t.type !== 'ref' && t.type !== 'range') continue;
    const rep = fn(t);
    if (rep === null || rep === undefined) continue;
    out += src.slice(pos, t.start) + rep;
    pos = t.end;
  }
  return '=' + out + src.slice(pos);
}

// Copy semantics: relative parts move by (dr, dc); absolute parts stay.
export function shiftFormula(raw, dr, dc) {
  if (!dr && !dc) return raw;
  return rewriteFormula(raw, (t) => {
    const move = (p) => ({ ...p, c: p.ac ? p.c : p.c + dc, r: p.ar ? p.r : p.r + dr });
    const a = move(t.a);
    const b = t.b ? move(t.b) : null;
    if (a.c < 0 || a.r < 0 || (b && (b.c < 0 || b.r < 0))) return ERR.REF;
    return t.prefix + fmtRef(a) + (b ? ':' + fmtRef(b) : '');
  });
}

// Insert (count > 0) or delete (count < 0) rows/columns at index `at` of `targetSheet`.
export function adjustFormula(raw, { formulaSheet, targetSheet, axis, at, count }) {
  const key = axis === 'row' ? 'r' : 'c';
  const target = String(targetSheet).toLowerCase();
  return rewriteFormula(raw, (t) => {
    const sheet = String(t.sheet ?? formulaSheet).toLowerCase();
    if (sheet !== target) return null;
    if (count > 0) {
      const bump = (p) => (p[key] >= at ? { ...p, [key]: p[key] + count } : p);
      const a = bump(t.a);
      const b = t.b ? bump(t.b) : null;
      return t.prefix + fmtRef(a) + (b ? ':' + fmtRef(b) : '');
    }
    const n = -count;
    const end = at + n;
    if (!t.b) {
      const p = t.a;
      if (p[key] >= at && p[key] < end) return ERR.REF;
      return t.prefix + fmtRef(p[key] >= end ? { ...p, [key]: p[key] - n } : p);
    }
    let a = { ...t.a };
    let b = { ...t.b };
    const swap = a[key] > b[key];
    if (swap) [a, b] = [b, a];
    if (a[key] >= end) a[key] -= n;
    else if (a[key] >= at) a[key] = at;
    if (b[key] >= end) b[key] -= n;
    else if (b[key] >= at) b[key] = at - 1;
    if (b[key] < a[key]) return ERR.REF;
    return t.prefix + fmtRef(a) + ':' + fmtRef(b);
  });
}

export function renameSheetRefs(raw, oldName, newName) {
  const old = String(oldName).toLowerCase();
  return rewriteFormula(raw, (t) => {
    if (t.sheet === undefined || String(t.sheet).toLowerCase() !== old) return null;
    return sheetPrefix(newName) + fmtRef(t.a) + (t.b ? ':' + fmtRef(t.b) : '');
  });
}
export function dropSheetRefs(raw, name) {
  const old = String(name).toLowerCase();
  return rewriteFormula(raw, (t) => (t.sheet !== undefined && String(t.sheet).toLowerCase() === old ? ERR.REF : null));
}

// ---------- display ----------
const CURRENCY_BY_REGION = { US: 'USD', GB: 'GBP', CA: 'CAD', AU: 'AUD', NZ: 'NZD', JP: 'JPY', CH: 'CHF', IN: 'INR', CN: 'CNY', BR: 'BRL', MX: 'MXN', SE: 'SEK', NO: 'NOK', DK: 'DKK', PL: 'PLN' };
const EURO = new Set(['AT', 'BE', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK']);
export function localCurrency(locale) {
  const region = (String(locale || '').split(/[-_]/)[1] || '').toUpperCase();
  return CURRENCY_BY_REGION[region] || (EURO.has(region) ? 'EUR' : 'USD');
}
const nfCache = new Map();
function nf(locale, opts) {
  const k = locale + JSON.stringify(opts);
  if (!nfCache.has(k)) nfCache.set(k, new Intl.NumberFormat(locale, opts));
  return nfCache.get(k);
}
export function formatValue(v, fmt, locale) {
  if (v === null || v === undefined) return '';
  if (isError(v)) return v.code;
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'string') return v;
  switch (fmt) {
    case 'number':
      return nf(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
    case 'currency':
      return nf(locale, { style: 'currency', currency: localCurrency(locale) }).format(v);
    case 'percent':
      return nf(locale, { style: 'percent', maximumFractionDigits: 2 }).format(v);
    case 'date': {
      if (v < -657434 || v > 2958465) return numText(v);
      const { y, m, d } = serialToDate(v);
      const dt = new Date(Date.UTC(y, m - 1, d));
      return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(dt);
    }
    default:
      if (Math.abs(v) >= 1e11 || (v !== 0 && Math.abs(v) < 1e-9)) return v.toExponential(5).replace(/\.?0+e/, 'e');
      return String(Number(v.toPrecision(11)));
  }
}

// ---------- CSV / TSV ----------
export function parseDelimited(textIn, delim = ',') {
  const s = String(textIn).replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let i = 0;
  let quoted = false;
  while (i < s.length) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i++;
        continue;
      }
      field += ch;
      i++;
      continue;
    }
    if (ch === '"' && field === '') {
      quoted = true;
      i++;
      continue;
    }
    if (ch === delim) {
      row.push(field);
      field = '';
      i++;
      continue;
    }
    if (ch === '\r' || ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i += ch === '\r' && s[i + 1] === '\n' ? 2 : 1;
      continue;
    }
    field += ch;
    i++;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}
export function toDelimited(rows, delim = ',') {
  const q = (v) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /["\r\n]/.test(s) || s.includes(delim) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(q).join(delim)).join(delim === '\t' ? '\n' : '\r\n');
}
