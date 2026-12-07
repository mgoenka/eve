import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanSuggestion } from './suggestion.ts';

test('a well-formed suggestion passes through (capped, trimmed)', () => {
  const s = cleanSuggestion({
    mode: 'from_reviews',
    dishName: '  Lamb biryani ',
    dishDescription: 'Slow-cooked.',
    rationale: 'Diners said it was the best in town.',
    alternatives: [{ dishName: 'Paneer tikka', rationale: 'Smoky' }],
    recommendedRestaurants: [{ name: 'Elsewhere', city: 'X', dish: 'Y', why: 'Z' }],
  });
  assert.deepEqual(s, {
    mode: 'from_reviews',
    dishName: 'Lamb biryani',
    dishDescription: 'Slow-cooked.',
    rationale: 'Diners said it was the best in town.',
    alternatives: [{ dishName: 'Paneer tikka', rationale: 'Smoky' }],
    recommendedRestaurants: [],
  });
});

test('wrong types from the model never reach the page (alternatives as a string, numbers, nulls)', () => {
  const s = cleanSuggestion({ mode: 'weird', dishName: 'Tart', dishDescription: 5, rationale: null, alternatives: 'Pie, Cake', recommendedRestaurants: { a: 1 } });
  assert.ok(s);
  assert.equal(s.mode, 'from_trending');
  assert.equal(s.dishDescription, '');
  assert.equal(s.rationale, '');
  assert.deepEqual(s.alternatives, []);
  assert.deepEqual(s.recommendedRestaurants, []);
});

test('alternatives: at most 3, no blanks, no repeat of the main dish', () => {
  const s = cleanSuggestion({
    dishName: 'Tart',
    alternatives: [{ dishName: 'tart' }, null, 'x', { dishName: '' }, { dishName: 'A' }, { dishName: 'B' }, { dishName: 'C' }, { dishName: 'D' }],
  });
  assert.deepEqual(s!.alternatives.map((a) => a.dishName), ['A', 'B', 'C']);
  assert.equal(s!.alternatives[0].rationale, '');
});

test('no dish name → null (the route answers 502, nothing cached)', () => {
  assert.equal(cleanSuggestion({ mode: 'from_reviews' }), null);
  assert.equal(cleanSuggestion({ dishName: 42 }), null);
  assert.equal(cleanSuggestion([]), null);
  assert.equal(cleanSuggestion('Tart'), null);
});

test('long or multi-line model text is flattened and capped', () => {
  const s = cleanSuggestion({ dishName: 'x'.repeat(300), dishDescription: 'a\n\nb\u0007c' });
  assert.equal(s!.dishName.length, 80);
  assert.equal(s!.dishDescription, 'a b c');
});
