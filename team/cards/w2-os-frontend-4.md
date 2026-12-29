# Card w2-os-frontend-4: Commonplace, the notebook

- Seat **os-frontend-4** (app screens). Port **18109**. Worktree `/projects/sandbox/wt/os-frontend-4`, branch `os-frontend-4/w2`.
- **Deadline 03:45 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 03:40 stop, commit, report.
- Read `team/TEAM.md` (all of it, including "Building an app"), `PLAN.md`, `web/os/README.md`, `web/ui/README.md`, `web/theme/LOOK.md`, and the header of `server/routes/fs.js`.

## Goal
Commonplace (subtitle "Notes", id `commonplace`, category `work`, order 20, `fileTypes: [".md"]`) is a commonplace book: quick notes that link to each other. Notes are plain Markdown files in `/Notes` (subfolders are notebooks), so they also show up in Cabinet and survive anywhere.

## Build in `web/apps/commonplace/`
P1:
- **Three panes:** notebooks and tags (left), the note list with a search box and sort (updated or title; pinned notes first, with a pin mark), and the editor.
- **Editor:** a Markdown text editor with a small toolbar (bold, italic, heading, bullet list, checklist, quote, code, link, wikilink) and keyboard shortcuts (Ctrl+B, Ctrl+I), with Edit, Split and Preview modes. Autosave exactly as TEAM.md says, with a quiet "Saved" state. The note's title is its file name; renaming the title renames the file (and wikilinks pointing to it, P2).
- **Preview:** headings, emphasis, lists, checklists (clicking a box in the preview ticks it in the file), quotes, code blocks, tables, links and images. Use a vetted renderer: you may vendor `marked` (MIT) and `DOMPurify` (Apache-2.0 / MPL-2.0) as single ESM files into `web/vendor/` (new files only) and must sanitise all HTML. Report both for CREDITS.md.
- **Links:** `[[Note name]]` renders as a link that opens that note, and offers to create it if it does not exist. A "Linked from" panel lists backlinks. The status bar counts words, links and backlinks.
- **Tags:** `#tag` in the text makes the note show under that tag in the left pane.
- **Notebooks:** create, rename and delete notebooks (folders under `/Notes`); move a note to another notebook.
- **Pin** a note (store pinned paths with `os.settings` `app.commonplace.pinned`).
- **Trash with Undo:** deleting asks for confirmation, moves the file to Trash, and offers Undo, which restores it to the same notebook and the same place in the list.
- **Today's note:** a button that opens or creates `/Notes/Daily/YYYY-MM-DD.md` (local date).
- **Open from elsewhere:** `args.path` opens that note (Cabinet and the command bar use this). The window title is the note's name.
- **Live:** `fs.changed` refreshes the list without disturbing the note being typed.
- **Export:** download the note as `.md` or as a standalone `.html`.

P2: an outline of headings, rename updates wikilinks, a small graph of links.

## Seed
`web/apps/commonplace/seed/files/Notes/`: four or five good sample notes that link to each other and show tags, a checklist and a table (for example "Welcome to Commonplace", "Reading notes: The Prince", "Ideas", "Recipes/Torta della nonna").

## Test
In the real browser on your port: create a note, type with real key presses, wait for "Saved", keep typing, reload, and check every word is there; add a `[[link]]` and follow it; check the backlink; tick a checklist box in the preview; pin a note; delete one and Undo; create a notebook and move a note there; search. Sign up a second account and check it sees none of the first account's notes. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section below and commit: what you built, 12 to 15 proposed feature lines under `## Commonplace`, credits, known gaps, requests.

## Report
(to be filled in by os-frontend-4)
