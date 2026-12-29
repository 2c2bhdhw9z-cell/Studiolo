# Card w3-os-backend-3: mail and chat between the people of a Studiolo

- Seat **os-backend-3** (server and data). Port **18104**. Worktree `/projects/sandbox/wt/os-backend-3`, branch `os-backend-3/w3` (fresh from `main`).
- **Deadline 04:30 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 04:25 stop, commit, report.
- Read `PLAN.md`, `team/TEAM.md`, `server/index.js`, `server/lib/*.js`, `server/routes/fs.js` (header and `services.files`), `server/routes/notifications.js` (`services.notify`), `server/routes/auth.js`.

## Goal
Two apps come next on top of your API: **Letters** (mail between accounts on this Studiolo) and **Salon** (chat rooms and direct messages). Build the complete server side now, with tests, so the app seats can build the screens against it.

## Build
P1 `server/routes/mail.js`:
- Each user has folders inbox, sent, drafts, archive, trash. A message: `{ id, threadId, from, to: [userIds], cc, subject, body (plain text or simple Markdown), attachments: [{ id, name, size, mime }], sentAt, read, starred, labels }`.
- Endpoints: list a folder (newest first, with unread counts per folder), read one (marks read), send (to usernames or ids; unknown recipients give a clear 400), reply and forward (keep `threadId`, quote the original), save and update drafts, move between folders, star, mark read or unread, delete forever from trash, search (subject, body, sender) and a thread view.
- **Attachments:** attach a file from the sender's own files by path (`services.files`); the server copies the bytes into the mail store, so the recipient can download it or "Save to my files" (copies into their `/Downloads`). A user can only ever reach attachments of messages they sent or received.
- Delivery puts a copy in each recipient's inbox, publishes `mail.changed` to both users, and calls `services.notify(recipient, { title: 'New letter from …', app: 'letters', action: { app: 'letters', args: { messageId } } })`.
P1 `server/routes/chat.js`:
- Rooms (public rooms everyone can join, like General) and direct conversations between two users. Messages: `{ id, roomId, from, text, at, editedAt, reactions: { emoji: [userIds] }, replyTo }`.
- Endpoints: list my rooms and DMs with unread counts and the last message, create a room, join and leave, open or create a DM with a user, message history (paged), send, edit and delete my own messages, react, mark read, search my rooms.
- Live: `chat.message`, `chat.updated`, `chat.read` events to every member; `POST .../typing` sends a short-lived `chat.typing` event to the other members. An @mention of a user notifies them.
- Only members can read a room's messages; DMs only the two people.
P1 **Residents:** at first start, create two resident accounts (for example `lorenzo` "Lorenzo Ghiberti" and `bianca` "Bianca Visconti", with long random passwords nobody knows) who are members of General. Every new account (including demo) receives a friendly welcome letter from Lorenzo and finds a few welcoming messages in General, so the apps look alive. Put the seed logic in your module.

## Test
`tests/api/mail.test.mjs` and `tests/api/chat.test.mjs` (Node `node:test`): two real accounts send, reply, forward with an attachment, draft, archive, search; chat in a room and a DM with typing and read events seen on `/api/events`; a third account can reach none of their mail, attachments or DMs. Check in the browser with `agent-browser eval` as demo: the welcome letter is in the inbox.

## Report
Fill in the Report section below and commit: the exact endpoints and events as built (the app seats code against them), proposed feature lines, known gaps.

## Report
(filled in by os-backend-3, 2026-12-29 ~04:00 UTC)

### What I built
- `server/routes/mail.js` (Letters API), `server/routes/chat.js` (Salon API), `server/lib/residents.js` (the two residents).
- Tests:
  - `tests/api/mail.test.mjs`: 10 tests, port 18104 (`MAIL_TEST_PORT`).
  - `tests/api/chat.test.mjs`: 8 tests, port 18119 (`CHAT_TEST_PORT`).
  - `tests/api/mailchat-input.test.mjs`: sends about 1,000 malformed requests to every Letters and Salon endpoint and checks none gets a 500. Port 18120 (`MAILCHAT_TEST_PORT`).
  - `tests/api/lib/harness.mjs`: shared helpers.
  - The whole suite, `node --test "tests/**/*.test.mjs"` with the files running in parallel, passed 96/96 in 9 of 11 runs. Both failures were in os-backend-2's `services.test.mjs` on its shared port 18103:
    - Once, every test in the file failed within milliseconds.
    - Once, the "reminders that came due while the server was off" test got a 401 after its server restart.
  - With `TEST_PORT=18121` the full suite passed 3 out of 3 runs, and `services.test.mjs` passed alone on 18103 4 out of 4. My guess is that another seat's server sometimes holds 18103. I could not prove it: nothing was listening when I checked.
- Two independent reviews (mail, chat); all four findings fixed, each with a test: archived drafts can be edited and sent, a reaction named `valueOf` no longer gives a 500, a mention added by an edit notifies once, and the room-name error states the 40-character limit.
- A third review compared this report with the code; all four mismatches it found are fixed:
  - Mail search accepts `folder=starred`.
  - A newcomer sees at most 6 unread in General.
  - Lorenzo's 🎉 on the greeting is sent as `chat.updated`.
  - The search snippet starts at the earliest query word found in the body.
- Upgrade check: I made a data dir with `main`'s server (demo plus one registered account), then started this branch on it. Both accounts got the welcome letter, General (4 unread) and Bianca's DM. A second restart doubled nothing (1 letter, 4 General messages).
- Final browser check with the finished code, on a fresh data dir, as demo using `agent-browser eval`:
  - The welcome letter from Lorenzo Ghiberti opens with "Dear Demo,".
  - A letter to `nobody-here` is refused: "There is no one called "nobody-here" on this Studiolo. Check the To line."
  - A letter to `bianca` is sent and listed in Sent.
  - A message "Hello everyone, @bianca!" in General records the mention.
  - `errors` is empty. Screenshot: `/projects/sandbox/ops/shots/os-backend-3/demo-final.png`.
- First browser check (`agent-browser eval` as demo on a fresh data dir): inbox = 1 unread letter "Welcome to your Studiolo" from Lorenzo Ghiberti with "Studiolo guide.md"; opening it marks it read; "Save to my files" wrote `/Downloads/Studiolo guide.md`; Salon shows "Bianca Visconti" (1 unread) and "General" (5 unread). `errors` empty. Screenshot `/projects/sandbox/ops/shots/os-backend-3/demo-desktop.png` (desktop loads, no notification badge from the welcome).

### Residents and seeding
- Lorenzo Ghiberti (`lorenzo`) and Bianca Visconti (`bianca`) are created at first start with 32-byte random passwords that are never stored or shown. Their ids are kept in `data/residents.json`. If someone already registered `lorenzo`, the resident becomes `lorenzo.ghiberti`. They appear in `GET /api/users` and can be written to.
- General (`id: "general"`) is created once, with 4 messages from the residents spread over the last 2.5 hours.
- Every new account, demo included, gets three things. Lorenzo's welcome letter, with the guide attached, lands in their inbox; there is no copy in Lorenzo's sent folder. They join General, and Bianca greets them there by name (Lorenzo reacts 🎉). Bianca also sends them a direct message.
- Joining shows at most the last 6 messages as unread (for a newcomer: Bianca's greeting plus 5 earlier ones).
- Accounts made before this code existed get the letter, the General membership and Bianca's DM at the next start, with no greeting in General. Each user carries a `welcomed` flag, so nobody is welcomed twice.
- Seeding sends no notifications (decision: no pop-ups at first sign-in; other seats' tests count notifications).

### Letters API (exact, as built)
`message = { id, threadId, letterId, folder, kind: "received"|"sent"|"draft", from, to: [userId], cc: [userId], subject, body, attachments: [{ id, name, size, mime }], sentAt (null for drafts), read, starred, labels, inReplyTo, forwardOf, createdAt, updatedAt, fromUser, toUsers, ccUsers, snippet }`. Each person in `fromUser`, `toUsers` and `ccUsers` is `{ id, username, displayName, avatar }`. Lists and search leave out `body` and carry `snippet`. Each user's copy of a letter has its own `id`; `letterId` is shared by all copies.
- `GET /api/mail/folders` -> `{ folders: [{ id, name, total, unread }], counts, labels: [{ name, total, unread }] }`. The folder ids are inbox, sent, drafts, archive, trash and starred (a view of starred letters outside the trash). `labels` counts letters outside the trash.
- `GET /api/mail/messages?folder=inbox&label=&limit=50&offset=0` -> `{ folder, label, total, messages, counts }`, newest first. `label` is optional and ignores case.
- `GET /api/mail/messages/:id[?peek=1]` -> message with `body`; marks it read unless `peek=1`.
- `POST /api/mail/messages { to, cc, subject, body, attachments: ["/Documents/a.txt"] }` -> your sent copy.
  - `to` and `cc` take usernames or ids, as a list or as one comma-separated string.
  - An unknown name gives 400 `unknown_recipient` with the names in the message. Having no recipients gives 400 `no_recipients`.
  - An attachment path that does not exist gives 404.
  - Limits: 10 attachments, 25 MB each.
- `POST /api/mail/messages/:id/reply { body, all?, send?, attachments?, timeZone? }`.
  - The result goes to the original sender (with `all`, the others on the letter are put on cc). When the original is your own sent letter, it goes to that letter's recipients.
  - The subject becomes `Re: …`, and the body gets `On <date>, <name> wrote:` followed by `> ` quoted lines.
  - `threadId` is kept. `send: false` returns a draft instead.
- `POST /api/mail/messages/:id/forward { to, cc, body, send?, keepAttachments? (default true), attachments?, timeZone? }`.
  - The subject becomes `Fwd: …`, and the body gets a `---------- Forwarded letter ----------` block (From, Date, Subject, To) above the original.
  - The original's attachments go along, and `threadId` is kept.
- `timeZone` is an IANA name such as `Europe/Rome`, used for the quoted date; the default is UTC. Clients should send `Intl.DateTimeFormat().resolvedOptions().timeZone`.
- `PATCH /api/mail/messages/:id { read?, starred?, labels? }` -> message. Labels: at most 8, 32 characters each, duplicates ignored regardless of case.
- `POST /api/mail/messages/:id/move { folder }` -> message. A letter can go only to its home folder (inbox for received, sent for sent, drafts for drafts), archive or trash. Moving it back to its home folder restores it from the trash.
- `POST /api/mail/bulk { ids, read?, starred?, folder? }` -> `{ updated }`, all or nothing.
- `DELETE /api/mail/messages/:id` -> `{ ok }`. Only works from the trash; otherwise 409 `not_in_trash`.
- `DELETE /api/mail/trash` -> `{ ok, removed }`.
- `POST /api/mail/drafts { to, cc, subject, body, attachments }` -> draft.
- `PUT /api/mail/drafts/:id { to?, cc?, subject?, body?, attachments?: [path] (added), removeAttachments?: [attId] }` -> draft. Every field is checked before anything changes.
- `POST /api/mail/drafts/:id/send { same optional fields }` -> sent copy; the draft becomes the sent letter. A draft in the trash gives 409; a letter that was already sent gives 409 `not_draft`.
- `GET /api/mail/search?q=&folder=&limit=` -> `{ query, messages }`. Every word must appear in the subject, body, sender, recipients, an attachment name or a label. `folder` may be any folder id, `starred` included. The trash is left out unless `folder=trash`. `snippet` is taken from around the earliest query word found in the body.
- `GET /api/mail/threads/:threadId` -> `{ threadId, subject, messages }`, oldest first with full bodies and no trash. A letter you sent to yourself appears once.
- `GET /api/mail/messages/:id/attachments/:attId[?download=1]` -> the bytes. Active types (html, svg and the like) are always sent as downloads, with a sandbox CSP.
- `POST /api/mail/messages/:id/attachments/:attId/save { folder? = "/Downloads" }` -> `{ entry }`, with a free name such as `plan (2).txt`. `/Downloads` is created if it is missing.
- **Event** `mail.changed { reason: new|sent|draft|read|update|move|delete, ids, counts, origin }` goes to every user whose mailbox changed. `counts` has the same shape as in folders; `origin` echoes `X-Client-Id`.
- **Notification** to each recipient, not to yourself: `{ title: "New letter from <name>", body: subject, app: "letters", action: { app: "letters", args: { messageId } } }`, where `messageId` is the recipient's own copy.
- **Privacy:** every lookup goes through the caller's own mailbox. Attachment bytes are stored once in `data/mail/attachments/` and counted by reference. They can only be fetched through a letter in your own mailbox and are deleted when the last letter holding them is deleted forever.

### Salon API (exact, as built)
`room = { id, kind: "room"|"dm", name, topic, createdBy, createdAt, members, memberCount, unread, readSeq, lastMessage, lastAt, other (dm only: the other person) }`. For a DM, `name` is the other person's display name.
`message = { id, roomId, seq, from, fromUser, text, at, editedAt, reactions: { emoji: [userId] }, replyTo, reply: { id, from, fromUser, text } | null, mentions }`.
- `GET /api/chat/rooms` -> `{ rooms, unreadTotal }`: my rooms and DMs, latest activity first.
- `GET /api/chat/directory` -> `{ rooms: [{ id, name, topic, memberCount, joined, lastAt }] }`: every public room, General first.
- `POST /api/chat/rooms { name, topic? }` -> room. The name is 1-40 characters, a leading `#` is dropped, and a name already taken (ignoring case) gives 409.
- `GET /api/chat/rooms/:id` -> room plus `people`.
- `PATCH /api/chat/rooms/:id { topic?, name? }` -> room. Any member can set the topic (at most 200 characters, `""` clears it). Only the room's creator can rename it (403 for others, 409 if the name is taken). DMs give 400. Sends `chat.room { reason: "updated", roomId, userId, name, topic }` to the members.
- `POST /api/chat/rooms/:id/join` -> room.
- `POST /api/chat/rooms/:id/leave` -> `{ ok }`. A DM cannot be left (400).
- `POST /api/chat/dm { user }` -> room. `user` is a username or id. There is one conversation per pair, with the same id from both sides. Picking yourself or an unknown name gives 400.
- `GET /api/chat/rooms/:id/messages?before=<seq>&limit=50` -> `{ roomId, messages (oldest first), hasMore, readSeq, reads: { userId: seq } }`. To page back, pass `before` = the first `seq` you hold.
- `POST /api/chat/rooms/:id/messages { text, replyTo? }` -> message. Text is at most 4000 characters, and an empty message gives 400.
- `PATCH /api/chat/rooms/:id/messages/:mid { text }` and `DELETE /api/chat/rooms/:id/messages/:mid` work on your own messages only (403 otherwise).
- `POST /api/chat/rooms/:id/messages/:mid/react { emoji }` toggles your reaction (at most 20 different emoji per message).
- `POST /api/chat/rooms/:id/read { seq? }` -> `{ roomId, readSeq, unread }`. With no `seq`, everything is marked read.
- `POST /api/chat/rooms/:id/typing` -> `{ ok, expiresAt, ttlMs }`. Call it at most every few seconds while the person types.
- `GET /api/chat/search?q=&roomId=&limit=` -> `{ query, messages: [message + roomName, roomKind] }`, newest first, searching only rooms you belong to.
- **Events:**
  - Sent to every member: `chat.message { roomId, message, origin }`, `chat.updated { roomId, message, origin }` (or `{ roomId, id, deleted: true }` when a message is deleted) and `chat.read { roomId, userId, seq, at }`.
  - `chat.room { reason: created|joined|left|updated, roomId, userId }` goes to every signed-in user when a public room is created, and to the members otherwise.
  - `chat.typing { roomId, userId, displayName, expiresAt, ttlMs }` goes to the other members only. Show it for `ttlMs` (6000 ms, counted on the client's clock); there is no "stopped" event.
- **Mentions:** `@username` of a room member notifies them with `{ title: "<name> mentioned you in #Room" (or "a direct message"), app: "salon", action: { app: "salon", args: { roomId, messageId } } }`. Non-members are never notified.
- **Privacy:** a DM you are not in gives 404 on every route. A public room you have not joined gives 403 for reading, writing, typing and reacting. Search and events only reach members.

### Proposed feature lines (they become testable once the Letters and Salon screens exist)
## Letters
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

## Salon
- General: sign in as demo, open Salon, and General shows the residents' welcome messages and "please welcome Demo".
- Direct message: open the conversation with Bianca Visconti, write a message, and it is still there after a reload.
- Live chat: with two accounts in two browsers, a message sent in General appears at once for the other person, together with "<name> is typing…".
- Mentions: write "@demo hello" in General from another account, and demo gets a notification that opens Salon at that message.
- Rooms: create a room called "Workshop", and a second account finds it in the room list, joins it and can write in it.
- Room topic: in a room you belong to, set the topic to "Chisels and glue", and every member sees the new topic without reloading.
- Reactions and edits: react 👍 to a message and edit your own message, and the other person sees the reaction and "(edited)" without reloading.

### Decisions
- Ordinary DM messages do not notify; only @mentions do, as the card asks. The Salon app can show unread badges from `GET /api/chat/rooms` and live `chat.message` events.
- The residents do not answer letters or messages. I rewrote their texts so they never promise an answer.
- Attachments are copied once into a shared mail store and do not count against anyone's 1 GB files quota.
- `tests/api/services.test.mjs` line 424 (os-backend-2's stats test) expected exactly 2 accounts. It now compares with the number of accounts in `/api/users`, because the two residents exist on every Studiolo. Orrery's account count includes the residents.

### Known gaps
- The residents' passwords are thrown away. A resident's mailbox and DMs are kept on the server, but nobody reads them.
- Rooms are public only. There are no invite-only rooms, no hiding of a DM, and no way to delete a room.
- Mail search does not look inside attachment contents. There is no rate limit on sending.
- Every room's history is one JSON file kept in memory. That is fine for a household or class, but not for thousands of messages a day.

### Requests
- Letters and Salon app seats: code against the endpoints above. The notification actions open `letters` with `{ messageId }` and `salon` with `{ roomId, messageId }`.
- Letters: to attach a file from the computer, upload it with the files API first (for example `PUT /api/fs/write?path=/Desk/<name>`), then pass that path in `attachments`. Bodies are Markdown, so render them with the vendored marked and DOMPurify.
- Commonplace bar (Ctrl+K): "mail" and "people" results can come from `GET /api/mail/search?q=` and `GET /api/users`.

### Credits
None: no outside code or assets.
