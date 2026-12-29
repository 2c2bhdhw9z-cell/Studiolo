// The lock card. The desktop is not in the page while this shows.
import { html, useEffect, useRef, useState } from '/os/lib.js';
import { api } from '/os/api.js';
import { settings } from '/os/sdk.js';
import { formatTime, fullDate, useNow } from '/os/shell/cornice.js';

export function LockScreen({ user, onUnlocked, onSignOut }) {
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef();
  const now = useNow(1000);
  useEffect(() => input.current?.focus(), []);
  async function submit(e) {
    e.preventDefault();
    if (!pw) {
      setError('Type your password to unlock.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await api.post('/api/auth/unlock', { password: pw });
      onUnlocked();
    } catch (err) {
      setBusy(false);
      setError(err.status === 401 ? 'That password is not right. Try again.' : err.message);
      setTimeout(() => input.current?.select(), 0);
    }
  }
  const h24 = settings.get('clock24') !== false;
  return html`<main class="st-lock" aria-label="Locked">
    <div class="st-lock-time">
      <div class="st-lock-clock">${formatTime(now, h24)}</div>
      <div class="st-lock-date">${fullDate(now)}</div>
    </div>
    <form class="st-lock-card" onSubmit=${submit}>
      <div class="st-avatar" aria-hidden="true">${(user.displayName || user.username || '?').slice(0, 1).toUpperCase()}</div>
      <div class="st-lock-name">${user.displayName}</div>
      <p class="st-lock-sub">Your studiolo is locked.</p>
      <input ref=${input} class="st-input" name="password" type="password" autocomplete="current-password" placeholder="Password" aria-label="Password"
        value=${pw} onInput=${(e) => setPw(e.target.value)} aria-invalid=${error ? 'true' : 'false'} aria-describedby="st-lock-error" />
      ${error ? html`<p id="st-lock-error" class="st-error" role="alert">${error}</p>` : null}
      <button type="submit" class="st-btn is-primary" disabled=${busy}>${busy ? 'Unlocking…' : 'Unlock'}</button>
      <button type="button" class="st-link" onClick=${onSignOut}>Sign out instead</button>
    </form>
  </main>`;
}
