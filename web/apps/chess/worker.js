// Runs Scacchi's search off the page thread so the board stays responsive while the computer thinks.
import { parseFEN } from './rules.js';
import { search, acceptsDraw } from './ai.js';

self.onmessage = (e) => {
  const { id, kind, fen, history, level, color } = e.data || {};
  try {
    const s = parseFEN(fen);
    if (kind === 'draw') {
      self.postMessage({ id, accept: acceptsDraw(s, color) });
      return;
    }
    const r = search(s, { level, history });
    self.postMessage({ id, move: r.move && { from: r.move.from, to: r.move.to, promotion: r.move.promotion }, depth: r.depth, score: r.score });
  } catch (err) {
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};
