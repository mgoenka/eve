import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settledNumber, typedNumber } from './numberField';

test('while typing: empty or out of range keeps the old value (the field could not be cleared: 2 → "14")', () => {
  assert.equal(typedNumber('', 1, 20), null);
  assert.equal(typedNumber('4', 1, 20), 4);
  assert.equal(typedNumber('35', 1, 20), null);
  assert.equal(typedNumber('-5', 20, 2000), null);
  assert.equal(typedNumber('8', 20, 2000), null); // on the way to 80
  assert.equal(typedNumber('80', 20, 2000), 80);
});

test('leaving the field clamps into range, and an empty field keeps the value', () => {
  assert.equal(settledNumber('35', 2, 1, 20), 20);
  assert.equal(settledNumber('0', 2, 1, 20), 1);
  assert.equal(settledNumber('-5', 100, 20, 2000), 20);
  assert.equal(settledNumber('', 4, 1, 20), 4);
  assert.equal(settledNumber('8', 100, 20, 2000), 20);
  assert.equal(settledNumber('12.6', 2, 1, 20), 13);
  assert.equal(settledNumber('e', 2, 1, 20), 2);
});
