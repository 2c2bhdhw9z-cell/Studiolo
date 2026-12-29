// Scacchi rules: pure functions for chess positions, moves, notation and whole games.
// Squares are 0..63 with a1 = 0, b1 = 1 ... h8 = 63. Pieces are FEN letters: white upper case, black lower case.
// A position (state) is { board: Array(64), turn: 'w'|'b', castling: 'KQkq' subset, ep: square or -1, halfmove, fullmove }.
// A move is { from, to, piece, captured?, promotion? ('q'|'r'|'b'|'n'), castle? ('k'|'q'), ep?, double? }.

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const FILES = 'abcdefgh';

export const sqName = (sq) => FILES[sq & 7] + ((sq >> 3) + 1);
export function sqIndex(name) {
  if (typeof name !== 'string' || name.length !== 2) return -1;
  const f = FILES.indexOf(name[0]);
  const r = name.charCodeAt(1) - 49;
  return f < 0 || r < 0 || r > 7 ? -1 : r * 8 + f;
}
export const colorOf = (p) => (p ? (p === p.toUpperCase() ? 'w' : 'b') : null);
export const typeOf = (p) => (p ? p.toLowerCase() : null);
export const other = (c) => (c === 'w' ? 'b' : 'w');
export const isLightSquare = (sq) => ((sq >> 3) + (sq & 7)) % 2 === 1;

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const SLIDES = { b: DIAG, r: ORTH, q: DIAG.concat(ORTH) };

// ---------- FEN ----------

export function parseFEN(fen) {
  const parts = String(fen || '').trim().split(/\s+/);
  if (parts.length < 4) throw new Error('A FEN needs at least four fields: board, side to move, castling and en passant.');
  const rows = parts[0].split('/');
  if (rows.length !== 8) throw new Error('A FEN board needs eight ranks separated by “/”.');
  const board = new Array(64).fill(null);
  for (let i = 0; i < 8; i++) {
    const rank = 7 - i;
    let file = 0;
    for (const ch of rows[i]) {
      if (ch >= '1' && ch <= '8') file += +ch;
      else if ('pnbrqkPNBRQK'.includes(ch)) {
        if (file > 7) throw new Error(`Rank ${rank + 1} of the FEN has more than eight squares.`);
        board[rank * 8 + file] = ch;
        file++;
      } else throw new Error(`“${ch}” is not a piece letter.`);
    }
    if (file !== 8) throw new Error(`Rank ${rank + 1} of the FEN must have exactly eight squares.`);
  }
  const turn = parts[1];
  if (turn !== 'w' && turn !== 'b') throw new Error('The side to move must be “w” or “b”.');
  const cast = parts[2] === '-' ? '' : parts[2];
  if (!/^[KQkq]*$/.test(cast)) throw new Error('Castling rights must be “-” or letters from KQkq.');
  let ep = -1;
  if (parts[3] !== '-') {
    ep = sqIndex(parts[3]);
    if (ep < 0 || ((ep >> 3) !== 2 && (ep >> 3) !== 5)) throw new Error('The en passant square must be on rank 3 or 6.');
  }
  const halfmove = parts[4] !== undefined ? parseInt(parts[4], 10) : 0;
  const fullmove = parts[5] !== undefined ? parseInt(parts[5], 10) : 1;
  if (!(halfmove >= 0) || !(fullmove >= 1)) throw new Error('The move counters must be numbers.');
  if (board.filter((p) => p === 'K').length !== 1 || board.filter((p) => p === 'k').length !== 1) throw new Error('Each side needs exactly one king.');
  for (let f = 0; f < 8; f++) if (typeOf(board[f]) === 'p' || typeOf(board[56 + f]) === 'p') throw new Error('Pawns cannot stand on the first or last rank.');
  // Keep only castling rights whose king and rook are still at home.
  let castling = '';
  if (cast.includes('K') && board[4] === 'K' && board[7] === 'R') castling += 'K';
  if (cast.includes('Q') && board[4] === 'K' && board[0] === 'R') castling += 'Q';
  if (cast.includes('k') && board[60] === 'k' && board[63] === 'r') castling += 'k';
  if (cast.includes('q') && board[60] === 'k' && board[56] === 'r') castling += 'q';
  const state = { board, turn, castling, ep, halfmove, fullmove };
  if (isAttacked(board, kingSquare(board, other(turn)), turn)) throw new Error('The side that is not to move is in check, so this position cannot happen.');
  return state;
}

export function toFEN(s) {
  const rows = [];
  for (let rank = 7; rank >= 0; rank--) {
    let row = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = s.board[rank * 8 + f];
      if (!p) empty++;
      else {
        if (empty) row += empty;
        empty = 0;
        row += p;
      }
    }
    if (empty) row += empty;
    rows.push(row);
  }
  return `${rows.join('/')} ${s.turn} ${s.castling || '-'} ${s.ep >= 0 ? sqName(s.ep) : '-'} ${s.halfmove} ${s.fullmove}`;
}

// ---------- attacks and moves ----------

export const kingSquare = (board, color) => board.indexOf(color === 'w' ? 'K' : 'k');

export function isAttacked(board, sq, by) {
  if (sq < 0) return false;
  const f = sq & 7;
  const r = sq >> 3;
  const w = by === 'w';
  const pr = r + (w ? -1 : 1);
  if (pr >= 0 && pr < 8) {
    const pawn = w ? 'P' : 'p';
    if (f > 0 && board[pr * 8 + f - 1] === pawn) return true;
    if (f < 7 && board[pr * 8 + f + 1] === pawn) return true;
  }
  const N = w ? 'N' : 'n', K = w ? 'K' : 'k', B = w ? 'B' : 'b', R = w ? 'R' : 'r', Q = w ? 'Q' : 'q';
  for (const [df, dr] of KNIGHT) {
    const nf = f + df, nr = r + dr;
    if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && board[nr * 8 + nf] === N) return true;
  }
  for (const [df, dr] of KING) {
    const nf = f + df, nr = r + dr;
    if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && board[nr * 8 + nf] === K) return true;
  }
  for (const [df, dr] of DIAG) {
    let nf = f + df, nr = r + dr;
    while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
      const p = board[nr * 8 + nf];
      if (p) { if (p === B || p === Q) return true; break; }
      nf += df; nr += dr;
    }
  }
  for (const [df, dr] of ORTH) {
    let nf = f + df, nr = r + dr;
    while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
      const p = board[nr * 8 + nf];
      if (p) { if (p === R || p === Q) return true; break; }
      nf += df; nr += dr;
    }
  }
  return false;
}

export function inCheck(s) {
  return isAttacked(s.board, kingSquare(s.board, s.turn), other(s.turn));
}

function pushPawn(moves, from, to, piece, captured, promote) {
  if (promote) for (const promotion of ['q', 'r', 'b', 'n']) moves.push({ from, to, piece, captured, promotion });
  else moves.push({ from, to, piece, captured });
}

// Moves that follow the piece rules but may leave the own king in check.
export function pseudoMoves(s) {
  const { board, turn, castling, ep } = s;
  const moves = [];
  const up = turn === 'w' ? 1 : -1;
  const lastRank = turn === 'w' ? 7 : 0;
  const homeRank = turn === 'w' ? 1 : 6;
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p || colorOf(p) !== turn) continue;
    const t = typeOf(p);
    const f = sq & 7;
    const r = sq >> 3;
    if (t === 'p') {
      const r1 = r + up;
      if (r1 < 0 || r1 > 7) continue;
      const one = r1 * 8 + f;
      if (!board[one]) {
        pushPawn(moves, sq, one, p, undefined, r1 === lastRank);
        const two = (r + 2 * up) * 8 + f;
        if (r === homeRank && !board[two]) moves.push({ from: sq, to: two, piece: p, double: true });
      }
      for (const df of [-1, 1]) {
        const nf = f + df;
        if (nf < 0 || nf > 7) continue;
        const to = r1 * 8 + nf;
        const target = board[to];
        if (target && colorOf(target) !== turn) pushPawn(moves, sq, to, p, target, r1 === lastRank);
        else if (!target && to === ep) moves.push({ from: sq, to, piece: p, captured: turn === 'w' ? 'p' : 'P', ep: true });
      }
    } else if (t === 'n' || t === 'k') {
      for (const [df, dr] of t === 'n' ? KNIGHT : KING) {
        const nf = f + df, nr = r + dr;
        if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
        const to = nr * 8 + nf;
        const target = board[to];
        if (!target) moves.push({ from: sq, to, piece: p });
        else if (colorOf(target) !== turn) moves.push({ from: sq, to, piece: p, captured: target });
      }
    } else {
      for (const [df, dr] of SLIDES[t]) {
        let nf = f + df, nr = r + dr;
        while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
          const to = nr * 8 + nf;
          const target = board[to];
          if (!target) moves.push({ from: sq, to, piece: p });
          else {
            if (colorOf(target) !== turn) moves.push({ from: sq, to, piece: p, captured: target });
            break;
          }
          nf += df; nr += dr;
        }
      }
    }
  }
  // Castling: king and rook at home, squares between empty, and the king never passes through or lands on an attacked square.
  const them = other(turn);
  const base = turn === 'w' ? 0 : 56;
  const K = turn === 'w' ? 'K' : 'k';
  const R = turn === 'w' ? 'R' : 'r';
  const kSide = turn === 'w' ? 'K' : 'k';
  const qSide = turn === 'w' ? 'Q' : 'q';
  if (board[base + 4] === K && (castling.includes(kSide) || castling.includes(qSide)) && !isAttacked(board, base + 4, them)) {
    if (castling.includes(kSide) && board[base + 7] === R && !board[base + 5] && !board[base + 6]
      && !isAttacked(board, base + 5, them) && !isAttacked(board, base + 6, them)) {
      moves.push({ from: base + 4, to: base + 6, piece: K, castle: 'k' });
    }
    if (castling.includes(qSide) && board[base] === R && !board[base + 1] && !board[base + 2] && !board[base + 3]
      && !isAttacked(board, base + 3, them) && !isAttacked(board, base + 2, them)) {
      moves.push({ from: base + 4, to: base + 2, piece: K, castle: 'q' });
    }
  }
  return moves;
}

const CASTLE_MASK = { 0: 'Q', 4: 'KQ', 7: 'K', 56: 'q', 60: 'kq', 63: 'k' };

export function makeMove(s, m) {
  const board = s.board.slice();
  const turn = s.turn;
  board[m.to] = m.promotion ? (turn === 'w' ? m.promotion.toUpperCase() : m.promotion) : m.piece;
  board[m.from] = null;
  if (m.ep) board[m.to + (turn === 'w' ? -8 : 8)] = null;
  if (m.castle) {
    const base = turn === 'w' ? 0 : 56;
    if (m.castle === 'k') { board[base + 5] = board[base + 7]; board[base + 7] = null; }
    else { board[base + 3] = board[base]; board[base] = null; }
  }
  let castling = s.castling;
  if (castling) {
    for (const sq of [m.from, m.to]) {
      const lose = CASTLE_MASK[sq];
      if (lose) for (const c of lose) castling = castling.replace(c, '');
    }
  }
  return {
    board,
    turn: other(turn),
    castling,
    ep: m.double ? (m.from + m.to) >> 1 : -1,
    halfmove: typeOf(m.piece) === 'p' || m.captured ? 0 : s.halfmove + 1,
    fullmove: s.fullmove + (turn === 'b' ? 1 : 0),
  };
}

export function leavesKingSafe(s, m) {
  const after = makeMove(s, m);
  return !isAttacked(after.board, kingSquare(after.board, s.turn), after.turn);
}

export function legalMoves(s) {
  return pseudoMoves(s).filter((m) => leavesKingSafe(s, m));
}

// Why a move from -> to is refused, in plain words (null when it is legal).
export function whyIllegal(s, from, to) {
  const p = s.board[from];
  if (!p) return 'There is no piece on that square.';
  if (colorOf(p) !== s.turn) return `It is ${s.turn === 'w' ? 'White' : 'Black'}’s turn.`;
  if (legalMoves(s).some((m) => m.from === from && m.to === to)) return null;
  const pseudo = pseudoMoves(s).find((m) => m.from === from && m.to === to);
  if (pseudo) return inCheck(s) ? 'Your king is in check: that move does not get it out.' : 'That move would leave your king in check.';
  if (typeOf(p) === 'k' && Math.abs((to & 7) - (from & 7)) === 2 && (to >> 3) === (from >> 3)) {
    if (inCheck(s)) return 'You cannot castle out of check.';
    return 'Castling is not allowed here: the king may not have moved, the squares between must be empty and safe.';
  }
  const names = { p: 'A pawn', n: 'A knight', b: 'A bishop', r: 'A rook', q: 'The queen', k: 'The king' };
  return `${names[typeOf(p)]} cannot move there.`;
}

// ---------- notation ----------

export function toSAN(s, m, legal = legalMoves(s)) {
  let san;
  if (m.castle) san = m.castle === 'k' ? 'O-O' : 'O-O-O';
  else {
    const t = typeOf(m.piece);
    if (t === 'p') {
      san = m.captured ? `${FILES[m.from & 7]}x${sqName(m.to)}` : sqName(m.to);
      if (m.promotion) san += '=' + m.promotion.toUpperCase();
    } else {
      san = t.toUpperCase();
      const rivals = legal.filter((o) => o.piece === m.piece && o.to === m.to && o.from !== m.from);
      if (rivals.length) {
        const sameFile = rivals.some((o) => (o.from & 7) === (m.from & 7));
        const sameRank = rivals.some((o) => (o.from >> 3) === (m.from >> 3));
        if (!sameFile) san += FILES[m.from & 7];
        else if (!sameRank) san += String((m.from >> 3) + 1);
        else san += sqName(m.from);
      }
      if (m.captured) san += 'x';
      san += sqName(m.to);
    }
  }
  const after = makeMove(s, m);
  if (inCheck(after)) san += legalMoves(after).length ? '+' : '#';
  return san;
}

// Reads SAN leniently (also "0-0", "e8Q", "Ng1f3", "e2e4", annotations like "!?" are ignored). Returns the move or null.
export function moveFromSAN(s, text, legal = legalMoves(s)) {
  let t = String(text || '').trim().replace(/[!?]+$/, '').replace(/[+#]+$/, '').replace(/e\.p\.$/, '');
  if (/^[0O]-[0O](-[0O])?$/.test(t)) {
    const side = t.length > 3 ? 'q' : 'k';
    return legal.find((m) => m.castle === side) || null;
  }
  const uci = /^([a-h][1-8])-?([a-h][1-8])([qrbnQRBN])?$/.exec(t);
  if (uci) {
    const from = sqIndex(uci[1]);
    const to = sqIndex(uci[2]);
    const promo = uci[3] ? uci[3].toLowerCase() : undefined;
    const found = legal.filter((m) => m.from === from && m.to === to && m.promotion === (m.promotion ? promo || 'q' : undefined));
    if (found.length === 1) return found[0];
  }
  const re = /^([NBRQK])?([a-h])?([1-8])?[x:]?([a-h][1-8])(?:=?\(?([NBRQ])\)?)?$/.exec(t);
  if (!re) return null;
  const type = re[1] ? re[1].toLowerCase() : 'p';
  const ff = re[2] ? FILES.indexOf(re[2]) : -1;
  const fr = re[3] ? +re[3] - 1 : -1;
  const to = sqIndex(re[4]);
  const promo = re[5] ? re[5].toLowerCase() : undefined;
  const found = legal.filter((m) => typeOf(m.piece) === type && m.to === to
    && (ff < 0 || (m.from & 7) === ff) && (fr < 0 || (m.from >> 3) === fr) && m.promotion === promo);
  return found.length === 1 ? found[0] : null;
}

// ---------- game state ----------

// The position part used for repetition: pieces, side to move, castling rights and a usable en passant square.
export function positionKey(s) {
  const fen = toFEN(s).split(' ');
  let ep = '-';
  if (s.ep >= 0 && legalMoves(s).some((m) => m.ep)) ep = fen[3];
  return `${fen[0]} ${fen[1]} ${fen[2]} ${ep}`;
}

export function insufficientMaterial(board) {
  const minors = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p) continue;
    const t = typeOf(p);
    if (t === 'k') continue;
    if (t === 'p' || t === 'r' || t === 'q') return false;
    minors.push({ t, sq });
  }
  if (minors.length <= 1) return true; // bare kings, or one knight or bishop
  if (minors.every((x) => x.t === 'b')) {
    const shade = isLightSquare(minors[0].sq);
    return minors.every((x) => isLightSquare(x.sq) === shade); // bishops all on one colour can never mate
  }
  return false;
}

// Plays SAN moves from a start position. Returns { states, moves (with .san), error? }.
export function replay(startFen = START_FEN, sans = []) {
  const states = [parseFEN(startFen)];
  const moves = [];
  for (let i = 0; i < sans.length; i++) {
    const s = states[states.length - 1];
    const legal = legalMoves(s);
    const m = moveFromSAN(s, sans[i], legal);
    if (!m) return { states, moves, error: { index: i, san: sans[i], message: `Move ${moveLabel(s, sans[i])} is not legal in that position.` } };
    moves.push({ ...m, san: toSAN(s, m, legal) });
    states.push(makeMove(s, m));
  }
  return { states, moves };
}

export function moveLabel(s, san) {
  return `${s.fullmove}${s.turn === 'w' ? '.' : '…'} ${san}`;
}

// The status after the last state: { over, result, reason, check, turn, text }.
export function gameStatus(states) {
  const s = states[states.length - 1];
  const legal = legalMoves(s);
  const check = inCheck(s);
  const side = s.turn === 'w' ? 'White' : 'Black';
  const out = (result, reason, text) => ({ over: true, result, reason, check, turn: s.turn, text });
  if (!legal.length) {
    if (check) return out(s.turn === 'w' ? '0-1' : '1-0', 'checkmate', `Checkmate — ${s.turn === 'w' ? 'Black' : 'White'} wins`);
    return out('1/2-1/2', 'stalemate', 'Stalemate — draw');
  }
  if (insufficientMaterial(s.board)) return out('1/2-1/2', 'insufficient', 'Draw — neither side can checkmate');
  if (s.halfmove >= 100) return out('1/2-1/2', 'fifty', 'Draw by the fifty-move rule');
  const key = positionKey(s);
  let seen = 0;
  // Only positions since the last capture or pawn move can repeat.
  for (let i = states.length - 1, back = 0; i >= 0 && back <= s.halfmove; i--, back++) if (positionKey(states[i]) === key) seen++;
  if (seen >= 3) return out('1/2-1/2', 'threefold', 'Draw by threefold repetition');
  return { over: false, result: '*', reason: null, check, turn: s.turn, text: check ? `Check — ${side} to move` : `${side} to move` };
}

// ---------- PGN ----------

const SEVEN = ['Event', 'Site', 'Date', 'Round', 'White', 'Black', 'Result'];
const pgnEscape = (v) => String(v ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]+/g, ' ');

export function toPGN({ headers = {}, moves = [], result = '*', startFen = START_FEN } = {}) {
  const h = { Event: 'Casual game', Site: 'Studiolo', Date: '????.??.??', Round: '-', White: '?', Black: '?', ...headers, Result: result };
  const start = parseFEN(startFen || START_FEN);
  if (startFen && startFen !== START_FEN) { h.SetUp = '1'; h.FEN = startFen; }
  const lines = [];
  for (const k of SEVEN) lines.push(`[${k} "${pgnEscape(h[k])}"]`);
  for (const k of Object.keys(h)) if (!SEVEN.includes(k)) lines.push(`[${k} "${pgnEscape(h[k])}"]`);
  const tokens = [];
  let num = start.fullmove;
  let turn = start.turn;
  moves.forEach((m, i) => {
    const san = typeof m === 'string' ? m : m.san;
    if (turn === 'w') tokens.push(`${num}.`);
    else if (i === 0) tokens.push(`${num}...`);
    tokens.push(san);
    if (turn === 'b') num++;
    turn = other(turn);
  });
  tokens.push(result);
  const text = [];
  let line = '';
  for (const tok of tokens) {
    if (line && line.length + 1 + tok.length > 79) { text.push(line); line = tok; }
    else line = line ? `${line} ${tok}` : tok;
  }
  if (line) text.push(line);
  return `${lines.join('\n')}\n\n${text.join('\n')}\n`;
}

// Reads the first game of a PGN file. Comments, variations and NAGs are skipped.
// Returns { headers, startFen, sans, result } or throws an Error with a plain message.
export function parsePGN(text) {
  const src = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const headers = {};
  const lines = src.split('\n');
  let i = 0;
  while (i < lines.length && !lines[i].trim()) i++;
  for (; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l) { if (Object.keys(headers).length) { i++; break; } continue; }
    const m = /^\[\s*([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\s*\]$/.exec(l);
    if (!m) break;
    headers[m[1]] = m[2].replace(/\\(.)/g, '$1');
  }
  let body = lines.slice(i).join('\n');
  // The movetext of the first game ends at the next header block.
  const next = body.search(/\n\s*\[[A-Za-z]/);
  if (next >= 0) body = body.slice(0, next);
  let clean = '';
  let depth = 0;
  for (let k = 0; k < body.length; k++) {
    const c = body[k];
    if (c === '{') { const end = body.indexOf('}', k); k = end < 0 ? body.length : end; clean += ' '; continue; }
    if (c === ';') { const end = body.indexOf('\n', k); k = end < 0 ? body.length : end; clean += ' '; continue; }
    if (c === '(') { depth++; continue; }
    if (c === ')') { depth = Math.max(0, depth - 1); continue; }
    if (depth === 0) clean += c;
  }
  const sans = [];
  let result = headers.Result && /^(1-0|0-1|1\/2-1\/2|\*)$/.test(headers.Result) ? headers.Result : '*';
  for (let tok of clean.split(/\s+/)) {
    if (!tok) continue;
    if (/^(1-0|0-1|1\/2-1\/2|½-½|\*)$/.test(tok)) { result = tok === '½-½' ? '1/2-1/2' : tok; continue; }
    if (/^\$\d+$/.test(tok)) continue;
    tok = tok.replace(/^\d+\.(\.\.)?/, '').replace(/^\d+…/, '');
    if (!tok || /^\.+$/.test(tok)) continue;
    sans.push(tok);
  }
  const startFen = headers.FEN ? headers.FEN : START_FEN;
  parseFEN(startFen); // throws on a bad FEN
  if (!sans.length && !Object.keys(headers).length) throw new Error('This file has no chess game in it.');
  return { headers, startFen, sans, result };
}

// ---------- testing ----------

export function perft(s, depth) {
  if (depth === 0) return 1;
  const moves = legalMoves(s);
  if (depth === 1) return moves.length;
  let n = 0;
  for (const m of moves) n += perft(makeMove(s, m), depth - 1);
  return n;
}

export const PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

// Pieces each side has lost compared with a full set, and the material balance (positive = White ahead).
export function material(board) {
  const full = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const count = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  let balance = 0;
  for (const p of board) {
    if (!p || typeOf(p) === 'k') continue;
    count[colorOf(p)][typeOf(p)]++;
    balance += (colorOf(p) === 'w' ? 1 : -1) * PIECE_VALUE[typeOf(p)];
  }
  const lost = { w: [], b: [] };
  for (const c of ['w', 'b']) {
    for (const t of ['q', 'r', 'b', 'n', 'p']) for (let k = count[c][t]; k < full[t]; k++) lost[c].push(t);
  }
  return { lost, balance };
}
