// Studiolo UI kit: tabs, toolbars, split panes, sidebars and lists.
import { html, useState, useRef, useEffect, useMemo, useId, toChildArray } from '/os/lib.js';
import { cx, Icon, Badge } from './controls.js';

// tabs: [{ id, label, icon?, count? }]. Renders the tab bar; show the panel for `value` yourself.
export function Tabs({ tabs = [], value, onChange, label, class: cls }) {
  const refs = useRef([]);
  const sel = Math.max(0, tabs.findIndex((t) => t.id === value));
  function onKeyDown(e) {
    let n;
    if (e.key === 'ArrowRight') n = (sel + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') n = (sel - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') n = 0;
    else if (e.key === 'End') n = tabs.length - 1;
    else return;
    e.preventDefault();
    onChange?.(tabs[n].id);
    refs.current[n]?.focus();
  }
  return html`<div class=${cx('st-tabs', cls)} role="tablist" aria-label=${label} onKeyDown=${onKeyDown}>
    ${tabs.map(
      (t, i) => html`<button
        key=${t.id}
        type="button"
        role="tab"
        ref=${(el) => (refs.current[i] = el)}
        aria-selected=${String(i === sel)}
        tabindex=${i === sel ? 0 : -1}
        class=${cx('st-tab', i === sel && 'is-selected')}
        onClick=${() => onChange?.(t.id)}
      >${t.icon && html`<${Icon} name=${t.icon} />`}<span>${t.label}</span>${t.count != null && html`<${Badge} inline>${t.count}<//>`}</button>`
    )}
  </div>`;
}

export function Toolbar({ label, class: cls, children }) {
  return html`<div class=${cx('st-toolbar', cls)} role="toolbar" aria-label=${label}>${children}</div>`;
}
export function ToolbarSeparator() {
  return html`<div class="st-toolbar__sep" role="separator" aria-orientation="vertical"></div>`;
}
export function ToolbarSpacer() {
  return html`<div class="st-toolbar__spacer"></div>`;
}

// Two children side by side (direction="horizontal") or stacked ("vertical").
// size: first pane in px. onResize(size) runs when a drag or key press ends.
export function SplitPane({ direction = 'horizontal', size: initial = 240, min = 120, max = 900, onResize, label = 'Resize panes', class: cls, children }) {
  const [size, setSize] = useState(initial);
  const sizeRef = useRef(initial);
  const box = useRef();
  const drag = useRef(null);
  const [dragging, setDragging] = useState(false);
  const horiz = direction !== 'vertical';
  useEffect(() => {
    sizeRef.current = initial;
    setSize(initial);
  }, [initial]);
  const [first, second] = toChildArray(children);
  const clamp = (v) => {
    const total = box.current ? (horiz ? box.current.clientWidth : box.current.clientHeight) : Infinity;
    return Math.round(Math.max(min, Math.min(v, max, total - min - 5)));
  };
  const apply = (v) => {
    sizeRef.current = v;
    setSize(v);
  };
  function onPointerDown(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { start: horiz ? e.clientX : e.clientY, size: sizeRef.current };
    setDragging(true);
  }
  function onPointerMove(e) {
    if (!drag.current) return;
    apply(clamp(drag.current.size + (horiz ? e.clientX : e.clientY) - drag.current.start));
  }
  function onPointerUp() {
    if (!drag.current) return;
    drag.current = null;
    setDragging(false);
    onResize?.(sizeRef.current);
  }
  function onKeyDown(e) {
    const step = e.shiftKey ? 64 : 16;
    const keys = horiz ? { ArrowLeft: -step, ArrowRight: step } : { ArrowUp: -step, ArrowDown: step };
    let v;
    if (e.key in keys) v = clamp(sizeRef.current + keys[e.key]);
    else if (e.key === 'Home') v = clamp(min);
    else if (e.key === 'End') v = clamp(max);
    else return;
    e.preventDefault();
    apply(v);
    onResize?.(v);
  }
  return html`<div ref=${box} class=${cx('st-split', horiz ? 'st-split--horizontal' : 'st-split--vertical', dragging && 'is-dragging', cls)}>
    <div class="st-split__pane" style=${{ flex: `0 0 ${size}px` }}>${first}</div>
    <div
      class=${cx('st-split__divider', dragging && 'is-dragging')}
      role="separator"
      tabindex="0"
      aria-label=${label}
      aria-orientation=${horiz ? 'vertical' : 'horizontal'}
      aria-valuenow=${size}
      aria-valuemin=${min}
      aria-valuemax=${max}
      onPointerDown=${onPointerDown}
      onPointerMove=${onPointerMove}
      onPointerUp=${onPointerUp}
      onPointerCancel=${onPointerUp}
      onKeyDown=${onKeyDown}
    ></div>
    <div class="st-split__pane st-split__pane--rest">${second}</div>
  </div>`;
}

export function Sidebar({ label, class: cls, children }) {
  return html`<nav class=${cx('st-sidebar', cls)} aria-label=${label}>${children}</nav>`;
}
export function SidebarHeading({ children }) {
  return html`<div class="st-sidebar__heading">${children}</div>`;
}
export function SidebarItem({ icon, label, count, active = false, onClick, class: cls, children, ...rest }) {
  return html`<button
    type="button"
    class=${cx('st-sidebar__item', active && 'is-active', cls)}
    aria-current=${active ? 'true' : undefined}
    onClick=${onClick}
    ...${rest}
  >${icon && html`<${Icon} name=${icon} />`}<span class="st-sidebar__label">${label ?? children}</span>${count ? html`<span class="st-sidebar__count">${count}</span>` : null}</button>`;
}

const defaultKey = (item, i) => (item && typeof item === 'object' ? item.id ?? item.key ?? i : item);

// items: any array. renderItem(item, { selected, active, index }) draws one row.
// selection (keys) + onSelectionChange(keys, items): controlled selection; leave selection out to let the list keep it.
// multi: Shift extends, Ctrl/Cmd toggles, Ctrl/Cmd+A selects all. Enter or double-click calls onOpen(item).
export function ListView({
  items = [],
  getKey = defaultKey,
  renderItem,
  selection,
  onSelectionChange,
  onOpen,
  onItemContextMenu,
  multi = false,
  label,
  emptyText,
  class: cls,
}) {
  const [own, setOwn] = useState([]);
  const sel = selection ?? own;
  const selSet = useMemo(() => new Set(sel), [sel]);
  const keys = items.map((it, i) => getKey(it, i));
  const [activeKey, setActiveKey] = useState(null);
  let act = keys.indexOf(activeKey);
  if (act < 0) act = Math.max(0, keys.findIndex((k) => selSet.has(k)));
  const anchor = useRef(0);
  const box = useRef();
  const viaKeys = useRef(false);
  const baseId = `st${useId()}`;

  useEffect(() => {
    if (!viaKeys.current) return;
    viaKeys.current = false;
    box.current?.querySelector(`[data-index="${act}"]`)?.scrollIntoView({ block: 'nearest' });
  });

  function setSel(next) {
    if (selection === undefined) setOwn(next);
    onSelectionChange?.(next, next.map((k) => items[keys.indexOf(k)]));
  }
  function pick(i, { shift = false, toggle = false } = {}) {
    const k = keys[i];
    if (multi && shift) {
      const a = Math.min(anchor.current, i);
      const b = Math.max(anchor.current, i);
      setSel(keys.slice(a, b + 1));
    } else if (multi && toggle) {
      anchor.current = i;
      setSel(selSet.has(k) ? sel.filter((x) => x !== k) : [...sel, k]);
    } else {
      anchor.current = i;
      setSel([k]);
    }
    setActiveKey(k);
  }
  function onKeyDown(e) {
    if (!items.length) return;
    const mod = e.ctrlKey || e.metaKey;
    let i;
    switch (e.key) {
      case 'ArrowDown': i = Math.min(items.length - 1, act + 1); break;
      case 'ArrowUp': i = Math.max(0, act - 1); break;
      case 'Home': i = 0; break;
      case 'End': i = items.length - 1; break;
      case 'Enter':
        e.preventDefault();
        if (items[act] !== undefined) onOpen?.(items[act], act);
        return;
      case ' ':
        e.preventDefault();
        pick(act, { toggle: mod });
        return;
      case 'a':
      case 'A':
        if (multi && mod) {
          e.preventDefault();
          setSel(keys.slice());
        }
        return;
      default:
        return;
    }
    e.preventDefault();
    viaKeys.current = true;
    if (multi && mod && !e.shiftKey) setActiveKey(keys[i]);
    else pick(i, { shift: e.shiftKey });
  }
  return html`<div
    ref=${box}
    class=${cx('st-list', cls)}
    role="listbox"
    tabindex="0"
    aria-label=${label}
    aria-multiselectable=${multi ? 'true' : undefined}
    aria-activedescendant=${items.length ? `${baseId}-${act}` : undefined}
    onKeyDown=${onKeyDown}
  >
    ${items.length === 0
      ? emptyText && html`<div class="st-list__empty">${emptyText}</div>`
      : items.map((it, i) => {
          const selected = selSet.has(keys[i]);
          return html`<div
            key=${keys[i]}
            id=${`${baseId}-${i}`}
            data-index=${i}
            role="option"
            aria-selected=${String(selected)}
            class=${cx('st-list__row', selected && 'is-selected', i === act && 'is-active')}
            onMouseDown=${(e) => {
              if (e.button !== 0) return;
              if (e.shiftKey && multi) e.preventDefault();
              pick(i, { shift: e.shiftKey, toggle: e.ctrlKey || e.metaKey });
            }}
            onDblClick=${() => onOpen?.(it, i)}
            onContextMenu=${onItemContextMenu &&
            ((e) => {
              if (!selected) pick(i);
              onItemContextMenu(e, it, i);
            })}
          >${renderItem ? renderItem(it, { selected, active: i === act, index: i }) : String(it?.label ?? it?.name ?? it)}</div>`;
        })}
  </div>`;
}
