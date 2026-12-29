// World pane: the person's own list of cities with their local time, day and offset.
// Saved per user in /api/data/horologe/cities as { id, cityId, order }.
import { html, useEffect, useRef, useState } from '/os/lib.js';
import { SearchField, IconButton, EmptyState, toast } from '/ui/index.js';
import { clientId } from '/os/api.js';
import { searchCities, cityById, localZone, zoneOffsetMinutes, formatDiff, dayLabel, timeIn } from './cities.js';
import { useNow, useH24 } from './clock.js';

const API = '/api/data/horologe/cities';
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.createdAt).localeCompare(String(b.createdAt));

export default function WorldPane({ os, active }) {
  const [items, setItems] = useState(null);
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(0);
  const now = useNow(active);
  const h24 = useH24(os);
  const searchRef = useRef(null);

  async function load() {
    try {
      const r = await os.api.get(API);
      setItems(r.items.filter((i) => cityById(i.cityId)).sort(byOrder));
    } catch (e) {
      setItems((v) => v || []);
      toast(`Could not load your cities: ${e.message}`, { kind: 'error' });
    }
  }
  useEffect(() => {
    load();
    return os.events.on('data.changed', (e) => {
      if (e.app === 'horologe' && e.collection === 'cities' && e.origin !== clientId) load();
    });
  }, []);

  const list = items || [];
  const have = new Set(list.map((i) => i.cityId));
  const results = q.trim() ? searchCities(q).slice(0, 8) : [];
  const sel = Math.min(hi, Math.max(0, results.length - 1));

  async function add(city) {
    if (!city) return;
    if (have.has(city.id)) {
      toast(`${city.name} is already in your list.`);
      return;
    }
    const order = list.reduce((m, i) => Math.max(m, i.order ?? 0), 0) + 1;
    try {
      const item = await os.api.post(API, { cityId: city.id, order });
      setItems((v) => [...(v || []), item].sort(byOrder));
      setQ('');
      setHi(0);
      searchRef.current?.focus();
    } catch (e) {
      toast(`Could not add ${city.name}: ${e.message}`, { kind: 'error' });
    }
  }

  async function move(idx, dir) {
    const j = idx + dir;
    if (j < 0 || j >= list.length) return;
    const next = list.slice();
    [next[idx], next[j]] = [next[j], next[idx]];
    const renum = next.map((it, k) => ({ ...it, order: k + 1 }));
    const changed = renum.filter((it) => list.find((x) => x.id === it.id)?.order !== it.order);
    setItems(renum);
    try {
      await Promise.all(changed.map((it) => os.api.patch(`${API}/${it.id}`, { order: it.order })));
    } catch (e) {
      toast(`Could not save the new order: ${e.message}`, { kind: 'error' });
      load();
    }
  }

  async function remove(it) {
    setItems((v) => (v || []).filter((x) => x.id !== it.id));
    try {
      await os.api.del(`${API}/${it.id}`);
    } catch (e) {
      toast(`Could not remove ${cityById(it.cityId)?.name}: ${e.message}`, { kind: 'error' });
      load();
    }
  }

  function onKeyDown(e) {
    if (!results.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHi((sel + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHi((sel - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      add(results[sel]);
    }
  }

  const hereOffset = zoneOffsetMinutes(localZone(), now);

  return html`<div class="hz-world">
    <div class="hz-world-add">
      <${SearchField} value=${q} onChange=${(v) => { setQ(v); setHi(0); }} onKeyDown=${onKeyDown} inputRef=${searchRef}
        placeholder="Add a city: type a name or country" aria-label="Search cities" />
      ${q.trim() && html`<ul class="hz-results" role="listbox" aria-label="Cities found">
        ${results.length === 0 && html`<li class="hz-results-empty">No city called “${q.trim()}” in the list.</li>`}
        ${results.map((c, i) => html`<li key=${c.id} role="option" aria-selected=${String(i === sel)}
            class=${'hz-result' + (i === sel ? ' is-hi' : '') + (have.has(c.id) ? ' is-added' : '')}
            onMouseEnter=${() => setHi(i)} onMouseDown=${(e) => e.preventDefault()} onClick=${() => add(c)}>
          <span class="hz-result-name">${c.name}</span><span class="hz-result-country">${c.country}</span>
          <span class="hz-result-time">${have.has(c.id) ? 'Added' : timeIn(c.zone, now, h24)}</span>
        </li>`)}
      </ul>`}
    </div>
    ${items && list.length === 0 && !q.trim() && html`<${EmptyState} icon="globe" title="No world clocks yet"
      text="Search for a city above to see its time next to yours." />`}
    <ol class="hz-cities" aria-label="Your world clocks">
      ${list.map((it, i) => {
        const c = cityById(it.cityId);
        const diff = zoneOffsetMinutes(c.zone, now) - hereOffset;
        return html`<li key=${it.id} class="hz-city">
          <div class="hz-city-name"><strong>${c.name}</strong><span>${c.country}</span></div>
          <div class="hz-city-when"><span class="hz-city-day">${dayLabel(c.zone, now)}</span><span>${formatDiff(diff)}</span></div>
          <div class="hz-city-time">${timeIn(c.zone, now, h24)}</div>
          <div class="hz-city-tools">
            <${IconButton} icon="arrow-up" label=${`Move ${c.name} up`} disabled=${i === 0} onClick=${() => move(i, -1)} />
            <${IconButton} icon="arrow-down" label=${`Move ${c.name} down`} disabled=${i === list.length - 1} onClick=${() => move(i, 1)} />
            <${IconButton} icon="trash" label=${`Remove ${c.name}`} onClick=${() => remove(it)} />
          </div>
        </li>`;
      })}
    </ol>
  </div>`;
}
