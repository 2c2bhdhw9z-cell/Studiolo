# Card w1-os-frontend-2: the Studiolo UI kit

- Seat: **os-frontend-2** (desktop shell and app framework). Port **18107**. Worktree `/projects/sandbox/wt/os-frontend-2`, branch `os-frontend-2/w1`.
- **Deadline: 03:02 UTC.** Hard stop of the whole build: 09:51:59 UTC. Run `date -u`; never guess the time.
- First read `PLAN.md`, `team/TEAM.md`, `web/os/lib.js`, `web/os/api.js`, `web/theme/tokens.css`.

## Goal
Every app will be built from your kit, so apps look and behave alike and nobody re-invents dialogs, menus or toasts. You own `web/ui/`. Import Preact only via `/os/lib.js`. Style only with tokens (`var(--st-...)`), in `web/ui/ui.css`, which `web/ui/index.js` injects into the page once on first import (so nobody has to edit `index.html`).

## Build (export everything from `web/ui/index.js`)
P1:
- `Button` (variants: default, primary, quiet, danger; sizes s/m; optional icon), `IconButton` (needs `label` for accessibility), `Icon` (`<Icon name="close" />` draws `/theme/icons/ui/<name>.svg` with CSS `mask-image` so it takes `currentColor`; renders nothing broken if the file does not exist yet).
- Form controls: `TextField`, `TextArea`, `SearchField` (with clear button), `Select`, `Checkbox`, `Switch`, `Slider` (with value label), `Segmented` (segmented control), `DateField` and `TimeField` (styled native inputs), `ColorSwatches`.
- `Tabs`, `Toolbar` (+ `ToolbarSeparator`, `ToolbarSpacer`), `SplitPane` (draggable divider; `onResize`), `Sidebar` + `SidebarItem` (with icon, count badge, active state), `ListView` (keyboard up/down/Home/End, Enter to open, single or multi selection with Shift and Ctrl), `EmptyState` (icon, title, text, action), `Spinner`, `ProgressBar`, `Badge`, `Avatar` (initials on a pigment colour derived from the name), `Kbd`.
- Menus: `MenuButton` (dropdown) and `showContextMenu(event, items)` with separators, disabled items, checked items, shortcut hints, submenus, full keyboard use, and closing on Escape, outside click or scroll. Menus stay inside the viewport.
- Dialogs: `Dialog` component (modal, focus trap, Escape closes, returns focus), and promise helpers `confirm({ title, message, confirmLabel, danger })` -> boolean, `prompt({ title, label, value, placeholder, validate })` -> string or null (Enter submits, Escape cancels, `validate` shows its message inline), `alert({ title, message })`.
- `toast(message, { kind: 'info'|'success'|'warning'|'error', action: { label, onClick }, timeout })`: stacked bottom-right, pause on hover, dismissible, readable in both themes.
- Small helpers in `web/ui/format.js`: `formatBytes`, `formatDate`, `formatTime` (respects a 24 h flag), `formatRelative` ("5 min ago"), all in the person's local time zone.

P2 if time remains: `Tooltip`, `Popover`, `NumberField` with steppers, `TagInput`.

## Gallery and docs
- `web/ui/gallery.html` (+ `gallery.js`): a page that shows every component, with buttons that open each dialog, menu and toast, and a switch between the Day and Lamplight themes and the six accents. It needs no sign-in. This is how you and the design seats check the kit.
- `web/ui/README.md`: one short example per export.

## Test
In a real browser on your port (see TEAM.md) open `http://127.0.0.1:18107/ui/gallery.html`, click through every component with real clicks and keys (open a context menu and walk it with arrow keys, confirm and cancel a dialog, submit a prompt with a validation error, stack three toasts), in both themes. Screenshot into `/projects/sandbox/ops/shots/os-frontend-2/` and look at the pictures. `agent-browser errors` must be empty.

## Report
Fill in the Report section below and commit: the exports as built (names and props), outside code used (none expected), and requests for the design seats (which icon names you used: the icon seat will draw `/theme/icons/ui/<name>.svg` for each).

## Report
Status: **done** (all P1, plus P2 `Tooltip`, `NumberField` and `TagInput`; `Popover` not built). Branch `os-frontend-2/w1`. Only new files under `web/ui/`; nothing outside my layer was edited.

### Exports as built (`/ui/index.js`)
Convention: form controls are controlled. Pass `value`/`checked` and `onChange(newValue)`; **onChange gets the value, not the event**. Other props go to the native element. Use `inputRef`/`buttonRef` (Preact function components do not forward `ref`; there is no preact/compat in vendor).
- `Button({ variant: default|primary|quiet|danger, size: s|m, icon, type, buttonRef, ...native })`
- `IconButton({ icon, label (required), variant: quiet|default|primary|danger, size, pressed })`. While the icon file is missing it shows the label's first letter.
- `Icon({ name, size=16, title })`: CSS mask of `/theme/icons/ui/<name>.svg` in currentColor. Each name is checked once; a missing file renders nothing.
- `TextField({ label, hint, error, value, onChange, type, inputRef })`, `TextArea({ ..., rows })`, `SearchField({ value, onChange, placeholder, label })` (clear button; Escape clears), `Select({ label, value, onChange, options: [value | { value, label, disabled }] })`, `Checkbox({ checked, onChange, label, indeterminate, disabled })`, `Switch({ checked, onChange, label })`, `Slider({ label, value, onChange, min, max, step, format })` (value label), `Segmented({ options, value, onChange, label, size })` (arrow keys), `DateField` / `TimeField` (`'YYYY-MM-DD'` / `'HH:MM'`), `ColorSwatches({ options = PIGMENTS, value, onChange, label })` (pigment names, CSS colours or `{ value, label, color }`), `NumberField({ label, value, onChange, min, max, step })` (P2), `TagInput({ label, value: string[], onChange, placeholder })` (P2; Enter or comma adds, Backspace in the empty box removes the last, × removes one, duplicates ignored).
- `Tabs({ tabs: [{ id, label, icon, count }], value, onChange, label })` (tab bar only), `Toolbar({ label })`, `ToolbarSeparator`, `ToolbarSpacer`, `SplitPane({ direction: horizontal|vertical, size, min, max, onResize(px) })` (drag or arrow keys on the divider; onResize fires when a drag ends), `Sidebar({ label })`, `SidebarHeading`, `SidebarItem({ icon, label, count, active, onClick })`, `ListView({ items, getKey, renderItem(item, { selected, active, index }), selection, onSelectionChange(keys, items), onOpen(item), onItemContextMenu(e, item), multi, label, emptyText })`, `EmptyState({ icon, title, text, action: { label, icon, onClick } })`, `Spinner({ size: s|m|l, label })`, `ProgressBar({ value, max=1, label })` (no value = indeterminate), `Badge({ kind: neutral|accent|ok|warn|danger|info })`, `Avatar({ name, size, src })`, `Kbd` (`<Kbd>Ctrl+K</Kbd>`), `Tooltip({ text, delay })` (P2).
- `MenuButton({ items | () => items, label, icon, variant, size, align: start|end })`, `showContextMenu(event, items)`, `openMenu(items, { x, y, anchor, focusFirst, onClose })`, `closeMenus()`. Items: `{ label, icon, shortcut, disabled, checked, danger, onClick, items }`, `'-'` for a separator, falsy entries skipped.
- `Dialog({ open, title, onClose, footer, size: s|m|l })` (renders in its own layer on `document.body`; `data-autofocus` marks the first field), `confirm({ title, message, confirmLabel, cancelLabel, danger })` -> boolean, `prompt({ title, label, value, placeholder, validate, message, confirmLabel })` -> string or null (`validate` may be async), `alert({ title, message, okLabel })`, `DialogPanel`.
- `toast(message, { kind, action: { label, onClick }, timeout })` -> `{ id, dismiss }` (default 5 s; 8 s for errors and toasts with an action; 0 = until dismissed; max 5 on screen; pointer or focus on the stack pauses them all), `dismissToast(id)`.
- `web/ui/format.js` (also re-exported): `formatBytes`, `formatDate(v, { style })`, `formatTime(v, { hour24, seconds })`, `formatRelative(v, now)`. Helpers: `PIGMENTS`, `pigmentFor(name)`, `initials(name)`, `cx`.
- Docs: `web/ui/README.md` (one example per export). Gallery: `web/ui/gallery.html` + `gallery.js`, no sign-in.

### Verified in a real browser (port 18107, `/ui/gallery.html`; script `/projects/sandbox/ops/of2-test.sh`)
- Context menu by right-click, walked with arrow keys: Down x4 reaches "Move to" (separator skipped), Right opens the submenu, Down skips the disabled "Library", Right opens a third level, Left goes back, Enter runs "Move ... to Notes" and focus returns to the target. Escape closes; outside click closes. `02-context-menu.png`, `03-submenus.png`.
- MenuButton opens under itself; Escape closes and focus returns to the button. From the keyboard, Enter or ArrowDown on the button opens it with the first item focused; ArrowUp wraps to the last. `04-menubutton.png`, `16-menubutton-keyboard.png`.
- Confirm: Enter -> true, Escape -> false, focus back on the opener. Danger confirm focuses Cancel; Tab cycles Delete -> Close -> Cancel (trapped). `05-confirm.png`, `06-danger-confirm.png`.
- Prompt: "ab" + Enter shows "Use at least 3 letters." inline; typing "c" clears it; Enter returns "abc"; Escape returns null; empty submit shows "A room needs a name." `07-prompt-error.png`.
- Alert, and the Dialog component: focus starts in its field, typing at the end and at the start keeps the caret where it is ("The Workshop II"), Tab goes field -> checkbox -> Cancel -> Save, Enter on Save saves, Escape cancels, no dialog left behind. `08-dialog.png`.
- Toasts: three stacked plus an error with a Retry action; Retry runs, then the close button dismisses another. Pointer resting on the stack for 6.5 s keeps all three; 5.5 s after it leaves only the sticky one (timeout 0) is left. `09-toasts.png`, `09b-toasts-paused.png`, `15-toast-left-sticky.png`.
- ListView: Down, Shift+Down x2 -> [2,3,4]; End + Enter opens the last; Ctrl+A selects all. SplitPane drag -> "Sidebar width 280px". `10-list.png`.
- NumberField + twice, ArrowUp, typed 12 clamps to max 10 on blur; Tooltip on hover; IconButton letters. `14-p2-numberfield-tooltip.png`.
- TagInput: "lute" + Enter adds; typing "abacus,quill," adds two; Backspace removes the last; × removes the first and focus stays in the box; the box grows to three lines. `17-taginput.png`, `18-fields-final.png`.
- Lamplight + Vermilion: whole page, menu, prompt with error and three toasts. `11-lamplight.png`, `12-lamplight-menu.png`, `13-lamplight-prompt-toasts.png`. Day: `01-day.png`.
- `agent-browser errors` empty in every run. Screenshots in `/projects/sandbox/ops/shots/os-frontend-2/`.

### Proposed feature lines
## UI kit
- Component gallery: open `/ui/gallery.html`, choose Lamplight and the Vermilion swatch at the top; every button, field, menu and list changes with it.
- Context menus with submenus: in the gallery, right-click the dashed box, press Down four times and Right, then Enter on "Notes"; the line under the box says "Move the wall to Notes".
- Prompt with inline validation: in the gallery click Prompt, type "ab" and press Enter; "Use at least 3 letters." appears under the field, and the dialog closes after you type one more letter and press Enter.
- Stacked toasts: in the gallery click "Stack three"; three notes stack at the bottom right; while the pointer rests on the stack none of them closes, and 5 seconds after it leaves only the third (which stays until dismissed) is left.

### Outside code
None. Only Preact and htm through `/os/lib.js`.

### Decisions
- Dialogs are page-modal (cover the whole desktop), drawn in their own layer on `document.body`, so window transforms cannot break them. Clicking the backdrop does not close a dialog, so typed text is never lost by a stray click.
- The kit's own small glyphs (close, check, minus, chevron-right, chevron-down, search) are data-URI masks inside `ui.css`, so menus, dialogs, toasts, checkboxes and the search field work before the icon set exists.
- `Avatar` and pigment swatches set `data-accent="<pigment>"` on their own element and use `var(--st-accent)`.

### Requests
- **Icon seat** (`/theme/icons/ui/<name>.svg`, single-colour line drawings; any fill/stroke colour works because they are used as masks): plus, edit, trash, copy, cut, paste, folder, file, inbox, send, archive, star, tag, search, settings, refresh, download, upload, share, more, close, check, chevron-right, chevron-down, bell, calendar, user, lock, info, warning. Until a file exists, `Icon` shows nothing, `IconButton` shows a letter, and the browser logs one 404 per missing name.
- **Design seats**: keep the `[data-accent="..."]` selectors in `tokens.css` unscoped (not only on `html`); Avatar and ColorSwatches rely on them. Restyle `web/ui/ui.css` freely, but keep the class names.
- **App seats**: use `onChange(value)`; put `data-autofocus` on the first field of a `Dialog`.

- Toasts and tooltips repaint in a microtask. Painting synchronously let a focus event, fired while Preact removed a toast, start a second render of the same root, and after that the close buttons stopped working. Found and fixed during testing.

### Known problems / not built
- P2 `Popover` not built.
- TagInput adds the half-typed text when the box loses focus.
- Menu typeahead matches the first letter only. No right-to-left layout.
