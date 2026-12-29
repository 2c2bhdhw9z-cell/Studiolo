// Stopwatch pane: times come from timestamps (Date.now), never from counting ticks.
// State is kept on the server (/api/data/horologe/stopwatch/current), so a reload keeps it.
import { html, useEffect, useRef, useState } from '/os/lib.js';
import { Button, Badge, toast } from '/ui/index.js';
import { clientId } from '/os/api.js';

const API = '/api/data/horologe/stopwatch/current';
const EMPTY = { running: false, startedAt: null, baseMs: 0, laps: [] };

export function swText(ms) {
  const cs = Math.floor(Math.max(0, ms) / 10);
  const h = Math.floor(cs / 360000);
  const m = Math.floor((cs % 360000) / 6000);
  const s = Math.floor((cs % 6000) / 100);
  const p = (n) => String(n).padStart(2, '0');
  return `${h ? `${h}:` : ''}${p(m)}:${p(s)}.${p(cs % 100)}`;
}
export const elapsedOf = (st, now = Date.now()) => st.baseMs + (st.running ? now - st.startedAt : 0);

export default function StopwatchPane({ os, win, active }) {
  const [st, setSt] = useState(EMPTY);
  const [, setFrame] = useState(0);
  const stRef = useRef(st);
  stRef.current = st;

  useEffect(() => {
    os.api.get(API).then((it) => setSt({ ...EMPTY, ...it }), (e) => { if (e.status !== 404) toast(`Could not load the stopwatch: ${e.message}`, { kind: 'error' }); });
    return os.events.on('data.changed', (e) => {
      if (e.app === 'horologe' && e.collection === 'stopwatch' && e.origin !== clientId && e.item) setSt({ ...EMPTY, ...e.item });
    });
  }, []);

  useEffect(() => {
    if (!st.running || !active) return undefined;
    let raf;
    const loop = () => {
      setFrame((n) => n + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [st.running, active]);

  function put(s) {
    setSt(s);
    os.api.put(API, { running: s.running, startedAt: s.startedAt, baseMs: s.baseMs, laps: s.laps }).catch((e) => toast(`Could not save the stopwatch: ${e.message}`, { kind: 'error' }));
  }
  const start = () => { const s = stRef.current; if (!s.running) put({ ...s, running: true, startedAt: Date.now() }); };
  const stop = () => { const s = stRef.current; if (s.running) put({ ...s, running: false, startedAt: null, baseMs: elapsedOf(s) }); };
  const lap = () => { const s = stRef.current; if (s.running) put({ ...s, laps: [...s.laps, elapsedOf(s)] }); };
  const reset = () => put(EMPTY);

  useEffect(() => {
    if (!active || !win.focused) return undefined;
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      const t = e.target;
      if (t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) return;
      const k = e.key.toLowerCase();
      // The stopwatch's own buttons keep their native Space; anywhere else Space starts and stops.
      if (k === ' ' && t.closest && t.closest('.hz-sw button')) return;
      if (k === ' ') { e.preventDefault(); stRef.current.running ? stop() : start(); }
      else if (k === 'l') { e.preventDefault(); lap(); }
      else if (k === 'r' && !stRef.current.running) { e.preventDefault(); reset(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, win.focused]);

  const total = elapsedOf(st);
  const splits = st.laps.map((t, i) => t - (i ? st.laps[i - 1] : 0));
  const fastest = splits.length > 1 ? Math.min(...splits) : null;
  const slowest = splits.length > 1 ? Math.max(...splits) : null;

  return html`<div class="hz-sw">
    <div class="hz-sw-time" role="timer" aria-live="off">${swText(total)}</div>
    ${st.running && html`<div class="hz-sw-lapnow">Lap ${st.laps.length + 1}: ${swText(total - (st.laps.length ? st.laps[st.laps.length - 1] : 0))}</div>`}
    <div class="hz-sw-actions">
      ${st.running
        ? html`<${Button} variant="primary" onClick=${stop}>Stop<//><${Button} onClick=${lap}>Lap<//>`
        : html`<${Button} variant="primary" onClick=${start}>${total > 0 ? 'Resume' : 'Start'}<//><${Button} onClick=${reset} disabled=${total === 0 && !st.laps.length}>Reset<//>`}
    </div>
    <p class="hz-hint">Keys: Space starts and stops, L marks a lap, R resets.</p>
    ${st.laps.length > 0 && html`<table class="hz-laps">
      <thead><tr><th scope="col">Lap</th><th scope="col">Split</th><th scope="col">Total</th><th scope="col"><span class="hz-sr">Note</span></th></tr></thead>
      <tbody>${st.laps.map((_, j) => {
        const i = st.laps.length - 1 - j;
        return html`<tr key=${i}><td>${i + 1}</td><td>${swText(splits[i])}</td><td>${swText(st.laps[i])}</td>
          <td>${splits[i] === fastest ? html`<${Badge} kind="ok">Fastest<//>` : splits[i] === slowest ? html`<${Badge} kind="warn">Slowest<//>` : ''}</td></tr>`;
      })}</tbody>
    </table>`}
  </div>`;
}
