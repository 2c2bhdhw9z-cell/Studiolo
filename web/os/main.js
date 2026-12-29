// Shell bootstrap: sign-in -> desktop, with a minimal window manager.
// The shell layer (os-frontend shell seat) grows this into the full desktop.
import { html, render, useEffect, useState, useCallback, useRef } from '/os/lib.js';
import { api, events } from '/os/api.js';
import { APPS, findApp, loadApps } from '/os/apps.js';

function SignIn({ onSignedIn }) {
  const [mode, setMode] = useState('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const path = mode === 'signin' ? '/api/auth/login' : '/api/auth/register';
      const { user } = await api.post(path, { username, password });
      onSignedIn(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return html`
    <div class="signin">
      <form class="signin-card" onSubmit=${submit}>
        <img class="signin-mark" src="/theme/icons/studiolo.svg" alt="" />
        <h1>Studiolo</h1>
        <p class="muted">${mode === 'signin' ? 'Sign in to your study.' : 'Create your own study.'}</p>
        <label>Username<input name="username" autocomplete="username" value=${username} onInput=${(e) => setUsername(e.target.value)} required /></label>
        <label>Password<input name="password" type="password" autocomplete=${mode === 'signin' ? 'current-password' : 'new-password'} value=${password} onInput=${(e) => setPassword(e.target.value)} required /></label>
        ${error && html`<p class="error" role="alert">${error}</p>`}
        <button class="primary" type="submit" disabled=${busy}>${mode === 'signin' ? 'Sign in' : 'Create account'}</button>
        <button type="button" class="link" onClick=${() => { setMode(mode === 'signin' ? 'register' : 'signin'); setError(''); }}>
          ${mode === 'signin' ? 'Create an account' : 'I already have an account'}
        </button>
        <p class="muted small">Demo account: demo / demo</p>
      </form>
    </div>
  `;
}

let nextWinId = 1;

function Desktop({ user, onSignOut }) {
  const [wins, setWins] = useState([]);
  const [focused, setFocused] = useState(null);
  const zTop = useRef(10);

  const open = useCallback((appId, args = {}) => {
    const app = findApp(appId);
    if (!app) return;
    setWins((ws) => {
      if (app.single) {
        const existing = ws.find((w) => w.appId === appId);
        if (existing) {
          setFocused(existing.id);
          return ws.map((w) => (w.id === existing.id ? { ...w, z: ++zTop.current } : w));
        }
      }
      const id = nextWinId++;
      setFocused(id);
      const offset = (ws.length % 6) * 28;
      return [...ws, { id, appId, args, title: app.name, x: 120 + offset, y: 80 + offset, w: app.size?.w || 640, h: app.size?.h || 460, z: ++zTop.current }];
    });
  }, []);

  const close = (id) => setWins((ws) => ws.filter((w) => w.id !== id));
  const focus = (id) => {
    setFocused(id);
    setWins((ws) => ws.map((w) => (w.id === id ? { ...w, z: ++zTop.current } : w)));
  };
  const move = (id, x, y) => setWins((ws) => ws.map((w) => (w.id === id ? { ...w, x, y } : w)));

  const os = { user, openApp: open };

  return html`
    <div class="desktop">
      <header class="topbar">
        <span class="brand">Studiolo</span>
        <nav class="apps">
          ${APPS.map((a) => html`<button class="app-button" onClick=${() => open(a.id)} title=${a.subtitle}><img src=${a.icon} alt="" />${a.name}</button>`)}
        </nav>
        <span class="user">${user.displayName}</span>
        <button onClick=${onSignOut}>Sign out</button>
      </header>
      ${wins.map((w) => html`<${Win} key=${w.id} w=${w} os=${os} focused=${focused === w.id} onClose=${() => close(w.id)} onFocus=${() => focus(w.id)} onMove=${move} />`)}
    </div>
  `;
}

function Win({ w, os, focused, onClose, onFocus, onMove }) {
  const [App, setApp] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    findApp(w.appId).load().then((m) => setApp(() => m.default)).catch((err) => setError(`This app could not start: ${err.message}`));
  }, [w.appId]);

  function startDrag(e) {
    if (e.button !== 0) return;
    onFocus();
    const sx = e.clientX - w.x;
    const sy = e.clientY - w.y;
    const moveFn = (ev) => onMove(w.id, Math.max(0, ev.clientX - sx), Math.max(0, ev.clientY - sy));
    const up = () => {
      window.removeEventListener('pointermove', moveFn);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', moveFn);
    window.addEventListener('pointerup', up);
  }

  return html`
    <section class=${`window ${focused ? 'focused' : ''}`} style=${`left:${w.x}px;top:${w.y}px;width:${w.w}px;height:${w.h}px;z-index:${w.z}`} onPointerDown=${onFocus} role="dialog" aria-label=${w.title}>
      <div class="titlebar" onPointerDown=${startDrag}>
        <span class="title">${w.title}</span>
        <button class="close" aria-label="Close" onPointerDown=${(e) => e.stopPropagation()} onClick=${onClose}>×</button>
      </div>
      <div class="window-body">
        ${error ? html`<p class="error">${error}</p>` : App ? html`<${App} win=${w} os=${os} args=${w.args} />` : html`<p class="muted">Opening…</p>`}
      </div>
    </section>
  `;
}

function Root() {
  const [state, setState] = useState({ phase: 'loading', user: null });

  useEffect(() => {
    Promise.all([api.get('/api/auth/me'), loadApps()]).then(([{ user }]) => setState({ phase: user ? 'desktop' : 'signin', user })).catch(() => setState({ phase: 'signin', user: null }));
    return events.on('signed-out', () => setState({ phase: 'signin', user: null }));
  }, []);

  useEffect(() => {
    if (state.phase === 'desktop') events.connect();
    else events.disconnect();
  }, [state.phase]);

  async function signOut() {
    await api.post('/api/auth/logout').catch(() => {});
    setState({ phase: 'signin', user: null });
  }

  if (state.phase === 'loading') return html`<div class="boot">Studiolo</div>`;
  if (state.phase === 'signin') return html`<${SignIn} onSignedIn=${(user) => setState({ phase: 'desktop', user })} />`;
  return html`<${Desktop} user=${state.user} onSignOut=${signOut} />`;
}

render(html`<${Root} />`, document.getElementById('root'));
