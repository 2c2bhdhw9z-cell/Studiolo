# Studiolo UI kit (`/ui/index.js`)

```js
import { html, useState } from '/os/lib.js';
import { Button, confirm, toast, showContextMenu } from '/ui/index.js';
```

Importing the kit adds `/ui/ui.css` to the page once. Every colour, font and space comes from the design tokens, so the kit follows the Day / Lamplight theme and the accent by itself. See every piece live at `/ui/gallery.html` (no sign-in needed).

**Form controls are controlled:** pass `value` (or `checked`) and `onChange(newValue)`. `onChange` gets the new value, not the event. Other props (`placeholder`, `name`, `disabled`, `onKeyDown`, `data-autofocus`...) go to the native element. Use `inputRef` / `buttonRef` instead of `ref`.

## Buttons and icons

```js
html`<${Button} variant="primary" icon="plus" onClick=${add}>New note<//>`   // variant: default | primary | quiet | danger; size: s | m
html`<${IconButton} icon="trash" label="Delete" onClick=${del} />`            // label is required (tooltip + screen readers); pressed=${bool} for toggles
html`<${Icon} name="folder" size=${20} />`                                    // draws /theme/icons/ui/folder.svg in currentColor; a missing file shows nothing
```

## Form controls

```js
html`<${TextField} label="Name" value=${name} onChange=${setName} hint="Shown to others" error=${err} />`
html`<${TextArea} label="Notes" value=${text} onChange=${setText} rows=${4} />`
html`<${SearchField} value=${q} onChange=${setQ} placeholder="Search files" />`   // clear button; Escape clears
html`<${Select} label="Room" value=${room} onChange=${setRoom} options=${[{ value: 'study', label: 'Study' }, 'workshop']} />`
html`<${Checkbox} label="Show hidden files" checked=${on} onChange=${setOn} indeterminate=${false} />`
html`<${Switch} label="Lock after 5 minutes" checked=${on} onChange=${setOn} />`
html`<${Slider} label="Volume" value=${vol} onChange=${setVol} min=${0} max=${100} format=${(v) => v + '%'} />`
html`<${Segmented} label="View" value=${view} onChange=${setView} options=${[{ value: 'list', label: 'List' }, { value: 'grid', label: 'Grid' }]} />`
html`<${DateField} label="Date" value="2026-12-29" onChange=${setDate} />`       // 'YYYY-MM-DD', local
html`<${TimeField} label="Time" value="15:00" onChange=${setTime} />`            // 'HH:MM', local
html`<${ColorSwatches} value=${colour} onChange=${setColour} />`                // default: the six pigments by name ('lapis'...); or options=${['#c33', { value, label, color }]}
```

## Layout and navigation

```js
html`<${Tabs} tabs=${[{ id: 'all', label: 'All', count: 4 }, { id: 'done', label: 'Done' }]} value=${tab} onChange=${setTab} />`  // you render the panel
html`<${Toolbar} label="Actions"><${Button} size="s">New<//><${ToolbarSeparator} /><${ToolbarSpacer} /><${SearchField} .../><//>`
html`<${SplitPane} size=${220} min=${140} max=${400} onResize=${(px) => os.settings.set('notes.sidebar', px)}>${left}${right}<//>`  // direction="vertical" stacks
html`<${Sidebar} label="Folders"><${SidebarHeading}>Folders<//><${SidebarItem} icon="inbox" label="Inbox" count=${3} active onClick=${open} /><//>`
html`<${ListView} items=${files} getKey=${(f) => f.path} multi selection=${sel} onSelectionChange=${setSel}
  onOpen=${(f) => os.openFile(f.path)} onItemContextMenu=${(e, f) => showContextMenu(e, menuFor(f))}
  renderItem=${(f, { selected }) => html`<span>${f.name}</span>`} emptyText="No files" label="Files" />`
// keys: Up/Down, Home/End, Enter opens, Space selects; with multi: Shift extends, Ctrl/Cmd toggles, Ctrl/Cmd+A selects all
html`<${EmptyState} icon="inbox" title="No letters yet" text="Letters sent to you arrive here." action=${{ label: 'Write a letter', onClick: write }} />`
```

## Status and people

```js
html`<${Spinner} size="s" />`                    // s | m | l
html`<${ProgressBar} value=${0.4} label="Upload" />`   // value 0..max (max=1); no value = indeterminate
html`<${Badge} kind="danger">Overdue<//>`         // neutral | accent | ok | warn | danger | info; sits on the top-right corner of its positioned parent
html`<${Badge} inline kind="ok">Done<//>`         // inline: in the text flow, for list rows, tabs and headings (Tabs counts use it)
html`<${Avatar} name="Ana Ferrara" size=${32} />` // initials on a pigment chosen from the name; src=${url} for a picture
html`<${Kbd}>Ctrl+K<//>`
```

## Menus

```js
const items = [
  { label: 'Open', shortcut: 'Enter', onClick: open },
  { label: 'Show hidden', checked: hidden, onClick: toggle },
  { label: 'Move to', items: [{ label: 'Documents', onClick: moveDocs }, { label: 'Library', disabled: true }] },
  '-',                                            // separator; falsy entries are skipped
  { label: 'Delete', icon: 'trash', danger: true, onClick: del },
];
html`<div onContextMenu=${(e) => showContextMenu(e, items)}>...</div>`
html`<${MenuButton} label="Sort" items=${items} variant="quiet" size="s" align="start" />`  // items may be a function
closeMenus();                                     // closes any open menu
```
Keys: arrows, Home/End, first letter, Enter/Space, Right opens a submenu, Left/Escape goes back, Escape closes. Outside click, scroll or resize closes. Menus stay inside the viewport.

## Dialogs

```js
if (await confirm({ title: 'Delete “plan.folio”?', message: 'It moves to the Trash.', confirmLabel: 'Delete', danger: true })) del();
const name = await prompt({ title: 'New folder', label: 'Name', value: 'Untitled', validate: (s) => (s.trim() ? null : 'A folder needs a name.') }); // null when cancelled
await alert({ title: 'Saved', message: 'Your file is on the server.' });
html`<${Dialog} open=${show} title="Rename room" onClose=${() => setShow(false)} footer=${buttons}>
  <${TextField} label="Name" value=${v} onChange=${setV} data-autofocus="" />
<//>`  // modal, traps focus, Escape calls onClose, gives focus back when it closes
```

## File dialogs (`/ui/files.js`)

```js
const paths = await openFileDialog({ title: 'Open', startIn: '/Documents', accept: ['.md'], multiple: true }); // array of paths, or null
const [path] = (await openFileDialog({ accept: ['.md'] })) || [];                                             // one file: still an array
const target = await saveFileDialog({ title: 'Save as', startIn: '/Documents', suggestedName: 'letter.md', accept: ['.md'] }); // path or null
if (target) await os.api.put(`/api/fs/write?path=${encodeURIComponent(target)}&overwrite=1`, text);
```
After New folder the keyboard goes straight on: in the save dialog the file name field has focus (base name selected), in the open dialog the list with the new folder selected; Escape in the New folder prompt makes nothing. A modal over the files API: places (Home and your top-level folders), a clickable breadcrumb, folders first with icons from `/theme/icons/files/`, New folder, and in the save dialog a name field (the name is selected without its extension). `accept` hides other files and is shown as "Showing .md files and folders"; the save dialog adds `accept[0]` when the typed name has none of them. Double-click or Enter opens a folder or chooses a file; Backspace or Alt+Up goes to the parent folder; with `multiple`, Shift/Ctrl+click, Shift+arrows, Space and Ctrl+A select several files. Escape cancels (`null`). Saving over an existing name asks "Replace existing file?" first; the save dialog writes nothing itself, so write with `overwrite=1` once it returns. `fileIconFor(entry)` gives the icon URL for an `fs` entry.

## Popover (`/ui/popover.js`)

```js
const ref = useRef();
html`<${Button} buttonRef=${ref} onClick=${() => setOpen(!open)}>Details<//>
  <${Popover} open=${open} anchor=${ref} onClose=${() => setOpen(false)} placement="bottom-start" label="Details">…<//>`  // placement: bottom|top - start|end|center
const p = openPopover(buttonEl, html`<p>Hello</p>`, { placement: 'top-end', onClose }); p.close();                     // content may be (close) => vnode
```
An anchored panel on `--st-surface` with the inlay ring. It flips to the other side and shifts sideways so it stays inside the viewport, follows scroll and resize, and closes on Escape (focus goes back to the anchor) or a click outside.

## Toasts

```js
toast('Note saved.');
toast('Could not reach the server.', { kind: 'error', action: { label: 'Retry', onClick: retry }, timeout: 0 }); // 0 = stays until dismissed
const t = toast('Uploading…'); t.dismiss();       // kind: info | success | warning | error; pointer or focus on the stack pauses all timers
```

## Formatting (`/ui/format.js`, also exported from `/ui/index.js`)

```js
formatBytes(734003)                          // "717 KB"
formatDate(Date.now(), { style: 'medium' })  // "Dec 29, 2026" (the browser's locale and time zone)
formatTime(date, { hour24: true })           // "14:05"; hour24: false -> "2:05 PM"; seconds: true adds seconds
formatRelative(Date.now() - 5 * 60000)       // "5 min ago"; also "just now", "3 hours ago", "yesterday", "in 10 min", older -> a date
```

Also exported: `PIGMENTS`, `pigmentFor(name)`, `initials(name)`, `cx(...classes)`, `openMenu(items, { x, y })`, `dismissToast(id)`, `DialogPanel`.

## Also available (P2)

```js
html`<${NumberField} label="Copies" value=${n} onChange=${setN} min=${1} max=${10} step=${1} />`  // − and + steppers, ArrowUp/ArrowDown; value is a number or null
html`<${TagInput} label="Tags" value=${tags} onChange=${setTags} />`   // Enter or comma adds, Backspace in the empty box removes the last, × removes one
html`<${Tooltip} text="Delete"><${IconButton} icon="trash" label="Delete" /><//>`            // after a short hover, or on keyboard focus; Escape hides it
```
While an icon file is missing, `Icon` renders nothing and `IconButton` shows the first letter of its label, so no button is ever blank.
