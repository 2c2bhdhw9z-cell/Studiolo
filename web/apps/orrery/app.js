// Orrery: the system monitor. Live server numbers, 30-minute history charts, every open window,
// the installed apps and your signed-in sessions. Real numbers only, from /api/stats, /api/stats/history,
// /api/fs/usage, /api/presence, /api/apps and /api/auth/sessions.
import { html, useEffect, useRef, useState } from '/os/lib.js';
import { Button, EmptyState, ProgressBar, Switch, Tabs, confirm, formatBytes, formatDate, formatRelative, formatTime, toast } from '/ui/index.js';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'history', label: 'History' },
  { id: 'windows', label: 'Windows' },
  { id: 'apps', label: 'Apps' },
  { id: 'sessions', label: 'Sessions' },
];
const CATEGORIES = [
  { id: 'work', label: 'Work' },
  { id: 'create', label: 'Create' },
  { id: 'connect', label: 'Connect' },
  { id: 'play', label: 'Play' },
  { id: 'system', label: 'System' },
];
const OVERVIEW_MS = 5000;
const HISTORY_MS = 10000;

// ---- helpers
export function duration(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d} d ${h} h`;
  if (h) return `${h} h ${m} min`;
  if (m) return `${m} min ${s % 60} s`;
  return `${s % 60} s`;
}

export function describeAgent(ua = '') {
  const browser = /Edg\//.test(ua) ? 'Edge'
    : /OPR\//.test(ua) ? 'Opera'
    : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome'
    : /Safari\//.test(ua) ? 'Safari'
    : /^curl\//.test(ua) ? 'curl'
    : ua ? 'A browser' : 'An unknown browser';
  const system = /Windows/.test(ua) ? 'Windows'
    : /Android/.test(ua) ? 'Android'
    : /iPhone|iPad/.test(ua) ? 'iOS'
    : /Mac OS X|Macintosh/.test(ua) ? 'macOS'
    : /CrOS/.test(ua) ? 'ChromeOS'
    : /Linux/.test(ua) ? 'Linux' : '';
  return system ? `${browser} on ${system}` : browser;
}

const pct = (n) => (n == null || !Number.isFinite(n) ? '—' : `${Math.round(n * 10) / 10}%`);
const load = (n) => (n == null || !Number.isFinite(n) ? '—' : n.toFixed(2));

function niceMax(v) {
  if (!(v > 0)) return 1;
  const e = 10 ** Math.floor(Math.log10(v));
  const f = v / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e;
}

/** Run load() now and then every ms while active; stops on unmount. */
function usePoll(loadFn, ms, active) {
  const fn = useRef(loadFn);
  fn.current = loadFn;
  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    let timer = null;
    const tick = async () => {
      try {
        await fn.current();
      } finally {
        if (alive) timer = setTimeout(tick, ms);
      }
    };
    tick();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [active, ms]);
}

function Row({ label, children }) {
  return html`<div class="orrery-row"><dt>${label}</dt><dd>${children}</dd></div>`;
}

function Plate({ title, children }) {
  return html`<section class="orrery-plate"><h3 class="orrery-plate__title">${title}</h3><dl>${children}</dl></section>`;
}

// ---- Overview
function Overview({ os, paused, hour24 }) {
  const [state, setState] = useState({ stats: null, usage: null, presence: null, at: 0, error: '' });

  usePoll(async () => {
    try {
      const [stats, usage, presence] = await Promise.all([
        os.api.get('/api/stats'),
        os.api.get('/api/fs/usage'),
        os.api.get('/api/presence'),
      ]);
      setState({ stats, usage, presence, at: Date.now(), error: '' });
    } catch (err) {
      if (err?.status === 423) return; // the screen is locked: skip this tick
      setState((s) => ({ ...s, error: 'Could not reach the server. Trying again in 5 seconds.' }));
    }
  }, OVERVIEW_MS, !paused);

  const { stats, usage, presence, at, error } = state;
  if (!stats) {
    return error
      ? html`<p class="orrery-error" role="alert">${error}</p>`
      : html`<p class="orrery-muted">Reading the system…</p>`;
  }
  const sys = stats.memory.system;
  const proc = stats.memory.process;
  const quota = usage?.quota || 0;
  const used = usage?.used ?? stats.storage.totalBytes;
  const people = presence?.users || [];
  return html`<div class="orrery-overview">
    <p class="orrery-status" aria-live="off">
      ${paused ? html`<strong>Paused.</strong> The numbers below are from ${formatTime(at, { seconds: true, hour24 })}.` : html`Updated ${formatTime(at, { seconds: true, hour24 })} · refreshes every 5 seconds`}
    </p>
    ${error && html`<p class="orrery-error" role="alert">${error}</p>`}
    <div class="orrery-plates">
      <${Plate} title="Server">
        <${Row} label="Up for">${duration(stats.server.uptimeSeconds)}<//>
        <${Row} label="Started">${formatDate(stats.server.startedAt, { style: 'medium' })} ${formatTime(stats.server.startedAt, { hour24 })}<//>
        <${Row} label="Studiolo">${stats.server.version ? `version ${stats.server.version}` : '—'}<//>
        <${Row} label="Node">${stats.server.node}<//>
        <${Row} label="Platform">${stats.server.platform} ${stats.server.arch}<//>
        ${stats.server.osRelease && html`<${Row} label="Kernel"><span class="orrery-muted orrery-small">${stats.server.osRelease}</span><//>`}
      <//>
      <${Plate} title="Processor">
        <${Row} label="CPUs">${stats.cpu.count}${stats.cpu.model ? html` <span class="orrery-muted">${stats.cpu.model}</span>` : ''}<//>
        <${Row} label="Load">${load(stats.cpu.loadAverage[0])} · ${load(stats.cpu.loadAverage[1])} · ${load(stats.cpu.loadAverage[2])} <span class="orrery-muted">(1, 5, 15 min)</span><//>
        <${Row} label="CPU in use">${pct(stats.cpu.systemPercent)} <span class="orrery-muted">system</span> · ${pct(stats.cpu.processPercent)} <span class="orrery-muted">Studiolo</span><//>
      <//>
      <${Plate} title="Memory">
        <${Row} label="Server">${formatBytes(sys.used)} of ${formatBytes(sys.total)}<//>
        <div class="orrery-bar"><${ProgressBar} value=${sys.total ? sys.used / sys.total : 0} label="Server memory in use" /></div>
        <${Row} label="Studiolo process">${formatBytes(proc.rss)} <span class="orrery-muted">resident</span><//>
        <${Row} label="Heap">${formatBytes(proc.heapUsed)} of ${formatBytes(proc.heapTotal)}<//>
      <//>
      <${Plate} title="People">
        <${Row} label="Accounts">${stats.users.total}<//>
        <${Row} label="Sessions">${stats.users.sessions} signed in<//>
        <${Row} label="Online now">${people.length || stats.users.online}<//>
        <div class="orrery-people">${people.length
          ? people.map((p) => html`<span class="orrery-person">${p.displayName}</span>`)
          : html`<span class="orrery-muted">Nobody else is online.</span>`}</div>
      <//>
      <${Plate} title="Your storage">
        <${Row} label="Used">${formatBytes(used)}${quota ? ` of ${formatBytes(quota)}` : ''}<//>
        ${quota ? html`<div class="orrery-bar"><${ProgressBar} value=${Math.min(1, used / quota)} label="Your storage in use" /></div>` : ''}
        <${Row} label="Free">${quota ? formatBytes(Math.max(0, quota - used)) : 'No limit'}<//>
        <${Row} label="Files">${stats.storage.files} files in ${stats.storage.folders} folders<//>
        <${Row} label="Trash">${formatBytes(usage?.trash ?? stats.storage.trashBytes)}<//>
      <//>
    </div>
  </div>`;
}

// ---- History
function Chart({ title, samples, series, format, max, hour24 }) {
  const W = 600;
  const H = 120;
  const values = samples.flatMap((p) => series.map((s) => s.get(p)).filter(Number.isFinite));
  const top = max || niceMax(Math.max(...values, 0) * 1.15);
  const t0 = samples[0].t;
  const t1 = samples[samples.length - 1].t;
  const x = (t) => ((t - t0) / Math.max(1, t1 - t0)) * W;
  const y = (v) => H - (Math.max(0, Math.min(v, top)) / top) * H;
  const last = samples[samples.length - 1];
  const summary = `${title}: now ${series.map((s) => `${s.label} ${format(s.get(last))}`).join(', ')}; scale up to ${format(top)}.`;
  return html`<figure class="orrery-chart">
    <figcaption class="orrery-chart__head">
      <span class="orrery-chart__title">${title}</span>
      <span class="orrery-chart__legend">
        ${series.map((s) => html`<span class="orrery-key"><i class=${`orrery-swatch ${s.cls}`}></i>${s.label} <strong>${format(s.get(last))}</strong></span>`)}
      </span>
    </figcaption>
    <div class="orrery-chart__body">
      <div class="orrery-chart__axis"><span>${format(top)}</span><span>${format(top / 2)}</span><span>0</span></div>
      <svg class="orrery-chart__svg" viewBox=${`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label=${summary}>
        <title>${summary}</title>
        ${[0, 0.5, 1].map((f) => html`<line class="orrery-grid" x1="0" x2=${W} y1=${H * f} y2=${H * f} vector-effect="non-scaling-stroke" />`)}
        ${series.map((s) => html`<path class=${`orrery-line ${s.cls}`} fill="none" vector-effect="non-scaling-stroke"
          d=${samples.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(s.get(p) || 0).toFixed(1)}`).join(' ')} />`)}
      </svg>
    </div>
    <div class="orrery-chart__time"><span>${formatTime(t0, { hour24 })}</span><span>${formatTime(t1, { hour24 })}</span></div>
  </figure>`;
}

function History({ os, paused, hour24 }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  usePoll(async () => {
    try {
      setData(await os.api.get('/api/stats/history'));
      setError('');
    } catch (err) {
      if (err?.status !== 423) setError('Could not load the history. Trying again in 10 seconds.');
    }
  }, HISTORY_MS, !paused);

  if (!data) return error ? html`<p class="orrery-error" role="alert">${error}</p>` : html`<p class="orrery-muted">Loading the history…</p>`;
  const samples = (data.samples || []).filter((p) => Number.isFinite(p.t));
  if (samples.length < 2) {
    return html`<${EmptyState} icon="clock" title="History builds up while the server runs"
      text="One sample is taken every 10 seconds, so the charts appear about 20 seconds after the server starts." />`;
  }
  const minutes = Math.round((samples[samples.length - 1].t - samples[0].t) / 60000);
  const sysTotal = samples[samples.length - 1].systemTotal;
  return html`<div class="orrery-history">
    <p class="orrery-status">
      ${samples.length} samples, one every ${data.intervalSeconds || 10} seconds, covering ${minutes < 1 ? 'less than a minute' : `${minutes} min`} (at most the last 30 minutes).
      ${paused ? html` <strong>Paused.</strong>` : ''}
    </p>
    ${error && html`<p class="orrery-error" role="alert">${error}</p>`}
    <div class="orrery-charts">
      <${Chart} title="Server memory" samples=${samples} hour24=${hour24} format=${formatBytes} max=${sysTotal}
        series=${[{ label: 'In use', cls: 'is-a', get: (p) => p.systemUsed }]} />
      <${Chart} title="Studiolo process memory" samples=${samples} hour24=${hour24} format=${formatBytes}
        series=${[{ label: 'Resident', cls: 'is-a', get: (p) => p.rss }, { label: 'Heap', cls: 'is-b', get: (p) => p.heapUsed }]} />
      <${Chart} title="Load average" samples=${samples} hour24=${hour24} format=${(v) => (Number.isFinite(v) ? v.toFixed(2) : '—')}
        series=${[{ label: '1 min', cls: 'is-a', get: (p) => p.load1 }, { label: '15 min', cls: 'is-b', get: (p) => p.load15 }]} />
      <${Chart} title="People online" samples=${samples} hour24=${hour24}
        max=${Math.max(4, 2 * Math.ceil((Math.max(0, ...samples.map((p) => p.online || 0)) + 1) / 2))}
        format=${(v) => (Number.isFinite(v) ? String(Math.round(v)) : '—')}
        series=${[{ label: 'Online', cls: 'is-a', get: (p) => p.online }]} />
    </div>
  </div>`;
}

// ---- Windows
function Windows({ os, win }) {
  const [wins, setWins] = useState(() => os.windows.list());
  useEffect(() => os.windows.on(setWins), []);
  const str = (v) => String(v ?? '');
  const sorted = [...wins].sort((a, b) => str(a.roomName).localeCompare(str(b.roomName)) || str(a.appName).localeCompare(str(b.appName)) || str(a.title).localeCompare(str(b.title)));
  const rooms = new Set(wins.map((w) => w.room)).size;

  async function close(w) {
    const closed = await os.windows.close(w.id);
    if (closed) toast(`Closed ${w.title}.`);
    else toast(`${w.appName} has unsaved changes; it is asking whether to close.`, { kind: 'warning' });
  }

  if (!wins.length) return html`<${EmptyState} icon="window" title="No windows are open" text="Open an app from the shelf or the App Cabinet." />`;
  return html`<div class="orrery-windows">
    <p class="orrery-status">${wins.length} ${wins.length === 1 ? 'window' : 'windows'} open in ${rooms} ${rooms === 1 ? 'room' : 'rooms'}.</p>
    <table class="orrery-table">
      <thead><tr><th>App</th><th>Title</th><th>Room</th><th>State</th><th><span class="orrery-sr">Actions</span></th></tr></thead>
      <tbody>
        ${sorted.map((w) => {
          const self = w.id === win.id;
          const state = [self && 'This window', w.focused && !self && 'Focused', w.minimized && 'Minimized', w.dirty && 'Unsaved changes'].filter(Boolean).join(', ') || 'Open';
          return html`<tr key=${w.id}>
            <td><span class="orrery-app"><img src=${`/theme/icons/apps/${w.appId}.svg`} alt="" width="16" height="16" />${w.appName}</span></td>
            <td class="orrery-title-cell">${w.title}</td>
            <td>${w.roomName}</td>
            <td class="orrery-muted">${state}</td>
            <td class="orrery-actions">
              <${Button} size="s" onClick=${() => os.windows.focus(w.id)} aria-label=${`Focus ${w.title}`}>Focus<//>
              <${Button} size="s" onClick=${() => close(w)} aria-label=${`Close ${w.title}`}>Close<//>
            </td>
          </tr>`;
        })}
      </tbody>
    </table>
  </div>`;
}

// ---- Apps
function Apps({ os }) {
  const [apps, setApps] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    os.api.get('/api/apps').then((r) => setApps(r.apps || []), () => setError('Could not load the list of apps.'));
  }, []);
  if (error) return html`<p class="orrery-error" role="alert">${error}</p>`;
  if (!apps) return html`<p class="orrery-muted">Loading the apps…</p>`;
  const rank = (c) => {
    const i = CATEGORIES.findIndex((x) => x.id === c);
    return i < 0 ? CATEGORIES.length : i;
  };
  const sorted = [...apps].sort((a, b) => rank(a.category) - rank(b.category) || (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name));
  return html`<div class="orrery-apps">
    <p class="orrery-status">${apps.length} apps installed.</p>
    <table class="orrery-table">
      <thead><tr><th>App</th><th>Category</th><th>Opens</th><th><span class="orrery-sr">Actions</span></th></tr></thead>
      <tbody>
        ${sorted.map((a) => html`<tr key=${a.id}>
          <td><span class="orrery-app"><img src=${a.icon || `/theme/icons/apps/${a.id}.svg`} alt="" width="20" height="20" />
            <span><span class="orrery-app__name">${a.name}</span> <span class="orrery-muted">${a.subtitle || ''}</span></span></span></td>
          <td>${CATEGORIES.find((c) => c.id === a.category)?.label || a.category || '—'}</td>
          <td class="orrery-mono">${(a.fileTypes || []).length ? a.fileTypes.join(' ') : html`<span class="orrery-muted">—</span>`}</td>
          <td class="orrery-actions"><${Button} size="s" onClick=${() => os.openApp(a.id)} aria-label=${`Open ${a.name}`}>Open<//></td>
        </tr>`)}
      </tbody>
    </table>
  </div>`;
}

// ---- Sessions
function Sessions({ os, hour24 }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function reload() {
    try {
      const r = await os.api.get('/api/auth/sessions');
      setList(r.sessions || []);
      setError('');
    } catch (err) {
      setError(err?.message || 'Could not load your sessions.');
    }
  }
  useEffect(() => {
    reload();
  }, []);

  async function signOut(s) {
    const ok = await confirm({
      title: 'Sign out this session?',
      message: `${describeAgent(s.userAgent)}, last active ${formatRelative(s.lastSeen)}, will have to sign in again.`,
      confirmLabel: 'Sign out',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await os.api.del(`/api/auth/sessions/${encodeURIComponent(s.id)}`);
      toast('Signed out.', { kind: 'success' });
    } catch (err) {
      toast(err?.status === 404 ? 'That session had already ended.' : err?.message || 'Could not sign out that session.', { kind: 'error' });
    }
    setBusy(false);
    reload();
  }

  async function signOutOthers(others) {
    const ok = await confirm({
      title: `Sign out ${others.length} other ${others.length === 1 ? 'session' : 'sessions'}?`,
      message: 'Every other browser signed in to your account will have to sign in again. This browser stays signed in.',
      confirmLabel: 'Sign out others',
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    let failed = 0;
    for (const s of others) {
      try {
        await os.api.del(`/api/auth/sessions/${encodeURIComponent(s.id)}`);
      } catch (err) {
        if (err?.status !== 404) failed++;
      }
    }
    setBusy(false);
    toast(failed ? `Could not sign out ${failed} of them.` : 'Signed out every other session.', { kind: failed ? 'error' : 'success' });
    reload();
  }

  if (!list) return error ? html`<p class="orrery-error" role="alert">${error}</p>` : html`<p class="orrery-muted">Loading your sessions…</p>`;
  const sorted = [...list].sort((a, b) => (b.current ? 1 : 0) - (a.current ? 1 : 0) || String(b.lastSeen).localeCompare(String(a.lastSeen)));
  const others = list.filter((s) => !s.current);
  const when = (t) => `${formatDate(t, { style: 'medium' })} ${formatTime(t, { hour24 })}`;
  return html`<div class="orrery-sessions">
    <div class="orrery-status orrery-status--bar">
      <span>${list.length} ${list.length === 1 ? 'session is' : 'sessions are'} signed in to your account.</span>
      <span class="orrery-actions">
        <${Button} size="s" onClick=${reload} disabled=${busy}>Refresh<//>
        ${others.length > 1 && html`<${Button} size="s" variant="danger" onClick=${() => signOutOthers(others)} disabled=${busy}>Sign out all others<//>`}
      </span>
    </div>
    ${error && html`<p class="orrery-error" role="alert">${error}</p>`}
    <table class="orrery-table">
      <thead><tr><th>Browser</th><th>Signed in</th><th>Last active</th><th><span class="orrery-sr">Actions</span></th></tr></thead>
      <tbody>
        ${sorted.map((s) => html`<tr key=${s.id}>
          <td><span class="orrery-app__name">${describeAgent(s.userAgent)}</span>${s.current ? html` <span class="orrery-here">This browser</span>` : ''}
            <div class="orrery-muted orrery-ua" title=${s.userAgent || ''}>${s.userAgent || 'No browser name was sent.'}</div></td>
          <td>${s.createdAt ? when(s.createdAt) : '—'}</td>
          <td>${s.current ? 'Now' : s.lastSeen ? formatRelative(s.lastSeen) : '—'}</td>
          <td class="orrery-actions">${s.current ? '' : html`<${Button} size="s" onClick=${() => signOut(s)} disabled=${busy} aria-label=${`Sign out ${describeAgent(s.userAgent)}`}>Sign out<//>`}</td>
        </tr>`)}
      </tbody>
    </table>
  </div>`;
}

// ---- The app
export default function Orrery({ win, os, args }) {
  const initial = TABS.some((t) => t.id === args?.tab) ? args.tab : 'overview';
  const [tab, setTab] = useState(initial);
  const [paused, setPaused] = useState(false);
  const [hour24, setHour24] = useState(os.settings.get('clock24') !== false);
  useEffect(() => os.settings.on('clock24', (v) => setHour24(v !== false)), []);

  // A new args.tab (e.g. os.openApp('orrery', { tab: 'sessions' })) switches the tab.
  useEffect(() => {
    if (TABS.some((t) => t.id === args?.tab) && args.tab !== tab) setTab(args.tab);
  }, [args?.tab]);

  useEffect(() => {
    win.setTitle(`Orrery — ${TABS.find((t) => t.id === tab)?.label || 'Overview'}`);
    if (args?.tab !== tab) win.setArgs({ tab });
  }, [tab]);

  const props = { os, win, paused, hour24 };
  return html`<div class="orrery">
    <div class="orrery-top">
      <${Tabs} tabs=${TABS} value=${tab} onChange=${setTab} label="Orrery" />
      ${(tab === 'overview' || tab === 'history') && html`<div class="orrery-pause"><${Switch} label="Paused" checked=${paused} onChange=${setPaused} /></div>`}
    </div>
    <div class="orrery-body" role="tabpanel" aria-label=${TABS.find((t) => t.id === tab)?.label}>
      ${tab === 'overview' && html`<${Overview} ...${props} />`}
      ${tab === 'history' && html`<${History} ...${props} />`}
      ${tab === 'windows' && html`<${Windows} ...${props} />`}
      ${tab === 'apps' && html`<${Apps} ...${props} />`}
      ${tab === 'sessions' && html`<${Sessions} ...${props} />`}
    </div>
  </div>`;
}
