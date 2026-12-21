import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanBrand, loadBrand, saveBrand, shouldSaveBrand } from './brandStore.ts';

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

test('a stored or synced profile with odd fields comes back as strings (no crash on .trim())', () => {
  const b = cleanBrand({ name: 42, city: null, cuisine: 'thai', voice: ['x'], signatureDishes: 'Larb', primaryColor: 'red;}' });
  assert.deepEqual(b, { name: '', city: '', cuisine: 'thai', voice: '', signatureDishes: 'Larb' });
  assert.equal(cleanBrand(null), null);
  assert.equal(cleanBrand('Tamarine'), null);
  assert.equal(cleanBrand([seed]), null);
  assert.equal(cleanBrand({ name: 7 }), null);
  assert.equal(cleanBrand({ ...seed, name: 'x'.repeat(500) })!.name.length, 120);
  assert.equal(cleanBrand({ ...seed, primaryColor: '#f5c542' })!.primaryColor, '#f5c542');
});

test('the shop profile is stored apart from the restaurant profile', () => {
  const mem = new Map<string, string>();
  const prev = (globalThis as any).localStorage;
  (globalThis as any).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
  try {
    saveBrand({ name: 'Sattvik', city: 'Sunnyvale, CA', cuisine: 'Indian', voice: '', signatureDishes: '' });
    saveBrand({ name: 'Dhanuka Silks', city: 'Varanasi, UP', cuisine: 'Banarasi silk sarees', voice: '', signatureDishes: '' }, 'shop');
    assert.equal(loadBrand()?.name, 'Sattvik');
    assert.equal(loadBrand('shop')?.name, 'Dhanuka Silks');
    assert.deepEqual([...mem.keys()].sort(), ['eve.restaurantBrand', 'eve.shopBrand']);
  } finally {
    (globalThis as any).localStorage = prev;
  }
});
