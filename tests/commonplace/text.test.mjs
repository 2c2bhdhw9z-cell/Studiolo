// Unit tests for Commonplace's plain-text helpers: node --test tests/commonplace/
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  tagsOf,
  wikiTargets,
  counts,
  outline,
  toggleTask,
  renameLinks,
  excerpt,
  snippet,
  listContinuation,
  withoutCode,
} from '../../web/apps/commonplace/text.js';

test('tags: words after # outside code, lower-cased, headings ignored', () => {
  const t = '# Heading\nA #Recipe and #italian-food, (#ideas)\n`#notatag`\n```\n#alsonot\n```\nC#sharp';
  assert.deepEqual(tagsOf(t).sort(), ['ideas', 'italian-food', 'recipe']);
});

test('wikilinks: targets with aliases, not inside code', () => {
  const t = 'See [[Ideas]] and [[Recipes/Torta della nonna|the tart]]. `[[Nope]]`';
  assert.deepEqual(wikiTargets(t), ['Ideas', 'Recipes/Torta della nonna']);
});

test('counts: words and links (wikilinks + markdown links, not images)', () => {
  const c = counts('Two words [[Ideas]] [site](https://example.com) ![pic](/a.png)');
  assert.equal(c.links, 2);
  assert.equal(c.words, 5); // Two, words, Ideas, site, pic: URLs are not words
});

test('outline: headings with offsets, skipping fenced code', () => {
  const t = '# One\ntext\n```\n# not\n```\n## Two ##';
  const o = outline(t);
  assert.deepEqual(o.map((h) => [h.level, h.text]), [[1, 'One'], [2, 'Two']]);
  assert.equal(t.slice(o[1].offset, o[1].offset + 6), '## Two');
});

test('toggleTask: ticks the n-th checklist item, skipping code blocks', () => {
  const t = '- [ ] a\n```\n- [ ] code\n```\n> - [x] quoted\n1. [ ] numbered';
  assert.equal(toggleTask(t, 0), t.replace('- [ ] a', '- [x] a'));
  assert.equal(toggleTask(t, 1), t.replace('> - [x] quoted', '> - [ ] quoted'));
  assert.equal(toggleTask(t, 2), t.replace('1. [ ] numbered', '1. [x] numbered'));
  assert.equal(toggleTask(t, 3), t);
});

test('renameLinks: keeps aliases and folders, leaves other links alone', () => {
  const t = '[[Ideas]] [[ideas|my ideas]] [[Notes/Ideas]] [[Other]]';
  const out = renameLinks(t, (x) => x.toLowerCase().endsWith('ideas'), 'Plans');
  assert.equal(out, '[[Plans]] [[Plans|my ideas]] [[Notes/Plans]] [[Other]]');
});

test('excerpt: plain text without markers, headings or code', () => {
  assert.equal(excerpt('# Title\n- [ ] first\n- second\n> quote **bold**\n```\ncode\n```'), 'first second quote bold');
});

test('snippet: text around the first match', () => {
  const s = snippet('a '.repeat(60) + 'needle here', ['needle']);
  assert.ok(s.includes('needle here'));
  assert.ok(s.startsWith('…'));
});

test('listContinuation: bullets, numbers, tasks, and ending a list', () => {
  assert.deepEqual(listContinuation('- item'), { end: false, insert: '\n- ' });
  assert.deepEqual(listContinuation('  9. item'), { end: false, insert: '\n  10. ' });
  assert.deepEqual(listContinuation('- [x] done'), { end: false, insert: '\n- [ ] ' });
  assert.equal(listContinuation('- ').end, true);
  assert.equal(listContinuation('plain'), null);
});

test('withoutCode keeps line count so offsets stay meaningful', () => {
  const t = 'a\n```\nb\n```\nc `d` e';
  assert.equal(withoutCode(t).split('\n').length, t.split('\n').length);
  assert.equal(withoutCode(t).split('\n')[4], 'c  e');
});
