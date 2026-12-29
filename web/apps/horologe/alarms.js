// Alarms pane. Alarms live in /api/data/horologe/alarms ({ id, time, label, days, on }); each one is
// mirrored as server reminders (PUT /api/reminders/by-ref) so it rings as a notification even when
// Horologe is closed. While Horologe is open a fired alarm also chimes, with Stop and Snooze.
import { html, useEffect, useRef, useState } from '/os/lib.js';
import { Button, IconButton, Switch, TextField, TimeField, EmptyState, confirm, toast } from '/ui/index.js';
import { clientId } from '/os/api.js';
import { DAYS, reminderPlan, nextOccurrence, daysText, untilText, alarmIdOf, repeatKind, parseHM } from './alarm-model.js';
import { startChime } from './chime.js';
import { useNow, useH24 } from './clock.js';

const API = '/api/data/horologe/alarms';
const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const ref = (id) => ({ app: 'horologe', collection: 'alarms', id });

export function hm(time, h24) {
  const p = parseHM(time);
  if (!p) return time;
  return new Date(2000, 0, 1, p.h, p.m).toLocaleTimeString(h24 ? 'en-GB' : 'en-US', { hour: h24 ? '2-digit' : 'numeric', minute: '2-digit', hourCycle: h24 ? 'h23' : 'h12' });
}

async function syncReminders(os, alarm) {
  const title = (alarm.label || '').trim() || 'Alarm';
  await Promise.all(reminderPlan(alarm).map((p) => os.api.put('/api/reminders/by-ref', {
    ref: ref(p.refId),
    at: p.at ? p.at.toISOString() : null,
    title,
    body: `Alarm at ${alarm.time} · ${daysText(alarm.days)}`,
    repeat: p.repeat,
    tz: tz(),
  })));
}

const blank = () => {
  const d = new Date(Date.now() + 60 * 60000);
  return { time: `${String(d.getHours()).padStart(2, '0')}:00`, label: '', days: [], on: true };
};

export default function AlarmsPane({ os, win, active, show }) {
  const [items, setItems] = useState(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [ringing, setRinging] = useState(null);
  const itemsRef = useRef([]);
  const stopRef = useRef(null);
  const now = useNow(active, 30000);
  const h24 = useH24(os);
  itemsRef.current = items || [];

  async function load() {
    try {
      const r = await os.api.get(API);
      setItems(r.items.sort((a, b) => String(a.time).localeCompare(String(b.time))));
      return r.items;
    } catch (e) {
      setItems((v) => v || []);
      toast(`Could not load your alarms: ${e.message}`, { kind: 'error' });
      return [];
    }
  }

  useEffect(() => {
    (async () => {
      const list = await load();
      // A one-time alarm that rang while Horologe was closed is now off.
      try {
        const { items: rems } = await os.api.get('/api/reminders?refApp=horologe&refCollection=alarms');
        for (const a of list) {
          if (!a.on || repeatKind(a.days) !== 'none') continue;
          const r = rems.find((x) => x.ref && x.ref.id === a.id);
          if (r && r.status === 'fired') {
            const it = await os.api.patch(`${API}/${a.id}`, { on: false });
            setItems((v) => (v || []).map((x) => (x.id === it.id ? it : x)));
          }
        }
      } catch {}
    })();
    const offData = os.events.on('data.changed', (e) => {
      if (e.app === 'horologe' && e.collection === 'alarms' && e.origin !== clientId) load();
    });
    const offFired = os.events.on('reminder.fired', (r) => {
      const rf = r && r.ref;
      if (!rf || rf.app !== 'horologe' || rf.collection !== 'alarms') return;
      const id = alarmIdOf(rf.id);
      const alarm = itemsRef.current.find((a) => a.id === id);
      setRinging({ id, label: (alarm && alarm.label) || r.title || 'Alarm', time: alarm ? alarm.time : '', snooze: /-snooze$/.test(rf.id) });
      show('alarms');
      if (stopRef.current) stopRef.current();
      stopRef.current = startChime(60000);
      if (alarm && alarm.on && repeatKind(alarm.days) === 'none' && !/-snooze$/.test(rf.id)) {
        os.api.patch(`${API}/${id}`, { on: false }).then((it) => setItems((v) => (v || []).map((x) => (x.id === id ? it : x)))).catch(() => {});
      }
    });
    return () => {
      offData();
      offFired();
      if (stopRef.current) stopRef.current();
    };
  }, []);

  function stopRing() {
    if (stopRef.current) stopRef.current();
    stopRef.current = null;
    setRinging(null);
  }

  async function snooze() {
    const r = ringing;
    stopRing();
    const at = new Date(Date.now() + 10 * 60000);
    try {
      await os.api.put('/api/reminders/by-ref', { ref: ref(`${r.id}-snooze`), at: at.toISOString(), title: `${r.label} (snoozed)`, body: 'Snoozed for 10 minutes', repeat: 'none', tz: tz() });
      toast(`Snoozed until ${hm(`${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')}`, h24)}.`);
    } catch (e) {
      toast(`Could not snooze: ${e.message}`, { kind: 'error' });
    }
  }

  async function save(e) {
    e && e.preventDefault();
    const d = draft;
    if (!parseHM(d.time)) {
      setError('Choose a time for the alarm.');
      return;
    }
    const body = { time: d.time, label: d.label.trim(), days: d.days, on: d.id ? d.on : true };
    try {
      const item = d.id ? await os.api.put(`${API}/${d.id}`, body) : await os.api.post(API, body);
      await syncReminders(os, item);
      setItems((v) => [...(v || []).filter((x) => x.id !== item.id), item].sort((a, b) => a.time.localeCompare(b.time)));
      setDraft(null);
      setError('');
      const next = nextOccurrence(item.time, item.days);
      if (item.on && next) toast(`Alarm set for ${hm(item.time, h24)}, ${untilText(next)}.`);
    } catch (err) {
      setError(`Could not save the alarm: ${err.message}`);
    }
  }

  async function toggle(a, on) {
    const prev = items;
    setItems((v) => v.map((x) => (x.id === a.id ? { ...x, on } : x)));
    try {
      const item = await os.api.patch(`${API}/${a.id}`, { on });
      await syncReminders(os, item);
      if (!on) await os.api.put('/api/reminders/by-ref', { ref: ref(`${a.id}-snooze`), at: null });
    } catch (e) {
      setItems(prev);
      toast(`Could not switch the alarm ${on ? 'on' : 'off'}: ${e.message}`, { kind: 'error' });
    }
  }

  async function remove(a) {
    const ok = await confirm({ title: `Delete the ${hm(a.time, h24)} alarm?`, message: a.label ? `“${a.label}” will not ring again.` : 'It will not ring again.', confirmLabel: 'Delete', danger: true });
    if (!ok) return;
    try {
      await os.api.del(`${API}/${a.id}`);
      await syncReminders(os, { ...a, on: false });
      await os.api.put('/api/reminders/by-ref', { ref: ref(`${a.id}-snooze`), at: null });
      setItems((v) => v.filter((x) => x.id !== a.id));
    } catch (e) {
      toast(`Could not delete the alarm: ${e.message}`, { kind: 'error' });
    }
  }

  const setD = (patch) => setDraft((d) => ({ ...d, ...patch }));
  const toggleDay = (n) => setD({ days: draft.days.includes(n) ? draft.days.filter((x) => x !== n) : [...draft.days, n] });

  return html`<div class="hz-alarms">
    ${ringing && html`<div class="hz-ring" role="alertdialog" aria-label="Alarm ringing">
      <div class="hz-ring-text"><strong>${ringing.label}</strong><span>${ringing.time ? hm(ringing.time, h24) : ''}${ringing.snooze ? ' · snoozed' : ''}</span></div>
      <${Button} variant="primary" onClick=${stopRing}>Stop<//>
      <${Button} onClick=${snooze}>Snooze 10 minutes<//>
    </div>`}
    <div class="hz-alarms-bar">
      <h2 class="hz-h">Alarms</h2>
      ${!draft && html`<${Button} variant="primary" icon="plus" onClick=${() => { setDraft(blank()); setError(''); }}>New alarm<//>`}
    </div>
    ${draft && html`<form class="hz-alarm-form" onSubmit=${save} onKeyDown=${(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setDraft(null); setError(''); } }}>
      <div class="hz-alarm-fields">
        <${TimeField} label="Time" value=${draft.time} onChange=${(v) => setD({ time: v })} data-autofocus="" />
        <${TextField} label="Label" value=${draft.label} onChange=${(v) => setD({ label: v })} placeholder="Wake up" />
      </div>
      <fieldset class="hz-days"><legend>Repeat on</legend>
        ${DAYS.map((x) => html`<button type="button" key=${x.d} class=${'hz-day' + (draft.days.includes(x.d) ? ' is-on' : '')}
          aria-pressed=${String(draft.days.includes(x.d))} aria-label=${x.long} onClick=${() => toggleDay(x.d)}>${x.short}</button>`)}
        <span class="hz-days-text">${daysText(draft.days)}</span>
      </fieldset>
      ${error && html`<p class="hz-error" role="alert">${error}</p>`}
      <div class="hz-form-actions">
        <${Button} onClick=${() => { setDraft(null); setError(''); }}>Cancel<//>
        <${Button} type="submit" variant="primary">${draft.id ? 'Save alarm' : 'Set alarm'}<//>
      </div>
    </form>`}
    ${items && items.length === 0 && !draft && html`<${EmptyState} icon="alarm" title="No alarms yet"
      text="An alarm rings as a notification even when Horologe is closed." action=${{ label: 'New alarm', onClick: () => setDraft(blank()) }} />`}
    <ul class="hz-alarm-list" aria-label="Your alarms">
      ${(items || []).map((a) => {
        const next = a.on ? nextOccurrence(a.time, a.days, now) : null;
        return html`<li key=${a.id} class=${'hz-alarm' + (a.on ? '' : ' is-off')}>
          <button type="button" class="hz-alarm-main" onClick=${() => { setDraft({ ...a, label: a.label || '', days: a.days || [] }); setError(''); }} aria-label=${`Edit the ${hm(a.time, h24)} alarm`}>
            <span class="hz-alarm-time">${hm(a.time, h24)}</span>
            <span class="hz-alarm-meta"><strong>${a.label || 'Alarm'}</strong><span>${daysText(a.days)}${next ? ` · rings ${untilText(next, now)}` : ' · off'}</span></span>
          </button>
          <${Switch} label=${a.on ? 'On' : 'Off'} checked=${!!a.on} onChange=${(v) => toggle(a, v)} />
          <${IconButton} icon="trash" label=${`Delete the ${hm(a.time, h24)} alarm`} onClick=${() => remove(a)} />
        </li>`;
      })}
    </ul>
  </div>`;
}
