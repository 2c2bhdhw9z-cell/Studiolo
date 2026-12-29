# Card w8-os-frontend-5: Scacchi, chess

- Seat **os-frontend-5** (app screens). Port **18110**. Worktree `/projects/sandbox/wt/os-frontend-5`, branch `os-frontend-5/w8` (fresh from `main`).
- **Deadline 08:12 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 08:07 stop, commit, report.
- Read `team/TEAM.md` ("Building an app"), `web/os/README.md`, `web/ui/README.md`, `web/theme/LOOK.md`, `server/routes/data.js`.

## Goal
Scacchi (subtitle "Chess", id `chess`, category `play`, order 90, `fileTypes: [".pgn"]`), Studiolo's first game. Chess is the traditional game (not a branded one); everything here is the team's own code. It must know every rule.

## Build in `web/apps/chess/`
Put the rules in `web/apps/chess/rules.js` (pure functions) with unit tests in `tests/unit/chess-rules.test.mjs`: legal move generation including castling (both sides, through-check forbidden), en passant, promotion (choose the piece), check, checkmate, stalemate, threefold repetition, the fifty-move rule and insufficient material; standard algebraic notation (SAN) for every move; FEN load and save; PGN export and import. Include perft tests from the start position (depth 3 = 8,902 nodes) and a known tricky position.

P1:
- **Board** drawn in the Studiolo style (inlaid squares, your own SVG pieces, clear at small sizes), with coordinates, the last move highlighted, legal-move dots when a piece is picked, check shown on the king; move by click-click or by drag; illegal moves are refused with a short note; flip the board.
- **Play the computer** (alpha-beta search with move ordering and a material plus position evaluation), with levels from Apprentice to Master that differ in depth and time; the computer answers within about two seconds and never makes an illegal move. **Play a friend** on the same screen.
- **Move list** in SAN, clickable to review earlier positions (arrows to step back and forth); captured pieces and material balance; status line ("White to move", "Check", "Checkmate — Black wins", "Stalemate — draw").
- **Undo** (takes back the computer's reply too), New game (choose colour and level), Resign, offer a draw (the computer accepts when it is behind).
- **Saved games:** the current game is saved per user on the server (`/api/data/chess/games`) and resumes after a reload; a list of finished games with results; export a game as `.pgn` into `/Documents`, and open a `.pgn` from Cabinet to replay it.
- **Puzzles** (P2): a dozen famous mates-in-two to solve.

## Test
Unit tests (perft, every special rule). Real browser on your port at 1440×900 with real clicks: play e2-e4 and see the computer answer; play Fool's mate as Black against a friend game (f3 e5 g4 Qh4#) and see the checkmate message; castle; promote; Undo; reload mid-game and continue; export a PGN and open it from Cabinet. Both themes. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section and commit: what you built, 12 to 15 proposed feature lines under `## Scacchi`, gaps, requests.

## Report
(filled in by os-frontend-5, 07:52 UTC; last full browser run 07:53, 26/26 checks pass)

### What I built (`web/apps/chess/`, all our own code)
- `rules.js` (pure): legal moves with castling on both sides (no castling out of, through or into check), en passant (incl. the rank-pin case), promotion to any piece, check, checkmate, stalemate, threefold repetition, fifty-move rule, insufficient material (bare kings, one minor, same-colour bishops); SAN out (with file/rank/square disambiguation, `+`/`#`) and lenient SAN in (`0-0`, `e8Q`, `Ng1f3`, `e2e4`, `!?`); FEN load (with plain-word errors) and save; PGN export (Seven Tag Roster, SetUp/FEN, 80-column lines) and import (comments, `;`, variations, NAGs, results); `whyIllegal()` for the refusal note; perft.
- `ai.js` + `worker.js`: iterative-deepening alpha-beta (negamax) with move ordering (previous best, MVV-LVA captures, promotions, killers), quiescence search, repetition/fifty-move awareness, mate scores; evaluation = material + our own formula-based piece-square bonuses (king safety / endgame king). Runs in a module Web Worker so the board never freezes. Levels Apprentice (1 ply, 0.3 s, noisy), Journeyman (2), Adept (3), Expert (4), Master (up to 6 plies, 2 s).
- `app.js` / `pieces.js` / `app.css`: inlaid maple/walnut board inside the inlay ring, our own SVG pieces, coordinates, last move tinted with the accent, legal-move dots and capture rings, red ring on a king in check; click-click or drag; refusal note; flip; promotion chooser (Escape/Cancel); move list in SAN (click a move, ← → Home End, "Back to the game"); captured pieces and +material per player; status line; Undo (takes back the computer's reply too; while it thinks, cancels and takes back your move); New game (computer or friend, White/Black/Random, level); Resign (confirm); Offer a draw (computer accepts only when its own short search says it is behind by more than half a pawn; friend: the other side confirms); quiet "Saving… / Saved".
- Saved games in `/api/data/chess/games` (one item per game, whole game PUT on every move, queued saves). The newest unfinished game resumes after a reload or in a new window; other tabs follow via `data.changed`. **Games** lists finished games (result, how it ended, moves, date) to replay, export or delete. **Export PGN** → save dialog in `/Documents`; **Open PGN** and Cabinet double-click (`fileTypes: [".pgn"]`) open a read-only replay titled "Scacchi — name.pgn".
- `puzzles.js`: 12 mates in two (smothered, Anastasia, Boden, back rank, Opera, Légal, Lolli, long diagonal, f7, K+Q, K+R, two rooks). The unit test proves each one: no mate in one, the main line is legal and mates, and every defence to the key is mated. Any key that forces mate is accepted; a wrong move is taken back with a note.
- Seed: `seed/files/Documents/Opera game (Morphy, 1858).pgn` (33 plies, checked by replay).

### Verified
- `node --test tests/unit/chess-rules.test.mjs`: 13 tests pass. Perft: start depth 1/2/3 = 20/400/8,902; Kiwipete 48/2,039/97,862; position 3 to depth 4 = 43,238; positions 4 and 5 to depth 3 (9,467 / 62,379). Each level answers from the start in under 2.6 s with a legal move; finds Rd8#; takes a hanging queen. All 113 unit tests in `tests/unit/` pass.
- `tests/e2e/chess.sh 18110 <shots>` (real clicks and drags at 1440×900, fresh server): **26 checks, ALL OK, `agent-browser errors` empty**. e2-e4 and the computer answers; illegal d2-d5 refused ("A pawn cannot move there."); reload mid-game and continue by drag; Undo takes back two plies; review by clicking a move; Fool's mate (f3 e5 g4 Qh4#) shows "Checkmate — Black wins"; O-O; promotion chooser and hxg8=N; Export PGN to /Documents; Cabinet double-click opens it as a replay; a new window resumes the current game; as Black the computer opens and the board flips; draw offer declined at the start; Resign shows "Black resigned — White wins"; Games lists it; the smothered-mate puzzle is solved; lamplight theme.
- Screenshots (looked at): `/projects/sandbox/ops/shots/os-frontend-5/chess-01-e4.png`, `chess-02-after-reload.png`, `chess-03-fools-mate.png`, `chess-04-castled.png`, `chess-05-promotion.png`, `chess-06-opened-from-cabinet.png`, `chess-07-as-black.png`, `chess-08-games.png`, `chess-09-puzzle.png`, `chess-07-lamplight.png`.

### Proposed feature lines
## Scacchi
- Play the computer: open Scacchi, click the e2 pawn and then e4, and within about two seconds the computer answers and both moves appear in the move list.
- Move by drag or by click: drag the g1 knight to f3 (or click it, see the dots on its legal squares, then click f3) and the move is played.
- Illegal moves are refused: in a new game click e2 and then e5; the pawn stays and a note says "A pawn cannot move there."
- Checkmate: click New game, choose "A friend here", Start, and play f2-f3, e7-e5, g2-g4, d8-h4; the status says "Checkmate — Black wins" and the white king is ringed in red.
- Castling: in a friend game play e4 e5 Nf3 Nc6 Bc4 Bc5, then click e1 and g1; the rook moves to f1 and the move list shows O-O.
- Promotion with a choice: in a friend game play h4 g5 hxg5 a6 g6 a5 gxh7 a4, then move the h7 pawn to g8, pick the knight under "Promote to", and the list shows hxg8=N.
- Undo: against the computer play e2-e4, wait for its reply and click Undo; your move and the reply are both taken back.
- Review the game: click any earlier move in the list (or press ← and →) to see that position, then click "Back to the game".
- Levels and colours: click New game, choose The computer, You play Black, Level Master, Start; the board turns so Black is at the bottom and the computer makes the first move within about two seconds.
- Draw offer and resigning: at the start of a computer game click Offer a draw (Scacchi declines because it is not behind), then click Resign and confirm; the status says you resigned and who wins.
- Saved per person: play two moves against the computer and reload the page; Scacchi reopens the same game and you can go on playing.
- Finished games: click Games to see every finished game with its result and how it ended, and click one to replay it move by move.
- Export as PGN: click Export PGN and Save; the .pgn file appears in /Documents in Cabinet.
- Open a PGN from Cabinet: in Cabinet open Documents and double-click "Opera game (Morphy, 1858).pgn"; Scacchi shows Morphy's game as a replay you can step through with the arrows.
- Puzzles: click Puzzles, choose "Philidor's smothered mate", move the queen from d5 to g8, and after Rxg8 move the knight from h6 to f7; the status says checkmate.

### Decisions
- Threefold repetition and the fifty-move rule end the game as a draw automatically (no claim button); insufficient material too.
- Starting a new game while one is in progress keeps the old one in Games as "Not finished" instead of asking.
- The board woods and piece colours are fixed values in `app.css` (`--chess-*` custom properties, slightly dimmed in lamplight): white pieces must stay light and black dark in both themes, like the app icons. Highlights, check ring, dots and everything around the board use tokens.
- Captured pieces are counted from the game's own start position (so puzzles and FEN starts show only what was taken in play); the +number is the real material difference on the board.
- Opening a PGN with an illegal move shows the game up to that move with a warning; only the first game of a multi-game PGN is read.

### Gaps
- Two Scacchi windows in the same browser tab don't see each other's moves (own-tab echoes are skipped by `clientId`); another tab or browser does update.
- Pieces are moved with the mouse (or touch) only; there is no keyboard way to pick a square yet (← → Home End, Escape and all buttons and dialogs do work by keyboard).
- Which puzzles you solved is not saved. No chess clocks. Levels are not rated or tuned beyond depth and time.

### Credits
- None: rules, search, evaluation, pieces and puzzle positions are our own. The seeded Opera game (Morphy, Paris 1858) is a historical game record (facts, no copyright).

### Requests
- None blocking. Architect: add `tests/e2e/chess.sh` to the merge checks (needs a fresh server; it writes one .pgn to the demo account's /Documents).
