// Converter mode: length, mass, volume, temperature, area, speed and a Renaissance corner.
import { html, useEffect, useState } from '/os/lib.js';
import { Select, TextField, Button, IconButton } from '/ui/index.js';
import { CATEGORIES, category, unitOf, convert, formula, belowAbsoluteZero } from './units.js';
import { formatNumber } from './calc.js';

const fmt = (n) => formatNumber(Number(n.toPrecision(10)));
const DEFAULTS = { length: ['m', 'ft'], mass: ['kg', 'lb'], volume: ['l', 'gal'], temperature: ['C', 'F'], area: ['m2', 'ft2'], speed: ['kmh', 'mph'], renaissance: ['braccio', 'm'] };
const ONE = { braccio: 'braccio a panno', bracciot: 'braccio da terra', miglio: 'miglio', libbra: 'libbra', oncia: 'oncia', denaro: 'denaro', staio: 'staio', barile: 'barile', fiasco: 'fiasco' };
const short = (u, cat) => (ONE[u.id] && cat === 'renaissance' ? ONE[u.id] : cat === 'temperature' ? (u.id === 'K' ? 'K' : `°${u.id}`) : u.id === 'm3' ? 'm³' : u.id.endsWith('2') ? `${u.id.slice(0, -1)}²` : u.id);
const label = (u, cat) => (cat === 'renaissance' ? u.name : `${u.name} (${short(u, cat)})`);

export default function ConverterPane({ os, addToTape }) {
  const saved = os.settings.get('app.reckoner.converter') || {};
  const [cat, setCat] = useState(() => (CATEGORIES.some((c) => c.id === saved.cat) ? saved.cat : 'length'));
  const [from, setFrom] = useState(() => (unitOf(cat, saved.from) ? saved.from : DEFAULTS[cat][0]));
  const [to, setTo] = useState(() => (unitOf(cat, saved.to) ? saved.to : DEFAULTS[cat][1]));
  const [text, setText] = useState('1');

  useEffect(() => {
    const t = setTimeout(() => os.settings.set('app.reckoner.converter', { cat, from, to }).catch(() => {}), 400);
    return () => clearTimeout(t);
  }, [cat, from, to]);

  const c = category(cat);
  const a = unitOf(cat, from) || c.units[0];
  const sameKind = c.units.filter((u) => u.kind === a.kind);
  const b = sameKind.find((u) => u.id === to) || sameKind.find((u) => u.id !== a.id) || a;

  function chooseCat(id) {
    setCat(id);
    setFrom(DEFAULTS[id][0]);
    setTo(DEFAULTS[id][1]);
  }
  function chooseFrom(id) {
    setFrom(id);
    const u = unitOf(cat, id);
    if (u.kind !== b.kind) setTo(c.units.find((x) => x.kind === u.kind && x.id !== id).id);
  }
  function swap() {
    setFrom(b.id);
    setTo(a.id);
  }

  const raw = text.trim().replace(',', '.');
  const value = raw === '' ? null : Number(raw);
  const bad = raw !== '' && (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(raw) || !Number.isFinite(value));
  const cold = !bad && value !== null && belowAbsoluteZero(value, cat, a.id);
  const ok = value !== null && !bad && !cold;
  const result = ok ? convert(value, cat, a.id, b.id) : null;
  const factorLine = cat === 'temperature' ? formula(cat, a.id, b.id) : `1 ${short(a, cat)} = ${fmt(convert(1, cat, a.id, b.id))} ${short(b, cat)}`;

  return html`<div class="rk-conv">
    <div class="rk-conv-row">
      <${Select} label="Measure" value=${cat} onChange=${chooseCat} options=${CATEGORIES.map((x) => ({ value: x.id, label: x.label }))} />
    </div>
    <div class="rk-conv-grid">
      <${TextField} label="Value" value=${text} onChange=${setText} inputmode="decimal" error=${bad ? 'Type a number, for example 12.5.' : cold ? 'That is colder than absolute zero (−273.15 °C).' : null} />
      <${Select} label="From" value=${a.id} onChange=${chooseFrom} options=${c.units.map((u) => ({ value: u.id, label: label(u, cat) }))} />
      <${IconButton} icon="arrow" label="Swap the units" onClick=${swap} class="rk-conv-swap" />
      <${Select} label="To" value=${b.id} onChange=${setTo} options=${sameKind.filter((u) => u.id !== a.id).map((u) => ({ value: u.id, label: label(u, cat) }))} />
    </div>
    <div class="rk-conv-result" aria-live="polite">
      ${ok ? html`<span class="rk-conv-num">${fmt(result)}</span> <span class="rk-conv-unit">${label(b, cat)}</span>` : html`<span class="rk-conv-unit">Type a value to convert.</span>`}
    </div>
    <p class="rk-conv-factor">${factorLine}</p>
    <${Button} size="s" icon="plus" disabled=${!ok} onClick=${() => addToTape(`${fmt(value)} ${short(a, cat)} to ${short(b, cat)}`, `${fmt(result)} ${short(b, cat)}`)}>Add to tape<//>
    ${cat === 'renaissance' && html`<div class="rk-conv-notes">
      <h3>The Renaissance corner</h3>
      <ul>${c.units.filter((u) => u.note).map((u) => html`<li key=${u.id}><strong>${u.name}</strong>: ${u.note}</li>`)}</ul>
      <p class="rk-conv-caveat">Values are the usual equivalents from the 19th-century Tuscan metric tables; they varied a little by city, trade and century.</p>
    </div>`}
    ${ok && html`<table class="rk-conv-table">
      <caption>${fmt(value)} ${label(a, cat)} in other units</caption>
      <tbody>${sameKind.filter((u) => u.id !== a.id).map((u) => html`<tr key=${u.id}><th scope="row">${label(u, cat)}</th><td>${fmt(convert(value, cat, a.id, u.id))}</td></tr>`)}</tbody>
    </table>`}
  </div>`;
}
