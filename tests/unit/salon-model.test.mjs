// Unit tests for web/apps/salon/model.js (node --test tests/unit/salon-model.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRows, mergeMessages, parseInline, parseMessage, plainPreview, mentionAt, insertMention, filterPeople,
  typingLabel, whoList, seenBy, dayLabel,
} from '../../web/apps/salon/model.js';

const at = (min) => new Date(Date.UTC(2026, 11, 29, 10, min)).toISOString();

test('rows group by sender within five minutes and put the New line before the first unread from others', () => {
  const msgs = [
    { id: 'a', seq: 1, from: 'u1', at: at(0) },
    { id: 'b', seq: 2, from: 'u1', at: at(2) },
    { id: 'c', seq: 3, from: 'me', at: at(3) },
    { id: 'd', seq: 4, from: 'u1', at: at(4) },
    { id: 'e', seq: 5, from: 'u1', at: at(20) },
  ];
  const rows = buildRows(msgs, { newAfterSeq: 2, myId: 'me' });
  assert.deepEqual(rows.map((r) => (r.type === 'msg' ? `${r.m.id}${r.first ? '*' : ''}` : r.type)), ['day', 'a*', 'b', 'c*', 'new', 'd*', 'e*']);
  assert.equal(buildRows(msgs, { newAfterSeq: 5, myId: 'me' }).some((r) => r.type === 'new'), false);
  assert.equal(buildRows(msgs).some((r) => r.type === 'new'), false);
});

test('a reply always starts a group and a new day adds a heading', () => {
  const rows = buildRows([
    { id: 'a', seq: 1, from: 'u1', at: '2026-12-28T10:00:00' },
    { id: 'b', seq: 2, from: 'u1', at: '2026-12-28T10:01:00', replyTo: 'a' },
    { id: 'c', seq: 3, from: 'u1', at: '2026-12-29T10:01:00' },
  ]);
  assert.deepEqual(rows.map((r) => r.type + (r.first ? '*' : '')), ['day', 'msg*', 'msg*', 'day', 'msg*']);
});

test('merge keeps seq order and replaces by id', () => {
  const out = mergeMessages([{ id: 'a', seq: 1, text: 'x' }, { id: 'c', seq: 3 }], [{ id: 'b', seq: 2 }, { id: 'a', seq: 1, text: 'y' }]);
  assert.deepEqual(out.map((m) => m.id), ['a', 'b', 'c']);
  assert.equal(out[0].text, 'y');
});

test('inline marks: bold, italic, code, strike, links and mentions', () => {
  const t = parseInline('Hi **there** and *you*, see `a*b*c` at https://example.com/x). Ask @bianca. _yes_ ~~no~~');
  assert.deepEqual(t.map((x) => x.t), ['text', 'b', 'text', 'i', 'text', 'code', 'text', 'link', 'text', 'mention', 'text', 'i', 'text', 's']);
  assert.equal(t.find((x) => x.t === 'link').href, 'https://example.com/x');
  assert.equal(t.find((x) => x.t === 'code').v, 'a*b*c');
  assert.equal(t.find((x) => x.t === 'mention').name, 'bianca');
  assert.equal(t[t.length - 2].v, ' ');
});

test('no marks inside words, e-mail addresses are not mentions, only http(s) links', () => {
  assert.deepEqual(parseInline('snake_case_name and 2*3*4'), [{ t: 'text', v: 'snake_case_name and 2*3*4' }]);
  assert.deepEqual(parseInline('mail me at ana@example.com'), [{ t: 'text', v: 'mail me at ana@example.com' }]);
  assert.deepEqual(parseInline('javascript:alert(1)'), [{ t: 'text', v: 'javascript:alert(1)' }]);
  assert.equal(parseInline('(see https://en.wikipedia.org/wiki/Foo_(bar))')[1].href, 'https://en.wikipedia.org/wiki/Foo_(bar)');
});

test('blocks: fenced code, quotes and paragraphs', () => {
  const b = parseMessage('Look:\n```js\nconst a = **1**;\n```\n> quoted\nafter');
  assert.deepEqual(b.map((x) => x.t), ['p', 'pre', 'quote', 'p']);
  assert.equal(b[1].v, 'const a = **1**;');
  assert.equal(parseMessage('a ```inline``` b')[0].t, 'p');
  assert.equal(parseMessage('```one line```')[0].v, 'one line');
  // Code on the fence lines is kept; a bare word after ``` is a language name.
  assert.deepEqual(parseMessage('```const a = 1;\nconst b = 2;```'), [{ t: 'pre', v: 'const a = 1;\nconst b = 2;' }]);
  assert.deepEqual(parseMessage('```js\nlet x;\n```\nafter').map((b) => b.t), ['pre', 'p']);
  assert.equal(parseMessage('```js\nlet x;\n```')[0].v, 'let x;');
  assert.equal(parseMessage('```\nunclosed')[0].v, 'unclosed');
});

test('preview strips marks and shortens', () => {
  assert.equal(plainPreview('**Hello**   _world_'), 'Hello world');
  assert.equal(plainPreview('x'.repeat(200), 10).length, 10);
});

test('mention picker: query at the caret and insertion', () => {
  assert.deepEqual(mentionAt('hello @bi', 9), { start: 6, query: 'bi' });
  assert.deepEqual(mentionAt('@', 1), { start: 0, query: '' });
  assert.equal(mentionAt('ana@exa', 7), null);
  assert.equal(mentionAt('hello @bi there', 15), null);
  assert.deepEqual(insertMention('hi @bi!', { start: 3 }, 6, 'bianca'), { text: 'hi @bianca !', caret: 11 });
  assert.deepEqual(insertMention('hi @bi', { start: 3 }, 6, 'bianca'), { text: 'hi @bianca ', caret: 11 });
});

test('people filter ranks username prefix first and skips me', () => {
  const people = [
    { id: '1', username: 'bianca', displayName: 'Bianca Visconti' },
    { id: '2', username: 'lorenzo', displayName: 'Lorenzo Ghiberti' },
    { id: '3', username: 'vito', displayName: 'Vito Bianchi' },
  ];
  assert.deepEqual(filterPeople(people, 'bi').map((p) => p.id), ['1', '3']);
  assert.deepEqual(filterPeople(people, 'vi').map((p) => p.id), ['3', '1']);
  assert.deepEqual(filterPeople(people, '', { exclude: '2' }).map((p) => p.id), ['1', '3']);
});

test('typing and reaction labels', () => {
  assert.equal(typingLabel(['Bianca Visconti']), 'Bianca is typing…');
  assert.equal(typingLabel(['Bianca Visconti', 'Lorenzo Ghiberti']), 'Bianca and Lorenzo are typing…');
  assert.equal(typingLabel(['a', 'b', 'c']), 'Several people are typing…');
  const names = { u1: 'Bianca Visconti', u2: 'Lorenzo Ghiberti' };
  assert.equal(whoList(['u1', 'me', 'u2'], (id) => names[id], 'me'), 'You, Bianca Visconti and Lorenzo Ghiberti');
  assert.equal(whoList(['u1'], (id) => names[id], 'me'), 'Bianca Visconti');
});

test('seen by: others whose read mark reaches the message', () => {
  assert.deepEqual(seenBy({ me: 9, u1: 5, u2: 4, a: 9 }, { seq: 5, from: 'a' }, 'me'), ['u1']);
  assert.deepEqual(seenBy(null, { seq: 1 }, 'me'), []);
});

test('day labels', () => {
  const now = new Date(2026, 11, 29, 12);
  assert.equal(dayLabel(new Date(2026, 11, 29, 1), now), 'Today');
  assert.equal(dayLabel(new Date(2026, 11, 28, 23), now), 'Yesterday');
  assert.match(dayLabel(new Date(2026, 11, 20, 9), now), /20/);
});
