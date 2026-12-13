import { test } from 'node:test';
import assert from 'node:assert/strict';
import { previewDay, sharedEveningPreview } from './sharePreview.ts';

const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');

test('the preview gives the day and first stop time before the stops', () => {
  const p = sharedEveningPreview(enc({ city: 'Austin, TX', whenISO: '2026-12-12', stops: [{ name: 'Uchi', approxArrival: '7:30 PM' }, { name: 'Jeni’s' }] }));
  assert.deepEqual(p, { title: 'An evening in Austin', description: 'Sat, Dec 12 from 7:30 PM: Uchi · Jeni’s. Planned by Eve.' });
});

test('older links without a date or time read as before', () => {
  assert.equal(sharedEveningPreview(enc({ city: 'Austin', stops: [{ name: 'Uchi' }] }))?.description, 'Uchi. Planned by Eve.');
  assert.equal(sharedEveningPreview(enc({ city: 'Austin', whenISO: 'soon', stops: [{ name: 'Uchi', approxArrival: 'later' }] }))?.description, 'Uchi. Planned by Eve.');
});

test('no city, no stops or junk: no preview', () => {
  assert.equal(sharedEveningPreview(enc({ stops: [{ name: 'Uchi' }] })), null);
  assert.equal(sharedEveningPreview(enc({ city: 'Austin', stops: [] })), null);
  assert.equal(sharedEveningPreview('%%%'), null);
  assert.equal(sharedEveningPreview('a'.repeat(12_001)), null);
});

test('previewDay is the calendar date, whatever the server time zone', () => {
  assert.equal(previewDay('2026-01-01'), 'Thu, Jan 1');
  assert.equal(previewDay('2026-02-30'), '');
  assert.equal(previewDay(42), '');
});

test('long names are cut on whole characters, never through an emoji', () => {
  const name = 'a'.repeat(119) + '🍣 bar';
  const d = sharedEveningPreview(enc({ city: 'Austin', stops: [{ name }] }))?.description ?? '';
  assert.equal(d, `${'a'.repeat(119)}🍣. Planned by Eve.`);
  assert.ok(!d.includes('�') && !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/.test(d));
});
