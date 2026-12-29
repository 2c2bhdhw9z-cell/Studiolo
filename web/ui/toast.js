// Studiolo UI kit: toasts, stacked bottom-right.
// toast('Saved') ; toast('Could not save', { kind: 'error', action: { label: 'Retry', onClick: save }, timeout: 0 })
import { html, render, useRef, useEffect } from '/os/lib.js';
import { cx, Glyph } from './controls.js';

const MAX = 5;
let host = null;
let list = [];
let nextId = 1;

let paused = false; // pointer or focus is on the stack: every toast waits

function setPaused(value) {
  if (paused === value) return;
  paused = value;
  paint();
}

// Repaints are batched into a microtask: focus events fired while Preact removes a toast
// must never start a second render of the same root in the middle of the first one.
let scheduled = false;
function paint() {
  if (scheduled) return;
  scheduled = true;
  queueMicrotask(() => {
    scheduled = false;
    paintNow();
  });
}

function paintNow() {
  if (!host || !host.isConnected) {
    host = document.createElement('div');
    host.className = 'st-layer st-toast-layer';
    document.body.appendChild(host);
  }
  if (!list.length) paused = false;
  render(
    html`<div
      class="st-toasts"
      role="region"
      aria-label="Notifications"
      onMouseEnter=${() => setPaused(true)}
      onMouseLeave=${() => setPaused(false)}
      onfocusin=${() => setPaused(true)}
      onfocusout=${(e) => !e.currentTarget.contains(e.relatedTarget) && setPaused(false)}
    >${list.map((t) => html`<${Toast} key=${t.id} t=${t} paused=${paused} />`)}</div>`,
    host
  );
}

export function dismissToast(id) {
  const before = list.length;
  list = list.filter((t) => t.id !== id);
  if (list.length !== before) paint();
}

// kind: 'info' | 'success' | 'warning' | 'error'. timeout in ms (0 keeps it until dismissed).
export function toast(message, { kind = 'info', action, timeout } = {}) {
  const id = nextId++;
  const ms = timeout ?? (kind === 'error' || action ? 8000 : 5000);
  list = [...list, { id, message, kind, action, timeout: ms }].slice(-MAX);
  paint();
  return { id, dismiss: () => dismissToast(id) };
}

function Toast({ t, paused: hold }) {
  const timer = useRef(null);
  const left = useRef(t.timeout);
  const since = useRef(0);
  const run = () => {
    if (!t.timeout || timer.current) return;
    since.current = Date.now();
    timer.current = setTimeout(() => dismissToast(t.id), Math.max(1000, left.current));
  };
  const stop = () => {
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = null;
    left.current -= Date.now() - since.current;
  };
  useEffect(() => {
    if (hold) stop();
    else run();
  }, [hold]);
  useEffect(() => () => clearTimeout(timer.current), []);
  return html`<div
    class=${cx('st-toast', `st-toast--${t.kind}`)}
    role=${t.kind === 'error' ? 'alert' : 'status'}
  >
    <span class="st-toast__mark" aria-hidden="true"></span>
    <div class="st-toast__msg">${t.message}</div>
    ${t.action &&
    html`<button
      type="button"
      class="st-toast__action"
      onClick=${() => {
        dismissToast(t.id);
        t.action.onClick?.();
      }}
    >${t.action.label}</button>`}
    <button type="button" class="st-toast__close" aria-label="Dismiss" title="Dismiss" onClick=${() => dismissToast(t.id)}><${Glyph} name="close" /></button>
  </div>`;
}
