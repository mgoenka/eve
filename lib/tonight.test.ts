import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eveningNow, minutesText } from './tonight';

const stops = [
  { name: 'Dinner', approxArrival: '7:30 PM', durationMinutes: 90 },
  { name: 'Dessert', approxArrival: '9:15 PM', durationMinutes: 30 },
  { name: 'Late bar', approxArrival: '12:15 AM', durationMinutes: 60 },
];
const at = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m);

test('before the evening: "soon" only within three hours', () => {
  assert.equal(eveningNow('2026-12-02', stops, at(2, 16, 0)), null);
  assert.deepEqual(eveningNow('2026-12-02', stops, at(2, 18, 45)), { state: 'soon', minutes: 45, stop: 0 });
});

test('at a stop, between stops, after midnight, and after the end', () => {
  assert.deepEqual(eveningNow('2026-12-02', stops, at(2, 20, 0)), { state: 'at', stop: 0, next: 1 });
  assert.deepEqual(eveningNow('2026-12-02', stops, at(2, 21, 5)), { state: 'between', next: 1, minutes: 10 });
  assert.deepEqual(eveningNow('2026-12-02', stops, at(3, 0, 30)), { state: 'at', stop: 2, next: null });
  assert.equal(eveningNow('2026-12-02', stops, at(3, 1, 30)), null);
  assert.equal(eveningNow('2026-12-02', stops, at(1, 20, 0)), null);
});

test('no date or no stops: nothing to show', () => {
  assert.equal(eveningNow('', stops, at(2, 20, 0)), null);
  assert.equal(eveningNow('2026-12-02', [], at(2, 20, 0)), null);
});

test('minutesText', () => {
  assert.equal(minutesText(45), '45 min');
  assert.equal(minutesText(60), '1 h');
  assert.equal(minutesText(65), '1 h 5 min');
});
