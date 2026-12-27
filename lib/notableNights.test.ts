import test from 'node:test';
import assert from 'node:assert/strict';
import { notableNight } from './notableNights';

test('notableNight: New Year in any year, other notable nights, plain days and bad input', () => {
  assert.equal(notableNight('2026-12-31')?.name, "New Year's Eve");
  assert.equal(notableNight('2027-12-31')?.name, "New Year's Eve");
  assert.equal(notableNight('2027-01-01')?.name, "New Year's Day");
  assert.match(notableNight('2026-12-31')!.note, /midnight/);
  assert.equal(notableNight('2027-02-14')?.name, "Valentine's Day");
  assert.equal(notableNight('2026-12-24')?.name, 'Christmas Eve');
  assert.equal(notableNight('2026-12-30'), null);
  assert.equal(notableNight('2027-01-02'), null);
  assert.equal(notableNight(''), null);
  assert.equal(notableNight('12-31'), null);
});
