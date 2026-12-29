// Mates in two for Scacchi's Puzzles: White to move and mate in two. Every position is checked by
// tests/unit/chess-rules.test.mjs (each defence has a mate in one after the first move).
export const PUZZLES = [
  { id: 'smothered', name: 'Philidor’s smothered mate', hint: 'Give the queen away on g8.', fen: 'r6k/6pp/7N/3Q4/8/8/5PPP/6K1 w - - 0 1', solution: ['Qg8+', 'Rxg8', 'Nf7#'] },
  { id: 'anastasia', name: 'Anastasia’s mate', hint: 'Open the h-file for the rook.', fen: '5r1k/4N1pp/8/3R3Q/8/8/5PPP/6K1 w - - 0 1', solution: ['Qxh7+', 'Kxh7', 'Rh5#'] },
  { id: 'boden', name: 'Boden’s mate', hint: 'Two bishops cross in front of the king.', fen: '2kr3r/pp1n1ppp/2n5/8/5B2/5Q2/PPP1BPPP/R5K1 w - - 0 1', solution: ['Qxc6+', 'bxc6', 'Ba6#'] },
  { id: 'backrank', name: 'The back rank', hint: 'The rook on d8 is the only guard.', fen: '3r2k1/pp3ppp/2n5/8/8/8/PP2QPPP/4R1K1 w - - 0 1', solution: ['Qe8+', 'Rxe8', 'Rxe8#'] },
  { id: 'waiting', name: 'King and rook: the quiet step', hint: 'Bring the king closer first.', fen: '7k/1R6/5K2/8/8/8/8/8 w - - 0 1', solution: ['Kg6', 'Kg8', 'Rb8#'] },
];
