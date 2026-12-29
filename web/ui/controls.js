// Studiolo UI kit: buttons, icons, form controls and small display pieces.
// Form controls are controlled: pass `value` (or `checked`) and `onChange(newValue)`; onChange gets the value, not the event.
import { html, render, useId, useRef, useState, useEffect, useLayoutEffect } from '/os/lib.js';

export const cx = (...parts) => parts.filter(Boolean).join(' ');

export const PIGMENTS = ['lapis', 'vermilion', 'verdigris', 'ochre', 'malachite', 'murex'];
const PIGMENT_LABELS = { lapis: 'Lapis', vermilion: 'Vermilion', verdigris: 'Verdigris', ochre: 'Ochre', malachite: 'Malachite', murex: 'Murex' };

// Internal glyphs drawn by ui.css, so the kit works before the icon set exists.
export function Glyph({ name, class: cls }) {
  return html`<span class=${cx('st-glyph', `st-glyph--${name}`, cls)} aria-hidden="true"></span>`;
}

// Icon files are checked once per name, so a missing file is not requested again and again.
const iconStatus = new Map(); // name -> 'pending' | 'ok' | 'missing'
const iconWaiters = new Map();
const iconUrl = (name) => `/theme/icons/ui/${name}.svg`;
function settleIcon(name, status) {
  iconStatus.set(name, status);
  for (const fn of iconWaiters.get(name) || []) fn();
  iconWaiters.delete(name);
}
function useIconStatus(name) {
  const [, force] = useState(0);
  useEffect(() => {
    if (!name || iconStatus.get(name) === 'ok' || iconStatus.get(name) === 'missing') return undefined;
    const fn = () => force((n) => n + 1);
    if (!iconWaiters.has(name)) iconWaiters.set(name, new Set());
    iconWaiters.get(name).add(fn);
    if (!iconStatus.has(name)) {
      iconStatus.set(name, 'pending');
      const img = new Image();
      img.onload = () => settleIcon(name, 'ok');
      img.onerror = () => settleIcon(name, 'missing');
      img.src = iconUrl(name);
    }
    return () => iconWaiters.get(name)?.delete(fn);
  }, [name]);
  return iconStatus.get(name) || 'pending';
}
const validIcon = (name) => !!name && /^[a-z0-9-]+$/.test(name);

// <Icon name="close" /> draws /theme/icons/ui/close.svg in currentColor. A missing file shows nothing.
export function Icon({ name, size = 16, title, class: cls }) {
  const status = useIconStatus(validIcon(name) ? name : null);
  if (!validIcon(name) || status === 'missing') return null;
  const px = typeof size === 'number' ? `${size}px` : size;
  return html`<span
    class=${cx('st-icon', cls)}
    style=${{ '--st-glyph': `url("${iconUrl(name)}")`, width: px, height: px }}
    role=${title ? 'img' : undefined}
    aria-label=${title || undefined}
    aria-hidden=${title ? undefined : 'true'}
  ></span>`;
}

export function Button({ variant = 'default', size = 'm', icon, type = 'button', class: cls, buttonRef, children, ...rest }) {
  return html`<button
    ref=${buttonRef}
    type=${type}
    class=${cx('st-btn', `st-btn--${variant}`, `st-btn--${size}`, cls)}
    ...${rest}
  >${icon && html`<${Icon} name=${icon} size=${size === 's' ? 14 : 16} />`}${children != null && children !== '' && html`<span class="st-btn__label">${children}</span>`}</button>`;
}

export function IconButton({ icon, label, variant = 'quiet', size = 'm', pressed, class: cls, buttonRef, ...rest }) {
  if (!label) console.warn('[ui] IconButton needs a label', icon);
  // Until the icon file exists, show the label's first letter so the button is never blank.
  const missing = useIconStatus(validIcon(icon) ? icon : null) === 'missing' || !validIcon(icon);
  return html`<button
    ref=${buttonRef}
    type="button"
    class=${cx('st-iconbtn', `st-iconbtn--${variant}`, `st-iconbtn--${size}`, cls)}
    aria-label=${label}
    title=${label}
    aria-pressed=${pressed === undefined ? undefined : String(!!pressed)}
    ...${rest}
  >${missing ? html`<span class="st-iconbtn__letter" aria-hidden="true">${(label || '?').trim().charAt(0).toUpperCase()}</span>` : html`<${Icon} name=${icon} size=${size === 's' ? 14 : 16} />`}</button>`;
}

function Field({ id, label, hint, error, class: cls, children }) {
  return html`<div class=${cx('st-field', error && 'st-field--error', cls)}>
    ${label && html`<label class="st-field__label" for=${id}>${label}</label>`}
    ${children}
    ${error
      ? html`<div class="st-field__error" id=${`${id}-msg`} role="alert">${error}</div>`
      : hint && html`<div class="st-field__hint" id=${`${id}-msg`}>${hint}</div>`}
  </div>`;
}

function fieldProps(id, error, hint) {
  return {
    id,
    'aria-invalid': error ? 'true' : undefined,
    'aria-describedby': error || hint ? `${id}-msg` : undefined,
  };
}

export function TextField({ label, hint, error, value, onChange, inputRef, class: cls, id, type = 'text', ...rest }) {
  const auto = useId();
  const fid = id || `st${auto}`;
  return html`<${Field} id=${fid} label=${label} hint=${hint} error=${error} class=${cls}>
    <input
      ...${fieldProps(fid, error, hint)}
      ref=${inputRef}
      class="st-input"
      type=${type}
      value=${value}
      onInput=${(e) => onChange?.(e.currentTarget.value)}
      ...${rest}
    />
  <//>`;
}

export function TextArea({ label, hint, error, value, onChange, inputRef, class: cls, id, rows = 4, ...rest }) {
  const auto = useId();
  const fid = id || `st${auto}`;
  return html`<${Field} id=${fid} label=${label} hint=${hint} error=${error} class=${cls}>
    <textarea
      ...${fieldProps(fid, error, hint)}
      ref=${inputRef}
      class="st-input st-textarea"
      rows=${rows}
      value=${value}
      onInput=${(e) => onChange?.(e.currentTarget.value)}
      ...${rest}
    ></textarea>
  <//>`;
}

export function SearchField({ value = '', onChange, placeholder = 'Search', label = 'Search', inputRef, class: cls, ...rest }) {
  const own = useRef();
  const ref = inputRef || own;
  const clear = () => {
    onChange?.('');
    ref.current?.focus();
  };
  return html`<div class=${cx('st-search', cls)}>
    <${Glyph} name="search" class="st-search__glyph" />
    <input
      ref=${ref}
      class="st-input st-search__input"
      type="search"
      aria-label=${label}
      placeholder=${placeholder}
      value=${value}
      onInput=${(e) => onChange?.(e.currentTarget.value)}
      onKeyDown=${(e) => {
        if (e.key === 'Escape' && value) {
          e.preventDefault();
          e.stopPropagation();
          clear();
        }
      }}
      ...${rest}
    />
    ${value && html`<button type="button" class="st-search__clear" aria-label="Clear search" title="Clear search" onClick=${clear}><${Glyph} name="close" /></button>`}
  </div>`;
}

const normOptions = (options = []) =>
  options.map((o) => (typeof o === 'object' && o !== null ? o : { value: o, label: String(o) }));

export function Select({ label, hint, error, value, onChange, options, class: cls, id, ...rest }) {
  const auto = useId();
  const fid = id || `st${auto}`;
  const opts = normOptions(options);
  return html`<${Field} id=${fid} label=${label} hint=${hint} error=${error} class=${cls}>
    <select
      ...${fieldProps(fid, error, hint)}
      class="st-input st-select"
      value=${value}
      onChange=${(e) => {
        const o = opts[e.currentTarget.selectedIndex];
        onChange?.(o ? o.value : e.currentTarget.value);
      }}
      ...${rest}
    >
      ${opts.map((o) => html`<option key=${String(o.value)} value=${String(o.value)} disabled=${o.disabled} selected=${o.value === value}>${o.label}</option>`)}
    </select>
  <//>`;
}

export function Checkbox({ checked, onChange, label, indeterminate = false, disabled, class: cls, ...rest }) {
  const ref = useRef();
  useLayoutEffect(() => {
    if (ref.current) ref.current.indeterminate = !!indeterminate;
  });
  return html`<label class=${cx('st-check', disabled && 'is-disabled', cls)}>
    <input
      ref=${ref}
      type="checkbox"
      class="st-check__box"
      checked=${!!checked}
      disabled=${disabled}
      onChange=${(e) => onChange?.(e.currentTarget.checked)}
      ...${rest}
    />
    ${label && html`<span class="st-check__label">${label}</span>`}
  </label>`;
}

export function Switch({ checked, onChange, label, disabled, class: cls, ...rest }) {
  return html`<label class=${cx('st-switch', disabled && 'is-disabled', cls)}>
    <input
      type="checkbox"
      role="switch"
      class="st-switch__track"
      checked=${!!checked}
      aria-checked=${String(!!checked)}
      disabled=${disabled}
      onChange=${(e) => onChange?.(e.currentTarget.checked)}
      ...${rest}
    />
    ${label && html`<span class="st-switch__label">${label}</span>`}
  </label>`;
}

export function Slider({ label, value = 0, onChange, min = 0, max = 100, step = 1, format, class: cls, id, ...rest }) {
  const auto = useId();
  const fid = id || `st${auto}`;
  const shown = format ? format(value) : String(value);
  return html`<${Field} id=${fid} label=${label} class=${cls}>
    <div class="st-slider">
      <input
        id=${fid}
        type="range"
        min=${min}
        max=${max}
        step=${step}
        value=${value}
        aria-valuetext=${shown}
        onInput=${(e) => onChange?.(Number(e.currentTarget.value))}
        ...${rest}
      />
      <output class="st-slider__value" for=${fid}>${shown}</output>
    </div>
  <//>`;
}

// Radio-group keyboard: arrows move and select, Home/End jump. Shared by Segmented and ColorSwatches.
function radioKeys(e, opts, value, onChange, refs) {
  const enabled = opts.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
  if (!enabled.length) return;
  const cur = Math.max(0, enabled.indexOf(opts.findIndex((o) => o.value === value)));
  let next;
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = enabled[(cur + 1) % enabled.length];
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = enabled[(cur - 1 + enabled.length) % enabled.length];
  else if (e.key === 'Home') next = enabled[0];
  else if (e.key === 'End') next = enabled[enabled.length - 1];
  else return;
  e.preventDefault();
  onChange?.(opts[next].value);
  refs.current[next]?.focus();
}

export function Segmented({ options, value, onChange, label, size = 'm', class: cls }) {
  const opts = normOptions(options);
  const refs = useRef([]);
  const sel = opts.findIndex((o) => o.value === value);
  return html`<div
    class=${cx('st-seg', `st-seg--${size}`, cls)}
    role="radiogroup"
    aria-label=${label}
    onKeyDown=${(e) => radioKeys(e, opts, value, onChange, refs)}
  >
    ${opts.map(
      (o, i) => html`<button
        key=${String(o.value)}
        type="button"
        role="radio"
        ref=${(el) => (refs.current[i] = el)}
        aria-checked=${String(i === sel)}
        tabindex=${i === sel || (sel < 0 && i === 0) ? 0 : -1}
        disabled=${o.disabled}
        class=${cx('st-seg__item', i === sel && 'is-selected')}
        onClick=${() => onChange?.(o.value)}
      >${o.icon && html`<${Icon} name=${o.icon} size=${14} />`}${o.label}</button>`
    )}
  </div>`;
}

// value is 'YYYY-MM-DD' (DateField) or 'HH:MM' (TimeField), in local time.
export function DateField({ class: cls, ...rest }) {
  return html`<${TextField} ...${rest} type="date" class=${cx('st-datefield', cls)} />`;
}

export function TimeField({ class: cls, ...rest }) {
  return html`<${TextField} ...${rest} type="time" class=${cx('st-timefield', cls)} />`;
}

// options: pigment names ('lapis'...), CSS colours ('#c33'), or { value, label, color }. Default: the six pigments.
export function ColorSwatches({ options = PIGMENTS, value, onChange, label = 'Colour', class: cls }) {
  const refs = useRef([]);
  const opts = options.map((o) => {
    const item = typeof o === 'object' ? o : { value: o };
    const pigment = PIGMENTS.includes(item.color || item.value) ? item.color || item.value : null;
    return { ...item, pigment, label: item.label || PIGMENT_LABELS[item.value] || String(item.value) };
  });
  const sel = opts.findIndex((o) => o.value === value);
  return html`<div class=${cx('st-swatches', cls)} role="radiogroup" aria-label=${label} onKeyDown=${(e) => radioKeys(e, opts, value, onChange, refs)}>
    ${opts.map(
      (o, i) => html`<button
        key=${String(o.value)}
        type="button"
        role="radio"
        ref=${(el) => (refs.current[i] = el)}
        aria-checked=${String(i === sel)}
        aria-label=${o.label}
        title=${o.label}
        tabindex=${i === sel || (sel < 0 && i === 0) ? 0 : -1}
        data-accent=${o.pigment || undefined}
        style=${o.pigment ? undefined : { background: o.color || o.value }}
        class=${cx('st-swatch', i === sel && 'is-selected')}
        onClick=${() => onChange?.(o.value)}
      ></button>`
    )}
  </div>`;
}

export function Spinner({ size = 'm', label = 'Loading', class: cls }) {
  return html`<span class=${cx('st-spinner', `st-spinner--${size}`, cls)} role="status" aria-label=${label}></span>`;
}

// value from 0 to max; leave value undefined for an indeterminate bar.
export function ProgressBar({ value, max = 1, label = 'Progress', class: cls }) {
  const indeterminate = value == null;
  const pct = indeterminate ? 0 : Math.max(0, Math.min(100, (value / max) * 100));
  return html`<div
    class=${cx('st-progress', indeterminate && 'st-progress--indeterminate', cls)}
    role="progressbar"
    aria-label=${label}
    aria-valuemin="0"
    aria-valuemax=${max}
    aria-valuenow=${indeterminate ? undefined : value}
  ><div class="st-progress__bar" style=${indeterminate ? undefined : { width: `${pct}%` }}></div></div>`;
}

// <Badge inline> sits in the text flow (list rows, tabs, headings). Without it the badge keeps the
// shell's corner placement (position: absolute at the top right of its positioned parent).
export function Badge({ kind = 'neutral', inline = false, class: cls, children }) {
  return html`<span class=${cx('st-badge', `st-badge--${kind}`, inline && 'st-badge--inline', cls)}>${children}</span>`;
}

export function pigmentFor(name = '') {
  let h = 0;
  for (const ch of String(name).toLowerCase()) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return PIGMENTS[h % PIGMENTS.length];
}

export function initials(name = '') {
  const words = String(name).trim().split(/[\s._-]+/).filter(Boolean);
  if (!words.length) return '?';
  const first = [...words[0]][0] || '';
  const second = words.length > 1 ? [...words[words.length - 1]][0] || '' : '';
  return (first + second).toUpperCase();
}

export function Avatar({ name = '', size = 32, src, class: cls }) {
  return html`<span
    class=${cx('st-avatar', cls)}
    data-accent=${pigmentFor(name)}
    style=${{ '--st-avatar-size': `${size}px` }}
    role="img"
    aria-label=${name || 'Unknown person'}
    title=${name}
  >${src ? html`<img src=${src} alt="" />` : initials(name)}</span>`;
}

// <Kbd>Ctrl+K</Kbd> draws each key as a keycap.
export function Kbd({ children, class: cls }) {
  const text = typeof children === 'string' ? children : null;
  const keys = text && text.length > 1 ? text.split(/\+(?!$)/) : null;
  return html`<kbd class=${cx('st-kbd', cls)}>${
    keys ? keys.map((k, i) => html`${i > 0 && html`<span class="st-kbd__plus">+</span>`}<kbd>${k}</kbd>`) : html`<kbd>${children}</kbd>`
  }</kbd>`;
}

export function EmptyState({ icon, title, text, action, class: cls, children }) {
  return html`<div class=${cx('st-empty', cls)}>
    ${icon && html`<${Icon} name=${icon} size=${40} class="st-empty__icon" />`}
    ${title && html`<h3 class="st-empty__title">${title}</h3>`}
    ${text && html`<p class="st-empty__text">${text}</p>`}
    ${action && html`<${Button} variant="primary" icon=${action.icon} onClick=${action.onClick}>${action.label}<//>`}
    ${children}
  </div>`;
}

// Number input with - and + steppers. value is a number or null (empty). ArrowUp/ArrowDown step too.
export function NumberField({ label, hint, error, value, onChange, min, max, step = 1, class: cls, id, ...rest }) {
  const auto = useId();
  const fid = id || `st${auto}`;
  const [text, setText] = useState(value == null ? '' : String(value));
  useEffect(() => {
    if (value == null ? text.trim() !== '' : Number(text.replace(',', '.')) !== value) setText(value == null ? '' : String(value));
  }, [value]);
  const clamp = (v) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v));
  const decimals = (String(step).split('.')[1] || '').length;
  const bump = (dir) => {
    const base = Number.isFinite(value) ? value : min ?? 0;
    const next = clamp(Number((base + dir * step).toFixed(decimals)));
    setText(String(next));
    onChange?.(next);
  };
  return html`<${Field} id=${fid} label=${label} hint=${hint} error=${error} class=${cls}>
    <div class="st-number">
      <button type="button" class="st-number__step" tabindex="-1" aria-label="Decrease" disabled=${min != null && value != null && value <= min} onClick=${() => bump(-1)}>−</button>
      <input
        ...${fieldProps(fid, error, hint)}
        class="st-input st-number__input"
        type="text"
        inputmode="decimal"
        role="spinbutton"
        aria-valuenow=${value ?? undefined}
        aria-valuemin=${min}
        aria-valuemax=${max}
        value=${text}
        onInput=${(e) => {
          const t = e.currentTarget.value;
          setText(t);
          if (t.trim() === '') return onChange?.(null);
          const n = Number(t.trim().replace(',', '.'));
          if (Number.isFinite(n)) onChange?.(n);
        }}
        onKeyDown=${(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            bump(e.key === 'ArrowUp' ? 1 : -1);
          }
        }}
        onBlur=${() => {
          if (value != null && clamp(value) !== value) {
            setText(String(clamp(value)));
            onChange?.(clamp(value));
          } else setText(value == null ? '' : String(value));
        }}
        ...${rest}
      />
      <button type="button" class="st-number__step" tabindex="-1" aria-label="Increase" disabled=${max != null && value != null && value >= max} onClick=${() => bump(1)}>+</button>
    </div>
  <//>`;
}

// <Tooltip text="Delete">...</Tooltip>: a small label after a short hover or on keyboard focus.
let tipHost = null;
function TipBubble({ rect, text }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const el = ref.current;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let top = rect.top - h - 6;
    if (top < 4) top = rect.bottom + 6;
    const left = Math.max(4, Math.min(rect.left + rect.width / 2 - w / 2, window.innerWidth - w - 4));
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.visibility = 'visible';
  });
  return html`<div ref=${ref} class="st-tooltip" role="tooltip">${text}</div>`;
}
function hideTip() {
  if (tipHost) render(null, tipHost);
}
export function Tooltip({ text, children, delay = 450 }) {
  const ref = useRef();
  const timer = useRef();
  const show = (wait) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (!ref.current || !text) return;
      if (!tipHost || !tipHost.isConnected) {
        tipHost = document.createElement('div');
        tipHost.className = 'st-layer st-tooltip-layer';
        document.body.appendChild(tipHost);
      }
      render(html`<${TipBubble} rect=${ref.current.getBoundingClientRect()} text=${text} />`, tipHost);
    }, wait);
  };
  const hide = () => {
    clearTimeout(timer.current);
    queueMicrotask(hideTip);
  };
  useEffect(() => hide, []);
  return html`<span
    ref=${ref}
    class="st-tooltip-anchor"
    onMouseEnter=${() => show(delay)}
    onMouseLeave=${hide}
    onfocusin=${() => show(150)}
    onfocusout=${hide}
    onMouseDown=${hide}
    onKeyDown=${(e) => e.key === 'Escape' && hideTip()}
  >${children}</span>`;
}

// value: array of strings. Enter or comma adds the typed tag, Backspace in the empty box removes the last one.
export function TagInput({ label, hint, error, value = [], onChange, placeholder = 'Add a tag', class: cls, id }) {
  const auto = useId();
  const fid = id || `st${auto}`;
  const [text, setText] = useState('');
  const box = useRef();
  const add = (raw) => {
    const tag = raw.trim().replace(/,+$/, '').trim();
    setText('');
    if (tag && !value.some((v) => v.toLowerCase() === tag.toLowerCase())) onChange?.([...value, tag]);
  };
  const remove = (i) => onChange?.(value.filter((_, k) => k !== i));
  return html`<${Field} id=${fid} label=${label} hint=${hint} error=${error} class=${cls}>
    <div ref=${box} class="st-input st-tags" onMouseDown=${(e) => {
      if (e.target === e.currentTarget) {
        e.preventDefault();
        e.currentTarget.querySelector('input')?.focus();
      }
    }}>
      ${value.map(
        (tag, i) => html`<span key=${tag} class="st-tag">${tag}<button type="button" class="st-tag__remove" aria-label=${`Remove ${tag}`} title=${`Remove ${tag}`} onClick=${() => {
            remove(i);
            box.current?.querySelector('input')?.focus();
          }}><${Glyph} name="close" /></button></span>`
      )}
      <input
        ...${fieldProps(fid, error, hint)}
        class="st-tags__input"
        value=${text}
        placeholder=${value.length ? '' : placeholder}
        onInput=${(e) => {
          const v = e.currentTarget.value;
          if (v.includes(',')) v.split(',').slice(0, -1).forEach((part) => add(part));
          setText(v.includes(',') ? v.split(',').pop() : v);
        }}
        onKeyDown=${(e) => {
          if (e.key === 'Enter' && text.trim()) {
            e.preventDefault();
            add(text);
          } else if (e.key === 'Backspace' && !text && value.length) remove(value.length - 1);
        }}
        onBlur=${() => text.trim() && add(text)}
      />
    </div>
  <//>`;
}
