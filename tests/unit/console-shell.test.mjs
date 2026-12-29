// Unit tests for the Console interpreter (web/apps/console/shell.js) over an in-memory files API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createShell, parse, tokenize, normalize, calc, globToRegExp, currentWord, calendar } from '../../web/apps/console/shell.js';

function fakeSys(files = {}) {
  // files: { '/path': 'text' | null (folder) }
  const store = new Map([['/', null]]);
  for (const [p, v] of Object.entries(files)) store.set(p, v);
  const err = (status, message) => Object.assign(new Error(message), { status });
  const parent = (p) => p.slice(0, p.lastIndexOf('/')) || '/';
  const entry = (p) => {
    const v = store.get(p);
    return { name: p.split('/').pop(), path: p, type: v === null ? 'dir' : 'file', size: v === null ? 0 : Buffer.byteLength(v), mtime: 0, mime: p.endsWith('.png') ? 'image/png' : 'text/plain' };
  };
  const trashed = [];
  const notes = [];
  const opened = [];
  const sys = {
    user: { id: 'u1', username: 'demo', displayName: 'Demo' },
    now: () => new Date(2026, 11, 29, 9, 30),
    columns: () => 80,
    trashed, notes, opened, store,
    fs: {
      async list(p) {
        if (!store.has(p)) throw err(404, 'Not found');
        if (store.get(p) !== null) throw err(400, 'Not a folder');
        const kids = [...store.keys()].filter((k) => k !== p && parent(k) === p).map(entry);
        return kids.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1));
      },
      async stat(p) { if (!store.has(p)) throw err(404, 'Not found'); return entry(p); },
      async read(p) { if (!store.has(p)) throw err(404, 'Not found'); return store.get(p); },
      async write(p, text, { overwrite } = {}) {
        if (!store.has(parent(p))) throw err(404, 'Not found');
        if (store.has(p) && !overwrite) throw err(409, 'A file with that name already exists.');
        store.set(p, text);
        return entry(p);
      },
      async mkdir(p, parents) {
        if (store.has(p)) throw err(409, 'That name is taken.');
        if (!store.has(parent(p))) { if (!parents) throw err(404, 'Not found'); await sys.fs.mkdir(parent(p), true); }
        store.set(p, null);
      },
      async move(from, to) {
        for (const k of [...store.keys()]) if (k === from || k.startsWith(from + '/')) { store.set(to + k.slice(from.length), store.get(k)); store.delete(k); }
      },
      async copy(from, to) {
        if (store.has(to)) throw err(409, 'That name is taken.');
        for (const k of [...store.keys()]) if (k === from || k.startsWith(from + '/')) store.set(to + k.slice(from.length), store.get(k));
      },
      async trash(p) { trashed.push(p); for (const k of [...store.keys()]) if (k === p || k.startsWith(p + '/')) store.delete(k); },
      async usage() { return { used: 2048, quota: 1024 * 1024 * 1024, trash: 0 }; },
    },
    stats: async () => ({ server: { uptimeSeconds: 3725 }, cpu: { loadAverage: [0.1, 0.2, 0.3] }, users: { online: 2 } }),
    presence: async () => [{ id: 'u1', displayName: 'Demo' }, { id: 'u2', displayName: 'Ana' }],
    apps: async () => [{ id: 'folio', name: 'Folio', subtitle: 'Documents' }, { id: 'cabinet', name: 'Cabinet', subtitle: 'Files' }],
    notify: async (n) => notes.push(n),
    openFile: async (p, o) => { opened.push(['file', p, o?.app]); return 'w1'; },
    openFolder: async (p) => opened.push(['folder', p]),
    openApp: async (id) => opened.push(['app', id]),
    theme: 'auto',
    getTheme: () => sys.theme,
    setTheme: async (v) => { sys.theme = v; },
    saveHistory: async () => {},
  };
  return sys;
}

const SAMPLE = {
  '/Documents': null,
  '/Documents/Welcome to Studiolo.md': '# Welcome to Studiolo\nStudiolo is a study.\nThe STUDIOLO cabinet.\nNothing here.\n',
  '/Documents/notes.txt': 'b\na\na\nc\n',
  '/Documents/Letters': null,
  '/Documents/Letters/ana.md': 'Dear Ana\n',
  '/Pictures': null,
  '/Pictures/cat.png': 'PNG\u0000',
  '/todo.txt': 'tea\nbread\n',
  '/.hidden': 'x\n',
};

async function sh(cmdline, sys = fakeSys(SAMPLE), cwd = '/') {
  const s = createShell(sys, { cwd });
  const r = await s.run(cmdline);
  const out = r.blocks.filter((b) => b.kind === 'out').map((b) => b.text).join('');
  const err = r.blocks.filter((b) => b.kind === 'err').map((b) => b.text).join('\n');
  return { out, err, r, s, sys };
}

test('tokenize: quotes, escapes, operators, tilde', () => {
  const words = (l) => tokenize(l).map((t) => (t.word ? t.word.text : t.op));
  assert.deepEqual(words('cat "Welcome to Studiolo.md" | grep -i x'), ['cat', 'Welcome to Studiolo.md', '|', 'grep', '-i', 'x']);
  assert.deepEqual(words("echo 'a  b' c\\ d \"e\\\"f\""), ['echo', 'a  b', 'c d', 'e"f']);
  assert.deepEqual(words('a>b>>c;d&&e||f<g'), ['a', '>', 'b', '>>', 'c', ';', 'd', '&&', 'e', '||', 'f', '<', 'g']);
  assert.deepEqual(words('cd ~/Documents ~ a~b'), ['cd', '/Documents', '/', 'a~b']);
  assert.deepEqual(words('echo hi # a comment'), ['echo', 'hi']);
  assert.equal(tokenize('ls *.md')[1].word.glob, true);
  assert.equal(tokenize('ls "*.md"')[1].word.glob, false);
  assert.equal(tokenize('ls "a*"b*')[1].word.pattern, 'a\\*b*');
  assert.throws(() => tokenize('echo "open'), /never closed/);
  assert.throws(() => tokenize('ls &'), /background/);
});

test('parse: pipelines, lists and errors in plain words', () => {
  const l = parse('ls | wc -l && echo ok; echo done > f.txt');
  assert.equal(l.length, 3);
  assert.equal(l[0].pipeline.length, 2);
  assert.equal(l[0].next, '&&');
  assert.equal(l[2].pipeline[0].redirs[0].op, '>');
  assert.throws(() => parse('| ls'), /no command before/);
  assert.throws(() => parse('ls |'), /no command after/);
  assert.throws(() => parse('echo >'), /needs a file name/);
  assert.doesNotThrow(() => parse('ls;'));
});

test('paths and globs', () => {
  assert.equal(normalize('../a/./b', '/x/y'), '/x/a/b');
  assert.equal(normalize('../../..', '/x'), '/');
  assert.ok(globToRegExp('*.md').test('a.md'));
  assert.ok(!globToRegExp('*.md').test('a.mdx'));
  assert.ok(globToRegExp('?.txt').test('a.txt'));
  assert.ok(!globToRegExp('\\*.txt').test('a.txt'));
});

test('ls, -l, -a, paths and globs', async () => {
  let { out } = await sh('ls');
  assert.match(out, /Documents\//);
  assert.match(out, /todo\.txt/);
  assert.doesNotMatch(out, /\.hidden/);
  ({ out } = await sh('ls -a'));
  assert.match(out, /\.hidden/);
  ({ out } = await sh('ls -l Documents'));
  assert.match(out, /^d +- +.+Letters\/$/m);
  assert.match(out, /^- +\d+ B +.+notes\.txt$/m);
  ({ out } = await sh('ls Documents/*.txt'));
  assert.equal(out, 'Documents/notes.txt\n');
  ({ out } = await sh('ls *.txt', undefined, '/Documents'));
  assert.equal(out, 'notes.txt\n');
  const r = await sh('ls *.zip');
  assert.match(r.err, /nothing matches “\*\.zip”/);
  const r2 = await sh('ls nope');
  assert.match(r2.err, /there is no file or folder called “nope”/);
  // Piped, one name per line.
  ({ out } = await sh('ls Documents | wc -l'));
  assert.equal(out, '3\n');
});

test('ls output carries clickable paths', async () => {
  const { r } = await sh('ls Documents');
  const spans = r.blocks[0].spans;
  assert.ok(spans.some((s) => s.path === '/Documents/notes.txt' && !s.dir));
  assert.ok(spans.some((s) => s.path === '/Documents/Letters' && s.dir));
});

test('cd with .., ~, - and errors; pwd', async () => {
  const sys = fakeSys(SAMPLE);
  const s = createShell(sys);
  await s.run('cd Documents');
  assert.equal(s.state.cwd, '/Documents');
  await s.run('cd Letters; cd ..');
  assert.equal(s.state.cwd, '/Documents');
  await s.run('cd ~');
  assert.equal(s.state.cwd, '/');
  const back = await s.run('cd -');
  assert.equal(s.state.cwd, '/Documents');
  assert.equal(back.blocks[0].text, '~/Documents\n');
  await s.run('cd');
  assert.equal(s.state.cwd, '/');
  let r = await s.run('cd todo.txt');
  assert.match(r.blocks[0].text, /is a file, not a folder/);
  r = await s.run('cd nowhere');
  assert.match(r.blocks[0].text, /there is no folder called “nowhere”/);
  r = await s.run('cd ~/Documents && pwd');
  assert.equal(r.blocks[0].text, '/Documents\n');
});

test('the card pipeline: cat | grep -i | wc -l', async () => {
  const { out } = await sh('cat "Welcome to Studiolo.md" | grep -i studiolo | wc -l', undefined, '/Documents');
  assert.equal(out, '3\n');
});

test('redirection > and >>, then cat', async () => {
  const sys = fakeSys(SAMPLE);
  const s = createShell(sys);
  let r = await s.run('echo hello > note.txt');
  assert.equal(r.blocks.length, 0);
  assert.equal(sys.store.get('/note.txt'), 'hello\n');
  await s.run('echo again >> note.txt');
  r = await s.run('cat note.txt');
  assert.equal(r.blocks[0].text, 'hello\nagain\n');
  await s.run('echo new > note.txt');
  assert.equal(sys.store.get('/note.txt'), 'new\n');
  r = await s.run('echo x > Documents');
  assert.match(r.blocks[0].text, /is a folder/);
  r = await s.run('sort < Documents/notes.txt');
  assert.equal(r.blocks[0].text, 'a\na\nb\nc\n');
  r = await s.run('ls *.txt');
  assert.match(r.blocks[0].text, /note\.txt +todo\.txt/);
});

test('; && || and $?', async () => {
  let { out } = await sh('false_cmd && echo no; echo yes');
  assert.equal(out, 'yes\n');
  ({ out } = await sh('cat nope || echo fallback'));
  assert.equal(out, 'fallback\n');
  ({ out } = await sh('grep zzz todo.txt; echo $?'));
  assert.equal(out, '1\n');
  ({ out } = await sh('echo "$USER in $PWD"'));
  assert.equal(out, 'demo in /\n');
});

test('cat, head, tail, wc options', async () => {
  let { out } = await sh('head -n 2 "Documents/Welcome to Studiolo.md"');
  assert.equal(out, '# Welcome to Studiolo\nStudiolo is a study.\n');
  ({ out } = await sh('tail -1 todo.txt'));
  assert.equal(out, 'bread\n');
  ({ out } = await sh('wc -w todo.txt'));
  assert.equal(out, '2 todo.txt\n');
  ({ out } = await sh('wc todo.txt Documents/notes.txt'));
  assert.match(out, /^ 2  2 10 todo.txt\n 4  4  8 Documents\/notes.txt\n 6  6 18 total\n$/);
  ({ out } = await sh('echo héllo | wc -c'));
  assert.equal(out, '7\n');
  const r = await sh('cat Pictures/cat.png');
  assert.match(r.err, /not a text file/);
  const r2 = await sh('cat Documents');
  assert.match(r2.err, /is a folder/);
});

test('grep -i -n -v, several files, -c, -r', async () => {
  let { out } = await sh('grep -n tea todo.txt');
  assert.equal(out, '1:tea\n');
  ({ out } = await sh('grep -v tea todo.txt'));
  assert.equal(out, 'bread\n');
  ({ out } = await sh('grep a todo.txt Documents/notes.txt'));
  assert.equal(out, 'todo.txt:tea\ntodo.txt:bread\nDocuments/notes.txt:a\nDocuments/notes.txt:a\n');
  ({ out } = await sh('grep -c a Documents/notes.txt'));
  assert.equal(out, '2\n');
  ({ out } = await sh('grep -r -i dear .'));
  assert.equal(out, 'Documents/Letters/ana.md:Dear Ana\n');
  const { r } = await sh('grep -i studiolo "Documents/Welcome to Studiolo.md"');
  assert.ok(r.blocks[0].spans.filter((s) => s.cls === 'match').length >= 3);
  const r2 = await sh('grep x Documents');
  assert.match(r2.err, /use grep -r/);
});

test('find and tree', async () => {
  let { out } = await sh('find . -name "*.md"');
  assert.equal(out, './Documents/Letters/ana.md\n./Documents/Welcome to Studiolo.md\n');
  ({ out } = await sh('find Documents -type d'));
  assert.equal(out, 'Documents\nDocuments/Letters\n');
  ({ out } = await sh('tree Documents'));
  assert.equal(out, 'Documents\n├── Letters\n│   └── ana.md\n├── notes.txt\n└── Welcome to Studiolo.md\n\n1 folder, 3 files\n');
});

test('mkdir -p, touch, cp -r, mv, rm to the Trash', async () => {
  const sys = fakeSys(SAMPLE);
  const s = createShell(sys);
  let r = await s.run('mkdir a/b');
  assert.match(r.blocks[0].text, /mkdir -p/);
  await s.run('mkdir -p a/b');
  assert.equal(sys.store.get('/a/b'), null);
  await s.run('touch a/b/x.txt');
  assert.equal(sys.store.get('/a/b/x.txt'), '');
  r = await s.run('cp a b');
  assert.match(r.blocks[0].text, /cp -r/);
  await s.run('cp -r a b');
  assert.equal(sys.store.get('/b/b/x.txt'), '');
  await s.run('cp todo.txt Documents');
  assert.equal(sys.store.get('/Documents/todo.txt'), 'tea\nbread\n');
  await s.run('mv todo.txt list.txt');
  assert.ok(!sys.store.has('/todo.txt') && sys.store.has('/list.txt'));
  r = await s.run('rm a');
  assert.match(r.blocks[0].text, /rm -r/);
  r = await s.run('rm list.txt');
  assert.equal(r.blocks[0].text, 'Moved “list.txt” to the Trash.\n');
  assert.deepEqual(sys.trashed, ['/list.txt']);
  r = await s.run('rm -r ~');
  assert.match(r.blocks[0].text, /will not/);
  r = await s.run('rm -f nothing-here');
  assert.equal(r.blocks.length, 0);
});

test('sort, uniq, echo, history', async () => {
  let { out } = await sh('sort Documents/notes.txt | uniq -c');
  assert.equal(out, '   2 a\n   1 b\n   1 c\n');
  ({ out } = await sh('sort -r Documents/notes.txt'));
  assert.equal(out, 'c\nb\na\na\n');
  ({ out } = await sh('echo 10 9 100 > n.txt; tr; cat n.txt'));
  assert.equal(out, '10 9 100\n');
  const sys = fakeSys({ '/n.txt': '10\n9\n100\n' });
  ({ out } = await sh('sort -n n.txt', sys));
  assert.equal(out, '9\n10\n100\n');
  ({ out } = await sh('echo -n hi'));
  assert.equal(out, 'hi');
  const s = createShell(fakeSys(), { history: ['ls', 'pwd'] });
  const r = await s.run('history');
  assert.equal(r.blocks[0].text, ' 1  ls\n 2  pwd\n');
});

test('calc', () => {
  assert.equal(calc('(2 + 3) * 4'), 20);
  assert.equal(calc('2^3^2'), 512);
  assert.equal(calc('-2^2'), -4);
  assert.equal(calc('10 % 4'), 2);
  assert.equal(calc('sqrt(16) + 1'), 5);
  assert.ok(Math.abs(calc('pi') - Math.PI) < 1e-12);
  assert.throws(() => calc('1/0'), /division by zero/);
  assert.throws(() => calc('(1+2'), /never closed/);
  assert.throws(() => calc('2 +'), /ends too early/);
});

test('calc is not globbed and prints a tidy number', async () => {
  let { out } = await sh('calc 2*3 + 0.1 + 0.2');
  assert.equal(out, '6.3\n');
  ({ out } = await sh('calc (1+2)*3'));
  assert.equal(out, '9\n');
});

test('cal draws the month and marks today', async () => {
  const { text, todayAt } = calendar(2026, 12, new Date(2026, 11, 29));
  assert.match(text, /December 2026/);
  assert.match(text, /^Su Mo Tu We Th Fr Sa$/m);
  assert.match(text, /^ {7}1 {2}2 {2}3 {2}4 {2}5$/m);
  assert.equal(text.slice(todayAt[0], todayAt[1]), '29');
  const { out } = await sh('cal 3 2027');
  assert.match(out, /March 2027/);
  assert.match(out, /^ {4}1 {2}2 {2}3 {2}4 {2}5 {2}6$/m);
  const r = await sh('cal 13 2027');
  assert.match(r.err, /1 to 12/);
});

test('who, whoami, uptime, df, theme, notify, open, apps, app id', async () => {
  const sys = fakeSys(SAMPLE);
  const s = createShell(sys);
  const out = async (l) => (await s.run(l)).blocks.map((b) => b.text).join('');
  assert.equal(await out('whoami'), 'demo\n');
  assert.equal(await out('who'), 'Demo  (you)\nAna\n');
  assert.match(await out('uptime'), /up 1 hour 2 minutes, 2 people online, load average 0\.10, 0\.20, 0\.30/);
  assert.match(await out('df'), /Used +Free/);
  await s.run('theme lamplight');
  assert.equal(sys.theme, 'lamplight');
  assert.match(await out('theme dusk'), /choose day, lamplight or auto/);
  await s.run('notify "Tea is ready" in five minutes');
  assert.deepEqual(sys.notes[0], { title: 'Tea is ready', body: 'in five minutes' });
  await s.run('open todo.txt; open Documents');
  assert.deepEqual(sys.opened, [['file', '/todo.txt', undefined], ['folder', '/Documents']]);
  await s.run('folio; folio todo.txt');
  assert.deepEqual(sys.opened.slice(2), [['app', 'folio'], ['file', '/todo.txt', 'folio']]);
  assert.match(await out('apps'), /cabinet +Cabinet — Files/);
  assert.match(await out('nonsense'), /there is no such command/);
  assert.match(await out('help'), /grep/);
  assert.match(await out('help ls'), /ls \[-l\]/);
});

test('Tab completion: commands, paths with spaces, quotes, ~ and choices', async () => {
  const sys = fakeSys(SAMPLE);
  const s = createShell(sys);
  let c = await s.complete('gr', 2);
  assert.equal(c.line, 'grep ');
  c = await s.complete('c', 1);
  assert.ok(c.choices.includes('cat') && c.choices.includes('cd') && c.choices.includes('cabinet'));
  c = await s.complete('cd Doc', 6);
  assert.equal(c.line, 'cd Documents/');
  c = await s.complete('cat Documents/W', 15);
  assert.equal(c.line, 'cat Documents/Welcome\\ to\\ Studiolo.md ');
  c = await s.complete('cat "Documents/W', 16);
  assert.equal(c.line, 'cat "Documents/Welcome to Studiolo.md" ');
  c = await s.complete('ls ~/Pi', 7);
  assert.equal(c.line, 'ls ~/Pictures/');
  c = await s.complete('ls Documents/', 13);
  assert.deepEqual(c.choices, ['Letters/', 'notes.txt', 'Welcome to Studiolo.md']);
  c = await s.complete('cat todo.txt | gr', 17);
  assert.equal(c.line, 'cat todo.txt | grep ');
  assert.equal(currentWord('echo "a b').quote, '"');
});

test('a second account sees only its own files', async () => {
  const a = fakeSys(SAMPLE);
  const b = fakeSys({ '/Mine': null });
  await createShell(a).run('echo secret > a.txt');
  const r = await createShell(b).run('ls; cat a.txt');
  assert.match(r.blocks.map((x) => x.text).join(''), /Mine/);
  assert.match(r.blocks.find((x) => x.kind === 'err').text, /no file or folder called “a.txt”/);
});

test('review fixes: tail -n +N, cp/mv into a missing folder/, rm . and .., mkdir -p over a file', async () => {
  let { out } = await sh('tail -n +2 Documents/notes.txt');
  assert.equal(out, 'a\na\nc\n');
  const sys = fakeSys(SAMPLE);
  const s = createShell(sys);
  let r = await s.run('mv todo.txt NewFolder/');
  assert.match(r.blocks[0].text, /no folder called “NewFolder\/”/);
  assert.ok(sys.store.has('/todo.txt') && !sys.store.has('/NewFolder'));
  r = await s.run('cp todo.txt Documents/notes.txt/');
  assert.match(r.blocks[0].text, /is a file, not a folder/);
  await s.run('cd Documents');
  r = await s.run('rm -r .');
  assert.match(r.blocks[0].text, /folder you are in/);
  r = await s.run('rm -r ..');
  assert.match(r.blocks[0].text, /will not move your whole home/);
  r = await s.run('mv . elsewhere');
  assert.match(r.blocks[0].text, /folder you are in/);
  assert.ok(sys.store.has('/Documents'));
  // mkdir -p over a file reports the server's refusal; over a folder it stays quiet.
  sys.fs.mkdir = async (p) => { if (sys.store.has(p)) throw Object.assign(new Error('That name is taken.'), { status: 409 }); throw Object.assign(new Error('“notes.txt” is a file, so a folder cannot go inside it.'), { status: 409 }); };
  r = await s.run('mkdir -p notes.txt/sub');
  assert.match(r.blocks[0].text, /is a file/);
  r = await s.run('mkdir -p Letters');
  assert.equal(r.blocks.length, 0);
});

test('stat, and Tab completes help and theme arguments', async () => {
  const { out } = await sh('stat todo.txt Documents');
  assert.match(out, /^Name: +todo\.txt$/m);
  assert.match(out, /^Kind: +file \(text\/plain\)$/m);
  assert.match(out, /^Size: +10 B$/m);
  assert.match(out, /^Kind: +folder$/m);
  const r = await sh('stat nope');
  assert.match(r.err, /no file or folder called “nope”/);
  const s = createShell(fakeSys(SAMPLE));
  assert.equal((await s.complete('help gr', 7)).line, 'help grep ');
  assert.equal((await s.complete('theme la', 8)).line, 'theme lamplight ');
  assert.equal((await s.complete('ls | help tr', 12)).line, 'ls | help tree ');
  assert.equal((await s.complete('cat Doc', 7)).line, 'cat Documents/');
  assert.equal(currentWord('ls -l Doc').cmd, 'ls');
});

test('ls -R lists every folder inside', async () => {
  const { out } = await sh('ls -R Documents');
  assert.match(out, /^Documents:\nLetters\/ +notes\.txt +Welcome to Studiolo\.md\n\nDocuments\/Letters:\nana\.md\n$/);
});

