// Unit tests for Scacchi's rules: node --test tests/unit/chess-rules.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  START_FEN, parseFEN, toFEN, legalMoves, makeMove, toSAN, moveFromSAN, perft, replay, gameStatus,
  toPGN, parsePGN, insufficientMaterial, sqIndex, whyIllegal, inCheck, material,
} from '../../web/apps/chess/rules.js';
import { search, LEVELS } from '../../web/apps/chess/ai.js';
import { PUZZLES } from '../../web/apps/chess/puzzles.js';

const sans = (fen) => { const s = parseFEN(fen); return legalMoves(s).map((m) => toSAN(s, m)).sort(); };
const play = (fen, list) => replay(fen, list.split(' ').filter(Boolean));

test('perft from the start position', () => {
  const s = parseFEN(START_FEN);
  assert.equal(perft(s, 1), 20);
  assert.equal(perft(s, 2), 400);
  assert.equal(perft(s, 3), 8902);
});

test('perft in tricky positions (castling, en passant, promotion, pins)', () => {
  // "Kiwipete"
  const kiwi = parseFEN('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
  assert.equal(perft(kiwi, 1), 48);
  assert.equal(perft(kiwi, 2), 2039);
  assert.equal(perft(kiwi, 3), 97862);
  // Rook endgame with en passant pins along the rank
  const p3 = parseFEN('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1');
  assert.equal(perft(p3, 1), 14);
  assert.equal(perft(p3, 2), 191);
  assert.equal(perft(p3, 3), 2812);
  assert.equal(perft(p3, 4), 43238);
  // Promotions with check and castling rights for one side only
  const p4 = parseFEN('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1');
  assert.equal(perft(p4, 1), 6);
  assert.equal(perft(p4, 2), 264);
  assert.equal(perft(p4, 3), 9467);
  const p5 = parseFEN('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8');
  assert.equal(perft(p5, 1), 44);
  assert.equal(perft(p5, 2), 1486);
  assert.equal(perft(p5, 3), 62379);
});

test('FEN load and save round-trips', () => {
  for (const fen of [START_FEN, 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', '8/8/8/8/8/8/8/K6k b - - 12 70']) {
    assert.equal(toFEN(parseFEN(fen)), fen);
  }
  const after = play(START_FEN, 'e4').states[1];
  assert.equal(toFEN(after), 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
  assert.throws(() => parseFEN('8/8/8/8/8/8/8/8 w - - 0 1'), /king/);
  assert.throws(() => parseFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP w KQkq - 0 1'), /eight ranks/);
  assert.throws(() => parseFEN('4k3/8/8/8/8/8/8/4K2R x - - 0 1'), /side to move/);
  assert.throws(() => parseFEN('4k3/4R3/8/8/8/8/8/4K3 w - - 0 1'), /in check/);
});

test('castling on both sides, and never through or out of check', () => {
  const fen = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1';
  assert.ok(sans(fen).includes('O-O'));
  assert.ok(sans(fen).includes('O-O-O'));
  const after = play(fen, 'O-O O-O-O').states[2];
  assert.equal(toFEN(after), '2kr3r/8/8/8/8/8/8/R4RK1 w - - 2 2');
  // A black rook on f8 attacks f1: no king-side castling through check; queen side still fine.
  const through = '4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1';
  assert.ok(!sans(through).includes('O-O'));
  assert.ok(sans(through).includes('O-O-O'));
  // In check: no castling at all.
  const checked = '4k3/8/8/8/8/8/4r3/R3K2R w KQ - 0 1';
  assert.ok(!sans(checked).some((m) => m.startsWith('O-O')));
  assert.match(whyIllegal(parseFEN(checked), sqIndex('e1'), sqIndex('g1')), /castle out of check/);
  // b1 attacked does not stop queen-side castling (the king does not cross b1), but a piece on b1 does.
  assert.ok(sans('1r2k3/8/8/8/8/8/8/R3K3 w Q - 0 1').includes('O-O-O'));
  assert.ok(!sans('4k3/8/8/8/8/8/8/RN2K3 w Q - 0 1').includes('O-O-O'));
  // Moving the king or a rook, or losing a rook, removes the right.
  assert.equal(play(fen, 'Kf1').states[1].castling, 'kq');
  assert.equal(play(fen, 'Rh2').states[1].castling, 'Qkq');
  assert.equal(play(fen, 'Rxa8+').states[1].castling, 'Kk');
});

test('en passant only right after the double step', () => {
  const r = play(START_FEN, 'e4 a6 e5 d5');
  const s = r.states[4];
  assert.equal(toFEN(s).split(' ')[3], 'd6');
  const m = moveFromSAN(s, 'exd6');
  assert.ok(m && m.ep);
  const after = makeMove(s, m);
  assert.equal(after.board[sqIndex('d5')], null, 'the captured pawn leaves the board');
  assert.equal(toSAN(s, m), 'exd6');
  // One move later the chance is gone.
  const late = play(START_FEN, 'e4 a6 e5 d5 Nf3 h6').states[6];
  assert.equal(moveFromSAN(late, 'exd6'), null);
  // En passant that would expose the king on the rank is illegal.
  assert.ok(!sans('8/8/8/K2pP2r/8/8/8/7k w - d6 0 1').includes('exd6'));
});

test('promotion to any piece, with SAN', () => {
  const fen = '8/P6k/8/8/8/8/8/K7 w - - 0 1';
  const list = sans(fen);
  for (const p of ['Q', 'R', 'B', 'N']) assert.ok(list.includes(`a8=${p}`), `a8=${p}`);
  const s = parseFEN(fen);
  const under = makeMove(s, moveFromSAN(s, 'a8=N'));
  assert.equal(under.board[sqIndex('a8')], 'N');
  assert.equal(moveFromSAN(s, 'a8Q').promotion, 'q', 'lenient: no "="');
  assert.equal(toSAN(s, moveFromSAN(s, 'a8=Q')), 'a8=Q');
  // A capture that promotes and mates.
  assert.equal(play('1r4k1/P4ppp/8/8/8/8/8/K7 w - - 0 1', 'axb8=Q#').moves[0].san, 'axb8=Q#');
});

test('check, checkmate and stalemate', () => {
  const fool = play(START_FEN, 'f3 e5 g4 Qh4#');
  assert.equal(fool.error, undefined);
  assert.equal(fool.moves[3].san, 'Qh4#');
  const st = gameStatus(fool.states);
  assert.equal(st.over, true);
  assert.equal(st.reason, 'checkmate');
  assert.equal(st.result, '0-1');
  assert.equal(st.text, 'Checkmate — Black wins');
  const scholar = play(START_FEN, 'e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7#');
  assert.equal(gameStatus(scholar.states).text, 'Checkmate — White wins');
  const check = play(START_FEN, 'e4 f5 Qh5+');
  assert.equal(check.moves[2].san, 'Qh5+');
  assert.equal(gameStatus(check.states).text, 'Check — Black to move');
  const stale = gameStatus([parseFEN('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')]);
  assert.equal(stale.reason, 'stalemate');
  assert.equal(stale.text, 'Stalemate — draw');
  assert.equal(gameStatus([parseFEN(START_FEN)]).text, 'White to move');
});

test('threefold repetition, fifty-move rule and insufficient material', () => {
  const rep = play(START_FEN, 'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8');
  assert.equal(gameStatus(rep.states).reason, 'threefold');
  assert.equal(gameStatus(rep.states.slice(0, 8)).over, false, 'twice is not enough');
  const fifty = gameStatus([parseFEN('4k3/8/8/8/8/8/8/R3K3 w - - 100 80')]);
  assert.equal(fifty.reason, 'fifty');
  assert.equal(gameStatus([parseFEN('4k3/8/8/8/8/8/8/R3K3 w - - 99 80')]).over, false);
  assert.equal(insufficientMaterial(parseFEN('4k3/8/8/8/8/8/8/4K3 w - - 0 1').board), true);
  assert.equal(insufficientMaterial(parseFEN('4k3/8/8/8/8/8/8/4KN2 w - - 0 1').board), true);
  assert.equal(insufficientMaterial(parseFEN('4kb2/8/8/8/8/8/8/2B1K3 w - - 0 1').board), true, 'bishops on the same colour');
  assert.equal(insufficientMaterial(parseFEN('4k1b1/8/8/8/8/8/8/2B1K3 w - - 0 1').board), false, 'bishops on opposite colours');
  assert.equal(insufficientMaterial(parseFEN('4k3/8/8/8/8/8/8/3NKN2 w - - 0 1').board), false, 'two knights');
  assert.equal(insufficientMaterial(parseFEN('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1').board), false);
  assert.equal(gameStatus([parseFEN('4k3/8/8/8/8/8/8/4KB2 b - - 0 1')]).reason, 'insufficient');
});

test('SAN disambiguation by file, rank and square', () => {
  const files = sans('7k/8/8/8/8/8/8/R4RK1 w - - 0 1');
  assert.ok(files.includes('Rab1') && files.includes('Rfb1'));
  const ranks = sans('7k/R7/8/8/8/8/R7/K7 w - - 0 1');
  assert.ok(ranks.includes('R7a5') && ranks.includes('R2a5'));
  const squares = sans('7k/8/8/8/Q1Q5/8/Q7/7K w - - 0 1');
  assert.ok(squares.includes('Qa4b3'), squares.join(' '));
  assert.ok(squares.includes('Qcb3') && squares.includes('Q2b3'), squares.join(' '));
  assert.ok(moveFromSAN(parseFEN(START_FEN), 'Ng1f3'));
  assert.ok(moveFromSAN(parseFEN(START_FEN), 'e2e4'));
  assert.equal(moveFromSAN(parseFEN(START_FEN), 'e5'), null);
});

test('PGN export and import round-trip', () => {
  const game = play(START_FEN, 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7');
  const pgn = toPGN({ headers: { White: 'Ana "the rook" Ferrara', Black: 'Scacchi (Master)', Date: '2026.12.29' }, moves: game.moves, result: '*' });
  assert.match(pgn, /^\[Event "Casual game"\]/);
  assert.match(pgn, /\[White "Ana \\"the rook\\" Ferrara"\]/);
  assert.match(pgn, /1\. e4 e5 2\. Nf3 Nc6 3\. Bb5 a6 4\. Ba4 Nf6 5\. O-O Be7 \*/);
  const back = parsePGN(pgn);
  assert.equal(back.headers.White, 'Ana "the rook" Ferrara');
  assert.deepEqual(back.sans, game.moves.map((m) => m.san));
  assert.equal(back.result, '*');
  // Comments, variations, NAGs and a result.
  const rich = parsePGN('[Event "Test"]\n[Result "0-1"]\n\n1. f3 {weak} e5 (1... e6 2. g4) 2. g4?? $4 Qh4# ; mate\n0-1\n');
  assert.deepEqual(rich.sans, ['f3', 'e5', 'g4??', 'Qh4#']);
  assert.equal(rich.result, '0-1');
  const r = replay(rich.startFen, rich.sans);
  assert.equal(r.error, undefined);
  assert.equal(gameStatus(r.states).reason, 'checkmate');
  // A start position from FEN, Black to move first.
  const fen = '4k3/8/8/8/8/8/4P3/4K3 b - - 0 30';
  const fromFen = toPGN({ startFen: fen, moves: ['Kd7', 'e4'], result: '*' });
  assert.match(fromFen, /\[SetUp "1"\]/);
  assert.match(fromFen, /30\.\.\. Kd7 31\. e4 \*/);
  assert.equal(parsePGN(fromFen).startFen, fen);
  assert.throws(() => parsePGN(''), /no chess game/);
  assert.match(replay(START_FEN, ['e4', 'e4']).error.message, /not legal/);
});

test('material and captured pieces', () => {
  const s = play(START_FEN, 'e4 d5 exd5 Qxd5').states[4];
  const m = material(s.board);
  assert.deepEqual(m.lost.w, ['p']);
  assert.deepEqual(m.lost.b, ['p']);
  assert.equal(m.balance, 0);
  assert.equal(inCheck(s), false);
});

test('the computer finds mate in one and never plays an illegal move', () => {
  const s = parseFEN('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
  const r = search(s, { level: 'adept' });
  assert.equal(toSAN(s, r.move), 'Rd8#');
  // From the start, every level answers quickly with a legal move.
  for (const level of Object.keys(LEVELS)) {
    const st = parseFEN(START_FEN);
    const t0 = Date.now();
    const res = search(st, { level });
    assert.ok(Date.now() - t0 < 2600, `${level} took ${Date.now() - t0} ms`);
    assert.ok(legalMoves(st).some((m) => m.from === res.move.from && m.to === res.move.to), level);
  }
  // It takes a hanging queen.
  const hang = parseFEN('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1');
  assert.equal(toSAN(hang, search(hang, { level: 'journeyman', noise: 0 }).move), 'Rxd5');
});

test('every puzzle is a real mate in two', () => {
  assert.ok(PUZZLES.length >= 12);
  for (const p of PUZZLES) {
    const s = parseFEN(p.fen);
    assert.ok(!legalMoves(s).some((m) => gameStatus([makeMove(s, m)]).reason === 'checkmate'), `${p.name}: no mate in one`);
    const r = replay(p.fen, p.solution);
    assert.equal(r.error, undefined, `${p.name}: the main line is legal`);
    assert.equal(gameStatus(r.states).reason, 'checkmate', `${p.name}: the main line ends in mate`);
    const first = moveFromSAN(s, p.solution[0]);
    assert.ok(first, `${p.name}: first move ${p.solution[0]}`);
    const after = makeMove(s, first);
    const replies = legalMoves(after);
    assert.ok(replies.length > 0, `${p.name}: the first move must not mate at once`);
    for (const rep of replies) {
      const a2 = makeMove(after, rep);
      const mates = legalMoves(a2).filter((m) => gameStatus([makeMove(a2, m)]).reason === 'checkmate');
      assert.ok(mates.length > 0, `${p.name}: after ${p.solution[0]} ${toSAN(after, rep)} there is no mate`);
    }
  }
});
