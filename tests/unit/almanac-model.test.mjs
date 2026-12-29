// Almanac model: default times, repeating events, reminders and .ics. Run: node --test tests/unit/almanac-model.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toKey, fromKey, defaultStart, occurrences, nextReminder, normEvent, toICS, parseICS, monthWeeks, startOfWeek, layoutDay, serverRepeat,
} from '../../web/apps/almanac/model.js';

const at = (y, m, d, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi);

test('default start: today is the next full hour after now, another day is 09:00', () => {
  const now = at(2026, 12, 29, 21, 30);
  const s = defaultStart('2026-12-29', now);
  assert.equal(s.getHours(), 22);
  assert.equal(s.getMinutes(), 0);
  assert.ok(s > now);
  const late = defaultStart('2026-12-29', at(2026, 12, 29, 23, 40));
  assert.equal(toKey(late), '2026-12-30');
  assert.equal(late.getHours(), 0);
  const other = defaultStart('2026-12-31', now);
  assert.equal(toKey(other), '2026-12-31');
  assert.equal(other.getHours(), 9);
  const exact = defaultStart('2026-12-29', at(2026, 12, 29, 21, 0));
  assert.equal(exact.getHours(), 22, 'at 21:00 sharp the next full hour is 22:00');
});

test('weekly event shows on every week inside the range, keeping its time', () => {
  const ev = { id: 'w', title: 'Class', allDay: false, start: at(2026, 12, 1, 18).toISOString(), end: at(2026, 12, 1, 20).toISOString(), repeat: 'weekly' };
  const occ = occurrences(ev, at(2026, 12, 1), at(2027, 1, 1));
  assert.deepEqual(occ.map((o) => o.key), ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29']);
  assert.ok(occ.every((o) => o.start.getHours() === 18 && o.end.getHours() === 20));
  const until = occurrences({ ...ev, until: '2026-12-15' }, at(2026, 12, 1), at(2027, 1, 1));
  assert.equal(until.length, 3);
});

test('weekdays skip the weekend; monthly on the 31st uses the last day; yearly all-day', () => {
  const wd = { id: 'd', allDay: false, start: at(2026, 12, 25, 7, 30).toISOString(), end: at(2026, 12, 25, 8).toISOString(), repeat: 'weekdays' };
  const keys = occurrences(wd, at(2026, 12, 25), at(2027, 1, 2)).map((o) => o.key);
  assert.deepEqual(keys, ['2026-12-25', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01']);
  const mo = { id: 'm', allDay: false, start: at(2027, 1, 31, 10).toISOString(), end: at(2027, 1, 31, 11).toISOString(), repeat: 'monthly' };
  assert.deepEqual(occurrences(mo, at(2027, 1, 1), at(2027, 5, 1)).map((o) => o.key), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  const luke = { id: 'l', allDay: true, start: '2026-10-18', end: '2026-10-18', repeat: 'yearly' };
  const o = occurrences(luke, at(2027, 1, 1), at(2028, 1, 1));
  assert.deepEqual(o.map((x) => x.key), ['2027-10-18']);
});

test('multi-day all-day events overlap every day they cover; seeded ISO dates become local dates', () => {
  const fair = normEvent({ id: 'f', allDay: true, start: at(2027, 1, 1, 12).toISOString(), end: at(2027, 1, 2, 12).toISOString() });
  assert.equal(fair.start, '2027-01-01');
  assert.equal(fair.end, '2027-01-02');
  assert.equal(occurrences(fair, at(2027, 1, 2), at(2027, 1, 3)).length, 1);
  assert.equal(occurrences(fair, at(2027, 1, 3), at(2027, 1, 4)).length, 0);
});

test('next reminder: the first occurrence whose reminder time is still ahead', () => {
  const ev = { id: 'r', allDay: false, start: at(2026, 12, 1, 18).toISOString(), end: at(2026, 12, 1, 19).toISOString(), repeat: 'weekly', reminder: 30 };
  const nx = nextReminder(ev, at(2026, 12, 29, 17, 45));
  assert.equal(nx.occ.key, '2027-01-05', 'the 29 Dec reminder (17:30) has passed');
  assert.equal(nx.at.getHours(), 17);
  assert.equal(nx.at.getMinutes(), 30);
  assert.equal(nextReminder({ ...ev, reminder: null }), null);
  assert.equal(nextReminder({ ...ev, repeat: 'none' }, at(2026, 12, 29)), null);
});

test('.ics export and import round trip', () => {
  const evs = [
    { id: 'a', title: 'Sitting, with notes; and a backslash \\', allDay: false, start: at(2027, 1, 8, 19).toISOString(), end: at(2027, 1, 8, 21).toISOString(), location: 'Oratorio', notes: 'Line one\nLine two', repeat: 'weekly', until: '2027-02-05', reminder: 15 },
    { id: 'b', title: 'Festival', allDay: true, start: '2027-01-22', end: '2027-01-23', repeat: 'none', reminder: null },
  ];
  const text = toICS({ name: 'Concerts' }, evs);
  assert.match(text, /BEGIN:VCALENDAR/);
  assert.match(text, /DTEND;VALUE=DATE:20270124/);
  const back = parseICS(text);
  assert.equal(back.length, 2);
  assert.equal(back[0].title, evs[0].title);
  assert.equal(back[0].notes, 'Line one\nLine two');
  assert.equal(back[0].start, evs[0].start);
  assert.equal(back[0].repeat, 'weekly');
  assert.equal(back[0].until, '2027-02-05');
  assert.equal(back[0].reminder, 15);
  assert.deepEqual([back[1].allDay, back[1].start, back[1].end], [true, '2027-01-22', '2027-01-23']);
});

test('month weeks follow the week start; overlapping events sit side by side', () => {
  const mon = monthWeeks(at(2026, 12, 1), 1);
  assert.equal(toKey(mon[0][0]), '2026-11-30');
  const sun = monthWeeks(at(2026, 12, 1), 0);
  assert.equal(toKey(sun[0][0]), '2026-11-29');
  assert.equal(toKey(startOfWeek(at(2026, 12, 29), 6)), '2026-12-26');
  const laid = layoutDay([{ top: 600, bottom: 660 }, { top: 630, bottom: 700 }, { top: 720, bottom: 780 }]);
  assert.deepEqual(laid.map((x) => [x.col, x.cols]), [[0, 2], [1, 2], [0, 1]]);
  assert.equal(toKey(fromKey('2027-03-28')), '2027-03-28');
});

test('server repeat only when the server keeps the same day; .ics keeps a typed backslash-n', () => {
  const now = at(2027, 2, 1, 8);
  const mar1 = { id: 'm1', allDay: true, start: '2027-03-01', end: '2027-03-01', repeat: 'monthly', reminder: 1440 };
  assert.equal(serverRepeat(mar1, nextReminder(mar1, now)), 'none', 'a reminder the day before a monthly event is sent one at a time');
  const same = { ...mar1, reminder: 0 };
  assert.equal(serverRepeat(same, nextReminder(same, now)), 'monthly');
  const the31st = { id: 'm31', allDay: false, start: at(2027, 1, 31, 10).toISOString(), end: at(2027, 1, 31, 11).toISOString(), repeat: 'monthly', reminder: 0 };
  assert.equal(serverRepeat(the31st, nextReminder(the31st, now)), 'none');
  const weekly = { id: 'w', allDay: false, start: at(2027, 1, 4, 9).toISOString(), end: at(2027, 1, 4, 10).toISOString(), repeat: 'weekly', reminder: 1440 };
  assert.equal(serverRepeat(weekly, nextReminder(weekly, now)), 'weekly');
  assert.equal(serverRepeat({ ...weekly, until: '2027-03-01' }, nextReminder(weekly, now)), 'none');
  const notes = 'Files in C:\\new folder';
  const back = parseICS(toICS({ name: 'X' }, [{ id: 'n', title: 'T', allDay: true, start: '2027-01-01', end: '2027-01-01', notes }]));
  assert.equal(back[0].notes, notes);
});
