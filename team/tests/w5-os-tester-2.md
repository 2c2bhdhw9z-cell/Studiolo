# w5-os-tester-2: Letters, Salon, the corrected Docket line and the System mail and chat lines, tested in a real browser

- Tester: os-tester-2, 05:11 to 05:57 UTC, 2026-12-29. Build: `main` at 54063c4 (branch `os-tester-2/w5`), `node server/index.js` with a fresh `DATA_DIR` for every run, agent-browser at 1440x900, Lamplight theme, browser zone UTC.
- Accounts: demo / demo, plus accounts made with "Create an account" on the sign-in page (carla, dora, ana, vito), each in its own session.
- Method: real clicks, keys and drags (`click`, `dblclick`, `keyboard type`, `press`, `drag`, `mouse down/move/up`, `hover`, `download`). `eval` only read state (values, caret, focus, server copies). Two set-up steps used the API on purpose: ana posting 70 "History line N" messages, and the third-account privacy probes.
- Scripts and logs: `/projects/sandbox/ops/os-tester-2/w5-*.sh` and `w5-*.log`. Screenshots: `/projects/sandbox/ops/shots/os-tester-2/w5/`. `agent-browser errors` was empty for every session in every run.
- Verdicts: **PASS** = reproduced as written. **REWORD** = works, but the line is not exactly right; the corrected line contains only what I reproduced. **FAIL** = could not be done as written. **UNTESTED** = my tool could not drive that step, so the line is not approved.
- Tool limit: in every run, a session signed in as a newly made third account (dora, vito) showed its desktop, but no click reached it, not even closing the Welcome window (`r-01-vito-letters.png`). So the third-account checks are API calls made from that account's signed-in page, not screens.

**Totals: 45 PASS, 2 REWORD, 0 FAIL, 2 UNTESTED** (Letters 13 / 1 / 0 / 1, Salon 13 / 1 / 0 / 1, Docket 1 / 0 / 0, System 18 / 0 / 0).

## Letters

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Welcome letter and attachments | PASS | l1-01-inbox, l1-02-welcome, l1-03-saved, l1-05-open-commonplace | Unread, paper-clip, from Lorenzo Ghiberti. Save to my files said "Saved to /Downloads/Studiolo guide.md."; Open opened Commonplace on "Studiolo guide"; Download gave the 527-byte file. |
| 2 | Write with name suggestions | PASS | l1-06-suggest, l1-07-composed, l1-08-sent, l1-09-sentfolder | "bia" suggested "Bianca Visconti @bianca"; Enter made the chip; Ctrl+Enter: "Letter sent."; in Sent. |
| 3 | Attach your files | REWORD | l2-01-filedialog, l3-01-carla-live, l3-03-carla-open | Attach opened the file dialog on Documents; a double-click attached "Reading list.txt 583 B". carla saw the paper-clip, Download gave the file and Save said "Saved to /Downloads/Reading list.txt." **Open said "No app opens "Reading list.txt"; it is in /Downloads/Reading list.txt."**, so the corrected line drops "or open it". |
| 4 | Unknown recipient | PASS | l1-10-unknown | Exact text under To; Sent still held 1 letter. |
| 5 | Drafts save themselves | PASS | l1-12-reloaded, l1-13-drafts, l1-14-discard-draft-ask, l1-15-drafts-empty | After a reload the panel was open with the subject and text. Drafts listed it, and Escape and × both kept it. Discard asked first and then deleted it. |
| 6 | Reply in a conversation | PASS | l3-04-reply, l3-05-thread | R gave "Re: Garden plans" with "On Tue, 29 Dec 2026, 05:36 UTC, Demo wrote:" and "> Shall we…"; demo saw "2 letters in this conversation, oldest first", newest open. |
| 7 | Forward with attachments | PASS | l3-08-carla-fwd | F gave "Fwd: Welcome to your Studiolo" with "Studiolo guide.md 527 B"; carla received it with the attachment. |
| 8 | Live mail and notifications | PASS | l3-06-demo-live, l3-07-demo-opened, l3-01-carla-live, l3-02-carla-opened | Inbox count went from 1 to 2 in 157 ms, no reload. The toast read "New letter from carla / Lunch on Friday?", and clicking it opened that letter. The other direction also worked (160 ms). |
| 9 | Search | PASS | l1-16-search | / focused "Search letters"; "guide" gave "Search results 1 letter"; Escape brought back the Inbox with an empty field; "trattoria" (letter text) found carla's letter. |
| 10 | Archive, Trash and restore | PASS | l3-09-archive, l1-29-trash, l1-30-delete-forever-ask, l1-31-empty-ask, l1-32-trash-empty | E: "Archived." and the letter left the Inbox. Move to Inbox: "Moved to Inbox.". #: "Moved to the Trash.". Delete forever asked, and the letter then gave 404. Empty Trash asked, then showed "The Trash is empty.". |
| 11 | Stars, labels and unread | PASS | l1-17-starred, l1-19-feast-added, l1-20-feast-view, l1-22-unread | Starred lists it. "feast" under Labels lists only that letter. Mark unread made it bold again (weight 700). |
| 12 | Select several letters | PASS | l3-10-two, l3-11-bulk | "2 selected Archive Delete Mark read Mark unread"; Mark unread / Mark read applied to both; select all + Archive emptied the Inbox into Archive. |
| 13 | Keyboard | PASS | l3 log, l2 log | J/K and Down/Up moved between letters, A gave "Re: Lunch on Friday?" to carla, and F gave "Fwd: …". E archived and # moved the letter to the Trash. C opened a new letter and / focused search. |
| 14 | Signature | PASS | l1-23-signature, l1-24/25/26-sig-* | "Signature saved. It is added to new letters." A new letter, a reply and a forward all start with two empty lines, then "Demo, from the Study". |
| 15 | Private mail | UNTESTED | l3 log, q/r logs | Not reproduced on screen (tool limit). From dora's signed-in page, every one of demo's letters returned 404, and so did every attachment download and save. Mail search for "tulips" returned `{"messages":[]}`. |

## Salon

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Rooms and direct messages | PASS | s3-01-sidebar | General with Bianca's last message; Bianca Visconti DM with 1 unread. |
| 2 | Read General | PASS | s3-02-general | "Today", messages grouped by sender with times, the red "New" line. |
| 3 | New room | PASS | s3-03-newroom | "# Workshop Chisels and glue Members 1". |
| 4 | Browse and join | REWORD | s3-04-browse, s3-05-joined, s3-22-left | Join opened Workshop and added it to the sidebar (Members 2). Leave room **asks first** (a "Leave room" button in a dialog); after confirming, Workshop left ana's sidebar. |
| 5 | Live messages and typing | PASS | s3-06-typing | "Demo is typing…" on ana's side; the message arrived 319 ms after Enter. |
| 6 | Markdown and new lines | PASS | s3-07-markdown | `<strong>bold</strong> <em>italic</em> <code>code</code><br><a href="https://example.com" target="_blank">`. |
| 7 | Mention | PASS | s3-08-toast, s3-09-mention-open | "@de" picker showed "Demo @demo". The toast read "ana mentioned you in #Workshop" (demo was in General), and clicking it opened Workshop with that message highlighted. |
| 8 | Reply | PASS | s3-10-reply | "Replying to ana: …"; quote above the answer on both sides; clicking the quote highlighted the original. |
| 9 | Edit with Up | PASS | s3-11-edited | The edit box held the last message, with focus. Enter saved it, and both sides showed "(edited)". |
| 10 | Delete | PASS | s3-13-delete-ask | Dialog Cancel / Delete; the message was gone on both sides. |
| 11 | Reactions | PASS | s3-12-reaction | ana saw "👍 Like 1", tooltip "Demo reacted with 👍"; clicking the chip again removed it on both sides. |
| 12 | Direct message | PASS | q-01-dm-unread, q-02-seen | New message → "ana" → Enter opened the DM; ana saw it with 1 unread; "Seen" appeared after she opened it. "Only Ana": vito's page got 404 for the DM and no search hits (API, tool limit). |
| 13 | Drafts per room | PASS | s3-14-draft | "Unsent draft for the workshop" was back after General → Workshop (caret 29, focus). |
| 14 | History and Jump to latest | UNTESTED | s3-16-history-top, q-03-history-top, h-01-after-diag | Mouse wheel, `scroll up` and PageUp over the list never moved `.salon-list` (scrollTop stayed 941 or 1864), so I could not scroll up with real input. Diagnostic (05:46, not a test): setting `scrollTop = 0` from the console stayed at 0 (no pull back down) and "Jump to latest" appeared. So the cause is most likely my tool's wheel; a person with a mouse should try the line before it goes in. |
| 15 | Search | PASS | s3-19-search-jump | "History line 7" listed its hit ("#Workshop 05:37 ana: History line 7"), and clicking it opened the room with that message highlighted. |

## Docket

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Move by drag (corrected) | PASS | d-02-drag, d-03-mouse-up, d-04-mouse-down, d-05-reloaded, d2-01-errands, d-07-altup | Personal, Sort: Manual. `drag` row 3 onto row 1 → "Book the dentist" first; mouse down/8 moves/up from row 4 to top of row 1 → "Morning stretches" first; row 1 to the bottom of the last row → moved below; order kept after reload; onto Errands: Personal 4 → 3, Errands 3 → 4; Alt+Up / Alt+Down move the selected task. |

Typing a new due date key by key now keeps the time: "Pay the rent" 09:00, typed 0 2 0 3 2 0 2 7 → server `2027-02-03 09:00` (d2-02-date). The "Task details" line needs no change.

## System (mail and chat lines that failed in w4 only because the apps were missing)

| # | Line | Verdict | Evidence |
|---|---|---|---|
| S13 | Welcome letter (app version) | PASS | l1-01-inbox |
| S14 | Search letters (app version) | PASS | l3 log ("trattoria") |
| S15 | General (app version) | PASS | s3-02-general, smoke run ("please welcome Demo") |
| S16 | Send a letter | PASS | l1-08-sent, l1-09-sentfolder |
| S17 | Unknown recipient | PASS | l1-10-unknown |
| S18 | Attach a file | PASS | l2-02-attached, l3 log (carla's download held the file) |
| S19 | Save an attachment | PASS | l1-03-saved, l1-04-saved2, l1-33-cabinet-downloads ("Studiolo guide (2).md" next to "Studiolo guide.md") |
| S20 | Reply with a quote | PASS | l3-04-reply, l3-05-thread |
| S21 | Forward | PASS | l3-08-carla-fwd |
| S22 | Drafts | PASS | l1-12-reloaded, l1-13-drafts |
| S23 | Archive and trash | PASS | l3-09-archive, l1-30-delete-forever-ask (404 afterwards) |
| S24 | Labels ("work") | PASS | l1-21-work-view ("work 1 letter", only Garden plans) |
| S25 | Direct message (Bianca, after a reload) | PASS | s2-02-bianca-reloaded |
| S26 | Live chat | PASS | s2-03-typing ("ana is typing…", 321 ms) |
| S27 | Mentions ("@demo hello", Salon closed) | PASS | s2-04-mention-toast, s2-05-mention-open (highlight = that message) |
| S28 | Rooms | PASS | s3-04-browse, s3-05-joined (ana joined and wrote) |
| S29 | Room topic | PASS | s3-15-topic (ana saw "Chisels, glue and varnish" without a reload) |
| S30 | Reactions and edits | PASS | s3-11-edited, s3-12-reaction |

## Judge-style checks

| # | Check | Result | Notes |
|---|---|---|---|
| C1 | A third account can read none of the other two accounts' letters, attachments or DMs | PASS (API only) | From dora's page: 404 on every letter, attachment download and attachment save. From vito's page: 403 on Workshop, which he is not in, and 404 on the demo–ana DM. Searching "zebra" and "tulips" found nothing. Screens not checked (tool limit). |
| C2 | A letter's notification arrives on the other side and opens the letter | PASS | Both directions (l3-01/02, l3-06/07). |
| C3 | Slow typing in Salon while the other side posts | PASS | Four chunks with two of ana's posts after each. The value stayed intact, the caret ended at 64/64 and focus stayed in the box (s2-06-slow-typing). |
| C4 | Drafts survive a reload | PASS (Letters) | l1-12-reloaded. Salon drafts are per room in memory and are lost on a reload (stated by the builder, not claimed by a line). |
| C5 | Docket mouse drag reorder | PASS | See Docket line 1. |

## Bugs found (worst first)
1. **Letters: Open on a .txt attachment does nothing useful.** On "Reading list.txt" it says "No app opens "Reading list.txt"; it is in /Downloads/Reading list.txt." (l3-03-carla-open). The proposed Attach line promised "or open it". The demo files include .txt files (Reading list.txt in Documents, Ideas.txt on the desk); I did not check whether double-clicking them in Cabinet hits the same message.
2. **Salon history could not be scrolled with my tool** (Salon 14). Most likely a tool limit (see the diagnostic), but the line is unproven until a person scrolls with a mouse.
3. Salon: Leave room asks first; the line did not say so (reworded).

## Final lines for FEATURES.md (all reproduced as written)

```
## Letters
- Welcome letter and attachments: sign in as demo and open Letters; the Inbox shows an unread "Welcome to your Studiolo" from Lorenzo Ghiberti with a paper-clip, and in the letter "Save to my files" under "Studiolo guide.md" says "Saved to /Downloads/Studiolo guide.md", "Open" opens it in Commonplace and "Download" downloads it.
- Write with name suggestions: click Write (or press C), type "bia" in To and press Enter to add Bianca Visconti as a chip, add a subject and text, and click Send (or press Ctrl+Enter); Letters says "Letter sent." and the letter is in Sent.
- Attach your files: in a new letter click Attach, double-click "Reading list.txt" in Documents and send the letter to a second account; they see a paper-clip on it and can Download it or save it to their files.
- Unknown recipient: write to "nobody-here" and click Send; Letters says "There is no one called "nobody-here" on this Studiolo. Check the To line." under To and sends nothing.
- Drafts save themselves: start a letter, type a subject and some text and reload the page; the letter is still open with every word and it is listed in Drafts; × or Escape closes it and keeps the draft, and Discard asks first and deletes it.
- Reply in a conversation: open a received letter and click Reply (or press R); the reply starts with "Re:" and "On <date>, <name> wrote:" above the quoted text, and once it is sent both letters show together in the reading pane, oldest first, with the newest open.
- Forward with attachments: open Lorenzo's welcome letter, click Forward (or press F), add a person and send; they receive "Fwd: Welcome to your Studiolo" with "Studiolo guide.md" attached.
- Live mail and notifications: with a second account in another browser, send demo a letter; demo's Inbox count and list update at once without a reload, a "New letter from …" notification appears, and clicking it opens that letter.
- Search: press / in Letters and type a word from a letter; every letter with it in the subject, text, names, attachment names or labels is listed under "Search results", and Escape clears the search.
- Archive, Trash and restore: open a letter and click Archive (or press E); it leaves the Inbox and is in Archive, where "Move to Inbox" brings it back; Delete (or #) moves it to the Trash, where "Delete forever" and "Empty Trash" ask first.
- Stars, labels and unread: click the star on a letter in the list, then open it and choose Labels, "New label…" and type "feast"; "feast" appears under Labels in the sidebar and lists only that letter, and "Mark unread" makes the letter bold again.
- Select several letters: tick the boxes of two letters (or the box above the list for all of them) and click Archive, Delete, Mark read or Mark unread; the action applies to all of them.
- Keyboard: with Letters focused and no field active, C writes, R replies, A replies to all, F forwards, E archives, # deletes, J and K (or Down and Up) open the next and previous letter, and / jumps to search.
- Signature: click "Letters settings", choose "Signature…", type "Demo, from the Study" and click Save; new letters, replies and forwards start with that signature.

## Salon
- Rooms and direct messages: sign in as demo, open Salon from the shelf, and the sidebar lists General with its last message and a direct message from Bianca Visconti with an unread count.
- Read General: open General, and the residents' welcome messages are grouped by sender under "Today" with their times, below a red "New" line.
- New room: click "New room", type the name "Workshop" and the topic "Chisels and glue", press Enter, and #Workshop opens with that topic in its header.
- Browse and join: as a second account, click "Browse rooms" and press Join next to Workshop, and the room opens and appears in the sidebar; Room > Leave room, confirmed, takes it away again.
- Live messages and typing: with demo and a second account in Workshop in two browsers, start typing as one, and the other sees "<name> is typing…" and then the message as soon as Enter is pressed.
- Markdown and new lines: type "**bold** _italic_ `code`", press Shift+Enter, type https://example.com and press Enter, and the message shows bold, italic and code on the first line and a clickable link on the second.
- Mention: in Workshop type "@de", press Enter to pick Demo, finish the message and send it, and demo gets a notification "… mentioned you in #Workshop" that opens Salon at that message, highlighted.
- Reply: hover a message, click the Reply arrow, write an answer and press Enter, and the answer shows the original quoted above it; clicking the quote scrolls to the original.
- Edit with Up: in an empty composer press the Up arrow, change the text and press Enter, and both people see the new text marked "(edited)" without reloading.
- Delete: hover one of your own messages, click the bin and confirm Delete, and the message disappears for both people.
- Reactions: hover a message and click 👍 (labelled "Like" where the system has no emoji font), and the other person sees "👍 1" at once; hovering the chip says who reacted, and clicking it again removes your reaction.
- Direct message: click "New message", type "ana" and press Enter, send a message, and only Ana sees it; when she opens it, "Seen" appears under it on your side.
- Drafts per room: type a message in Workshop without sending it, switch to General and back, and the text is still in the composer.
- Search: type a word from an older message in "Search messages", click the result, and Salon opens that room scrolled to the message, highlighted.

## Docket
- Move by drag: drag a task onto "Errands" in the sidebar and it moves to that list; with Sort set to Manual, drag a task above or below another task to reorder the list (or select it and press Alt+Up or Alt+Down).

## System
- Welcome letter: sign in as demo, open Letters, and the Inbox shows an unread "Welcome to your Studiolo" from Lorenzo Ghiberti with "Studiolo guide.md" attached.
- Send a letter: sign in as demo, write to `bianca` with a subject and text, press Send, and the letter appears in Sent.
- Unknown recipient: write to `nobody-here` and press Send, and Letters says no one by that name is on this Studiolo instead of sending.
- Attach a file: write a letter, attach /Documents/<any file> from your files, and send it; a second account that receives it can download the attachment.
- Save an attachment: open the welcome letter, choose "Save to my files" on "Studiolo guide.md", and Cabinet shows it in /Downloads (a second save is named "Studiolo guide (2).md").
- Reply with a quote: open a received letter, choose Reply, and the reply starts with "On <date>, <name> wrote:" and the quoted text and stays in the same conversation.
- Forward: open a letter with an attachment, choose Forward, send it to another account, and they receive "Fwd: <subject>" with the attachment.
- Drafts: start a letter, close it without sending, and it is waiting in Drafts after a reload.
- Archive and trash: archive a letter and it leaves the Inbox and appears in Archive; delete it from Trash and it is gone for good.
- Search letters: type a word from a letter's text in the Letters search and that letter is listed.
- Labels: give a letter the label "work", choose "work" under Labels, and only letters with that label are listed.
- General: sign in as demo, open Salon, and General shows the residents' welcome messages and "please welcome Demo".
- Direct message: open the conversation with Bianca Visconti, write a message, and it is still there after a reload.
- Live chat: with two accounts in two browsers, a message sent in General appears at once for the other person, together with "<name> is typing…".
- Mentions: write "@demo hello" in General from another account, and demo gets a notification that opens Salon at that message.
- Rooms: create a room called "Workshop", and a second account finds it in the room list, joins it and can write in it.
- Room topic: in a room you belong to, set the topic to "Chisels and glue", and every member sees the new topic without reloading.
- Reactions and edits: react 👍 to a message and edit your own message, and the other person sees the reaction and "(edited)" without reloading.
```

Left out: Letters "Private mail" (UNTESTED on screen; the API shows the mail is private) and Salon "History and Jump to latest" (UNTESTED: real scrolling not reproduced). The System Welcome letter, Search letters and General lines above replace the API versions now in FEATURES.md.
