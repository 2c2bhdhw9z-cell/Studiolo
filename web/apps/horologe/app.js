// Horologe (Clocks): the window shell. Each tab is its own module; every pane stays mounted
// (hidden when not shown) so a running timer, stopwatch or ringing alarm keeps going on any tab.
// Pane props: { os, win, args, active, show } where show(tabId) switches to another tab.
import { html, useEffect, useState } from '/os/lib.js';
import { Tabs } from '/ui/index.js';
import ClockPane from './clock.js';
import WorldPane from './world.js';
import AlarmsPane from './alarms.js';
import TimerPane from './timer.js';
import StopwatchPane from './stopwatch.js';
import { unlockAudio } from './chime.js';

const TABS = [
  { id: 'clock', label: 'Clock' },
  { id: 'world', label: 'World' },
  { id: 'alarms', label: 'Alarms' },
  { id: 'timer', label: 'Timer' },
  { id: 'stopwatch', label: 'Stopwatch' },
];
const PANES = { clock: ClockPane, world: WorldPane, alarms: AlarmsPane, timer: TimerPane, stopwatch: StopwatchPane };

// A notification from a Horologe reminder opens the app with { ref: { collection } }.
function tabFromArgs(args) {
  const c = args && args.ref && args.ref.collection;
  if (c === 'alarms') return 'alarms';
  if (c === 'timer') return 'timer';
  if (args && PANES[args.tab]) return args.tab;
  return null;
}

export default function Horologe({ win, os, args }) {
  const [tab, setTab] = useState(() => tabFromArgs(args) || 'clock');
  useEffect(() => {
    const t = tabFromArgs(args);
    if (t) setTab(t);
  }, [args]);
  useEffect(() => {
    const label = TABS.find((t) => t.id === tab)?.label || '';
    win.setTitle(`Horologe — ${label}`);
  }, [tab]);
  return html`<div class="hz" onPointerDown=${unlockAudio} onKeyDown=${unlockAudio}>
    <div class="hz-tabs"><${Tabs} tabs=${TABS} value=${tab} onChange=${setTab} label="Clocks" /></div>
    <div class="hz-panes">
      ${TABS.map(({ id }) => {
        const Pane = PANES[id];
        return html`<section key=${id} class=${'hz-pane hz-pane-' + id} hidden=${tab !== id} aria-label=${id}>
          <${Pane} os=${os} win=${win} args=${args} active=${tab === id} show=${setTab} />
        </section>`;
      })}
    </div>
  </div>`;
}
