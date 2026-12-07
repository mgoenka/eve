import { test } from 'node:test';
import assert from 'node:assert/strict';
import { capAtSentence } from './text.ts';

test('short text is unchanged (trimmed)', () => {
  assert.equal(capAtSentence('  Tonight is yours.  ', 1500), 'Tonight is yours.');
});

test('long narration ends on a whole sentence within the voice limit', () => {
  const s = 'First we dine by candlelight. '.repeat(80);
  const out = capAtSentence(s, 1500);
  assert.ok(out.length <= 1500);
  assert.ok(out.endsWith('candlelight.'));
});

test('one endless sentence is cut at a word, with an ellipsis', () => {
  const out = capAtSentence('word '.repeat(400), 100);
  assert.ok(out.length <= 101);
  assert.ok(out.endsWith('word…'));
});
