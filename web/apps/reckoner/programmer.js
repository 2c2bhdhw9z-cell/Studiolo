// Programmer mode: integer arithmetic and bitwise operators in hex, decimal, octal and binary,
// with a chosen word size (two's complement). BigInt throughout; results wrap to the word size.
import { html, useEffect, useRef, useState } from '/os/lib.js';
import { Segmented, Switch, Icon } from '/ui/index.js';

import { BASES, NAMES, PREFIX, DIGITS, DIGIT_WORD, wrap, show, tokenize, evaluateInt } from './progcalc.js';

const WORDS_OF = { '&': ' AND ', '|': ' OR ', '^': ' XOR ', '~': 'NOT ', '%': ' MOD ', '<<': ' << ', '>>': ' >> ', '+': ' + ', '-': ' − ', '*': ' × ', '/': ' ÷ ' };
// "ff&0f" -> "0xFF AND 0xF" for the tape.
function spell(src, base) {
  try {
    return tokenize(src, base).map((t) => (t.t === 'n' ? PREFIX[base] + t.v.toString(BASES[base]).toUpperCase() : WORDS_OF[t.t] || t.t)).join('').replace(/\s+/g, ' ').trim();
  } catch {
    return src;
  }
}

const KEYS = [
  ['AND', '&'], ['OR', '|'], ['XOR', '^'], ['NOT', '~'], ['<<', '<<'], ['>>', '>>'],
  ['A', 'A'], ['B', 'B'], ['7', '7'], ['8', '8'], ['9', '9'], ['÷', '/'],
  ['C', 'C'], ['D', 'D'], ['4', '4'], ['5', '5'], ['6', '6'], ['×', '*'],
  ['E', 'E'], ['F', 'F'], ['1', '1'], ['2', '2'], ['3', '3'], ['−', '-'],
  ['(', '('], [')', ')'], ['MOD', '%'], ['0', '0'], ['⌫', 'back'], ['+', '+'],
  ['Clear', 'clear'], ['=', 'eq'],
];
const PRETTY = (s) => s.replace(/&/g, ' AND ').replace(/\|/g, ' OR ').replace(/\^/g, ' XOR ').replace(/~/g, 'NOT ').replace(/%/g, ' MOD ')
  .replace(/<</g, ' << ').replace(/>>/g, ' >> ').replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/\+/g, ' + ').replace(/-/g, ' − ').replace(/\s+/g, ' ').trim();

export default function ProgrammerPane({ os, win, active, addToTape }) {
  const saved = os.settings.get('app.reckoner.programmer') || {};
  const [base, setBase] = useState(BASES[saved.base] ? saved.base : 'hex');
  const [bits, setBits] = useState([8, 16, 32, 64].includes(saved.bits) ? saved.bits : 32);
  const [signed, setSigned] = useState(saved.signed !== false);
  const [expr, setExpr] = useState('');
  const [fresh, setFresh] = useState(false);
  const [hint, setHint] = useState('');
  const [last, setLast] = useState(0n);
  const st = useRef({});
  st.current = { base, bits, signed, expr, fresh };

  useEffect(() => {
    os.settings.set('app.reckoner.programmer', { base, bits, signed }).catch(() => {});
  }, [base, bits, signed]);

  const live = expr ? evaluateInt(expr, { base, bits, signed }) : null;
  const value = live && live.ok ? live.value : last;

  function changeBase(nb) {
    const { expr: e, base: ob } = st.current;
    try {
      setExpr(tokenize(e, ob).map((t) => (t.t === 'n' ? t.v.toString(BASES[nb]).toUpperCase() : t.t)).join(''));
    } catch {
      setExpr('');
    }
    setBase(nb);
    setHint('');
  }
  function changeBits(nb) {
    setBits(nb);
    setLast((v) => wrap(v, nb, st.current.signed));
  }

  function press(a) {
    const { expr: e, base: b, bits: w, signed: s, fresh: f } = st.current;
    setHint('');
    if (a === 'clear') { setExpr(''); setFresh(false); setLast(0n); return; }
    if (a === 'back') { setExpr(f ? '' : e.replace(/(<<|>>|.)$/, '')); setFresh(false); return; }
    if (a === 'eq') {
      const r = evaluateInt(e, { base: b, bits: w, signed: s });
      if (!r.ok) { setHint(r.error); return; }
      const text = r.value.toString(BASES[b]).toUpperCase();
      addToTape(`${spell(e, b)} (${w}-bit${s ? '' : ', unsigned'})`, `${r.value.toString(10)}${b === 'dec' ? '' : ` (${PREFIX[b]}${wrap(r.value, w, false).toString(BASES[b]).toUpperCase()})`}`);
      setLast(r.value);
      setExpr(r.value < 0n && b !== 'dec' ? wrap(r.value, w, false).toString(BASES[b]).toUpperCase() : text);
      setFresh(true);
      return;
    }
    const d = DIGITS.indexOf(a.toUpperCase());
    if (a.length === 1 && d >= 0) {
      if (d >= BASES[b]) { setHint(`“${a.toUpperCase()}” is not ${DIGIT_WORD[b]} digit.`); return; }
      setExpr((f ? '' : e) + a.toUpperCase());
      setFresh(false);
      return;
    }
    setExpr((e === '' && a !== '~' && a !== '(' && a !== '-' ? '0' : e) + a);
    setFresh(false);
  }

  useEffect(() => {
    if (!active || !win.focused) return undefined;
    const onKey = (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.defaultPrevented) return;
      const t = ev.target;
      if (t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) return;
      const onButton = t.closest && t.closest('button');
      if (onButton && !onButton.matches('[role=radio]') && (ev.key === 'Enter' || ev.key === ' ')) return;
      const k = ev.key;
      let a = null;
      if (/^[0-9a-fA-F]$/.test(k)) a = k;
      else if ('+-*/%&|^~()'.includes(k) && k.length === 1) a = k;
      else if (k === '<') a = '<<';
      else if (k === '>') a = '>>';
      else if (k === 'Enter' || k === '=') a = 'eq';
      else if (k === 'Backspace') a = 'back';
      else if (k === 'Escape' || k === 'Delete') a = 'clear';
      if (!a) return;
      ev.preventDefault();
      press(a);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, win.focused]);

  const radix = BASES[base];
  return html`<div class="rk-prog">
    <div class="rk-prog-opts">
      <${Segmented} label="Input base" value=${base} onChange=${changeBase} options=${Object.keys(BASES).map((k) => ({ value: k, label: NAMES[k] }))} />
      <${Segmented} label="Word size" value=${String(bits)} onChange=${(v) => changeBits(Number(v))} options=${['8', '16', '32', '64'].map((v) => ({ value: v, label: `${v}-bit` }))} />
      <${Switch} label="Signed" checked=${signed} onChange=${(v) => { setSigned(v); setLast((x) => wrap(x, bits, v)); }} />
    </div>
    <div class="rk-display">
      <div class=${'rk-expr' + (fresh ? ' is-result' : '')} aria-label="Calculation">${expr ? PRETTY(expr) : '0'}</div>
      <div class=${'rk-preview' + (hint || (live && !live.ok && expr) ? ' is-error' : '')} role="status">${hint || (expr && live && !live.ok && !fresh ? live.error : '\u00a0')}</div>
    </div>
    <dl class="rk-prog-bases">
      ${Object.keys(BASES).map((k) => html`<div key=${k} class=${'rk-prog-base' + (k === base ? ' is-current' : '')}>
        <dt><button type="button" onClick=${() => changeBase(k)} aria-pressed=${String(k === base)} title=${`Type in ${NAMES[k]}`}>${NAMES[k]}</button></dt>
        <dd>${show(signed || k !== 'dec' ? value : wrap(value, bits, false), k, bits)}</dd>
      </div>`)}
    </dl>
    <p class="rk-hint">Results wrap to ${bits} bits (two's complement${signed ? ', signed' : ', unsigned'}); >> is ${signed ? 'arithmetic' : 'logical'}. Keys: 0–9 A–F, + − * / %, & | ^ ~, ${'< and >'} for shifts, Enter.</p>
    <div class="rk-keys rk-keys-prog" role="group" aria-label="Programmer keys">
      ${KEYS.map(([lab, a]) => {
        const d = DIGITS.indexOf(a);
        const off = a.length === 1 && d >= 0 && d >= radix;
        return html`<button type="button" key=${lab} class=${'rk-key' + (/^[0-9A-F]$/.test(a) ? '' : a === 'eq' ? ' is-eq' : ' is-op')}
          disabled=${off} aria-label=${a === 'back' ? 'Delete last' : undefined} onMouseDown=${(e) => e.preventDefault()} onClick=${() => press(a)}>${a === 'back' ? html`<${Icon} name="backspace" size=${20} />` : lab}</button>`;
      })}
    </div>
  </div>`;
}
