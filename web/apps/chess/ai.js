// Scacchi's computer player: iterative-deepening alpha-beta with move ordering, quiescence search
// and a material plus piece-square evaluation. Pure: runs in a worker or in node tests.
import { pseudoMoves, makeMove, isAttacked, kingSquare, other, typeOf, colorOf, toFEN } from './rules.js';

export const LEVELS = {
  apprentice: { label: 'Apprentice', depth: 1, time: 300, noise: 90 },
  journeyman: { label: 'Journeyman', depth: 2, time: 600, noise: 30 },
  adept: { label: 'Adept', depth: 3, time: 1000, noise: 8 },
  expert: { label: 'Expert', depth: 4, time: 1500, noise: 0 },
  master: { label: 'Master', depth: 6, time: 2000, noise: 0 },
};

const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const MATE = 100000;

// Piece-square bonuses from simple geometry (our own formulas), from White's side; Black is mirrored.
function centre(sq) { const f = sq & 7, r = sq >> 3; return Math.abs(f - 3.5) + Math.abs(r - 3.5); } // 1 (centre) .. 7 (corner)
const PST = { p: [], n: [], b: [], r: [], q: [], k: [], ke: [] };
for (let sq = 0; sq < 64; sq++) {
  const f = sq & 7, r = sq >> 3, c = centre(sq);
  PST.p[sq] = r === 0 || r === 7 ? 0 : (r - 1) * 7 + ((f === 3 || f === 4) && r >= 3 ? 14 : 0) + ((f === 3 || f === 4) && r === 1 ? -12 : 0);
  PST.n[sq] = 22 - c * 7;
  PST.b[sq] = 10 - c * 3 + (r === 0 ? -6 : 0);
  PST.r[sq] = (r === 6 ? 14 : 0) + (f === 3 || f === 4 ? 4 : 0);
  PST.q[sq] = 6 - c * 1.5;
  PST.k[sq] = r === 0 ? (f === 6 || f === 1 || f === 2 ? 24 : f === 4 ? 0 : 6) : -14 * r;
  PST.ke[sq] = 24 - c * 7;
}

export function evaluate(s) {
  // From the side to move.
  let score = 0;
  let heavy = 0;
  const b = s.board;
  for (let sq = 0; sq < 64; sq++) { const p = b[sq]; if (p && 'qQrRbBnN'.includes(p)) heavy += VALUE[typeOf(p)]; }
  const endgame = heavy <= 1700;
  for (let sq = 0; sq < 64; sq++) {
    const p = b[sq];
    if (!p) continue;
    const t = typeOf(p);
    const white = p !== t;
    const idx = white ? sq : (7 - (sq >> 3)) * 8 + (sq & 7);
    const v = VALUE[t] + (t === 'k' ? (endgame ? PST.ke[idx] : PST.k[idx]) : PST[t][idx]);
    score += white ? v : -v;
  }
  return s.turn === 'w' ? score : -score;
}

const victim = (m) => (m.captured ? VALUE[typeOf(m.captured)] * 10 - VALUE[typeOf(m.piece)] / 10 : 0);

export function search(root, { level = 'adept', history = [], noise, maxDepth, timeMs } = {}) {
  const L = LEVELS[level] || LEVELS.adept;
  const depthLimit = maxDepth || L.depth;
  const deadline = Date.now() + (timeMs || L.time);
  const jitter = noise ?? L.noise;
  const seen = new Map(); // repetition: positions before the root count as already played
  for (const fen of history) { const k = fen.split(' ').slice(0, 4).join(' '); seen.set(k, (seen.get(k) || 0) + 1); }
  const path = [];
  let nodes = 0;
  let stopped = false;
  const killers = [];

  const keyOf = (s) => toFEN(s).split(' ').slice(0, 4).join(' ');

  function ordered(s, moves, ply, pv) {
    const k = killers[ply] || [];
    for (const m of moves) {
      let o = 0;
      if (pv && m.from === pv.from && m.to === pv.to && m.promotion === pv.promotion) o = 1e7;
      else if (m.captured) o = 1e6 + victim(m);
      else if (m.promotion) o = 9e5 + VALUE[m.promotion];
      else if (k.some((x) => x && x.from === m.from && x.to === m.to)) o = 8e5;
      m._o = o;
    }
    return moves.sort((a, b) => b._o - a._o);
  }

  function quiesce(s, alpha, beta, qd) {
    nodes++;
    const stand = evaluate(s);
    if (stand >= beta) return beta;
    if (alpha < stand) alpha = stand;
    if (qd >= 6) return alpha;
    const moves = pseudoMoves(s).filter((m) => m.captured || m.promotion === 'q');
    ordered(s, moves, 0, null);
    for (const m of moves) {
      const n = makeMove(s, m);
      if (isAttacked(n.board, kingSquare(n.board, s.turn), n.turn)) continue;
      const v = -quiesce(n, -beta, -alpha, qd + 1);
      if (v >= beta) return beta;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }

  function negamax(s, depth, alpha, beta, ply) {
    if ((++nodes & 1023) === 0 && Date.now() > deadline) stopped = true;
    if (stopped) return 0;
    if (ply > 0) {
      if (s.halfmove >= 100) return 0;
      const k = keyOf(s);
      if ((seen.get(k) || 0) >= 2 || path.includes(k)) return 0; // a repetition is a draw for the search
    }
    const check = isAttacked(s.board, kingSquare(s.board, s.turn), other(s.turn));
    if (depth <= 0 && !check) return quiesce(s, alpha, beta, 0);
    const moves = ordered(s, pseudoMoves(s), ply, null);
    let legal = 0;
    path.push(keyOf(s));
    let best = -Infinity;
    for (const m of moves) {
      const n = makeMove(s, m);
      if (isAttacked(n.board, kingSquare(n.board, s.turn), n.turn)) continue;
      legal++;
      const v = -negamax(n, depth - 1, -beta, -alpha, ply + 1);
      if (stopped) { path.pop(); return 0; }
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (!m.captured) { const k = killers[ply] || (killers[ply] = []); k.unshift({ from: m.from, to: m.to }); k.length = 2; }
        break;
      }
    }
    path.pop();
    if (!legal) return check ? -MATE + ply : 0;
    return best;
  }

  // Root: iterative deepening; keep the best move of the last finished depth.
  const rootMoves = pseudoMoves(root).filter((m) => {
    const n = makeMove(root, m);
    return !isAttacked(n.board, kingSquare(n.board, root.turn), n.turn);
  });
  if (!rootMoves.length) return { move: null, score: 0, depth: 0, nodes };
  let bestMove = rootMoves[0];
  let bestScore = -Infinity;
  let doneDepth = 0;
  for (let depth = 1; depth <= depthLimit; depth++) {
    ordered(root, rootMoves, 0, depth > 1 ? bestMove : null);
    let alpha = -Infinity;
    let iterBest = null;
    let iterScore = -Infinity;
    const scored = [];
    path.length = 0;
    path.push(keyOf(root));
    for (const m of rootMoves) {
      const n = makeMove(root, m);
      let v = -negamax(n, depth - 1, -Infinity, jitter ? Infinity : -alpha, 1);
      if (stopped) break;
      if (jitter) v += Math.round((Math.random() * 2 - 1) * jitter);
      scored.push({ m, v });
      if (v > iterScore) { iterScore = v; iterBest = m; }
      if (v > alpha) alpha = v;
    }
    path.length = 0;
    if (stopped && depth > 1) break;
    if (iterBest) { bestMove = iterBest; bestScore = iterScore; doneDepth = depth; }
    if (stopped) break;
    if (bestScore > MATE - 100) break; // found a forced mate
  }
  return { move: bestMove, score: bestScore, depth: doneDepth, nodes };
}

// The computer accepts a draw when it is behind (from its own side), judged by a short search.
export function acceptsDraw(s, computerColor) {
  const r = search(s, { level: 'journeyman', noise: 0, timeMs: 400 });
  const forMover = r.score;
  const forComputer = s.turn === computerColor ? forMover : -forMover;
  return forComputer < -50;
}

export { colorOf };
