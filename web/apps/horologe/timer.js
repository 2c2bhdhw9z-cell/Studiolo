// Timer pane. The timer's state is kept on the server (/api/data/horologe/timer/current) and a
// running timer has a server reminder at its end, so it fires even when the window is closed.
import { html, useEffect, useRef, useState } from '/os/lib.js';
import { Button, TextField, ProgressBar, toast } from '/ui/index.js';
import { clientId } from '/os/api.js';
import { startChime } from './chime.js';
import { useH24 } from './clock.js';

const API = '/api/data/horologe/timer/current';
const REF = { app: 'horologe', collection: 'timer', id: 'current' };
const PRESETS = [1, 3, 5, 10, 15, 25];
const tz = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function clockText(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}
const lengthText = (ms) => {
  const s = Math.round(ms / 1000);
  const m = Math.floor(s / 60);
  return [m ? `${m} min` : '', s % 60 ? `${s % 60} s` : ''].filter(Boolean).join(' ') || '0 s';
};

// Minutes and seconds typed by the person -> { ms } or { error } in plain words.
export function parseDuration(mins, secs) {
  const ms = String(mins).trim();
  const ss = String(secs).trim();
  if ((ms && !/^-?\d+(\.\d+)?$/.test(ms)) || (ss && !/^-?\d+(\.\d+)?$/.test(ss))) return { error: 'Minutes and seconds must be numbers.' };
  const m = Number(ms || 0);
  const s = Number(ss || 0);
  if (m < 0 || s < 0) return { error: 'A timer cannot run backwards: use numbers above zero.' };
  const total = Math.round((m * 60 + s) * 1000);
  if (total <= 0) return { error: 'Set a time longer than zero.' };
  if (total > 24 * 3600 * 1000) return { error: 'A timer can run for at most 24 hours.' };
  return { ms: total };
}

export default function TimerPane({ os, active, show }) {
  const [st, setSt] = useState({ state: 'idle', durationMs: 5 * 60000, remainingMs: 5 * 60000, endAt: null });
  const [mins, setMins] = useState('5');
  const [secs, setSecs] = useState('0');
  const [error, setError] = useState('');
  const [ringing, setRinging] = useState(false);
  const [, setTick] = useState(0);
  const stRef = useRef(st);
  const stopRef = useRef(null);
  const h24 = useH24(os);
  stRef.current = st;

  useEffect(() => {
    (async () => {
      try {
        const it = await os.api.get(API);
        if (it.state === 'running' && Date.parse(it.endAt) <= Date.now()) {
          const done = { ...it, state: 'done', remainingMs: 0, finishedAt: it.endAt, endAt: null };
          setSt(done);
          os.api.put(API, strip(done)).catch(() => {});
        } else setSt(it);
      } catch (e) {
        if (e.status !== 404) toast(`Could not load the timer: ${e.message}`, { kind: 'error' });
      }
    })();
    const off = os.events.on('data.changed', (e) => {
      if (e.app === 'horologe' && e.collection === 'timer' && e.origin !== clientId && e.item) setSt(e.item);
    });
    return () => {
      off();
      if (stopRef.current) stopRef.current();
    };
  }, []);

  useEffect(() => {
    if (st.state !== 'running') return undefined;
    const iv = setInterval(() => {
      if (Date.now() >= Date.parse(stRef.current.endAt)) finish();
      else setTick((n) => n + 1);
    }, 200);
    return () => clearInterval(iv);
  }, [st.state, st.endAt]);

  const strip = (s) => ({ state: s.state, durationMs: s.durationMs, remainingMs: s.remainingMs, endAt: s.endAt || null, finishedAt: s.finishedAt || null });

  async function save(s, reminder) {
    setSt(s);
    try {
      await os.api.put(API, strip(s));
      if (reminder !== undefined) {
        await os.api.put('/api/reminders/by-ref', { ref: REF, at: reminder ? s.endAt : null, title: 'Timer done', body: `Your ${lengthText(s.durationMs)} timer has finished.`, repeat: 'none', tz: tz() });
      }
    } catch (e) {
      toast(`Could not save the timer: ${e.message}`, { kind: 'error' });
    }
  }

  function finish() {
    const s = stRef.current;
    if (s.state !== 'running') return;
    save({ ...s, state: 'done', remainingMs: 0, finishedAt: s.endAt, endAt: null });
    setRinging(true);
    show('timer');
    if (stopRef.current) stopRef.current();
    stopRef.current = startChime(30000);
  }
  function stopRing() {
    if (stopRef.current) stopRef.current();
    stopRef.current = null;
    setRinging(false);
  }
  function start(ms) {
    stopRing();
    setError('');
    save({ state: 'running', durationMs: ms, remainingMs: ms, endAt: new Date(Date.now() + ms).toISOString(), finishedAt: null }, true);
  }
  function startFromFields(e) {
    e && e.preventDefault();
    const r = parseDuration(mins, secs);
    if (r.error) {
      setError(r.error);
      return;
    }
    start(r.ms);
  }
  const pause = () => save({ ...st, state: 'paused', remainingMs: Math.max(0, Date.parse(st.endAt) - Date.now()), endAt: null }, false);
  const resume = () => save({ ...st, state: 'running', endAt: new Date(Date.now() + st.remainingMs).toISOString() }, true);
  function reset() {
    stopRing();
    save({ state: 'idle', durationMs: st.durationMs, remainingMs: st.durationMs, endAt: null, finishedAt: null }, false);
  }

  const remaining = st.state === 'running' ? Math.max(0, Date.parse(st.endAt) - Date.now()) : st.state === 'done' ? 0 : st.state === 'paused' ? st.remainingMs : st.durationMs;
  const fraction = st.durationMs ? remaining / st.durationMs : 0;
  const finishedAt = st.finishedAt ? new Date(st.finishedAt).toLocaleTimeString(h24 ? 'en-GB' : 'en-US', { hour: h24 ? '2-digit' : 'numeric', minute: '2-digit', hourCycle: h24 ? 'h23' : 'h12' }) : '';
  const idle = st.state === 'idle' || st.state === 'done';

  return html`<div class="hz-timer">
    <div class=${'hz-countdown' + (st.state === 'done' ? ' is-done' : '')} role="timer" aria-live="off">${clockText(remaining)}</div>
    <${ProgressBar} value=${fraction} label="Time left" />
    <p class="hz-timer-state">${st.state === 'running' ? `Running · ends at ${new Date(st.endAt).toLocaleTimeString(h24 ? 'en-GB' : 'en-US', { hour: h24 ? '2-digit' : 'numeric', minute: '2-digit', second: '2-digit', hourCycle: h24 ? 'h23' : 'h12' })}`
      : st.state === 'paused' ? 'Paused' : st.state === 'done' ? `Time is up · finished at ${finishedAt}` : `Ready: ${lengthText(st.durationMs)}`}</p>
    ${ringing && html`<div class="hz-ring" role="alertdialog" aria-label="Timer finished"><div class="hz-ring-text"><strong>Time is up</strong><span>${lengthText(st.durationMs)} timer</span></div>
      <${Button} variant="primary" onClick=${stopRing}>Stop<//></div>`}
    <div class="hz-timer-actions">
      ${st.state === 'running' && html`<${Button} variant="primary" onClick=${pause}>Pause<//>`}
      ${st.state === 'paused' && html`<${Button} variant="primary" onClick=${resume}>Resume<//>`}
      ${st.state !== 'idle' && html`<${Button} onClick=${reset}>Reset<//>`}
    </div>
    ${idle && html`<div class="hz-presets" role="group" aria-label="Presets">
      ${PRESETS.map((m) => html`<${Button} key=${m} size="s" onClick=${() => { setMins(String(m)); setSecs('0'); start(m * 60000); }}>${m} min<//>`)}
    </div>
    <form class="hz-timer-form" onSubmit=${startFromFields}>
      <${TextField} label="Minutes" value=${mins} onChange=${(v) => { setMins(v); setError(''); }} inputmode="numeric" />
      <${TextField} label="Seconds" value=${secs} onChange=${(v) => { setSecs(v); setError(''); }} inputmode="numeric" />
      <${Button} type="submit" variant="primary">Start<//>
    </form>
    ${error && html`<p class="hz-error" role="alert">${error}</p>`}`}
    <p class="hz-hint">A running timer keeps going when you close Horologe; you get a notification when it ends.</p>
  </div>`;
}
