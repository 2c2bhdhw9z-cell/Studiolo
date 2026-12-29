// Studiolo UI kit: Popover, an anchored panel that always stays inside the viewport.
//   html`<${Popover} open=${open} anchor=${buttonRef} onClose=${() => setOpen(false)} placement="bottom-start">...<//>`
//   const p = openPopover(buttonEl, html`<p>Hello</p>`, { placement: 'top-end' }); p.close();
import { html, render, useRef, useLayoutEffect, useEffect } from '/os/lib.js';
import { cx } from './controls.js';

const GAP = 6;
const MARGIN = 8;

function anchorEl(anchor) {
  if (!anchor) return null;
  if (anchor instanceof Element) return anchor;
  return anchor.current instanceof Element ? anchor.current : anchor.current?.base || null;
}

// Places `panel` next to `anchor`: below (or above if it does not fit), aligned to the start or end,
// shifted and clamped so it never leaves the viewport.
export function placePopover(panel, anchor, placement = 'bottom-start') {
  const a = anchor.getBoundingClientRect();
  const vw = document.documentElement.clientWidth;
  const vh = document.documentElement.clientHeight;
  panel.style.maxHeight = '';
  const [side, align = 'start'] = placement.split('-');
  const w = panel.offsetWidth;
  let h = panel.offsetHeight;
  const below = vh - a.bottom - GAP - MARGIN;
  const above = a.top - GAP - MARGIN;
  let top;
  // Prefer the asked side; flip only when the panel does not fit there and the other side has more room.
  const goBelow = side === 'top' ? h > above && below > above : h <= below || below >= above;
  if (goBelow) {
    if (h > below) { panel.style.maxHeight = `${Math.max(80, below)}px`; h = panel.offsetHeight; }
    top = a.bottom + GAP;
  } else {
    if (h > above) { panel.style.maxHeight = `${Math.max(80, above)}px`; h = panel.offsetHeight; }
    top = a.top - GAP - h;
  }
  let left = align === 'end' ? a.right - w : align === 'center' ? a.left + a.width / 2 - w / 2 : a.left;
  left = Math.max(MARGIN, Math.min(left, vw - w - MARGIN));
  top = Math.max(MARGIN, Math.min(top, vh - h - MARGIN));
  panel.style.left = `${Math.round(left)}px`;
  panel.style.top = `${Math.round(top)}px`;
  panel.dataset.side = goBelow ? 'bottom' : 'top';
}

function PopoverPanel({ anchor, onClose, placement, label, class: cls, children }) {
  const ref = useRef();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useLayoutEffect(() => {
    const panel = ref.current;
    const a = anchorEl(anchor);
    if (a) placePopover(panel, a, placement);
  });
  useEffect(() => {
    const panel = ref.current;
    const a = anchorEl(anchor);
    const prev = document.activeElement;
    const first = panel.querySelector('[data-autofocus]') || panel.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    (first || panel).focus({ preventScroll: true });
    const reposition = () => a && a.isConnected && placePopover(panel, a, placement);
    const inDialog = !!a?.closest?.('.st-dialog-layer');
    // Clicks and focus inside menus (or a dialog opened from a popover that is not itself in a dialog) keep it open.
    const keeps = (t) => panel.contains(t) || (a && a.contains(t)) || !!t.closest?.('.st-menu-layer, .st-toasts') || (!inDialog && !!t.closest?.('.st-dialog-layer'));
    const onDown = (e) => {
      if (!keeps(e.target)) closeRef.current?.('outside');
    };
    const onFocus = (e) => {
      if (e.target instanceof Element && !keeps(e.target)) closeRef.current?.('blur');
    };
    const onKey = (e) => {
      if (e.key === 'Escape' && (panel.contains(document.activeElement) || document.activeElement === a || document.activeElement === document.body)) {
        e.preventDefault();
        e.stopPropagation();
        closeRef.current?.('escape');
        const back = a && a.isConnected ? a : prev;
        back?.focus?.({ preventScroll: true });
      }
    };
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocus, true);
    return () => {
      // Closed while focus was inside (an item that closes it, open=false): give focus back instead of dropping it on <body>.
      if (panel.contains(document.activeElement)) (a && a.isConnected ? a : prev)?.focus?.({ preventScroll: true });
      document.removeEventListener('focusin', onFocus, true);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, []);
  return html`<div ref=${ref} class=${cx('st-popover', cls)} role="dialog" aria-label=${label} tabindex="-1">${children}</div>`;
}

// <Popover open anchor=${refOrElement} onClose=${fn} placement="bottom-start|bottom-end|top-start|top-end|bottom-center">
// Rendered on top of the page; Escape or a click outside calls onClose(reason); focus goes back to the anchor on Escape.
export function Popover({ open = true, ...props }) {
  const hostRef = useRef(null);
  useLayoutEffect(() => {
    if (!open) return undefined;
    const host = document.createElement('div');
    host.className = 'st-layer st-popover-layer';
    document.body.appendChild(host);
    hostRef.current = host;
    return () => {
      render(null, host);
      host.remove();
      hostRef.current = null;
    };
  }, [open]);
  useLayoutEffect(() => {
    if (open && hostRef.current) render(html`<${PopoverPanel} placement="bottom-start" ...${props} />`, hostRef.current);
  });
  return null;
}

// openPopover(anchorEl, content, { placement, label, onClose }) -> { close }
export function openPopover(anchor, content, { placement = 'bottom-start', label, onClose, class: cls } = {}) {
  const host = document.createElement('div');
  host.className = 'st-layer st-popover-layer';
  document.body.appendChild(host);
  let closed = false;
  const close = (reason) => {
    if (closed) return;
    closed = true;
    render(null, host);
    host.remove();
    onClose?.(reason);
  };
  render(html`<${PopoverPanel} anchor=${anchor} placement=${placement} label=${label} class=${cls} onClose=${close}>${typeof content === 'function' ? content(close) : content}<//>`, host);
  return { close };
}
