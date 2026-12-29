// Reckoner (Calculator): Standard and Scientific keypads, full keyboard input, and a tape kept per
// user on the server (/api/data/reckoner/tape). Programmer and Converter are their own modules
// with props { os, win, active, addToTape(expr, result) }.
import { html, useEffect, useRef, useState } from '/os/lib.js';
import { Segmented, Button, IconButton, Icon, confirm, toast } from '/ui/index.js';
import { clientId } from '/os/api.js';
import { evaluate, formatNumber } from './calc.js';
import ConverterPane from './converter.js';
import ProgrammerPane from './programmer.js';

const MODES = [
  { value: 'standard', label: 'Standard' },
  { value: 'scientific', label: 'Scientific' },
  { value: 'programmer', label: 'Programmer' },
  { value: 'converter', label: 'Converter' },
];
const TAPE = '/api/data/reckoner/tape';
const MAX_TAPE = 200;
const OPS = ['+', '−', '×', '÷', '^'];
const isTyping = (t) => t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]');

// Keypad cells: [label, action, aria-label?, class?]
const STANDARD = [
  ['MC', 'mc', 'Memory clear', 'is-mem'], ['MR', 'mr', 'Memory recall', 'is-mem'], ['M+', 'm+', 'Memory add', 'is-mem'], ['M−', 'm-', 'Memory subtract', 'is-mem'],
  ['C', 'clear', 'Clear', 'is-fn'], ['⌫', 'back', 'Delete last', 'is-fn'], ['%', '%', 'Percent', 'is-op'], ['÷', '÷', 'Divide', 'is-op'],
  ['7', '7'], ['8', '8'], ['9', '9'], ['×', '×', 'Multiply', 'is-op'],
  ['4', '4'], ['5', '5'], ['6', '6'], ['−', '−', 'Subtract', 'is-op'],
  ['1', '1'], ['2', '2'], ['3', '3'], ['+', '+', 'Add', 'is-op'],
  ['±', 'neg', 'Change sign', 'is-fn'], ['0', '0'], ['.', '.', 'Decimal point'], ['=', 'eq', 'Equals', 'is-eq'],
];
const scientific = (inv) => [
  ['(', '('], [')', ')'], ['Inv', 'inv', 'Inverse functions', 'is-toggle'], ['angle', 'angle', 'Degrees or radians', 'is-toggle'],
  inv ? ['sin⁻¹', 'asin(', 'Arc sine'] : ['sin', 'sin(', 'Sine'], inv ? ['cos⁻¹', 'acos(', 'Arc cosine'] : ['cos', 'cos(', 'Cosine'], inv ? ['tan⁻¹', 'atan(', 'Arc tangent'] : ['tan', 'tan(', 'Tangent'], ['π', 'π', 'Pi'],
  ['x²', '^2', 'Square'], ['xʸ', '^', 'Power'], ['sqrt', 'sqrt(', 'Square root'], ['cbrt', 'cbrt(', 'Cube root'],
  ['log', 'log(', 'Logarithm base 10'], ['ln', 'ln(', 'Natural logarithm'], ['eˣ', 'e^', 'e to the power'], ['10ˣ', '10^', 'Ten to the power'],
  ['n!', '!', 'Factorial'], ['e', 'e', 'Euler’s number'], ['1/x', 'recip', 'Reciprocal'], ['Ans', 'ans', 'Last answer'],
];
const KEYMAP = { '*': '×', x: null, '/': '÷', '-': '−', '+': '+', '^': '^', '%': '%', '(': '(', ')': ')', '!': '!', '.': '.', ',': '.' };

export default function Reckoner({ win, os }) {
  const [mode, setMode] = useState(() => os.settings.get('app.reckoner.mode') || 'standard');
  const [expr, setExpr] = useState('');
  const [fresh, setFresh] = useState(false); // the display shows a result just computed
  const [error, setError] = useState('');
  const [ans, setAns] = useState(0);
  const [inv, setInv] = useState(false);
  const [angle, setAngle] = useState(() => (os.settings.get('app.reckoner.angle') === 'rad' ? 'rad' : 'deg'));
  const [memory, setMemory] = useState(() => Number(os.settings.get('app.reckoner.memory')) || 0);
  const [tape, setTape] = useState(null);
  const [flash, setFlash] = useState(null);
  const st = useRef({});
  st.current = { expr, fresh, ans, angle, memory, mode };
  const tapeEnd = useRef(null);

  useEffect(() => win.setTitle(`Reckoner — ${MODES.find((m) => m.value === mode).label}`), [mode]);
  function chooseMode(m) {
    setMode(m);
    os.settings.set('app.reckoner.mode', m).catch(() => {});
  }

  // Tape: load, follow other tabs, keep the newest in view.
  async function loadTape() {
    try {
      const r = await os.api.get(TAPE);
      setTape(r.items.sort((a, b) => String(a.at).localeCompare(String(b.at))));
    } catch (e) {
      setTape((v) => v || []);
      toast(`Could not load the tape: ${e.message}`, { kind: 'error' });
    }
  }
  useEffect(() => {
    loadTape();
    return os.events.on('data.changed', (e) => {
      if (e.app === 'reckoner' && e.collection === 'tape' && e.origin !== clientId) loadTape();
    });
  }, []);
  useEffect(() => {
    const el = tapeEnd.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [tape && tape.length]);

  async function addToTape(exprText, result, m = st.current.mode) {
    try {
      const item = await os.api.post(TAPE, { expr: String(exprText), result: String(result), mode: m, at: new Date().toISOString() });
      setTape((v) => {
        const next = [...(v || []), item];
        const extra = next.length - MAX_TAPE;
        if (extra > 0) next.slice(0, extra).forEach((old) => os.api.del(`${TAPE}/${old.id}`).catch(() => {}));
        return extra > 0 ? next.slice(extra) : next;
      });
    } catch (e) {
      toast(`The tape could not be saved: ${e.message}`, { kind: 'error' });
    }
  }
  async function clearTape() {
    if (!tape || !tape.length) return;
    const ok = await confirm({ title: 'Clear the tape?', message: `All ${tape.length} calculations are removed for good.`, confirmLabel: 'Clear tape', danger: true });
    if (!ok) return;
    const old = tape;
    setTape([]);
    const results = await Promise.allSettled(old.map((t) => os.api.del(`${TAPE}/${t.id}`)));
    if (results.some((r) => r.status === 'rejected')) {
      toast('Some lines could not be removed. Try again.', { kind: 'error' });
      loadTape();
    }
  }
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast(`Copied ${text}`);
    } catch {
      toast('The browser did not allow copying.', { kind: 'error' });
    }
  }

  function saveMemory(v) {
    setMemory(v);
    os.settings.set('app.reckoner.memory', v).catch((e) => toast(`Memory not saved: ${e.message}`, { kind: 'error' }));
  }

  // Put a number in: after a result it starts a new calculation.
  function putNumber(text) {
    const { expr: e, fresh: f } = st.current;
    setExpr(f || e === '' ? text : e + text);
    setFresh(false);
  }

  function press(action) {
    const { expr: e, fresh: f, ans: a, angle: ang, memory: mem } = st.current;
    setError('');
    if (/^[0-9]$/.test(action)) return putNumber(action);
    switch (action) {
      case '.': {
        if (f || e === '') return putNumber('0.');
        const last = /[\d.]*$/.exec(e)[0];
        if (last.includes('.')) return undefined;
        setExpr(e + (last === '' ? '0.' : '.'));
        return undefined;
      }
      case 'clear': setExpr(''); setFresh(false); return undefined;
      case 'back': {
        if (f) { setExpr(''); setFresh(false); return undefined; }
        const m = /(asin\(|acos\(|atan\(|sin\(|cos\(|tan\(|log\(|sqrt\(|cbrt\(|ln\(|ans)$/.exec(e);
        setExpr(m ? e.slice(0, -m[0].length) : e.slice(0, -1));
        return undefined;
      }
      case 'eq': return equals();
      case 'neg': {
        const wrapped = /\(−([\d.]+(?:e[+-]?\d+)?)\)$/.exec(e);
        if (wrapped) { setExpr(e.slice(0, -wrapped[0].length) + wrapped[1]); setFresh(false); return undefined; }
        const n = /([\d.]+(?:e[+-]?\d+)?)$/.exec(e);
        if (n) {
          const start = e.slice(0, -n[0].length);
          setExpr(f && e.startsWith('-') ? e.slice(1) : start + `(−${n[1]})`);
          setFresh(false);
          return undefined;
        }
        setExpr(e + '−');
        setFresh(false);
        return undefined;
      }
      case 'inv': setInv((v) => !v); return undefined;
      case 'angle': {
        const v = ang === 'deg' ? 'rad' : 'deg';
        setAngle(v);
        os.settings.set('app.reckoner.angle', v).catch(() => {});
        return undefined;
      }
      case 'mc': saveMemory(0); return undefined;
      case 'mr': return putNumber(formatNumber(mem));
      case 'm+': case 'm-': {
        const r = e === '' ? { ok: true, value: 0 } : evaluate(e, { angle: ang, ans: a, autoClose: true });
        if (!r.ok) { setError(r.error); return undefined; }
        saveMemory(Number(formatNumber(mem + (action === 'm+' ? r.value : -r.value))));
        setFresh(true);
        return undefined;
      }
      case 'recip': setExpr(`1÷(${e || '0'})`); setFresh(false); return undefined;
      case 'ans': setExpr((f ? '' : e) + 'ans'); setFresh(false); return undefined;
      default: break;
    }
    if (OPS.includes(action) || action === '%' || action === '!' || action === '^2') {
      let base = e;
      if (base === '' && action === '−') { setExpr('−'); setFresh(false); return undefined; }
      if (base === '') base = '0';
      if (OPS.includes(action) && OPS.includes(base.slice(-1)) && !(action === '−' && base.slice(-1) !== '−')) base = base.slice(0, -1);
      setExpr(base + action);
      setFresh(false);
      return undefined;
    }
    // Functions, constants, parentheses: after a result, a function takes the result as its argument.
    if (/\($/.test(action) && f && e !== '') { setExpr(`${action}${e})`); setFresh(false); return undefined; }
    if (action === '√' && f && e !== '') { setExpr(`√(${e})`); setFresh(false); return undefined; }
    setExpr((f ? '' : e) + action);
    setFresh(false);
    return undefined;
  }

  function equals() {
    const { expr: e, ans: a, angle: ang } = st.current;
    if (e.trim() === '') return;
    const r = evaluate(e, { angle: ang, ans: a, autoClose: true });
    if (!r.ok) { setError(r.error); return; }
    if (st.current.fresh && e === r.text) return;
    let shown = e;
    const open = (e.match(/\(/g) || []).length - (e.match(/\)/g) || []).length;
    if (open > 0) shown += ')'.repeat(open);
    addToTape(shown, r.text);
    setAns(r.value);
    setExpr(r.text);
    setFresh(true);
  }

  // Keyboard: digits, operators, Enter, Backspace, Escape, while this window is focused.
  useEffect(() => {
    if (!win.focused || (mode !== 'standard' && mode !== 'scientific')) return undefined;
    const onKey = (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.defaultPrevented || isTyping(ev.target)) return;
      const k = ev.key;
      const onButton = ev.target.closest && ev.target.closest('button');
      // A key reached with Tab works as a button; the mode switch keeps focus after a click, so Enter still calculates there.
      if (onButton && !onButton.matches('[role=radio]') && (k === 'Enter' || k === ' ')) return;
      let action = null;
      if (/^[0-9]$/.test(k)) action = k;
      else if (k === 'Enter' || k === '=') action = 'eq';
      else if (k === 'Backspace') action = 'back';
      else if (k === 'Escape' || k === 'Delete') action = 'clear';
      else if (KEYMAP[k]) action = KEYMAP[k];
      if (!action) return;
      ev.preventDefault();
      press(action);
      setFlash(action);
      setTimeout(() => setFlash((v) => (v === action ? null : v)), 140);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [win.focused, mode]);

  function reuse(item) {
    setError('');
    if (mode !== 'standard' && mode !== 'scientific') chooseMode('standard');
    const { expr: e, fresh: f } = st.current;
    const num = String(item.result).replace(/\s*\(.*\)$/, '');
    const usable = evaluate(num).ok;
    const piece = usable ? (num.startsWith('-') && e && !f ? `(${num})` : num) : '';
    if (!piece) { toast('That result cannot be used in a calculation.'); return; }
    setExpr(f || e === '' ? piece : e + piece);
    setFresh(false);
  }

  const preview = expr && !fresh && /[^\d.]/.test(expr) ? evaluate(expr, { angle, ans, autoClose: true }) : null;
  const key = ([label, action, aria, cls]) => html`<button type="button" key=${action}
      class=${['rk-key', cls, flash === action && 'is-flash', action === 'inv' && inv && 'is-on'].filter(Boolean).join(' ')}
      aria-label=${aria || undefined} aria-pressed=${action === 'inv' ? String(inv) : undefined}
      onMouseDown=${(e) => e.preventDefault()} onClick=${() => press(action)}>${action === 'angle' ? (angle === 'deg' ? 'Deg' : 'Rad') : action === 'back' ? html`<${Icon} name="backspace" size=${20} />` : label}</button>`;
  const calcMode = mode === 'standard' || mode === 'scientific';

  return html`<div class="rk">
    <div class="rk-bar"><${Segmented} label="Mode" value=${mode} onChange=${chooseMode} options=${MODES} /></div>
    <div class="rk-main">
      <div class="rk-body">
        ${calcMode && html`<section class=${'rk-mode rk-mode-calc rk-' + mode}>
          <div class="rk-display" aria-live="polite">
            <div class="rk-flags">${mode === 'scientific' && html`<span>${angle === 'deg' ? 'DEG' : 'RAD'}</span>`}${inv && mode === 'scientific' && html`<span>INV</span>`}${memory !== 0 && html`<span title=${`Memory: ${formatNumber(memory)}`}>M</span>`}</div>
            <div class=${'rk-expr' + (fresh ? ' is-result' : '')} aria-label="Calculation">${expr || '0'}</div>
            <div class=${'rk-preview' + (error ? ' is-error' : '')} role=${error ? 'alert' : undefined}>${error || (preview && preview.ok ? `= ${preview.text}` : '\u00a0')}</div>
          </div>
          <div class="rk-pads">
            ${mode === 'scientific' && html`<div class="rk-keys rk-keys-sci" role="group" aria-label="Scientific keys">${scientific(inv).map(key)}</div>`}
            <div class="rk-keys rk-keys-std" role="group" aria-label="Keys">${STANDARD.map(key)}</div>
          </div>
        </section>`}
        <section class="rk-mode rk-mode-programmer" hidden=${mode !== 'programmer'}>
          <${ProgrammerPane} os=${os} win=${win} active=${mode === 'programmer'} addToTape=${(x, r) => addToTape(x, r, 'programmer')} />
        </section>
        <section class="rk-mode rk-mode-converter" hidden=${mode !== 'converter'}>
          <${ConverterPane} os=${os} win=${win} active=${mode === 'converter'} addToTape=${(x, r) => addToTape(x, r, 'converter')} />
        </section>
      </div>
      <aside class="rk-tape" aria-label="Tape" ref=${tapeEnd}>
        <div class="rk-tape-head"><h2>Tape</h2><${Button} size="s" variant="quiet" icon="trash" disabled=${!tape || !tape.length} onClick=${clearTape}>Clear tape<//></div>
        ${tape && tape.length === 0 && html`<p class="rk-tape-empty">No calculations yet.</p>`}
        <ol class="rk-tape-list">
          ${(tape || []).map((t) => html`<li key=${t.id} class="rk-tape-item">
            <button type="button" class="rk-tape-use" onClick=${() => reuse(t)} title="Use this result">
              <span class="rk-tape-expr">${t.expr}</span><span class="rk-tape-result">= ${t.result}</span>
            </button>
            <${IconButton} icon="copy" label=${`Copy ${t.result}`} onClick=${() => copy(String(t.result))} />
          </li>`)}
        </ol>
      </aside>
    </div>
  </div>`;
}
