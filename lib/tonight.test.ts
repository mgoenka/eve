import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eveningAhead, eveningNow, minutesText, upcomingFirst } from './tonight';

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

test('eveningAhead: a later day, or today until the last stop ends', () => {
  assert.equal(eveningAhead('2026-12-03', stops, at(2, 23, 0)), true);
  assert.equal(eveningAhead('2026-12-02', stops, at(2, 10, 0)), true);
  assert.equal(eveningAhead('2026-12-02', stops, at(3, 1, 0)), true); // the late bar runs to 1:15 AM
  assert.equal(eveningAhead('2026-12-02', stops, at(3, 1, 20)), false);
  assert.equal(eveningAhead('2026-12-01', stops, at(2, 18, 0)), false);
  assert.equal(eveningAhead('', stops, at(2, 18, 0)), false);
  assert.equal(eveningAhead('2026-12-02', [], at(2, 18, 0)), false);
});

test('upcomingFirst: evenings to come first, soonest first; the rest keep their order', () => {
  const e = (id: string, whenISO: string, first = '7:30 PM') => ({ id, whenISO, stops: [{ name: 'A', approxArrival: first, durationMinutes: 60 }] });
  const list = [e('past1', '2026-11-28'), e('sat', '2026-12-05'), e('past2', '2026-12-01'), e('tonightLate', '2026-12-02', '9:00 PM'), e('tonight', '2026-12-02', '6:00 PM'), e('none', '')];
  assert.deepEqual(upcomingFirst(list, at(2, 12, 0)).map((x) => x.id), ['tonight', 'tonightLate', 'sat', 'past1', 'past2', 'none']);
  assert.deepEqual(upcomingFirst([e('a', '2026-11-01'), e('b', '2026-11-02')], at(2, 12, 0)).map((x) => x.id), ['a', 'b']);
});
