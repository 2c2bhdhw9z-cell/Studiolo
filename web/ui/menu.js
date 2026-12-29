// Studiolo UI kit: dropdown and context menus.
// items: [{ label, icon?, shortcut?, disabled?, checked?, danger?, onClick?, items?: [...] }, '-' (separator), ...]
// Falsy entries are skipped, so `cond && { ... }` works.
import { html, render, useState, useRef, useLayoutEffect } from '/os/lib.js';
import { cx, Icon, Glyph, Button } from './controls.js';

let host = null;
let current = null;

function layer() {
  if (!host || !host.isConnected) {
    host = document.createElement('div');
    host.className = 'st-layer st-menu-layer';
    document.body.appendChild(host);
  }
  return host;
}

const normalize = (items = []) =>
  items.filter(Boolean).map((it) => (it === '-' || it.separator ? { separator: true } : it));
const usable = (it) => it && !it.separator && !it.disabled;

export function closeMenus() {
  current?.close();
}

// Opens a context menu at the pointer (or under the focused element for keyboard-made events).
export function showContextMenu(event, items, opts = {}) {
  event?.preventDefault?.();
  let x = event?.clientX ?? 0;
  let y = event?.clientY ?? 0;
  if (!x && !y && event?.target?.getBoundingClientRect) {
    const r = event.target.getBoundingClientRect();
    x = r.left + 12;
    y = r.top + Math.min(r.height, 24);
  }
  return openMenu(items, { x, y, ...opts });
}

export function openMenu(items, { x = 0, y = 0, anchor, align = 'start', focusFirst = false, onClose } = {}) {
  current?.close({ restore: false });
  const restoreTo = document.activeElement;
  const el = layer();
  let closed = false;
  const onDown = (e) => {
    if (el.contains(e.target) || (anchor && anchor.contains(e.target))) return;
    close({ restore: false });
  };
  const onScroll = (e) => {
    if (e.target instanceof Node && el.contains(e.target)) return;
    close({ restore: false });
  };
  const onResize = () => close({ restore: false });
  function close({ restore = true } = {}) {
    if (closed) return;
    closed = true;
    if (current === handle) current = null;
    document.removeEventListener('pointerdown', onDown, true);
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', onResize);
    render(null, el);
    if (restore && restoreTo && restoreTo.focus && restoreTo.isConnected) restoreTo.focus({ preventScroll: true });
    onClose?.();
  }
  const handle = { close };
  current = handle;
  document.addEventListener('pointerdown', onDown, true);
  window.addEventListener('scroll', onScroll, true);
  window.addEventListener('resize', onResize);
  const activate = (item) => {
    close();
    item.onClick?.();
  };
  render(
    html`<${MenuPanel}
      items=${items}
      x=${x}
      y=${y}
      anchor=${anchor ? anchor.getBoundingClientRect() : null}
      align=${align}
      level=${0}
      focusFirst=${focusFirst}
      onActivate=${activate}
      onCloseAll=${() => close()}
      onBack=${() => close()}
    />`,
    el
  );
  return close;
}

function MenuPanel({ items, x, y, anchor, align, parentRect, level, focusFirst, onActivate, onCloseAll, onBack, onEnter }) {
  const list = normalize(items);
  const ref = useRef();
  const itemRefs = useRef([]);
  const [active, setActive] = useState(-1);
  const [sub, setSub] = useState(null); // { index, rect, focus }
  const timer = useRef();

  useLayoutEffect(() => {
    const el = ref.current;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const m = 4;
    let left;
    let top;
    if (parentRect) {
      left = parentRect.right - 2;
      top = parentRect.top - 5;
      if (left + w > vw - m) left = parentRect.left - w + 2;
    } else if (anchor) {
      left = align === 'end' ? anchor.right - w : anchor.left;
      top = anchor.bottom + 3;
      if (top + h > vh - m && anchor.top - h - 3 >= m) top = anchor.top - h - 3;
    } else {
      left = x;
      top = y;
      if (left + w > vw - m) left = x - w;
      if (top + h > vh - m) top = y - h;
    }
    left = Math.max(m, Math.min(left, vw - w - m));
    top = Math.max(m, Math.min(top, vh - h - m));
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.visibility = 'visible';
    if (focusFirst) move(list.findIndex(usable));
    else el.focus({ preventScroll: true });
    return () => clearTimeout(timer.current);
  }, []);

  function move(i) {
    if (i < 0) return;
    setActive(i);
    itemRefs.current[i]?.focus({ preventScroll: true });
  }
  function step(dir) {
    const n = list.length;
    for (let k = 1; k <= n; k++) {
      const i = (((active < 0 ? (dir > 0 ? -1 : 0) : active) + dir * k) % n + n) % n;
      if (usable(list[i])) return move(i);
    }
  }
  function openSub(i, focus) {
    const rect = itemRefs.current[i]?.getBoundingClientRect();
    if (rect) setSub({ index: i, rect, focus });
  }
  function choose(i) {
    const it = list[i];
    if (!usable(it)) return;
    if (it.items) openSub(i, true);
    else onActivate(it);
  }
  function hover(i) {
    clearTimeout(timer.current);
    const it = list[i];
    if (it.separator) return;
    move(i);
    if (it.items && !it.disabled) {
      if (sub?.index !== i) timer.current = setTimeout(() => openSub(i, false), 140);
    } else if (sub) timer.current = setTimeout(() => setSub(null), 220);
  }
  function onKeyDown(e) {
    const it = list[active];
    let handled = true;
    switch (e.key) {
      case 'ArrowDown': step(1); break;
      case 'ArrowUp': step(-1); break;
      case 'Home': move(list.findIndex(usable)); break;
      case 'End': move(list.length - 1 - [...list].reverse().findIndex(usable)); break;
      case 'ArrowRight':
        if (it?.items && !it.disabled) openSub(active, true);
        break;
      case 'ArrowLeft':
        if (level > 0) onBack();
        break;
      case 'Enter':
      case ' ':
        if (active >= 0) choose(active);
        break;
      case 'Escape':
        if (level > 0) onBack();
        else onCloseAll();
        break;
      case 'Tab':
        onCloseAll();
        break;
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const ch = e.key.toLowerCase();
          const n = list.length;
          for (let k = 1; k <= n; k++) {
            const i = (Math.max(active, -1) + k) % n;
            if (usable(list[i]) && String(list[i].label || '').toLowerCase().startsWith(ch)) {
              move(i);
              break;
            }
          }
        } else handled = false;
    }
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  return html`<div
      ref=${ref}
      class="st-menu"
      role="menu"
      tabindex="-1"
      style=${{ zIndex: 10030 + level }}
      onKeyDown=${onKeyDown}
      onMouseEnter=${onEnter}
      onContextMenu=${(e) => e.preventDefault()}
    >
      ${list.map((it, i) =>
        it.separator
          ? html`<div class="st-menu__sep" role="separator"></div>`
          : html`<div
              ref=${(el) => (itemRefs.current[i] = el)}
              role=${it.checked !== undefined ? 'menuitemcheckbox' : 'menuitem'}
              tabindex="-1"
              aria-disabled=${it.disabled ? 'true' : undefined}
              aria-checked=${it.checked !== undefined ? String(!!it.checked) : undefined}
              aria-haspopup=${it.items ? 'menu' : undefined}
              aria-expanded=${it.items ? String(sub?.index === i) : undefined}
              class=${cx('st-menu__item', i === active && 'is-active', it.disabled && 'is-disabled', it.danger && 'is-danger', sub?.index === i && 'is-open')}
              onMouseEnter=${() => hover(i)}
              onClick=${() => choose(i)}
            >
              <span class="st-menu__mark">${it.checked ? html`<${Glyph} name="check" />` : it.icon ? html`<${Icon} name=${it.icon} />` : null}</span>
              <span class="st-menu__label">${it.label}</span>
              ${it.shortcut && html`<span class="st-menu__shortcut">${it.shortcut}</span>`}
              ${it.items && html`<${Glyph} name="chevron-right" class="st-menu__more" />`}
            </div>`
      )}
    </div>
    ${sub &&
    html`<${MenuPanel}
      key=${sub.index}
      items=${list[sub.index].items}
      parentRect=${sub.rect}
      level=${level + 1}
      focusFirst=${sub.focus}
      onActivate=${onActivate}
      onCloseAll=${onCloseAll}
      onEnter=${() => {
        clearTimeout(timer.current);
        setActive(sub.index);
      }}
      onBack=${() => {
        const i = sub.index;
        setSub(null);
        move(i);
      }}
    />`}`;
}

// A button that opens a dropdown menu under itself. items can be an array or a function returning one.
export function MenuButton({ items, label, icon, variant = 'default', size = 'm', align = 'start', class: cls, children, ...rest }) {
  const ref = useRef();
  const closeRef = useRef(null);
  const [open, setOpen] = useState(false);
  function show(focusFirst) {
    const list = typeof items === 'function' ? items() : items;
    setOpen(true);
    closeRef.current = openMenu(list, {
      anchor: ref.current,
      align,
      focusFirst,
      onClose: () => {
        closeRef.current = null;
        setOpen(false);
      },
    });
  }
  return html`<${Button}
    buttonRef=${ref}
    variant=${variant}
    size=${size}
    icon=${icon}
    class=${cx('st-menubtn', cls)}
    aria-haspopup="menu"
    aria-expanded=${String(open)}
    onClick=${(e) => (closeRef.current ? closeRef.current() : show(e.detail === 0))}
    onKeyDown=${(e) => {
      if (e.key === 'ArrowDown' && !closeRef.current) {
        e.preventDefault();
        show(true);
      }
    }}
    ...${rest}
  >${children ?? label}<${Glyph} name="chevron-down" class="st-menubtn__chevron" /><//>`;
}
