// The Console interpreter. Pure functions over an injected `sys` object (files API, stats,
// presence, notifications, apps, theme), so it runs the same in the browser and in node --test.
// Nothing here ever runs on the server machine: every command is this code over Studiolo APIs.
//
//   const sh = createShell(sys, { cwd: '/Documents', history: [] });
//   const { blocks, clear } = await sh.run('cat a.md | grep -i x > b.txt');
//   blocks: [{ kind: 'out', text, spans: [{ from, to, path?, dir?, app?, cls? }] } | { kind: 'err', text }]
//   const c = await sh.complete(line, cursor);   // { line, cursor, choices: string[] | null }

export class ShellError extends Error {}

// ---------- paths (virtual, "/" is the person's own home)

export function normalize(path, cwd = '/') {
  const p = path.startsWith('/') ? path : (cwd.endsWith('/') ? cwd : cwd + '/') + path;
  const out = [];
  for (const part of p.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return '/' + out.join('/');
}
export const displayPath = (p) => (p === '/' ? '~' : '~' + p);
export const baseName = (p) => (p === '/' ? '/' : p.slice(p.lastIndexOf('/') + 1));
export const joinPath = (dir, name) => (dir === '/' ? '/' : dir + '/') + name;

// ---------- lexer and parser

const GLOB_CHARS = '*?';
const OP_START = '|&;<>';

function readVar(line, i, vars) {
  // line[i] === '$'
  const rest = line.slice(i + 1);
  let m = /^\{([A-Za-z_][A-Za-z0-9_]*)\}/.exec(rest);
  if (!m) m = /^([A-Za-z_][A-Za-z0-9_]*|\?)/.exec(rest);
  if (!m) return null;
  // Variables are filled in when the command runs (so `false; echo $?` sees the new status):
  // the lexer leaves a marker that expandWords replaces.
  if (vars && vars.now) {
    const v = vars.now[m[1]];
    return { value: v === undefined || v === null ? '' : String(v), end: i + 1 + m[0].length };
  }
  return { value: '\u0001' + m[1] + '\u0002', end: i + 1 + m[0].length };
}

// Words keep two forms: `text` (what the command sees) and `pattern` (the same with quoted
// glob characters escaped by a backslash), plus `glob` when an unquoted * or ? is present.
export function tokenize(line, vars = {}) {
  const tokens = [];
  let cur = null;
  const start = () => {
    if (!cur) cur = { text: '', pattern: '', glob: false, quoted: false };
  };
  const lit = (ch) => {
    start();
    cur.text += ch;
    cur.pattern += GLOB_CHARS.includes(ch) || ch === '\\' ? '\\' + ch : ch;
  };
  const end = () => {
    if (cur) tokens.push({ word: cur });
    cur = null;
  };
  const n = line.length;
  let i = 0;
  while (i < n) {
    const c = line[i];
    if (c === ' ' || c === '\t' || c === '\n') { end(); i++; continue; }
    if (c === '|') { end(); if (line[i + 1] === '|') { tokens.push({ op: '||' }); i += 2; } else { tokens.push({ op: '|' }); i++; } continue; }
    if (c === '&') {
      end();
      if (line[i + 1] === '&') { tokens.push({ op: '&&' }); i += 2; continue; }
      throw new ShellError('Console does not run commands in the background, so a single “&” means nothing here. Use && to run one command after another.');
    }
    if (c === ';') { end(); tokens.push({ op: ';' }); i++; continue; }
    if (c === '>') { end(); if (line[i + 1] === '>') { tokens.push({ op: '>>' }); i += 2; } else { tokens.push({ op: '>' }); i++; } continue; }
    if (c === '<') { end(); tokens.push({ op: '<' }); i++; continue; }
    if (c === '#' && !cur) break; // a comment runs to the end of the line
    if (c === '\\') {
      if (i + 1 < n) lit(line[i + 1]);
      i += 2;
      continue;
    }
    if (c === "'") {
      const j = line.indexOf("'", i + 1);
      if (j < 0) throw new ShellError('This line opens a quote (\') that is never closed.');
      start();
      cur.quoted = true;
      for (const ch of line.slice(i + 1, j)) lit(ch);
      i = j + 1;
      continue;
    }
    if (c === '"') {
      start();
      cur.quoted = true;
      i++;
      let closed = false;
      while (i < n) {
        const d = line[i];
        if (d === '"') { closed = true; i++; break; }
        if (d === '\\' && i + 1 < n && '"\\$`'.includes(line[i + 1])) { lit(line[i + 1]); i += 2; continue; }
        if (d === '$') {
          const r = readVar(line, i, vars);
          if (r) { for (const ch of r.value) lit(ch); i = r.end; continue; }
        }
        lit(d);
        i++;
      }
      if (!closed) throw new ShellError('This line opens a quote (") that is never closed.');
      continue;
    }
    if (c === '$') {
      const r = readVar(line, i, vars);
      if (r) { start(); for (const ch of r.value) lit(ch); i = r.end; continue; }
    }
    if (c === '~' && !cur) {
      const nx = line[i + 1];
      if (nx === undefined || nx === '/' || nx === ' ' || nx === '\t' || OP_START.includes(nx)) {
        start();
        cur.text += '/';
        cur.pattern += '/';
        i += nx === '/' ? 2 : 1;
        continue;
      }
    }
    start();
    cur.text += c;
    cur.pattern += c;
    if (GLOB_CHARS.includes(c)) cur.glob = true;
    i++;
  }
  end();
  return tokens;
}

// -> [{ pipeline: [{ words, redirs }], next: ';' | '&&' | '||' | null }]
export function parse(line, vars = {}) {
  const tokens = tokenize(line, vars);
  const list = [];
  let pipeline = [];
  let cmd = { words: [], redirs: [] };
  const empty = () => !cmd.words.length && !cmd.redirs.length;
  let lastOp = null;
  for (let k = 0; k < tokens.length; k++) {
    const t = tokens[k];
    if (t.word) { cmd.words.push(t.word); lastOp = null; continue; }
    if (t.op === '>' || t.op === '>>' || t.op === '<') {
      const nx = tokens[k + 1];
      if (!nx || !nx.word) throw new ShellError(`“${t.op}” needs a file name after it.`);
      cmd.redirs.push({ op: t.op, word: nx.word });
      k++;
      lastOp = null;
      continue;
    }
    if (empty()) throw new ShellError(`There is no command before “${t.op}”.`);
    pipeline.push(cmd);
    cmd = { words: [], redirs: [] };
    if (t.op !== '|') {
      list.push({ pipeline, next: t.op });
      pipeline = [];
    }
    lastOp = t.op;
  }
  if (!empty()) pipeline.push(cmd);
  else if (lastOp && lastOp !== ';') throw new ShellError(`There is no command after “${lastOp}”.`);
  if (pipeline.length) list.push({ pipeline, next: null });
  return list;
}

// ---------- globs

export function globToRegExp(pattern, { ignoreCase = false } = {}) {
  let re = '^';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '\\' && i + 1 < pattern.length) { re += escapeRe(pattern[++i]); continue; }
    if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += escapeRe(c);
  }
  return new RegExp(re + '$', ignoreCase ? 'i' : '');
}
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const hasWild = (seg) => /(^|[^\\])[*?]/.test(seg);
const unescapeGlob = (seg) => seg.replace(/\\(.)/g, '$1');

// Expands one glob pattern against the files; returns the matches as typed (relative stays relative).
export async function expandGlob(pattern, cwd, sys) {
  const absolute = pattern.startsWith('/');
  const segs = pattern.split('/').filter(Boolean);
  let states = [{ abs: absolute ? '/' : cwd, shown: absolute ? '/' : '' }];
  const join = (shown, name) => (shown === '' ? name : shown.endsWith('/') ? shown + name : shown + '/' + name);
  for (let si = 0; si < segs.length; si++) {
    const seg = segs[si];
    const last = si === segs.length - 1;
    const next = [];
    if (!hasWild(seg)) {
      const name = unescapeGlob(seg);
      for (const s of states) next.push({ abs: normalize(name, s.abs), shown: join(s.shown, name) });
    } else {
      const re = globToRegExp(seg);
      for (const s of states) {
        let entries;
        try {
          entries = await sys.fs.list(s.abs);
        } catch {
          continue;
        }
        for (const e of entries) {
          if (e.name.startsWith('.') && !seg.startsWith('.')) continue;
          if (!last && e.type !== 'dir') continue;
          if (re.test(e.name)) next.push({ abs: joinPath(s.abs, e.name), shown: join(s.shown, e.name) });
        }
      }
    }
    states = next;
    if (!states.length) break;
  }
  return states.map((s) => s.shown).sort((a, b) => a.localeCompare(b));
}

// ---------- small helpers

function splitLines(text) {
  if (!text) return [];
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}
const joinLines = (lines) => (lines.length ? lines.join('\n') + '\n' : '');
const byteLength = (s) => new TextEncoder().encode(s).length;

export function formatSize(n) {
  if (n == null) return '';
  if (n < 1024) return n + ' B';
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024;
  let u = 0;
  while (v >= 1024 && u < units.length - 1) { v /= 1024; u++; }
  return (v < 10 ? v.toFixed(1) : Math.round(v)) + ' ' + units[u];
}

function pad(s, w, right = false) {
  s = String(s);
  if (s.length >= w) return s;
  return right ? ' '.repeat(w - s.length) + s : s + ' '.repeat(w - s.length);
}

// Options: "-la", "-n 5", "-n5", "--" ends options. flags = letters without a value, values = letters with one.
function getopts(cmd, args, flags, values = '') {
  const o = {};
  const rest = [];
  let done = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (done || a === '-' || !a.startsWith('-') || a.length < 2) { rest.push(a); continue; }
    if (a === '--') { done = true; continue; }
    for (let j = 1; j < a.length; j++) {
      const ch = a[j];
      if (values.includes(ch)) {
        const v = a.slice(j + 1) || args[++i];
        if (v === undefined) throw new ShellError(`${cmd}: the option -${ch} needs a value.`);
        o[ch] = v;
        break;
      }
      if (!flags.includes(ch)) throw new ShellError(`${cmd}: there is no option -${ch}. Type “help ${cmd}” to see what it takes.`);
      o[ch] = true;
    }
  }
  return { o, rest };
}

function why(err, name) {
  if (err instanceof ShellError) return err.message;
  if (err && err.status === 404 && name !== undefined) {
    return /[*?]/.test(name) ? `nothing matches “${name}”.` : `there is no file or folder called “${name}”.`;
  }
  if (err && err.status === 0) return 'cannot reach the Studiolo server.';
  const m = (err && err.message) || String(err);
  return /[.!?]$/.test(m) ? m : m + '.';
}

const TEXTY = /^(text\/|application\/(json|xml|javascript|x-javascript|x-sh|x-yaml|toml|csv))/;
const BINARY = /^(image|audio|video|font)\/|^application\/(pdf|zip|gzip|x-tar|octet-stream|x-7z|vnd\.)/;

// Reads text files for cat, grep, sort... Folders and pictures are refused with a plain sentence.
async function readText(c, name) {
  const p = c.resolve(name);
  const e = await c.sys.fs.stat(p);
  if (e.type === 'dir') throw new ShellError(`“${name}” is a folder, not a file.`);
  if (e.mime && BINARY.test(e.mime) && !TEXTY.test(e.mime)) throw new ShellError(`“${name}” is not a text file (${e.mime}). Try open ${quoteArg(name)}.`);
  const text = await c.sys.fs.read(p);
  if (text.includes('\u0000')) throw new ShellError(`“${name}” is not a text file. Try open ${quoteArg(name)}.`);
  return text;
}

// Inputs for filters: the named files, or what came through the pipe.
async function inputs(c, io, names, cmd) {
  if (!names.length) return [{ name: null, text: io.stdin }];
  const out = [];
  for (const n of names) {
    if (n === '-') { out.push({ name: '-', text: io.stdin }); continue; }
    try {
      out.push({ name: n, text: await readText(c, n) });
    } catch (err) {
      io.err(`${cmd}: ${why(err, n)}`);
      io.code = 1;
    }
  }
  return out;
}

export function quoteArg(s) {
  if (s === '') return "''";
  if (/^[A-Za-z0-9_./~@%+=:,-]+$/.test(s)) return s;
  return '"' + s.replace(/(["\\$`])/g, '\\$1') + '"';
}

// ---------- calc: + - * / % ^, parentheses, unary minus, functions and constants

const FUNCS = {
  sqrt: Math.sqrt, abs: Math.abs, round: Math.round, floor: Math.floor, ceil: Math.ceil,
  sin: Math.sin, cos: Math.cos, tan: Math.tan, ln: Math.log, log: Math.log10, exp: Math.exp,
};
const CONSTS = { pi: Math.PI, e: Math.E };

export function calc(expr) {
  const src = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/,/g, '.');
  let i = 0;
  const ws = () => { while (src[i] === ' ' || src[i] === '\t') i++; };
  const fail = (what) => { throw new ShellError(`calc: ${what}`); };
  function primary() {
    ws();
    const ch = src[i];
    if (ch === '(') {
      i++;
      const v = sum();
      ws();
      if (src[i] !== ')') fail('a “(” is never closed.');
      i++;
      return v;
    }
    const num = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i));
    if (num) { i += num[0].length; return parseFloat(num[0]); }
    const id = /^[a-z]+/i.exec(src.slice(i));
    if (id) {
      const name = id[0].toLowerCase();
      i += id[0].length;
      if (FUNCS[name]) {
        ws();
        if (src[i] !== '(') fail(`${name} needs parentheses, like ${name}(16).`);
        i++;
        const v = sum();
        ws();
        if (src[i] !== ')') fail('a “(” is never closed.');
        i++;
        if (name === 'sqrt' && v < 0) fail('the square root of a negative number is not a real number.');
        return FUNCS[name](v);
      }
      if (name in CONSTS) return CONSTS[name];
      fail(`I do not know “${id[0]}”. Functions: ${Object.keys(FUNCS).join(', ')}; constants: pi, e.`);
    }
    if (ch === undefined) fail('the expression ends too early.');
    fail(`I cannot read “${src.slice(i)}”.`);
  }
  function unary() {
    ws();
    if (src[i] === '-') { i++; return -unary(); }
    if (src[i] === '+') { i++; return unary(); }
    return power();
  }
  function power() {
    const base = primary();
    ws();
    if (src[i] === '^' || (src[i] === '*' && src[i + 1] === '*')) {
      i += src[i] === '^' ? 1 : 2;
      return base ** unary(); // right-associative: 2^3^2 = 2^9
    }
    return base;
  }
  function product() {
    let v = unary();
    for (;;) {
      ws();
      const op = src[i];
      if ((op === '*' && src[i + 1] !== '*') || op === '/' || op === '%') {
        i++;
        const r = unary();
        if ((op === '/' || op === '%') && r === 0) fail('division by zero has no answer.');
        v = op === '*' ? v * r : op === '/' ? v / r : v % r;
      } else return v;
    }
  }
  function sum() {
    let v = product();
    for (;;) {
      ws();
      const op = src[i];
      if (op === '+' || op === '-') { i++; const r = product(); v = op === '+' ? v + r : v - r; } else return v;
    }
  }
  if (!src.trim()) fail('give an expression, like calc "(2 + 3) * 4".');
  const v = sum();
  ws();
  if (i < src.length) fail(src[i] === ')' ? 'there is a “)” with no “(”.' : `I cannot read “${src.slice(i)}”.`);
  if (!Number.isFinite(v)) fail('the answer is too large to show.');
  return v;
}
export function formatNumber(v) {
  if (Number.isInteger(v) && Math.abs(v) < 1e21) return String(v);
  const s = Number(v.toPrecision(12)).toString();
  return s;
}

// ---------- calendar

export function calendar(year, month, today = null) {
  // month: 1..12. Returns { text, todayAt: [from, to] | null }
  const first = new Date(year, month - 1, 1);
  const days = new Date(year, month, 0).getDate();
  const title = first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const lines = [];
  const width = 20;
  const left = Math.max(0, Math.floor((width - title.length) / 2));
  lines.push(' '.repeat(left) + title);
  lines.push('Su Mo Tu We Th Fr Sa');
  let row = '   '.repeat(first.getDay());
  let todayAt = null;
  let offset = lines.join('\n').length + 1;
  for (let d = 1; d <= days; d++) {
    const cell = pad(d, 2, true);
    if (today && today.getFullYear() === year && today.getMonth() === month - 1 && today.getDate() === d) {
      todayAt = [offset + row.length, offset + row.length + 2];
    }
    row += cell;
    if ((first.getDay() + d) % 7 === 0 || d === days) {
      lines.push(row.replace(/\s+$/, ''));
      offset += row.replace(/\s+$/, '').length + 1;
      row = '';
    } else row += ' ';
  }
  return { text: lines.join('\n') + '\n', todayAt };
}

// ---------- commands

const COMMANDS = {};
function def(name, usage, about, run, extra = {}) {
  COMMANDS[name] = { name, usage, about, run, ...extra };
}
export const commandNames = () => Object.keys(COMMANDS).sort();

def('help', 'help [command]', 'Show the commands, or how one command works', async (args, io, c) => {
  if (args[0]) {
    const d = COMMANDS[args[0]];
    if (!d) {
      const app = (await c.apps()).find((a) => a.id === args[0]);
      if (app) { io.out(`${app.id}\n  Opens ${app.name}${app.subtitle ? ' (' + app.subtitle + ')' : ''}. With a file name it opens that file in ${app.name}.\n`); return 0; }
      io.err(`help: there is no command called “${args[0]}”.`);
      return 1;
    }
    io.out(`${d.usage}\n  ${d.about}.\n`);
    if (d.more) io.out(d.more.map((l) => '  ' + l).join('\n') + '\n');
    return 0;
  }
  const names = commandNames();
  const w = Math.max(...names.map((n) => n.length)) + 2;
  io.out('Commands (type help and a command name to see how it works):\n');
  for (const n of names) io.out('  ' + pad(n, w) + COMMANDS[n].about + '\n');
  io.out('\nType an app id, like folio or cabinet, to open that app; apps lists them.\n');
  io.out('Shell: "quotes" and \\ escapes, | pipes, > and >> into files, < from a file, ; && ||, * and ? in paths, ~ for home, $HOME $USER $PWD $?.\n');
  io.out('Keys: Tab completes (twice lists the choices), Up and Down walk the history, Ctrl+R searches it, Ctrl+C abandons the line, Ctrl+L clears.\n');
  return 0;
});

function lsTime(ms, c) {
  const d = new Date(ms);
  const now = c.sys.now ? c.sys.now() : new Date();
  const date = d.toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
  if (d.getFullYear() !== now.getFullYear()) return date + '  ' + d.getFullYear();
  const time = d.toLocaleTimeString(c.sys.clock24?.() === false ? 'en-US' : 'en-GB', { hour: '2-digit', minute: '2-digit', hour12: c.sys.clock24?.() === false });
  return date + ' ' + time;
}

function listEntries(entries, io, c, long) {
  if (!entries.length) return;
  if (long) {
    const sizes = entries.map((e) => (e.type === 'dir' ? '-' : formatSize(e.size)));
    const sw = Math.max(...sizes.map((s) => s.length));
    const times = entries.map((e) => lsTime(e.mtime, c));
    const tw = Math.max(...times.map((s) => s.length));
    entries.forEach((e, k) => {
      io.out(`${e.type === 'dir' ? 'd' : '-'}  ${pad(sizes[k], sw, true)}  ${pad(times[k], tw)}  `);
      io.out(e.label + (e.type === 'dir' && io.tty ? '/' : ''), { path: e.path, dir: e.type === 'dir' });
      io.out('\n');
    });
    return;
  }
  if (!io.tty) {
    for (const e of entries) io.out(e.label + '\n');
    return;
  }
  const names = entries.map((e) => e.label + (e.type === 'dir' ? '/' : ''));
  const colW = Math.max(...names.map((s) => s.length)) + 2;
  const cols = Math.max(1, Math.floor((c.columns() + 2) / colW));
  const rows = Math.ceil(names.length / cols);
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const k = col * rows + r;
      if (k >= names.length) continue;
      const lastInRow = col === cols - 1 || (col + 1) * rows + r >= names.length;
      io.out(names[k], { path: entries[k].path, dir: entries[k].type === 'dir' });
      if (!lastInRow) io.out(' '.repeat(colW - names[k].length));
    }
    io.out('\n');
  }
}

def('ls', 'ls [-l] [-a] [-R] [path…]', 'List a folder (-l with sizes and times, -a with hidden files, -R with every folder inside)', async (args, io, c) => {
  const { o, rest } = getopts('ls', args, 'lah1R');
  const targets = rest.length ? rest : ['.'];
  const files = [];
  const dirs = [];
  for (const t of targets) {
    try {
      const e = await c.sys.fs.stat(c.resolve(t));
      (e.type === 'dir' ? dirs : files).push({ ...e, label: t });
    } catch (err) {
      io.err(`ls: ${why(err, t)}`);
      io.code = 1;
    }
  }
  if (o['1']) io.tty = false;
  listEntries(files, io, c, o.l);
  let first = !files.length;
  const queue = dirs.map((d) => ({ path: d.path, label: d.label }));
  let budget = 2000;
  while (queue.length) {
    const d = queue.shift();
    if (targets.length > 1 || o.R) io.out((first ? '' : '\n') + d.label + ':\n');
    first = false;
    let entries = await c.sys.fs.list(d.path);
    if (!o.a) entries = entries.filter((e) => !e.name.startsWith('.'));
    listEntries(entries.map((e) => ({ ...e, label: e.name })), io, c, o.l);
    if (!entries.length && io.tty && targets.length === 1 && !o.R) io.note('(this folder is empty)');
    if (o.R) {
      const sub = entries.filter((e) => e.type === 'dir').map((e) => ({ path: e.path, label: (d.label.endsWith('/') ? d.label : d.label + '/') + e.name }));
      if ((budget -= sub.length) < 0) { io.err('ls: stopped after 2000 folders.'); break; }
      queue.unshift(...sub);
    }
  }
  return io.code;
}, { more: ['ls -l Documents     sizes and times', 'ls *.txt            only the .txt files here', 'Click a name to open it.'] });

def('cd', 'cd [folder]', 'Go to a folder (.. is up, ~ is home, - is the previous one)', async (args, io, c) => {
  if (args.length > 1) throw new ShellError('cd: give one folder. Put a name with spaces in quotes.');
  let target;
  if (!args.length) target = '/';
  else if (args[0] === '-') {
    if (!c.state.oldCwd) throw new ShellError('cd: there is no previous folder yet.');
    target = c.state.oldCwd;
    io.out(displayPath(target) + '\n');
  } else target = c.resolve(args[0]);
  let e;
  try {
    e = await c.sys.fs.stat(target);
  } catch (err) {
    throw new ShellError(err.status === 404 ? `cd: there is no folder called “${args[0]}”.` : `cd: ${why(err)}`);
  }
  if (e.type !== 'dir') throw new ShellError(`cd: “${args[0]}” is a file, not a folder. Try open ${quoteArg(args[0])}.`);
  if (target !== c.state.cwd) c.state.oldCwd = c.state.cwd;
  c.state.cwd = target;
  return 0;
});

def('pwd', 'pwd', 'Show the folder you are in', async (args, io, c) => { io.out(c.state.cwd + '\n'); return 0; });

def('cat', 'cat [file…]', 'Show files (or what comes through a pipe)', async (args, io, c) => {
  for (const f of await inputs(c, io, args, 'cat')) io.out(f.text);
  return io.code;
});

function headTail(cmd) {
  return async (args, io, c) => {
    const fixed = args.map((a) => (/^-\d+$/.test(a) ? '-n' + a.slice(1) : a));
    const { o, rest } = getopts(cmd, fixed, '', 'n');
    const fromStart = cmd === 'tail' && typeof o.n === 'string' && o.n.startsWith('+'); // tail -n +2: from line 2 on
    const n = o.n === undefined ? 10 : Number(fromStart ? o.n.slice(1) : o.n);
    if (!Number.isInteger(n) || n < 0) throw new ShellError(`${cmd}: -n needs a whole number, like -n 5.`);
    const ins = await inputs(c, io, rest, cmd);
    ins.forEach((f, k) => {
      if (ins.length > 1) io.out((k ? '\n' : '') + `==> ${f.name} <==\n`);
      const lines = splitLines(f.text);
      if (fromStart) io.out(joinLines(lines.slice(Math.max(0, n - 1))));
      else io.out(joinLines(cmd === 'head' ? lines.slice(0, n) : n ? lines.slice(-n) : []));
    });
    return io.code;
  };
}
def('head', 'head [-n N] [file…]', 'Show the first lines (10 unless -n says)', headTail('head'));
def('tail', 'tail [-n N] [file…]', 'Show the last lines (10 unless -n says)', headTail('tail'));

def('wc', 'wc [-l] [-w] [-c] [file…]', 'Count lines, words and bytes', async (args, io, c) => {
  const { o, rest } = getopts('wc', args, 'lwcm');
  const which = o.l || o.w || o.c || o.m ? ['l', 'w', 'c'].filter((k) => o[k] || (k === 'c' && o.m)) : ['l', 'w', 'c'];
  const rows = [];
  const total = { l: 0, w: 0, c: 0 };
  for (const f of await inputs(c, io, rest, 'wc')) {
    const v = { l: (f.text.match(/\n/g) || []).length, w: f.text.split(/\s+/).filter(Boolean).length, c: o.m ? [...f.text].length : byteLength(f.text) };
    for (const k of which) total[k] += v[k];
    rows.push({ v, name: f.name });
  }
  if (rows.length > 1) rows.push({ v: total, name: 'total' });
  const width = rows.length === 1 && which.length === 1 && !rows[0].name ? 0 : Math.max(1, ...rows.flatMap((r) => which.map((k) => String(r.v[k]).length)));
  for (const r of rows) io.out(which.map((k) => pad(r.v[k], width, true)).join(' ') + (r.name ? ' ' + r.name : '') + '\n');
  return io.code;
});

async function walk(c, path, fn, depth = 0, budget = { left: 5000 }) {
  let entries;
  try {
    entries = await c.sys.fs.list(path);
  } catch {
    return;
  }
  for (const e of entries) {
    if (--budget.left < 0) return;
    await fn(e, depth);
    if (e.type === 'dir') await walk(c, e.path, fn, depth + 1, budget);
  }
}

def('grep', 'grep [-i] [-n] [-v] [-c] [-r] pattern [file…]', 'Show the lines that match a pattern (-i any case, -n line numbers, -v the others)', async (args, io, c) => {
  const { o, rest } = getopts('grep', args, 'invcrlhHFE');
  if (!rest.length) throw new ShellError('grep: say what to look for, like grep -i studiolo notes.md.');
  const [pattern, ...names] = rest;
  let re;
  try {
    re = new RegExp(o.F ? escapeRe(pattern) : pattern, o.i ? 'gi' : 'g');
  } catch {
    re = new RegExp(escapeRe(pattern), o.i ? 'gi' : 'g');
  }
  let ins = [];
  if (o.r) {
    for (const n of names.length ? names : ['.']) {
      const p = c.resolve(n);
      let e;
      try { e = await c.sys.fs.stat(p); } catch (err) { io.err(`grep: ${why(err, n)}`); io.code = 2; continue; }
      if (e.type !== 'dir') { ins.push(...(await inputs(c, io, [n], 'grep'))); continue; }
      const files = [];
      await walk(c, p, async (x) => { if (x.type === 'file') files.push(x); });
      for (const f of files) {
        const shown = n === '.' ? f.path.slice(c.state.cwd.length).replace(/^\//, '') : n.replace(/\/$/, '') + f.path.slice(p.length);
        try { ins.push({ name: shown, text: await readText(c, f.path) }); } catch { /* not text: skip quietly, like grep -I */ }
      }
    }
  } else {
    for (const n of names) {
      try {
        const e = await c.sys.fs.stat(c.resolve(n));
        if (e.type === 'dir') { io.err(`grep: “${n}” is a folder; use grep -r to look inside folders.`); io.code = 2; continue; }
      } catch (err) { io.err(`grep: ${why(err, n)}`); io.code = 2; continue; }
      ins.push(...(await inputs(c, io, [n], 'grep')));
    }
    if (!names.length) ins = [{ name: null, text: io.stdin }];
  }
  const prefix = ins.length > 1 || o.r ? !o.h : o.H;
  let found = 0;
  for (const f of ins) {
    let count = 0;
    splitLines(f.text).forEach((line, k) => {
      re.lastIndex = 0;
      const hit = re.test(line);
      if (hit === !!o.v) return;
      count++;
      if (o.c || o.l) return;
      if (prefix) io.out(f.name + ':', { path: c.resolve(f.name), cls: 'path' });
      if (o.n) io.out(k + 1 + ':', { cls: 'lineno' });
      if (o.v || !io.tty) { io.out(line + '\n'); return; }
      let at = 0;
      re.lastIndex = 0;
      for (const m of line.matchAll(re)) {
        if (!m[0]) break;
        io.out(line.slice(at, m.index));
        io.out(m[0], { cls: 'match' });
        at = m.index + m[0].length;
      }
      io.out(line.slice(at) + '\n');
    });
    found += count;
    if (o.c) io.out((prefix ? f.name + ':' : '') + count + '\n');
    if (o.l && count) io.out(f.name + '\n', { path: c.resolve(f.name) });
  }
  if (io.code) return io.code;
  return found ? 0 : 1;
}, { more: ['The pattern is a regular expression; -F takes it literally.', 'cat notes.md | grep -i -n tea', 'grep -r -i "to do" Documents'] });

def('find', 'find [path…] [-name pattern] [-iname pattern] [-type f|d]', 'Find files and folders under a path', async (args, io, c) => {
  const paths = [];
  let name = null;
  let iname = false;
  let type = null;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-name' || a === '-iname') {
      if (args[i + 1] === undefined) throw new ShellError(`find: ${a} needs a pattern, like ${a} "*.md".`);
      name = args[++i];
      iname = a === '-iname';
    } else if (a === '-type') {
      type = args[++i];
      if (type !== 'f' && type !== 'd') throw new ShellError('find: -type takes f (files) or d (folders).');
    } else if (a.startsWith('-')) throw new ShellError(`find: there is no option ${a}. It takes -name, -iname and -type.`);
    else paths.push(a);
  }
  const re = name ? globToRegExp(name, { ignoreCase: iname }) : null;
  const ok = (e) => (!re || re.test(e.name)) && (!type || (type === 'd') === (e.type === 'dir'));
  for (const start of paths.length ? paths : ['.']) {
    const p = c.resolve(start);
    let root;
    try { root = await c.sys.fs.stat(p); } catch (err) { io.err(`find: ${why(err, start)}`); io.code = 1; continue; }
    const shownRoot = start.replace(/(.)\/$/, '$1');
    const rootEntry = { ...root, name: p === '/' ? '/' : baseName(p) };
    if (ok(rootEntry) && (!re || re.test(rootEntry.name))) io.out(shownRoot + '\n', { path: p, dir: root.type === 'dir' });
    if (root.type !== 'dir') continue;
    await walk(c, p, async (e) => {
      if (!ok(e)) return;
      const shown = (shownRoot === '/' ? '' : shownRoot) + e.path.slice(p === '/' ? 0 : p.length);
      io.out(shown, { path: e.path, dir: e.type === 'dir' });
      io.out('\n');
    });
  }
  return io.code;
}, { more: ['find . -name "*.md"', 'find Documents -type d'] });

def('tree', 'tree [-a] [path]', 'Draw the folders and files under a path', async (args, io, c) => {
  const { o, rest } = getopts('tree', args, 'ad');
  const start = rest[0] || '.';
  const p = c.resolve(start);
  let root;
  try { root = await c.sys.fs.stat(p); } catch (err) { throw new ShellError(`tree: ${why(err, start)}`); }
  if (root.type !== 'dir') throw new ShellError(`tree: “${start}” is a file, not a folder.`);
  io.out((p === '/' && (start === '/' || start === '~') ? '~' : start) + '\n', { path: p, dir: true });
  let nd = 0;
  let nf = 0;
  const budget = { left: 3000 };
  async function draw(path, prefix) {
    let entries = await c.sys.fs.list(path);
    if (!o.a) entries = entries.filter((e) => !e.name.startsWith('.'));
    if (o.d) entries = entries.filter((e) => e.type === 'dir');
    for (let k = 0; k < entries.length; k++) {
      if (--budget.left < 0) return;
      const e = entries[k];
      const last = k === entries.length - 1;
      io.out(prefix + (last ? '└── ' : '├── '));
      io.out(e.name, { path: e.path, dir: e.type === 'dir' });
      io.out('\n');
      if (e.type === 'dir') { nd++; await draw(e.path, prefix + (last ? '    ' : '│   ')); } else nf++;
    }
  }
  await draw(p, '');
  io.out(`\n${nd} ${nd === 1 ? 'folder' : 'folders'}${o.d ? '' : `, ${nf} ${nf === 1 ? 'file' : 'files'}`}\n`);
  return 0;
});

def('mkdir', 'mkdir [-p] folder…', 'Make folders (-p also makes the missing ones above)', async (args, io, c) => {
  const { o, rest } = getopts('mkdir', args, 'p');
  if (!rest.length) throw new ShellError('mkdir: give the name of the new folder.');
  for (const n of rest) {
    try {
      await c.sys.fs.mkdir(c.resolve(n), !!o.p);
    } catch (err) {
      if (o.p && err.status === 409) {
        const e = await statOrNull(c, c.resolve(n)).catch(() => null);
        if (e && e.type === 'dir') continue;
      }
      io.err(`mkdir: ${err.status === 404 ? `the folder above “${n}” does not exist; mkdir -p makes it too.` : why(err, n)}`);
      io.code = 1;
    }
  }
  return io.code;
});

def('touch', 'touch file…', 'Make empty files (a file that exists is left as it is)', async (args, io, c) => {
  if (!args.length) throw new ShellError('touch: give the name of the new file.');
  for (const n of args) {
    const p = c.resolve(n);
    try {
      await c.sys.fs.stat(p);
    } catch (err) {
      if (err.status !== 404) { io.err(`touch: ${why(err, n)}`); io.code = 1; continue; }
      try { await c.sys.fs.write(p, '', { overwrite: false }); } catch (e2) { io.err(`touch: ${why(e2, n)}`); io.code = 1; }
    }
  }
  return io.code;
});

async function statOrNull(c, p) {
  try {
    return await c.sys.fs.stat(p);
  } catch (err) {
    if (err.status === 404) return null;
    throw err;
  }
}

function copyMove(cmd) {
  return async (args, io, c) => {
    const { o, rest } = getopts(cmd, args, cmd === 'cp' ? 'rR' : '');
    if (rest.length < 2) throw new ShellError(`${cmd}: give what to ${cmd === 'cp' ? 'copy' : 'move'} and where to, like ${cmd} notes.md Documents.`);
    const dest = rest[rest.length - 1];
    const destPath = c.resolve(dest);
    const destEntry = await statOrNull(c, destPath);
    const intoDir = destEntry && destEntry.type === 'dir';
    if (dest.endsWith('/') && !intoDir) throw new ShellError(destEntry ? `${cmd}: “${dest}” is a file, not a folder.` : `${cmd}: there is no folder called “${dest}”. Make it first with mkdir.`);
    if (rest.length > 2 && !intoDir) throw new ShellError(`${cmd}: when there are several things, the last name must be a folder that exists.`);
    for (const src of rest.slice(0, -1)) {
      const from = c.resolve(src);
      try {
        const e = await c.sys.fs.stat(from);
        if (from === '/') throw new ShellError(`${cmd}: Console will not ${cmd === 'cp' ? 'copy' : 'move'} your whole home folder.`);
        if (cmd === 'mv' && (c.state.cwd + '/').startsWith(from + '/')) throw new ShellError(`mv: “${src}” is the folder you are in (or holds it); cd out of it first.`);
        if (cmd === 'cp' && e.type === 'dir' && !o.r && !o.R) throw new ShellError(`cp: “${src}” is a folder; use cp -r to copy folders.`);
        const to = intoDir ? joinPath(destPath, baseName(from)) : destPath;
        if (to === from) throw new ShellError(`${cmd}: “${src}” is already there.`);
        if (e.type === 'dir' && (to + '/').startsWith(from + '/')) throw new ShellError(`${cmd}: a folder cannot go inside itself.`);
        if (cmd === 'cp') await c.sys.fs.copy(from, to);
        else await c.sys.fs.move(from, to);
      } catch (err) {
        io.err(err instanceof ShellError ? err.message : `${cmd}: ${why(err, src)}`);
        io.code = 1;
      }
    }
    return io.code;
  };
}
def('cp', 'cp [-r] from… to', 'Copy files (-r for folders)', copyMove('cp'));
def('mv', 'mv from… to', 'Move or rename files and folders', copyMove('mv'));

def('rm', 'rm [-r] [-f] path…', 'Move files to the Trash (-r for folders); Cabinet can bring them back', async (args, io, c) => {
  const { o, rest } = getopts('rm', args, 'rRfiv');
  if (!rest.length) throw new ShellError('rm: give what to move to the Trash.');
  for (const n of rest) {
    const p = c.resolve(n);
    try {
      if (p === '/') throw new ShellError('rm: Console will not move your whole home folder to the Trash.');
      if ((c.state.cwd + '/').startsWith(p + '/')) throw new ShellError(`rm: “${n}” is the folder you are in (or holds it); cd out of it first.`);
      const e = await c.sys.fs.stat(p);
      if (e.type === 'dir' && !o.r && !o.R) throw new ShellError(`rm: “${n}” is a folder; use rm -r to move a folder to the Trash.`);
      await c.sys.fs.trash(p);
      io.out(`Moved “${baseName(p)}” to the Trash.\n`);
    } catch (err) {
      if (o.f && err.status === 404) continue;
      io.err(err instanceof ShellError ? err.message : `rm: ${why(err, n)}`);
      io.code = 1;
    }
  }
  return io.code;
});

def('echo', 'echo [-n] text…', 'Print the text (-n without a new line)', async (args, io) => {
  let n = false;
  if (args[0] === '-n') { n = true; args = args.slice(1); }
  io.out(args.join(' ') + (n ? '' : '\n'));
  return 0;
});

def('date', 'date', 'Show the date and time here', async (args, io, c) => {
  const d = c.sys.now ? c.sys.now() : new Date();
  const h12 = c.sys.clock24?.() === false;
  const s = d.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: h12, timeZoneName: 'short' });
  io.out(s + '\n');
  return 0;
});

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
def('cal', 'cal [month year]', 'Show a month (this one unless you name one, like cal 3 2027)', async (args, io, c) => {
  const now = c.sys.now ? c.sys.now() : new Date();
  let month = now.getMonth() + 1;
  let year = now.getFullYear();
  if (args.length) {
    const m = args[0].toLowerCase();
    const byName = MONTHS.findIndex((x) => m.length >= 3 && x.startsWith(m));
    month = byName >= 0 ? byName + 1 : Number(m);
    if (args[1] !== undefined) year = Number(args[1]);
    if (!Number.isInteger(month) || month < 1 || month > 12) throw new ShellError('cal: the month is a number from 1 to 12 (or a name), like cal 3 2027.');
    if (!Number.isInteger(year) || year < 1 || year > 9999) throw new ShellError('cal: the year is a number from 1 to 9999.');
  }
  const { text, todayAt } = calendar(year, month, now);
  if (!todayAt || !io.tty) { io.out(text); return 0; }
  io.out(text.slice(0, todayAt[0]));
  io.out(text.slice(todayAt[0], todayAt[1]), { cls: 'today' });
  io.out(text.slice(todayAt[1]));
  return 0;
});

def('whoami', 'whoami', 'Show your user name', async (args, io, c) => { io.out(c.sys.user.username + '\n'); return 0; });

def('who', 'who', 'Show the people online now', async (args, io, c) => {
  const users = await c.sys.presence();
  if (!users.length) { io.out('Nobody is online.\n'); return 0; }
  for (const u of users) io.out(u.displayName + (u.id === c.sys.user.id ? '  (you)' : '') + '\n');
  return 0;
});

function duration(sec) {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const parts = [];
  if (d) parts.push(d + (d === 1 ? ' day' : ' days'));
  if (h) parts.push(h + (h === 1 ? ' hour' : ' hours'));
  if (m || !parts.length) parts.push(m + (m === 1 ? ' minute' : ' minutes'));
  return parts.join(' ');
}

def('uptime', 'uptime', 'Show how long the Studiolo server has been up', async (args, io, c) => {
  const s = await c.sys.stats();
  const load = (s.cpu?.loadAverage || []).map((x) => x.toFixed(2)).join(', ');
  const online = s.users?.online ?? 0;
  io.out(`Studiolo up ${duration(s.server?.uptimeSeconds || 0)}, ${online} ${online === 1 ? 'person' : 'people'} online, load average ${load || 'unknown'}\n`);
  return 0;
});

def('df', 'df', 'Show how much of your space your files use', async (args, io, c) => {
  const u = await c.sys.fs.usage();
  const free = Math.max(0, (u.quota || 0) - (u.used || 0));
  const pct = u.quota ? Math.round((u.used / u.quota) * 1000) / 10 : 0;
  const row = [formatSize(u.used || 0), formatSize(free), formatSize(u.quota || 0), pct + '%', formatSize(u.trash || 0)];
  const head = ['Used', 'Free', 'Space', 'Use%', 'In Trash'];
  const w = head.map((h, k) => Math.max(h.length, row[k].length) + 2);
  io.out(head.map((h, k) => pad(h, w[k])).join('').trimEnd() + '\n');
  io.out(row.map((v, k) => pad(v, w[k])).join('').trimEnd() + '\n');
  return 0;
});

def('sort', 'sort [-r] [-n] [-u] [-f] [file…]', 'Sort lines (-r backwards, -n by number, -u once each, -f any case)', async (args, io, c) => {
  const { o, rest } = getopts('sort', args, 'rnuf');
  let lines = (await inputs(c, io, rest, 'sort')).flatMap((f) => splitLines(f.text));
  const key = (s) => (o.f ? s.toLowerCase() : s);
  const num = (s) => { const m = /^\s*[-+]?(\d+\.?\d*|\.\d+)/.exec(s); return m ? parseFloat(m[0]) : 0; };
  lines.sort(o.n ? (a, b) => num(a) - num(b) || (a < b ? -1 : a > b ? 1 : 0) : (a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
  if (o.r) lines.reverse();
  if (o.u) lines = lines.filter((l, k) => k === 0 || key(l) !== key(lines[k - 1]));
  io.out(joinLines(lines));
  return io.code;
});

def('uniq', 'uniq [-c] [-d] [-i] [file…]', 'Drop repeated lines that follow each other (-c counts them)', async (args, io, c) => {
  const { o, rest } = getopts('uniq', args, 'cdi');
  const lines = (await inputs(c, io, rest, 'uniq')).flatMap((f) => splitLines(f.text));
  const groups = [];
  for (const l of lines) {
    const g = groups[groups.length - 1];
    if (g && (o.i ? g.line.toLowerCase() === l.toLowerCase() : g.line === l)) g.n++;
    else groups.push({ line: l, n: 1 });
  }
  const shown = o.d ? groups.filter((g) => g.n > 1) : groups;
  const w = Math.max(1, ...shown.map((g) => String(g.n).length));
  io.out(joinLines(shown.map((g) => (o.c ? pad(g.n, Math.max(w, 4), true) + ' ' : '') + g.line)));
  return io.code;
});

def('history', 'history [N] [-c]', 'Show the commands you typed (kept on the server); -c forgets them', async (args, io, c) => {
  if (args[0] === '-c') { c.state.history.length = 0; await c.sys.saveHistory?.([]); io.out('History cleared.\n'); return 0; }
  const h = c.state.history;
  const n = args[0] ? Number(args[0]) : h.length;
  if (!Number.isInteger(n) || n < 0) throw new ShellError('history: give a whole number, like history 20.');
  const start = Math.max(0, h.length - n);
  const w = String(h.length).length;
  for (let k = start; k < h.length; k++) io.out(' ' + pad(k + 1, w, true) + '  ' + h[k] + '\n');
  return 0;
});

def('clear', 'clear', 'Clear the screen (Ctrl+L does it too)', async (args, io) => { io.clear = true; return 0; });

def('open', 'open path…', 'Open a file in its app, or a folder in Cabinet', async (args, io, c) => {
  if (!args.length) throw new ShellError('open: give a file or folder, like open "Welcome to Studiolo.md".');
  for (const n of args) {
    const p = c.resolve(n);
    try {
      const e = await c.sys.fs.stat(p);
      if (e.type === 'dir') await c.sys.openFolder(p);
      else {
        const r = await c.sys.openFile(p);
        if (r === null) { io.err(`open: no app here opens “${baseName(p)}”.`); io.code = 1; }
      }
    } catch (err) {
      io.err(`open: ${why(err, n)}`);
      io.code = 1;
    }
  }
  return io.code;
});

def('notify', 'notify title [text…]', 'Send yourself a notification', async (args, io, c) => {
  if (!args.length) throw new ShellError('notify: give a title, like notify "Tea is ready".');
  const [title, ...body] = args;
  await c.sys.notify({ title, body: body.join(' ') });
  io.out(`Sent you a notification: “${title}”.\n`);
  return 0;
});

def('calc', 'calc expression', 'Work out arithmetic: + - * / % ^, parentheses, sqrt() and more', async (args, io) => {
  io.out(formatNumber(calc(args.join(' '))) + '\n');
  return 0;
}, { noglob: true, more: ['calc (2 + 3) * 4', 'calc 2^10 % 1000', 'calc sqrt(2) * pi', 'Also abs round floor ceil sin cos tan ln log exp.'] });

def('theme', 'theme [day|lamplight|auto]', 'Show or change the theme', async (args, io, c) => {
  if (!args.length) { io.out(`The theme is ${c.sys.getTheme()}. Change it with theme day, theme lamplight or theme auto.\n`); return 0; }
  const v = args[0].toLowerCase();
  if (!['day', 'lamplight', 'auto'].includes(v)) throw new ShellError('theme: choose day, lamplight or auto.');
  await c.sys.setTheme(v);
  io.out(`The theme is now ${v}.\n`);
  return 0;
});

def('apps', 'apps', 'List the apps; type an id to open one', async (args, io, c) => {
  const apps = (await c.apps()).slice().sort((a, b) => a.id.localeCompare(b.id));
  const w = Math.max(...apps.map((a) => a.id.length)) + 2;
  for (const a of apps) {
    io.out(a.id, { app: a.id });
    io.out(' '.repeat(w - a.id.length) + a.name + (a.subtitle ? ' — ' + a.subtitle : '') + '\n');
  }
  return 0;
});

def('stat', 'stat path…', 'Show the details of a file or folder', async (args, io, c) => {
  if (!args.length) throw new ShellError('stat: give a file or folder, like stat notes.md.');
  const h12 = c.sys.clock24?.() === false;
  const when = (ms) => new Date(ms).toLocaleString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: h12 });
  for (const [k, n] of args.entries()) {
    try {
      const e = await c.sys.fs.stat(c.resolve(n));
      if (k) io.out('\n');
      io.out(`Name:     ${e.path === '/' ? '~' : e.name}\nPath:     ${e.path}\nKind:     ${e.type === 'dir' ? 'folder' : 'file' + (e.mime ? ' (' + e.mime + ')' : '')}\n`);
      if (e.type !== 'dir') io.out(`Size:     ${formatSize(e.size)}${e.size >= 1024 ? ` (${e.size} bytes)` : ''}\n`);
      if (e.mtime) io.out(`Modified: ${when(e.mtime)}\n`);
      if (e.ctime) io.out(`Created:  ${when(e.ctime)}\n`);
      if (e.starred) io.out('Starred:  yes\n');
      if (e.tags && e.tags.length) io.out(`Tags:     ${e.tags.join(', ')}\n`);
    } catch (err) {
      io.err(`stat: ${why(err, n)}`);
      io.code = 1;
    }
  }
  return io.code;
});

def('exit', 'exit', 'Close this Console window', async (args, io, c) => { await c.sys.close?.(); return 0; });

// ---------- running a line

function makeIO(stdin) {
  const io = {
    stdin,
    buf: '',
    spans: [],
    notes: [],
    errs: [],
    code: 0,
    tty: false,
    clear: false,
    out(text, attrs) {
      if (!text) return;
      if (attrs) io.spans.push({ from: io.buf.length, to: io.buf.length + text.length, ...attrs });
      io.buf += text;
    },
    err(text) { io.errs.push(text); },
    note(text) { io.notes.push(text); },
  };
  return io;
}

export function createShell(sys, init = {}) {
  const state = { cwd: init.cwd || '/', oldCwd: null, history: init.history || [], status: 0 };
  let appsCache = null;
  const c = {
    sys,
    state,
    resolve: (p) => normalize(p, state.cwd),
    columns: () => (sys.columns ? sys.columns() : 80),
    apps: async () => (appsCache ||= await sys.apps()),
  };
  const vars = () => ({ HOME: '/', USER: sys.user.username, PWD: state.cwd, '?': state.status });

  const VAR_RE = /\u0001([^\u0002]*)\u0002/g;
  const subst = (w) => {
    if (!w.text.includes('\u0001')) return w;
    const v = vars();
    const val = (n) => (v[n] === undefined || v[n] === null ? '' : String(v[n]));
    return { ...w, text: w.text.replace(VAR_RE, (_, n) => val(n)), pattern: w.pattern.replace(VAR_RE, (_, n) => val(n).replace(/[*?\\]/g, '\\$&')) };
  };

  async function expandWords(rawWords, noglobAfterFirst) {
    const argv = [];
    const words = rawWords.map(subst);
    for (let k = 0; k < words.length; k++) {
      const w = words[k];
      if (!w.glob || (k > 0 && noglobAfterFirst())) { argv.push(w.text); continue; }
      const hits = await expandGlob(w.pattern, state.cwd, sys);
      if (hits.length) argv.push(...hits);
      else argv.push(w.text);
    }
    return argv;
  }

  async function runPipeline(cmds, blocks) {
    let stdin = '';
    let status = 0;
    for (let k = 0; k < cmds.length; k++) {
      const cmd = cmds[k];
      const last = k === cmds.length - 1;
      const io = makeIO(stdin);
      let outTarget = null;
      let argv = [];
      try {
        let first = null;
        argv = await expandWords(cmd.words, () => {
          first ||= subst(cmd.words[0]).text;
          return !!COMMANDS[first]?.noglob;
        });
        for (const r of cmd.redirs) {
          const target = subst(r.word).text;
          if (r.op === '<') io.stdin = await readText(c, target);
          else outTarget = { name: target, append: r.op === '>>' };
        }
        io.tty = last && !outTarget;
        if (!argv.length) status = 0;
        else {
          const name = argv[0];
          const d = COMMANDS[name];
          if (d) {
            const r = await d.run(argv.slice(1), io, c);
            status = typeof r === 'number' ? r : io.code;
          } else {
            const app = (await c.apps()).find((a) => a.id === name);
            if (app) {
              if (argv[1]) {
                const p = c.resolve(argv[1]);
                await c.sys.fs.stat(p).catch((err) => { throw new ShellError(`${name}: ${why(err, argv[1])}`); });
                await sys.openFile(p, { app: app.id });
              } else await sys.openApp(app.id, {});
              status = 0;
            } else {
              io.err(`${name}: there is no such command. Type help to see them all.`);
              status = 127;
            }
          }
        }
      } catch (err) {
        const name = argv[0] || '';
        io.err(err instanceof ShellError ? err.message : `${name ? name + ': ' : ''}${why(err)}`);
        status = err instanceof ShellError ? 1 : 1;
      }
      if (outTarget) {
        const p = c.resolve(outTarget.name);
        try {
          const e = await statOrNull(c, p);
          if (e && e.type === 'dir') throw new ShellError(`“${outTarget.name}” is a folder, so Console cannot write into it.`);
          let text = io.buf;
          if (outTarget.append && e) text = (await c.sys.fs.read(p)) + text;
          await c.sys.fs.write(p, text, { overwrite: true });
        } catch (err) {
          io.err(err instanceof ShellError ? err.message : `Could not write “${outTarget.name}”: ${why(err)}`);
          status = 1;
        }
      }
      for (const e of io.errs) blocks.push({ kind: 'err', text: e });
      if (last && !outTarget && io.buf) blocks.push({ kind: 'out', text: io.buf, spans: io.spans });
      for (const n of io.notes) if (last) blocks.push({ kind: 'note', text: n });
      if (io.clear) { blocks.length = 0; blocks.cleared = true; }
      stdin = outTarget ? '' : io.buf;
    }
    return status;
  }

  async function run(line) {
    const blocks = [];
    const trimmed = line.trim();
    if (!trimmed) return { blocks, clear: false };
    let list;
    try {
      list = parse(line);
    } catch (err) {
      if (!(err instanceof ShellError)) throw err;
      state.status = 2;
      return { blocks: [{ kind: 'err', text: err.message }], clear: false };
    }
    let status = state.status;
    for (let i = 0; i < list.length; i++) {
      const prev = i ? list[i - 1].next : null;
      if (prev === '&&' && status !== 0) continue;
      if (prev === '||' && status === 0) continue;
      status = await runPipeline(list[i].pipeline, blocks);
      state.status = status;
    }
    return { blocks, clear: !!blocks.cleared, status };
  }

  return { state, run, complete: (line, cursor) => complete(line, cursor, c) };
}

// ---------- Tab completion

// The word under the cursor: where it starts, its text without quotes, an open quote, command position.
export function currentWord(before) {
  let start = 0;
  let text = '';
  let quote = null;
  let cmdPos = true;
  let inWord = false;
  let tilde = false;
  let cmd = null;
  for (let i = 0; i < before.length; i++) {
    const ch = before[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === '\\' && quote === '"' && i + 1 < before.length) text += before[++i];
      else text += ch;
      continue;
    }
    if (ch === ' ' || ch === '\t') {
      if (inWord && cmdPos) cmd = text;
      if (inWord) cmdPos = false;
      inWord = false;
      text = '';
      tilde = false;
      start = i + 1;
      continue;
    }
    if ('|;&<>'.includes(ch)) {
      if (inWord && cmdPos) cmd = text;
      cmdPos = '|;&'.includes(ch);
      if (cmdPos) cmd = null;
      inWord = false;
      text = '';
      tilde = false;
      start = i + 1;
      continue;
    }
    if (!inWord) { inWord = true; start = i; if (ch === '~') tilde = true; }
    if (ch === "'" || ch === '"') { quote = ch; continue; }
    if (ch === '\\' && i + 1 < before.length) { text += before[++i]; continue; }
    text += ch;
  }
  return { start, text, quote, cmdPos, tilde, cmd };
}

function quoteFor(s, quote, close) {
  if (quote === '"') return '"' + s.replace(/(["\\$`])/g, '\\$1') + (close ? '"' : '');
  if (quote === "'") return "'" + s.replace(/'/g, "'\\''") + (close ? "'" : '');
  return s.replace(/([\s'"\\|&;<>*?$#()])/g, '\\$1');
}

function commonPrefix(list) {
  if (!list.length) return '';
  let p = list[0];
  for (const s of list) while (!s.startsWith(p)) p = p.slice(0, -1);
  return p;
}

export async function complete(line, cursor, c) {
  const before = line.slice(0, cursor);
  const after = line.slice(cursor);
  const w = currentWord(before);
  const put = (word, choices = null) => {
    const nl = line.slice(0, w.start) + word + after;
    return { line: nl, cursor: w.start + word.length, choices };
  };
  const words = w.cmd === 'theme' ? ['auto', 'day', 'lamplight'] : null;
  if ((w.cmdPos || w.cmd === 'help' || words) && !w.text.includes('/') && !w.quote && !w.tilde) {
    const pool = words || [...new Set([...commandNames(), ...(await c.apps()).map((a) => a.id)])];
    const names = pool.filter((n) => n.startsWith(w.text)).sort();
    if (!names.length) return { line, cursor, choices: [] };
    if (names.length === 1) return put(names[0] + ' ');
    const pre = commonPrefix(names);
    if (pre.length > w.text.length) return put(pre);
    return { line, cursor, choices: names };
  }
  let typed = w.text;
  let lead = '';
  if (w.tilde) {
    // "~" or "~/x": keep the ~/ as typed and complete under home.
    lead = '~/';
    typed = typed.replace(/^~\/?/, '');
  }
  const slash = typed.lastIndexOf('/');
  const dirPart = slash >= 0 ? typed.slice(0, slash + 1) : '';
  const basePart = slash >= 0 ? typed.slice(slash + 1) : typed;
  const dirPath = w.tilde ? normalize(dirPart || '.', '/') : normalize(dirPart || '.', c.state.cwd);
  let entries;
  try {
    entries = await c.sys.fs.list(dirPath);
  } catch {
    return { line, cursor, choices: [] };
  }
  const hits = entries.filter((e) => e.name.startsWith(basePart) && (basePart.startsWith('.') || !e.name.startsWith('.')));
  const quoted = (s, close) => lead + quoteFor(s, w.quote, close);
  if (!hits.length) return { line, cursor, choices: [] };
  if (hits.length === 1) {
    const e = hits[0];
    const full = dirPart + e.name + (e.type === 'dir' ? '/' : '');
    return put(quoted(full, e.type !== 'dir') + (e.type === 'dir' ? '' : ' '));
  }
  const pre = commonPrefix(hits.map((e) => e.name));
  if (pre.length > basePart.length) return put(quoted(dirPart + pre, false));
  return { line, cursor, choices: hits.map((e) => e.name + (e.type === 'dir' ? '/' : '')) };
}
