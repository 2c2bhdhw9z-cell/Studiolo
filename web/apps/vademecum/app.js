// Vademecum: the handbook. A page per installed app, Getting started, every keyboard shortcut, Privacy,
// and a search over all of it. args: { page } opens a page ('start', 'shortcuts', 'privacy' or an app id).
import { html, useEffect, useMemo, useRef, useState } from '/os/lib.js';
import { Button, Kbd, SearchField } from '/ui/index.js';
import { APP_TEXT, GUIDE, SHORTCUTS } from './pages.js';

const CATEGORIES = [
  { id: 'work', label: 'Work' },
  { id: 'create', label: 'Create' },
  { id: 'connect', label: 'Connect' },
  { id: 'play', label: 'Play' },
  { id: 'system', label: 'System' },
];
const SHORTCUTS_PAGE = { id: 'shortcuts', title: 'Keyboard shortcuts' };
const GUIDE_IDS = ['start', 'shortcuts', 'privacy'];
const iconOf = (app) => app?.icon || `/theme/icons/apps/${app?.id}.svg`;

const words = (q) => q.toLowerCase().split(/\s+/).filter(Boolean);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Text with every query word wrapped in <mark>. */
function Marked({ text, terms }) {
  if (!terms.length) return text;
  const re = new RegExp(`(${terms.map(escapeRe).join('|')})`, 'gi');
  return text.split(re).map((part, i) => (i % 2 ? html`<mark>${part}</mark>` : part));
}

function snippet(text, terms) {
  const low = text.toLowerCase();
  let at = -1;
  for (const t of terms) {
    const i = low.indexOf(t);
    if (i >= 0 && (at < 0 || i < at)) at = i;
  }
  if (at < 0) return text.slice(0, 140);
  const from = Math.max(0, at - 60);
  const to = Math.min(text.length, at + 100);
  return `${from > 0 ? '…' : ''}${text.slice(from, to).trim()}${to < text.length ? '…' : ''}`;
}

/** "Ctrl+C / Ctrl+V" as separate key caps joined by a slash. */
function Keys({ keys }) {
  return html`<span class="vade-kbds">${keys.split(' / ').map((k, i) => html`${i > 0 && html`<span class="vade-kbds__or">/</span>`}<${Kbd}>${k}<//>`)}</span>`;
}

function shortcutsFor(appId) {
  return SHORTCUTS.filter((s) => s.app === appId);
}

// ---- Pages
function AppPage({ app, os }) {
  const text = APP_TEXT[app.id];
  const keys = shortcutsFor(app.id);
  const cat = CATEGORIES.find((c) => c.id === app.category)?.label;
  return html`<article class="vade-page">
    <header class="vade-apphead">
      <img src=${iconOf(app)} alt="" width="40" height="40" />
      <div class="vade-apphead__text">
        <h1>${app.name}</h1>
        <p class="vade-sub">${app.subtitle}${cat ? ` · ${cat}` : ''}</p>
      </div>
      <${Button} variant="primary" onClick=${() => os.openApp(app.id)}>Open ${app.name}<//>
    </header>
    ${text && html`
      <h2>What it is for</h2>
      <p>${text.about}</p>
      <h2>How to start</h2>
      <ol>${text.start.map((s) => html`<li>${s}</li>`)}</ol>
      <h2>What you can do</h2>
      <ul>${text.features.map((s) => html`<li>${s}</li>`)}</ul>`}
    ${(app.fileTypes || []).length > 0 && html`<h2>Files it opens</h2>
      <p>Double-click a file ending in ${app.fileTypes.map((t, i, all) => html`${i === 0 ? '' : i === all.length - 1 ? ' or ' : ', '}<code>${t}</code>`)} in Cabinet and it opens here.</p>`}
    ${keys.length > 0 && html`<h2>Keyboard</h2>
      <table class="vade-keys">
        <tbody>${keys.map((k) => html`<tr><td class="vade-keys__k"><${Keys} keys=${k.keys} /></td><td>${k.what}</td></tr>`)}</tbody>
      </table>`}
  </article>`;
}

function GuidePage({ page, os }) {
  return html`<article class="vade-page">
    <h1>${page.title}</h1>
    <p class="vade-intro">${page.intro}</p>
    ${page.sections.map((s) => html`<section class="vade-section">
      <h2>${s.heading}</h2>
      <p>${s.text}</p>
      ${s.action && html`<${Button} size="s" onClick=${() => os.openApp(s.action.app, s.action.args || {})}>${s.action.label}<//>`}
    </section>`)}
  </article>`;
}

function ShortcutsPage({ apps, onOpen }) {
  const [q, setQ] = useState('');
  const nameOf = (id) => (id ? apps.find((a) => a.id === id)?.name || id : 'Desktop');
  const installed = new Set(apps.map((a) => a.id));
  const rank = (id) => {
    if (!id) return -1;
    const a = apps.find((x) => x.id === id);
    const c = CATEGORIES.findIndex((x) => x.id === a?.category);
    return (c < 0 ? 9 : c) * 10000 + (a?.order ?? 999);
  };
  const terms = words(q);
  const rows = SHORTCUTS
    .filter((s) => !s.app || installed.has(s.app))
    .map((s, i) => ({ ...s, i, where: nameOf(s.app) }))
    .filter((s) => terms.every((t) => `${s.keys} ${s.what} ${s.where}`.toLowerCase().includes(t)))
    .sort((a, b) => rank(a.app) - rank(b.app) || a.i - b.i);
  return html`<article class="vade-page vade-page--wide">
    <h1>Keyboard shortcuts</h1>
    <p class="vade-intro">The desktop's shortcuts work everywhere; an app's shortcuts work while its window is focused and you are not typing in a field. Ctrl+/ shows the desktop ones at any time.</p>
    <div class="vade-keysearch">
      <${SearchField} value=${q} onChange=${setQ} placeholder="Filter by key, action or app" aria-label="Filter shortcuts" />
      <span class="vade-sub">${rows.length} ${rows.length === 1 ? 'shortcut' : 'shortcuts'}</span>
    </div>
    ${rows.length
      ? html`<table class="vade-keys vade-keys--all">
          <thead><tr><th>Keys</th><th>What it does</th><th>Where</th></tr></thead>
          <tbody>${rows.map((s) => html`<tr key=${s.i}>
            <td class="vade-keys__k"><${Keys} keys=${s.keys} /></td>
            <td><${Marked} text=${s.what} terms=${terms} /></td>
            <td>${s.app ? html`<a href="#" class="vade-link" onClick=${(e) => { e.preventDefault(); onOpen(s.app); }}>${s.where}</a>` : 'Desktop'}</td>
          </tr>`)}</tbody>
        </table>`
      : html`<p class="vade-empty">No shortcut matches “${q}”.</p>`}
  </article>`;
}

// ---- The app
export default function Vademecum({ win, os, args }) {
  const [apps, setApps] = useState(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(typeof args?.page === 'string' ? args.page : 'start');
  const [query, setQuery] = useState('');
  const body = useRef();

  useEffect(() => {
    os.api.get('/api/apps').then((r) => setApps(r.apps || []), () => {
      setApps([]);
      setError('Could not load the list of apps, so the app pages are missing. Reopen Vademecum to try again.');
    });
  }, []);

  // os.openApp('vademecum', { page }) while open brings new args.
  useEffect(() => {
    if (typeof args?.page === 'string' && args.page !== page) {
      setPage(args.page);
      setQuery('');
    }
  }, [args?.page]);

  const sorted = useMemo(() => {
    const rank = (c) => {
      const i = CATEGORIES.findIndex((x) => x.id === c);
      return i < 0 ? CATEGORIES.length : i;
    };
    return [...(apps || [])].sort((a, b) => rank(a.category) - rank(b.category) || (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name));
  }, [apps]);

  // Everything searchable: [{ id, title, sub, text }]
  const index = useMemo(() => {
    const guide = GUIDE.map((g) => ({ id: g.id, title: g.title, sub: 'Guide', text: [g.intro, ...g.sections.flatMap((s) => [s.heading, s.text])].join(' ') }));
    const keys = { id: 'shortcuts', title: SHORTCUTS_PAGE.title, sub: 'Guide', text: SHORTCUTS.map((s) => `${s.keys} ${s.what}`).join('. ') };
    const pages = sorted.map((a) => {
      const t = APP_TEXT[a.id];
      const parts = [a.subtitle, t?.about, ...(t?.start || []), ...(t?.features || []), ...shortcutsFor(a.id).map((s) => `${s.keys} ${s.what}`), (a.fileTypes || []).join(' ')];
      return { id: a.id, title: a.name, sub: a.subtitle, text: parts.filter(Boolean).join(' ') };
    });
    return [guide[0], keys, ...guide.slice(1), ...pages];
  }, [sorted]);

  const known = (id) => GUIDE_IDS.includes(id) || sorted.some((a) => a.id === id);
  const current = apps && !known(page) ? 'start' : page;
  const app = sorted.find((a) => a.id === current);
  const title = current === 'shortcuts' ? SHORTCUTS_PAGE.title : GUIDE.find((g) => g.id === current)?.title || app?.name || 'Getting started';

  useEffect(() => {
    if (!apps) return;
    win.setTitle(`Vademecum — ${title}`);
    if (args?.page !== current) win.setArgs({ page: current });
  }, [current, title, !!apps]);

  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [current]);

  function open(id) {
    setPage(id);
    setQuery('');
  }

  const terms = words(query);
  const results = terms.length
    ? index.filter((p) => terms.every((t) => `${p.title} ${p.sub} ${p.text}`.toLowerCase().includes(t)))
    : [];

  function onSearchKey(e) {
    if (e.key === 'Enter' && results.length) {
      e.preventDefault();
      open(results[0].id);
    }
  }

  const Item = (id, label, icon) => html`<li>
    <button type="button" class=${`vade-nav__item${current === id && !terms.length ? ' is-active' : ''}`}
      aria-current=${current === id && !terms.length ? 'page' : undefined} onClick=${() => open(id)}>
      ${icon && html`<img src=${icon} alt="" width="16" height="16" />`}<span>${label}</span>
    </button>
  </li>`;

  return html`<div class="vademecum">
    <nav class="vade-nav" aria-label="Handbook pages">
      <div class="vade-nav__search">
        <${SearchField} value=${query} onChange=${setQuery} placeholder="Search the handbook" onKeyDown=${onSearchKey} aria-label="Search the handbook" />
      </div>
      <div class="vade-nav__list">
        <h2 class="vade-nav__heading">Guide</h2>
        <ul>
          ${Item('start', 'Getting started')}
          ${Item('shortcuts', 'Keyboard shortcuts')}
          ${Item('privacy', 'Privacy')}
        </ul>
        ${CATEGORIES.map((c) => {
          const list = sorted.filter((a) => a.category === c.id);
          return list.length > 0 && html`<h2 class="vade-nav__heading">${c.label}</h2>
            <ul>${list.map((a) => Item(a.id, a.name, iconOf(a)))}</ul>`;
        })}
        ${sorted.some((a) => !CATEGORIES.some((c) => c.id === a.category)) && html`<h2 class="vade-nav__heading">Other</h2>
          <ul>${sorted.filter((a) => !CATEGORIES.some((c) => c.id === a.category)).map((a) => Item(a.id, a.name, iconOf(a)))}</ul>`}
      </div>
    </nav>
    <main class="vade-body" ref=${body}>
      ${error && html`<p class="vade-error" role="alert">${error}</p>`}
      ${terms.length
        ? html`<article class="vade-page">
            <h1>Search</h1>
            <p class="vade-sub" aria-live="polite">${results.length ? `${results.length} ${results.length === 1 ? 'page mentions' : 'pages mention'} “${query.trim()}”. Enter opens the first.` : ''}</p>
            ${results.length
              ? html`<ul class="vade-results">${results.map((r) => html`<li key=${r.id}>
                  <button type="button" class="vade-result" onClick=${() => open(r.id)}>
                    <span class="vade-result__title"><${Marked} text=${r.title} terms=${terms} /> <span class="vade-sub">${r.sub}</span></span>
                    <span class="vade-result__snip"><${Marked} text=${snippet(r.text, terms)} terms=${terms} /></span>
                  </button>
                </li>`)}</ul>`
              : html`<p class="vade-empty">Nothing in the handbook mentions “${query.trim()}”.</p>`}
          </article>`
        : !apps
          ? html`<p class="vade-sub">Opening the handbook…</p>`
          : current === 'shortcuts'
            ? html`<${ShortcutsPage} apps=${sorted} onOpen=${open} />`
            : app
              ? html`<${AppPage} app=${app} os=${os} />`
              : html`<${GuidePage} page=${GUIDE.find((g) => g.id === current) || GUIDE[0]} os=${os} />`}
    </main>
  </div>`;
}
