// Monochord: a step sequencer for Renaissance consorts. Songs are .mono JSON files, autosaved;
// Export WAV renders the song offline into /Music, where Cantoria plays it.
import { html, useState, useEffect, useRef } from '/os/lib.js';
import {
  Button, IconButton, Select, Segmented, NumberField, EmptyState, MenuButton, prompt, confirm, toast, Spinner,
} from '/ui/index.js';
import { openFileDialog } from '/ui/files.js';
import {
  VOICES, MELODIC, MODES, NOTES, ROWS, STEPS, PATTERNS, noteName, freqOf, buildGraph, applyMix, playNote, playStep,
  stepDur, swingOffset, songChain, renderSong, encodeWav, newSong, normalise,
} from './synth.js';

const enc = encodeURIComponent;
const KEYS = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k'];
const baseName = (p) => p.split('/').pop();
const stemOf = (p) => baseName(p).replace(/\.mono$/i, '');

export default function Monochord({ win, os, args }) {
  const [path, setPath] = useState(null);
  const [song, setSong] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [saveState, setSaveState] = useState('saved'); // saved | pending | saving | conflict | error
  const [voice, setVoice] = useState('lute');
  const [pat, setPat] = useState('A');
  const [mode, setMode] = useState('pattern'); // pattern | song
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState({ step: -1, chain: -1 });
  const [lit, setLit] = useState(-1);
  const [recent, setRecent] = useState(null);
  const [exporting, setExporting] = useState(false);
  const songRef = useRef(null);
  songRef.current = song;
  const pathRef = useRef(null);
  pathRef.current = path;
  const mtime = useRef(null);
  const saving = useRef(false);
  const again = useRef(false);
  const timer = useRef(null);
  const audio = useRef(null); // { ctx, graph }
  const sched = useRef(null);
  const paint = useRef(null);
  const st = useRef({ pat, mode });
  st.current = { pat, mode };

  // ---- files ----
  async function openPath(p) {
    setLoading(true); setError('');
    try {
      const entry = await os.api.get(`/api/fs/stat?path=${enc(p)}`);
      const res = await fetch(`/api/fs/read?path=${enc(p)}&v=${entry.mtime}`, { credentials: 'same-origin', headers: { 'X-Requested-With': 'studiolo' } });
      if (!res.ok) throw new Error(res.status === 404 ? 'The file is not there any more.' : `The server said ${res.status}.`);
      let raw;
      try { raw = JSON.parse(await res.text()); } catch { throw new Error('This file is not a Monochord song.'); }
      stop();
      mtime.current = entry.mtime;
      setSong(normalise(raw, stemOf(p)));
      setPath(p);
      pathRef.current = p;
      setSaveState('saved');
      setPat('A');
      if (!args || args.path !== p) win.setArgs({ path: p });
    } catch (err) {
      setError(`Could not open ${baseName(p)}: ${err.message}`);
    } finally { setLoading(false); }
  }
  useEffect(() => { if (args && args.path && args.path !== pathRef.current) openPath(args.path); }, [args && args.path]);
  useEffect(() => { win.setTitle(path ? `Monochord — ${baseName(path)}` : 'Monochord'); }, [path]);
  useEffect(() => { win.setDirty(saveState === 'pending' || saveState === 'saving' || saveState === 'conflict' || saveState === 'error'); }, [saveState]);

  async function listRecent() {
    try {
      const r = await os.api.get('/api/fs/list?path=/Documents');
      setRecent((r.entries || []).filter((e) => e.type === 'file' && /\.mono$/i.test(e.name)).sort((a, b) => b.mtime - a.mtime));
    } catch { setRecent([]); }
  }
  useEffect(() => { if (!path) listRecent(); }, [path]);

  async function save(force = false) {
    const p = pathRef.current, s = songRef.current;
    if (!p || !s) return;
    if (saving.current) { again.current = true; return; }
    saving.current = true;
    setSaveState('saving');
    try {
      const q = force || mtime.current == null ? '' : `&ifMtime=${mtime.current}`;
      const entry = await os.api.put(`/api/fs/write?path=${enc(p)}&overwrite=1${q}`, JSON.stringify(s, null, 1));
      mtime.current = entry.mtime;
      setSaveState(again.current || songRef.current !== s ? 'pending' : 'saved');
    } catch (err) {
      if (err.status === 409 && err.code === 'conflict') { again.current = false; setSaveState('conflict'); saving.current = false; return; }
      setSaveState('error');
      toast(`Could not save ${baseName(p)}: ${err.message}`, { kind: 'error', action: { label: 'Retry', onClick: () => save() } });
    }
    saving.current = false;
    if (again.current) { again.current = false; save(); }
    else if (songRef.current !== s) schedule();
  }
  function schedule() {
    setSaveState((x) => (x === 'conflict' ? x : 'pending'));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save(), 700);
  }
  function change(fn) {
    setSong((s) => {
      const n = fn(structuredClone(s));
      songRef.current = n;
      return n;
    });
    if (saveState !== 'conflict') schedule();
  }
  useEffect(() => win.onBeforeClose(async () => {
    clearTimeout(timer.current);
    if (pathRef.current && saveState !== 'conflict') { await save(); }
  }), [saveState]);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function ensureFolder(p) {
    try { await os.api.post('/api/fs/mkdir', { path: p, parents: true }); } catch (err) { if (err.status !== 409) throw err; }
  }
  async function exists(p) {
    try { await os.api.get(`/api/fs/stat?path=${enc(p)}`); return true; } catch (err) { if (err.status === 404) return false; throw err; }
  }
  async function createNew() {
    const name = await prompt({ title: 'New song', label: 'Name', value: 'Untitled song', confirmLabel: 'Create',
      validate: (s) => (!s.trim() ? 'A song needs a name.' : /[/\\]/.test(s) ? 'A name cannot contain / or \\.' : null) });
    if (name == null) return;
    const clean = name.trim().replace(/\.mono$/i, '');
    const p = `/Documents/${clean}.mono`;
    try {
      await ensureFolder('/Documents');
      if (await exists(p) && !(await confirm({ title: `Replace “${clean}.mono”?`, message: 'A song with this name is already in Documents.', confirmLabel: 'Replace', danger: true }))) return;
      const s = newSong(clean);
      const entry = await os.api.put(`/api/fs/write?path=${enc(p)}&overwrite=1`, JSON.stringify(s, null, 1));
      stop();
      mtime.current = entry.mtime;
      setSong(s); songRef.current = s;
      setPath(p); pathRef.current = p;
      setSaveState('saved'); setPat('A'); setError('');
      win.setArgs({ path: p });
      toast(`Created “${clean}.mono” in Documents.`);
    } catch (err) { toast(`Could not create the song: ${err.message}`, { kind: 'error' }); }
  }
  async function openDialog() {
    const [p] = (await openFileDialog({ title: 'Open song', startIn: '/Documents', accept: ['.mono'] })) || [];
    if (p) openPath(p);
  }

  // ---- sound ----
  function ensureAudio() {
    if (!audio.current) {
      const ctx = new AudioContext();
      audio.current = { ctx, graph: buildGraph(ctx, songRef.current) };
    }
    audio.current.ctx.resume().catch(() => {});
    return audio.current;
  }
  useEffect(() => { if (audio.current && song) applyMix(audio.current.graph, song); }, [song && song.voices, song && song.master]);
  useEffect(() => () => { stop(); try { audio.current?.ctx.close(); } catch { /* closed */ } }, []);

  function start() {
    if (!songRef.current) return;
    const { ctx, graph } = ensureAudio();
    stop();
    const s0 = songRef.current;
    const chain0 = songChain(s0, st.current.pat);
    const state = { next: ctx.currentTime + 0.08, step: 0, chain: 0, marks: [] };
    if (st.current.mode === 'song') state.chain = 0;
    sched.current = state;
    const tick = () => {
      const s = songRef.current;
      const chain = st.current.mode === 'song' ? songChain(s, st.current.pat) : [st.current.pat];
      while (state.next < ctx.currentTime + 0.12) {
        if (state.chain >= chain.length) state.chain = 0;
        const pid = chain[state.chain];
        playStep(graph, s, pid, state.step, state.next + swingOffset(s, state.step));
        state.marks.push({ t: state.next + swingOffset(s, state.step), step: state.step, chain: state.chain, pid });
        state.next += stepDur(s);
        state.step++;
        if (state.step >= STEPS) { state.step = 0; state.chain = (state.chain + 1) % chain.length; }
      }
    };
    tick();
    state.timer = setInterval(tick, 25);
    const draw = () => {
      const now = ctx.currentTime;
      let m = null;
      while (state.marks.length && state.marks[0].t <= now) m = state.marks.shift();
      if (m) setPos({ step: m.step, chain: m.chain, pid: m.pid });
      paint.current = requestAnimationFrame(draw);
    };
    paint.current = requestAnimationFrame(draw);
    void chain0;
    setPlaying(true);
  }
  function stop() {
    if (sched.current) { clearInterval(sched.current.timer); sched.current = null; }
    cancelAnimationFrame(paint.current);
    setPlaying(false);
    setPos({ step: -1, chain: -1 });
  }
  function live(d) {
    const s = songRef.current;
    if (!s) return;
    const { ctx, graph } = ensureAudio();
    playNote(graph, voice, ctx.currentTime + 0.005, voice === 'tabor' ? 0 : freqOf(s.root, s.mode, d, voice), 0.35);
    setLit(voice === 'tabor' ? 99 : d);
    clearTimeout(live.t);
    live.t = setTimeout(() => setLit(-1), 220);
  }

  // keys while focused: A S D F G H J K play the mode, Space plays/stops
  useEffect(() => {
    if (!win.focused || !song) return;
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target;
      if (t.closest && t.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role=menu], [role=alertdialog], .st-dialog, [aria-modal="true"]')) return;
      const k = e.key.toLowerCase();
      const i = KEYS.indexOf(k);
      if (i >= 0 && !e.shiftKey) { e.preventDefault(); live(i); }
      else if (e.key === ' ' && !(t.closest && t.closest('button'))) { e.preventDefault(); (sched.current ? stop : start)(); }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [win.focused, !!song, voice]);

  // ---- editing ----
  const paintVal = useRef(null);
  function cellDown(e, row, step) {
    if (e.button !== 0) return;
    e.preventDefault();
    const s = songRef.current;
    const on = row === 'tabor' ? !!s.patterns[pat].tabor[step] : !!(s.patterns[pat][voice][step] & (1 << row));
    paintVal.current = !on;
    setCell(row, step, !on);
    if (!on && row !== 'tabor' && audio.current) live(row);
    const up = () => { paintVal.current = null; window.removeEventListener('pointerup', up); };
    window.addEventListener('pointerup', up);
  }
  function cellEnter(row, step) {
    if (paintVal.current == null) return;
    setCell(row, step, paintVal.current);
  }
  function setCell(row, step, on) {
    change((s) => {
      if (row === 'tabor') s.patterns[pat].tabor[step] = on ? 1 : 0;
      else { const b = s.patterns[pat][voice][step]; s.patterns[pat][voice][step] = on ? b | (1 << row) : b & ~(1 << row); }
      return s;
    });
  }
  const setVoiceConf = (v, fields) => change((s) => { s.voices[v] = { ...s.voices[v], ...fields }; return s; });

  async function exportWav() {
    const s = songRef.current;
    if (!s || exporting) return;
    setExporting(true);
    try {
      const buffer = await renderSong(s, pat);
      const blob = encodeWav(buffer, { INAM: s.name, IART: os.user?.displayName || os.user?.username || '', IPRD: 'Monochord songs', ISFT: 'Monochord (Studiolo)' });
      const file = `${s.name}.wav`;
      const p = `/Music/${file}`;
      await ensureFolder('/Music');
      if (await exists(p) && !(await confirm({ title: `Replace “${file}”?`, message: 'A file with this name is already in Music.', confirmLabel: 'Replace', danger: true }))) return;
      await os.api.put(`/api/fs/write?path=${enc(p)}&overwrite=1`, blob);
      toast(`Exported “${file}” to Music (${Math.round(buffer.duration)} s).`, { kind: 'success', action: { label: 'Play', onClick: () => os.openFile(p) } });
    } catch (err) {
      toast(`Could not export: ${err.message}`, { kind: 'error' });
    } finally { setExporting(false); }
  }

  // ---- screens ----
  if (!song) {
    return html`<div class="mono mono--start">
      ${loading ? html`<div class="mono-loading"><${Spinner} size="m" /> Opening…</div>` : html`
        <${EmptyState} icon="music" title=${error || 'Make a song for lute, recorder, viol, bell and tabor.'}
          action=${{ label: 'New song', onClick: createNew }}>
          <div class="mono-start__more"><${Button} onClick=${openDialog}>Open…<//></div>
        <//>
        ${recent && recent.length > 0 && html`<div class="mono-recent">
          <div class="mono-label">Songs in Documents</div>
          ${recent.slice(0, 8).map((e) => html`<button type="button" class="mono-recent__item" onClick=${() => openPath(e.path)}>${e.name}</button>`)}
        </div>`}`}
    </div>`;
  }

  const p = song.patterns[pat];
  const chain = songChain(song, pat);
  const others = MELODIC.filter((v) => v !== voice);
  const showPos = playing && (mode === 'pattern' || pos.pid === pat);
  const saveText = { saved: 'Saved', pending: 'Saving…', saving: 'Saving…', conflict: 'Changed elsewhere', error: 'Not saved' }[saveState];

  return html`<div class="mono">
    <div class="mono-bar">
      <${Button} size="s" icon="file-plus" onClick=${createNew}>New<//>
      <${Button} size="s" onClick=${openDialog}>Open…<//>
      <span class="mono-file">${song.name}</span>
      <span class=${'mono-save is-' + saveState} aria-live="polite">${saveText}</span>
      <span class="mono-grow"></span>
      <${Button} size="s" variant="primary" icon="export" onClick=${exportWav} disabled=${exporting} class="mono-export">${exporting ? 'Exporting…' : 'Export WAV'}<//>
    </div>
    ${saveState === 'conflict' && html`<div class="mono-conflict" role="alert">
      <span>This song was changed somewhere else since you opened it.</span>
      <${Button} size="s" onClick=${() => openPath(path)}>Load the other version<//>
      <${Button} size="s" variant="primary" onClick=${() => save(true)}>Keep mine<//>
    </div>`}
    <div class="mono-transport">
      <${Button} variant=${playing ? 'default' : 'primary'} icon=${playing ? 'stop' : 'play'} onClick=${() => (playing ? stop() : start())} class="mono-play">${playing ? 'Stop' : 'Play'}<//>
      <${Segmented} size="s" label="Play" value=${mode} onChange=${(v) => { setMode(v); st.current.mode = v; }} options=${[{ value: 'pattern', label: 'Pattern' }, { value: 'song', label: 'Song' }]} />
      <${NumberField} label="Tempo" class="mono-tempo" value=${song.tempo} min=${40} max=${240} step=${1} onChange=${(v) => v != null && change((s) => { s.tempo = Math.max(40, Math.min(240, v)); return s; })} />
      <label class="mono-range"><span class="mono-label">Swing ${song.swing}%</span>
        <input type="range" class="mono-swing" min="0" max="60" step="1" value=${song.swing} onInput=${(e) => change((s) => { s.swing = Number(e.target.value); return s; })} /></label>
      <${Select} label="Root" class="mono-root" value=${String(song.root)} onChange=${(v) => change((s) => { s.root = Number(v); return s; })} options=${NOTES.map((n, i) => ({ value: String(i), label: n }))} />
      <${Select} label="Mode" class="mono-mode" value=${song.mode} onChange=${(v) => change((s) => { s.mode = v; return s; })} options=${Object.entries(MODES).map(([value, m]) => ({ value, label: m.name }))} />
      <label class="mono-range"><span class="mono-label">Master</span>
        <input type="range" class="mono-master" min="0" max="1" step="0.01" value=${song.master} onInput=${(e) => change((s) => { s.master = Number(e.target.value); return s; })} /></label>
    </div>
    <div class="mono-patterns">
      <span class="mono-label">Pattern</span>
      ${PATTERNS.map((id) => html`<button type="button" class=${'mono-pat' + (id === pat ? ' is-on' : '') + (playing && pos.pid === id ? ' is-playing' : '')} aria-pressed=${String(id === pat)} onClick=${() => setPat(id)}>${id}</button>`)}
      <${MenuButton} size="s" variant="quiet" label=${`Pattern ${pat} actions`} class="mono-patmenu" items=${() => [
        ...PATTERNS.filter((id) => id !== pat).map((id) => ({ label: `Copy ${pat} to ${id}`, icon: 'copy', onClick: () => { change((s) => { s.patterns[id] = structuredClone(s.patterns[pat]); return s; }); toast(`Copied pattern ${pat} to ${id}.`); } })),
        '-',
        { label: `Clear pattern ${pat}`, icon: 'eraser', danger: true, onClick: async () => { if (await confirm({ title: `Clear pattern ${pat}?`, message: 'Every voice of this pattern loses its notes.', confirmLabel: 'Clear', danger: true })) change((s) => { for (const v of Object.keys(s.patterns[pat])) s.patterns[pat][v] = new Array(STEPS).fill(0); return s; }); } },
      ]}>Edit<//>
      <span class="mono-sep"></span>
      <span class="mono-label">Song order</span>
      <ol class="mono-chain" aria-label="Song order">
        ${(song.song || []).map((id, k) => html`<li class=${'mono-chip' + (playing && mode === 'song' && pos.chain === k ? ' is-playing' : '')}>
          <span>${id}</span><button type="button" class="mono-chip__x" aria-label=${`Remove ${id} at place ${k + 1}`} onClick=${() => change((s) => { s.song.splice(k, 1); return s; })}>×</button></li>`)}
      </ol>
      ${PATTERNS.map((id) => html`<button type="button" class="mono-add" aria-label=${`Add pattern ${id} to the song`} onClick=${() => change((s) => { s.song = [...(s.song || []), id]; return s; })} disabled=${(song.song || []).length >= 64}>+${id}</button>`)}
    </div>
    <div class="mono-main">
      <div class="mono-voices" role="radiogroup" aria-label="Voices">
        ${VOICES.map((v) => {
          const c = song.voices[v.id] || {};
          return html`<div class=${'mono-voice' + (voice === v.id ? ' is-on' : '')}>
            <button type="button" role="radio" aria-checked=${String(voice === v.id)} class="mono-voice__name" onClick=${() => setVoice(v.id)}>${v.name}</button>
            <${IconButton} size="s" icon=${c.muted ? 'mute' : 'volume'} label=${c.muted ? `Unmute ${v.name}` : `Mute ${v.name}`} pressed=${!!c.muted} class="mono-mute" onClick=${() => setVoiceConf(v.id, { muted: !c.muted })} />
            <input type="range" class="mono-vol" aria-label=${`${v.name} volume`} min="0" max="1" step="0.01" value=${c.volume ?? 0.8} onInput=${(e) => setVoiceConf(v.id, { volume: Number(e.target.value) })} />
          </div>`;
        })}
        <p class="mono-hint">Play live with <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> <kbd>F</kbd> <kbd>G</kbd> <kbd>H</kbd> <kbd>J</kbd> <kbd>K</kbd> in the chosen voice; <kbd>Space</kbd> plays and stops.</p>
      </div>
      <div class="mono-grid" role="grid" aria-label=${`Pattern ${pat}, ${VOICES.find((v) => v.id === voice).name}`} onPointerLeave=${() => {}}>
        ${Array.from({ length: ROWS }, (_, k) => ROWS - 1 - k).map((d) => html`<div class=${'mono-row' + (lit === d ? ' is-lit' : '')} role="row">
          <span class="mono-rowlabel">${noteName(song.root, song.mode, d)}${d === 7 ? '′' : ''}<kbd>${KEYS[d].toUpperCase()}</kbd></span>
          ${Array.from({ length: STEPS }, (_, s) => {
            const on = !!(p[voice][s] & (1 << d));
            const ghost = others.some((v) => p[v][s] & (1 << d));
            return html`<div role="gridcell" aria-selected=${String(on)} data-row=${d} data-step=${s}
              class=${'mono-cell' + (on ? ' is-on' : '') + (ghost ? ' is-ghost' : '') + (s % 4 === 0 ? ' is-beat' : '') + (showPos && pos.step === s ? ' is-head' : '')}
              onPointerDown=${(e) => cellDown(e, d, s)} onPointerEnter=${() => cellEnter(d, s)}></div>`;
          })}
        </div>`)}
        <div class=${'mono-row mono-row--drum' + (lit === 99 ? ' is-lit' : '')} role="row">
          <span class="mono-rowlabel">Tabor</span>
          ${Array.from({ length: STEPS }, (_, s) => html`<div role="gridcell" aria-selected=${String(!!p.tabor[s])} data-row="tabor" data-step=${s}
            class=${'mono-cell mono-cell--drum' + (p.tabor[s] ? ' is-on' : '') + (s % 4 === 0 ? ' is-beat' : '') + (showPos && pos.step === s ? ' is-head' : '')}
            onPointerDown=${(e) => cellDown(e, 'tabor', s)} onPointerEnter=${() => cellEnter('tabor', s)}></div>`)}
        </div>
        <div class="mono-row mono-steps" aria-hidden="true"><span class="mono-rowlabel"></span>${Array.from({ length: STEPS }, (_, s) => html`<span class=${'mono-stepno' + (showPos && pos.step === s ? ' is-head' : '')}>${s % 4 === 0 ? s / 4 + 1 : '·'}</span>`)}</div>
      </div>
    </div>
  </div>`;
}
