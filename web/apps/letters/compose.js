// Letters: the compose panel. Contract with app.js:
//   <Compose os win draftId fresh onClose />
//   draftId: id of a draft that already exists on the server (app.js creates it).
//   fresh:   true when app.js just created it for this panel (untouched + closed => delete it quietly).
//   onClose(result): result is { sent: message } | { discarded: true } | { closed: true }.
import { html, useState, useEffect, useRef } from '/os/lib.js';
import { Button, Avatar, Icon, Spinner, toast, confirm, formatBytes, cx, openFileDialog } from '/ui/index.js';

const enc = encodeURIComponent;
let usersCache = null;
async function loadUsers(os) {
  if (!usersCache) usersCache = os.api.get('/api/users').then((r) => r.users || []).catch(() => { usersCache = null; return []; });
  return usersCache;
}
const chipOf = (u) => ({ key: u.id, id: u.id, username: u.username, displayName: u.displayName || u.username });
const fold = (s) => String(s || '').toLowerCase();

// To / Cc: chips, with suggestions from the people of this Studiolo.
function PeopleField({ label, value, onChange, users, me, inputRef, error }) {
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const q = fold(text.trim().replace(/^@/, ''));
  const chosen = new Set(value.map((c) => c.id || fold(c.username)));
  const matches = q
    ? users.filter((u) => !chosen.has(u.id) && (u.id !== me || fold(u.username) === q) && (fold(u.username).startsWith(q) || fold(u.displayName).split(/\s+/).some((w) => w.startsWith(q)) || fold(u.displayName).startsWith(q))).slice(0, 6)
    : [];
  const showList = open && matches.length > 0;

  function add(c) {
    onChange([...value, c]);
    setText('');
    setActive(0);
  }
  function commitText() {
    const t = text.trim().replace(/^@/, '').replace(/,$/, '').trim();
    if (!t) return false;
    const exact = users.find((u) => fold(u.username) === fold(t) || fold(u.displayName) === fold(t));
    if (exact && !chosen.has(exact.id)) add(chipOf(exact));
    else if (!exact) add({ key: `x:${t}`, username: t, displayName: t, unknown: true });
    else setText('');
    return true;
  }
  function onKeyDown(e) {
    if (showList && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length);
    } else if ((e.key === 'Enter' || e.key === 'Tab') && showList) {
      e.preventDefault();
      add(chipOf(matches[Math.min(active, matches.length - 1)]));
    } else if (e.key === 'Enter' || e.key === ',' || e.key === ';') {
      if (text.trim()) { e.preventDefault(); commitText(); } else if (e.key === 'Enter') e.preventDefault();
    } else if (e.key === 'Backspace' && !text && value.length) {
      onChange(value.slice(0, -1));
    } else if (e.key === 'Escape' && showList) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  }
  return html`<div class=${cx('lt-people', error && 'has-error')}>
    <span class="lt-people__label">${label}</span>
    <div class="lt-people__box" onClick=${(e) => e.currentTarget.querySelector('input').focus()}>
      ${value.map((c, i) => html`<span key=${c.key} class=${cx('lt-chip', c.unknown && 'is-unknown')} title=${c.unknown ? `There is no one called “${c.username}” here` : `@${c.username}`}>
        ${c.displayName}${c.unknown ? '' : html` <span class="lt-chip__user">@${c.username}</span>`}
        <button type="button" class="lt-chip__x" aria-label=${`Remove ${c.displayName}`} onClick=${(e) => { e.stopPropagation(); onChange(value.filter((_, j) => j !== i)); }}>×</button>
      </span>`)}
      <input ref=${inputRef} class="lt-people__input" type="text" aria-label=${label} autocomplete="off" spellcheck=${false}
        value=${text} placeholder=${value.length ? '' : 'Name or username'}
        onInput=${(e) => { setText(e.currentTarget.value); setOpen(true); setActive(0); }}
        onKeyDown=${onKeyDown}
        onFocus=${() => setOpen(true)}
        onBlur=${() => { setOpen(false); commitText(); }} />
    </div>
    ${showList && html`<ul class="lt-suggest" role="listbox" aria-label=${`${label} suggestions`}>
      ${matches.map((u, i) => html`<li key=${u.id} role="option" aria-selected=${String(i === active)} class=${cx('lt-suggest__item', i === active && 'is-active')}
        onMouseDown=${(e) => { e.preventDefault(); add(chipOf(u)); }} onMouseEnter=${() => setActive(i)}>
        <${Avatar} name=${u.displayName || u.username} size=${22} />
        <span class="lt-suggest__name">${u.displayName || u.username}</span>
        <span class="lt-suggest__user">@${u.username}</span>
      </li>`)}
    </ul>`}
    ${error && html`<p class="lt-people__error" role="alert">${error}</p>`}
  </div>`;
}

export function Compose({ os, win, draftId, fresh, onClose }) {
  const [draft, setDraft] = useState(null);
  const [failed, setFailed] = useState(null);
  const [users, setUsers] = useState([]);
  const [to, setTo] = useState([]);
  const [cc, setCc] = useState([]);
  const [showCc, setShowCc] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [status, setStatus] = useState('');
  const [toError, setToError] = useState(null);
  const [sending, setSending] = useState(false);
  const toRef = useRef(null);
  const bodyRef = useRef(null);
  const latest = useRef({});
  latest.current = { to, cc, subject, body };
  const saver = useRef({ timer: null, inFlight: null, again: false, dirty: false, touched: false, gone: false });

  useEffect(() => {
    let alive = true;
    loadUsers(os).then((u) => alive && setUsers(u));
    os.api.get(`/api/mail/messages/${enc(draftId)}?peek=1`).then((d) => {
      if (!alive) return;
      if (d.kind !== 'draft') { setFailed('This letter has already been sent.'); return; }
      setDraft(d);
      setTo((d.toUsers || []).map(chipOf));
      setCc((d.ccUsers || []).map(chipOf));
      setShowCc((d.ccUsers || []).length > 0);
      setSubject(d.subject || '');
      setBody(d.body || '');
      setAttachments(d.attachments || []);
      setStatus('Saved');
      setTimeout(() => {
        if (!alive) return;
        if (d.inReplyTo && bodyRef.current) { bodyRef.current.focus(); bodyRef.current.setSelectionRange(0, 0); bodyRef.current.scrollTop = 0; }
        else if (toRef.current) toRef.current.focus();
      }, 30);
    }).catch((err) => alive && setFailed(err.status === 404 ? 'This draft is no longer here.' : `Could not open the draft: ${err.message}`));
    return () => { alive = false; };
  }, [draftId]);

  const known = (list) => list.filter((c) => !c.unknown).map((c) => c.username);
  async function saveNow() {
    const s = saver.current;
    clearTimeout(s.timer);
    s.timer = null;
    if (s.gone || !s.dirty) return s.inFlight;
    if (s.inFlight) { s.again = true; return s.inFlight; }
    s.dirty = false;
    const v = latest.current;
    setStatus('Saving…');
    s.inFlight = os.api.put(`/api/mail/drafts/${enc(draftId)}`, { to: known(v.to), cc: known(v.cc), subject: v.subject, body: v.body })
      .then(() => setStatus(s.dirty ? 'Saving…' : 'Saved'))
      .catch((err) => { s.dirty = true; setStatus(`Not saved: ${err.message}`); })
      .finally(() => {
        s.inFlight = null;
        if (s.again && !s.gone) { s.again = false; s.dirty = true; saveNow(); }
      });
    return s.inFlight;
  }
  function changed() {
    const s = saver.current;
    s.dirty = true;
    s.touched = true;
    setStatus('Saving…');
    clearTimeout(s.timer);
    s.timer = setTimeout(saveNow, 800);
  }
  async function flush() {
    const s = saver.current;
    if (s.timer || s.dirty) await saveNow();
    while (s.inFlight) await s.inFlight; // eslint-disable-line no-await-in-loop
  }
  async function dropQuietly() {
    saver.current.gone = true;
    clearTimeout(saver.current.timer);
    try {
      await os.api.post(`/api/mail/messages/${enc(draftId)}/move`, { folder: 'trash' });
      await os.api.del(`/api/mail/messages/${enc(draftId)}`);
    } catch { /* it stays in Drafts */ }
  }

  // Never lose text: save on unmount and before the window closes.
  useEffect(() => {
    const offClose = win.onBeforeClose(async () => {
      if (saver.current.gone) return true;
      if (fresh && !saver.current.touched) { await dropQuietly(); return true; }
      await flush();
      if (saver.current.dirty) { notSaved(); return false; }
      return true;
    });
    return () => {
      offClose && offClose();
      const s = saver.current;
      if (s.gone) return;
      if (fresh && !s.touched) dropQuietly();
      else if (s.timer || s.dirty) saveNow();
    };
  }, []);

  const setField = (setter) => (v) => { setter(v); changed(); };

  async function attach() {
    const paths = await openFileDialog({ title: 'Attach files', startIn: '/Documents', multiple: true });
    if (!paths || !paths.length) return;
    setStatus('Attaching…');
    try {
      await flush();
      const d = await os.api.put(`/api/mail/drafts/${enc(draftId)}`, { attachments: paths });
      setAttachments(d.attachments || []);
      saver.current.touched = true;
      setStatus('Saved');
    } catch (err) {
      setStatus('Saved');
      toast(`Could not attach: ${err.message}`, { kind: 'error' });
    }
  }
  async function detach(a) {
    try {
      const d = await os.api.put(`/api/mail/drafts/${enc(draftId)}`, { removeAttachments: [a.id] });
      setAttachments(d.attachments || []);
      saver.current.touched = true;
    } catch (err) {
      toast(`Could not remove “${a.name}”: ${err.message}`, { kind: 'error' });
    }
  }
  async function send() {
    if (sending) return;
    const v = latest.current;
    if (!v.to.length && !v.cc.length) { setToError('Add at least one person to write to.'); toRef.current && toRef.current.focus(); return; }
    setSending(true);
    setToError(null);
    try {
      await flush();
      const sent = await os.api.post(`/api/mail/drafts/${enc(draftId)}/send`, {
        to: v.to.map((c) => c.username), cc: v.cc.map((c) => c.username), subject: v.subject, body: v.body,
      });
      saver.current.gone = true;
      onClose({ sent });
    } catch (err) {
      setSending(false);
      if (err.code === 'unknown_recipient' || err.code === 'no_recipients' || err.status === 400) setToError(err.message);
      else toast(`Could not send: ${err.message}`, { kind: 'error' });
    }
  }
  async function discard() {
    if (!(await confirm({ title: 'Discard this letter?', message: 'The draft will be deleted.', confirmLabel: 'Discard', danger: true }))) return;
    await dropQuietly();
    onClose({ discarded: true });
  }
  // A save that failed (server away, connection lost) keeps the panel open, so no text is lost.
  function notSaved() {
    toast('Your letter is not saved yet, so it stays open. Check the connection and try again.', { kind: 'error', action: { label: 'Save now', onClick: () => { saver.current.dirty = true; saveNow(); } } });
  }
  async function close() {
    if (fresh && !saver.current.touched) { await dropQuietly(); onClose({ closed: true }); return; }
    await flush();
    if (saver.current.dirty) { notSaved(); return; }
    saver.current.gone = true;
    onClose({ closed: true });
  }
  function onKeyDown(e) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      // A name still being typed in To or Cc becomes a chip on blur; send once that has rendered.
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      setTimeout(send, 0);
    }
    else if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[aria-modal="true"], [role="menu"], .st-popover')) { e.preventDefault(); close(); }
  }

  if (failed) return html`<div class="lt-compose lt-compose--msg"><p>${failed}</p><${Button} onClick=${() => onClose({ closed: true })}>Close<//></div>`;
  if (!draft) return html`<div class="lt-compose lt-compose--msg"><${Spinner} size="m" /></div>`;
  const heading = draft.inReplyTo ? 'Reply' : draft.forwardOf ? 'Forward' : 'New letter';
  return html`<div class="lt-compose" onKeyDown=${onKeyDown}>
    <div class="lt-compose__head">
      <h2 class="lt-compose__title">${heading}</h2>
      <span class=${cx('lt-compose__status', status.startsWith('Not saved') && 'is-error')} aria-live="polite">${status}</span>
      <button type="button" class="lt-compose__close" aria-label="Close and keep the draft" title="Close (Escape); the draft is kept" onClick=${close}><${Icon} name="close" size=${16} /></button>
    </div>
    <div class="lt-compose__fields">
      <div class="lt-compose__line">
        <${PeopleField} label="To" value=${to} onChange=${(v) => { setTo(v); setToError(null); changed(); }} users=${users} me=${os.user.id} inputRef=${toRef} error=${toError} />
        ${!showCc && html`<button type="button" class="lt-compose__cc" onClick=${() => setShowCc(true)}>Cc</button>`}
      </div>
      ${showCc && html`<${PeopleField} label="Cc" value=${cc} onChange=${(v) => { setCc(v); setToError(null); changed(); }} users=${users} me=${os.user.id} />`}
      <label class="lt-compose__subject"><span class="lt-people__label">Subject</span>
        <input type="text" class="lt-compose__subjectinput" value=${subject} aria-label="Subject" onInput=${(e) => setField(setSubject)(e.currentTarget.value)} />
      </label>
    </div>
    <textarea ref=${bodyRef} class="lt-compose__body" aria-label="Letter" value=${body} placeholder="Write your letter…"
      onInput=${(e) => setField(setBody)(e.currentTarget.value)}></textarea>
    ${attachments.length ? html`<ul class="lt-compose__atts" aria-label="Attachments">${attachments.map((a) => html`<li key=${a.id} class="lt-compose__att">
      <${Icon} name="attach" size=${14} /><span>${a.name}</span><span class="lt-compose__size">${formatBytes(a.size)}</span>
      <button type="button" class="lt-chip__x" aria-label=${`Remove attachment ${a.name}`} onClick=${() => detach(a)}>×</button>
    </li>`)}</ul>` : null}
    <div class="lt-compose__foot">
      <${Button} variant="primary" icon="send" onClick=${send} disabled=${sending} title="Send (Ctrl+Enter)">${sending ? 'Sending…' : 'Send'}<//>
      <${Button} icon="attach" onClick=${attach}>Attach<//>
      <span class="lt-compose__hint" title="**bold**, *italic*, lists and links">Markdown works</span>
      <span class="lt-compose__spacer"></span>
      <${Button} variant="danger" icon="trash" onClick=${discard}>Discard<//>
    </div>
  </div>`;
}
