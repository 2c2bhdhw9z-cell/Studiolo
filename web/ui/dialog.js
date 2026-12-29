// Studiolo UI kit: modal dialogs and the confirm / prompt / alert helpers.
import { html, render, useState, useRef, useLayoutEffect, useId } from '/os/lib.js';
import { cx, Button, TextField, Glyph } from './controls.js';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const open = []; // open dialog elements, topmost last

function focusables(el) {
  return [...el.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null || n === document.activeElement);
}

// Keeps focus inside the topmost dialog even when something outside tries to take it.
document.addEventListener(
  'focusin',
  (e) => {
    const top = open[open.length - 1];
    if (top && !top.contains(e.target) && !e.target.closest?.('.st-menu-layer, .st-toasts, .st-popover-layer')) (focusables(top)[0] || top).focus({ preventScroll: true });
  },
  true
);

export function DialogPanel({ title, children, footer, onClose, size = 'm', role = 'dialog', class: cls }) {
  const ref = useRef();
  const titleId = `st${useId()}`;
  useLayoutEffect(() => {
    const prev = document.activeElement;
    const el = ref.current;
    open.push(el);
    const target = el.querySelector('[data-autofocus]') || focusables(el.querySelector('.st-dialog__body'))[0] || el;
    target.focus({ preventScroll: true });
    if (target.tagName === 'INPUT' && target.select) target.select();
    return () => {
      open.splice(open.indexOf(el), 1);
      if (prev && prev.focus && prev.isConnected) prev.focus({ preventScroll: true });
    };
  }, []);
  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose?.();
    } else if (e.key === 'Tab') {
      const f = focusables(ref.current);
      if (!f.length) return e.preventDefault();
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) {
        e.preventDefault();
        f[f.length - 1].focus();
      } else if (!e.shiftKey && i === f.length - 1) {
        e.preventDefault();
        f[0].focus();
      }
    }
    e.stopPropagation();
  }
  return html`<div class="st-dialog-backdrop" onMouseDown=${(e) => e.target === e.currentTarget && e.preventDefault()}>
    <div
      ref=${ref}
      class=${cx('st-dialog', `st-dialog--${size}`, cls)}
      role=${role}
      aria-modal="true"
      aria-labelledby=${title ? titleId : undefined}
      tabindex="-1"
      onKeyDown=${onKeyDown}
    >
      <div class="st-dialog__head">
        <h2 class="st-dialog__title" id=${titleId}>${title}</h2>
        <button type="button" class="st-dialog__close" aria-label="Close" title="Close" onClick=${() => onClose?.()}><${Glyph} name="close" /></button>
      </div>
      <div class="st-dialog__body">${children}</div>
      ${footer && html`<div class="st-dialog__foot">${footer}</div>`}
    </div>
  </div>`;
}

// <Dialog open title="..." onClose=${fn} footer=${buttons}>content</Dialog>. Rendered on top of the whole page.
// Put data-autofocus on the element that should get focus first.
export function Dialog({ open: isOpen = true, ...props }) {
  const hostRef = useRef(null);
  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    const host = document.createElement('div');
    host.className = 'st-layer st-dialog-layer';
    document.body.appendChild(host);
    hostRef.current = host;
    return () => {
      render(null, host);
      host.remove();
      hostRef.current = null;
    };
  }, [isOpen]);
  useLayoutEffect(() => {
    if (isOpen && hostRef.current) render(html`<${DialogPanel} ...${props} />`, hostRef.current);
  });
  return null;
}

function mount(vnodeFor) {
  const host = document.createElement('div');
  host.className = 'st-layer st-dialog-layer';
  document.body.appendChild(host);
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      render(null, host);
      host.remove();
      resolve(value);
    };
    render(vnodeFor(done), host);
  });
}

// await confirm({ title, message, confirmLabel, cancelLabel, danger }) -> true or false
export function confirm({ title = 'Are you sure?', message, confirmLabel = 'OK', cancelLabel = 'Cancel', danger = false } = {}) {
  return mount(
    (done) => html`<${DialogPanel}
      title=${title}
      size="s"
      role="alertdialog"
      onClose=${() => done(false)}
      footer=${html`<${Button} onClick=${() => done(false)} data-autofocus=${danger ? '' : undefined}>${cancelLabel}<//>
        <${Button} variant=${danger ? 'danger' : 'primary'} onClick=${() => done(true)} data-autofocus=${danger ? undefined : ''}>${confirmLabel}<//>`}
    >${message && html`<p class="st-dialog__message">${message}</p>`}<//>`
  );
}

// await alert({ title, message, okLabel }) -> undefined
export function alert({ title = 'Notice', message, okLabel = 'OK' } = {}) {
  return mount(
    (done) => html`<${DialogPanel}
      title=${title}
      size="s"
      role="alertdialog"
      onClose=${() => done(undefined)}
      footer=${html`<${Button} variant="primary" onClick=${() => done(undefined)} data-autofocus="">${okLabel}<//>`}
    >${message && html`<p class="st-dialog__message">${message}</p>`}<//>`
  );
}

function PromptDialog({ title, label, value, placeholder, validate, confirmLabel, cancelLabel, message, done }) {
  const [text, setText] = useState(value ?? '');
  const [error, setError] = useState(null);
  const tried = useRef(false);
  const formId = `st${useId()}`;
  const check = async (v) => (validate ? (await validate(v)) || null : null);
  async function submit(e) {
    e?.preventDefault();
    const msg = await check(text);
    tried.current = true;
    setError(msg);
    if (!msg) done(text);
  }
  function onChange(v) {
    setText(v);
    if (tried.current) check(v).then(setError);
  }
  return html`<${DialogPanel}
    title=${title}
    size="s"
    onClose=${() => done(null)}
    footer=${html`<${Button} onClick=${() => done(null)}>${cancelLabel}<//>
      <${Button} variant="primary" type="submit" form=${formId}>${confirmLabel}<//>`}
  >
    ${message && html`<p class="st-dialog__message">${message}</p>`}
    <form id=${formId} class="st-prompt" onSubmit=${submit} noValidate>
      <${TextField} label=${label} value=${text} onChange=${onChange} placeholder=${placeholder} error=${error} data-autofocus="" autocomplete="off" />
    </form>
  <//>`;
}

// await prompt({ title, label, value, placeholder, validate }) -> the text, or null when cancelled.
// validate(text) returns an error message (shown under the field) or nothing when the text is fine.
export function prompt({ title = 'Enter a value', label, value = '', placeholder, validate, message, confirmLabel = 'OK', cancelLabel = 'Cancel' } = {}) {
  return mount(
    (done) => html`<${PromptDialog}
      title=${title}
      label=${label}
      value=${value}
      placeholder=${placeholder}
      validate=${validate}
      message=${message}
      confirmLabel=${confirmLabel}
      cancelLabel=${cancelLabel}
      done=${done}
    />`
  );
}
