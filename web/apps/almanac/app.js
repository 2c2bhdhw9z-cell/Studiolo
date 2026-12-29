// Almanac: the calendar. Month, Week, Day, Agenda and Year views, repeating events, reminders,
// calendars with colours, Docket tasks on their days, search, live updates and .ics export/import.
import { html, useEffect, useMemo, useRef, useState, useLayoutEffect } from '/os/lib.js';
import { clientId, timeZone } from '/os/api.js';
import {
  Button, IconButton, SearchField, Select, Segmented, DateField, TimeField, TextField, TextArea, Checkbox, Switch,
  Dialog, showContextMenu, confirm, prompt, toast, PIGMENTS, formatTime, cx, openPopover, openFileDialog, EmptyState,
} from '/ui/index.js';
import {
  toKey, fromKey, addDays, addDaysKey, dayDiff, hm, combine, startOfWeek, monthWeeks, minutesOfDay, defaultStart,
  normEvent, occurrences, occurrencesAll, nextReminder, serverRepeat, layoutDay, matchesQuery, toICS, parseICS, KEY_RE, DAY_MS,
} from './model.js';

const BASE = '/api/data/almanac';
const HOUR_H = 44;
const VIEWS = [
  { value: 'month', label: 'Month' }, { value: 'week', label: 'Week' }, { value: 'day', label: 'Day' },
  { value: 'agenda', label: 'Agenda' }, { value: 'year', label: 'Year' },
];
const VIEW_KEYS = { m: 'month', w: 'week', d: 'day', a: 'agenda', y: 'year' };
const REPEATS = [
  { value: 'none', label: 'Does not repeat' }, { value: 'daily', label: 'Every day' }, { value: 'weekdays', label: 'Every weekday (Mon–Fri)' },
  { value: 'weekly', label: 'Every week' }, { value: 'monthly', label: 'Every month' }, { value: 'yearly', label: 'Every year' },
];
const REPEAT_SHORT = { daily: 'Every day', weekdays: 'Every weekday', weekly: 'Every week', monthly: 'Every month', yearly: 'Every year' };
const TIMED_REMINDERS = [
  { value: '', label: 'No reminder' }, { value: '0', label: 'At the start' }, { value: '5', label: '5 minutes before' },
  { value: '10', label: '10 minutes before' }, { value: '15', label: '15 minutes before' }, { value: '30', label: '30 minutes before' },
  { value: '60', label: '1 hour before' }, { value: '1440', label: '1 day before' },
];
const ALLDAY_REMINDERS = [
  { value: '', label: 'No reminder' }, { value: '0', label: 'On the day at 09:00' }, { value: '1440', label: 'The day before at 09:00' },
];
const DEFAULT_CALENDARS = [
  { id: 'personal', name: 'Personal', color: 'lapis', visible: true, order: 1 },
  { id: 'studio', name: 'Studio', color: 'verdigris', visible: true, order: 2 },
  { id: 'feasts', name: 'Feast days', color: 'vermilion', visible: true, order: 3 },
];
const PIGMENT_NAMES = { lapis: 'Lapis', vermilion: 'Vermilion', verdigris: 'Verdigris', ochre: 'Ochre', malachite: 'Malachite', murex: 'Murex' };
const STRIP = (x) => { const { createdAt, updatedAt, rev, ...rest } = x; return rest; };
const newId = () => (crypto.randomUUID?.() || String(Math.random()).slice(2) + Date.now()).replace(/-/g, '').slice(0, 16);
const isTyping = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
const fmt = (opts) => new Intl.DateTimeFormat(undefined, opts);
const F_MONTH = fmt({ month: 'long', year: 'numeric' });
const F_DAY_LONG = fmt({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
const F_DAY_MED = fmt({ weekday: 'short', month: 'short', day: 'numeric' });
const F_WD = fmt({ weekday: 'short' });
const F_WD_NARROW = fmt({ weekday: 'narrow' });
const F_MON_SHORT = fmt({ month: 'short' });
const F_MON_LONG = fmt({ month: 'long' });
const dueKeyOf = (t) => (!t?.due ? null : KEY_RE.test(t.due) ? t.due : (() => { const d = new Date(t.due); return Number.isNaN(d.getTime()) ? null : toKey(d); })());

function useTheme() {
  const get = () => document.documentElement.getAttribute('data-theme') || 'day';
  const [theme, setTheme] = useState(get);
  useEffect(() => {
    const mo = new MutationObserver(() => setTheme(get()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);
  return theme;
}

export default function Almanac({ win, os, args }) {
  const [calendars, setCalendars] = useState([]);
  const [events, setEvents] = useState({});
  const [tasks, setTasks] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [view, setViewState] = useState(() => (VIEWS.some((v) => v.value === os.settings.get('app.almanac.view')) ? os.settings.get('app.almanac.view') : 'week'));
  const [cursor, setCursor] = useState(() => toKey(new Date()));
  const [mini, setMini] = useState(() => toKey(new Date()));
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState(null);
  const [showTasks, setShowTasks] = useState(() => os.settings.get('app.almanac.showTasks') !== false);
  const [weekStart, setWeekStart] = useState(() => Number(os.settings.get('weekStart') ?? 1));
  const [h24, setH24] = useState(() => !!os.settings.get('clock24'));
  const [now, setNow] = useState(() => new Date());
  const theme = useTheme();
  const rootRef = useRef();
  const stateRef = useRef({});
  stateRef.current = { calendars, events, dialog, view, cursor };

  useEffect(() => os.settings.on('weekStart', (v) => setWeekStart(Number(v ?? 1))), []);
  useEffect(() => os.settings.on('clock24', (v) => setH24(!!v)), []);
  useEffect(() => os.settings.on('app.almanac.showTasks', (v) => setShowTasks(v !== false)), []);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);
  // Keep the mini month on the cursor's month when the cursor moves.
  useEffect(() => setMini(cursor), [cursor]);

  function setView(v) {
    setViewState(v);
    os.settings.set('app.almanac.view', v).catch(() => {});
  }
  function toggleTasks(v) {
    setShowTasks(v);
    os.settings.set('app.almanac.showTasks', v).catch(() => {});
  }

  // ---------- loading and live updates ----------
  async function loadTasks() {
    try {
      const r = await os.api.get('/api/data/docket/tasks');
      setTasks(r.items || []);
    } catch { setTasks([]); }
  }
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [c, e] = await Promise.all([os.api.get(`${BASE}/calendars`), os.api.get(`${BASE}/events`)]);
        let cals = c.items || [];
        if (!cals.length) {
          cals = [];
          for (const cal of DEFAULT_CALENDARS) cals.push(await os.api.post(`${BASE}/calendars`, cal));
        }
        if (!alive) return;
        setCalendars(cals);
        setEvents(Object.fromEntries((e.items || []).map((x) => [x.id, x])));
        setLoaded(true);
        // Series whose reminder is a one-shot for the next occurrence get it moved on when Almanac opens.
        for (const x of e.items || []) {
          if (x.reminder !== null && x.reminder !== undefined && x.repeat && x.repeat !== 'none' && serverRepeat(x, nextReminder(x)) === 'none') syncReminder(x);
        }
      } catch (err) {
        if (alive) setLoadError(err.message || 'Could not load the calendar.');
      }
    })();
    loadTasks();
    return () => { alive = false; };
  }, []);

  useEffect(() => os.events.on('data.changed', (e) => {
    if (e.origin === clientId) return;
    if (e.app === 'almanac' && e.collection === 'events') {
      setEvents((m) => {
        const n = { ...m };
        if (e.op === 'delete') delete n[e.id]; else if (e.item) n[e.item.id] = e.item;
        return n;
      });
    }
    if (e.app === 'almanac' && e.collection === 'calendars') {
      setCalendars((list) => {
        const rest = list.filter((c) => c.id !== e.id);
        return e.op === 'delete' || !e.item ? rest : [...rest, e.item];
      });
    }
    if (e.app === 'docket' && e.collection === 'tasks') {
      setTasks((list) => {
        const rest = list.filter((t) => t.id !== e.id);
        return e.op === 'delete' || !e.item ? rest : [...rest, e.item];
      });
    }
  }), []);

  // A notification click opens Almanac with { eventId }: show that event's next day.
  useEffect(() => {
    if (!args?.eventId || !loaded) return;
    const ev = events[args.eventId];
    if (!ev) return;
    const occ = occurrences(ev, new Date(Date.now() - DAY_MS / 2), new Date(Date.now() + 800 * DAY_MS))[0];
    setCursor(args.date && KEY_RE.test(args.date) ? args.date : occ ? occ.key : toKey(new Date(normEvent(ev).start)));
    setView('day');
  }, [args?.eventId, args?.date, loaded]);

  const calById = useMemo(() => Object.fromEntries(calendars.map((c) => [c.id, c])), [calendars]);
  const sortedCals = useMemo(() => calendars.slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name)), [calendars]);
  const visibleEvents = useMemo(() => Object.values(events).filter((e) => calById[e.calendarId]?.visible !== false && calById[e.calendarId]), [events, calById]);
  const taskItems = useMemo(() => (showTasks ? tasks.filter((t) => !t.done && dueKeyOf(t)) : []), [tasks, showTasks]);
  const tasksByDay = useMemo(() => {
    const m = {};
    for (const t of taskItems) (m[dueKeyOf(t)] ||= []).push(t);
    return m;
  }, [taskItems]);

  // ---------- reminders ----------
  async function syncReminder(ev) {
    const e = normEvent(ev);
    const ref = { app: 'almanac', collection: 'events', id: e.id };
    const nx = e.reminder === null || e.reminder === undefined ? null : nextReminder(e);
    try {
      if (!nx) {
        await os.api.del(`/api/reminders?refApp=almanac&refCollection=events&refId=${encodeURIComponent(e.id)}`);
        return;
      }
      const repeat = serverRepeat(e, nx);
      const when = e.allDay ? (repeat === 'none' ? F_DAY_MED.format(nx.occ.start) : 'All day')
        : `${repeat === 'none' ? F_DAY_MED.format(nx.occ.start) + ', ' : ''}${formatTime(nx.occ.start, { hour24: h24 })}–${formatTime(nx.occ.end, { hour24: h24 })}`;
      await os.api.put('/api/reminders/by-ref', {
        ref, at: nx.at.toISOString(), title: e.title || 'Untitled event', body: [when, e.location].filter(Boolean).join(' · '),
        app: 'almanac', action: { app: 'almanac', args: { eventId: e.id } }, repeat, tz: timeZone,
      });
    } catch (err) {
      toast(`The reminder for “${e.title}” could not be set: ${err.message}`, { kind: 'error' });
    }
  }

  // ---------- event operations ----------
  async function saveEvent(fields, existing) {
    const body = normEvent({ ...(existing ? STRIP(existing) : {}), ...fields });
    let saved;
    if (existing) saved = await os.api.put(`${BASE}/events/${encodeURIComponent(existing.id)}`, STRIP(body));
    else saved = await os.api.post(`${BASE}/events`, { ...STRIP(body), id: body.id || newId() });
    setEvents((m) => ({ ...m, [saved.id]: saved }));
    syncReminder(saved);
    return saved;
  }
  async function patchEvent(ev, fields) {
    const optimistic = { ...ev, ...fields };
    setEvents((m) => ({ ...m, [ev.id]: optimistic }));
    try {
      const saved = await os.api.patch(`${BASE}/events/${encodeURIComponent(ev.id)}`, fields);
      setEvents((m) => ({ ...m, [saved.id]: saved }));
      if (['start', 'end', 'allDay', 'reminder', 'repeat', 'until', 'title', 'location'].some((k) => k in fields)) syncReminder(saved);
      return saved;
    } catch (err) {
      setEvents((m) => ({ ...m, [ev.id]: ev }));
      toast(`Could not change “${ev.title}”: ${err.message}`, { kind: 'error' });
      return null;
    }
  }
  async function deleteEvent(ev) {
    try {
      await os.api.del(`${BASE}/events/${encodeURIComponent(ev.id)}`);
    } catch (err) {
      if (err.status !== 404) { toast(`Could not delete “${ev.title}”: ${err.message}`, { kind: 'error' }); return; }
    }
    setEvents((m) => { const n = { ...m }; delete n[ev.id]; return n; });
    os.api.del(`/api/reminders?refApp=almanac&refCollection=events&refId=${encodeURIComponent(ev.id)}`).catch(() => {});
    toast(`Deleted “${ev.title || 'Untitled event'}”.`, {
      action: {
        label: 'Undo',
        onClick: async () => {
          try {
            const back = await os.api.post(`${BASE}/events`, { ...STRIP(ev), id: ev.id });
            setEvents((m) => ({ ...m, [back.id]: back }));
            syncReminder(back);
          } catch (err) { toast(`Could not bring it back: ${err.message}`, { kind: 'error' }); }
        },
      },
    });
  }

  // ---------- calendars ----------
  async function patchCalendar(cal, fields) {
    setCalendars((list) => list.map((c) => (c.id === cal.id ? { ...c, ...fields } : c)));
    try {
      const saved = await os.api.patch(`${BASE}/calendars/${encodeURIComponent(cal.id)}`, fields);
      setCalendars((list) => list.map((c) => (c.id === saved.id ? saved : c)));
    } catch (err) {
      setCalendars((list) => list.map((c) => (c.id === cal.id ? cal : c)));
      toast(`Could not change “${cal.name}”: ${err.message}`, { kind: 'error' });
    }
  }
  async function newCalendar() {
    const name = await prompt({ title: 'New calendar', label: 'Name', value: '', validate: (s) => (s.trim() ? null : 'A calendar needs a name.') });
    if (!name) return null;
    const used = new Set(calendars.map((c) => c.color));
    const color = PIGMENTS.find((p) => !used.has(p)) || PIGMENTS[calendars.length % PIGMENTS.length];
    try {
      const cal = await os.api.post(`${BASE}/calendars`, { id: newId(), name: name.trim(), color, visible: true, order: Math.max(0, ...calendars.map((c) => c.order || 0)) + 1 });
      setCalendars((list) => [...list, cal]);
      toast(`Calendar “${cal.name}” added.`);
      return cal;
    } catch (err) { toast(`Could not add the calendar: ${err.message}`, { kind: 'error' }); return null; }
  }
  async function renameCalendar(cal) {
    const name = await prompt({ title: 'Rename calendar', label: 'Name', value: cal.name, validate: (s) => (s.trim() ? null : 'A calendar needs a name.') });
    if (name && name.trim() !== cal.name) patchCalendar(cal, { name: name.trim() });
  }
  async function deleteCalendar(cal) {
    if (calendars.length <= 1) { toast('Keep at least one calendar.', { kind: 'warning' }); return; }
    const mine = Object.values(events).filter((e) => e.calendarId === cal.id);
    const ok = await confirm({
      title: `Delete “${cal.name}”?`,
      message: mine.length ? `Its ${mine.length} event${mine.length === 1 ? ' is' : 's are'} deleted too.` : 'It has no events.',
      confirmLabel: 'Delete', danger: true,
    });
    if (!ok) return;
    try {
      for (const e of mine) {
        await os.api.del(`${BASE}/events/${encodeURIComponent(e.id)}`).catch((err) => { if (err.status !== 404) throw err; });
        os.api.del(`/api/reminders?refApp=almanac&refCollection=events&refId=${encodeURIComponent(e.id)}`).catch(() => {});
      }
      await os.api.del(`${BASE}/calendars/${encodeURIComponent(cal.id)}`);
      setEvents((m) => Object.fromEntries(Object.entries(m).filter(([, e]) => e.calendarId !== cal.id)));
      setCalendars((list) => list.filter((c) => c.id !== cal.id));
      toast(`Deleted “${cal.name}”.`);
    } catch (err) { toast(`Could not delete “${cal.name}”: ${err.message}`, { kind: 'error' }); }
  }
  function exportCalendar(cal) {
    const list = Object.values(events).filter((e) => e.calendarId === cal.id);
    const blob = new Blob([toICS(cal, list)], { type: 'text/calendar' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${cal.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'calendar'}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast(`Exported ${list.length} event${list.length === 1 ? '' : 's'} from “${cal.name}”.`);
  }
  async function importCalendar() {
    const [path] = (await openFileDialog({ title: 'Import a calendar', startIn: '/Documents', accept: ['.ics'] })) || [];
    if (!path) return;
    try {
      const res = await fetch(`/api/fs/read?path=${encodeURIComponent(path)}`, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(res.status === 404 ? 'The file is gone.' : `The server said ${res.status}.`);
      const list = parseICS(await res.text());
      if (!list.length) { toast(`No events found in ${path.split('/').pop()}.`, { kind: 'warning' }); return; }
      const name = path.split('/').pop().replace(/\.ics$/i, '') || 'Imported';
      const used = new Set(calendars.map((c) => c.color));
      const cal = await os.api.post(`${BASE}/calendars`, { id: newId(), name, color: PIGMENTS.find((p) => !used.has(p)) || 'ochre', visible: true, order: Math.max(0, ...calendars.map((c) => c.order || 0)) + 1 });
      setCalendars((l) => [...l, cal]);
      const added = {};
      for (const ev of list) {
        const saved = await os.api.post(`${BASE}/events`, { ...ev, id: newId(), calendarId: cal.id });
        added[saved.id] = saved;
        if (saved.reminder !== null && saved.reminder !== undefined) syncReminder(saved);
      }
      setEvents((m) => ({ ...m, ...added }));
      const first = occurrencesAll(Object.values(added), new Date(), new Date(Date.now() + 800 * DAY_MS))[0];
      toast(`Imported ${list.length} event${list.length === 1 ? '' : 's'} into “${cal.name}”.`, first ? { action: { label: 'Show', onClick: () => { setCursor(first.key); setView('day'); } } } : {});
    } catch (err) { toast(`Could not import: ${err.message}`, { kind: 'error' }); }
  }

  // ---------- dialogs and popovers ----------
  const defaultCalendarId = () => (sortedCals.find((c) => c.visible !== false) || sortedCals[0])?.id;
  function openNew({ dayKey, start, end, allDay = false } = {}) {
    const key = dayKey || cursor;
    const s = start || defaultStart(key, new Date());
    const e = end || new Date(s.getTime() + 3600000);
    setDialog({ mode: 'new', initial: {
      title: '', calendarId: defaultCalendarId(), allDay,
      startDate: allDay ? key : toKey(s), startTime: hm(s), endDate: allDay ? key : toKey(e), endTime: hm(e),
      repeat: 'none', until: '', reminder: '', location: '', notes: '',
    } });
  }
  function openEdit(ev) {
    const e = normEvent(ev);
    const s = e.allDay ? combine(e.start, '09:00') : new Date(e.start);
    const en = e.allDay ? combine(e.end, '10:00') : new Date(e.end);
    setDialog({ mode: 'edit', id: e.id, initial: {
      title: e.title || '', calendarId: calById[e.calendarId] ? e.calendarId : defaultCalendarId(), allDay: !!e.allDay,
      startDate: e.allDay ? e.start : toKey(s), startTime: hm(s), endDate: e.allDay ? e.end : toKey(en), endTime: hm(en),
      repeat: e.repeat || 'none', until: e.until || '', reminder: e.reminder === null || e.reminder === undefined ? '' : String(e.reminder),
      location: e.location || '', notes: e.notes || '',
    } });
  }
  async function submitDialog(d) {
    const fields = {
      title: d.title.trim() || 'Untitled event', calendarId: d.calendarId, allDay: d.allDay, repeat: d.repeat,
      until: d.repeat !== 'none' && d.until ? d.until : null, reminder: d.reminder === '' ? null : Number(d.reminder),
      location: d.location.trim(), notes: d.notes,
    };
    if (d.allDay) { fields.start = d.startDate; fields.end = d.endDate; } else {
      fields.start = combine(d.startDate, d.startTime).toISOString();
      fields.end = combine(d.endDate, d.endTime).toISOString();
    }
    const existing = dialog?.mode === 'edit' ? events[dialog.id] : null;
    if (dialog?.mode === 'edit' && !existing) throw new Error('This event was deleted somewhere else.');
    const saved = await saveEvent(fields, existing);
    setDialog(null);
    const first = occurrences(saved, combine(d.startDate, '00:00'), addDays(combine(d.startDate, '00:00'), 1))[0];
    if (!existing) toast(`Added “${saved.title}” on ${F_DAY_MED.format(first ? first.start : fromKey(d.startDate))}.`);
  }

  function describeWhen(occ) {
    if (occ.allDay) {
      const last = addDays(occ.end, -1);
      return toKey(last) === occ.key ? `${F_DAY_LONG.format(occ.start)} · All day` : `${F_DAY_MED.format(occ.start)} – ${F_DAY_MED.format(last)} · All day`;
    }
    const sameDay = toKey(occ.start) === toKey(new Date(occ.end.getTime() - 1));
    return sameDay
      ? `${F_DAY_LONG.format(occ.start)} · ${formatTime(occ.start, { hour24: h24 })} – ${formatTime(occ.end, { hour24: h24 })}`
      : `${F_DAY_MED.format(occ.start)} ${formatTime(occ.start, { hour24: h24 })} – ${F_DAY_MED.format(occ.end)} ${formatTime(occ.end, { hour24: h24 })}`;
  }
  function reminderLabel(e) {
    if (e.reminder === null || e.reminder === undefined) return null;
    const list = e.allDay ? ALLDAY_REMINDERS : TIMED_REMINDERS;
    return list.find((r) => r.value === String(e.reminder))?.label || `${e.reminder} minutes before`;
  }
  function showEvent(anchor, occ) {
    const e = occ.ev;
    const cal = calById[e.calendarId];
    openPopover(anchor, (close) => html`<div class="al-pop" data-accent=${cal?.color} data-theme=${theme}>
      <div class="al-pop__head"><span class="al-dot" /><h3 class="al-pop__title">${e.title || 'Untitled event'}</h3></div>
      <p class="al-pop__when">${describeWhen(occ)}</p>
      ${e.repeat && e.repeat !== 'none' && html`<p class="al-pop__line">${REPEAT_SHORT[e.repeat]}${e.until ? `, until ${F_DAY_MED.format(fromKey(e.until))}` : ''}</p>`}
      ${e.location && html`<p class="al-pop__line">${e.location}</p>`}
      ${reminderLabel(e) && html`<p class="al-pop__line al-pop__muted">Reminder: ${reminderLabel(e)}</p>`}
      <p class="al-pop__line al-pop__muted">${cal ? cal.name : 'No calendar'}</p>
      ${e.notes && html`<p class="al-pop__notes">${e.notes}</p>`}
      <div class="al-pop__actions">
        <${Button} size="s" icon="trash" variant="danger" onClick=${() => { close(); deleteEvent(events[e.id] || e); }}>Delete<//>
        <${Button} size="s" variant="primary" data-autofocus="" onClick=${() => { close(); openEdit(events[e.id] || e); }}>Edit<//>
      </div>
      ${e.repeat && e.repeat !== 'none' && html`<p class="al-pop__hint">Edit and Delete apply to every occurrence.</p>`}
    </div>`, { placement: 'bottom-start', label: e.title || 'Event' });
  }
  function openTask(t) {
    os.openApp('docket', { taskId: t.id, task: t.id });
  }

  // ---------- navigation ----------
  function step(dir) {
    const d = fromKey(cursor);
    if (view === 'month') setCursor(toKey(new Date(d.getFullYear(), d.getMonth() + dir, Math.min(d.getDate(), new Date(d.getFullYear(), d.getMonth() + dir + 1, 0).getDate()))));
    else if (view === 'week') setCursor(addDaysKey(cursor, 7 * dir));
    else if (view === 'day') setCursor(addDaysKey(cursor, dir));
    else if (view === 'agenda') setCursor(addDaysKey(cursor, 60 * dir));
    else setCursor(toKey(new Date(d.getFullYear() + dir, d.getMonth(), 1)));
  }
  function goDay(key) { setCursor(key); setView('day'); }

  // Keys while the window is focused and nothing is being typed.
  useEffect(() => {
    if (!win.focused) return undefined;
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (isTyping(document.activeElement) || stateRef.current.dialog) return;
      if (document.querySelector('.st-dialog-backdrop, .st-menu, .st-popover')) return;
      const winEl = rootRef.current?.closest('.st-window') || rootRef.current;
      if (!winEl || (document.activeElement && document.activeElement !== document.body && !winEl.contains(document.activeElement))) return;
      const k = e.key.toLowerCase();
      if (k === 't') setCursor(toKey(new Date()));
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || k === 'k') step(-1);
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || k === 'j') step(1);
      else if (VIEW_KEYS[k]) setView(VIEW_KEYS[k]);
      else if (k === 'n') openNew({ dayKey: stateRef.current.cursor });
      else if (k === '/') { rootRef.current.querySelector('.al-search input')?.focus(); }
      else return;
      e.preventDefault();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // ---------- title ----------
  const periodLabel = useMemo(() => {
    const d = fromKey(cursor);
    if (view === 'month') return F_MONTH.format(d);
    if (view === 'year') return String(d.getFullYear());
    if (view === 'day') return F_DAY_LONG.format(d);
    if (view === 'agenda') return `${F_DAY_MED.format(d)} – ${F_DAY_MED.format(addDays(d, 59))}`;
    const s = startOfWeek(d, weekStart); const e = addDays(s, 6);
    return s.getMonth() === e.getMonth() ? `${F_MON_LONG.format(s)} ${s.getDate()}–${e.getDate()}, ${e.getFullYear()}`
      : `${F_DAY_MED.format(s)} – ${F_DAY_MED.format(e)}, ${e.getFullYear()}`;
  }, [cursor, view, weekStart]);
  useEffect(() => win.setTitle(`Almanac — ${periodLabel}`), [periodLabel]);
  useEffect(() => win.setDirty(false), []);

  // ---------- rendering helpers ----------
  const searching = query.trim() !== '';
  const searchResults = useMemo(() => {
    if (!searching) return [];
    const nowD = new Date();
    return Object.values(events).filter((e) => matchesQuery(e, query)).map((e) => {
      const next = occurrences(e, nowD, new Date(nowD.getTime() + 800 * DAY_MS))[0];
      const first = occurrences(e, new Date(-8.64e15), new Date(8.64e15), 1)[0];
      return { ev: e, occ: next || first };
    }).filter((r) => r.occ).sort((a, b) => a.occ.start - b.occ.start);
  }, [events, query, searching]);

  if (loadError) return html`<div class="al al--center"><${EmptyState} icon="calendar" title="Almanac could not load your calendar." text=${loadError} action=${{ label: 'Try again', onClick: () => location.reload() }} /></div>`;
  if (!loaded) return html`<div class="al al--center"><p class="al-muted">Loading your calendar…</p></div>`;

  const common = { events: visibleEvents, calById, theme, h24, now, weekStart, tasksByDay, showEvent, openTask, openNew, patchEvent, goDay };
  return html`<div class="al" ref=${rootRef}>
    <aside class="al-side">
      <${Button} variant="primary" icon="plus" onClick=${() => openNew({ dayKey: cursor })}>New event<//>
      <${MiniMonth} monthKey=${mini} cursor=${cursor} weekStart=${weekStart} events=${visibleEvents}
        onPick=${(k) => { setCursor(k); if (view === 'year' || view === 'agenda') setView('day'); }}
        onMonth=${(dir) => { const d = fromKey(mini); setMini(toKey(new Date(d.getFullYear(), d.getMonth() + dir, 1))); }} />
      <div class="al-side__head"><h3 class="al-side__title">Calendars</h3>
        <${IconButton} icon="plus" label="New calendar" size="s" onClick=${newCalendar} /></div>
      <ul class="al-cals">
        ${sortedCals.map((c) => html`<li key=${c.id} class="al-cal" data-accent=${c.color} data-theme=${theme}
          onContextMenu=${(e) => showContextMenu(e, calMenu(c))}>
          <${Checkbox} label=${c.name} checked=${c.visible !== false} onChange=${(v) => patchCalendar(c, { visible: v })} />
          <${IconButton} icon="more" label=${`Options for ${c.name}`} size="s" class="al-cal__more" onClick=${(e) => showContextMenu(e, calMenu(c))} />
        </li>`)}
      </ul>
      <div class="al-side__foot">
        <${Switch} label="Show tasks" checked=${showTasks} onChange=${toggleTasks} />
        <${Button} size="s" icon="download" onClick=${importCalendar}>Import .ics…<//>
      </div>
    </aside>
    <section class="al-main">
      <div class="al-bar">
        <${Button} size="s" onClick=${() => setCursor(toKey(new Date()))} title="Today (T)">Today<//>
        <${IconButton} icon="chevron-left" label=${`Previous ${view === 'agenda' ? '60 days' : view} (K or ←)`} size="s" onClick=${() => step(-1)} />
        <${IconButton} icon="chevron-right" label=${`Next ${view === 'agenda' ? '60 days' : view} (J or →)`} size="s" onClick=${() => step(1)} />
        <h2 class="al-bar__title">${periodLabel}</h2>
        <span class="al-bar__spacer" />
        <${Segmented} label="View" value=${view} onChange=${setView} options=${VIEWS} />
        <div class="al-search"><${SearchField} value=${query} onChange=${setQuery} placeholder="Search events" aria-label="Search events" /></div>
      </div>
      ${searching ? html`<${SearchResults} results=${searchResults} query=${query} calById=${calById} theme=${theme} h24=${h24}
          onPick=${(r) => { setQuery(''); goDay(r.occ.key); }} />`
        : view === 'month' ? html`<${MonthView} ...${common} cursor=${cursor} />`
          : view === 'week' ? html`<${TimeGrid} ...${common} days=${Array.from({ length: 7 }, (_, i) => toKey(addDays(startOfWeek(fromKey(cursor), weekStart), i)))} />`
            : view === 'day' ? html`<${TimeGrid} ...${common} days=${[cursor]} />`
              : view === 'agenda' ? html`<${AgendaView} ...${common} cursor=${cursor} />`
                : html`<${YearView} ...${common} cursor=${cursor} />`}
    </section>
    ${dialog && html`<${EventDialog} key=${dialog.id || 'new'} mode=${dialog.mode} initial=${dialog.initial} calendars=${sortedCals}
      onSubmit=${submitDialog} onCancel=${() => setDialog(null)} onDirty=${(v) => win.setDirty(v)}
      onDelete=${dialog.mode === 'edit' ? () => { const ev = events[dialog.id]; setDialog(null); if (ev) deleteEvent(ev); } : null} />`}
  </div>`;

  function calMenu(c) {
    return [
      { label: c.visible === false ? 'Show' : 'Hide', onClick: () => patchCalendar(c, { visible: c.visible === false }) },
      { label: 'Rename…', onClick: () => renameCalendar(c) },
      { label: 'Colour', items: PIGMENTS.map((p) => ({ label: PIGMENT_NAMES[p], checked: c.color === p, onClick: () => patchCalendar(c, { color: p }) })) },
      { label: 'Export .ics', icon: 'download', onClick: () => exportCalendar(c) },
      '-',
      { label: 'Delete calendar…', icon: 'trash', danger: true, onClick: () => deleteCalendar(c) },
    ];
  }
}

// ---------- the event dialog ----------
function EventDialog({ mode, initial, calendars, onSubmit, onCancel, onDelete, onDirty }) {
  const [d, setD] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const formId = useMemo(() => `al-form-${Math.random().toString(36).slice(2, 8)}`, []);
  const dirty = JSON.stringify(d) !== JSON.stringify(initial);
  // While the dialog holds changes, closing the window asks first.
  useEffect(() => { onDirty?.(dirty); }, [dirty]);
  useEffect(() => () => onDirty?.(false), []);
  const set = (k) => (v) => setD((x) => ({ ...x, [k]: v }));

  function setStartDate(v) {
    if (!v) return;
    setD((x) => {
      if (x.allDay) return { ...x, startDate: v, endDate: addDaysKey(v, Math.max(0, dayDiff(x.startDate, x.endDate))) };
      const dur = combine(x.endDate, x.endTime) - combine(x.startDate, x.startTime);
      const ns = combine(v, x.startTime);
      const ne = new Date(ns.getTime() + Math.max(dur, 15 * 60000));
      return { ...x, startDate: v, endDate: toKey(ne), endTime: hm(ne) };
    });
  }
  function setStartTime(v) {
    if (!v) return;
    setD((x) => {
      const dur = combine(x.endDate, x.endTime) - combine(x.startDate, x.startTime);
      const ns = combine(x.startDate, v);
      const ne = new Date(ns.getTime() + Math.max(dur, 15 * 60000));
      return { ...x, startTime: v, endDate: toKey(ne), endTime: hm(ne) };
    });
  }
  function validate() {
    if (!d.calendarId) return 'Choose a calendar.';
    if (!KEY_RE.test(d.startDate) || !KEY_RE.test(d.endDate)) return 'Enter a start and end date.';
    if (d.allDay) return d.endDate < d.startDate ? 'The event ends before it starts.' : '';
    if (!/^\d{2}:\d{2}$/.test(d.startTime) || !/^\d{2}:\d{2}$/.test(d.endTime)) return 'Enter a start and end time.';
    if (combine(d.endDate, d.endTime) <= combine(d.startDate, d.startTime)) return 'The event ends before it starts.';
    if (d.repeat !== 'none' && d.until && d.until < d.startDate) return 'The repeat ends before the first event.';
    return '';
  }
  async function submit(e) {
    e?.preventDefault?.();
    if (busy) return;
    const msg = validate();
    setError(msg);
    if (msg) return;
    setBusy(true);
    try { await onSubmit(d); } catch (err) { setError(`Could not save: ${err.message}`); setBusy(false); }
  }
  async function close() {
    if (dirty && !(await confirm({ title: mode === 'new' ? 'Discard this event?' : 'Discard your changes?', message: 'What you typed here will be lost.', confirmLabel: 'Discard', cancelLabel: 'Keep editing', danger: true }))) return;
    onCancel();
  }
  const reminders = d.allDay ? ALLDAY_REMINDERS : TIMED_REMINDERS;
  const footer = html`<div class="al-dlg__foot">
    ${onDelete && html`<${Button} variant="danger" icon="trash" onClick=${onDelete}>Delete<//>`}
    <span class="al-bar__spacer" />
    <${Button} onClick=${close}>Cancel<//>
    <${Button} variant="primary" type="submit" form=${formId} disabled=${busy}>${mode === 'new' ? 'Add event' : 'Save'}<//>
  </div>`;
  return html`<${Dialog} open title=${mode === 'new' ? 'New event' : 'Edit event'} onClose=${close} size="l" footer=${footer}>
    <form id=${formId} class="al-dlg" onSubmit=${submit}
      onKeyDown=${(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(e); }}>
      <${TextField} name="title" label="Title" value=${d.title} onChange=${set('title')} data-autofocus="" placeholder="What is happening?" class="al-dlg__wide" />
      <div class="al-dlg__row">
        <${Select} name="calendar" label="Calendar" value=${d.calendarId} onChange=${set('calendarId')} options=${calendars.map((c) => ({ value: c.id, label: c.name }))} />
        <div class="al-dlg__check"><${Checkbox} label="All day" checked=${d.allDay} onChange=${(v) => setD((x) => ({ ...x, allDay: v, reminder: x.reminder === '' || (v ? ALLDAY_REMINDERS : TIMED_REMINDERS).some((r) => r.value === x.reminder) ? x.reminder : '' }))} /></div>
      </div>
      <div class="al-dlg__row">
        <${DateField} label="Starts" value=${d.startDate} onChange=${setStartDate} />
        ${!d.allDay && html`<${TimeField} name="start-time" label="Start time" value=${d.startTime} onChange=${setStartTime} />`}
        <${DateField} label="Ends" value=${d.endDate} onChange=${(v) => v && set('endDate')(v)} />
        ${!d.allDay && html`<${TimeField} name="end-time" label="End time" value=${d.endTime} onChange=${(v) => v && set('endTime')(v)} />`}
      </div>
      <div class="al-dlg__row">
        <${Select} name="repeat" label="Repeat" value=${d.repeat} onChange=${set('repeat')} options=${REPEATS} />
        ${d.repeat !== 'none' && html`<${DateField} label="Until (optional)" value=${d.until} onChange=${set('until')} />`}
        <${Select} name="reminder" label="Reminder" value=${d.reminder} onChange=${set('reminder')} options=${reminders} />
      </div>
      <${TextField} label="Location" value=${d.location} onChange=${set('location')} class="al-dlg__wide" />
      <${TextArea} label="Notes" value=${d.notes} onChange=${set('notes')} rows=${3} class="al-dlg__wide" hint="Ctrl+Enter saves from here." />
      ${error && html`<p class="al-dlg__error" role="alert">${error}</p>`}
      <button type="submit" hidden tabindex="-1" aria-hidden="true" />
    </form>
  <//>`;
}

// ---------- mini month ----------
function MiniMonth({ monthKey, cursor, weekStart, events, onPick, onMonth }) {
  const d = fromKey(monthKey);
  const weeks = monthWeeks(d, weekStart);
  const today = toKey(new Date());
  const busy = useMemo(() => {
    const s = new Set();
    for (const o of occurrencesAll(events, weeks[0][0], addDays(weeks[weeks.length - 1][6], 1))) {
      for (let k = o.key, i = 0; i < 42 && fromKey(k) < o.end; k = addDaysKey(k, 1), i++) s.add(k);
    }
    return s;
  }, [events, monthKey, weekStart]);
  return html`<div class="al-mini" aria-label="Month navigator">
    <div class="al-mini__head">
      <${IconButton} icon="chevron-left" label="Previous month" size="s" onClick=${() => onMonth(-1)} />
      <span class="al-mini__title">${F_MONTH.format(d)}</span>
      <${IconButton} icon="chevron-right" label="Next month" size="s" onClick=${() => onMonth(1)} />
    </div>
    <div class="al-mini__grid" role="grid">
      ${weeks[0].map((day) => html`<span class="al-mini__wd" aria-hidden="true">${F_WD_NARROW.format(day)}</span>`)}
      ${weeks.flat().map((day) => {
        const k = toKey(day);
        return html`<button type="button" key=${k} class=${cx('al-mini__day', day.getMonth() !== d.getMonth() && 'is-out', k === today && 'is-today', k === cursor && 'is-cursor', busy.has(k) && 'is-busy')}
          aria-label=${F_DAY_LONG.format(day)} aria-current=${k === today ? 'date' : undefined} onClick=${() => onPick(k)}>${day.getDate()}</button>`;
      })}
    </div>
  </div>`;
}

// ---------- chips ----------
function TaskChip({ t, openTask }) {
  return html`<button type="button" class="al-task" title=${`Task: ${t.title} (opens Docket)`} onClick=${(e) => { e.stopPropagation(); openTask(t); }}
    onDblClick=${(e) => e.stopPropagation()} onPointerDown=${(e) => e.stopPropagation()}>
    <span class="al-task__box" aria-hidden="true" />${t.time ? html`<span class="al-chip__time">${t.time}</span>` : ''}<span class="al-chip__title">${t.title}</span>
  </button>`;
}

// ---------- month view ----------
function MonthView({ cursor, events, calById, theme, h24, weekStart, tasksByDay, showEvent, openTask, openNew, patchEvent, goDay }) {
  const d = fromKey(cursor);
  const weeks = monthWeeks(d, weekStart);
  const today = toKey(new Date());
  const from = weeks[0][0]; const to = addDays(weeks[weeks.length - 1][6], 1);
  const byDay = useMemo(() => {
    const m = {};
    for (const o of occurrencesAll(events, from, to)) {
      for (let k = toKey(o.start < from ? from : o.start), i = 0; i < 42 && fromKey(k) < o.end; k = addDaysKey(k, 1), i++) (m[k] ||= []).push(o);
    }
    return m;
  }, [events, cursor, weekStart]);
  const [drag, setDrag] = useState(null);
  const MAX = 3;

  function onChipDown(e, o) {
    if (e.button !== 0) return;
    e.stopPropagation();
    const start = { x: e.clientX, y: e.clientY, o, el: e.currentTarget, moved: false, over: null };
    const move = (ev) => {
      if (!start.moved && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 5) return;
      start.moved = true;
      const cell = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('[data-day]');
      start.over = cell ? cell.getAttribute('data-day') : null;
      setDrag({ id: o.ev.id, key: o.key, over: start.over });
    };
    const up = () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      setDrag(null);
      if (!start.moved) { showEvent(start.el, o); return; }
      if (!start.over || start.over === o.key) return;
      const days = dayDiff(o.key, start.over);
      const e0 = normEvent(o.ev);
      if (e0.allDay) patchEvent(o.ev, { start: addDaysKey(e0.start, days), end: addDaysKey(e0.end, days) });
      else patchEvent(o.ev, { start: shiftDays(e0.start, days), end: shiftDays(e0.end, days) });
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  }

  return html`<div class="al-month" role="grid" aria-label=${F_MONTH.format(d)} style=${`--al-weeks:${weeks.length}`}>
    <div class="al-month__wds" role="row">${weeks[0].map((day) => html`<span role="columnheader" class="al-month__wd">${F_WD.format(day)}</span>`)}</div>
    ${weeks.map((w) => html`<div class="al-month__week" role="row">
      ${w.map((day) => {
        const k = toKey(day);
        const list = byDay[k] || [];
        const tks = tasksByDay[k] || [];
        const total = list.length + tks.length;
        const shown = total > MAX ? MAX - 1 : MAX;
        return html`<div key=${k} role="gridcell" data-day=${k} class=${cx('al-month__day', day.getMonth() !== d.getMonth() && 'is-out', k === today && 'is-today', drag?.over === k && 'is-drop')}
          onDblClick=${(e) => { if (!e.target.closest('.al-chip, .al-task, button')) openNew({ dayKey: k }); }}>
          <div class="al-month__dayhead">
            <button type="button" class="al-month__num" aria-label=${`Open ${F_DAY_LONG.format(day)}`} onClick=${() => goDay(k)}>${day.getDate() === 1 ? `${F_MON_SHORT.format(day)} 1` : day.getDate()}</button>
            <button type="button" class="al-month__add" aria-label=${`New event on ${F_DAY_LONG.format(day)}`} title="New event" onClick=${() => openNew({ dayKey: k })}>+</button>
          </div>
          ${list.slice(0, shown).map((o) => html`<button type="button" key=${o.ev.id + o.key} data-ev=${o.ev.id} data-accent=${calById[o.ev.calendarId]?.color} data-theme=${theme}
            class=${cx('al-chip', o.allDay || toKey(o.start) !== toKey(new Date(o.end - 1)) ? 'al-chip--fill' : 'al-chip--dot', drag?.id === o.ev.id && drag.key === o.key && 'is-dragging')}
            onPointerDown=${(e) => onChipDown(e, o)} onClick=${(e) => { if (e.detail === 0) showEvent(e.currentTarget, o); }}>
            ${!o.allDay && toKey(o.start) === k && html`<span class="al-chip__time">${formatTime(o.start, { hour24: h24 })}</span>`}<span class="al-chip__title">${o.ev.title || 'Untitled event'}</span>
          </button>`)}
          ${tks.slice(0, Math.max(0, shown - Math.min(list.length, shown))).map((t) => html`<${TaskChip} key=${t.id} t=${t} openTask=${openTask} />`)}
          ${total > shown && html`<button type="button" class="al-month__more" onClick=${() => goDay(k)}>${total - shown} more</button>`}
        </div>`;
      })}
    </div>`)}
  </div>`;
}

function shiftDays(iso, days) {
  const d = new Date(iso);
  d.setDate(d.getDate() + days); // keeps the wall-clock time
  return d.toISOString();
}

// ---------- week and day views ----------
function TimeGrid({ days, events, calById, theme, h24, now, tasksByDay, showEvent, openTask, openNew, patchEvent, goDay }) {
  const scrollRef = useRef();
  const colsRef = useRef();
  const [drag, setDrag] = useState(null); // { kind: 'create'|'move'|'resize', ... }
  const today = toKey(now);
  const from = fromKey(days[0]); const to = fromKey(addDaysKey(days[days.length - 1], 1));
  const occs = useMemo(() => occurrencesAll(events, from, to), [events, days.join()]);
  const allDay = occs.filter((o) => o.allDay || (o.end - o.start) >= DAY_MS);
  const timed = occs.filter((o) => !(o.allDay || (o.end - o.start) >= DAY_MS));

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const target = days.includes(today) ? Math.max(0, minutesOfDay(new Date()) - 120) : 8 * 60 - 30;
    el.scrollTop = (target / 60) * HOUR_H;
    // The header and all-day rows leave room for the body's scrollbar so the columns line up.
    el.parentElement?.style.setProperty('--al-scrollbar', `${el.offsetWidth - el.clientWidth}px`);
  }, [days.join()]);

  // Segments of timed occurrences per day column, laid out side by side.
  const perDay = useMemo(() => days.map((k) => {
    const ds = fromKey(k); const de = fromKey(addDaysKey(k, 1));
    const segs = [];
    for (const o of timed) {
      if (o.start >= de || o.end <= ds) continue;
      const s = o.start < ds ? ds : o.start; const e = o.end > de ? de : o.end;
      const top = (s - ds) / 60000; const bottom = Math.max(top + 20, (e - ds) / 60000);
      segs.push({ o, top, bottom, startsHere: o.start >= ds, endsHere: o.end <= de });
    }
    return layoutDay(segs);
  }), [timed, days.join()]);

  function pointMinutes(ev, colIndex) {
    const col = colsRef.current?.children[colIndex];
    if (!col) return 0;
    const r = col.getBoundingClientRect();
    return Math.max(0, Math.min(24 * 60, ((ev.clientY - r.top) / HOUR_H) * 60));
  }
  function colAt(ev) {
    const cols = [...(colsRef.current?.children || [])];
    const i = cols.findIndex((c) => { const r = c.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX < r.right; });
    return i;
  }
  const snap = (m, s) => Math.round(m / s) * s;

  function onColDown(e, i) {
    if (e.button !== 0 || e.target.closest('.al-ev, .al-task')) return;
    e.preventDefault();
    const anchor = Math.min(24 * 60 - 30, Math.floor(pointMinutes(e, i) / 30) * 30);
    const st = { y: e.clientY, moved: false, cur: anchor };
    setDrag({ kind: 'create', col: i, a: anchor, b: anchor + 60 });
    const move = (ev) => {
      if (!st.moved && Math.abs(ev.clientY - st.y) < 6) return;
      st.moved = true;
      st.cur = Math.min(24 * 60 - 30, Math.floor(pointMinutes(ev, i) / 30) * 30);
      setDrag({ kind: 'create', col: i, a: Math.min(anchor, st.cur), b: Math.max(anchor, st.cur) + 30 });
    };
    const up = () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      setDrag(null);
      const a = st.moved ? Math.min(anchor, st.cur) : anchor;
      const b = st.moved ? Math.max(anchor, st.cur) + 30 : anchor + 60;
      const start = combine(days[i], '00:00'); start.setMinutes(a);
      const end = combine(days[i], '00:00'); end.setMinutes(b);
      openNew({ dayKey: days[i], start, end });
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  }

  function onEvDown(e, seg, i, kind) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const o = seg.o;
    const el = e.currentTarget.closest('.al-ev');
    const m0 = pointMinutes(e, i);
    const st = { x: e.clientX, y: e.clientY, moved: false, dMin: 0, dDay: 0, end: null };
    const move = (ev) => {
      if (!st.moved && Math.hypot(ev.clientX - st.x, ev.clientY - st.y) < 5) return;
      st.moved = true;
      const ci = colAt(ev);
      const m = pointMinutes(ev, ci >= 0 ? ci : i);
      if (kind === 'resize') {
        const endMin = Math.max(seg.top + 15, snap(m, 15));
        st.end = endMin;
        setDrag({ kind, id: o.ev.id, key: o.key, col: i, top: seg.top, bottom: endMin });
      } else {
        st.dMin = snap(m - m0, 15);
        st.dDay = ci >= 0 ? ci - i : 0;
        setDrag({ kind, id: o.ev.id, key: o.key, col: i + st.dDay, top: seg.top + st.dMin, bottom: seg.bottom + st.dMin });
      }
    };
    const up = () => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      setDrag(null);
      if (!st.moved) { showEvent(el, o); return; }
      const e0 = normEvent(o.ev);
      if (kind === 'resize') {
        const dayStart = combine(days[i], '00:00');
        const newEnd = new Date(dayStart); newEnd.setMinutes(st.end);
        const delta = newEnd - o.end;
        if (delta) patchEvent(o.ev, { end: new Date(new Date(e0.end).getTime() + delta).toISOString() });
      } else if (st.dMin || st.dDay) {
        const shift = (iso) => { const d = new Date(iso); d.setDate(d.getDate() + st.dDay); d.setMinutes(d.getMinutes() + st.dMin); return d.toISOString(); };
        patchEvent(o.ev, { start: shift(e0.start), end: shift(e0.end) });
      }
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  }
  function onEvKey(e, seg) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showEvent(e.currentTarget, seg.o); }
  }

  const nowMin = minutesOfDay(now);
  return html`<div class=${cx('al-grid', days.length === 1 && 'al-grid--day')} style=${`--al-cols:${days.length}; --al-hour:${HOUR_H}px`}>
    <div class="al-grid__head">
      <span class="al-grid__gutter" />
      ${days.map((k) => {
        const day = fromKey(k);
        return html`<button type="button" key=${k} class=${cx('al-grid__dayname', k === today && 'is-today')} onClick=${() => goDay(k)} aria-label=${`Open ${F_DAY_LONG.format(day)}`}>
          <span class="al-grid__wd">${F_WD.format(day)}</span> <span class="al-grid__num">${day.getDate()}</span></button>`;
      })}
    </div>
    <div class="al-grid__allday">
      <span class="al-grid__gutter al-grid__gutter--label">All day</span>
      ${days.map((k) => {
        const ds = fromKey(k); const de = fromKey(addDaysKey(k, 1));
        const list = allDay.filter((o) => o.start < de && o.end > ds);
        const tks = tasksByDay[k] || [];
        return html`<div key=${k} class="al-grid__alldaycell" onDblClick=${(e) => { if (e.target === e.currentTarget) openNew({ dayKey: k, allDay: true }); }}>
          ${list.map((o) => html`<button type="button" key=${o.ev.id + o.key} data-ev=${o.ev.id} data-accent=${calById[o.ev.calendarId]?.color} data-theme=${theme}
            class="al-chip al-chip--fill" onClick=${(e) => showEvent(e.currentTarget, o)}><span class="al-chip__title">${o.ev.title || 'Untitled event'}</span></button>`)}
          ${tks.map((t) => html`<${TaskChip} key=${t.id} t=${t} openTask=${openTask} />`)}
        </div>`;
      })}
    </div>
    <div class="al-grid__scroll" ref=${scrollRef}>
      <div class="al-grid__body">
        <div class="al-grid__hours" aria-hidden="true">
          ${Array.from({ length: 24 }, (_, h) => html`<span class="al-grid__hour" style=${`top:${h * HOUR_H}px`}>${h === 0 ? '' : formatTime(combine(days[0], `${String(h).padStart(2, '0')}:00`), { hour24: h24 })}</span>`)}
        </div>
        <div class="al-grid__cols" ref=${colsRef}>
          ${days.map((k, i) => html`<div key=${k} class=${cx('al-grid__col', k === today && 'is-today')} data-day=${k}
            onPointerDown=${(e) => onColDown(e, i)} title="Click for a one-hour event, or drag for a longer one">
            ${perDay[i].map((seg) => {
              const o = seg.o;
              const dragging = drag && drag.id === o.ev.id && drag.key === o.key && drag.kind !== 'create';
              const short = seg.bottom - seg.top < 40;
              return html`<div key=${o.ev.id + o.key} data-ev=${o.ev.id} role="button" tabindex="0" data-accent=${calById[o.ev.calendarId]?.color} data-theme=${theme}
                class=${cx('al-ev', short && 'al-ev--short', dragging && 'is-ghost')}
                aria-label=${`${o.ev.title || 'Untitled event'}, ${formatTime(o.start, { hour24: h24 })} to ${formatTime(o.end, { hour24: h24 })}`}
                style=${`top:${(seg.top / 60) * HOUR_H}px; height:${((seg.bottom - seg.top) / 60) * HOUR_H - 2}px; left:calc(${(seg.col / seg.cols) * 100}% + 2px); width:calc(${100 / seg.cols}% - 4px)`}
                onPointerDown=${(e) => onEvDown(e, seg, i, 'move')} onKeyDown=${(e) => onEvKey(e, seg)}>
                <span class="al-ev__title">${o.ev.title || 'Untitled event'}</span>
                <span class="al-ev__time">${formatTime(o.start, { hour24: h24 })} – ${formatTime(o.end, { hour24: h24 })}${o.ev.location ? ` · ${o.ev.location}` : ''}</span>
                ${seg.endsHere && html`<span class="al-ev__resize" title="Drag to change the length" onPointerDown=${(e) => onEvDown(e, seg, i, 'resize')} />`}
              </div>`;
            })}
            ${drag && drag.kind !== 'create' && drag.col === i && (() => {
              const o = occs.find((x) => x.ev.id === drag.id && x.key === drag.key);
              if (!o) return null;
              const ds = combine(k, '00:00');
              const s = new Date(ds); s.setMinutes(drag.top); const en = new Date(ds); en.setMinutes(drag.bottom);
              return html`<div class="al-ev al-ev--drag" data-accent=${calById[o.ev.calendarId]?.color} data-theme=${theme}
                style=${`top:${(drag.top / 60) * HOUR_H}px; height:${((drag.bottom - drag.top) / 60) * HOUR_H - 2}px; left:2px; right:2px`}>
                <span class="al-ev__title">${o.ev.title || 'Untitled event'}</span><span class="al-ev__time">${formatTime(s, { hour24: h24 })} – ${formatTime(en, { hour24: h24 })}</span></div>`;
            })()}
            ${drag && drag.kind === 'create' && drag.col === i && (() => {
              const ds = combine(k, '00:00');
              const s = new Date(ds); s.setMinutes(drag.a); const en = new Date(ds); en.setMinutes(drag.b);
              return html`<div class="al-ev al-ev--new" style=${`top:${(drag.a / 60) * HOUR_H}px; height:${((drag.b - drag.a) / 60) * HOUR_H - 2}px; left:2px; right:2px`}>
                <span class="al-ev__time">${formatTime(s, { hour24: h24 })} – ${formatTime(en, { hour24: h24 })}</span></div>`;
            })()}
            ${k === today && html`<div class="al-now" style=${`top:${(nowMin / 60) * HOUR_H}px`} aria-label=${`Now, ${formatTime(now, { hour24: h24 })}`}><span class="al-now__dot" /></div>`}
          </div>`)}
        </div>
      </div>
    </div>
  </div>`;
}

// ---------- agenda ----------
function AgendaView({ cursor, events, calById, theme, h24, tasksByDay, showEvent, openTask, openNew }) {
  const from = fromKey(cursor); const to = addDays(from, 60);
  const groups = useMemo(() => {
    const m = new Map();
    for (const o of occurrencesAll(events, from, to)) {
      const k = toKey(o.start < from ? from : o.start);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(o);
    }
    for (const [k, list] of Object.entries(tasksByDay)) {
      if (k < cursor || k >= toKey(to)) continue;
      if (!m.has(k)) m.set(k, []);
      for (const t of list) m.get(k).push({ task: t });
    }
    return [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  }, [events, cursor, tasksByDay]);
  const today = toKey(new Date());
  if (!groups.length) return html`<div class="al-agenda al--center"><${EmptyState} icon="calendar" title="Nothing in the next 60 days." text="Events you add show here, one day at a time." action=${{ label: 'New event', onClick: () => openNew({ dayKey: cursor }) }} /></div>`;
  return html`<div class="al-agenda">
    ${groups.map(([k, list]) => html`<section key=${k} class="al-agenda__day">
      <h3 class=${cx('al-agenda__date', k === today && 'is-today')}>${k === today ? 'Today · ' : k === addDaysKey(today, 1) ? 'Tomorrow · ' : ''}${F_DAY_LONG.format(fromKey(k))}</h3>
      <ul class="al-agenda__list">
        ${list.map((x) => x.task ? html`<li key=${'t' + x.task.id} class="al-agenda__row"><span class="al-agenda__time">${x.task.time || 'Task'}</span><${TaskChip} t=${x.task} openTask=${openTask} /></li>`
          : html`<li key=${x.ev.id + x.key} class="al-agenda__row">
            <span class="al-agenda__time">${x.allDay ? 'All day' : `${formatTime(x.start, { hour24: h24 })} – ${formatTime(x.end, { hour24: h24 })}`}</span>
            <button type="button" data-ev=${x.ev.id} class="al-agenda__ev" data-accent=${calById[x.ev.calendarId]?.color} data-theme=${theme} onClick=${(e) => showEvent(e.currentTarget, x)}>
              <span class="al-dot" /><span class="al-agenda__title">${x.ev.title || 'Untitled event'}</span>
              ${x.ev.location && html`<span class="al-agenda__loc">${x.ev.location}</span>`}
              ${x.ev.repeat && x.ev.repeat !== 'none' && html`<span class="al-agenda__loc">${REPEAT_SHORT[x.ev.repeat]}</span>`}
            </button></li>`)}
      </ul>
    </section>`)}
  </div>`;
}

// ---------- year ----------
function YearView({ cursor, events, weekStart, goDay }) {
  const y = fromKey(cursor).getFullYear();
  const today = toKey(new Date());
  const busy = useMemo(() => {
    const s = new Set();
    for (const o of occurrencesAll(events, new Date(y, 0, 1), new Date(y + 1, 0, 1))) s.add(o.key);
    return s;
  }, [events, y]);
  return html`<div class="al-year">
    ${Array.from({ length: 12 }, (_, m) => {
      const first = new Date(y, m, 1);
      const weeks = monthWeeks(first, weekStart);
      return html`<div key=${m} class="al-year__month">
        <h3 class="al-year__title">${F_MON_LONG.format(first)}</h3>
        <div class="al-mini__grid">
          ${weeks[0].map((day) => html`<span class="al-mini__wd" aria-hidden="true">${F_WD_NARROW.format(day)}</span>`)}
          ${weeks.flat().map((day) => {
            const k = toKey(day);
            if (day.getMonth() !== m) return html`<span class="al-mini__day is-blank" />`;
            return html`<button type="button" class=${cx('al-mini__day', k === today && 'is-today', busy.has(k) && 'is-busy')} aria-label=${F_DAY_LONG.format(day)} onClick=${() => goDay(k)}>${day.getDate()}</button>`;
          })}
        </div>
      </div>`;
    })}
  </div>`;
}

// ---------- search ----------
function SearchResults({ results, query, calById, theme, h24, onPick }) {
  if (!results.length) return html`<div class="al-agenda al--center"><${EmptyState} icon="search" title=${`No events match “${query.trim()}”.`} text="Search looks in titles, places and notes." /></div>`;
  return html`<div class="al-agenda">
    <h3 class="al-agenda__date">${results.length === 1 ? '1 event matches' : `${results.length} events match`} “${query.trim()}”</h3>
    <ul class="al-agenda__list">
      ${results.map((r) => html`<li key=${r.ev.id} class="al-agenda__row">
        <span class="al-agenda__time">${F_DAY_MED.format(r.occ.start)}${r.occ.allDay ? '' : ` ${formatTime(r.occ.start, { hour24: h24 })}`}</span>
        <button type="button" class="al-agenda__ev" data-accent=${calById[r.ev.calendarId]?.color} data-theme=${theme} onClick=${() => onPick(r)}>
          <span class="al-dot" /><span class="al-agenda__title">${r.ev.title || 'Untitled event'}</span>
          ${r.ev.location && html`<span class="al-agenda__loc">${r.ev.location}</span>`}
          ${r.ev.notes && html`<span class="al-agenda__loc al-agenda__notes">${r.ev.notes}</span>`}
        </button></li>`)}
    </ul>
  </div>`;
}
