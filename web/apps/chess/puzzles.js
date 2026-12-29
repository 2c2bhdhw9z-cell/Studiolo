// Mates in two for Scacchi's Puzzles: White to move and mate in two. Every position is checked by
// tests/unit/chess-rules.test.mjs (each defence has a mate in one after the first move).
export const PUZZLES = [
  { id: 'smothered', name: 'Philidor’s smothered mate', hint: 'Give the queen away on g8.', fen: '5r1k/6pp/7N/3Q4/8/8/5PPP/6K1 w - - 0 1', solution: ['Qg8+', 'Rxg8', 'Nf7#'] },
  { id: 'anastasia', name: 'Anastasia’s mate', hint: 'Open the h-file for the rook.', fen: '5r1k/4N1pp/8/3R3Q/8/8/5PPP/6K1 w - - 0 1', solution: ['Qxh7+', 'Kxh7', 'Rh5#'] },
  { id: 'boden', name: 'Boden’s mate', hint: 'Two bishops cross in front of the king.', fen: '2kr3r/pp1n1ppp/2n5/8/5B2/5Q2/PPP1BPPP/R5K1 w - - 0 1', solution: ['Qxc6+', 'bxc6', 'Ba6#'] },
  { id: 'backrank', name: 'The back rank', hint: 'The rook on d8 is the only guard.', fen: '3r2k1/pp3ppp/2n5/8/8/8/PP2QPPP/4R1K1 w - - 0 1', solution: ['Qe8+', 'Rxe8', 'Rxe8#'] },
  { id: 'waiting', name: 'King and rook: the quiet step', hint: 'Bring the king closer first.', fen: '7k/1R6/5K2/8/8/8/8/8 w - - 0 1', solution: ['Kg6', 'Kg8', 'Rb8#'] },
  { id: 'opera', name: 'The Opera mate (after Morphy, Paris 1858)', hint: 'Deflect the knight from the d-file.', fen: '4kb1r/p2n1ppp/4q3/6B1/8/1Q6/PPP2PPP/2KR4 w - - 0 1', solution: ['Qb8+', 'Nxb8', 'Rd8#'] },
  { id: 'legal', name: 'Légal’s mate', hint: 'Start with a check on f7.', fen: 'r2qkbnr/ppp2ppp/2np4/4N3/2B1P3/2N5/PPPP1PPP/R1BbK2R w KQkq - 0 6', solution: ['Bxf7+', 'Ke7', 'Nd5#'] },
  { id: 'lolli', name: 'Lolli’s mate', hint: 'The pawn on f6 guards g7.', fen: '5rk1/5p1p/5Pp1/8/7Q/8/5PPP/6K1 w - - 0 1', solution: ['Qh6', 'g5', 'Qg7#'] },
  { id: 'diagonal', name: 'The long diagonal', hint: 'Line the queen up with the bishop.', fen: '6k1/5p1p/6p1/8/8/8/1B3Q2/6K1 w - - 0 1', solution: ['Qf6', 'g5', 'Qg7#'] },
  { id: 'f7', name: 'The weak f7 square', hint: 'The pawn on g6 helps the queen.', fen: '5rk1/5pp1/6P1/8/8/8/8/3Q2KR w - - 0 1', solution: ['Qb3', 'Re8', 'Qxf7#'] },
  { id: 'queen', name: 'King and queen: take away the last square', hint: 'The king helps first.', fen: 'k7/8/2K5/8/8/8/8/6Q1 w - - 0 1', solution: ['Kb6', 'Kb8', 'Qg8#'] },
  { id: 'rooks', name: 'Two rooks: the lawnmower', hint: 'One rook cuts off the seventh rank.', fen: '6k1/8/8/8/8/8/1R6/2R3K1 w - - 0 1', solution: ['Rb7', 'Kh8', 'Rc8#'] },
];
