// Unit tests for Horologe's cities, sun and alarm rules: node --test tests/unit/horologe-model.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CITIES, searchCities, zoneOffsetMinutes, formatDiff, dayLabel, timeIn } from '../../web/apps/horologe/cities.js';
import { sunTimes } from '../../web/apps/horologe/sun.js';
import { nextOccurrence, repeatKind, reminderPlan, alarmIdOf, daysText } from '../../web/apps/horologe/alarm-model.js';

test('at least 60 cities, unique ids, every zone known to Intl', () => {
  assert.ok(CITIES.length >= 60, `${CITIES.length} cities`);
  assert.equal(new Set(CITIES.map((c) => c.id)).size, CITIES.length);
  for (const c of CITIES) {
    assert.doesNotThrow(() => new Intl.DateTimeFormat('en', { timeZone: c.zone }), c.zone);
    assert.ok(Math.abs(c.lat) <= 90 && Math.abs(c.lon) <= 180, c.name);
  }
});

test('search ignores case and accents', () => {
  assert.equal(searchCities('sao')[0].name, 'São Paulo');
  assert.equal(searchCities('REYK')[0].name, 'Reykjavík');
  assert.ok(searchCities('japan').some((c) => c.name === 'Tokyo'));
});

test('offsets, differences and day labels', () => {
  const winter = new Date(Date.UTC(2026, 11, 29, 12));
  assert.equal(zoneOffsetMinutes('Europe/Rome', winter), 60);
  assert.equal(zoneOffsetMinutes('Asia/Kolkata', winter), 330);
  assert.equal(zoneOffsetMinutes('Asia/Kathmandu', winter), 345);
  assert.equal(zoneOffsetMinutes('America/St_Johns', winter), -210);
  assert.equal(zoneOffsetMinutes('Europe/Rome', new Date(Date.UTC(2026, 6, 1, 12))), 120);
  assert.equal(formatDiff(270), '4 h 30 min ahead');
  assert.equal(formatDiff(-360), '6 h behind');
  assert.equal(formatDiff(0), 'Same time as here');
  assert.equal(timeIn('Asia/Tokyo', winter, true), '21:00');
  assert.equal(timeIn('America/New_York', winter, false), '7:00 AM');
  const late = new Date(2026, 11, 29, 23, 30);
  assert.ok(['Today', 'Tomorrow', 'Yesterday'].includes(dayLabel('Pacific/Auckland', late)));
});

test('sunrise and sunset in Florence on 29 December 2026', () => {
  const s = sunTimes({ year: 2026, month: 12, day: 29 }, 43.77, 11.25);
  assert.equal(s.polar, null);
  const rise = timeIn('Europe/Rome', s.rise, true);
  const set = timeIn('Europe/Rome', s.set, true);
  const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  assert.ok(Math.abs(mins(rise) - (7 * 60 + 47)) <= 4, rise); // solar noon about 12:17 CET, day about 9 h
  assert.ok(Math.abs(mins(set) - (16 * 60 + 48)) <= 4, set);
  assert.equal(sunTimes({ year: 2026, month: 12, day: 21 }, 78.22, 15.65).polar, 'night'); // Longyearbyen
  assert.equal(sunTimes({ year: 2026, month: 6, day: 21 }, 78.22, 15.65).polar, 'day');
});

test('alarm next ring and reminder plan', () => {
  const now = new Date(2026, 11, 29, 10, 0); // Tuesday
  assert.equal(nextOccurrence('11:30', [], now).getTime(), new Date(2026, 11, 29, 11, 30).getTime());
  assert.equal(nextOccurrence('09:00', [], now).getTime(), new Date(2026, 11, 30, 9, 0).getTime());
  assert.equal(nextOccurrence('09:00', [5], now).getTime(), new Date(2027, 0, 1, 9, 0).getTime(), 'next Friday');
  assert.equal(repeatKind([]), 'none');
  assert.equal(repeatKind([0, 1, 2, 3, 4, 5, 6]), 'daily');
  assert.equal(repeatKind([1, 2, 3, 4, 5]), 'weekdays');
  assert.equal(repeatKind([3]), 'weekly');
  assert.equal(repeatKind([1, 3]), 'perday');
  const plan = reminderPlan({ id: 'a1', time: '07:15', days: [1, 3], on: true }, now);
  assert.equal(plan.length, 8);
  const live = plan.filter((p) => p.at);
  assert.deepEqual(live.map((p) => p.refId), ['a1-d1', 'a1-d3']);
  assert.ok(live.every((p) => p.repeat === 'weekly'));
  assert.ok(reminderPlan({ id: 'a1', time: '07:15', days: [1, 3], on: false }, now).every((p) => p.at === null));
  const daily = reminderPlan({ id: 'b', time: '06:00', days: [0, 1, 2, 3, 4, 5, 6], on: true }, now).filter((p) => p.at);
  assert.deepEqual(daily.map((p) => [p.refId, p.repeat]), [['b', 'daily']]);
  assert.equal(alarmIdOf('a1-d3'), 'a1');
  assert.equal(alarmIdOf('a1-snooze'), 'a1');
  assert.equal(daysText([1, 2, 3, 4, 5]), 'Weekdays');
  assert.equal(daysText([2]), 'Every Tuesday');
});
