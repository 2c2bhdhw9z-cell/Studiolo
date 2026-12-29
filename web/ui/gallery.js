// The UI kit gallery: every component on one page, with both themes and all six accents.
import { html, render, useState } from '/os/lib.js';
import {
  Button, IconButton, Icon, TextField, TextArea, SearchField, Select, Checkbox, Switch, Slider, Segmented,
  DateField, TimeField, ColorSwatches, Tabs, Toolbar, ToolbarSeparator, ToolbarSpacer, SplitPane, Sidebar,
  SidebarHeading, SidebarItem, ListView, EmptyState, Spinner, ProgressBar, Badge, Avatar, Kbd, MenuButton,
  showContextMenu, Dialog, confirm, prompt, alert, toast, formatBytes, formatDate, formatTime, formatRelative, NumberField, Tooltip, TagInput,
  openFileDialog, saveFileDialog, Popover, openPopover,
} from './index.js';
import { useRef } from '/os/lib.js';

export const ICONS = [
  'plus', 'edit', 'trash', 'copy', 'cut', 'paste', 'folder', 'file', 'inbox', 'send', 'archive', 'star', 'tag',
  'search', 'settings', 'refresh', 'download', 'upload', 'share', 'more', 'close', 'check', 'chevron-right',
  'chevron-down', 'bell', 'calendar', 'user', 'lock', 'info', 'warning',
];

const FILES = [
  { id: 1, name: 'Letters to Ana.folio', size: 18234, modified: Date.now() - 5 * 60000 },
  { id: 2, name: 'Accounts 1492.abacus', size: 734003, modified: Date.now() - 3 * 3600000 },
  { id: 3, name: 'Map of the lagoon.png', size: 4718592, modified: Date.now() - 86400000 },
  { id: 4, name: 'Commonplace.md', size: 912, modified: Date.now() - 4 * 86400000 },
  { id: 5, name: 'Lute tablature.mono', size: 52011, modified: Date.now() - 20 * 86400000 },
  { id: 6, name: 'Astrolabe notes.md', size: 3120, modified: Date.now() - 40 * 86400000 },
];

function fileMenu(log, f) {
  return [
    { label: 'Open', icon: 'file', shortcut: 'Enter', onClick: () => log(`Open ${f}`) },
    { label: 'Rename…', icon: 'edit', shortcut: 'F2', onClick: () => log(`Rename ${f}`) },
    { label: 'Duplicate', icon: 'copy', shortcut: 'Ctrl+D', onClick: () => log(`Duplicate ${f}`) },
    '-',
    {
      label: 'Move to',
      icon: 'folder',
      items: [
        { label: 'Documents', onClick: () => log(`Move ${f} to Documents`) },
        { label: 'Notes', onClick: () => log(`Move ${f} to Notes`) },
        { label: 'Library', disabled: true },
        { label: 'More places', items: [{ label: 'Pictures', onClick: () => log(`Move ${f} to Pictures`) }, { label: 'Music', onClick: () => log(`Move ${f} to Music`) }] },
      ],
    },
    { label: 'Share', icon: 'share', disabled: true },
    '-',
    { label: 'Move to Trash', icon: 'trash', danger: true, shortcut: 'Del', onClick: () => log(`Trash ${f}`) },
  ];
}

function FileDialogsDemo() {
  const [result, setResult] = useState('Nothing chosen yet.');
  const show = (r) => setResult(r === null ? 'Cancelled (null).' : JSON.stringify(r));
  return html`<section class="g-card">
    <h2>File dialogs</h2>
    <p class="g-note">Real dialogs over your files (sign in to Studiolo first in this browser).</p>
    <div class="g-row">
      <${Button} onClick=${async () => show(await openFileDialog({ title: 'Open a file', startIn: '/Documents' }))}>Open a file…<//>
      <${Button} onClick=${async () => show(await openFileDialog({ title: 'Open notes', accept: ['.md'], multiple: true }))}>Open several .md files…<//>
      <${Button} variant="primary" onClick=${async () => show(await saveFileDialog({ title: 'Save as', startIn: '/Documents', suggestedName: 'Letter to Ana.md', accept: ['.md'] }))}>Save as…<//>
    </div>
    <p class="g-note" data-testid="filedlg-result">Result: <code>${result}</code></p>
  </section>`;
}

function PopoverDemo() {
  const [open, setOpen] = useState(false);
  const ref = useRef();
  const edgeRef = useRef();
  return html`<section class="g-card">
    <h2>Popover</h2>
    <div class="g-row">
      <${Button} buttonRef=${ref} aria-expanded=${open ? 'true' : 'false'} onClick=${() => setOpen((o) => !o)}>Show details<//>
      <${Popover} open=${open} anchor=${ref} onClose=${() => setOpen(false)} label="Details">
        <p style="margin:0 0 8px">An anchored panel. Escape or a click outside closes it.</p>
        <${Button} size="s" onClick=${() => setOpen(false)}>Done<//>
      <//>
    </div>
    <div class="g-row" style="position:fixed;right:16px;bottom:16px;z-index:5">
      <${Button} size="s" buttonRef=${edgeRef} onClick=${() => openPopover(edgeRef.current, html`<p style="margin:0">Opened at the corner of the screen: it flips above and shifts left to stay in view.</p>`, { placement: 'bottom-start', label: 'Corner popover' })}>Popover at the edge<//>
    </div>
  </section>`;
}

function Gallery() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme || 'day');
  const [accent, setAccent] = useState(document.documentElement.dataset.accent || 'lapis');
  const [out, setOut] = useState('Results of menus and dialogs appear here.');
  const log = (s) => setOut(s);
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [q, setQ] = useState('');
  const [room, setRoom] = useState('study');
  const [checked, setChecked] = useState(true);
  const [mixed, setMixed] = useState(false);
  const [sw, setSw] = useState(true);
  const [vol, setVol] = useState(40);
  const [view, setView] = useState('list');
  const [date, setDate] = useState('2026-12-29');
  const [time, setTime] = useState('15:00');
  const [colour, setColour] = useState('verdigris');
  const [tab, setTab] = useState('files');
  const [folder, setFolder] = useState('documents');
  const [sel, setSel] = useState([1]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dlgName, setDlgName] = useState('Workshop');
  const [stars, setStars] = useState(true);
  const [pressed, setPressed] = useState(false);
  const [count, setCount] = useState(3);
  const [tags, setTags] = useState(['urgent', 'Ana']);

  const applyTheme = (t) => {
    setTheme(t);
    document.documentElement.dataset.theme = t;
  };
  const applyAccent = (a) => {
    setAccent(a);
    document.documentElement.dataset.accent = a;
  };
  const visible = FILES.filter((f) => f.name.toLowerCase().includes(q.toLowerCase()));

  return html`
    <header class="g-head">
      <h1>Studiolo UI kit</h1>
      <${Segmented} label="Theme" value=${theme} onChange=${applyTheme} options=${[{ value: 'day', label: 'Day' }, { value: 'lamplight', label: 'Lamplight' }]} />
      <${ColorSwatches} label="Accent" value=${accent} onChange=${applyAccent} />
    </header>
    <main class="g-main">
      <section class="g-card">
        <h2>Buttons</h2>
        <div class="g-row">
          <${Button} onClick=${() => log('Default button clicked')}>Default<//>
          <${Button} variant="primary" icon="plus" onClick=${() => log('Primary button clicked')}>New note<//>
          <${Button} variant="quiet" onClick=${() => log('Quiet button clicked')}>Quiet<//>
          <${Button} variant="danger" icon="trash" onClick=${() => log('Danger button clicked')}>Delete<//>
          <${Button} disabled>Disabled<//>
        </div>
        <div class="g-row">
          <${Button} size="s">Small<//>
          <${Button} size="s" variant="primary">Small primary<//>
          <${Button} size="s" variant="quiet" icon="refresh">Refresh<//>
          <${Button} size="s" variant="danger">Small danger<//>
        </div>
        <div class="g-row">
          <${IconButton} icon="edit" label="Edit" onClick=${() => log('Icon button: Edit')} />
          <${IconButton} icon="star" label="Star" pressed=${pressed} onClick=${() => setPressed(!pressed)} />
          <${IconButton} icon="settings" label="Settings" variant="default" />
          <${IconButton} icon="plus" label="Add" variant="primary" />
          <${IconButton} icon="trash" label="Delete" variant="danger" size="s" />
          <${Tooltip} text="Tooltips appear on hover and on keyboard focus"><${Button} size="s" variant="quiet">Hover for a tooltip<//><//>
        </div>
      </section>

      <section class="g-card">
        <h2>Icons (drawn by the icon seat in /theme/icons/ui/)</h2>
        <div class="g-icons">${ICONS.map((n) => html`<div key=${n}><${Icon} name=${n} size=${20} /><span>${n}</span></div>`)}</div>
      </section>

      <section class="g-card">
        <h2>Text fields</h2>
        <div class="g-grid">
          <${TextField} label="Name" placeholder="Your name" value=${name} onChange=${setName} hint="As shown to other people" />
          <${TextField} label="Room name" value="" error="A room needs a name." />
          <${SearchField} value=${q} onChange=${setQ} placeholder="Search files" />
          <${Select} label="Room" value=${room} onChange=${setRoom} options=${[{ value: 'study', label: 'Study' }, { value: 'workshop', label: 'Workshop' }, { value: 'library', label: 'Library' }]} />
          <${DateField} label="Date" value=${date} onChange=${setDate} />
          <${TimeField} label="Time" value=${time} onChange=${setTime} />
          <${NumberField} label="Copies" value=${count} onChange=${setCount} min=${1} max=${10} />
          <${TagInput} label="Tags" value=${tags} onChange=${setTags} />
        </div>
        <div style="margin-top: var(--st-space-3)"><${TextArea} label="Notes" value=${notes} onChange=${setNotes} placeholder="Write something" rows=${3} /></div>
        <div class="g-out">name=${JSON.stringify(name)} search=${JSON.stringify(q)} room=${room} date=${date} time=${time} copies=${String(count)} tags=${JSON.stringify(tags)}</div>
      </section>

      <section class="g-card">
        <h2>Choices</h2>
        <div class="g-row">
          <${Checkbox} label="Show hidden files" checked=${checked} onChange=${setChecked} />
          <${Checkbox} label="Some selected" checked=${mixed} indeterminate=${!mixed} onChange=${setMixed} />
          <${Checkbox} label="Disabled" disabled />
        </div>
        <div class="g-row"><${Switch} label="Lock after 5 minutes" checked=${sw} onChange=${setSw} /><${Switch} label="Disabled" disabled /></div>
        <${Slider} label="Volume" value=${vol} onChange=${setVol} format=${(v) => `${v}%`} />
        <div class="g-row" style="margin-top: var(--st-space-3)">
          <${Segmented} label="View" value=${view} onChange=${setView} options=${[{ value: 'list', label: 'List' }, { value: 'grid', label: 'Grid' }, { value: 'columns', label: 'Columns' }]} />
          <${Segmented} size="s" label="Size" value="m" options=${['s', 'm', 'l']} />
        </div>
        <div class="g-row"><span>Colour</span><${ColorSwatches} label="Event colour" value=${colour} onChange=${setColour} /></div>
        <div class="g-out">checked=${String(checked)} switch=${String(sw)} volume=${vol} view=${view} colour=${colour}</div>
      </section>

      <section class="g-card g-card--wide">
        <h2>Tabs, toolbar, split pane, sidebar and list</h2>
        <div class="g-app">
          <${Tabs} label="Sections" value=${tab} onChange=${setTab} tabs=${[{ id: 'files', label: 'Files', count: FILES.length }, { id: 'recent', label: 'Recent' }, { id: 'shared', label: 'Shared' }]} />
          <${Toolbar} label="File actions">
            <${Button} size="s" variant="primary" icon="plus" onClick=${() => log('New file')}>New<//>
            <${IconButton} size="s" icon="upload" label="Upload" onClick=${() => log('Upload')} />
            <${ToolbarSeparator} />
            <${MenuButton} size="s" variant="quiet" label="Sort" items=${[
              { label: 'Name', checked: true, onClick: () => log('Sort by name') },
              { label: 'Date modified', checked: false, onClick: () => log('Sort by date') },
              { label: 'Size', checked: false, onClick: () => log('Sort by size') },
              '-',
              { label: 'Show stars first', checked: stars, onClick: () => setStars(!stars) },
            ]} />
            <${ToolbarSpacer} />
            <${SearchField} value=${q} onChange=${setQ} placeholder="Filter" />
          <//>
          <div class="g-app-body">
            <${SplitPane} size=${190} min=${140} max=${360} onResize=${(s) => log(`Sidebar width ${s}px`)}>
              <${Sidebar} label="Places">
                <${SidebarHeading}>Places<//>
                <${SidebarItem} icon="folder" label="Documents" count=${12} active=${folder === 'documents'} onClick=${() => setFolder('documents')} />
                <${SidebarItem} icon="inbox" label="Inbox" count=${3} active=${folder === 'inbox'} onClick=${() => setFolder('inbox')} />
                <${SidebarItem} icon="star" label="Starred" active=${folder === 'starred'} onClick=${() => setFolder('starred')} />
                <${SidebarItem} icon="trash" label="Trash" active=${folder === 'trash'} onClick=${() => setFolder('trash')} />
              <//>
              ${tab !== 'files' || folder !== 'documents'
                ? html`<${EmptyState} icon="folder" title="Nothing here yet" text="Files you put in this place appear here." action=${{ label: 'Back to Documents', onClick: () => { setTab('files'); setFolder('documents'); } }} />`
                : html`<${ListView}
                    label="Files"
                    multi
                    items=${visible}
                    selection=${sel}
                    onSelectionChange=${(keys) => setSel(keys)}
                    onOpen=${(f) => log(`Opened ${f.name}`)}
                    onItemContextMenu=${(e, f) => showContextMenu(e, fileMenu(log, f.name))}
                    emptyText="No files match the filter."
                    renderItem=${(f) => html`<${Icon} name="file" /><span style="flex:1">${f.name}</span><span style="color:var(--st-ink-3);font-size:var(--st-text-s)">${formatBytes(f.size)} · ${formatRelative(f.modified)}</span>`}
                  />`}
            <//>
          </div>
        </div>
        <div class="g-out">selected ids=${JSON.stringify(sel)} · ${out}</div>
      </section>

      <section class="g-card">
        <h2>Menus</h2>
        <div class="g-row">
          <${MenuButton} label="File" items=${() => fileMenu(log, 'the file')} />
          <${MenuButton} variant="primary" icon="plus" label="New" items=${[
            { label: 'Note', shortcut: 'Ctrl+N', onClick: () => log('New note') },
            { label: 'Task', onClick: () => log('New task') },
            { label: 'Event', onClick: () => log('New event') },
          ]} />
        </div>
        <div class="g-ctx" tabindex="0" onContextMenu=${(e) => showContextMenu(e, fileMenu(log, 'the wall'))}>Right-click here (or press the Menu key)</div>
        <div class="g-out">${out}</div>
      </section>

      <section class="g-card">
        <h2>Dialogs</h2>
        <div class="g-row">
          <${Button} onClick=${async () => log(`confirm -> ${await confirm({ title: 'Close this room?', message: 'Its windows are saved and come back when you open the room again.', confirmLabel: 'Close room' })}`)}>Confirm<//>
          <${Button} variant="danger" onClick=${async () => log(`danger confirm -> ${await confirm({ title: 'Delete “Accounts 1492”?', message: 'The file moves to the Trash.', confirmLabel: 'Delete', danger: true })}`)}>Danger confirm<//>
          <${Button} onClick=${async () => {
            const v = await prompt({ title: 'New room', label: 'Room name', value: '', placeholder: 'e.g. Library', confirmLabel: 'Create', validate: (s) => (!s.trim() ? 'A room needs a name.' : s.trim().length < 3 ? 'Use at least 3 letters.' : null) });
            log(`prompt -> ${JSON.stringify(v)}`);
          }}>Prompt<//>
          <${Button} onClick=${async () => { await alert({ title: 'Saved', message: 'Your studiolo is stored on the server.' }); log('alert closed'); }}>Alert<//>
          <${Button} variant="primary" onClick=${() => setDialogOpen(true)}>Dialog component<//>
        </div>
        <div class="g-out">${out}</div>
        <${Dialog}
          open=${dialogOpen}
          title="Rename room"
          onClose=${() => { setDialogOpen(false); log('dialog cancelled'); }}
          footer=${html`<${Button} onClick=${() => { setDialogOpen(false); log('dialog cancelled'); }}>Cancel<//>
            <${Button} variant="primary" onClick=${() => { setDialogOpen(false); log(`dialog saved: ${dlgName}`); }}>Save<//>`}
        >
          <div style="display:grid;gap:var(--st-space-3)">
            <${TextField} label="Name" value=${dlgName} onChange=${setDlgName} data-autofocus="" />
            <${Checkbox} label="Keep its wall pattern" checked=${true} />
          </div>
        <//>
      </section>

      <section class="g-card">
        <h2>Toasts</h2>
        <div class="g-row">
          <${Button} onClick=${() => toast('Note saved.')}>Info<//>
          <${Button} onClick=${() => toast('Room “Workshop” created.', { kind: 'success' })}>Success<//>
          <${Button} onClick=${() => toast('Storage is almost full.', { kind: 'warning' })}>Warning<//>
          <${Button} onClick=${() => toast('Could not reach the server.', { kind: 'error', action: { label: 'Retry', onClick: () => log('Retry clicked') } })}>Error with action<//>
          <${Button} onClick=${() => { toast('First of three.'); toast('Second of three.', { kind: 'success' }); toast('Third of three.', { kind: 'warning', timeout: 0 }); }}>Stack three<//>
        </div>
      </section>

      <section class="g-card">
        <h2>Status and people</h2>
        <div class="g-row"><${Spinner} size="s" /><${Spinner} /><${Spinner} size="l" /><span style="flex:1"><${ProgressBar} value=${0.62} label="Upload" /></span></div>
        <div class="g-row"><span style="flex:1"><${ProgressBar} label="Working" /></span></div>
        <div class="g-row"><${Badge}>12<//><${Badge} kind="accent">New<//><${Badge} kind="ok">Done<//><${Badge} kind="warn">Due today<//><${Badge} kind="danger">Overdue<//><${Badge} kind="info">Shared<//></div>
        <div class="g-row" style="position: relative; padding: 6px 0"><span>Inline in a row: Federico's letters</span> <${Badge} inline kind="accent">3 new<//> <${Badge} inline>12<//></div>
        <div class="g-row">${['Ana Ferrara', 'Lorenzo de Medici', 'Isabella', 'Piero della Francesca', 'demo', 'Giulia Bianchi'].map((n) => html`<${Avatar} key=${n} name=${n} />`)}<${Avatar} name="Federico" size=${44} /></div>
        <div class="g-row">Search anything: <${Kbd}>Ctrl+K<//> · Close window: <${Kbd}>Ctrl+W<//> · <${Kbd}>Esc<//></div>
      </section>

      <${FileDialogsDemo} />
      <${PopoverDemo} />

      <section class="g-card">
        <h2>Empty state</h2>
        <${EmptyState} icon="inbox" title="No letters yet" text="Letters other people send you on this Studiolo arrive here." action=${{ label: 'Write a letter', icon: 'send', onClick: () => log('Write a letter') }} />
      </section>

      <section class="g-card">
        <h2>Format helpers (local time)</h2>
        <table class="g-table"><tbody>
          <tr><td>formatBytes(912)</td><td>${formatBytes(912)}</td></tr>
          <tr><td>formatBytes(734003)</td><td>${formatBytes(734003)}</td></tr>
          <tr><td>formatBytes(4718592)</td><td>${formatBytes(4718592)}</td></tr>
          <tr><td>formatDate(now)</td><td>${formatDate(new Date())}</td></tr>
          <tr><td>formatDate(now, long)</td><td>${formatDate(new Date(), { style: 'long' })}</td></tr>
          <tr><td>formatTime(now, 24 h)</td><td>${formatTime(new Date(), { hour24: true })}</td></tr>
          <tr><td>formatTime(now, 12 h)</td><td>${formatTime(new Date(), { hour24: false })}</td></tr>
          <tr><td>formatRelative(-30 s)</td><td>${formatRelative(Date.now() - 30000)}</td></tr>
          <tr><td>formatRelative(-5 min)</td><td>${formatRelative(Date.now() - 5 * 60000)}</td></tr>
          <tr><td>formatRelative(-3 h)</td><td>${formatRelative(Date.now() - 3 * 3600000)}</td></tr>
          <tr><td>formatRelative(-1 day)</td><td>${formatRelative(Date.now() - 86400000)}</td></tr>
          <tr><td>formatRelative(+10 min)</td><td>${formatRelative(Date.now() + 10 * 60000)}</td></tr>
          <tr><td>formatRelative(-40 days)</td><td>${formatRelative(Date.now() - 40 * 86400000)}</td></tr>
        </tbody></table>
      </section>
    </main>
  `;
}

render(html`<${Gallery} />`, document.getElementById('gallery'));
