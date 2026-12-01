import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldSaveBrand } from './brandStore.ts';

const seed = { name: 'Sattvik', city: 'Sunnyvale, CA', cuisine: 'indian' as const, voice: 'Warm', signatureDishes: 'Paneer' };

test('opening the restaurant page on a fresh device writes nothing (the demo brand is not a profile)', () => {
  assert.equal(shouldSaveBrand({ ...seed }, null, seed), false);
});

test('an edit is saved; what is already stored (a sync just filled the fields) is not written back', () => {
  assert.equal(shouldSaveBrand({ ...seed, name: 'Tamarine' }, null, seed), true);
  const synced = { ...seed, name: 'Tamarine', city: 'Palo Alto, CA' };
  assert.equal(shouldSaveBrand({ ...synced }, synced, seed), false);
  assert.equal(shouldSaveBrand({ ...synced, voice: 'Bold' }, synced, seed), true);
});
