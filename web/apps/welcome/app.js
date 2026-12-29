// Welcome: a first-run guide to Studiolo. The shell opens it once for every new account
// (remembered on the server in /api/data/shell/state/welcome); it is also in the App Cabinet.
import { html, useEffect, useState } from '/os/lib.js';
import { api } from '/os/api.js';
import { APPS } from '/os/apps.js';
import { Button } from '/ui/index.js';

const GUIDE = [
  {
    title: 'Rooms',
    text: 'Study, Workshop and Library along the top bar are rooms: separate desks for separate work. Click a tab or press Ctrl+Alt+1, 2, 3 to switch. Right-click a window’s title bar to send it to another room; the + button adds a room.',
  },
  {
    title: 'The shelf',
    text: 'Your apps sit on the shelf. Click one to open it or bring it forward. Right-click to pin or unpin it, and drag pinned apps to put them in your order. A small mark shows which apps have windows open.',
  },
  {
    title: 'Ctrl+K finds everything',
    text: 'Press Ctrl+K, or click Search in the top bar, to find any app, file, folder, note or task. Type something that is not there yet, like “Call Anna tomorrow 10am”, and press Enter to add it as a task, or pick New note.',
  },
  {
    title: 'Your desk',
    text: 'Files and folders you keep in the Desk folder appear on the wall of every room. Double-click one to open it.',
  },
  {
    title: 'Windows',
    text: 'Drag a title bar to the left or right edge for half the screen, or to the top to fill it. Ctrl+Alt+arrow keys do the same from the keyboard, and Alt+` moves between the windows of a room.',
  },
];

export default function Welcome({ win, os }) {
  const [health, setHealth] = useState(null);
  useEffect(() => {
    win.setTitle('Welcome');
    api.get('/api/health').then(setHealth).catch(() => setHealth(null));
  }, []);
  const apps = APPS.filter((a) => a.id !== 'welcome').sort((a, b) => (a.order ?? 500) - (b.order ?? 500) || a.name.localeCompare(b.name));
  return html`<div class="welcome">
    <header class="welcome-head">
      <img class="welcome-mark" src="/theme/icons/studiolo.svg" alt="" width="44" height="44" />
      <div>
        <h1>Welcome to Studiolo, ${os.user.displayName || os.user.username}</h1>
        <p class="welcome-lede">Studiolo is your own study in the browser: files, notes, tasks and workbooks, kept on this server and waiting for you on any computer you sign in from.</p>
      </div>
    </header>
    <hr />
    <div class="welcome-guide">
      ${GUIDE.map((g) => html`<section class="welcome-card" key=${g.title}><h2>${g.title}</h2><p>${g.text}</p></section>`)}
    </div>
    <h2 class="welcome-apps-title">Open an app</h2>
    ${apps.length
      ? html`<div class="welcome-apps">${apps.map((a) => html`<button type="button" key=${a.id} class="welcome-app" onClick=${() => os.openApp(a.id)}>
          <img src=${a.icon} alt="" width="32" height="32" onError=${(e) => { e.currentTarget.style.visibility = 'hidden'; }} />
          <span class="welcome-app-name">${a.name}</span><span class="welcome-app-sub">${a.subtitle || ''}</span>
        </button>`)}</div>`
      : html`<p class="welcome-muted">No other apps are installed yet.</p>`}
    <footer class="welcome-foot">
      <span>Ctrl+/ lists every keyboard shortcut. Ctrl+Alt+L locks the screen.</span>
      <${Button} variant="primary" onClick=${() => win.close()}>Start working<//>
    </footer>
    <p class="welcome-muted welcome-version">${health ? `Studiolo ${health.version}` : ''}</p>
  </div>`;
}
