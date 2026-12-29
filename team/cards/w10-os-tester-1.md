# Card w10-os-tester-1: approve the Orrery, Vademecum and Coffer lines

- Seat **os-tester-1** (tests). Port **18114**. Worktree `/projects/sandbox/wt/os-tester-1`, branch `os-tester-1/w10` (current `main`).
- **Deadline 09:30 UTC. This is the last card before the hard stop (09:51:59 UTC).** Run `date -u`; never guess the time. At 09:25 stop, commit, report. Anything not committed by 09:30 is lost.
- Read `team/TEAM.md`, your `team/tests/w8-os-tester-1.md` (same format), then the proposed lines in the Report sections of `team/cards/w9-os-frontend-1.md` (Orrery, Vademecum) and `team/cards/w9-os-frontend-6.md` (Coffer).

## Do
1. `main` on your port, fresh `DATA_DIR`, 1440×900.
2. Every proposed line exactly as written with real clicks and keys: **PASS**, **FAIL** or **REWORD** (with the corrected line). Screenshot and look. Use `agent-browser press <key>` for keys.
3. Judge-style checks: a second account sees none of the first account's vault (and Coffer's data on the server holds no plain passwords: check `/api/data/coffer/vault/main` with `agent-browser eval`); Orrery's numbers are real (compare with `/api/stats`).
4. Write `team/tests/w10-os-tester-1.md` with ONE fenced paste-ready block under `## Orrery`, `## Vademecum`, `## Coffer`. Do whole apps first; if time runs short, say which app is not done.

Do not fix app code. Reply with counts of PASS, REWORD and FAIL, and the worst bug.

## Report
(filled in by os-tester-1, 09:06 UTC)

**Done. All three apps tested: 26 PASS, 3 REWORD, 0 FAIL** (Orrery 8 / 1 / 0, Vademecum 7 / 0 / 0, Coffer 11 / 2 / 0). Results, evidence and the three paste-ready blocks are in `team/tests/w10-os-tester-1.md`.

- Build: `main` at 99d0158, a fresh `DATA_DIR` for every run, agent-browser at 1440x900. Ports 18114 (Orrery, two runs, and extra checks), 18214 (Vademecum), 18314 (Coffer).
- Method: real clicks and keys; each app opened with App Cabinet, typing its name, Enter. `eval` only read state.
- Scripts and logs: `/projects/sandbox/ops/os-tester-1/w10/` (`o1.sh`, `o2.sh`, `v1.sh`, `c1.sh`, `x1.sh` and `.log` files). Screenshots: `/projects/sandbox/ops/shots/os-tester-1/w10/`; I opened and looked at the ones each verdict cites.
- REWORDs:
  - Orrery "History charts": on a fresh server the charts cover less than a minute. The app says "at most the last 30 minutes". I left out the unobserved 20-second claim.
  - Coffer "Change passphrase": the dialog needs the new passphrase twice. As written it answers "The two new passphrases are not the same."
  - Coffer "Encrypted backup": Export opens a save dialog, and the file is written only after Save.
- Judge-style checks, all passing:
  - A second account (otto) sees "Create your vault", and the vault document answers 404 for otto.
  - The server's vault document holds only salt, iterations (310000), verifier and `{id, iv, ciphertext}` items, with no plain password, username, title, note, card number or passphrase. The exported `.coffer` file holds no plain text either.
  - Orrery's numbers match `/api/stats` and `/api/fs/usage`.
  - otto's Orrery lists only otto's session, and otto cannot sign out demo's session (404).
  - `agent-browser errors` was empty in every run.
- Bugs: no failing line. Minor: Vademecum's search snippet for "lock screen" highlights "screen" in "half the screen" instead of showing The lock screen section.
- Requests: none. Credits: none.
