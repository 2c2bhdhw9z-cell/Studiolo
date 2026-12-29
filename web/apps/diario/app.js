// Diario: a private journal. One entry per local date in /api/data/diario/entries (id = 'YYYY-MM-DD').
// Everything lives on the server under the signed-in account; nothing is kept in the browser or in module state.
import { html, useEffect, useMemo, useRef, useState } from '/os/lib.js';
import { clientId } from '/os/api.js';
import { Button, IconButton, Icon, MenuButton, SearchField, Segmented, TagInput, Spinner, toast, saveFileDialog } from '/ui/index.js';
import { PROMPTS, promptFor } from './prompts.js';
import { MOODS, moodName, ymd, parseYmd, addDays, todayYmd, isDate, longDate, shortDate, monthLabel, countWords, isWritten, stats, level, toMarkdown, searchEntries, snippet } from './model.js';
import { renderMarkdown } from './md.js';

const API = '/api/data/diario/entries';
void PROMPTS;

export function MoodFace({ value, size = 22 }) {
  // Mouth from a deep frown (1) to a wide smile (5).
  const mouths = { 1: 'M8 17 Q12 12.5 16 17', 2: 'M8.5 16 Q12 14 15.5 16', 3: 'M8.5 15.5 H15.5', 4: 'M8.5 14.5 Q12 17 15.5 14.5', 5: 'M7.5 13.5 Q12 19 16.5 13.5' };
  return html`<svg class="diario-face" width=${size} height=${size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
    <circle cx="12" cy="12" r="9.25" />
    <circle cx="9" cy="10" r="0.9" fill="currentColor" stroke="none" />
    <circle cx="15" cy="10" r="0.9" fill="currentColor" stroke="none" />
    <path d=${mouths[value] || mouths[3]} />
  </svg>`;
}

function Heatmap({ entries, today, current, onOpen }) {
  const first = useMemo(() => {
    const t = parseYmd(today);
    const dow = (t.getDay() + 6) % 7; // Monday = 0
    return addDays(today, -(25 * 7 + dow));
  }, [today]);
  const weeks = [];
  for (let w = 0; w < 26; w += 1) {
    const days = [];
    for (let i = 0; i < 7; i += 1) days.push(addDays(first, w * 7 + i));
    weeks.push(days);
  }
  let lastMonth = '';
  return html`<div class="diario-heat" role="group" aria-label="The last 26 weeks">
    <div class="diario-heat__months" aria-hidden="true">
      ${weeks.map((days) => {
        const m = days[0].slice(0, 7);
        const show = m !== lastMonth;
        lastMonth = m;
        return html`<span>${show ? parseYmd(days[0]).toLocaleDateString(undefined, { month: 'short' }) : ''}</span>`;
      })}
    </div>
    <div class="diario-heat__body">
      <div class="diario-heat__dows" aria-hidden="true"><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span></span></div>
      <div class="diario-heat__grid">
        ${weeks.map((days) => html`<div class="diario-heat__week">
          ${days.map((d) => {
            if (d > today) return html`<span class="diario-heat__cell is-future"></span>`;
            const e = entries[d];
            const words = e ? (e.words ?? countWords(e.text)) : 0;
            const lv = e && isWritten(e) ? Math.max(1, level(words)) : 0;
            const label = `${shortDate(d)}: ${e && isWritten(e) ? `${words} ${words === 1 ? 'word' : 'words'}${e.mood ? `, ${moodName(e.mood)}` : ''}` : 'nothing written'}`;
            return html`<button type="button" class=${`diario-heat__cell lv${lv}${d === today ? ' is-today' : ''}${d === current ? ' is-current' : ''}`}
              title=${label} aria-label=${label} aria-current=${d === current ? 'date' : undefined} onClick=${() => onOpen(d)}></button>`;
          })}
        </div>`)}
      </div>
    </div>
    <div class="diario-heat__legend" aria-hidden="true">Less <span class="diario-heat__cell lv0"></span><span class="diario-heat__cell lv1"></span><span class="diario-heat__cell lv2"></span><span class="diario-heat__cell lv3"></span><span class="diario-heat__cell lv4"></span> More</div>
  </div>`;
}

function MoodChart({ days }) {
  const w = 240; const h = 64; const bw = w / days.length;
  return html`<svg class="diario-chart" viewBox=${`0 0 ${w} ${h + 14}`} role="img" aria-label=${`Mood over the last 30 days: ${days.filter((d) => d.mood).length} days with a mood`}>
    <line x1="0" y1=${h} x2=${w} y2=${h} class="diario-chart__base" />
    ${days.map((d, i) => d.mood
      ? html`<rect x=${i * bw + 1.5} y=${h - (d.mood / 5) * h} width=${bw - 3} height=${(d.mood / 5) * h} rx="1.5" class=${`diario-chart__bar m${d.mood}`}><title>${`${shortDate(d.day)}: ${moodName(d.mood)}`}</title></rect>`
      : html`<rect x=${i * bw + 1.5} y=${h - 2} width=${bw - 3} height="2" class="diario-chart__none"><title>${`${shortDate(d.day)}: no mood`}</title></rect>`)}
    <text x="0" y=${h + 12} class="diario-chart__label">${parseYmd(days[0].day).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</text>
    <text x=${w} y=${h + 12} text-anchor="end" class="diario-chart__label">Today</text>
  </svg>`;
}

export default function Diario({ win, os, args }) {
  const [today, setToday] = useState(todayYmd());
  const [date, setDate] = useState(isDate(args?.date) && args.date <= todayYmd() ? args.date : todayYmd());
  const [entries, setEntries] = useState(null); // { [date]: item } once loaded
  const [loadError, setLoadError] = useState('');
  const [, setTick] = useState(0); // re-render after the current page changes
  const [status, setStatus] = useState('saved'); // saved | unsaved | saving | error
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState(null); // { kind: 'conflict' | 'stale' }
  const [view, setView] = useState('write');
  const [q, setQ] = useState('');
  const docRef = useRef(null); // the open page: { date, text, mood, tags, rev, dirty, queued }
  const chain = useRef(Promise.resolve());
  const timer = useRef(null);
  const areaRef = useRef(null);
  const entriesRef = useRef({});
  const rerender = () => setTick((n) => n + 1);

  // ---- Loading
  async function loadAll() {
    try {
      const { items } = await os.api.get(API);
      const map = {};
      for (const it of items) if (isDate(it.id)) map[it.id] = it;
      entriesRef.current = map;
      setEntries(map);
      setLoadError('');
      if (!docRef.current || (!docRef.current.dirty && !docRef.current.queued)) openDoc(docRef.current?.date || date, map);
    } catch (err) {
      setLoadError(err.message || 'The journal could not be loaded.');
    }
  }
  useEffect(() => { loadAll(); }, []);

  function openDoc(d, map = entriesRef.current) {
    const e = map[d];
    docRef.current = { date: d, text: e?.text || '', mood: e?.mood || null, tags: [...(e?.tags || [])], rev: e?.rev || 0, dirty: false, queued: false };
    setNotice(null);
    setStatus('saved');
    setSaveError('');
    rerender();
  }

  // Midnight: today moves on.
  useEffect(() => {
    const t = setInterval(() => setToday(todayYmd()), 30000);
    return () => clearInterval(t);
  }, []);

  // ---- Saving: every save sends the whole page; a save during a save queues one more.
  function enqueue(doc) {
    if (doc.queued) return chain.current;
    doc.queued = true;
    chain.current = chain.current.then(() => saveDoc(doc)).catch(() => {});
    return chain.current;
  }
  async function saveDoc(doc) {
    doc.queued = false;
    if (!doc.dirty || doc.conflict) return;
    doc.dirty = false;
    const body = { date: doc.date, text: doc.text, mood: doc.mood, tags: doc.tags, words: countWords(doc.text) };
    if (doc.rev) body.rev = doc.rev;
    const mine = () => doc === docRef.current;
    if (mine()) setStatus('saving');
    try {
      const item = await os.api.put(`${API}/${doc.date}`, body);
      doc.rev = item.rev;
      entriesRef.current = { ...entriesRef.current, [item.id]: item };
      setEntries(entriesRef.current);
      if (mine()) { setStatus(doc.dirty ? 'unsaved' : 'saved'); setSaveError(''); }
    } catch (err) {
      doc.dirty = true;
      if (err.status === 409) {
        doc.conflict = true;
        if (mine()) { setNotice({ kind: 'conflict' }); setStatus('unsaved'); }
      } else if (mine()) {
        setStatus('error');
        setSaveError(err.message || 'The server could not be reached.');
      }
    }
  }
  function edit(patch) {
    const doc = docRef.current;
    if (!doc) return;
    Object.assign(doc, patch);
    doc.dirty = true;
    setStatus('unsaved');
    rerender();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => enqueue(doc), 700);
  }
  function flushNow() {
    clearTimeout(timer.current);
    const doc = docRef.current;
    if (doc && doc.dirty && !doc.conflict) return enqueue(doc);
    return chain.current;
  }
  useEffect(() => win.setDirty(status !== 'saved'), [status]);
  useEffect(() => win.onBeforeClose(async () => { await flushNow(); return true; }), []);
  useEffect(() => () => { flushNow(); }, []);

  // ---- Conflicts and changes from other windows
  async function resolve(keepMine) {
    const doc = docRef.current;
    try {
      const item = await os.api.get(`${API}/${doc.date}`).catch((err) => { if (err.status === 404) return null; throw err; });
      if (keepMine) {
        doc.rev = item?.rev || 0;
        doc.conflict = false;
        doc.dirty = true;
        setNotice(null);
        enqueue(doc);
      } else {
        if (item) entriesRef.current = { ...entriesRef.current, [item.id]: item };
        else { const m = { ...entriesRef.current }; delete m[doc.date]; entriesRef.current = m; }
        setEntries(entriesRef.current);
        openDoc(doc.date);
      }
    } catch (err) {
      toast(err.message || 'The server could not be reached.', { kind: 'error' });
    }
  }
  useEffect(() => os.events.on('data.changed', (e) => {
    if (e.app !== 'diario' || e.collection !== 'entries' || e.origin === clientId) return;
    const m = { ...entriesRef.current };
    if (e.op === 'delete') delete m[e.id]; else if (e.item) m[e.id] = e.item;
    entriesRef.current = m;
    setEntries(m);
    const doc = docRef.current;
    if (doc && doc.date === e.id) {
      const typing = areaRef.current && document.activeElement === areaRef.current;
      if (!doc.dirty && !doc.queued && !typing) openDoc(doc.date, m);
      else if (!doc.conflict) setNotice({ kind: 'stale' });
    }
  }), []);

  // ---- Navigation
  function go(d) {
    if (!isDate(d) || d > today) return;
    flushNow();
    setDate(d);
    openDoc(d);
    setQ('');
  }
  useEffect(() => {
    if (isDate(args?.date) && args.date !== docRef.current?.date) go(args.date);
  }, [args?.date]);
  useEffect(() => win.setTitle(`Diario — ${shortDate(date)}`), [date]);

  // Alt+Left / Alt+Right move a day while the window is focused.
  useEffect(() => {
    if (!win.focused) return undefined;
    const onKey = (e) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(addDays(docRef.current.date, -1)); }
      if (e.key === 'ArrowRight') { e.preventDefault(); go(addDays(docRef.current.date, 1)); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [win.focused, today]);

  // Commonplace bar (Ctrl+K): journal entries by word or tag.
  useEffect(() => os.registerSearch({
    id: 'diario',
    label: 'Diario',
    search: (query) => searchEntries(entriesRef.current, query).slice(0, 6).map((e) => ({
      label: longDate(e.id), sub: snippet(e.text, query) || (e.tags || []).map((t) => `#${t}`).join(' '), icon: '/theme/icons/apps/diario.svg', run: () => go(e.id),
    })),
  }), []);

  // ---- Export into /Documents
  async function exportMd(month) {
    await flushNow();
    const all = Object.values(entriesRef.current).filter(isWritten).filter((e) => !month || e.id.startsWith(month)).sort((a, b) => (a.id < b.id ? -1 : 1));
    const what = month ? monthLabel(`${month}-01`) : 'your journal';
    if (!all.length) { toast(`There are no entries in ${what} to export yet.`, { kind: 'warning' }); return; }
    const name = month ? `Diario ${month}.md` : `Diario ${today}.md`;
    const path = await saveFileDialog({ title: month ? `Export ${what}` : 'Export the whole journal', startIn: '/Documents', suggestedName: name, accept: ['.md'] });
    if (!path) return;
    try {
      await os.api.put(`/api/fs/write?path=${encodeURIComponent(path)}&overwrite=1`, toMarkdown(all, month ? `Diario — ${what}` : 'Diario'));
      toast(`Exported ${all.length} ${all.length === 1 ? 'entry' : 'entries'} to ${path}.`, { kind: 'success', action: { label: 'Open', onClick: () => os.openFile(path) } });
    } catch (err) {
      toast(err.message || 'The export could not be saved.', { kind: 'error' });
    }
  }

  // ---- Render
  if (loadError) {
    return html`<div class="diario diario--center"><p>${loadError}</p><${Button} onClick=${loadAll}>Try again<//></div>`;
  }
  if (!entries || !docRef.current) return html`<div class="diario diario--center"><${Spinner} size="m" /></div>`;

  const doc = docRef.current;
  const st = stats(entries, today);
  const prompt = promptFor(doc.date);
  const hits = q.trim() ? searchEntries(entries, q) : null;
  const words = countWords(doc.text);
  const month = doc.date.slice(0, 7);
  const statusText = status === 'saving' ? 'Saving…' : status === 'unsaved' ? 'Unsaved changes' : status === 'error' ? 'Not saved' : (entries[doc.date] ? 'Saved' : '');

  return html`<div class="diario">
    <div class="diario-bar">
      <${IconButton} icon="chevron-left" label="Previous day (Alt+Left)" onClick=${() => go(addDays(doc.date, -1))} />
      <h2 class="diario-date">${longDate(doc.date)}</h2>
      <${IconButton} icon="chevron-right" label="Next day (Alt+Right)" disabled=${doc.date >= today} onClick=${() => go(addDays(doc.date, 1))} />
      ${doc.date !== today ? html`<${Button} size="s" onClick=${() => go(today)}>Today<//>` : null}
      <span class="diario-spacer"></span>
      <div class="diario-search"><${SearchField} value=${q} onChange=${setQ} placeholder="Search words or #tags" aria-label="Search the journal" /></div>
      <${MenuButton} label="Export" variant="quiet" size="s" align="end" items=${[
        { label: `${monthLabel(`${month}-01`)} as Markdown…`, onClick: () => exportMd(month) },
        { label: 'Whole journal as Markdown…', onClick: () => exportMd(null) },
      ]} />
    </div>

    <div class="diario-main">
      <section class="diario-page" aria-label=${`Entry for ${longDate(doc.date)}`}>
        <figure class="diario-prompt">
          <blockquote>${prompt.text}</blockquote>
          ${prompt.by ? html`<figcaption>Prompt of the day, ${prompt.by}</figcaption>` : html`<figcaption>Prompt of the day</figcaption>`}
        </figure>

        ${notice ? html`<div class="diario-notice" role="alert">
          ${notice.kind === 'conflict'
            ? html`<span class="diario-notice__text">This page was changed in another window. Your words are still here and not saved.</span>
              <${Button} size="s" onClick=${() => resolve(true)}>Keep mine<//><${Button} size="s" variant="quiet" onClick=${() => resolve(false)}>Load the other version<//>`
            : html`<span class="diario-notice__text">This page was changed in another window.</span>
              <${Button} size="s" onClick=${() => resolve(false)}>Load it<//><${Button} size="s" variant="quiet" onClick=${() => setNotice(null)}>Keep writing here<//>`}
        </div>` : null}

        <div class="diario-moods" role="radiogroup" aria-label="Mood">
          <span class="diario-label">Mood</span>
          ${MOODS.map((m) => html`<button type="button" role="radio" aria-checked=${doc.mood === m.value ? 'true' : 'false'}
            class=${`diario-mood m${m.value}${doc.mood === m.value ? ' is-on' : ''}`} title=${m.name}
            onClick=${() => edit({ mood: doc.mood === m.value ? null : m.value })}>
            <${MoodFace} value=${m.value} /><span>${m.name}</span>
          </button>`)}
        </div>

        <div class="diario-tags"><${TagInput} label="Tags" value=${doc.tags} onChange=${(tags) => edit({ tags: tags.map((t) => String(t).replace(/^#/, '').trim().toLowerCase()).filter(Boolean) })} /></div>

        <div class="diario-writehead">
          <${Segmented} label="Mode" value=${view} onChange=${setView} options=${[{ value: 'write', label: 'Write' }, { value: 'read', label: 'Read' }]} />
          <span class="diario-hint">Markdown: **bold**, *italic*, # heading, - list, > quote</span>
        </div>
        ${view === 'write'
          ? html`<textarea ref=${areaRef} class="diario-text" aria-label="Today's entry" placeholder=${doc.date === today ? 'Write about your day…' : `Write about ${longDate(doc.date)}…`}
              value=${doc.text} onInput=${(e) => edit({ text: e.currentTarget.value })} spellcheck="true"></textarea>`
          : html`<div class="diario-read" dangerouslySetInnerHTML=${{ __html: doc.text.trim() ? renderMarkdown(doc.text) : '<p class="diario-muted">Nothing written on this day yet.</p>' }}></div>`}

        <div class="diario-status">
          <span>${words} ${words === 1 ? 'word' : 'words'}</span>
          <span class=${`diario-save is-${status}`} aria-live="polite">${statusText}${status === 'error' ? html`: ${saveError} <button type="button" class="diario-link" onClick=${() => { docRef.current.dirty = true; enqueue(docRef.current); }}>Retry</button>` : ''}</span>
        </div>
      </section>

      <aside class="diario-side" aria-label=${hits ? 'Search results' : 'Overview'}>
        ${hits ? html`<div class="diario-results">
          <h3 class="diario-h">${hits.length ? `${hits.length} ${hits.length === 1 ? 'entry matches' : 'entries match'}` : 'No entries match'}</h3>
          ${hits.length ? null : html`<p class="diario-muted">Try another word, or a tag such as #${(Object.values(entries).flatMap((e) => e.tags || [])[0]) || 'work'}.</p>`}
          <ul>
            ${hits.map((e) => html`<li><button type="button" class="diario-hit" onClick=${() => go(e.id)}>
              <span class="diario-hit__head">${e.mood ? html`<${MoodFace} value=${e.mood} size=${16} />` : null}<strong>${shortDate(e.id)}</strong></span>
              <span class="diario-hit__text">${snippet(e.text, q)}</span>
              ${(e.tags || []).length ? html`<span class="diario-hit__tags">${e.tags.map((t) => `#${t}`).join(' ')}</span>` : null}
            </button></li>`)}
          </ul>
        </div>` : html`
          <h3 class="diario-h">The last 26 weeks</h3>
          <${Heatmap} entries=${entries} today=${today} current=${doc.date} onOpen=${go} />
          <h3 class="diario-h">Stats</h3>
          <dl class="diario-stats">
            <div><dt>Entries</dt><dd>${st.count}</dd></div>
            <div><dt>Current streak</dt><dd>${st.current} ${st.current === 1 ? 'day' : 'days'}</dd></div>
            <div><dt>Longest streak</dt><dd>${st.longest} ${st.longest === 1 ? 'day' : 'days'}</dd></div>
            <div><dt>Words this month</dt><dd>${st.wordsThisMonth.toLocaleString()}</dd></div>
            <div><dt>Average mood</dt><dd>${st.avgMood ? html`<${MoodFace} value=${Math.round(st.avgMood)} size=${16} /> ${st.avgMood.toFixed(1)} · ${moodName(Math.round(st.avgMood))}` : 'No moods yet'}</dd></div>
          </dl>
          <h3 class="diario-h">Mood, last 30 days</h3>
          <${MoodChart} days=${st.last30} />
        `}
      </aside>
    </div>

    <footer class="diario-foot"><${Icon} name="lock" size=${14} /> Only you can read this journal; it is stored with your account.</footer>
  </div>`;
}
