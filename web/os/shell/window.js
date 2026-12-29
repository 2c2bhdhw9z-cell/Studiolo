// One window: frame, title bar, drag, resize from every edge, snap, and a per-app error boundary.
import { html, Component, useEffect, useRef, useState } from '/os/lib.js';
import { findApp } from '/os/apps.js';
import { winHandle } from '/os/sdk.js';
import { G } from '/os/shell/glyphs.js';
import { desk, focusWindow, patchWin, minimizeWindow, toggleMaximize, requestClose, closeNow, moveToRoom, showMenu, showToast, MIN_W, MIN_H } from '/os/shell/store.js';

const EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

/** Where a window is drawn, clamped so its title bar always stays reachable. */
export function frameRect(w, d) {
  if (w.max) return { x: 0, y: 0, w: d.w, h: d.h };
  const half = Math.floor(d.w / 2);
  if (w.snap === 'left') return { x: 0, y: 0, w: half, h: d.h };
  if (w.snap === 'right') return { x: half, y: 0, w: d.w - half, h: d.h };
  const ww = Math.min(w.w, d.w);
  const hh = Math.min(w.h, d.h);
  return { x: Math.round(Math.min(Math.max(w.x, 96 - ww), d.w - 96)), y: Math.round(Math.min(Math.max(w.y, 0), d.h - 40)), w: ww, h: hh };
}

export function AppIcon({ app, size = 20 }) {
  const [bad, setBad] = useState(false);
  if (!app?.icon || bad) {
    return html`<span class="st-app-letter" style=${`width:${size}px;height:${size}px;font-size:${Math.round(size * 0.55)}px`} aria-hidden="true">${(app?.name || '?').slice(0, 1)}</span>`;
  }
  return html`<img class="st-app-icon" src=${app.icon} width=${size} height=${size} alt="" draggable=${false} onError=${() => setBad(true)} />`;
}

class AppHost extends Component {
  constructor(props) {
    super(props);
    this.state = { App: null, phase: 'loading', error: null, run: 0 };
  }
  componentDidMount() {
    this.load();
  }
  load() {
    this.setState({ phase: 'loading', error: null });
    this.props.app
      .load()
      .then((m) => {
        if (typeof m.default !== 'function') throw new Error('The app does not export a component.');
        this.setState({ App: m.default, phase: 'ready' });
      })
      .catch((err) => this.setState({ phase: 'failed', error: err }));
  }
  componentDidCatch(err) {
    console.error(`[shell] ${this.props.app.name} stopped working`, err);
    this.setState({ phase: 'crashed', error: err });
  }
  shouldComponentUpdate(p, s) {
    return s !== this.state || p.args !== this.props.args || p.focused !== this.props.focused;
  }
  retry() {
    if (this.state.phase === 'failed') this.load();
    else this.setState({ phase: 'ready', error: null, run: this.state.run + 1 });
  }
  render({ app, handle, os, args }, { App, phase, error, run }) {
    if (phase === 'failed' || phase === 'crashed') {
      return html`<div class="st-app-error" role="alert">
        <h2>${phase === 'failed' ? `${app.name} could not start` : `${app.name} stopped working`}</h2>
        <p class="st-app-error-msg">${error?.message || 'Something went wrong inside this app.'}</p>
        <p>The rest of your studiolo is fine. Close this window, or try again.</p>
        <div class="st-row">
          <button type="button" class="st-btn is-primary" onClick=${() => closeNow(handle.id)}>Close</button>
          <button type="button" class="st-btn" onClick=${() => this.retry()}>Try again</button>
        </div>
      </div>`;
    }
    if (!App) return html`<div class="st-app-loading">Opening ${app.name}…</div>`;
    return html`<${App} key=${run} win=${handle} os=${os} args=${args} />`;
  }
}

function CloseSheet({ w }) {
  const ref = useRef();
  useEffect(() => ref.current?.focus(), []);
  const keep = () => patchWin(w.id, { confirmClose: false });
  return html`<div class="st-win-sheet" role="alertdialog" aria-label="Unsaved changes" onKeyDown=${(e) => e.key === 'Escape' && keep()}>
    <div class="st-sheet-card">
      <p class="st-sheet-title">Close “${w.title}”?</p>
      <p>The changes you have not saved in this window will be lost.</p>
      <div class="st-row">
        <button ref=${ref} type="button" class="st-btn" onClick=${keep}>Keep editing</button>
        <button type="button" class="st-btn is-danger" onClick=${() => closeNow(w.id)}>Close without saving</button>
      </div>
    </div>
  </div>`;
}

export function Window({ w, d, visible, focused, os }) {
  const app = findApp(w.appId);
  const handle = winHandle(w.id);
  const r = frameRect(w, d);
  const ref = useRef();
  const byPointer = useRef(false);

  useEffect(() => {
    if (focused && visible && !byPointer.current && ref.current && !ref.current.contains(document.activeElement)) ref.current.focus({ preventScroll: true });
    byPointer.current = false;
  }, [focused, visible]);

  function deskRect() {
    return ref.current.parentElement.getBoundingClientRect();
  }

  function drag(e, onMove, onEnd) {
    const target = e.currentTarget;
    try {
      target.setPointerCapture(e.pointerId);
    } catch {
      /* not capturable */
    }
    document.body.classList.add('st-dragging');
    const up = (ev) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      document.body.classList.remove('st-dragging');
      onEnd(ev);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  function startMove(e) {
    if (e.button !== 0 || e.target.closest('button')) return;
    e.preventDefault();
    byPointer.current = true;
    focusWindow(w.id);
    const dr = deskRect();
    const px = e.clientX;
    const py = e.clientY;
    let base = { x: r.x, y: r.y };
    let moving = false;
    let snapTo = null;
    drag(
      e,
      (ev) => {
        const dx = ev.clientX - px;
        const dy = ev.clientY - py;
        if (!moving) {
          if (Math.abs(dx) + Math.abs(dy) < 4) return;
          moving = true;
          if (w.max || w.snap) {
            const fw = Math.min(w.w, d.w);
            const frac = (px - dr.left - r.x) / r.w;
            base = { x: px - dr.left - frac * fw, y: 0 };
          }
        }
        patchWin(w.id, { x: base.x + dx, y: Math.max(0, base.y + dy), max: false, snap: null });
        const lx = ev.clientX - dr.left;
        const ly = ev.clientY - dr.top;
        snapTo = ly <= 4 ? 'max' : lx <= 4 ? 'left' : lx >= dr.width - 4 ? 'right' : null;
        if (desk.get().preview !== snapTo) desk.set((s) => ({ ...s, preview: snapTo }));
      },
      () => {
        if (desk.get().preview) desk.set((s) => ({ ...s, preview: null }));
        if (!moving) return;
        if (snapTo === 'max') patchWin(w.id, { max: true, snap: null });
        else if (snapTo) patchWin(w.id, { snap: snapTo, max: false });
        else {
          const cur = desk.get().wins.find((x) => x.id === w.id);
          if (cur) {
            const rr = frameRect(cur, d);
            if (rr.x !== cur.x || rr.y !== cur.y) patchWin(w.id, { x: rr.x, y: rr.y });
          }
        }
      },
    );
  }

  function startResize(e, dir) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    byPointer.current = true;
    focusWindow(w.id);
    const r0 = { ...r };
    const px = e.clientX;
    const py = e.clientY;
    const minW = Math.max(MIN_W, app?.minSize?.w || 0);
    const minH = Math.max(MIN_H, app?.minSize?.h || 0);
    drag(
      e,
      (ev) => {
        const dx = ev.clientX - px;
        const dy = ev.clientY - py;
        let { x, y, w: ww, h: hh } = r0;
        if (dir.includes('e')) ww = Math.max(minW, Math.min(r0.w + dx, d.w - r0.x));
        if (dir.includes('s')) hh = Math.max(minH, Math.min(r0.h + dy, d.h - r0.y));
        if (dir.includes('w')) {
          ww = Math.max(minW, Math.min(r0.w - dx, r0.x + r0.w));
          x = r0.x + r0.w - ww;
        }
        if (dir.includes('n')) {
          hh = Math.max(minH, Math.min(r0.h - dy, r0.y + r0.h));
          y = r0.y + r0.h - hh;
        }
        patchWin(w.id, { x, y, w: ww, h: hh, max: false, snap: null });
      },
      () => {},
    );
  }

  function titleMenu(e) {
    e.preventDefault();
    const s = desk.get();
    const others = s.rooms.filter((rm) => rm.id !== w.room);
    showMenu(e.clientX, e.clientY, [
      { label: 'Minimize', run: () => minimizeWindow(w.id) },
      { label: w.max || w.snap ? 'Restore' : 'Maximize', run: () => toggleMaximize(w.id) },
      ...(others.length ? [{ separator: true }, { heading: 'Move to room' }] : []),
      ...others.map((rm) => ({
        label: rm.name,
        run: () => {
          moveToRoom(w.id, rm.id);
          showToast({ title: `Moved “${w.title}” to ${rm.name}` });
        },
      })),
      { separator: true },
      { label: 'Close', run: () => requestClose(w.id) },
    ]);
  }

  const cls = ['st-window', focused && 'is-focused', w.max && 'is-max', w.snap && `is-snap-${w.snap}`, !visible && 'is-hidden'].filter(Boolean).join(' ');
  const restoreLabel = w.max || w.snap ? 'Restore' : 'Maximize';
  return html`<section ref=${ref} class=${cls} tabindex="-1" style=${`left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;z-index:${w.z}`}
    role="dialog" aria-label=${w.title} data-app=${w.appId} data-win=${w.id}
    onPointerDownCapture=${() => { byPointer.current = true; focusWindow(w.id); }}>
    <header class="st-titlebar" onPointerDown=${startMove} onDblClick=${(e) => !e.target.closest('button') && toggleMaximize(w.id)} onContextMenu=${titleMenu}>
      <${AppIcon} app=${app} size=${16} />
      ${w.dirty && html`<span class="st-win-dirty" role="img" aria-label="Unsaved changes" title="Unsaved changes"></span>`}
      <span class="st-win-title">${w.title}</span>
      <span class="st-win-controls">
        <button type="button" class="st-win-btn" aria-label="Minimize" title="Minimize" onClick=${() => minimizeWindow(w.id)}>${G.min()}</button>
        <button type="button" class="st-win-btn" aria-label=${restoreLabel} title=${restoreLabel} onClick=${() => toggleMaximize(w.id)}>${w.max || w.snap ? G.restore() : G.max()}</button>
        <button type="button" class="st-win-btn is-close" aria-label="Close" title="Close" onClick=${() => requestClose(w.id)}>${G.close()}</button>
      </span>
    </header>
    <div class="st-win-body">
      ${app ? html`<${AppHost} app=${app} handle=${handle} os=${os} args=${w.args} focused=${focused} />` : html`<div class="st-app-error" role="alert"><h2>This app is not installed any more</h2><div class="st-row"><button type="button" class="st-btn is-primary" onClick=${() => closeNow(w.id)}>Close</button></div></div>`}
    </div>
    ${w.confirmClose && html`<${CloseSheet} w=${w} />`}
    ${!w.max && EDGES.map((dir) => html`<div key=${dir} class=${`st-edge st-edge-${dir}`} onPointerDown=${(e) => startResize(e, dir)}></div>`)}
  </section>`;
}
