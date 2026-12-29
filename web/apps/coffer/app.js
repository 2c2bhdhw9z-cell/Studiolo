// Coffer: a password vault encrypted in the browser. The master passphrase and the key never leave
// this tab; the server stores one document /api/data/coffer/vault/main with
// { salt, iterations, verifier, items: [{ id, iv, ciphertext }] } and nothing else of ours.
import { html, useEffect, useMemo, useRef, useState } from '/os/lib.js';
import { clientId } from '/os/api.js';
import {
  Button, IconButton, Icon, TextField, TextArea, SearchField, Checkbox, Slider, Segmented, Select,
  Sidebar, SidebarHeading, SidebarItem, ListView, EmptyState, Dialog, Spinner, MenuButton,
  confirm, toast, openFileDialog, saveFileDialog, formatRelative,
} from '/ui/index.js';
import * as C from './crypto.js';

const DOC = '/api/data/coffer/vault/main';
const IDLE_MS = 5 * 60 * 1000;
const CLEAR_MS = 30 * 1000;
const FORMAT = 'studiolo-coffer';
const TYPES = {
  login: { label: 'Login', plural: 'Logins', icon: 'key' },
  note: { label: 'Secure note', plural: 'Secure notes', icon: 'sticky' },
  card: { label: 'Card', plural: 'Cards', icon: 'password' },
};
const BLANK = { title: '', username: '', password: '', website: '', notes: '', holder: '', number: '', expiry: '', cvv: '', favourite: false };

// ---- Clipboard: copy a secret, clear it after 30 s if it is still there ------------------------------
const clip = { timer: 0, hash: null, foreign: false, waiting: false };
if (typeof document !== 'undefined') {
  const mark = () => { clip.foreign = true; };
  document.addEventListener('copy', mark, true);
  document.addEventListener('cut', mark, true);
}

async function copyText(text, what, secret) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    toast('The browser did not allow copying. Click in the window and try again.', { kind: 'error' });
    return;
  }
  if (!secret) {
    clip.foreign = true; // the clipboard no longer holds a secret: leave it alone
    toast(`${what} copied.`, { kind: 'success' });
    return;
  }
  clip.hash = await C.sha256(text); // only a hash is kept, never the secret itself
  clip.foreign = false;
  clearTimeout(clip.timer);
  clip.timer = setTimeout(clearClipboard, CLEAR_MS);
  toast(`${what} copied. The clipboard is cleared in 30 seconds.`, { kind: 'success' });
}

// Read the clipboard only when the browser already allows it (never trigger a permission prompt);
// otherwise assume it still holds the secret unless something else was copied in Studiolo since.
async function stillHolds(hash) {
  try {
    const st = await navigator.permissions?.query({ name: 'clipboard-read' });
    if (st?.state === 'granted') {
      const text = await Promise.race([
        navigator.clipboard.readText(),
        new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 1000)),
      ]);
      return (await C.sha256(text)) === hash;
    }
  } catch { /* fall through to the safe guess */ }
  return !clip.foreign;
}

async function clearClipboard() {
  const hash = clip.hash;
  if (!hash) return;
  if (!(await stillHolds(hash))) {
    clip.hash = null;
    return;
  }
  try {
    await navigator.clipboard.writeText('');
    clip.hash = null;
  } catch {
    retryOnActivity(); // the browser wants a focused page or a user gesture: clear on the next click or key
  }
}

function retryOnActivity() {
  if (clip.waiting) return;
  clip.waiting = true;
  const evs = ['pointerdown', 'keydown'];
  const again = () => {
    clip.waiting = false;
    for (const t of evs) document.removeEventListener(t, again, true);
    window.removeEventListener('focus', again);
    clearClipboard();
  };
  for (const t of evs) document.addEventListener(t, again, true);
  window.addEventListener('focus', again);
}

// ---- Helpers --------------------------------------------------------------------------------------
function websiteHref(w) {
  const s = String(w || '').trim();
  if (/^https?:\/\/[^\s]+$/i.test(s)) return s;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(s)) return `https://${s}`;
  return null;
}
function lastFour(n) {
  const d = String(n || '').replace(/\D/g, '');
  return d.length > 4 ? `•••• ${d.slice(-4)}` : '••••';
}
function subtitle(it) {
  if (it.type === 'login') return it.username || it.website || 'Login';
  if (it.type === 'card') return it.number ? lastFour(it.number) : 'Card';
  return 'Secure note'; // the note text shows only when the note is opened
}
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function saveMessage(err) {
  if (err?.status === 413) return 'The vault is full: the server keeps up to 256 KB of encrypted data. Delete some items or shorten long notes.';
  return `Could not save to the server: ${err?.message || err}`;
}

// ---- Strength meter --------------------------------------------------------------------------------
function Meter({ value }) {
  const st = C.strength(value);
  return html`<div class="coffer-meter" data-score=${value ? st.score : -1}>
    <div class="coffer-meter__bar" role="meter" aria-label="Passphrase strength" aria-valuemin="0" aria-valuemax="4"
      aria-valuenow=${value ? st.score : 0} aria-valuetext=${value ? st.label : 'Empty'}>
      ${[0, 1, 2, 3, 4].map((i) => html`<span class=${value && i <= st.score ? 'on' : ''}></span>`)}
    </div>
    <span class="coffer-meter__label">${value ? `${st.label} · about ${st.bits} bits` : 'Strength shows here as you type'}</span>
  </div>`;
}

function useFocus(ref, dep) {
  useEffect(() => { setTimeout(() => ref.current?.focus(), 30); }, [dep]);
}

// ---- Create and unlock -----------------------------------------------------------------------------
function CreateVault({ onCreate, onRestore }) {
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const first = useRef();
  useFocus(first, 0);
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    if (pass.length < 8) return setErr('Use at least 8 characters. Four or five unrelated words work well.');
    if (C.strength(pass).score < 1) return setErr('This passphrase is too easy to guess. Try four or five unrelated words.');
    if (pass !== again) return setErr('The two passphrases are not the same.');
    setErr('');
    setBusy(true);
    try {
      await onCreate(pass);
    } catch (x) {
      setErr(x.message);
      setBusy(false);
    }
  }
  return html`<form class="coffer-gate" onSubmit=${submit}>
    <div class="coffer-gate__icon"><${Icon} name="shield" size=${36} /></div>
    <h2 class="coffer-gate__title">Create your vault</h2>
    <p class="coffer-gate__text">Choose a master passphrase. Coffer encrypts everything in this browser, so the server only ever keeps encrypted data.</p>
    <${TextField} label="Master passphrase" type=${show ? 'text' : 'password'} value=${pass} onChange=${setPass}
      inputRef=${first} autocomplete="new-password" spellcheck="false" name="coffer-new" />
    <${Meter} value=${pass} />
    <${TextField} label="Confirm passphrase" type=${show ? 'text' : 'password'} value=${again} onChange=${setAgain}
      autocomplete="new-password" spellcheck="false" name="coffer-confirm"
      error=${again && pass && again !== pass && again.length >= pass.length ? 'Not the same as above.' : ''} />
    <${Checkbox} label="Show passphrase" checked=${show} onChange=${setShow} />
    <p class="coffer-gate__warn"><${Icon} name="warning" size=${16} /> A forgotten passphrase cannot be recovered by anyone, so keep it somewhere safe.</p>
    ${err && html`<p class="coffer-error" role="alert">${err}</p>`}
    <div class="coffer-gate__actions">
      <${Button} type="submit" variant="primary" disabled=${busy}>${busy ? 'Creating…' : 'Create vault'}<//>
      <${Button} variant="quiet" icon="import" onClick=${onRestore} disabled=${busy}>Restore a backup…<//>
    </div>
  </form>`;
}

function Unlock({ onUnlock, notice, count }) {
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const input = useRef();
  useFocus(input, 0);
  async function submit(e) {
    e.preventDefault();
    if (busy || !pass) return;
    setBusy(true);
    setErr('');
    try {
      await onUnlock(pass);
    } catch (x) {
      setErr(x instanceof C.WrongPassphrase ? x.message : `Could not unlock: ${x.message}`);
      setBusy(false);
      setTimeout(() => input.current?.select(), 0);
    }
  }
  return html`<form class="coffer-gate" onSubmit=${submit}>
    <div class="coffer-gate__icon"><${Icon} name="lock" size=${36} /></div>
    <h2 class="coffer-gate__title">Coffer is locked</h2>
    <p class="coffer-gate__text">${notice || `Enter your master passphrase to open ${count === 1 ? '1 item' : `${count} items`}.`}</p>
    <${TextField} label="Master passphrase" type="password" value=${pass} onChange=${setPass} inputRef=${input}
      autocomplete="current-password" spellcheck="false" name="coffer-pass" error=${err} disabled=${busy} />
    <div class="coffer-gate__actions">
      <${Button} type="submit" variant="primary" icon="lock-open" disabled=${busy || !pass}>${busy ? 'Unlocking…' : 'Unlock'}<//>
      ${busy && html`<${Spinner} size="s" />`}
    </div>
  </form>`;
}

// ---- Dialogs ---------------------------------------------------------------------------------------
const GEN_DEFAULT = { mode: 'chars', length: 20, lower: true, upper: true, digits: true, symbols: true, words: 5, separator: '-', capitalize: false };

function Generator({ onClose, onUse }) {
  const [opts, setOpts] = useState(GEN_DEFAULT);
  const make = (o) => (o.mode === 'words' ? C.generatePassphrase(o) : C.generatePassword(o));
  const [value, setValue] = useState(() => make(GEN_DEFAULT));
  function change(patch) {
    const o = { ...opts, ...patch };
    if (o.mode === 'chars' && !(o.lower || o.upper || o.digits || o.symbols)) {
      toast('Keep at least one kind of character.', { kind: 'warning' });
      return;
    }
    setOpts(o);
    setValue(make(o));
  }
  const footer = html`
    <${Button} icon="refresh" onClick=${() => setValue(make(opts))}>Regenerate<//>
    <${Button} icon="copy" onClick=${() => copyText(value, 'Password', true)}>Copy<//>
    ${onUse && html`<${Button} variant="primary" onClick=${() => { onUse(value); onClose(); }}>Use password<//>`}
    ${!onUse && html`<${Button} onClick=${onClose}>Close<//>`}`;
  return html`<${Dialog} open title="Password generator" onClose=${onClose} footer=${footer}>
    <div class="coffer-gen">
      <output class="coffer-gen__value" aria-live="polite" data-testid="generated">${value}</output>
      <p class="coffer-gen__bits">About ${C.generatorBits(opts)} bits of randomness${opts.mode === 'words' ? ` (${opts.words} words from a list of ${C.WORDS_COUNT})` : ''}.</p>
      <${Segmented} label="Kind" value=${opts.mode} onChange=${(m) => change({ mode: m })}
        options=${[{ value: 'chars', label: 'Characters' }, { value: 'words', label: 'Passphrase' }]} />
      ${opts.mode === 'chars' ? html`
        <${Slider} label="Length" min=${8} max=${64} value=${opts.length} onChange=${(v) => change({ length: v })} format=${(v) => `${v} characters`} />
        <div class="coffer-gen__sets">
          <${Checkbox} label="Lowercase a–z" checked=${opts.lower} onChange=${(v) => change({ lower: v })} />
          <${Checkbox} label="Uppercase A–Z" checked=${opts.upper} onChange=${(v) => change({ upper: v })} />
          <${Checkbox} label="Digits 0–9" checked=${opts.digits} onChange=${(v) => change({ digits: v })} />
          <${Checkbox} label="Symbols !#$%…" checked=${opts.symbols} onChange=${(v) => change({ symbols: v })} />
        </div>` : html`
        <${Slider} label="Words" min=${4} max=${6} value=${opts.words} onChange=${(v) => change({ words: v })} format=${(v) => `${v} words`} />
        <${Select} label="Between words" value=${opts.separator} onChange=${(v) => change({ separator: v })}
          options=${[{ value: '-', label: 'Hyphen  -' }, { value: ' ', label: 'Space' }, { value: '.', label: 'Full stop  .' }, { value: '_', label: 'Underscore  _' }]} />
        <${Checkbox} label="Capitalise each word" checked=${opts.capitalize} onChange=${(v) => change({ capitalize: v })} />`}
    </div>
  <//>`;
}

function ChangePassphrase({ onClose, onChange }) {
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e?.preventDefault();
    if (busy) return;
    if (!cur) return setErr('Enter your current passphrase.');
    if (next.length < 8 || C.strength(next).score < 1) return setErr('The new passphrase is too short or too easy to guess.');
    if (next !== again) return setErr('The two new passphrases are not the same.');
    if (next === cur) return setErr('The new passphrase is the same as the current one.');
    setBusy(true);
    setErr('');
    try {
      await onChange(cur, next);
      onClose();
    } catch (x) {
      setErr(x instanceof C.WrongPassphrase ? 'The current passphrase is not right. Nothing was changed.' : x.message);
      setBusy(false);
    }
  }
  const footer = html`<${Button} onClick=${onClose} disabled=${busy}>Cancel<//>
    <${Button} variant="primary" onClick=${submit} disabled=${busy}>${busy ? 'Encrypting again…' : 'Change passphrase'}<//>`;
  return html`<${Dialog} open title="Change master passphrase" onClose=${() => !busy && onClose()} footer=${footer}>
    <form class="coffer-form" onSubmit=${submit}>
      <p class="coffer-muted">Every item is encrypted again with a key from the new passphrase, in one save.</p>
      <${TextField} label="Current passphrase" type="password" value=${cur} onChange=${setCur} autocomplete="current-password" data-autofocus="" name="coffer-cur" />
      <${TextField} label="New passphrase" type="password" value=${next} onChange=${setNext} autocomplete="new-password" name="coffer-next" />
      <${Meter} value=${next} />
      <${TextField} label="Confirm new passphrase" type="password" value=${again} onChange=${setAgain} autocomplete="new-password" name="coffer-again" />
      ${err && html`<p class="coffer-error" role="alert">${err}</p>`}
      <button type="submit" hidden></button>
    </form>
  <//>`;
}

function AskPassphrase({ ask, onClose }) {
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e?.preventDefault();
    if (busy || !pass) return;
    setBusy(true);
    setErr('');
    try {
      await ask.run(pass);
      onClose();
    } catch (x) {
      setErr(x instanceof C.WrongPassphrase ? 'That passphrase does not open this backup.' : x.message);
      setBusy(false);
    }
  }
  const footer = html`<${Button} onClick=${onClose} disabled=${busy}>Cancel<//>
    <${Button} variant="primary" onClick=${submit} disabled=${busy || !pass}>${busy ? 'Opening…' : 'Import'}<//>`;
  return html`<${Dialog} open title=${ask.title} onClose=${() => !busy && onClose()} footer=${footer}>
    <form class="coffer-form" onSubmit=${submit}>
      <p class="coffer-muted">${ask.message}</p>
      <${TextField} label="Backup passphrase" type="password" value=${pass} onChange=${setPass} data-autofocus="" error=${err} name="coffer-backup-pass" />
      <button type="submit" hidden></button>
    </form>
  <//>`;
}

// ---- Item view and editor --------------------------------------------------------------------------
function Field({ label, value, secret, mask, mono, copy, link }) {
  const [shown, setShown] = useState(false);
  if (!value) return null;
  const href = link ? websiteHref(value) : null;
  return html`<div class="coffer-field">
    <div class="coffer-field__label">${label}</div>
    <div class=${`coffer-field__value${mono ? ' is-mono' : ''}${secret && !shown ? ' is-hidden' : ''}`} data-field=${label}>
      ${secret && !shown ? (mask || '••••••••••••') : href ? html`<a href=${href} target="_blank" rel="noopener noreferrer">${value}</a>` : value}
    </div>
    <div class="coffer-field__actions">
      ${secret && html`<${Button} size="s" variant="quiet" icon=${shown ? 'eye-off' : 'eye'} aria-pressed=${shown ? 'true' : 'false'}
        onClick=${() => setShown(!shown)}>${shown ? 'Hide' : 'Reveal'}<//>`}
      ${copy && html`<${Button} size="s" icon="copy" onClick=${() => copyText(value, copy, !!secret)}>Copy<//>`}
    </div>
  </div>`;
}

function ItemView({ item, onEdit, onDelete, onFavourite }) {
  const t = TYPES[item.type] || TYPES.login;
  return html`<article class="coffer-view" aria-label=${item.title}>
    <header class="coffer-view__head">
      <span class="coffer-view__icon"><${Icon} name=${t.icon} size=${24} /></span>
      <div class="coffer-view__titles">
        <h2 class="coffer-view__title">${item.title || 'Untitled'}</h2>
        <div class="coffer-view__type">${t.label}${item.updated ? ` · changed ${formatRelative(item.updated)}` : ''}</div>
      </div>
      <${IconButton} icon="star" label=${item.favourite ? 'Remove from favourites' : 'Add to favourites'} pressed=${!!item.favourite}
        class=${item.favourite ? 'coffer-fav is-on' : 'coffer-fav'} onClick=${onFavourite} />
    </header>
    <div class="coffer-view__fields">
      ${item.type === 'login' && html`
        <${Field} label="Username" value=${item.username} copy="Username" />
        <${Field} label="Password" value=${item.password} secret mono copy="Password" />
        <${Field} label="Website" value=${item.website} link />`}
      ${item.type === 'card' && html`
        <${Field} label="Cardholder" value=${item.holder} copy="Cardholder" />
        <${Field} label="Card number" value=${item.number} secret mono mask=${lastFour(item.number)} copy="Card number" />
        <${Field} label="Expiry" value=${item.expiry} mono />
        <${Field} label="Security code" value=${item.cvv} secret mono mask="•••" copy="Security code" />`}
      ${item.notes && html`<div class="coffer-field coffer-field--notes">
        <div class="coffer-field__label">${item.type === 'note' ? 'Note' : 'Notes'}</div>
        <div class="coffer-field__value coffer-notes">${item.notes}</div>
      </div>`}
      ${!item.notes && item.type === 'note' && html`<p class="coffer-muted">This note is empty.</p>`}
    </div>
    <footer class="coffer-view__actions">
      <${Button} icon="edit" onClick=${onEdit}>Edit<//>
      <${Button} icon="trash" variant="danger" onClick=${onDelete}>Delete<//>
    </footer>
  </article>`;
}

function Editor({ initial, isNew, onSave, onCancel, onDirty, onGenerate }) {
  const [d, setD] = useState(initial);
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const titleRef = useRef();
  useFocus(titleRef, initial.id);
  const dirty = JSON.stringify(d) !== JSON.stringify(initial);
  useEffect(() => onDirty(dirty), [dirty]);
  useEffect(() => () => onDirty(false), []);
  const set = (k) => (v) => setD((x) => ({ ...x, [k]: v }));
  async function save(e) {
    e?.preventDefault();
    if (busy) return;
    if (!d.title.trim()) {
      setErr('Give it a title.');
      titleRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      await onSave({ ...d, title: d.title.trim(), updated: Date.now() });
    } catch (x) {
      setErr(saveMessage(x));
      setBusy(false);
    }
  }
  async function cancel() {
    if (dirty && !(await confirm({ title: 'Discard changes?', message: 'What you typed in this item will be lost.', confirmLabel: 'Discard', danger: true }))) return;
    onCancel();
  }
  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      cancel();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      save(e);
    }
  }
  const t = TYPES[d.type];
  return html`<form class="coffer-editor" onSubmit=${save} onKeyDown=${onKeyDown} aria-label=${isNew ? `New ${t.label}` : `Edit ${d.title}`}>
    <h2 class="coffer-editor__title">${isNew ? `New ${t.label.toLowerCase()}` : `Edit ${t.label.toLowerCase()}`}</h2>
    <${TextField} label="Title" value=${d.title} onChange=${set('title')} inputRef=${titleRef} name="title" autocomplete="off"
      placeholder=${d.type === 'login' ? 'e.g. Bank' : d.type === 'card' ? 'e.g. Travel card' : 'e.g. Wi-Fi at home'} />
    ${d.type === 'login' && html`
      <${TextField} label="Username" value=${d.username} onChange=${set('username')} name="username" autocomplete="off" spellcheck="false" />
      <div class="coffer-secret-row">
        <${TextField} label="Password" type=${show ? 'text' : 'password'} value=${d.password} onChange=${set('password')}
          name="password" autocomplete="new-password" spellcheck="false" class="coffer-secret-input" />
        <${IconButton} icon=${show ? 'eye-off' : 'eye'} label=${show ? 'Hide password' : 'Reveal password'} pressed=${show} onClick=${() => setShow(!show)} />
        <${Button} icon="dice" onClick=${() => onGenerate((pw) => setD((x) => ({ ...x, password: pw })))}>Generate…<//>
      </div>
      ${d.password && html`<${Meter} value=${d.password} />`}
      <${TextField} label="Website" value=${d.website} onChange=${set('website')} name="website" placeholder="https://example.com" autocomplete="off" spellcheck="false" />`}
    ${d.type === 'card' && html`
      <${TextField} label="Cardholder" value=${d.holder} onChange=${set('holder')} name="holder" autocomplete="off" />
      <div class="coffer-secret-row">
        <${TextField} label="Card number" type=${show ? 'text' : 'password'} value=${d.number} onChange=${set('number')} name="number"
          inputmode="numeric" autocomplete="off" class="coffer-secret-input" />
        <${IconButton} icon=${show ? 'eye-off' : 'eye'} label=${show ? 'Hide card details' : 'Reveal card details'} pressed=${show} onClick=${() => setShow(!show)} />
      </div>
      <div class="coffer-two">
        <${TextField} label="Expiry" value=${d.expiry} onChange=${set('expiry')} name="expiry" placeholder="MM/YY" autocomplete="off" />
        <${TextField} label="Security code" type=${show ? 'text' : 'password'} value=${d.cvv} onChange=${set('cvv')} name="cvv" inputmode="numeric" autocomplete="off" />
      </div>`}
    <${TextArea} label=${d.type === 'note' ? 'Note' : 'Notes'} value=${d.notes} onChange=${set('notes')} rows=${d.type === 'note' ? 10 : 4} name="notes" />
    <${Checkbox} label="Favourite" checked=${!!d.favourite} onChange=${set('favourite')} />
    ${err && html`<p class="coffer-error" role="alert">${err}</p>`}
    <div class="coffer-editor__actions">
      <${Button} type="submit" variant="primary" disabled=${busy}>${busy ? 'Saving…' : 'Save'}<//>
      <${Button} onClick=${cancel} disabled=${busy}>Cancel<//>
      <span class="coffer-muted coffer-editor__hint">Ctrl+Enter saves, Escape cancels</span>
    </div>
  </form>`;
}

// ---- The app ---------------------------------------------------------------------------------------
export default function Coffer({ win, os }) {
  const [phase, setPhase] = useState('loading'); // loading | create | locked | open | error
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [items, setItems] = useState([]);
  const [view, setView] = useState('all');
  const [q, setQ] = useState('');
  const [selId, setSelId] = useState(null);
  const [editing, setEditing] = useState(null); // { initial, isNew }
  const [dialog, setDialog] = useState(null); // { kind: 'gen' | 'pass' | 'ask', ... }
  const doc = useRef(null); // the vault as the server has it: ciphertext only, plus rev
  const sealed = useRef([]); // [{ id, iv, ciphertext }]
  const key = useRef(null); // the CryptoKey: in memory only, never extractable
  const queue = useRef(Promise.resolve());
  const undo = useRef(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  useEffect(() => {
    win.setTitle(phase === 'open' ? 'Coffer' : phase === 'create' ? 'Coffer — New vault' : 'Coffer — Locked');
  }, [phase]);

  async function load() {
    try {
      const v = await os.api.get(DOC);
      doc.current = v;
      sealed.current = v.items || [];
      setPhase(key.current ? 'open' : 'locked');
    } catch (err) {
      if (err.status === 404) {
        doc.current = null;
        setPhase('create');
      } else {
        setLoadError(err.message);
        setPhase('error');
      }
    }
  }

  function lock(reason) {
    key.current = null;
    setItems([]);
    setEditing(null);
    setDialog(null);
    setSelId(null);
    setQ('');
    win.setDirty(false);
    if (undo.current) {
      undo.current.toast.dismiss();
      undo.current = null;
    }
    setNotice(reason || '');
    setPhase(doc.current ? 'locked' : 'create');
  }

  useEffect(() => {
    load();
    return () => {
      key.current = null; // window closed or the screen locked: forget the key
      undo.current?.toast.dismiss();
      undo.current = null;
    };
  }, []);

  // Lock after 5 minutes without any activity in Studiolo.
  useEffect(() => {
    if (phase !== 'open') return undefined;
    let last = Date.now();
    const bump = () => { last = Date.now(); };
    const evs = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'];
    for (const t of evs) document.addEventListener(t, bump, { capture: true, passive: true });
    const timer = setInterval(() => {
      if (Date.now() - last >= IDLE_MS) lock('Coffer locked itself after 5 minutes without activity.');
    }, 2000);
    return () => {
      clearInterval(timer);
      for (const t of evs) document.removeEventListener(t, bump, { capture: true });
    };
  }, [phase]);

  // Changes from another tab or browser of this person.
  useEffect(() => os.events.on('data.changed', async (e) => {
    if (e.app !== 'coffer' || e.collection !== 'vault' || e.id !== 'main' || e.origin === clientId) return;
    if (e.op === 'delete' || !e.item) {
      doc.current = null;
      lock();
      return;
    }
    const v = e.item;
    if (!key.current) {
      doc.current = v;
      sealed.current = v.items || [];
      if (phaseRef.current === 'create' || phaseRef.current === 'locked') setPhase('locked');
      return;
    }
    if (!(await C.keyOpens(v, key.current))) {
      doc.current = v;
      lock('The passphrase was changed in another window. Unlock with the new one.');
      return;
    }
    try {
      const list = await C.openAll(key.current, v.items);
      doc.current = v;
      sealed.current = v.items;
      setItems(list);
    } catch {
      lock('Coffer could not read a change made elsewhere. Unlock again.');
    }
  }), []);

  function persist() {
    const run = queue.current.then(async () => {
      const v = doc.current;
      doc.current = await os.api.put(DOC, { salt: v.salt, iterations: v.iterations, verifier: v.verifier, items: sealed.current, rev: v.rev });
    });
    queue.current = run.catch(() => {});
    return run.catch(async (err) => {
      if (err.status === 409) {
        toast('Coffer was changed in another window, so your last change was not saved. The list now shows the newer version.', { kind: 'warning', timeout: 0 });
        try {
          const v = await os.api.get(DOC);
          if (key.current && (await C.keyOpens(v, key.current))) {
            doc.current = v;
            sealed.current = v.items;
            setItems(await C.openAll(key.current, v.items));
          } else {
            doc.current = v;
            lock('The passphrase was changed in another window. Unlock with the new one.');
          }
        } catch { /* the next save tries again */ }
      } else {
        toast(saveMessage(err), { kind: 'error', action: { label: 'Retry', onClick: () => persist() } });
      }
      throw err;
    });
  }

  async function putItem(data) {
    const s = await C.sealItem(key.current, data.id, data);
    const i = sealed.current.findIndex((x) => x.id === data.id);
    sealed.current = i < 0 ? [...sealed.current, s] : sealed.current.map((x) => (x.id === data.id ? s : x));
    setItems((list) => (list.some((x) => x.id === data.id) ? list.map((x) => (x.id === data.id ? data : x)) : [...list, data]));
    return persist();
  }

  async function deleteItem(item) {
    sealed.current = sealed.current.filter((x) => x.id !== item.id);
    setItems((list) => list.filter((x) => x.id !== item.id));
    setSelId(null);
    try {
      await persist();
    } catch {
      return;
    }
    undo.current?.toast.dismiss();
    const t = toast(`Deleted “${item.title || 'Untitled'}”.`, {
      action: {
        label: 'Undo',
        onClick: () => {
          const back = undo.current?.item;
          undo.current = null;
          if (back && key.current) putItem(back).then(() => setSelId(back.id), () => {});
        },
      },
      timeout: 10000,
    });
    undo.current = { item, toast: t };
  }

  async function create(pass) {
    const { key: k, vault } = await C.createVault(pass);
    let saved;
    try {
      saved = await os.api.post('/api/data/coffer/vault', { id: 'main', ...vault });
    } catch (err) {
      if (err.status === 409) {
        await load();
        throw new Error('A vault was just created in another window. Unlock it with its passphrase.');
      }
      throw err;
    }
    doc.current = saved;
    sealed.current = [];
    key.current = k;
    setItems([]);
    setNotice('');
    setPhase('open');
    toast('Your vault is ready. Add a login with New.', { kind: 'success' });
  }

  async function unlock(pass) {
    const v = await os.api.get(DOC); // the newest version, in case it changed while locked
    const k = await C.openVault(v, pass);
    const list = await C.openAll(k, v.items);
    doc.current = v;
    sealed.current = v.items;
    key.current = k;
    setItems(list);
    setNotice('');
    setPhase('open');
  }

  async function changePassphrase(current, next) {
    await queue.current;
    const v = doc.current;
    await C.openVault(v, current); // throws WrongPassphrase
    const { key: k, vault: fresh } = await C.rekey({ ...v, items: sealed.current }, key.current, next);
    let saved;
    try {
      saved = await os.api.put(DOC, { ...fresh, rev: v.rev });
    } catch (err) {
      throw new Error(err.status === 409 ? 'Coffer was changed in another window. Close this dialog and try again.' : saveMessage(err));
    }
    doc.current = saved;
    sealed.current = saved.items;
    key.current = k;
    toast(`Passphrase changed. ${saved.items.length === 1 ? 'The item was' : `All ${saved.items.length} items were`} encrypted again.`, { kind: 'success' });
  }

  async function exportBackup() {
    const target = await saveFileDialog({ title: 'Export encrypted backup', startIn: '/Documents', suggestedName: `Coffer backup ${today()}.coffer`, accept: ['.coffer'] });
    if (!target) return;
    try {
      await queue.current;
      const v = doc.current;
      const backup = { format: FORMAT, version: 1, exportedAt: new Date().toISOString(), salt: v.salt, iterations: v.iterations, verifier: v.verifier, items: sealed.current };
      await os.api.put(`/api/fs/write?path=${encodeURIComponent(target)}&overwrite=1`, JSON.stringify(backup, null, 1));
      toast(`Encrypted backup saved as ${target}. It opens only with the current passphrase.`, { kind: 'success' });
    } catch (err) {
      toast(`Could not save the backup: ${err.message}`, { kind: 'error' });
    }
  }

  async function readBackup() {
    const [path] = (await openFileDialog({ title: 'Choose a Coffer backup', startIn: '/Documents', accept: ['.coffer'] })) || [];
    if (!path) return null;
    const res = await os.api.get(`/api/fs/read?path=${encodeURIComponent(path)}`, { raw: true });
    let data;
    try {
      data = JSON.parse(await res.text());
    } catch {
      throw new Error('This file is not a Coffer backup.');
    }
    if (!data || data.format !== FORMAT) throw new Error('This file is not a Coffer backup.');
    C.checkVault(data);
    return { path, data };
  }

  async function importBackup() {
    let picked;
    try {
      picked = await readBackup();
    } catch (err) {
      toast(err.message, { kind: 'error' });
      return;
    }
    if (!picked) return;
    const merge = async (k) => {
      const incoming = await C.openAll(k, picked.data.items);
      const have = new Map(items.map((it) => [it.id, it]));
      let added = 0;
      let same = 0;
      for (const it of incoming) {
        const mine = have.get(it.id);
        if (mine && JSON.stringify(mine) === JSON.stringify(it)) {
          same++;
          continue;
        }
        const copy = mine ? { ...it, id: C.randomId(), title: `${it.title} (imported)` } : it;
        const s = await C.sealItem(key.current, copy.id, copy);
        sealed.current = [...sealed.current, s];
        setItems((list) => [...list, copy]);
        added++;
      }
      if (added) await persist();
      toast(`Imported ${added === 1 ? '1 item' : `${added} items`}${same ? `; ${same} ${same === 1 ? 'was' : 'were'} already here` : ''}.`, { kind: 'success' });
    };
    if (await C.keyOpens(picked.data, key.current)) {
      await merge(key.current).catch((err) => toast(`Could not import: ${err.message}`, { kind: 'error' }));
      return;
    }
    setDialog({
      kind: 'ask',
      title: 'Import backup',
      message: `“${picked.path.split('/').pop()}” was made with another passphrase. Enter that passphrase to add its items to this vault.`,
      run: async (pass) => merge(await C.openVault(picked.data, pass)),
    });
  }

  async function restoreBackup() {
    let picked;
    try {
      picked = await readBackup();
      if (!picked) return;
      const { salt, iterations, verifier, items: list } = picked.data;
      doc.current = await os.api.post('/api/data/coffer/vault', { id: 'main', salt, iterations, verifier, items: list });
      sealed.current = doc.current.items;
      setNotice(`Backup restored from ${picked.path}. Unlock it with the passphrase it was made with.`);
      setPhase('locked');
    } catch (err) {
      toast(err.status === 409 ? 'A vault already exists. Reload Coffer to unlock it.' : err.message, { kind: 'error' });
    }
  }

  function newItem(type) {
    const id = C.randomId();
    setEditing({ initial: { ...BLANK, id, type, favourite: view === 'fav', created: Date.now() }, isNew: true });
    if (view !== 'all' && view !== 'fav' && view !== type) setView('all');
  }

  async function saveEdit(data) {
    await putItem(data);
    setEditing(null);
    setSelId(data.id);
    toast(`Saved “${data.title}”.`, { kind: 'success' });
  }

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return items
      .filter((it) => (view === 'all' ? true : view === 'fav' ? it.favourite : it.type === view))
      .filter((it) => !needle || [it.title, it.username, it.website, it.notes, it.holder].some((f) => String(f || '').toLowerCase().includes(needle)))
      .sort((a, b) => (b.favourite ? 1 : 0) - (a.favourite ? 1 : 0) || String(a.title).localeCompare(String(b.title), undefined, { sensitivity: 'base' }));
  }, [items, view, q]);
  const selected = items.find((it) => it.id === selId) || null;
  const counts = useMemo(() => ({
    all: items.length,
    fav: items.filter((i) => i.favourite).length,
    login: items.filter((i) => i.type === 'login').length,
    note: items.filter((i) => i.type === 'note').length,
    card: items.filter((i) => i.type === 'card').length,
  }), [items]);

  // Ctrl+F focuses search, Ctrl+L locks (only while this window is focused).
  const searchRef = useRef();
  useEffect(() => {
    if (!win.focused || phase !== 'open') return undefined;
    const onKey = (e) => {
      if (dialog || editing) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [win.focused, phase, dialog, editing]);

  if (phase === 'loading') return html`<div class="coffer coffer--center"><${Spinner} /></div>`;
  if (phase === 'error') {
    return html`<div class="coffer coffer--center"><${EmptyState} icon="warning" title="Coffer could not reach the server" text=${loadError}
      action=${{ label: 'Try again', onClick: () => { setPhase('loading'); load(); } }} /></div>`;
  }
  if (phase === 'create') return html`<div class="coffer coffer--center"><${CreateVault} onCreate=${create} onRestore=${restoreBackup} /></div>`;
  if (phase === 'locked') {
    return html`<div class="coffer coffer--center"><${Unlock} onUnlock=${unlock} notice=${notice} count=${doc.current?.items?.length || 0} /></div>`;
  }

  const views = [
    { id: 'all', label: 'All items', icon: 'shield' },
    { id: 'fav', label: 'Favourites', icon: 'star' },
    ...Object.entries(TYPES).map(([id, t]) => ({ id, label: t.plural, icon: t.icon })),
  ];
  const viewLabel = views.find((v) => v.id === view)?.label;
  const askGenerator = (onUse) => setDialog({ kind: 'gen', onUse });
  const menu = [
    { label: 'Password generator…', icon: 'dice', onClick: () => askGenerator(null) },
    '-',
    { label: 'Change passphrase…', icon: 'key', onClick: () => setDialog({ kind: 'pass' }) },
    { label: 'Export encrypted backup…', icon: 'export', onClick: exportBackup },
    { label: 'Import backup…', icon: 'import', onClick: importBackup },
  ];

  return html`<div class="coffer">
    <div class="coffer-toolbar" role="toolbar" aria-label="Coffer">
      <${MenuButton} label="New" icon="plus" variant="primary" size="s" align="start" items=${[
        { label: 'Login', icon: 'key', onClick: () => newItem('login') },
        { label: 'Secure note', icon: 'sticky', onClick: () => newItem('note') },
        { label: 'Card', icon: 'password', onClick: () => newItem('card') },
      ]} />
      <div class="coffer-toolbar__search"><${SearchField} value=${q} onChange=${setQ} placeholder="Search titles, usernames, websites, notes" inputRef=${searchRef} /></div>
      <span class="coffer-toolbar__spacer"></span>
      <${Button} size="s" icon="dice" onClick=${() => askGenerator(null)}>Generator<//>
      <${MenuButton} label="Vault" variant="quiet" size="s" align="end" items=${menu} />
      <${Button} size="s" icon="lock" onClick=${() => lock('Locked. Enter your master passphrase to open Coffer again.')}>Lock<//>
    </div>
    <div class="coffer-body">
      <${Sidebar} label="Categories" class="coffer-side">
        <${SidebarHeading}>Vault<//>
        ${views.map((v) => html`<${SidebarItem} icon=${v.icon} label=${v.label} count=${counts[v.id]} active=${view === v.id}
          onClick=${() => { setView(v.id); setSelId(null); }} />`)}
      <//>
      <div class="coffer-list">
        <div class="coffer-list__head">${viewLabel}${q ? ` · “${q}”` : ''} <span class="coffer-muted">${visible.length}</span></div>
        ${visible.length ? html`<${ListView} label=${viewLabel} items=${visible} getKey=${(it) => it.id}
            selection=${selId ? [selId] : []}
            onSelectionChange=${(keys) => { if (keys[0]) { setSelId(keys[0]); } }}
            onOpen=${(it) => setSelId(it.id)}
            renderItem=${(it) => html`<div class="coffer-row" data-id=${it.id}>
              <span class="coffer-row__icon"><${Icon} name=${TYPES[it.type]?.icon || 'key'} size=${18} /></span>
              <span class="coffer-row__text"><span class="coffer-row__title">${it.title || 'Untitled'}</span>
                <span class="coffer-row__sub">${subtitle(it)}</span></span>
              ${it.favourite && html`<span class="coffer-row__fav" title="Favourite"><${Icon} name="star" size=${14} /></span>`}
            </div>`} />`
          : html`<div class="coffer-list__empty">${q
            ? html`<${EmptyState} icon="search" title="Nothing matches" text=${`No item in ${viewLabel} matches “${q}”.`} action=${{ label: 'Clear search', onClick: () => setQ('') }} />`
            : items.length
              ? html`<${EmptyState} icon=${views.find((v) => v.id === view)?.icon} title=${`No ${viewLabel.toLowerCase()} yet`} text=${view === 'fav' ? 'Press the star on an item to keep it here.' : 'Add one with New.'} />`
              : html`<${EmptyState} icon="shield" title="Your vault is empty" text="Logins, secure notes and cards you add are encrypted before they leave this window."
                  action=${{ label: 'New login', onClick: () => newItem('login') }} />`}</div>`}
      </div>
      <div class="coffer-detail">
        ${editing
          ? html`<${Editor} key=${editing.initial.id} initial=${editing.initial} isNew=${editing.isNew}
              onSave=${saveEdit} onCancel=${() => setEditing(null)} onDirty=${(v) => win.setDirty(v)} onGenerate=${askGenerator} />`
          : selected
            ? html`<${ItemView} key=${selected.id} item=${selected}
                onEdit=${() => setEditing({ initial: { ...BLANK, ...selected }, isNew: false })}
                onDelete=${() => deleteItem(selected)}
                onFavourite=${() => putItem({ ...selected, favourite: !selected.favourite }).catch(() => {})} />`
            : html`<div class="coffer-detail__empty"><${EmptyState} icon="lock-open" title="Coffer is open"
                text=${`${items.length === 1 ? '1 item' : `${items.length} items`}, decrypted only in this window. Choose one on the left, or lock Coffer when you step away.`} /></div>`}
      </div>
    </div>
    ${dialog?.kind === 'gen' && html`<${Generator} onClose=${() => setDialog(null)} onUse=${dialog.onUse} />`}
    ${dialog?.kind === 'pass' && html`<${ChangePassphrase} onClose=${() => setDialog(null)} onChange=${changePassphrase} />`}
    ${dialog?.kind === 'ask' && html`<${AskPassphrase} ask=${dialog} onClose=${() => setDialog(null)} />`}
  </div>`;
}
