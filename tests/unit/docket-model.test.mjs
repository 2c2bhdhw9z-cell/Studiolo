// Unit tests for Docket's date and view helpers: node --test tests/unit/docket-model.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextDue, lateness, inView, dueKey, reminderAt, nextOccurrence, SORTS } from '../../web/apps/docket/model.js';

const NOW = new Date(2026, 11, 29, 10, 0, 0); // Tuesday 29 December 2026, 10:00 local

test('next due date of repeating tasks is after today', () => {
  assert.equal(nextDue('2026-12-29', 'daily', NOW), '2026-12-30');
  assert.equal(nextDue('2026-12-20', 'daily', NOW), '2026-12-30', 'an overdue daily task jumps past today');
  assert.equal(nextDue('2026-12-29', 'weekly', NOW), '2027-01-05');
  assert.equal(nextDue('2026-12-31', 'monthly', NOW), '2027-01-31');
  assert.equal(nextDue('2027-01-31', 'monthly', NOW), '2027-02-28', 'the 31st falls back to the end of a short month');
  assert.equal(nextDue('2026-12-29', 'weekdays', new Date(2027, 0, 1, 9)), '2027-01-04', 'Friday to Monday');
});

test('lateness says how late a task is', () => {
  assert.equal(lateness({ due: '2026-12-27' }, NOW), '2 days late');
  assert.equal(lateness({ due: '2026-12-28' }, NOW), '1 day late');
  assert.equal(lateness({ due: '2026-12-29', time: '09:35' }, NOW), '25 min late');
  assert.equal(lateness({ due: '2026-12-29', time: '07:00' }, NOW), '3 h late');
  assert.equal(lateness({ due: '2026-12-29' }, NOW), null, 'a date-only task due today is not late');
  assert.equal(lateness({ due: '2026-12-27', done: true }, NOW), null);
});

test('views', () => {
  const t = (f) => ({ title: 'x', tags: [], ...f });
  assert.equal(inView(t({ listId: null }), { kind: 'inbox' }, NOW), true);
  assert.equal(inView(t({ listId: 'a' }), { kind: 'inbox' }, NOW), false);
  assert.equal(inView(t({ due: '2026-12-28' }), { kind: 'today' }, NOW), true, 'Today includes overdue');
  assert.equal(inView(t({ due: '2027-01-04' }), { kind: 'upcoming' }, NOW), true);
  assert.equal(inView(t({ due: '2027-01-05' }), { kind: 'upcoming' }, NOW), false, 'Upcoming is 7 days');
  assert.equal(inView(t({ due: '2026-12-28' }), { kind: 'overdue' }, NOW), true);
  assert.equal(inView(t({ done: true }), { kind: 'completed' }, NOW), true);
  assert.equal(inView(t({ done: true, listId: 'a' }), { kind: 'list', id: 'a' }, NOW), false);
  assert.equal(inView(t({ tags: ['home'] }), { kind: 'tag', id: 'home' }, NOW), true);
});

test('seeded ISO due dates read as local dates', () => {
  const noon = new Date(2026, 11, 30, 12, 0).toISOString();
  assert.equal(dueKey({ due: noon }), '2026-12-30');
  assert.equal(dueKey({ due: '2026-12-30' }), '2026-12-30');
  assert.equal(dueKey({ due: null }), null);
});

test('reminder time and next occurrence', () => {
  const at = reminderAt({ due: '2026-12-30', time: '09:00', remind: 15 });
  assert.equal(at.getHours(), 8);
  assert.equal(at.getMinutes(), 45);
  assert.equal(reminderAt({ due: '2026-12-30', remind: 0 }).getHours(), 9, 'no time means 09:00');
  assert.equal(reminderAt({ due: '2026-12-30', time: '09:00', remind: null }), null);
  assert.equal(reminderAt({ due: '2026-12-30', time: '09:00', remind: 0, done: true }), null);
  const next = nextOccurrence({ id: 'a', rev: 3, title: 'Rent', due: '2026-12-29', repeat: 'monthly', done: true, doneAt: 'x', subtasks: [{ id: 's', title: 'a', done: true }] }, NOW);
  assert.equal(next.id, undefined);
  assert.equal(next.due, '2027-01-29');
  assert.equal(next.done, false);
  assert.equal(next.subtasks[0].done, false);
});

test('sorts', () => {
  const xs = [{ title: 'b', priority: 1, due: '2027-01-02', order: 2 }, { title: 'a', priority: 3, due: null, order: 3 }, { title: 'c', priority: 0, due: '2027-01-01', order: 1 }];
  assert.deepEqual(xs.slice().sort(SORTS.manual).map((x) => x.title), ['c', 'b', 'a']);
  assert.deepEqual(xs.slice().sort(SORTS.due).map((x) => x.title), ['c', 'b', 'a']);
  assert.deepEqual(xs.slice().sort(SORTS.priority).map((x) => x.title), ['a', 'b', 'c']);
  assert.deepEqual(xs.slice().sort(SORTS.title).map((x) => x.title), ['a', 'b', 'c']);
});
