// Reckoner (Calculator): window shell with the mode switch.
// Standard and Scientific live in this file (os-frontend-5, R1 part); Programmer and Converter
// are their own modules with props { os, win, active, addToTape(expr, result) }.
import { html, useEffect, useState } from '/os/lib.js';
import { Segmented } from '/ui/index.js';
import ConverterPane from './converter.js';
import ProgrammerPane from './programmer.js';

const MODES = [
  { value: 'standard', label: 'Standard' },
  { value: 'scientific', label: 'Scientific' },
  { value: 'programmer', label: 'Programmer' },
  { value: 'converter', label: 'Converter' },
];

export default function Reckoner({ win, os, args }) {
  const [mode, setMode] = useState('standard');
  useEffect(() => win.setTitle(`Reckoner — ${MODES.find((m) => m.value === mode).label}`), [mode]);
  const addToTape = (expr, result) => {}; // R1 replaces this with the server-backed tape
  return html`<div class="rk">
    <div class="rk-bar"><${Segmented} label="Mode" value=${mode} onChange=${setMode} options=${MODES} /></div>
    <div class="rk-body">
      <section class="rk-mode rk-mode-programmer" hidden=${mode !== 'programmer'}>
        <${ProgrammerPane} os=${os} win=${win} active=${mode === 'programmer'} addToTape=${addToTape} />
      </section>
      <section class="rk-mode rk-mode-converter" hidden=${mode !== 'converter'}>
        <${ConverterPane} os=${os} win=${win} active=${mode === 'converter'} addToTape=${addToTape} />
      </section>
    </div>
  </div>`;
}
