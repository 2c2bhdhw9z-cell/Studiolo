// Shell bootstrap: sign-in -> desktop <-> lock card. The desktop lives in /os/shell/.
import { html, render, useEffect, useState } from '/os/lib.js';
import { api, events } from '/os/api.js';
import { loadApps } from '/os/apps.js';
import { Desktop } from '/os/shell/desktop.js';
import { LockScreen } from '/os/shell/lock.js';
import { saveLayout } from '/os/shell/store.js';
import { resetSettings } from '/os/sdk.js';
import { applyTheme } from '/os/shell/theme.js';

function SignIn({ onSignedIn, notice }) {
  const [mode, setMode] = useState('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(notice || '');
  const [busy, setBusy] = useState(false);
  // Nobody is known yet, so the sign-in page is in Day (LOOK.md); the desktop applies the person's theme.
  useEffect(() => applyTheme({ theme: 'day' }), []);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const path = mode === 'signin' ? '/api/auth/login' : '/api/auth/register';
      const { user } = await api.post(path, { username, password });
      await loadApps().catch(() => {});
      onSignedIn(user);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return html`<main class="st-signin st-wall" data-wall="certosina">
    <form class="st-signin-card" onSubmit=${submit}>
      <img class="st-signin-mark" src="/theme/icons/studiolo.svg" alt="" width="52" height="52" />
      <h1>Studiolo</h1>
      <p class="st-muted">${mode === 'signin' ? 'Sign in to your study.' : 'Create your own study.'}</p>
      <label class="st-field">Username<input class="st-input" name="username" autocomplete="username" value=${username} onInput=${(e) => setUsername(e.target.value)} required /></label>
      <label class="st-field">Password<input class="st-input" name="password" type="password" autocomplete=${mode === 'signin' ? 'current-password' : 'new-password'} value=${password} onInput=${(e) => setPassword(e.target.value)} required /></label>
      ${error ? html`<p class="st-error" role="alert">${error}</p>` : null}
      <button class="st-btn is-primary" type="submit" disabled=${busy}>${mode === 'signin' ? 'Sign in' : 'Create account'}</button>
      <button type="button" class="st-link" onClick=${() => { setMode(mode === 'signin' ? 'register' : 'signin'); setError(''); }}>
        ${mode === 'signin' ? 'Create an account' : 'I already have an account'}
      </button>
      <p class="st-muted st-small">Demo account: demo / demo</p>
    </form>
  </main>`;
}

function Root() {
  const [st, setSt] = useState({ phase: 'loading', user: null, notice: '' });

  useEffect(() => {
    applyTheme({});
    Promise.all([api.get('/api/auth/me'), loadApps()])
      .then(([me]) => setSt(me.user ? { phase: me.locked ? 'locked' : 'desktop', user: me.user } : { phase: 'signin', user: null }))
      .catch((err) => setSt({ phase: 'signin', user: null, notice: err.message }));
    const offOut = events.on('signed-out', () => {
      events.disconnect();
      resetSettings();
      applyTheme({});
      setSt((s) => (s.phase === 'signin' ? s : { phase: 'signin', user: null, notice: 'You were signed out.' }));
    });
    const offLock = events.on('locked', () => setSt((s) => (s.user && s.phase === 'desktop' ? { ...s, phase: 'locked' } : s)));
    // Another tab of this session may have locked, unlocked or signed out: check when this tab comes back.
    const recheck = () => {
      if (document.visibilityState !== 'visible') return;
      api.get('/api/auth/me').then((me) => setSt((s) => {
        if (s.phase === 'loading' || s.phase === 'signin') return s;
        if (!me.user) return { phase: 'signin', user: null, notice: 'You were signed out.' };
        if (me.locked && s.phase === 'desktop') return { ...s, phase: 'locked' };
        if (!me.locked && s.phase === 'locked') return { ...s, phase: 'desktop' };
        return s;
      })).catch(() => {});
    };
    document.addEventListener('visibilitychange', recheck);
    window.addEventListener('focus', recheck);
    return () => {
      offOut();
      offLock();
      document.removeEventListener('visibilitychange', recheck);
      window.removeEventListener('focus', recheck);
    };
  }, []);

  useEffect(() => {
    if (st.phase === 'desktop') events.connect();
    else events.disconnect();
  }, [st.phase]);

  async function lock() {
    await saveLayout().catch(() => {});
    await api.post('/api/auth/lock').catch(() => {});
    setSt((s) => (s.user ? { ...s, phase: 'locked' } : s));
  }

  function signOut() {
    events.disconnect();
    const pending = saveLayout().catch(() => {});
    setSt({ phase: 'signin', user: null });
    resetSettings();
    applyTheme({});
    pending.then(() => api.post('/api/auth/logout')).catch(() => {});
  }

  if (st.phase === 'loading') return html`<div class="st-boot">Studiolo</div>`;
  if (st.phase === 'signin') return html`<${SignIn} notice=${st.notice} onSignedIn=${(user) => setSt({ phase: 'desktop', user })} />`;
  if (st.phase === 'locked') return html`<${LockScreen} user=${st.user} onUnlocked=${() => setSt((s) => ({ ...s, phase: 'desktop' }))} onSignOut=${signOut} />`;
  return html`<${Desktop} user=${st.user} onLock=${lock} onSignOut=${signOut} />`;
}

render(html`<${Root} />`, document.getElementById('root'));
