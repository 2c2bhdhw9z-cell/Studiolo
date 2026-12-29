// Settings: appearance, account, date and time, notifications, storage and about. Everything is saved on the server;
// theme, accent, text size and motion apply in every tab through `settings.changed` (the shell's theme.js).
import { html, useEffect, useRef, useState } from '/os/lib.js';
import { Button, TextField, Switch, Segmented, ProgressBar, Icon, toast, formatBytes, formatTime, formatDate, formatRelative, cx } from '/ui/index.js';

const SECTIONS = [
  { id: 'appearance', label: 'Appearance', icon: 'palette' },
  { id: 'account', label: 'Account', icon: 'user' },
  { id: 'datetime', label: 'Date and time', icon: 'clock' },
  { id: 'notifications', label: 'Notifications', icon: 'bell' },
  { id: 'storage', label: 'Storage', icon: 'disk' },
  { id: 'about', label: 'About', icon: 'info' },
];
const ACCENTS = [
  { id: 'lapis', name: 'Lapis' },
  { id: 'vermilion', name: 'Vermilion' },
  { id: 'verdigris', name: 'Verdigris' },
  { id: 'ochre', name: 'Ochre' },
  { id: 'malachite', name: 'Malachite' },
  { id: 'murex', name: 'Murex' },
];
const SIZES = [
  { value: 0.9, label: 'Small' },
  { value: 1, label: 'Normal' },
  { value: 1.15, label: 'Large' },
  { value: 1.3, label: 'Larger' },
  { value: 1.5, label: 'Largest' },
];
export const EMBLEMS = ['star', 'sun', 'moon', 'quill', 'book', 'music', 'globe', 'palette', 'key', 'shield', 'dice', 'trophy'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const sectionOf = (id) => SECTIONS.find((s) => s.id === id) || null;

function useSettings(os) {
  const [s, setS] = useState(() => os.settings.get());
  useEffect(() => os.settings.on((all) => setS({ ...all })), []);
  const set = async (key, value) => {
    setS((cur) => ({ ...cur, [key]: value }));
    try {
      await os.settings.set(key, value);
    } catch (err) {
      toast(err.message || 'That setting could not be saved.', { kind: 'error' });
      setS(os.settings.get());
    }
  };
  return [s, set];
}

function Row({ title, hint, children, wide }) {
  return html`<div class=${cx('settings-row', wide && 'settings-row--wide')}>
    <div class="settings-row__text"><div class="settings-row__title">${title}</div>${hint && html`<div class="settings-row__hint">${hint}</div>`}</div>
    <div class="settings-row__control">${children}</div>
  </div>`;
}

// ---- Appearance
function Appearance({ s, set }) {
  const [walls, setWalls] = useState(null);
  useEffect(() => {
    fetch('/theme/walls/walls.json')
      .then((r) => (r.ok ? r.json() : []))
      .then(setWalls)
      .catch(() => setWalls([]));
  }, []);
  const accentKeys = (e) => {
    const i = ACCENTS.findIndex((a) => a.id === s.accent);
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = ACCENTS[(i + d + ACCENTS.length) % ACCENTS.length];
    set('accent', next.id);
    e.currentTarget.querySelector(`[data-id="${next.id}"]`)?.focus();
  };
  return html`<section class="settings-section" aria-labelledby="settings-h-appearance">
    <h2 id="settings-h-appearance">Appearance</h2>
    <${Row} title="Theme" hint="Auto uses Day from 07:00 to 19:00 and Lamplight in the evening.">
      <${Segmented} label="Theme" value=${s.theme} onChange=${(v) => set('theme', v)} options=${[{ value: 'day', label: 'Day' }, { value: 'lamplight', label: 'Lamplight' }, { value: 'auto', label: 'Auto' }]} />
    <//>
    <${Row} title="Accent" hint="The pigment that marks the current choice and the main button." wide>
      <div class="settings-accents" role="radiogroup" aria-label="Accent" onKeyDown=${accentKeys}>
        ${ACCENTS.map(
          (a) => html`<button
            type="button"
            role="radio"
            data-id=${a.id}
            aria-checked=${s.accent === a.id ? 'true' : 'false'}
            tabindex=${s.accent === a.id ? 0 : -1}
            class=${cx('settings-accent', s.accent === a.id && 'is-chosen')}
            onClick=${() => set('accent', a.id)}
          >
            <span class="settings-accent__chip" data-accent=${a.id}>Aa</span>
            <span class="settings-accent__name">${a.name}</span>
          </button>`
        )}
      </div>
    <//>
    <div class="settings-block">
      <div class="settings-row__title">Wall</div>
      <div class="settings-row__hint">The inlaid wood behind your windows.</div>
      ${walls === null
        ? html`<p class="settings-muted">Loading the walls…</p>`
        : !walls.length
          ? html`<p class="settings-muted">The list of walls could not be loaded.</p>`
          : html`<div class="settings-walls">
              ${walls.map(
                (w) => html`<button
                  type="button"
                  class=${cx('settings-wall', s.wall === w.id && 'is-chosen')}
                  aria-pressed=${s.wall === w.id ? 'true' : 'false'}
                  onClick=${() => set('wall', w.id)}
                >
                  <span class="settings-wall__preview st-wall" data-wall=${w.id}></span>
                  <span class="settings-wall__name">${w.name}${s.wall === w.id ? html` <${Icon} name="check" size=${14} />` : ''}</span>
                  <span class="settings-wall__desc">${w.description}</span>
                </button>`
              )}
            </div>`}
    </div>
    <${Row} title="Text size" hint="Makes the writing in every window larger or smaller.">
      <${Segmented} label="Text size" value=${SIZES.find((x) => Math.abs(x.value - s.textScale) < 0.01)?.value ?? 1} onChange=${(v) => set('textScale', v)} options=${SIZES} />
    <//>
    <p class="settings-sample" style=${{ fontSize: `calc(var(--st-text-m) * ${s.textScale || 1})` }}>A sample line: the lute lies on the desk beside the astrolabe.</p>
    <${Row} title="Reduce motion" hint="Windows and panels appear without movement.">
      <${Switch} aria-label="Reduce motion" checked=${!!s.reduceMotion} onChange=${(v) => set('reduceMotion', v)} />
    <//>
  </section>`;
}

// ---- Account
function EmblemTile({ avatar, name, size = 56 }) {
  const emblem = typeof avatar === 'string' && avatar.startsWith('emblem:') ? avatar.slice(7) : null;
  const letters = (name || '?').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return html`<span class="settings-emblem" style=${{ width: `${size}px`, height: `${size}px` }} aria-hidden="true">
    ${emblem && EMBLEMS.includes(emblem) ? html`<${Icon} name=${emblem} size=${Math.round(size * 0.5)} />` : html`<span class="settings-emblem__letters">${letters}</span>`}
  </span>`;
}

function describeUA(ua = '') {
  const b = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /curl/i.test(ua) ? 'curl' : ua ? 'A browser' : 'An unknown browser';
  const o = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  return o ? `${b} on ${o}` : b;
}

function Account({ os }) {
  const [user, setUser] = useState({ ...os.user });
  const [name, setName] = useState(os.user.displayName || '');
  const [nameErr, setNameErr] = useState(null);
  const [pw, setPw] = useState({ current: '', next: '', again: '' });
  const [pwErr, setPwErr] = useState({});
  const [pwDone, setPwDone] = useState(false);
  const [sessions, setSessions] = useState(null);
  const [sessErr, setSessErr] = useState(null);
  const nameRef = useRef();
  const savedName = useRef(os.user.displayName || '');

  // A change from elsewhere (another tab, or our own emblem save) updates the field only while it holds no unsaved typing.
  useEffect(
    () =>
      os.events.on('profile.changed', (u) => {
        if (!u) return;
        setUser((cur) => ({ ...cur, ...u }));
        const before = savedName.current;
        const next = u.displayName || '';
        savedName.current = next;
        setName((cur) => (cur === before ? next : cur));
      }),
    []
  );

  async function loadSessions() {
    try {
      const res = await os.api.get('/api/auth/sessions');
      setSessions(res.sessions || []);
      setSessErr(null);
    } catch (err) {
      setSessErr(err.message || 'The sessions could not be listed.');
    }
  }
  useEffect(() => {
    loadSessions();
  }, []);

  async function saveName(e) {
    e?.preventDefault();
    const v = name.trim();
    if (!v) return setNameErr('Your name cannot be empty.');
    try {
      const res = await os.api.patch('/api/auth/me', { displayName: v });
      setUser((cur) => ({ ...cur, ...res.user }));
      savedName.current = res.user.displayName;
      setName(res.user.displayName);
      setNameErr(null);
      toast('Your name is saved.', { kind: 'success' });
    } catch (err) {
      setNameErr(err.message || 'Your name could not be saved.');
    }
  }

  async function chooseEmblem(value) {
    try {
      const res = await os.api.patch('/api/auth/me', { avatar: value });
      setUser((cur) => ({ ...cur, ...res.user }));
    } catch (err) {
      toast(err.message || 'The emblem could not be saved.', { kind: 'error' });
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    setPwDone(false);
    const errs = {};
    if (!pw.current) errs.current = 'Type your current password.';
    if (pw.next.length < 6) errs.next = 'Passwords need at least 6 characters.';
    else if (pw.next !== pw.again) errs.again = 'The two new passwords do not match.';
    setPwErr(errs);
    if (Object.keys(errs).length) return;
    try {
      await os.api.post('/api/auth/password', { current: pw.current, next: pw.next });
      setPw({ current: '', next: '', again: '' });
      setPwDone(true);
      loadSessions();
    } catch (err) {
      if (err.status === 401) setPwErr({ current: err.message || 'Your current password is not right.' });
      else setPwErr({ next: err.message || 'The password could not be changed.' });
    }
  }

  async function signOut(sess) {
    try {
      await os.api.del(`/api/auth/sessions/${encodeURIComponent(sess.id)}`);
      toast(`${describeUA(sess.userAgent)} is signed out.`, { kind: 'success' });
    } catch (err) {
      toast(err.message || 'That session could not be signed out.', { kind: 'error' });
    }
    loadSessions();
  }

  const field = (key, label, autocomplete) => html`<${TextField}
    label=${label}
    type="password"
    value=${pw[key]}
    autocomplete=${autocomplete}
    error=${pwErr[key]}
    onChange=${(v) => {
      setPw((cur) => ({ ...cur, [key]: v }));
      setPwDone(false);
    }}
  />`;

  return html`<section class="settings-section" aria-labelledby="settings-h-account">
    <h2 id="settings-h-account">Account</h2>
    <div class="settings-profile">
      <${EmblemTile} avatar=${user.avatar} name=${user.displayName} size=${64} />
      <form class="settings-inline" onSubmit=${saveName}>
        <${TextField} label="Display name" value=${name} inputRef=${nameRef} error=${nameErr} hint=${`Signed in as ${user.username}`} onChange=${(v) => { setName(v); setNameErr(null); }} />
        <${Button} type="submit" disabled=${name.trim() === (user.displayName || '')}>Save name<//>
      </form>
    </div>
    <div class="settings-block">
      <div class="settings-row__title">Emblem</div>
      <div class="settings-row__hint">Shown with your name.</div>
      <div class="settings-emblems" role="radiogroup" aria-label="Emblem">
        <button type="button" role="radio" aria-checked=${!user.avatar ? 'true' : 'false'} class=${cx('settings-emblem-choice', !user.avatar && 'is-chosen')} title="Initials" aria-label="Initials" onClick=${() => chooseEmblem(null)}>
          <${EmblemTile} avatar=${null} name=${user.displayName} size=${40} />
        </button>
        ${EMBLEMS.map(
          (id) => html`<button
            type="button"
            role="radio"
            aria-checked=${user.avatar === `emblem:${id}` ? 'true' : 'false'}
            aria-label=${id[0].toUpperCase() + id.slice(1)}
            title=${id[0].toUpperCase() + id.slice(1)}
            class=${cx('settings-emblem-choice', user.avatar === `emblem:${id}` && 'is-chosen')}
            onClick=${() => chooseEmblem(`emblem:${id}`)}
          ><${EmblemTile} avatar=${`emblem:${id}`} size=${40} /></button>`
        )}
      </div>
    </div>
    <form class="settings-block settings-password" onSubmit=${changePassword} noValidate>
      <div class="settings-row__title">Change password</div>
      <div class="settings-row__hint">Every other place where you are signed in is signed out.</div>
      <div class="settings-password__fields">
        ${field('current', 'Current password', 'current-password')}
        ${field('next', 'New password', 'new-password')}
        ${field('again', 'New password again', 'new-password')}
      </div>
      <div class="settings-inline">
        <${Button} type="submit" variant="primary">Change password<//>
        ${pwDone && html`<span class="settings-ok" role="status">Password changed. Your other sessions are signed out.</span>`}
      </div>
    </form>
    <div class="settings-block">
      <div class="settings-row__title">Where you are signed in</div>
      ${sessErr
        ? html`<p class="settings-error" role="alert">${sessErr}</p>`
        : sessions === null
          ? html`<p class="settings-muted">Loading…</p>`
          : html`<ul class="settings-sessions">
              ${[...sessions].sort((a, b) => (b.current ? 1 : 0) - (a.current ? 1 : 0) || b.lastSeen - a.lastSeen).map(
                (x) => html`<li class="settings-session" key=${x.id}>
                  <${Icon} name="monitor" size=${20} />
                  <div class="settings-session__text">
                    <div class="settings-session__name">${describeUA(x.userAgent)} ${x.current && html`<span class="settings-tag">This browser</span>`}</div>
                    <div class="settings-row__hint">Signed in ${formatDate(x.createdAt)} · last active ${formatRelative(x.lastSeen)}</div>
                  </div>
                  ${!x.current && html`<${Button} size="s" onClick=${() => signOut(x)}>Sign out<//>`}
                </li>`
              )}
            </ul>`}
      <div><${Button} size="s" variant="quiet" icon="refresh" onClick=${loadSessions}>Refresh<//></div>
    </div>
  </section>`;
}

// ---- Date and time
function DateTime({ s, set }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const start = s.weekStart ?? 1;
  const week = Array.from({ length: 7 }, (_, i) => DAY_NAMES[(start + i) % 7].slice(0, 3));
  return html`<section class="settings-section" aria-labelledby="settings-h-datetime">
    <h2 id="settings-h-datetime">Date and time</h2>
    <${Row} title="24-hour clock" hint=${`Now: ${formatTime(now, { hour24: !!s.clock24 })}`}>
      <${Switch} aria-label="24-hour clock" checked=${!!s.clock24} onChange=${(v) => set('clock24', v)} />
    <//>
    <${Row} title="First day of the week" hint=${`Calendars start: ${week.join(' ')}`}>
      <${Segmented} label="First day of the week" value=${start} onChange=${(v) => set('weekStart', v)} options=${[{ value: 1, label: 'Monday' }, { value: 0, label: 'Sunday' }, { value: 6, label: 'Saturday' }]} />
    <//>
    <p class="settings-muted">Times are shown in your time zone, ${Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'}. Today is ${formatDate(now, { style: 'long' })}.</p>
  </section>`;
}

// ---- Notifications
function Notifications({ os, s, set }) {
  const [sent, setSent] = useState(false);
  async function test() {
    try {
      await os.notify({ title: 'A test notification', body: s.dnd ? 'Do not disturb is on, so this arrived quietly in the tray.' : 'This is how notifications look.', app: 'settings', action: { app: 'settings', args: { section: 'notifications' } } });
      setSent(true);
    } catch (err) {
      toast(err.message || 'The notification could not be sent.', { kind: 'error' });
    }
  }
  return html`<section class="settings-section" aria-labelledby="settings-h-notifications">
    <h2 id="settings-h-notifications">Notifications</h2>
    <${Row} title="Do not disturb" hint="Notifications still arrive in the tray, but no message pops up on the screen.">
      <${Switch} aria-label="Do not disturb" checked=${!!s.dnd} onChange=${(v) => { set('dnd', v); setSent(false); }} />
    <//>
    <p class="settings-state">${s.dnd ? html`<${Icon} name="bell-off" size=${16} /> Do not disturb is on: new notifications wait quietly in the tray.` : html`<${Icon} name="bell" size=${16} /> Notifications show a message for a few seconds and stay in the tray.`}</p>
    <div class="settings-inline">
      <${Button} icon="send" onClick=${test}>Send a test notification<//>
      ${sent && html`<span class="settings-muted" role="status">Sent${s.dnd ? ' quietly. Look in the tray.' : '.'}</span>`}
    </div>
  </section>`;
}

// ---- Storage
function Storage({ os }) {
  const [usage, setUsage] = useState(null);
  const [err, setErr] = useState(null);
  async function load() {
    try {
      setUsage(await os.api.get('/api/fs/usage'));
      setErr(null);
    } catch (e) {
      setErr(e.message || 'The space in use could not be read.');
    }
  }
  useEffect(() => {
    load();
    let t = 0;
    const off = os.events.on('fs.changed', () => {
      clearTimeout(t);
      t = setTimeout(load, 400);
    });
    return () => {
      off();
      clearTimeout(t);
    };
  }, []);
  const free = usage ? Math.max(0, usage.quota - usage.used) : 0;
  return html`<section class="settings-section" aria-labelledby="settings-h-storage">
    <h2 id="settings-h-storage">Storage</h2>
    ${err
      ? html`<p class="settings-error" role="alert">${err}</p>`
      : !usage
        ? html`<p class="settings-muted">Loading…</p>`
        : html`<div class="settings-block">
            <div class="settings-usage"><strong>${formatBytes(usage.used)}</strong> used of ${formatBytes(usage.quota)}</div>
            <${ProgressBar} value=${usage.used} max=${usage.quota || 1} label="Space used" />
            <dl class="settings-facts">
              <dt>Free</dt><dd>${formatBytes(free)}</dd>
              <dt>In the Trash</dt><dd>${formatBytes(usage.trash || 0)}</dd>
            </dl>
          </div>`}
    <div class="settings-inline">
      <${Button} icon="cabinet" onClick=${() => os.openApp('cabinet')}>Open Cabinet<//>
      <span class="settings-muted">Cabinet shows your files; emptying its Trash frees space.</span>
    </div>
  </section>`;
}

// ---- About
const CREDITS = [
  ['Preact', 'interface rendering', 'MIT'],
  ['htm', 'templates without a build step', 'Apache-2.0'],
  ['marked', 'Markdown rendering', 'MIT'],
  ['DOMPurify', 'cleaning rendered HTML', 'Apache-2.0 or MPL-2.0'],
  ['EB Garamond', 'display type', 'SIL OFL 1.1'],
  ['Alegreya Sans', 'interface type', 'SIL OFL 1.1'],
  ['IBM Plex Mono', 'monospace type', 'SIL OFL 1.1'],
];

function uptimeText(sec) {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (d) return `${d} d ${h} h ${m} min`;
  if (h) return `${h} h ${m} min`;
  if (m) return `${m} min ${s} s`;
  return `${s} s`;
}

function About({ os }) {
  const [health, setHealth] = useState(null);
  const [err, setErr] = useState(null);
  const [tick, setTick] = useState(0);
  const [creditsHtml, setCreditsHtml] = useState(null);
  const [guide, setGuide] = useState(false);
  const base = useRef(0);
  useEffect(() => {
    os.api
      .get('/api/health')
      .then((h) => {
        base.current = Date.now();
        setHealth(h);
      })
      .catch((e) => setErr(e.message || 'Studiolo did not answer.'));
    os.api
      .get('/api/apps')
      .then((r) => setGuide((r.apps || r || []).some?.((a) => a.id === 'vademecum')))
      .catch(() => setGuide(false));
    // Render CREDITS.md when the server serves it (as Markdown, not the page itself).
    fetch('/CREDITS.md', { credentials: 'same-origin' })
      .then(async (r) => {
        const type = r.headers.get('content-type') || '';
        if (!r.ok || type.includes('html')) return;
        const text = await r.text();
        if (!text.trim().startsWith('#')) return;
        const [{ Marked }, { default: createDOMPurify }] = await Promise.all([import('/vendor/marked.esm.js'), import('/vendor/purify.esm.js')]);
        const purify = createDOMPurify(window);
        setCreditsHtml(purify.sanitize(new Marked().parse(text)));
      })
      .catch(() => {});
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const up = health ? health.uptimeSeconds + Math.floor((Date.now() - base.current) / 1000) : 0;
  return html`<section class="settings-section" aria-labelledby="settings-h-about">
    <h2 id="settings-h-about">About</h2>
    <div class="settings-about">
      <img src="/theme/icons/studiolo.svg" alt="" width="52" height="52" />
      <div>
        <div class="settings-about__name">Studiolo</div>
        <div class="settings-muted">An operating system in the browser, after the inlaid studies of the Renaissance.</div>
      </div>
    </div>
    ${err
      ? html`<p class="settings-error" role="alert">${err}</p>`
      : html`<dl class="settings-facts" data-tick=${tick}>
          <dt>Version</dt><dd>${health ? health.version : '…'}</dd>
          <dt>Server running for</dt><dd>${health ? uptimeText(up) : '…'}</dd>
        </dl>`}
    ${guide && html`<div class="settings-inline"><${Button} icon="book" onClick=${() => os.openApp('vademecum')}>Open Vademecum, the guide<//></div>`}
    <div class="settings-block">
      <div class="settings-row__title">Credits</div>
      ${creditsHtml
        ? html`<div class="settings-credits" dangerouslySetInnerHTML=${{ __html: creditsHtml }}></div>`
        : html`<p class="settings-muted">Studiolo is written by its team. These outside building blocks are used, each under its own license:</p>
            <table class="settings-credit-table">
              <thead><tr><th>What</th><th>Used for</th><th>License</th></tr></thead>
              <tbody>${CREDITS.map(([a, b, c]) => html`<tr><td>${a}</td><td>${b}</td><td>${c}</td></tr>`)}</tbody>
            </table>`}
    </div>
  </section>`;
}

export default function Settings({ win, os, args }) {
  const [section, setSection] = useState(() => (sectionOf(args?.section) ? args.section : 'appearance'));
  const [s, set] = useSettings(os);
  const navRef = useRef();
  const mainRef = useRef();

  // `args: { section }` opens a section directly, also when the shell hands new args to this single window.
  useEffect(() => {
    if (sectionOf(args?.section)) setSection(args.section);
  }, [args]);
  useEffect(() => win.setTitle(`Settings — ${sectionOf(section).label}`), [section]);
  useEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [section]);

  function navKeys(e) {
    const items = [...navRef.current.querySelectorAll('button')];
    const i = items.indexOf(document.activeElement);
    if (i < 0) return;
    let j = -1;
    if (e.key === 'ArrowDown') j = (i + 1) % items.length;
    else if (e.key === 'ArrowUp') j = (i - 1 + items.length) % items.length;
    else if (e.key === 'Home') j = 0;
    else if (e.key === 'End') j = items.length - 1;
    if (j < 0) return;
    e.preventDefault();
    items[j].focus();
    setSection(SECTIONS[j].id);
  }

  const body =
    section === 'appearance' ? html`<${Appearance} s=${s} set=${set} />`
    : section === 'account' ? html`<${Account} os=${os} />`
    : section === 'datetime' ? html`<${DateTime} s=${s} set=${set} />`
    : section === 'notifications' ? html`<${Notifications} os=${os} s=${s} set=${set} />`
    : section === 'storage' ? html`<${Storage} os=${os} />`
    : html`<${About} os=${os} />`;

  return html`<div class="settings-app">
    <nav class="settings-nav" aria-label="Settings sections" ref=${navRef} onKeyDown=${navKeys}>
      ${SECTIONS.map(
        (x) => html`<button
          type="button"
          class=${cx('settings-nav__item', section === x.id && 'is-current')}
          aria-current=${section === x.id ? 'page' : undefined}
          tabindex=${section === x.id ? 0 : -1}
          onClick=${() => setSection(x.id)}
        ><${Icon} name=${x.icon} size=${16} /><span>${x.label}</span></button>`
      )}
    </nav>
    <main class="settings-main" ref=${mainRef}>${body}</main>
  </div>`;
}
