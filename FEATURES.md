# Studiolo features

Every line below has been tried by hand in a real browser. Lines are added only after an independent tester approves them.

## System
- One-command start: run `PORT=8080 ./start.sh` in the repository root and open http://127.0.0.1:8080/ to see the Studiolo sign-in page.
- Demo sign-in: on the sign-in page type demo / demo and press Sign in to reach your desktop.
- Health check: open http://127.0.0.1:8080/api/health and see `ok: true` with the version, uptime and number of users.
- Every account has its own files: sign in as demo / demo, then open http://127.0.0.1:8080/api/fs/list?path=/ in the same browser and it lists Desk, Documents, Downloads, Library, Music, Notes and Pictures.
- Files open in the browser: signed in, open http://127.0.0.1:8080/api/fs/read?path=%2FDocuments%2FWelcome%20to%20Studiolo.md and the welcome guide appears as text.
- Pictures open as pictures: signed in, open http://127.0.0.1:8080/api/fs/read?path=%2FPictures%2FIntarsia.svg and an inlaid-wood pattern appears.
- Download any file: signed in, open http://127.0.0.1:8080/api/fs/read?path=%2FDocuments%2FWelcome%20to%20Studiolo.md&download=1 and the browser saves `Welcome to Studiolo.md`.
- Search inside files: signed in, open http://127.0.0.1:8080/api/fs/search?q=private and the welcome guide is listed with a short snippet around the word "private".
- Storage use: signed in, open http://127.0.0.1:8080/api/fs/usage and it shows the bytes used and the 1 GB quota (1073741824).
- Files are private: in a signed-out browser, open http://127.0.0.1:8080/api/fs/list?path=/ and it answers "Please sign in."
- System statistics: sign in as demo / demo, then open http://127.0.0.1:8080/api/stats and see the server uptime, Node version, CPU count and load, memory in use, the number of users and users online, and how many bytes your files use.
- Statistics history: sign in as demo / demo, wait half a minute, open http://127.0.0.1:8080/api/stats/history and see a sample every 10 seconds with memory, load and users online.
- Who is online: sign in as demo / demo and keep the desktop open, then open http://127.0.0.1:8080/api/presence in a second tab and see `Demo` listed.
- Notifications are kept: sign in as demo / demo, open http://127.0.0.1:8080/api/notifications and see your notifications with the number unread; they are still there after a reload or a restart.
- Reminders fire on time with no app open: sign in as demo / demo, run `fetch('/api/reminders',{method:'POST',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({at:new Date(Date.now()+60000).toISOString(),title:'Tea'})})` in the browser console, close every window, and a minute later open /api/notifications to find "Tea".
- General room: sign in as demo / demo, then open http://127.0.0.1:8080/api/chat/rooms/general/messages and see the residents' welcome messages, ending with "Everyone, please welcome Demo".

## Docket
- Quick add in plain words: in Docket type "Pay rent tomorrow 9am !high #home @Personal" in the "Add a task" box; chips show Pay rent, Due Tomorrow, At 09:00, Priority High, Tag #home and List Personal, and Enter adds the task to Personal and clears the box.
- Smart dates: in the "Add a task" box type "Gym friday 6pm", then "Taxes 12/3", then "Party 3 Jan", then "Water plants in 3 days"; before you press Enter, the Due chip shows the coming Friday at 18:00, 3 December (dates are read month first), 3 January, and the date three days from today.
- Views with live counts: click Inbox, Today, Upcoming, Overdue and Completed in Docket's sidebar; each shows its tasks and a count, Upcoming is grouped by day for the next 7 days, and an overdue task says how late it is (for example "2 days late").
- Task details: click "Book the dentist"; in the right panel change the title, notes, due date, time, priority, list and tags, add a subtask and tick it, then reload the page and see every change still there.
- Reminders even when Docket is closed: add "Call the framer today HH:MM" with a time two minutes from now, click it, set Reminder to "At the due time" and close Docket; a notification "Call the framer" arrives at that minute.
- Complete with Undo: click the round tick next to "Call mother"; it leaves the list with a "Done" toast, and clicking Undo brings it back exactly as before.
- Repeating tasks: in Today tick "Morning stretches" (daily); a new "Morning stretches" due tomorrow appears in Upcoming.
- Lists: click "+ New" next to Lists and name it "Garden"; right-click "Garden" to rename it, give it another colour, or delete it (Docket asks first and also deletes its tasks).
- Board: click "Board" at the top right; tasks show as cards in To do, Doing and Done, and dragging a card to Doing or Done changes its state.
- Move by drag: drag a task onto "Errands" in the sidebar and it moves to that list; with Sort set to Manual, drag a task above or below another task to reorder the list (or select it and press Alt+Up or Alt+Down).
- Search and sort: press / and type "invoice" to find tasks by title, notes, tag or subtask; open "Sort" to order by Manual, Due date, Priority or Title.
- Keyboard: with Docket focused and no field active, N jumps to "Add a task", Up/Down select a task, Enter opens it with the cursor in its title, Escape twice closes the details, and Space ticks and Delete deletes the selected task (both with Undo).
- Live across tabs: open Docket in two tabs, add or tick a task in one, and within a second the other tab's list and counts update without disturbing text you are typing.
- Private per account: create a new account and open Docket; it shows its own sample tasks and none of the demo account's tasks.

## Abacus
- Open a workbook: click Abacus on the shelf, then "Household budget.abacus"; the budget opens with its totals, currency formats and a bar chart, and the window title is the file name.
- Type into cells: click a cell, type 777 and press Enter, then type =6*7 and press Enter; the cells show 777 and 42, and the formula bar shows =6*7 when that cell is selected.
- Live recalculation: type 10, 20 and 30 down column B and =SUM(B1:B3) below them, then change 20 to 25; the sum changes from 60 to 65 at once.
- Edit like a spreadsheet: double-click a cell (or press F2) to edit inside it, press Escape to cancel, and move with Enter, Tab, Shift+Enter, Shift+Tab and the arrow keys.
- Undo and redo: change a cell, press Ctrl+Z to get the old value back, then Ctrl+Y to redo the change.
- Fill handle: type =B1*2 in C1, then drag the small square at the cell's bottom-right corner down to C3; C2 and C3 hold =B2*2 and =B3*2 with their results.
- Copy and paste: select two cells, press Ctrl+C, click another cell and press Ctrl+V; a copied formula such as =SUM(B1:B4) shifts its references, and text copied from another program pastes into cells.
- Insert and delete rows: right-click row header 2 and choose "Insert row above"; a SUM below it still covers all the numbers (=SUM(B1:B3) becomes =SUM(B1:B4)).
- Sheets: click + at the bottom to add a sheet, double-click its tab to rename it, and right-click a tab and choose "Delete sheet" to remove it.
- Formats: select cells and use B (Ctrl+B), I, Text colour, Fill colour, Align and the format list (Number 0.00, Currency, Percent, Date); negative numbers show in red.
- Sort: select a column of numbers and choose Sort, then "Sort Z to A"; the rows go from largest to smallest.
- Charts: select labels and numbers (for example A9:C17 in the budget) and choose Chart, then Bar chart; drag its title bar to move it and its corner to resize it, and change a number to see the bar change.
- Autosave: make a change, close the window right away and open the file again from Abacus; every change, including the last one, is still there.
- CSV export: in a workbook choose Workbook, then "Export this sheet as CSV"; the browser downloads the sheet as a .csv file.
- Find and replace: press Ctrl+F, type a word, press Tab, type a replacement and click "Replace all".

## Cabinet
- Places: open Cabinet from the shelf, click Documents in the sidebar and see "Reading list.txt", then click Home in the breadcrumb to go back.
- New folder: in Documents click New folder (or press Ctrl+Shift+N), type "Projects" and press Enter; the folder is there after a reload.
- Upload: in Documents click Upload and choose a file; the file appears in the list and a message says it was uploaded.
- Rename in place: click a file, press F2, type a new name and press Enter; pressing Escape instead keeps the old name.
- Copy, cut and paste: select a file, press Ctrl+C, open another folder (or right-click a sidebar place and choose Open in new window), click the file area and press Ctrl+V; Ctrl+X moves instead of copying.
- Drag to move: drag a file onto Desk in the sidebar or onto a folder in the list and it moves there.
- Keyboard: click a file, then use the arrow keys, Shift+Down to extend, Ctrl+A to select all, Enter to open and Backspace to go up a folder.
- Star: right-click a file, choose Star, then click Starred in the sidebar to find it there with a star mark.
- Tags: right-click a file, open Tags and choose Lapis to give it a blue dot, or Custom tag… to type your own label.
- Search inside files: in Home type "Montaigne" in the search box; "Ideas.md" and "Reading list.txt" appear with the matching line highlighted, and Enter opens the first one.
- Delete and Undo: select a file, press Delete, then click Undo in the message; the file is back in its folder.
- Trash: delete a file, click Trash to see where it came from and when, then press Enter to restore it (a message names the folder) or click Empty Trash and confirm to delete everything for good.
- Preview: in Pictures double-click "Lute.svg" to see it inside Cabinet, and press Escape to close; audio and video files preview the same way.
- Grid, sort and memory: in Pictures click Grid to see thumbnails, choose Sort > Size, reload the page, and Cabinet comes back in the same folder, view and order.
- Properties and preview pane: right-click a file and choose Properties to see its size, kind, dates and tags, or click Preview in the toolbar to keep a preview of the selected file beside the list.

## Commonplace
- Autosave: in Commonplace click New note, type "Market day" and press Enter, type a sentence, wait for "Saved" at the bottom right, type more, reload the page, and every word is still there.
- Formatting: select a word in a note and press Ctrl+B (or click B) to make it bold, or Ctrl+I (or click I) to make it italic, and the Split preview shows it; List, Tasks, Quote, Code, Link and [[ ]] format the selected line the same way.
- Edit, Split, Preview and outline: click Edit, Split or Preview at the top of "Welcome to Commonplace" to see the Markdown, both, or the rendered page with headings, lists, a quote, a table and a checklist; click Outline to jump to a heading.
- Wikilinks: type [[Ideas]] in a note and click the link in the preview to open "Ideas"; type [[Garden plan]] and click it to be offered a new note with that name.
- Backlinks and graph: open "Ideas" and see under "Linked from" every note that links to it, with the line of the link; click Graph to see its linked notes and click one to open it; the status bar counts words, links and backlinks.
- Checklists in the preview: open "Torta della nonna", tick a box under Method in the preview, and the Markdown line changes from "- [ ]" to "- [x]" and stays ticked after a reload.
- Tags: write #garden in a note, and "#garden" appears under Tags on the left; click it to list only the notes with that tag.
- Search and sort: type "lemon" in the Search notes box to list only notes that contain it, then click "By date" and choose Title to sort by name.
- Pin: open a note and click Pin; it moves to the top of the list with a small lozenge and is still pinned after a reload.
- Delete with Undo: open a note, choose More → Delete…, click Delete, then click Undo in the message, and the note is back in the same notebook and the same place in the list.
- Notebooks: click + next to Notebooks and name it "Errands", then open a note and choose More → Move to → Errands; right-click a notebook to rename it or delete it with Undo.
- Rename updates links: open "Ideas", click its title, change it to "Ideas and plans" and press Enter; the file is renamed and the [[links]] to it in the other notes now say [[Ideas and plans]].
- Today's note: click Today to open, or create, the note /Notes/Daily/YYYY-MM-DD.md for today's local date.
- Export: open a note and choose More → Export → Markdown (.md) or Web page (.html) to download it.
- Live edits: open the same note in two browsers and type in one; within a few seconds the other shows the change.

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

## Desktop
- Windows: click the Studiolo mark at the top left and choose About Studiolo to open Welcome, then drag the window by its title bar and resize it from any edge or corner.
- Maximize and restore: Double-click a window's title bar to fill the desk, and double-click it again to get the old size back.
- Minimize: Click the first button at the right of a window's title bar; the window goes away, and clicking its icon on the shelf brings it back.
- Snap: Drag a window by its title bar to the left or right edge of the screen to fill that half, or to the top edge to maximize it; an outline shows where it will land.
- Rooms: Click Workshop or Library in the top bar (or press Ctrl+Alt+2 or Ctrl+Alt+3) and only that room's windows are shown; Ctrl+Alt+1 goes back to Study.
- Your own rooms: Click + next to the room tabs, type a name and press Enter; double-click a tab to rename it, or right-click it and choose Remove room, which moves its windows to the first room.
- Move to room: Right-click a window's title bar and choose another room under Move to room; the window leaves this room and is waiting in the other one.
- Saved layout: Make a room, move a window there, then reload the page or sign in from another browser, and the same rooms and windows are back where you left them.
- Studiolo menu: Click the Studiolo mark at the top left to get About Studiolo (opens Welcome), Keyboard shortcuts, Lock screen and Sign out.
- Clock: The time at the top right is your local time; click it to see the full date with seconds and your time zone.
- Lock screen: Press Ctrl+Alt+L; the desktop is replaced by a lock card with a large clock, it is still locked after a reload, a wrong password shows a message, and the password demo brings back the same desktop.
- Sign out: Choose Sign out in the Studiolo menu and the sign-in page appears at once.
- App Cabinet: click the App Cabinet button at the right end of the shelf to see every app on shelves by kind (Work, Create, Connect, System); type to filter, choose with the arrow keys, press Enter to open, Escape to close.
- Command bar: Press Ctrl+K, type part of an app's name or a command such as "lock" or "library", move with the arrow keys and press Enter.
- Theme from the command bar: press Ctrl+K and type "theme:" to list Theme: Day, Theme: Lamplight and Theme: Auto; type "theme: day" and press Enter, and the whole desktop switches to the light Day palette at once.
- Notification tray: Click the bell at the top right to open the notification tray, with Mark all read and Clear.
- Keyboard shortcuts: Press Ctrl+/ to see every desktop shortcut; Escape closes the card.
- Window buttons: every window's title bar shows clear minimize, maximize and close glyphs at the right; hover the close button and it turns red.
- Find files: press Ctrl+K and type "budget"; "Household budget.abacus" is listed under Files; press Enter and it opens in Abacus.
- Find notes: press Ctrl+K and type "torta"; "Torta della nonna" is listed under Notes; press Enter and it opens in Commonplace.
- Find tasks: press Ctrl+K and type "dentist"; "Book the dentist" is listed under Tasks; press Enter and Docket opens on that task.
- Recent picks: open something from Ctrl+K, reload the page and press Ctrl+K; it is listed first under Recent.
- Add a task from the bar: with no Docket window open, press Ctrl+K and type "Call Anna tomorrow 10am"; the first row reads "Add task: Call Anna" with "due tomorrow at 10:00"; press Enter, open Docket and choose Upcoming, and "Call Anna" is there for tomorrow at 10:00.
- Add a task to a list from the bar: with no Docket window open, press Ctrl+K, type "Buy stamps friday @Errands" and press Enter; open Docket and the Errands list shows "Buy stamps", due Friday.
- One window per file: press Ctrl+K, type "torta" and open "Torta della nonna"; do it again; the open window comes forward and no second window opens.
- New note from the bar: press Ctrl+K, type "Vasari on intarsia" and click "New note: Vasari on intarsia"; Commonplace opens the new note /Notes/Vasari on intarsia.md.
- Unpin from the shelf: with no Abacus window open, right-click Abacus on the shelf and choose "Unpin from shelf"; it leaves the shelf and is still gone after a reload.
- Pin to the shelf: open an app that is not pinned (it shows after the divider on the shelf), right-click it and choose "Pin to shelf"; it stays on the shelf after you close it.
- Move a pinned app: right-click a pinned app on the shelf and choose "Move left"; it swaps places with the app on its left, and the order stays after a reload.
- Title bar menu: right-click a window's title bar; a menu with Minimize, Maximize, Move to room and Close appears next to the pointer.
- Reorder the shelf: drag Docket on the shelf to the left of Cabinet and let go; the new order is still there after a reload.
- Running mark in any room: open Docket, switch to the Workshop room; Docket's shelf icon still has a small lozenge under it; click it and you are back in Study with Docket in front.
- Desk on the wall: in Cabinet open Desk and make a folder "Drafts"; it appears as an icon at the top left of the wall in every room; double-click it and Cabinet opens on it.
- Desk from the keyboard: with the "Drafts" folder from the line above on the wall, click Drafts, press the Down arrow to move to Ideas.txt, press the Up arrow to go back to Drafts and press Enter; Cabinet opens on Drafts.
- Welcome on first sign-in: create a new account; Welcome opens by itself with a guide and a button for each app; close it, sign out and in again, and it does not open by itself.
- Keyboard snapping: click a window and press Ctrl+Alt+Left; it fills the left half; Ctrl+Alt+Up maximizes it; Ctrl+Alt+Down restores it.
- Window switcher: with three windows open in a room, press Alt+`; the window at the back comes to the front; press Alt+Shift+` and the previous order is back.

## Settings
- Theme: open Settings (Ctrl+K, type Settings, Enter), click Lamplight, then Day: every window and the cornice change at once.
- Accent: in Settings > Appearance click Vermilion: buttons and selections turn vermilion in this tab and in a second browser signed in as the same person.
- Wall: in Settings > Appearance click the Spina tile: it is marked chosen and is still chosen after a reload.
- Text size: in Settings > Appearance click Large: text in the cornice and in windows grows; click Normal to go back.
- Reduce motion: in Settings > Appearance switch Reduce motion on, then open the App Cabinet: it appears at once, without its short fade-in.
- Display name and emblem: in Settings > Account change Display name and press Enter, then click the quill emblem: both are still there after a reload.
- Change password: in Settings > Account type a wrong current password and press Change password to see "Your current password is not right."; with the right one and a new one typed twice, a second signed-in browser is sent to the sign-in page.
- Signed-in sessions: sign in from a second browser, open Settings > Account and press Sign out next to the other Chrome: it leaves the list and that browser is signed out.
- 24-hour clock: in Settings > Date and time switch 24-hour clock off: the cornice clock shows "3:49 AM" style times.
- First day of the week: in Settings > Date and time click Sunday: the preview reads "Sun Mon Tue …".
- Do not disturb: in Settings > Notifications switch Do not disturb on and press Send a test notification: no message pops up, but it is in the notifications tray.
- Storage: open Settings > Storage to see space used of the quota, free space and the Trash size; Open Cabinet opens Cabinet.
- About: open Settings > About to see the version, a ticking uptime and the credits.
- Sections by keyboard: in Settings press Tab into the section list and use the arrow keys to move between sections.
