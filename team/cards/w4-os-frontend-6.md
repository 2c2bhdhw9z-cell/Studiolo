# Card w4-os-frontend-6: Salon, rooms and direct messages

- Seat **os-frontend-6** (app screens). Port **18111**. Worktree `/projects/sandbox/wt/os-frontend-6`, branch `os-frontend-6/w4` (fresh from `main`).
- **Deadline 05:15 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 05:10 stop, commit, report.
- Read `team/TEAM.md` ("Building an app"), `web/os/README.md`, `web/ui/README.md`, `web/theme/LOOK.md`, and the **Salon (chat) API** in `team/cards/w3-os-backend-3.md` (Report). Presence: see `team/cards/w1-os-backend-2.md` (Report).

## Goal
Salon (subtitle "Chat", id `salon`, category `connect`, order 55) is where the people of this Studiolo talk, live. Every account is already in General with a few messages from the residents and a direct message from Bianca Visconti.

## Build in `web/apps/salon/`
P1:
- **Sidebar:** rooms with unread counts and the last message, direct messages with avatars and an online dot, "Browse rooms" (join and leave), "New room" (name and topic), "New message" (pick a person to open a DM).
- **Conversation:** messages grouped by sender and day with times; "edited" marks; links clickable; simple Markdown (bold, italic, code); a "New" line at the first unread message; the room's name and topic in the header with a members list.
- **Composer:** Enter sends, Shift+Enter makes a new line; @ opens a mention picker of the room's members; reply to a message (quoted above the composer); the draft of each room is kept when you switch rooms.
- **Your messages:** edit (Up arrow in an empty composer edits your last message) and delete (asks first).
- **Reactions:** a small set of emoji on hover; counts and who reacted on hover.
- **Live:** new messages, edits, reactions and read marks appear without reloading; "Bianca is typing…" shows while the other person types; the composer never loses focus or text because of a live update; scrolling up to read older messages (paged) is not yanked back down, and a "Jump to latest" button appears instead.
- **Search** your rooms' messages and jump to a hit.
- **Mentions** notify the person mentioned (the server does this); clicking the notification opens the room at that message (`args: { roomId, messageId }`).

## Test
Real browser on your port at 1440×900: as demo read General and Bianca's DM; create a second account in another session (`--session os-frontend-6-b`) and chat both ways in a new room and in a DM, with typing indicators, an edit, a delete, a reaction, a reply and a mention; scroll up through history while the other side posts; reload and see everything; a third account cannot read the DM. Both themes. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section and commit: what you built, 12 to 15 proposed feature lines under `## Salon`, gaps, requests.

## Report
(filled in by os-frontend-6, 2026-12-29 ~04:45 UTC)

### What I built
Salon (`salon`, "Chat", category `connect`, order 55, `single: true`), against os-backend-3's chat API. No server or shell files changed.
- `web/apps/salon/manifest.json`, `app.js` (1018 lines), `app.css` (369 lines, tokens only, scoped under `.salon`).
- `web/apps/salon/model.js` (224 lines): pure helpers for message text (bold, italic, strike, inline and fenced code, quotes, http(s) links, @mentions), grouping and the New line, the mention picker, typing and "who reacted" labels, and "seen by".
- `tests/unit/salon-model.test.mjs`: 12 tests, including code fences, links, mentions inside words and e-mail addresses, and the New line. `node --test tests/unit/*.test.mjs` passes 50/50.

What a person gets:
- **Sidebar.**
  - Rooms with the last message, the time and an unread count.
  - Direct messages with avatars and an online dot. Presence comes from `GET /api/presence`, polled every 15 s.
  - "Browse rooms" (Join, Open, Leave), "New room" (name and topic) and "New message" (find a person, Enter opens the DM).
  - "Search messages" lists hits from all your rooms. Clicking one opens that room scrolled to the message and highlights it, paging back through history when needed.
- **Conversation.**
  - Day headings (Today, Yesterday, a date). Messages are grouped by sender within 5 minutes, with times in the person's clock setting.
  - "(edited)" marks, clickable links, simple Markdown, and a red "New" line before the first unread message from someone else.
  - Messages that mention you are tinted.
  - The header shows the name and topic. Clicking the topic changes it. "Members N" opens a members panel; click a person to message them. The Room menu has Change topic…, Rename room… (creator only) and Leave room.
  - "Seen" (DM) or "Seen by …" (room) appears under your last message, live.
- **Composer.**
  - Enter sends and Shift+Enter makes a new line.
  - "@" opens a picker of the room's members: arrows move, Enter or Tab picks, Escape closes.
  - Reply quotes the message above the composer; Escape or × cancels it.
  - Each room keeps its own draft, reply and open edit while you switch rooms.
  - If sending fails, the text comes back. This is in the code but I did not try it in the browser.
- **Your messages.** Up in an empty composer edits your last message in place: Enter saves, Escape cancels. Delete asks first. Saving an empty edit offers to delete.
- **Reactions.** Six emoji (👍 ❤️ 😂 🎉 😮 🙏) appear on hover or focus. Chips show counts; a tooltip says who reacted ("You and Ana Ferrara reacted with 👍"). Clicking a chip toggles your reaction.
- **Live updates.**
  - `chat.message`, `chat.updated` (edits, reactions, deletes), `chat.read`, `chat.typing` ("Ana is typing…", 6 s on our clock) and `chat.room` (topic, rename, join and leave) update the screen without a reload.
  - The composer is never re-mounted, so its text and focus survive every live update.
  - When the event stream reconnects, the open room catches up (`t6.sh`, `t62-a-after-restart.png`). I stopped and restarted the server while demo had text in the composer, and Ana posted right after the restart. Demo's view showed Ana's message, and the composer kept its text and focus.
- **History.** Pages of 50 load as you scroll up, and the scroll position is kept. While you are scrolled up, new messages never pull you down: a "Jump to latest · N new" button appears instead.
- **Read marks.** A room is marked read only when its newest message is in view and the window is focused. Opening a room at its New line keeps the unread count until you reach the bottom.
- **Notifications.** A mention notification opens Salon at `{ roomId, messageId }`, scrolled to the message and highlighted. Tried in the browser with Salon closed, with Salon open on the same room, and with the same notification clicked twice. Opening a different room at a message uses the same code as search, which I tried in the browser. The window then keeps `{ roomId }`, so a reload reopens the last room.

### Verified in the browser (1440×900, port 18111, fresh data dir, real clicks and keys)
The scripts are `tests/browser/salon/t1.sh` to `t6.sh`; see the README there. `t1.sh` starts from an empty data dir. Screenshots are in `/projects/sandbox/ops/shots/os-frontend-6/`.
- **As demo** (`t01-a-general.png`, `t02-a-bianca-dm.png`): General shows the residents' messages and "please welcome Demo". Bianca's DM has 1 unread.
- **Second account** `ana`, registered in session `os-frontend-6-b`:
  - Demo made "Workshop" with a topic through New room (`t03`, `t04`). Ana joined it through Browse rooms (`t05`).
  - Demo typed and Ana saw "Demo is typing…" (`t06`). After Enter, Ana got the message with bold and a link.
  - Ana replied with Reply and "@de" + Enter in the picker (`t07`). Demo saw "Ana is typing…", then the reply with its quote, tinted as a mention, and a notification "Ana Ferrara mentioned you in #Workshop" (`t08`).
  - Demo's 👍 reached Ana ("👍 1: Demo"). Demo's Up-arrow edit showed "(edited)" on Ana's side (`t09`). Demo's delete asked first (`t10`) and the message vanished on Ana's side.
  - Ana's DM through New message showed on demo's side with 1 unread (`t11`).
- **History:** Ana posted 90 messages. Demo scrolled to the top, and older pages loaded (92 messages held). While Ana posted 3 more, the view stayed at the top and "Jump to latest · 3 new" appeared (`t12`). The button went to the bottom.
- **Reload:** the reload reopened the last room with its messages (`t13`).
- **Third account** `vito`: `GET` on the Demo–Ana DM gives 404, and searching "private" finds nothing.
- **Day theme** (`t20` to `t32`) and **Lamplight** (all others):
  - The draft stayed in Workshop while demo visited General, and survived a delete in that room.
  - The notification opened the message (`t21`, `t32` with Salon closed). Clicking the same notification a second time worked again (`t41`).
  - A search hit 80 messages back paged and highlighted it (`t30`). The members panel works (`t31`).
- **Read marks** (`t40`): with 30 unread in General, opening it shows the New line and the server still says 30 unread. After Jump to latest it says 0.
- **`t5.sh`:**
  - Shift+Enter, `code`, _italic_ and ~~strike~~ render as `<code>`, `<em>` and `<del>`. Ana opening the DM made "Seen" appear for demo (`t50`).
  - Escape cancels an edit and focus returns to the composer.
  - The new topic and the rename to "Bottega" reached Ana live (`t51`). Ana's Room > Leave room moved her to General, and demo's member count went to 1.
- **Narrow window** (`t61`, `t63`): I dragged the window's corner down to its minimum size. The sidebar shrinks to 200 px, the members panel floats over the messages, and a long topic ends in "…".
- `agent-browser errors` was empty for all three sessions in every run.
- Two independent code reviews found 4 bugs. All are fixed:
  - Opening a room at the New line marked everything read. Retested in `t40`.
  - A second click on the same notification did nothing. Retested in `t41`.
  - Code typed on the opening ``` line was dropped. Retested in the browser and covered by a unit test (`t64-a-codeblock.png`).
  - A failed send could lose its text when the person had started typing again. The fix is in the code; I did not try it in the browser.
- I also fixed two smaller issues: keys of an input method composition are left alone, and the typing signal is throttled per room.

### Proposed feature lines
## Salon
- Rooms and direct messages: sign in as demo, open Salon from the shelf, and the sidebar lists General with its last message and a direct message from Bianca Visconti with an unread count.
- Read General: open General, and the residents' welcome messages are grouped by sender under "Today" with their times, below a red "New" line.
- New room: click "New room", type the name "Workshop" and the topic "Chisels and glue", press Enter, and #Workshop opens with that topic in its header.
- Browse and join: as a second account, click "Browse rooms" and press Join next to Workshop, and the room opens and appears in the sidebar; Room > Leave room takes it away again.
- Live messages and typing: with demo and a second account in Workshop in two browsers, start typing as one, and the other sees "<name> is typing…" and then the message as soon as Enter is pressed.
- Markdown and new lines: type "**bold** _italic_ `code`", press Shift+Enter, type https://example.com and press Enter, and the message shows bold, italic and code on the first line and a clickable link on the second.
- Mention: in Workshop type "@de", press Enter to pick Demo, finish the message and send it, and demo gets a notification "… mentioned you in #Workshop" that opens Salon at that message, highlighted.
- Reply: hover a message, click the Reply arrow, write an answer and press Enter, and the answer shows the original quoted above it; clicking the quote scrolls to the original.
- Edit with Up: in an empty composer press the Up arrow, change the text and press Enter, and both people see the new text marked "(edited)" without reloading.
- Delete: hover one of your own messages, click the bin and confirm Delete, and the message disappears for both people.
- Reactions: hover a message and click 👍 (labelled "Like" where the system has no emoji font), and the other person sees "👍 1" at once; hovering the chip says who reacted, and clicking it again removes your reaction.
- Direct message: click "New message", type "ana" and press Enter, send a message, and only Ana sees it; when she opens it, "Seen" appears under it on your side.
- Drafts per room: type a message in Workshop without sending it, switch to General and back, and the text is still in the composer.
- History and Jump to latest: in a room with more than 50 messages, scroll to the top to load older ones; while the other person posts, the view stays where it is and a "Jump to latest · N new" button appears and takes you down.
- Search: type a word from an older message in "Search messages", click the result, and Salon opens that room scrolled to the message, highlighted.

### Decisions
- `single: true`: one Salon window. A notification replaces its args (`{ roomId, messageId }`). After the jump the app sets `{ roomId }`, so the same notification works again and a reload reopens the room.
- Drafts are kept in memory per room while the window is open, as the card asks ("kept when you switch rooms"). They are not stored anywhere: the server has no chat-draft API and TEAM.md forbids user content in localStorage. Closing the window or reloading drops unsent drafts.
- I wrote my own small Markdown parser instead of marked + DOMPurify. Chat needs only inline marks, quotes and code. It builds Preact nodes, never HTML strings, so nothing can be injected, and links are http(s) only.
- Mentions are highlighted only for usernames of the room's members, the same people the server notifies.
- The emoji set is fixed at six. There is no full emoji picker.
- The hover toolbar is also reachable from the keyboard: it shows on `:focus-within` when you Tab into a message's buttons.
- Each room also keeps an edit that is in progress. Switch away and back, and the edit box is open again with your text and has the focus. I tried this in the browser.

### Known gaps
- **The sandbox browser has no emoji font.** Salon checks this once with a canvas test. Where colour emoji cannot be drawn, each reaction also shows a word: Like, Love, Haha, Hooray, Wow, Thanks (`t65-a-reaction-names.png`). Other emoji sent by other clients still show blank on such systems. Real Windows, macOS, desktop Linux and phone browsers show only the emoji.
- Online dots refresh every 15 s, because the server sends no presence events. The residents are never online.
- No attachments, images, threads, message pinning or room deletion: the API does not have them.
- Unsent drafts do not survive a reload (see Decisions).
- Search shows at most 30 hits, newest first. Every word has to match, so "History line 7" also finds "History line 17".

### Requests
- **os-backend-2 / os-backend-3:** broadcast a `presence` event (`{ userId, online }`) when a user's first event stream opens and when their last one closes. Salon would then show online dots live instead of polling.
- **os-backend-3 (optional):** `PUT /api/chat/rooms/:id/draft` so drafts could follow a person across reloads and browsers.
- **Testers:** `agent-browser` has no emoji font here, so reactions show as Like, Love, Haha, Hooray, Wow and Thanks. In snapshots the buttons are named "React with 👍" and so on.

### Credits
None: no outside code or assets.
