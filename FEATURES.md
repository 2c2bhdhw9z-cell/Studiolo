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
- File search API: signed in, open http://127.0.0.1:8080/api/fs/search?q=private and the welcome guide is listed with a short snippet around the word "private".
- Storage use: signed in, open http://127.0.0.1:8080/api/fs/usage and it shows the bytes used and the 1 GB quota (1073741824).
- Files are private: in a signed-out browser, open http://127.0.0.1:8080/api/fs/list?path=/ and it answers "Please sign in."
- System statistics: sign in as demo / demo, then open http://127.0.0.1:8080/api/stats and see the server uptime, Node version, CPU count and load, memory in use, the number of users and users online, and how many bytes your files use.
- Statistics history: sign in as demo / demo, wait half a minute, open http://127.0.0.1:8080/api/stats/history and see a sample every 10 seconds with memory, load and users online.
- Who is online: sign in as demo / demo and keep the desktop open, then open http://127.0.0.1:8080/api/presence in a second tab and see `Demo` listed.
- Notifications are kept: sign in as demo / demo, open http://127.0.0.1:8080/api/notifications and see your notifications with the number unread; they are still there after a reload or a restart.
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
- Preview: in Pictures double-click "Lute.svg" and it opens in Loggia, the photo viewer; press Escape to go back to Loggia's library.
- Grid, sort and memory: in Pictures click Grid to see thumbnails, choose Sort > Size, reload the page, and Cabinet comes back in the same folder, view and order.
- Properties and preview pane: right-click a file and choose Properties to see its size, kind, dates and tags, or click Preview in the toolbar to keep a preview of the selected file beside the list.
- File kinds: open Documents in Cabinet; Plan for a studiolo.tavola shows Kind "Tavola board", The art of the studiolo.deck "Proscenio deck", La Monocorda.mono "Monochord song" and Opera game (Morphy, 1858).pgn "Chess game (PGN)", the first three with their own file icons.
- Open in Console: in Cabinet right-click the Pictures folder in Home and choose Open in Console; Console opens with the title "Console — ~/Pictures" and pwd prints /Pictures.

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
- New room: click "New room", type a name no room has yet (for example "Workshop") and the topic "Chisels and glue", press Enter, and the new room opens with that topic in its header.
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
- App Cabinet: click the App Cabinet button at the right end of the shelf to see every app on shelves by kind (Work, Create, Connect, Play, System); type to filter, choose with the arrow keys, press Enter to open, Escape to close.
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
- File dialogs: in Proscenio click "The art of the studiolo", choose Export ▸ HTML file…, click New folder, type Talks and press Enter, type talk and press Enter; talk.html is saved in /Documents/Talks.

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

## Folio
- Sample document: open Folio from the shelf and click "On the art of the studiolo" under Recent documents; it opens on a paper page with a title, headings, a quote, a list, a picture of a star, a table and a check list, and the outline on the left lists its headings.
- Never loses a word: in that document click at the end of a paragraph, type a sentence, wait for "Saved" in the status bar, type a second sentence, wait for "Saved", type a third and close the window at once; reopen the document from Ctrl+K and all three sentences are there.
- New from a template: open Folio from the shelf and click Letter under "Start a document" (in an open document, File → New document → Letter), keep or change the name and press Enter; a letter with your name, today's date, greeting and signature opens, and Cabinet shows it in Documents.
- Character formatting: select a word and press Ctrl+B, Ctrl+I, Ctrl+U and Ctrl+Shift+X, then pick Colour → Vermilion and Highlight → Ochre from the toolbar; the word is bold, italic, underlined, struck through, red and highlighted, and stays so after a reload.
- Paragraph styles and fonts: put the cursor in a paragraph and choose Heading 1 from the style menu (it shows "Body"); the heading appears in the outline, and clicking it in the outline jumps there; click inside a word and pick Mono from the font menu and Larger from the size menu, and the word changes font and size and what you type there goes on in that style (select a few words to change just those).
- Lists: on an empty line press Ctrl+Shift+8 and type two items, press Tab on the second to nest it; Ctrl+Shift+7 makes a numbered list, Ctrl+Shift+9 a check list whose box you tick with a click.
- Links: select two words, press Ctrl+Shift+K, type "metmuseum.org" and press Enter; the words become a link to https://metmuseum.org, and with the cursor inside it Ctrl+Shift+K again offers Open link, Remove link and Save.
- Pictures: click the Picture button (the file dialog opens in Pictures) and double-click Lute.svg; click the picture and choose 25 %, then drag its corner handle to make it larger.
- Tables: click Insert table, type 2 for Rows, Tab, 4 for Columns and press Enter, type in a cell and press Tab to move on; with the cursor in the table, the Table menu inserts a row below or a column right and deletes a row or column.
- Find and replace: in the sample document press Ctrl+F and type "studiolo"; the bar shows "1 of 8" and highlights every match, Match case makes it 6, type "study" in Replace with and click Replace all; Ctrl+Z brings back the last one.
- Versions: press Ctrl+S, name the version "First draft" and press Enter, change the title, then open Version history (clock icon), click "First draft" to preview it and click "Restore this version"; the old title is back and "Before restoring “First draft”" is listed too.
- Export: choose File → Download as HTML, Download as Markdown and Download as plain text; each downloads a file, and the HTML file opens in a browser with its picture and colours.
- Import: choose File → Import a text, Markdown or HTML file…, open Notes and double-click "Welcome to Commonplace.md", press Enter on the name; a new Folio document opens with its headings and lists.
- Page setup and counts: click "A4 · normal margins" in the status bar and pick Letter, then Wide margins; the page changes shape, and the status bar shows words, characters, reading time and pages (Insert → Page break adds a page).
- Comments: select a few words, press Ctrl+Alt+M, type "Check this date" and press Enter; the words are marked, the Comments panel lists the comment with your name, clicking it selects the words, and Resolve removes the mark.

## Almanac
- Calendar views: open Almanac and click Month, Week, Day, Agenda and Year at the top right (or press M, W, D, A, Y while Almanac is focused); Agenda lists the next 60 days day by day, and the chosen view is still there after a reload.
- Move through time: click the arrows beside Today (or press K and J, or the arrow keys) to go back and forward, press T or click Today to return, and click a day in the small month on the left to jump to it.
- Current time line: in Week or Day view a red line with a dot marks the current time in today's column.
- Click or drag to create: in Day view click an empty slot at 21:30 today and the New event dialog offers 21:30–22:30; in Week view press on 15:00 in an empty column, drag down to the 16:30 row and release to get 15:00–17:00.
- Sensible default times: in Month view hover today and click its "+" (or press N); the start offered is the next full hour after now, never a time already past, while "+" on another day offers 09:00–10:00.
- Escape keeps your typing: in the New event dialog type a title and press Escape; Almanac asks "Discard this event?", and "Keep editing" (or Escape) returns to the dialog with the title still there.
- Event details with Undo: click "Lunch with Lucia" today; a popover shows its time, place and calendar with Edit and Delete, and Delete removes it with a toast whose Undo brings it back.
- Move and resize by drag: in Week view drag "Prepare gesso panels" down an hour to move it and drag its bottom edge down to make it longer; in Month view drag it onto the next day; after a reload the new times are kept.
- Repeating events: "Life drawing class" repeats every week and "Morning walk" every weekday, and both show on each occurrence in Week, Day and Agenda (a busy day in Month view folds some under "N more"); Edit on one occurrence and a new title renames every occurrence.
- Reminders with Almanac closed: press N, set the start time to two minutes from now and Reminder to "At the start", click "Add event" and close Almanac; at that minute a notification with the event's title and time arrives.
- Calendars: untick Personal to hide its events, click "…" next to Studio to rename it or pick another colour under Colour, click "+" next to Calendars to add one, and "Delete calendar…" asks before removing it and its events.
- Docket tasks on their days: tasks with a due date show as small dashed items on their day (turn "Show tasks" off to hide them), and clicking one opens Docket on that task.
- Search: type "oratorio" in Search events; the events whose title, place or notes contain it are listed with their next date, and clicking one opens that day.
- Export and import .ics: click "…" next to Studio and choose "Export .ics" to download it; click "Import .ics…", open Documents and double-click Concerts.ics to get a new "Concerts" calendar with its three January 2027 events.
- Live and private: open Almanac in two tabs and add an event in one; it appears in the other without a reload and without disturbing a dialog being typed in, and a new account sees only its own sample calendars and events.

## Console
- Console opens ready to type: sign in as demo / demo, click Console (Terminal) in the Welcome window, and see `demo@studiolo:~$` with the cursor in the line; type `help` and press Enter to see every command.
- List and move around: in Console type `ls -l` and press Enter to see your folders with their dates and times (files also show their sizes), then `cd Documents` and `pwd` to see `/Documents`; the prompt and the title show `~/Documents`, and `cd ..`, `cd ~` and `cd -` go up, home and back.
- Pipes: in Console type `cd Documents`, then `cat "Welcome to Studiolo.md" | grep -i studiolo | wc -l` and see 4.
- Redirection: in Console type `echo hello > note.txt`, `echo again >> note.txt` and `cat note.txt` to see both lines; note.txt is also in Cabinet.
- Globs: in Console type `cd Documents` and `ls *.txt` to see only the .txt files; `ls "*.txt"` looks for a file really called *.txt and says nothing matches.
- Tab completion: in Console type `cd Documents`, then `cat Wel` and press Tab to get the full file name; type `c` and press Tab twice to list every command that starts with c.
- History kept on the server: type a few commands in Console, reload the page, click into Console and press Up to get your last command back; press Ctrl+R and type part of an older command to find it; `history` lists them numbered and another account never sees them.
- rm moves to the Trash: in Console type `echo x > old.txt` and `rm old.txt` to see "Moved “old.txt” to the Trash.", then open Cabinet's Trash to find old.txt; `rm Notes` refuses and says to use `rm -r`.
- Open things from Console: type `open Documents/"Welcome to Studiolo.md"` to open it in Commonplace, `open Pictures` to open Cabinet there, `folio` to open Folio, or click a file name in `ls` output to open it.
- Text tools: in Console type `cd Documents`, then `grep -n -i studiolo "Welcome to Studiolo.md"` (matches highlighted), `head -n 3 "Reading list.txt"`, `sort -r "Reading list.txt"` and `wc -w "Reading list.txt"`.
- find and tree: in Console type `find . -name "*.md"` to list every Markdown file in your home, and `tree ~` to draw all folders with a count of folders and files.
- mkdir, cp and mv: in Console type `mkdir -p Projects/2027`, `cp -r Notes Projects/2027`, `mv Projects/2027/Notes Projects/2027/Old` and `tree Projects` to see the result.
- calc and cal: in Console type `calc (2 + 3) * 4 ^ 2` to get 80 and `calc 1/0` to get a plain error in red; `cal` shows this month with today marked and `cal 3 2027` shows March 2027.
- System facts: in Console type `who` to see who is online, `uptime` for how long the server has run, `df` for how much of your 1 GB you use, and `whoami` for your user name.
- Theme, notifications and keys: in Console type `theme day` or `theme lamplight` to switch the theme and `notify "Tea is ready"` to get a notification in the bell; Ctrl+C abandons a typed line and Ctrl+L clears the screen.

## Easel
- Paint: open Easel from the App Cabinet (Create), press B and drag across the white canvas, and a smooth blue brush stroke follows the mouse; press P and drag for a hard 1-pixel pencil line.
- Brush size and opacity: with the brush (B), drag the Brush size slider to 60 px and Opacity to 40 %, paint over an earlier stroke, and the new stroke is wide and see-through with no darker blobs where it overlaps itself.
- Eraser: press E and drag across a stroke, and the stroke is cut through to the transparent checkerboard.
- Shapes: press R and drag for a rectangle outline; press O, choose Filled at the top and hold Shift while dragging, and you get a filled circle; press L and hold Shift for a line in 45° steps.
- Fill bucket: draw a closed rectangle (R), press G, click Vermilion and click inside it, and only the inside turns vermilion.
- Text: press T, click the canvas, type "Hello Easel" and press Escape, and the words stay painted on the picture in the current colour, font and size; the bar at the top offers Garamond, Alegreya Sans or Plex Mono, a Text size slider and Bold.
- Eyedropper: press I and click a painted area, and the current colour (the big square at the top right) becomes that colour.
- Colours: click any of the six pigments or ten earth colours; colours you paint with appear under Recent and are still there after a reload.
- Selection: press V and drag around a shape, then drag inside the dashed box to move it and press Enter to put it down; Ctrl+C then Ctrl+V gives a copy you can drag elsewhere; Delete clears the selected area; Ctrl+A selects everything.
- Layers: click + under Layers, paint on "Layer 2", click its eye to hide it and the strokes vanish, click again to show them; double-click a layer to rename it, use the arrows to move it up or down, the slider to set its opacity, the copy button next to + to duplicate it, More > Merge down to merge it into the layer below, and the bin to delete it.
- Undo and redo: make ten changes (strokes, shapes, a new layer) and press Ctrl+Z ten times to go back step by step, then Ctrl+Y to bring every step back; the bottom right shows "n of m steps".
- Image menu: Image > Rotate 90° right turns a 1200 × 800 picture into 800 × 1200 and Flip horizontal mirrors it; Image > Resize… with Keep proportions on and 600 typed as the width makes a 1200 × 800 picture 600 × 400.
- Zoom and pan: press + and - to zoom, 0 to fit the picture in the window, 1 for 100 %; press H and drag to move around; the zoom menu in the toolbar lists 25 % to 800 %.
- Save and reopen: press Ctrl+S, type "Market square" and press Enter, and the title becomes "Easel — Market square.png" with the dot gone; in Cabinet > Pictures right-click Market square.png and choose Open with > Easel, and Easel shows the same picture.
- Open and export: File > Open… starts in Pictures, and double-clicking a .jpg there opens it in Easel; File > Export PNG (download) downloads the flattened picture as a PNG; closing a window with unsaved changes asks first.

## Loggia
- Photo library: open Loggia from the App Cabinet and every JPG, PNG, WebP, GIF and SVG in your files appears in a justified grid grouped by folder, with name and size when you hover a thumbnail.
- Group and sort: in Loggia click "Dates" to group by month and pick "By name" in the "Newest first" menu; the choice is still there after a reload.
- Filter: in Loggia type "lute" in "Filter pictures" and only Lute.svg stays; press Escape to clear it.
- Albums: hover a thumbnail and click its round check, click a second thumbnail, choose Add to album, then New album…, type "Trip" and press Enter; "Trip" appears under Albums with 2 pictures and is still there after a reload.
- Album rename and delete: right-click "Trip" under Albums and choose Rename… (type a new name, Enter) or Delete album and confirm; the pictures stay in the Library.
- Albums follow renames: with Loggia open, rename a picture that is in an album in Cabinet, then open the album; the picture is still there under its new name.
- Viewer: click a thumbnail to open it across the window (title "Loggia — <name>"), step with the Left and Right arrows or the side buttons, reload the page to find the same picture open, and press Escape to go back to the grid.
- Zoom and pan: in the viewer press + and - to zoom, double-click to zoom in, drag to pan, and press 0 to fit the picture again.
- Picture info: in the viewer press I (or the Info button) to see the name, folder, dimensions in pixels, file size and modified date.
- Slideshow: click Slideshow in the Loggia toolbar; pictures change every 5 s with a fade, Space or the pause button pauses, "3 s" makes it faster, and Escape ends it.
- Crop and adjust a copy: in the viewer press E, choose Ratio "Square 1:1", drag a corner handle, move Brightness, click "Sepia" and then "Save a copy"; a square sepia "<name> (edited).jpg" appears next to the original, which is unchanged.
- Rotate and replace: in the editor press R (the size under the name swaps, e.g. 1200 × 800 to 800 × 1200), click "Replace original…" and confirm with Replace; the picture file itself is now turned.
- Favourites and trash: in the viewer press F (or the star) and the picture appears under Favourites; right-click a thumbnail, choose Move to Trash, and Undo in the toast brings it back.
- Show in Cabinet and Easel: in the viewer open More and choose Show in Cabinet (Cabinet opens the folder with the picture selected) or, for a JPG, PNG or WebP, Open in Easel (Easel opens the same picture).
- Pictures open in Loggia: in Cabinet open Pictures and double-click Lute.svg; it opens in Loggia's viewer.

## Lectern
- Shelf: Open Lectern from the App Cabinet; each Markdown or text book in /Library shows as a coloured cover with its title and author; under it are the title, the author (or the file name if the book names none), a progress bar and how much is read, and the last-read book comes first.
- Add to library: In Lectern's shelf click "Add to library", choose a .md or .txt file (for example in /Notes) and press Open; the file is copied into /Library and appears on the shelf.
- Turning pages: Open a book from the shelf and press Right arrow, Page Down or Space to turn a page and Left arrow or Page Up to go back; the footer shows "Page n of m".
- Contents: In an open book click the Contents button (list icon) and click a chapter; the page jumps to that chapter and it is marked in the list.
- Text settings: Click "Aa" and drag Font size, Line spacing or Line length; the text reflows, stays at the same passage, and the setting is still there after a reload.
- Reading themes: Click "Aa" and choose Paper, Sepia or Night; the page changes colour while the rest of Studiolo keeps its own theme.
- Scrolling view: Click "Aa" and choose Scroll; the panel closes, the book becomes one scrolling column, and Page Down or Space moves one screen.
- Reading place: Turn a few pages, close the Lectern window, open Lectern and the same book again (or sign in from another browser); it opens on the same page and the shelf shows the percent read.
- Time left: While reading, the footer shows the percent read and the minutes left in the chapter and in the book.
- Highlights: Select a few words in a book with the mouse and click one of the colour dots; they stay highlighted in that colour after a reload, and clicking the highlight lets you change its colour or remove it.
- Notes on highlights: Select text, click "Note", type a note and press Ctrl+Enter; the note appears under the highlight in the Notes panel (highlighter button) and as a tooltip on the highlight.
- Bookmarks: Click the bookmark button in the reader's toolbar; a red ribbon marks the page, the bookmark is listed in the Notes panel, and clicking it there jumps back to the page.
- Export highlights: In the Notes panel click "Export to Notes", then "Open" in the message; Commonplace opens "<book title> (highlights)" with every highlight and note grouped by chapter.
- Find in book: In a book press Ctrl+F and type a word (in The Prince, "Savonarola" has 3 matches); the bar counts the matches ("1 of 3", "2 of 3"), Enter goes to the next one and Shift+Enter to the previous, and the page jumps to each match.
- Plain-text books: Add a .txt book with lines like "CHAPTER I." to the library and open it; the text has paragraphs and Contents lists each chapter.

## Horologe
- Astronomical clock: open Horologe and see a clock face whose hands and large digital readout show the same time as the cornice clock, ringed by the 24 hours in Roman numerals with a gold arc for the hours of daylight.
- Sun for a city: on the Clock tab choose "Tokyo, Japan" under "Sun for" and see Tokyo's local time, sunrise, sunset and daylight length, with the gold arc and the sun dot moved to Tokyo's hours; the choice is still there after a reload.
- 24-hour setting: turn the 24-hour clock off in Settings and the Horologe readout and world clocks switch to "6:21:59 AM" style at once.
- World clocks: on the World tab type "syd" in the search field and press Enter, then add "London" and "São Paulo" the same way, and each row shows the city's local time, Today or Tomorrow, and how many hours it is ahead or behind.
- City search: type "japan" or "sao" in the World search to find Tokyo or São Paulo, move with Up and Down and add with Enter; a city already in the list is marked "Added".
- Reorder and remove world clocks: click the up arrow next to Tokyo and the trash next to Kolkata, reload the page, and the new order is kept and Kolkata is gone.
- Alarm while Horologe is closed: on the Alarms tab click New alarm, type a time two minutes ahead and the label "Tea", press Enter, close Horologe, and two minutes later a "Tea" notification appears; clicking it opens Horologe on the Alarms tab.
- Repeating alarms: click New alarm, click Mon, Wed and Fri under "Repeat on", click Set alarm, and the row reads "Mon, Wed, Fri · rings in …"; its switch turns it off and the row then says "off".
- Ringing alarm: with Horologe open on another tab when an alarm comes due, the Alarms tab comes forward with the alarm's label, a soft chime, and Stop and Snooze 10 minutes buttons.
- Timer: on the Timer tab click "3 min", or type 1 minute and 30 seconds and press Enter, and see the countdown, a progress bar and the end time; Pause, Resume and Reset work.
- Timer after closing: click the "1 min" preset, close Horologe, and a minute later a "Timer done" notification appears; reopening Horologe shows "Time is up · finished at" that time.
- Timer errors: type 0 minutes and 0 seconds, or −2 minutes, and press Enter; a plain message under the fields says what is wrong and nothing starts.
- Stopwatch with laps: on the Stopwatch tab press Space, press L three times, press Space again, and see each lap's split and total with the fastest and slowest marked; it is still there after a reload.

## Reckoner
- Keyboard calculation: open Reckoner, type (2+3)*4 and press Enter to see 20, press Escape, then type 0.1+0.2 and press Enter to see 0.3.
- Precedence, powers and percent: type 2+3*4 Enter to get 14, 2^3^2 Enter to get 512, and 200+10% Enter to get 220.
- Plain-word errors: type 1/0 and press Enter to read "Can't divide by zero." under the number; Backspace fixes the calculation, which is kept.
- Scientific functions: click Scientific, click sin, type 30 and press Enter to get 0.5; click Inv, then sin⁻¹, type 1 and press Enter to get 90; the Deg key switches to radians.
- Factorial, roots and logarithms: in Scientific type 5, click n! and = to get 120; click sqrt, type 81, Enter for 9; click log, type 1000, Enter for 3.
- Memory keys: after 5! = 120 click M+ (an "M" appears), click C, then MR to bring back 120; MC clears it, and the memory survives a reload.
- Tape: do two calculations, reload the page, and both are still on the Tape; click a line to reuse its result, click its copy button to copy it, and Clear tape asks before removing everything.
- Converter: click Converter, choose Temperature, type 100 and see 212 degrees Fahrenheit with the formula and the value in kelvins; the swap button turns the units round.
- Renaissance corner: in Converter choose Renaissance, type 10 with From "braccia fiorentine a panno" and To "metres" to see 5.83626 metres, with a historical note for every old measure; Add to tape puts it on the tape.
- Programmer mode: click Programmer, type FF&0F and press Enter to see HEX F, DEC 15, OCT 17 and BIN 1111; with 32-bit chosen, 7FFFFFFF+1 Enter wraps to −2147483648.

## Tavola
- Sample board: open Tavola from the App Cabinet and click "Plan for a studiolo" under Boards in Documents; two titled frames show sticky notes, text, a flowchart of shapes joined by labelled arrows and a pen sketch.
- New board: in Tavola click New board (or Board > New board… when a board is open), type "Ideas" and press Enter; the title reads "Tavola — Ideas.tavola" and Cabinet shows Ideas.tavola in Documents.
- Shapes and pen: press R and drag for a rectangle, O and drag for an ellipse, D and click for a diamond, P and drag for a smooth freehand line.
- Connected arrows: draw two rectangles, press A and drag from inside the first to inside the second, press V and drag the second rectangle away; the arrow stays attached at both ends.
- Arrow labels: double-click an arrow, type "next" and press Enter; the label sits on the middle of the arrow.
- Sticky notes keep their text: press N, click the board, type a sentence and press Escape; the note keeps the text, and it is still there after reloading the page.
- Text in place: double-click a shape, type and click outside (or press Enter); press T and click the board to write free text.
- Select and edit: drag a box around shapes to select them, drag a corner handle to resize, Ctrl+D duplicates, Ctrl+C then Ctrl+V copies, Delete removes, Ctrl+] brings forward.
- Style panel: select a rectangle and pick Lapis under Fill, Dashed and Bold in the panel at the top right; the rectangle changes at once.
- Undo and redo: draw a shape, press Ctrl+Z and it disappears, press Ctrl+Shift+Z and it is back.
- Pan and zoom: the hand tool (H) or a middle-button drag moves the board; + and - zoom, 0 fits everything, 1 goes to 100%, and the zoom menu offers 50%, 100% and 200%.
- Grid and minimap: press G to turn the dot grid and snapping off and on, and drag inside the minimap at the bottom right to move around the board.
- Pictures on the board: press I, pick a picture in Pictures and press Enter; it appears in the middle of the board.
- Export: choose Board > Export as PNG (or Export as SVG); a picture of the whole board downloads.
- Frames and presenting: press F and drag two frames, click Present, press Right for the next frame and Escape to stop; select three shapes and click Left or Space across in the panel to line them up.

## Cantoria
- Music library: open Cantoria from the App Cabinet and Songs lists the four seeded dances with title, artist "Studiolo Consort", album "Dances for the Studiolo" and length.
- Artists and Folders: click Artists (or Folders) in Cantoria's sidebar and choose "Studiolo Consort" (or "Music") to see only those songs.
- Sort and filter: click the Time column head (click again to reverse), or type "gag" in Filter songs and only "Gagliarda del Duca" stays.
- Play and seek: double-click "Pavana La Studiola", watch the time count up, then click three quarters along the seek bar and playback jumps there.
- Player keys: with Cantoria focused, Space pauses and plays, Right and Left jump 5 seconds, Shift+Right goes to the next song, and Shift+Left (or the Previous button) goes back to the start of the song; press it twice quickly for the previous song.
- Shuffle and repeat: while a song plays click Shuffle and open Queue to see the rest in a new order; click Repeat to cycle Repeat all, Repeat one (shows a 1) and off.
- Queue: right-click a song and choose Play next or Add to queue, open Queue in the sidebar, drag a row by its ⋮⋮ handle to a new place, and remove one with ×.
- Playlists: click a song, press Shift+Down to select the next one too, choose Playlist > New playlist…, type a name and press Enter; reload the page and the playlist is still in the sidebar with both songs.
- Edit a playlist: open it in the sidebar, drag a song by its handle to reorder, right-click a song and choose Remove from playlist, and use Rename or Delete in its header.
- Now playing: play any song and the right panel shows its title, artist and album over bars that move with the music.
- Open a song file: open a .wav from Cabinet (or click Play on Monochord's export toast) and it plays in Cantoria with the window title "Cantoria — <song title>".

## Monochord
- Sample song: open Monochord in the demo account, click "La Monocorda.mono" under Songs in Documents, and click Play; the playhead runs across the 16 steps as the Dorian dance plays on lute, recorder, viol, bell and tabor.
- New song: click New, type "My tune" and press Enter; the window title reads "Monochord — My tune.mono" and the file is in Documents.
- Step grid: click cells to set notes, drag along a row to set several at once, and click a lit cell to clear it.
- Voices and drum: click Recorder, Viol, Bell or Lute on the left to write that voice's notes (the others show as small lozenges), and click cells in the Tabor row for the drum.
- Mode and root: choose Mode "Phrygian" and Root "E" and the row labels change to the notes of E Phrygian.
- Play, tempo and swing: click Play and the playhead runs across the 16 steps; change Tempo with + and − and drag Swing while it plays.
- Mixer: while a song plays, drag a voice's slider to change its level or click its speaker to mute it; Master sets the overall level.
- Patterns and song order: click B, set some notes, click +B so the song order reads A B, choose Song and click Play; the chips light in turn as each pattern plays.
- Copy and clear: click Edit next to the pattern letters and choose "Copy A to C", or "Clear pattern A" and confirm.
- Play live: with Monochord focused, press A S D F G H J K to play the eight notes of the mode in the chosen voice; Space starts and stops.
- Autosave: set a note, wait until it says Saved, reload the page, and the song comes back with its notes, tempo and song order.
- Changed elsewhere: open the same song in two browser tabs, change a note in the first, then change a note in the second, and the second says "This song was changed somewhere else" with Load the other version or Keep mine.
- Export WAV: click Export WAV and a toast names "<song>.wav" in Music; click Play on the toast and Cantoria plays it under the song's name.

## Diario
- Today's page: open Diario from the App Cabinet (Work); it opens on today's date with a prompt of the day above the page and "Only you can read this journal; it is stored with your account." at the bottom.
- Autosave: type a few sentences on today's page; within a second the status under it changes from "Unsaved changes" to "Saved", and the text is still there after a reload.
- Mood: click one of the five faces (Heavy, Low, Even, Good, Bright) above the page; it fills with the accent colour and is saved with the entry, and clicking it again clears it.
- Tags: type "work" in Tags and press Enter; it becomes a chip that is saved with the entry.
- Markdown: write "# A good day" and "**lemon tree**" on the page and click Read; the heading and the bold words are shown formatted, and Write goes back to editing.
- Past days: click the left arrow beside the date (or press Alt+Left) and write something for yesterday; the right arrow and the Today button bring you back, and the right arrow is disabled on today.
- Heatmap: after writing on today and yesterday, "The last 26 weeks" shows two coloured squares (darker means more words); clicking a square opens that day.
- Stats: with entries on today and yesterday, the side panel shows Entries 2, Current streak 2 days, Longest streak 2 days, Words this month, Average mood, and a 30-day mood chart with a bar for each day that has a mood.
- Search: type a word from an entry (or "#work" for a tag) in "Search words or #tags"; the matching entries are listed with a snippet, and clicking one opens it.
- Export: click Export, choose "Whole journal as Markdown…" or the month, and press Save; the toast names the file in /Documents, and its Open button opens it.
- Private journal: write an entry, sign out from the Studiolo mark menu, create a new account in the same browser and open Diario; its page, heatmap and stats are empty.
- Commonplace search: with Diario open, press Ctrl+K and type a word from an entry; the entry is listed under "Diario" with its date and a snippet.
- Changed elsewhere: edit today's entry in a second browser while typing in the first; the first shows "This page was changed in another window" without touching your text, and "Keep mine" saves yours.

## Rubrica
- Contacts: open Rubrica from the App Cabinet (Connect); the demo account has eight contacts, with the favourites Isabella d'Este and Leonardo da Vinci first and the rest from A to Z.
- New contact: click "New contact", type a name, an email and a phone, pick a birthday, add the group "Rome" and click "Add contact"; the contact is selected in the list and "Rome" appears under Groups.
- Emblem: in the contact form, click one of the emblems (quill, palette, star…) next to the initials; the contact's avatar shows that emblem.
- Edit: select a contact, click Edit, change the phone and click Save; the new number is shown and is still there after a reload.
- Delete with Undo: select a contact and choose More → Delete; click Undo in the toast and the contact is back.
- Favourites: click the star at the top right of a contact; it moves to the top of the list and is counted under Favourites.
- Search: type part of a name ("leo"), an email ("cremona") or a group ("painters") in "Search contacts"; the list narrows as you type.
- Groups: click "Painters" under Groups in the sidebar; only Leonardo da Vinci, Sandro Botticelli and Sofonisba Anguissola are listed.
- Upcoming birthdays: click "Upcoming birthdays"; the next 60 days are listed in date order, with Caterina Sforza marked "Tomorrow" and Isabella d'Este "In 5 days".
- People on this Studiolo: click it and every account is listed; "Write a letter" next to Lorenzo Ghiberti opens Letters with a new letter to him, and "Message" next to Bianca Visconti opens Salon in your conversation with her.
- vCard export: select a contact, choose More → "Export as vCard…" and press Save; a .vcf with that name is written to /Documents ("Export all as vCard…" writes every contact to /Documents/Contacts.vcf).
- vCard import: export a contact with More → "Export as vCard…", delete it, then click "Import vCard…" and double-click its .vcf; it comes back with its email, phone, birthday, notes and groups, and importing it again says it is already in your contacts.
- Add a resident: in "People on this Studiolo" click the add-person button next to Lorenzo Ghiberti; he becomes a contact whose card has "Write a letter" and "Message".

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

## Proscenio
- Sample deck: open Proscenio from the App Cabinet and click "The art of the studiolo"; its 7 slides show in the sorter, slide 3 with the Gubbio studiolo picture, and every slide has speaker notes.
- New deck: in Proscenio press New deck, type Talk and press Enter; the title bar shows "Proscenio — Talk.deck" and the deck is in Documents.
- Text in place: click the subtitle on the slide and type, press Ctrl+B, type a word and press Ctrl+B again; the word is bold and the toolbar shows "Saved" a second later.
- Bullets: Add slide ▸ Title and text, click the text box, press the Bullets button and type two lines with Enter between them; they show as a bulleted list.
- Text sizes: click a slide's title and choose Heading in the Text size menu; the title changes to the theme's heading size.
- Layouts: press Add slide and pick each of Title and text, Two columns, Image with caption, Quote and Section; each new slide has its own boxes with grey hints. On a Two columns slide, choosing Title and text under Layout keeps the title and puts the left column's text in the body.
- Images: on a slide press Image, double-click a picture in Pictures; it appears on the slide, dragging it moves it, dragging its round corner handle resizes it, and Remove image in the right panel takes it off.
- Speaker notes: type in Speaker notes on the right, reload the page; the deck opens again with the notes still there.
- Reorder slides: drag a slide thumbnail down past two others and drop it; it moves there. Alt+Up moves the selected slide up one place.
- Duplicate and delete: select a slide and press Duplicate slide; a copy appears right after it. Press Delete slide and it goes, and Ctrl+Z brings it back.
- Themes: choose Lapis Night, Parchment or Fresco under "Theme (whole deck)"; every slide changes at once.
- Undo and redo: change the theme, press Ctrl+Z and the old theme comes back, Ctrl+Shift+Z brings the new one back.
- Present: press Present; the deck fills the screen from slide 1 with a "1 / 6"-style counter; ArrowRight, Space and a click go on, ArrowLeft goes back, N shows the notes over the slide and Escape leaves.
- Presenter view: press Presenter view; a second window shows the current and next slide, the notes and a running timer, and its Next button or arrow keys move the show in the main window too.
- Export HTML: choose Export ▸ HTML file… and press Save; the .html file appears in Documents with every slide and its pictures inside it. Downloaded from Cabinet (right-click ▸ Download) and opened, it steps through the slides with the arrow keys.

## Orrery
- Live system numbers: sign in as demo / demo, open the App Cabinet, type Orrery and press Enter; Overview shows the server's uptime, Node version, platform, CPUs and load, memory, accounts, sessions, who is online (Demo) and your storage used of 1 GB, and "Updated HH:MM:SS" moves on every 5 seconds.
- Paused: in Orrery's Overview switch Paused on; the line reads "Paused. The numbers below are from HH:MM:SS" and "Up for" stops changing; switch it off and the numbers refresh at once.
- History charts: in Orrery click History; four charts (server memory, Studiolo process memory, load average and people online) show one sample every 10 seconds over at most the last 30 minutes, each with its start and end time.
- Every window in every room: open Docket, click Workshop in the top bar and open Reckoner, click Study, open Orrery and click Windows; Docket (Study), Reckoner (Workshop) and Orrery ("This window") are listed.
- Focus from Orrery: in Orrery's Windows tab click Focus on the Reckoner row; the desktop switches to Workshop with Reckoner in front.
- Close from Orrery: open Docket, then in Orrery's Windows tab click Close on the Docket row; the Docket window closes and its row disappears.
- Installed apps: in Orrery click Apps; every app is listed by category with its subtitle and the file types it opens, and Open on a row opens that app.
- Sign out another session: sign in as demo / demo in a second browser, then in the first open Orrery, click Sessions (or Refresh), click Sign out on the other browser's row and confirm; it leaves the list, and reloading the second browser shows the sign-in page.
- Orrery remembers its tab: open Orrery's Sessions tab and reload the page; Orrery comes back on Sessions.

## Vademecum
- A page for every app: sign in as demo / demo, open the App Cabinet, type Vademecum and press Enter, then click Docket under Work; the page says what Docket is for, how to start and what you can do, and lists its keyboard shortcuts.
- Open an app from its page: on Vademecum's Docket page click "Open Docket"; Docket opens.
- Getting started: in Vademecum click Getting started to read about rooms, windows, the shelf, the App Cabinet, the Desk, the Commonplace bar (Ctrl+K), notifications, the lock screen, and themes and walls; "Open Settings" under Themes and walls opens Settings.
- All shortcuts in one table: in Vademecum click Keyboard shortcuts, type "undo" in "Filter by key, action or app", and only the undo shortcuts of each app stay; click an app name in the Where column to open its page.
- Search the handbook: type "lock screen" in "Search the handbook"; the pages that mention it are listed with the words highlighted, Enter opens Getting started, and Escape clears the search.
- Privacy: in Vademecum click Privacy to read what is kept where, then click "Open Orrery on Sessions" to see every browser signed in to your account.
- Reopens on your page: open Tavola's page in Vademecum and reload the browser; Vademecum is back on Tavola.

## Coffer
- Create a vault: open Coffer from the App Cabinet, type a passphrase such as `lantern orchid mosaic 7 vapor` twice (the meter shows "Very strong") and press Enter; typing `password` instead is refused as too easy to guess.
- Add a login: press New → Login, type a title, username, password and website, press Enter, and it appears in the list and under Logins.
- Secure notes and cards: press New → Secure note or New → Card, fill it in and save; the card list row shows only the last four digits.
- Reveal and copy: select a login, see the password as dots, press Reveal to see it, press Copy next to it and paste it somewhere; 30 seconds later, click anywhere and paste again, and nothing is pasted.
- Lock and unlock: press Lock, type a wrong passphrase and see "That passphrase does not open this vault. Nothing was decrypted.", then type the right one and see your items.
- Automatic lock: open Coffer, then lock the screen (Ctrl+Alt+L) and sign back in, or reload the page; Coffer asks for its passphrase again.
- Password generator: press Generator, change the length or untick Symbols, switch to Passphrase for 4 to 6 words, press Copy and paste it.
- Generate while editing: in a login's editor press Generate… then Use password, and the password field is filled.
- Delete with Undo: select an item, press Delete, then press Undo in the message, and it is back.
- Favourites, categories and search: press the star on an item to move it to the top and into Favourites; click Cards to see only cards; type part of a note in Search to find it.
- Change passphrase: Vault → Change passphrase…, type the current passphrase and the new one twice, press Enter, reload, and only the new one opens the vault with every item.
- Encrypted backup: Vault → Export encrypted backup… and Save put a `.coffer` file in Documents; delete an item, then Vault → Import backup…, choose the file, and the item comes back.
- Private by design: sign in as another person and open Coffer; they see "Create your vault", not yours.
