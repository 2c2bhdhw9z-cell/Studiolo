// Scacchi: chess against the computer or a friend on the same screen, saved per person on the server.
import { html, useEffect, useMemo, useRef, useState } from '/os/lib.js';
import { Button, IconButton, Dialog, Segmented, Select, confirm, toast } from '/ui/index.js';
import { openFileDialog, saveFileDialog } from '/ui/files.js';
import { clientId } from '/os/api.js';
import {
  START_FEN, replay, gameStatus, legalMoves, toSAN, toFEN, whyIllegal, colorOf, typeOf, sqName,
  kingSquare, material, toPGN, parsePGN, makeMove, moveFromSAN,
} from './rules.js';
import { LEVELS } from './ai.js';
import { PUZZLES } from './puzzles.js';
import { Piece, PieceIcon } from './pieces.js';

const COLL = '/api/data/chess/games';
const enc = encodeURIComponent;
const LEVEL_OPTIONS = Object.entries(LEVELS).map(([value, l]) => ({ value, label: l.label }));
const SIDE = { w: 'White', b: 'Black' };
const newId = () => 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function playerNames(g, me) {
  if (g.mode === 'computer') {
    const cpu = `Scacchi (${(LEVELS[g.level] || LEVELS.journeyman).label})`;
    return g.human === 'w' ? { w: me, b: cpu } : { w: cpu, b: me };
  }
  if (g.mode === 'puzzle') return { w: me, b: 'Puzzle' };
  return { w: g.white || 'White', b: g.black || 'Black' };
}

function makeGame({ mode = 'computer', human = 'w', level = 'journeyman', startFen = START_FEN, puzzle } = {}) {
  return { id: newId(), mode, human, level, startFen, sans: [], result: '*', reason: null, status: 'playing', startedAt: Date.now(), endedAt: null, puzzle };
}

function endText(g, names) {
  if (g.reason === 'resign') {
    const winner = g.result === '1-0' ? 'w' : 'b';
    return `${SIDE[winner === 'w' ? 'b' : 'w']} resigned — ${SIDE[winner]} wins`;
  }
  if (g.reason === 'agreed') return 'Draw agreed';
  if (g.reason === 'abandoned') return 'Not finished';
  return null;
}

const pgnDate = (ms) => { const d = new Date(ms || Date.now()); return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`; };
const resultLabel = (r) => (r === '1/2-1/2' ? '½–½' : r === '*' ? 'unfinished' : r.replace('-', '–'));

export default function Scacchi({ win, os, args }) {
  const me = os.user.displayName || os.user.username;
  const [game, setGame] = useState(null); // the person's current game (saved), or null while loading
  const [file, setFile] = useState(null); // a game opened for replay: { title, path?, startFen, sans, result, headers }
  const [view, setView] = useState(null); // plies shown while reviewing (null = the latest position)
  const [selected, setSelected] = useState(-1);
  const [drag, setDrag] = useState(null);
  const [promo, setPromo] = useState(null);
  const [note, setNote] = useState('');
  const [thinking, setThinking] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [saveState, setSaveState] = useState('');
  const [dialog, setDialog] = useState(null);
  const [games, setGames] = useState([]);
  const [loadError, setLoadError] = useState('');
  const svgRef = useRef();
  const dragRef = useRef(null);
  const workerRef = useRef(null);
  const reqRef = useRef(0);
  const saveRef = useRef({ busy: false, pending: null });
  const gameRef = useRef(null);
  gameRef.current = game;

  // ---------- loading and saving ----------
  async function loadGames() {
    const { items } = await os.api.get(COLL);
    setGames(items);
    return items;
  }
  useEffect(() => {
    let live = true;
    loadGames().then((items) => {
      if (!live) return;
      const current = items.filter((g) => g.status === 'playing' && g.mode !== 'puzzle').sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
      const g = current || makeGame();
      setGame(g);
      setFlipped(g.mode === 'computer' && g.human === 'b');
    }).catch((err) => { if (live) setLoadError(err.message || 'Could not load your games.'); });
    return () => { live = false; };
  }, []);

  async function save(g) {
    if (!g || g.mode === 'puzzle') return;
    const q = saveRef.current;
    q.pending = g;
    if (q.busy) return;
    q.busy = true;
    setSaveState('saving');
    let failed = false;
    while (q.pending) {
      const item = q.pending;
      q.pending = null;
      const { createdAt, updatedAt, rev, ...body } = item;
      try { await os.api.put(`${COLL}/${enc(item.id)}`, body); failed = false; }
      catch (err) { failed = true; toast(`Could not save the game: ${err.message}`, { kind: 'error' }); }
    }
    q.busy = false;
    setSaveState(failed ? 'error' : 'saved');
    loadGames().catch(() => {});
  }

  useEffect(() => os.events.on('data.changed', (e) => {
    if (e.app !== 'chess' || e.collection !== 'games' || e.origin === clientId) return;
    loadGames().catch(() => {});
    const g = gameRef.current;
    if (g && e.item && e.item.id === g.id && e.op !== 'delete' && !saveRef.current.busy) {
      reqRef.current++;
      setThinking(false);
      setGame({ ...g, ...e.item });
      setView(null);
    }
  }), []);

  // ---------- documents (.pgn) ----------
  async function openPath(p) {
    try {
      const res = await fetch(`/api/fs/read?path=${enc(p)}`, { credentials: 'same-origin', headers: { 'X-Requested-With': 'studiolo' } });
      if (!res.ok) throw new Error(res.status === 404 ? 'That file is no longer there.' : `The server said ${res.status}.`);
      const parsed = parsePGN(await res.text());
      const r = replay(parsed.startFen, parsed.sans);
      if (r.error) toast(`${r.error.message} The game is shown up to that move.`, { kind: 'warning' });
      setFile({ title: p.split('/').pop(), path: p, startFen: parsed.startFen, sans: r.moves.map((m) => m.san), result: parsed.result, headers: parsed.headers });
      setView(0);
      setSelected(-1);
      const h = parsed.headers;
      setFlipped(false);
      if (h.White || h.Black) setNote('');
    } catch (err) {
      toast(`Could not open ${p.split('/').pop()}: ${err.message}`, { kind: 'error' });
      win.setArgs({});
    }
  }
  useEffect(() => { if (args && args.path) openPath(args.path); else setFile(null); }, [args && args.path]);
  useEffect(() => { win.setTitle(file ? `Scacchi — ${file.title}` : 'Scacchi'); }, [file && file.title]);

  function closeFile() {
    setFile(null);
    setView(null);
    if (args && args.path) win.setArgs({});
    const g = gameRef.current;
    setFlipped(!!g && g.mode === 'computer' && g.human === 'b');
  }

  // ---------- the position on screen ----------
  const shown = file || game;
  const rep = useMemo(() => (shown ? replay(shown.startFen, shown.sans) : null), [shown && shown.startFen, shown && shown.sans]);
  const last = rep ? rep.states.length - 1 : 0;
  const ply = view === null || view > last ? last : view;
  const state = rep ? rep.states[ply] : null;
  const live = !!game && !file && ply === last;
  const boardStatus = rep ? gameStatus(rep.states) : null;
  const names = game ? playerNames(game, me) : { w: 'White', b: 'Black' };

  let statusText = '';
  if (file) {
    const h = file.headers || {};
    statusText = `${h.White || 'White'} – ${h.Black || 'Black'} · ${resultLabel(file.result)}`;
  } else if (game) {
    if (game.status === 'finished') statusText = endText(game, names) || (boardStatus.over ? boardStatus.text : 'Game over');
    else if (thinking) statusText = 'Scacchi is thinking…';
    else if (game.mode === 'puzzle') statusText = game.puzzleNote || 'White to move and mate in two';
    else statusText = boardStatus.text;
  }

  const myTurn = game && game.status === 'playing' && (game.mode === 'friend' || state.turn === game.human);
  const canMove = live && myTurn && !thinking && !promo;

  // ---------- the computer ----------
  function worker() {
    if (!workerRef.current) {
      workerRef.current = new Worker('/apps/chess/worker.js', { type: 'module' });
    }
    return workerRef.current;
  }
  useEffect(() => () => { if (workerRef.current) workerRef.current.terminate(); }, []);

  function ask(msg) {
    const id = ++reqRef.current;
    return new Promise((resolve, reject) => {
      const w = worker();
      const onMsg = (e) => {
        if (e.data.id !== id) return;
        w.removeEventListener('message', onMsg);
        if (e.data.error) reject(new Error(e.data.error)); else resolve(e.data);
      };
      w.addEventListener('message', onMsg);
      w.postMessage({ ...msg, id });
    }).then((data) => ({ ...data, current: id === reqRef.current }));
  }

  useEffect(() => {
    if (!game || game.status !== 'playing' || !rep) return;
    const s = rep.states[last];
    if (game.mode === 'computer' && s.turn !== game.human) {
      const gid = game.id;
      const plies = game.sans.length;
      setThinking(true);
      const started = Date.now();
      ask({ kind: 'move', fen: toFEN(s), history: rep.states.slice(Math.max(0, last - s.halfmove), last).map(toFEN), level: game.level })
        .then(async (res) => {
          if (!res.current) return;
          const wait = 350 - (Date.now() - started);
          if (wait > 0) await new Promise((r) => setTimeout(r, wait));
          const g = gameRef.current;
          if (!g || g.id !== gid || g.sans.length !== plies) return;
          const m = res.move && legalMoves(s).find((x) => x.from === res.move.from && x.to === res.move.to && x.promotion === res.move.promotion);
          setThinking(false);
          if (m) commit(g, s, m);
        })
        .catch((err) => { setThinking(false); toast(`The computer could not move: ${err.message}`, { kind: 'error' }); });
    }
  }, [game && game.id, game && game.sans.length, game && game.status]);

  // ---------- moves ----------
  function commit(g, s, m) {
    const san = toSAN(s, m);
    const sans = [...g.sans, san];
    const states = [...replay(g.startFen, g.sans).states, makeMove(s, m)];
    const st = gameStatus(states);
    let next = { ...g, sans };
    if (st.over) next = { ...next, status: 'finished', result: st.result, reason: st.reason, endedAt: Date.now() };
    setGame(next);
    setView(null);
    setSelected(-1);
    setNote('');
    save(next);
    if (g.mode === 'puzzle') puzzleStep(next, states);
    return next;
  }

  function tryMove(from, to) {
    const legal = legalMoves(state).filter((m) => m.from === from && m.to === to);
    if (!legal.length) {
      const p = state.board[to];
      if (p && colorOf(p) === state.turn) { setSelected(to); return; }
      setNote(whyIllegal(state, from, to));
      setSelected(-1);
      return;
    }
    if (legal.some((m) => m.promotion)) { setPromo({ from, to, color: state.turn }); return; }
    commit(game, state, legal[0]);
  }

  function choosePromotion(t) {
    const p = promo;
    setPromo(null);
    if (!t) { setSelected(-1); return; }
    const m = legalMoves(state).find((x) => x.from === p.from && x.to === p.to && x.promotion === t);
    if (m) commit(game, state, m);
  }

  // ---------- puzzles ----------
  function forcesMate(s, m) {
    const after = makeMove(s, m);
    const replies = legalMoves(after);
    if (!replies.length) return false;
    return replies.every((r) => { const a2 = makeMove(after, r); return legalMoves(a2).some((x) => gameStatus([makeMove(a2, x)]).reason === 'checkmate'); });
  }
  function puzzleStep(g, states) {
    const s = states[states.length - 1];
    const pz = PUZZLES.find((p) => p.id === g.puzzle);
    if (g.sans.length === 1) {
      const prev = states[0];
      const m = moveFromSAN(prev, g.sans[0]);
      if (!m || !forcesMate(prev, m)) {
        setTimeout(() => setGame((cur) => (cur && cur.id === g.id ? { ...cur, sans: [], puzzleNote: `${g.sans[0]} does not force mate. Try again.` } : cur)), 700);
        return;
      }
      setThinking(true);
      setTimeout(() => {
        const replies = legalMoves(s);
        const reply = moveFromSAN(s, pz.solution[1]) || replies[0];
        setThinking(false);
        setGame((cur) => (cur && cur.id === g.id ? { ...cur, sans: [...g.sans, toSAN(s, reply)], puzzleNote: 'Good. Now mate in one.' } : cur));
      }, 500);
    } else if (g.sans.length === 3) {
      if (gameStatus(states).reason === 'checkmate') {
        setGame((cur) => (cur && cur.id === g.id ? { ...cur, puzzleNote: 'Solved — checkmate!' } : cur));
      } else {
        setTimeout(() => setGame((cur) => (cur && cur.id === g.id ? { ...cur, sans: g.sans.slice(0, 2), status: 'playing', puzzleNote: `${g.sans[2]} is not mate. Try again.` } : cur)), 700);
      }
    }
  }
  const [mainGame, setMainGame] = useState(null);
  function startPuzzle(p) {
    if (game && game.mode !== 'puzzle') setMainGame(game);
    reqRef.current++;
    setThinking(false);
    closeFile();
    setGame({ ...makeGame({ mode: 'puzzle', human: 'w', startFen: p.fen, puzzle: p.id }), puzzleNote: `${p.name}: White to move and mate in two.` });
    setFlipped(false);
    setDialog(null);
  }
  function leavePuzzle() {
    setGame(mainGame || makeGame());
    setMainGame(null);
    setView(null);
    setFlipped(!!mainGame && mainGame.mode === 'computer' && mainGame.human === 'b');
  }

  // ---------- commands ----------
  function undo() {
    if (!game || !game.sans.length) return;
    let n = 1;
    if (game.mode === 'computer') {
      if (thinking) { n = 1; reqRef.current++; setThinking(false); }
      else {
        const lastMover = rep.states[last - 1].turn;
        n = lastMover === game.human ? 1 : 2;
        if (game.sans.length - n < 0 || (game.sans.length - n === 0 && rep.states[0].turn !== game.human)) n = game.sans.length - (rep.states[0].turn !== game.human ? 1 : 0);
      }
    }
    if (n <= 0) return;
    const next = { ...game, sans: game.sans.slice(0, game.sans.length - n), status: 'playing', result: '*', reason: null, endedAt: null };
    setGame(next);
    setView(null);
    setSelected(-1);
    setNote(n === 2 ? 'Took back your move and the computer’s reply.' : 'Took back one move.');
    save(next);
  }

  async function resign() {
    if (!game || game.status !== 'playing') return;
    const loser = game.mode === 'computer' ? game.human : state.turn;
    const ok = await confirm({ title: `Resign as ${SIDE[loser]}?`, message: `${SIDE[loser === 'w' ? 'b' : 'w']} wins the game.`, confirmLabel: 'Resign', danger: true });
    if (!ok) return;
    reqRef.current++;
    setThinking(false);
    finish({ result: loser === 'w' ? '0-1' : '1-0', reason: 'resign' });
  }

  function finish({ result, reason }) {
    const next = { ...gameRef.current, status: 'finished', result, reason, endedAt: Date.now() };
    setGame(next);
    save(next);
  }

  async function offerDraw() {
    if (!game || game.status !== 'playing') return;
    if (game.mode === 'friend') {
      const ok = await confirm({ title: `${SIDE[state.turn === 'w' ? 'b' : 'w']}, accept a draw?`, message: `${SIDE[state.turn]} offers a draw.`, confirmLabel: 'Accept draw', cancelLabel: 'Play on' });
      if (ok) finish({ result: '1/2-1/2', reason: 'agreed' });
      return;
    }
    const cpu = game.human === 'w' ? 'b' : 'w';
    setNote('Scacchi is considering your offer…');
    try {
      const res = await ask({ kind: 'draw', fen: toFEN(rep.states[last]), color: cpu });
      if (res.accept) { setNote(''); finish({ result: '1/2-1/2', reason: 'agreed' }); toast('Scacchi accepts the draw.'); }
      else setNote('Scacchi declines the draw: it is not behind.');
    } catch (err) { setNote(`Could not ask the computer: ${err.message}`); }
  }

  const [setup, setSetup] = useState({ mode: 'computer', colour: 'w', level: 'journeyman' });
  function openNew() {
    setSetup({ mode: game && game.mode === 'friend' ? 'friend' : 'computer', colour: game && game.mode === 'computer' ? game.human : 'w', level: (game && game.level) || 'journeyman' });
    setDialog('new');
  }
  function startNew() {
    const human = setup.colour === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : setup.colour;
    const old = mainGame || game;
    if (old && old.mode !== 'puzzle' && old.status === 'playing' && old.sans.length) save({ ...old, status: 'finished', result: '*', reason: 'abandoned', endedAt: Date.now() });
    reqRef.current++;
    setThinking(false);
    setMainGame(null);
    closeFile();
    const g = makeGame({ mode: setup.mode, human: setup.mode === 'computer' ? human : 'w', level: setup.level });
    if (g.mode === 'friend') { g.white = me; g.black = 'Friend'; }
    setGame(g);
    setView(null);
    setSelected(-1);
    setNote('');
    setFlipped(g.mode === 'computer' && human === 'b');
    setDialog(null);
    save(g);
  }

  function pgnFor(g) {
    const n = g === file ? { w: (file.headers || {}).White || 'White', b: (file.headers || {}).Black || 'Black' } : playerNames(g, me);
    const headers = g === file ? { ...(file.headers || {}) } : { Event: g.mode === 'computer' ? 'Game against the computer' : 'Casual game', Site: 'Studiolo', Date: pgnDate(g.startedAt), White: n.w, Black: n.b };
    if (g !== file && g.reason) headers.Termination = { checkmate: 'normal', resign: 'normal', agreed: 'normal', abandoned: 'unterminated' }[g.reason] || 'normal';
    return toPGN({ headers, moves: g.sans, result: g.result || '*', startFen: g.startFen });
  }

  async function exportPGN(g = shown) {
    if (!g) return;
    const n = g === file ? null : playerNames(g, me);
    const base = g === file ? file.title.replace(/\.pgn$/i, '') : `${n.w} vs ${n.b} ${pgnDate(g.startedAt).replace(/\./g, '-')}`;
    const target = await saveFileDialog({ title: 'Export game as PGN', startIn: '/Documents', suggestedName: `${base.replace(/[\\/:*?"<>|]/g, '')}.pgn`, accept: ['.pgn'] });
    if (!target) return;
    try {
      await os.api.put(`/api/fs/write?path=${enc(target)}&overwrite=1`, pgnFor(g));
      toast(`Exported to ${target}`, { kind: 'success', action: { label: 'Show', onClick: () => os.openApp('cabinet', { path: target.slice(0, target.lastIndexOf('/')) || '/' }) } });
    } catch (err) { toast(`Could not export: ${err.message}`, { kind: 'error' }); }
  }

  async function openPGN() {
    const [p] = (await openFileDialog({ title: 'Open a PGN game', startIn: '/Documents', accept: ['.pgn'] })) || [];
    if (p) win.setArgs({ path: p });
  }

  function reviewSaved(g) {
    setDialog(null);
    const n = playerNames(g, me);
    setFile({ title: `${n.w} vs ${n.b}`, startFen: g.startFen, sans: g.sans, result: g.result, headers: { White: n.w, Black: n.b, Date: pgnDate(g.startedAt) }, saved: g.id });
    setView(g.sans.length);
    setFlipped(false);
  }
  async function deleteSaved(g) {
    if (!(await confirm({ title: 'Delete this game?', message: 'It is removed from your saved games.', confirmLabel: 'Delete', danger: true }))) return;
    try { await os.api.del(`${COLL}/${enc(g.id)}`); await loadGames(); } catch (err) { toast(`Could not delete: ${err.message}`, { kind: 'error' }); }
  }

  // ---------- keyboard ----------
  useEffect(() => {
    if (!win.focused) return undefined;
    const onKey = (e) => {
      if (dialog || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (!rep) return;
      if (e.key === 'ArrowLeft') { setView(Math.max(0, ply - 1)); e.preventDefault(); }
      else if (e.key === 'ArrowRight') { setView(ply + 1 >= last ? (file ? last : null) : ply + 1); e.preventDefault(); }
      else if (e.key === 'Home') { setView(0); e.preventDefault(); }
      else if (e.key === 'End') { setView(file ? last : null); e.preventDefault(); }
      else if (e.key === 'Escape') { setSelected(-1); if (promo) choosePromotion(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [win.focused, ply, last, dialog, promo, !!file, rep]);

  // ---------- board input ----------
  const toSq = (c, r) => (flipped ? r * 8 + (7 - c) : (7 - r) * 8 + c);
  const toXY = (sq) => (flipped ? { x: (7 - (sq & 7)) * 100, y: (sq >> 3) * 100 } : { x: (sq & 7) * 100, y: (7 - (sq >> 3)) * 100 });
  function sqAt(e) {
    const r = svgRef.current.getBoundingClientRect();
    const c = Math.floor(((e.clientX - r.left) / r.width) * 8);
    const row = Math.floor(((e.clientY - r.top) / r.height) * 8);
    return c < 0 || c > 7 || row < 0 || row > 7 ? -1 : toSq(c, row);
  }
  function onDown(e) {
    if (e.button !== 0 || !state) return;
    const sq = sqAt(e);
    if (sq < 0) return;
    if (!canMove) {
      if (file) setNote('This game is a replay. Use the arrows to step through it.');
      else if (game && !live) setNote('You are looking at an earlier move. Press End to go back to the game.');
      else if (game && game.status === 'finished') setNote('This game is over. Start a new game to play again.');
      else if (thinking) setNote('Wait for the computer’s move.');
      return;
    }
    const p = state.board[sq];
    if (selected >= 0 && sq !== selected && !(p && colorOf(p) === state.turn)) { tryMove(selected, sq); return; }
    if (p && colorOf(p) === state.turn) {
      dragRef.current = { from: sq, x: e.clientX, y: e.clientY, moved: false, was: selected === sq };
      setSelected(sq);
      setNote('');
      try { svgRef.current.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
      e.preventDefault();
      return;
    }
    if (p) setNote(game.mode === 'computer' ? `You play ${SIDE[game.human]}.` : `It is ${SIDE[state.turn]}’s turn.`);
    setSelected(-1);
  }
  function onMove(e) {
    const d = dragRef.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
    d.moved = true;
    const r = svgRef.current.getBoundingClientRect();
    setDrag({ from: d.from, x: ((e.clientX - r.left) / r.width) * 800, y: ((e.clientY - r.top) / r.height) * 800 });
  }
  function onUp(e) {
    const d = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!d) return;
    const sq = sqAt(e);
    if (d.moved) { if (sq >= 0 && sq !== d.from) tryMove(d.from, sq); }
    else if (d.was) setSelected(-1);
  }

  // ---------- rendering ----------
  if (loadError) return html`<div class="chess chess-empty"><p>${loadError}</p><${Button} onClick=${() => location.reload()}>Try again<//></div>`;
  if (!game || !state) return html`<div class="chess chess-empty"><p>Setting up the board…</p></div>`;

  const lastMove = ply > 0 ? rep.moves[ply - 1] : null;
  const targets = selected >= 0 && canMove ? legalMoves(state).filter((m) => m.from === selected) : [];
  const checkSq = gameStatus([state]).check || (ply === last && boardStatus.check) ? kingSquare(state.board, state.turn) : -1;
  const mat = material(state.board);
  // Pieces taken in this game: missing now but present at the game's start (puzzles and FEN starts begin with fewer pieces).
  const startLost = material(rep.states[0].board).lost;
  const minus = (a, b) => { const left = [...a]; for (const t of b) { const i = left.indexOf(t); if (i >= 0) left.splice(i, 1); } return left; };
  const lostNow = { w: minus(mat.lost.w, startLost.w), b: minus(mat.lost.b, startLost.b) };
  const rows = [];
  for (let i = 0; i < rep.moves.length; i += 2) rows.push(i);
  const firstBlack = rep.states[0].turn === 'b';
  const startNum = rep.states[0].fullmove;
  const top = flipped ? 'w' : 'b';
  const bottom = flipped ? 'b' : 'w';
  const shownNames = file ? { w: (file.headers || {}).White || 'White', b: (file.headers || {}).Black || 'Black' } : names;
  const puzzle = game.mode === 'puzzle' && !file ? PUZZLES.find((p) => p.id === game.puzzle) : null;

  const squares = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const sq = toSq(c, r);
    const light = ((sq >> 3) + (sq & 7)) % 2 === 1;
    const cls = ['chess-sq', light ? 'is-light' : 'is-dark'];
    if (lastMove && (lastMove.from === sq || lastMove.to === sq)) cls.push('is-last');
    if (sq === selected && canMove) cls.push('is-selected');
    squares.push(html`<rect class=${cls.join(' ')} x=${c * 100} y=${r * 100} width="100" height="100" />`);
    if (sq === checkSq) squares.push(html`<circle class="chess-check" cx=${c * 100 + 50} cy=${r * 100 + 50} r="46" />`);
  }
  const coords = [];
  for (let i = 0; i < 8; i++) {
    const fileSq = toSq(i, 7);
    const rankSq = toSq(0, i);
    coords.push(html`<text class=${`chess-coord ${((fileSq >> 3) + (fileSq & 7)) % 2 ? 'on-light' : 'on-dark'}`} x=${i * 100 + 92} y="792" text-anchor="end">${'abcdefgh'[fileSq & 7]}</text>`);
    coords.push(html`<text class=${`chess-coord ${((rankSq >> 3) + (rankSq & 7)) % 2 ? 'on-light' : 'on-dark'}`} x="6" y=${i * 100 + 22}>${(rankSq >> 3) + 1}</text>`);
  }
  const pieces = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = state.board[sq];
    if (!p) continue;
    const { x, y } = toXY(sq);
    pieces.push(html`<${Piece} key=${sq} piece=${p} x=${x} y=${y} ghost=${drag && drag.from === sq} />`);
  }
  const dots = targets.map((m) => {
    const { x, y } = toXY(m.to);
    return m.captured && !m.ep ? html`<circle class="chess-target is-capture" cx=${x + 50} cy=${y + 50} r="44" />` : html`<circle class="chess-target" cx=${x + 50} cy=${y + 50} r="14" />`;
  });

  const lostRow = (color) => {
    const taken = lostNow[color === 'w' ? 'b' : 'w'];
    const lead = color === 'w' ? mat.balance : -mat.balance;
    return html`<span class="chess-taken" aria-label=${`${SIDE[color]} has taken ${taken.length} piece${taken.length === 1 ? '' : 's'}`}>
      ${taken.map((t) => html`<${PieceIcon} piece=${color === 'w' ? t : t.toUpperCase()} size=${18} />`)}
      ${lead > 0 ? html`<span class="chess-lead">+${lead}</span>` : null}
    </span>`;
  };
  const player = (color) => html`<div class=${`chess-player${state.turn === color && live && game.status === 'playing' ? ' is-turn' : ''}`}>
    <span class=${`chess-swatch is-${color}`} aria-hidden="true"></span>
    <span class="chess-name">${shownNames[color]}</span>
    ${lostRow(color)}
  </div>`;

  const moveBtn = (i) => {
    const m = rep.moves[i];
    if (!m) return html`<span class="chess-mv is-empty"></span>`;
    return html`<button class=${`chess-mv${ply === i + 1 ? ' is-current' : ''}`} onClick=${() => setView(i + 1 === last && !file ? null : i + 1)} aria-label=${`Move ${m.san}`}>${m.san}</button>`;
  };
  const moveRows = [];
  if (firstBlack && rep.moves.length) {
    moveRows.push(html`<li class="chess-row"><span class="chess-num">${startNum}.</span><span class="chess-mv is-empty">…</span>${moveBtn(0)}</li>`);
    for (let i = 1, n = startNum + 1; i < rep.moves.length; i += 2, n++) moveRows.push(html`<li class="chess-row"><span class="chess-num">${n}.</span>${moveBtn(i)}${moveBtn(i + 1)}</li>`);
  } else {
    for (let i = 0, n = startNum; i < rep.moves.length; i += 2, n++) moveRows.push(html`<li class="chess-row"><span class="chess-num">${n}.</span>${moveBtn(i)}${moveBtn(i + 1)}</li>`);
  }

  const finished = [...games.filter((g) => g.id !== game.id), ...(game.mode !== 'puzzle' ? [game] : [])]
    .filter((g) => g.status === 'finished' && g.mode !== 'puzzle').sort((a, b) => (b.endedAt || 0) - (a.endedAt || 0));
  const canUndo = !file && game.mode !== 'puzzle' && game.sans.length > 0 && !(game.status === 'finished' && ['resign', 'agreed', 'abandoned'].includes(game.reason))
    && !(game.mode === 'computer' && game.sans.length === 1 && rep.states[0].turn !== game.human && !thinking);

  return html`<div class="chess">
    <div class="chess-main">
      ${player(top)}
      <div class="chess-boardwrap">
        <svg ref=${svgRef} class=${`chess-board${canMove ? ' can-move' : ''}`} viewBox="0 0 800 800" role="img"
          aria-label=${`Chess board, ${statusText}`} onPointerDown=${onDown} onPointerMove=${onMove} onPointerUp=${onUp}
          onPointerCancel=${() => { dragRef.current = null; setDrag(null); }}>
          ${squares}${coords}${dots}${pieces}
          ${drag ? html`<${Piece} piece=${state.board[drag.from]} x=${drag.x - 55} y=${drag.y - 60} size=${110} />` : null}
        </svg>
        ${promo ? html`<div class="chess-promo" role="dialog" aria-label="Promote the pawn to">
          <p>Promote to</p>
          <div class="chess-promo-row">
            ${['q', 'r', 'b', 'n'].map((t) => html`<button class="chess-promo-btn" data-piece=${t} onClick=${() => choosePromotion(t)} aria-label=${{ q: 'Queen', r: 'Rook', b: 'Bishop', n: 'Knight' }[t]}>
              <${PieceIcon} piece=${promo.color === 'w' ? t.toUpperCase() : t} size=${56} /></button>`)}
          </div>
          <${Button} size="s" variant="quiet" onClick=${() => choosePromotion(null)}>Cancel<//>
        </div>` : null}
      </div>
      ${player(bottom)}
    </div>
    <aside class="chess-side">
      <div class="chess-status" role="status" aria-live="polite">
        <strong class="chess-status-text">${statusText}</strong>
        ${note ? html`<span class="chess-note">${note}</span>` : null}
        ${!live && !file && game ? html`<span class="chess-note">Reviewing move ${ply} of ${last}. <button class="chess-link" onClick=${() => setView(null)}>Back to the game</button></span>` : null}
      </div>
      ${file ? html`<div class="chess-banner">
        <span>${file.path ? `Replaying ${file.title}` : `Replaying a saved game`}</span>
        <${Button} size="s" onClick=${closeFile}>Back to my game<//>
      </div>` : null}
      ${puzzle ? html`<div class="chess-banner"><span>${puzzle.name}${game.puzzleNote && game.puzzleNote.startsWith('Solved') ? '' : ` · Hint: ${puzzle.hint}`}</span>
        <${Button} size="s" onClick=${leavePuzzle}>Back to my game<//></div>` : null}
      <ol class="chess-moves" aria-label="Moves">
        ${moveRows.length ? moveRows : html`<li class="chess-moves-empty">${file ? 'This game has no moves.' : 'No moves yet. White moves first.'}</li>`}
      </ol>
      <div class="chess-nav" role="group" aria-label="Step through the moves">
        <${IconButton} icon="skip-prev" label="First position (Home)" onClick=${() => setView(0)} disabled=${ply === 0} />
        <${IconButton} icon="chevron-left" label="Previous move (←)" onClick=${() => setView(Math.max(0, ply - 1))} disabled=${ply === 0} />
        <${IconButton} icon="chevron-right" label="Next move (→)" onClick=${() => setView(ply + 1 >= last && !file ? null : ply + 1)} disabled=${ply >= last} />
        <${IconButton} icon="skip-next" label="Latest position (End)" onClick=${() => setView(file ? last : null)} disabled=${ply >= last} />
        <span class="chess-spacer"></span>
        <${IconButton} icon="rotate" label="Flip the board" onClick=${() => setFlipped(!flipped)} pressed=${flipped} />
      </div>
      <div class="chess-actions">
        <${Button} variant="primary" icon="plus" onClick=${openNew}>New game<//>
        ${!file && game.mode !== 'puzzle' ? html`
          <${Button} icon="undo" onClick=${undo} disabled=${!canUndo}>Undo<//>
          <${Button} icon="flag" onClick=${resign} disabled=${game.status !== 'playing'}>Resign<//>
          <${Button} icon="equals" onClick=${offerDraw} disabled=${game.status !== 'playing' || thinking}>Offer a draw<//>` : null}
      </div>
      <div class="chess-actions">
        <${Button} size="s" icon="export" onClick=${() => exportPGN(shown)} disabled=${game.mode === 'puzzle' && !file}>Export PGN<//>
        <${Button} size="s" icon="import" onClick=${openPGN}>Open PGN<//>
        <${Button} size="s" icon="history" onClick=${() => { loadGames().catch(() => {}); setDialog('games'); }}>Games<//>
        <${Button} size="s" icon="trophy" onClick=${() => setDialog('puzzles')}>Puzzles<//>
      </div>
      <div class="chess-foot">
        ${file ? html`<span>${file.headers && file.headers.Date && !/\?/.test(file.headers.Date) ? `Played ${file.headers.Date.replace(/\./g, '-')}` : 'Replay'}</span>` : game.mode === 'computer' ? html`<span>You play ${SIDE[game.human]} · ${(LEVELS[game.level] || LEVELS.journeyman).label}</span>` : game.mode === 'friend' ? html`<span>Two players, one board</span>` : html`<span>Puzzle</span>`}
        <span class="chess-save">${game.mode === 'puzzle' ? '' : saveState === 'saving' ? 'Saving…' : saveState === 'error' ? 'Not saved' : saveState === 'saved' ? 'Saved' : ''}</span>
      </div>
    </aside>

    <${Dialog} open=${dialog === 'new'} title="New game" onClose=${() => setDialog(null)} footer=${html`
      <${Button} onClick=${() => setDialog(null)}>Cancel<//>
      <${Button} variant="primary" onClick=${startNew}>Start<//>`}>
      <div class="chess-form">
        <${Segmented} label="Opponent" value=${setup.mode} onChange=${(v) => setSetup({ ...setup, mode: v })}
          options=${[{ value: 'computer', label: 'The computer' }, { value: 'friend', label: 'A friend here' }]} />
        ${setup.mode === 'computer' ? html`
          <${Segmented} label="You play" value=${setup.colour} onChange=${(v) => setSetup({ ...setup, colour: v })}
            options=${[{ value: 'w', label: 'White' }, { value: 'b', label: 'Black' }, { value: 'random', label: 'Random' }]} />
          <${Select} label="Level" value=${setup.level} onChange=${(v) => setSetup({ ...setup, level: v })} options=${LEVEL_OPTIONS} />
          <p class="chess-hint">${{ apprentice: 'Looks one move ahead and often errs.', journeyman: 'Looks two moves ahead.', adept: 'Looks three moves ahead, about a second.', expert: 'Looks four moves ahead, up to 1.5 seconds.', master: 'Searches as deep as it can in 2 seconds.' }[setup.level]}</p>` : html`<p class="chess-hint">Take turns on this screen. Flip the board between moves if you like.</p>`}
      </div>
    <//>

    <${Dialog} open=${dialog === 'games'} title="Finished games" onClose=${() => setDialog(null)} footer=${html`<${Button} onClick=${() => setDialog(null)}>Close<//>`}>
      ${finished.length ? html`<ul class="chess-games">
        ${finished.map((g) => { const n = playerNames(g, me); return html`<li class="chess-game">
          <button class="chess-game-open" onClick=${() => reviewSaved(g)}>
            <span class="chess-game-title">${n.w} – ${n.b}</span>
            <span class="chess-game-sub">${g.reason === 'abandoned' ? 'Not finished' : `${resultLabel(g.result)}${g.reason ? ` · ${{ checkmate: 'checkmate', stalemate: 'stalemate', threefold: 'threefold repetition', fifty: 'fifty-move rule', insufficient: 'insufficient material', resign: 'resigned', agreed: 'draw agreed' }[g.reason] || g.reason}` : ''}`} · ${Math.ceil(g.sans.length / 2)} ${Math.ceil(g.sans.length / 2) === 1 ? 'move' : 'moves'} · ${new Date(g.endedAt || g.startedAt).toLocaleDateString()}</span>
          </button>
          <${IconButton} icon="export" label="Export as PGN" onClick=${() => { setDialog(null); exportPGN(g); }} />
          <${IconButton} icon="trash" label="Delete" onClick=${() => deleteSaved(g)} />
        </li>`; })}
      </ul>` : html`<p class="chess-hint">No finished games yet. Games you finish, resign or agree drawn are kept here.</p>`}
    <//>

    <${Dialog} open=${dialog === 'puzzles'} title="Puzzles: mate in two" onClose=${() => setDialog(null)} footer=${html`<${Button} onClick=${() => setDialog(null)}>Close<//>`}>
      <ul class="chess-games">
        ${PUZZLES.map((p, i) => html`<li class="chess-game"><button class="chess-game-open" onClick=${() => startPuzzle(p)}>
          <span class="chess-game-title">${i + 1}. ${p.name}</span><span class="chess-game-sub">White to move and mate in two</span></button></li>`)}
      </ul>
    <//>
  </div>`;
}
