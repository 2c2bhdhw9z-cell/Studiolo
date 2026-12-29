// Clock pane: an astronomical-clock face in SVG (12-hour dial with hands, a 24-hour ring with
// the chosen city's sunlit arc and the sun's place) and a digital readout.
import { html, useEffect, useMemo, useState } from '/os/lib.js';
import { Select } from '/ui/index.js';
import { CITIES, cityById, cityForZone, localZone, hoursIn, timeIn, dateIn } from './cities.js';
import { sunTimes } from './sun.js';

const ROMAN = ['XXIV', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'XXII', 'XXIII'];
const C = 200;
const pt = (deg, r) => [C + r * Math.sin((deg * Math.PI) / 180), C - r * Math.cos((deg * Math.PI) / 180)];
// Noon at the top, midnight at the bottom; morning on the left.
const ring24 = (h) => (((h / 24) * 360 + 180) % 360 + 360) % 360;
const f2 = (n) => n.toFixed(2);

function arcPath(a1, a2, r) {
  const sweep = (a2 - a1 + 360) % 360 || 359.99;
  const [x1, y1] = pt(a1, r);
  const [x2, y2] = pt(a1 + sweep, r);
  return `M${f2(x1)} ${f2(y1)} A${r} ${r} 0 ${sweep > 180 ? 1 : 0} 1 ${f2(x2)} ${f2(y2)}`;
}

// The current time, refreshed on each second boundary while `active`.
export function useNow(active, everyMs = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return undefined;
    let t;
    const tick = () => {
      setNow(new Date());
      t = setTimeout(tick, everyMs - (Date.now() % everyMs) + 5);
    };
    tick();
    return () => clearTimeout(t);
  }, [active, everyMs]);
  return now;
}

// The 24-hour setting (on unless turned off), live.
export function useH24(os) {
  const [h24, setH24] = useState(() => os.settings.get('clock24') !== false);
  useEffect(() => os.settings.on('clock24', (v) => setH24(v !== false)), []);
  return h24;
}

function ymdIn(zone, date) {
  const o = {};
  for (const p of new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(date)) {
    if (p.type !== 'literal') o[p.type] = Number(p.value);
  }
  return o;
}

const SORTED = CITIES.slice().sort((a, b) => a.name.localeCompare(b.name));
const OPTIONS = SORTED.map((c) => ({ value: c.id, label: `${c.name}, ${c.country}` }));

function durText(ms) {
  const mins = Math.round(ms / 60000);
  return `${Math.floor(mins / 60)} h ${mins % 60} min`;
}

export default function ClockPane({ os, active }) {
  const now = useNow(active);
  const h24 = useH24(os);
  const here = localZone();
  const fallback = (cityForZone(here) || cityById('rome')).id;
  const [cityId, setCityId] = useState(() => (cityById(os.settings.get('app.horologe.sunCity')) ? os.settings.get('app.horologe.sunCity') : fallback));
  useEffect(() => os.settings.on('app.horologe.sunCity', (v) => cityById(v) && setCityId(v)), []);
  const city = cityById(cityId) || cityById(fallback);
  // With no listed city for this zone and none picked, the dial names the zone ("UTC", "Denver"), not Rome.
  const dialName = cityForZone(here) || cityId !== fallback || cityById(os.settings.get('app.horologe.sunCity')) ? city.name : here.split('/').pop().replace(/_/g, ' ');

  const ymd = ymdIn(city.zone, now);
  const dayKey = `${city.id}|${ymd.year}-${ymd.month}-${ymd.day}`;
  const sun = useMemo(() => sunTimes(ymd, city.lat, city.lon), [dayKey]);

  function choose(id) {
    setCityId(id);
    os.settings.set('app.horologe.sunCity', id).catch(() => {});
  }

  const h = now.getHours();
  const m = now.getMinutes();
  const s = now.getSeconds();
  const hourDeg = ((h % 12) + m / 60 + s / 3600) * 30;
  const minDeg = (m + s / 60) * 6;
  const secDeg = s * 6;
  const cityHours = hoursIn(city.zone, now);
  const riseH = sun.rise ? hoursIn(city.zone, sun.rise) : null;
  const setH = sun.set ? hoursIn(city.zone, sun.set) : null;
  const isDay = sun.polar === 'day' || (sun.polar !== 'night' && riseH !== null && (riseH < setH ? cityHours >= riseH && cityHours < setH : cityHours >= riseH || cityHours < setH));
  const timeText = timeIn(here, now, h24, true);
  const sameZone = city.zone === here;

  const hand = (deg, len, tail, cls) => {
    const [x1, y1] = pt(deg + 180, tail);
    const [x2, y2] = pt(deg, len);
    return html`<line class=${cls} x1=${f2(x1)} y1=${f2(y1)} x2=${f2(x2)} y2=${f2(y2)} />`;
  };

  return html`<div class="hz-clock">
    <svg class="hz-face" viewBox="0 0 400 400" role="img" aria-label=${`Clock showing ${timeText}`}>
      <circle class="hz-f-rim" cx=${C} cy=${C} r="197" />
      <circle class="hz-f-ring" cx=${C} cy=${C} r="183" />
      <circle class="hz-f-night" cx=${C} cy=${C} r="158" />
      ${sun.polar === 'day' && html`<circle class="hz-f-day" cx=${C} cy=${C} r="158" />`}
      ${riseH !== null && html`<path class="hz-f-day" d=${arcPath(ring24(riseH), ring24(setH), 158)} />`}
      ${ROMAN.map((txt, i) => {
        const [x, y] = pt(ring24(i), 183);
        return html`<text key=${'n' + i} class=${'hz-f-num24' + (i === Math.floor(cityHours) ? ' is-now' : '')} x=${f2(x)} y=${f2(y)}>${txt}</text>`;
      })}
      ${Array.from({ length: 24 }, (_, i) => {
        const [x1, y1] = pt(ring24(i), 150);
        const [x2, y2] = pt(ring24(i), 166);
        return html`<line key=${'t' + i} class="hz-f-tick24" x1=${f2(x1)} y1=${f2(y1)} x2=${f2(x2)} y2=${f2(y2)} />`;
      })}
      ${(() => {
        const [x, y] = pt(ring24(cityHours), 158);
        return html`<circle class=${isDay ? 'hz-f-sun' : 'hz-f-moon'} cx=${f2(x)} cy=${f2(y)} r="7" />`;
      })()}
      <circle class="hz-f-dial" cx=${C} cy=${C} r="146" />
      ${Array.from({ length: 60 }, (_, i) => {
        const major = i % 5 === 0;
        const [x1, y1] = pt(i * 6, major ? 128 : 136);
        const [x2, y2] = pt(i * 6, 142);
        return html`<line key=${'m' + i} class=${major ? 'hz-f-tick-h' : 'hz-f-tick'} x1=${f2(x1)} y1=${f2(y1)} x2=${f2(x2)} y2=${f2(y2)} />`;
      })}
      ${Array.from({ length: 12 }, (_, i) => {
        const [x, y] = pt((i + 1) * 30, 110);
        return html`<text key=${'h' + i} class="hz-f-num12" x=${f2(x)} y=${f2(y)}>${i + 1}</text>`;
      })}
      <text class="hz-f-label" x=${C} y="262">${dialName}</text>
      <text class="hz-f-sub" x=${C} y="280">${isDay ? 'Sun is up' : 'Sun is down'}</text>
      ${hand(hourDeg, 72, 12, 'hz-f-hand-h')}
      ${hand(minDeg, 104, 14, 'hz-f-hand-m')}
      ${hand(secDeg, 122, 24, 'hz-f-hand-s')}
      <circle class="hz-f-boss" cx=${C} cy=${C} r="6" />
    </svg>
    <div class="hz-readout">
      <div class="hz-time" aria-live="off">${timeText}</div>
      <div class="hz-date">${dateIn(here, now)}</div>
      <hr />
      <div class="hz-sun">
        <${Select} label="Sun for" value=${city.id} onChange=${choose} options=${OPTIONS} />
        ${!sameZone && html`<p class="hz-sun-local">Local time in ${city.name}: <strong>${timeIn(city.zone, now, h24)}</strong></p>`}
        ${sun.polar === 'night' && html`<p>The sun does not rise in ${city.name} today (polar night).</p>`}
        ${sun.polar === 'day' && html`<p>The sun does not set in ${city.name} today (midnight sun).</p>`}
        ${!sun.polar && html`<dl class="hz-sun-facts">
          <div><dt>Sunrise</dt><dd>${timeIn(city.zone, sun.rise, h24)}</dd></div>
          <div><dt>Sunset</dt><dd>${timeIn(city.zone, sun.set, h24)}</dd></div>
          <div><dt>Daylight</dt><dd>${durText(sun.set - sun.rise)}</dd></div>
        </dl>`}
        <p class="hz-hint">The outer ring counts the 24 hours in ${city.name}, noon at the top; the gold arc is daylight there${sameZone ? '' : ` (${city.zone.replace(/_/g, ' ')})`}.</p>
      </div>
    </div>
  </div>`;
}
