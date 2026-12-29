// Unit tests for Docket's quick-add parser: node --test tests/unit/docket-parse.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTask } from '../../web/apps/docket/parse.js';

// Tuesday 29 December 2026, 10:00 local time.
const NOW = new Date(2026, 11, 29, 10, 0, 0);
const p = (text, now = NOW, opts) => parseTask(text, now, opts);

test('the card example: title, date, time, priority, tag and list', () => {
  const r = p('Pay rent tomorrow 9am !high #home @Personal');
  assert.equal(r.title, 'Pay rent');
  assert.equal(r.due, '2026-12-30');
  assert.equal(r.time, '09:00');
  assert.equal(r.priority, 3);
  assert.deepEqual(r.tags, ['home']);
  assert.equal(r.list, 'Personal');
  assert.deepEqual(r.parts.map((x) => x.kind), ['date', 'time', 'priority', 'tag', 'list']);
});

test('plain text stays as it is', () => {
  const r = p('Buy milk');
  assert.equal(r.title, 'Buy milk');
  assert.equal(r.due, null);
  assert.equal(r.time, null);
  assert.equal(r.priority, 0);
  assert.deepEqual(r.parts, []);
});

test('today, tonight, tomorrow', () => {
  assert.equal(p('Call Ana today').due, '2026-12-29');
  const t = p('Watch the comet tonight');
  assert.equal(t.due, '2026-12-29');
  assert.equal(t.time, '20:00');
  assert.equal(t.title, 'Watch the comet');
  assert.equal(p('tonight at 8 dinner').time, '20:00');
  assert.equal(p('Send invoice tomorrow').due, '2026-12-30');
  assert.equal(p('Send invoice tmrw').due, '2026-12-30');
  assert.equal(p('tomorrow evening review').time, '19:00');
});

test('weekday names mean the next such day', () => {
  assert.equal(p('Gym friday').due, '2027-01-01');
  assert.equal(p('Gym on monday').due, '2027-01-04');
  assert.equal(p('Standup tuesday').due, '2027-01-05', 'today is Tuesday: "tuesday" is next week');
  assert.equal(p('Standup this tuesday').due, '2026-12-29');
  assert.equal(p('Plan next wednesday').due, '2026-12-30');
  assert.equal(p('Gym on monday').title, 'Gym');
});

test('next week, in N days, weeks and months', () => {
  assert.equal(p('Review next week').due, '2027-01-04');
  assert.equal(p('Water plants in 3 days').due, '2027-01-01');
  assert.equal(p('Water plants in 3 days').title, 'Water plants');
  assert.equal(p('Dentist in two weeks').due, '2027-01-12');
  assert.equal(p('Renew in 1 month').due, '2027-01-29');
  assert.equal(p('Renew next month').due, '2027-01-01');
  const h = p('Check oven in 2 hours');
  assert.equal(h.due, '2026-12-29');
  assert.equal(h.time, '12:00');
});

test('numeric and named dates', () => {
  assert.equal(p('Taxes 12/3').due, '2027-12-03', '3 December has passed this year');
  assert.equal(p('Taxes 1/15').due, '2027-01-15');
  assert.equal(p('Taxes 25/12').due, '2027-12-25', 'a first number above 12 is the day');
  assert.equal(p('Taxes 12/3', NOW, { dayFirst: true }).due, '2027-03-12');
  assert.equal(p('Party 3 Jan').due, '2027-01-03');
  assert.equal(p('Party Jan 3rd').due, '2027-01-03');
  assert.equal(p('Party on 31st December').due, '2026-12-31');
  assert.equal(p('Party 3 Jan 2028').due, '2028-01-03');
  assert.equal(p('Deadline 2027-02-14').due, '2027-02-14');
  assert.equal(p('Nothing on 31/2').due, null, '31 February is not a date');
  assert.equal(p('Party 3 Jan').title, 'Party');
});

test('times: 9am, 2:30pm, 14:30, at 5, noon', () => {
  assert.equal(p('Call 9am').time, '09:00');
  assert.equal(p('Call 2:30pm').time, '14:30');
  assert.equal(p('Call 12am').time, '00:00');
  assert.equal(p('Call 12pm').time, '12:00');
  assert.equal(p('Call 14:30').time, '14:30');
  assert.equal(p('Call Ana at 5').time, '17:00');
  assert.equal(p('Call Ana at 5').title, 'Call Ana');
  assert.equal(p('Breakfast at 8').time, '08:00');
  assert.equal(p('Lunch at noon').time, '12:00');
});

test('a time alone means today if still ahead, else tomorrow', () => {
  assert.equal(p('Call 11am').due, '2026-12-29');
  assert.equal(p('Call 9am').due, '2026-12-30');
});

test('priorities', () => {
  assert.equal(p('x !high').priority, 3);
  assert.equal(p('x !h').priority, 3);
  assert.equal(p('x !medium').priority, 2);
  assert.equal(p('x !2').priority, 2);
  assert.equal(p('x !low').priority, 1);
  assert.equal(p('x !!!').priority, 3);
  assert.equal(p('x !!').priority, 2);
  assert.equal(p('Wow!').priority, 0, 'an exclamation mark in a word is not a priority');
  assert.equal(p('Wow!').title, 'Wow!');
});

test('tags and lists', () => {
  const r = p('Fix #studio #Urgent @Studio leak');
  assert.deepEqual(r.tags, ['studio', 'urgent']);
  assert.equal(r.list, 'Studio');
  assert.equal(r.title, 'Fix leak');
  assert.equal(p('Mail ana@example.com').list, null, 'an e-mail address is not a list');
  assert.equal(p('Mail ana@example.com').title, 'Mail ana@example.com');
  assert.deepEqual(p('Issue #12').tags, ['12']);
});

test('repeats', () => {
  const d = p('Stretch every day 7:30');
  assert.equal(d.repeat, 'daily');
  assert.equal(d.due, '2026-12-29');
  assert.equal(d.time, '07:30');
  assert.equal(d.title, 'Stretch');
  assert.equal(p('Report weekly').repeat, 'weekly');
  assert.equal(p('Standup every weekday').repeat, 'weekdays');
  const m = p('Bins every monday');
  assert.equal(m.repeat, 'weekly');
  assert.equal(m.due, '2027-01-04');
  assert.equal(p('Rent monthly 1/1').due, '2027-01-01');
});

test('words that only look like dates are left alone', () => {
  assert.equal(p('Read the monthly report').repeat, 'monthly'); // documented: "monthly" is a repeat word
  assert.equal(p('Price 1.50 eur').time, null);
  assert.equal(p('Monitor fries').due, null);
  assert.equal(p('Buy 2 apples').title, 'Buy 2 apples');
});

test('dates use local calendar days across month and year ends', () => {
  const lastDay = new Date(2027, 0, 31, 23, 0);
  assert.equal(p('x tomorrow', lastDay).due, '2027-02-01');
  assert.equal(p('x in 1 month', lastDay).due, '2027-02-28');
});

test('only the first date and time are used; others stay in the title', () => {
  const r = p('Move meeting from friday to monday');
  assert.equal(r.due, '2027-01-01');
  assert.match(r.title, /monday/);
});
