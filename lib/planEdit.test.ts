import { test } from 'node:test';
import assert from 'node:assert/strict';
import { removeStop } from './planEdit';

const stops = [
  { name: 'Dinner', approxArrival: '7:30 PM', durationMinutes: 60, walkMinutesFromPrev: 0 },
  { name: 'Dessert', approxArrival: '8:40 PM', durationMinutes: 30, walkMinutesFromPrev: 10 },
  { name: 'Drinks', approxArrival: '9:20 PM', durationMinutes: 60, walkMinutesFromPrev: 10 },
  { name: 'Walk', approxArrival: '10:30 PM', durationMinutes: 30, walkMinutesFromPrev: 10 },
];
const view = (l: typeof stops) => l.map((s) => `${s.approxArrival} ${s.name} +${s.walkMinutesFromPrev}`);

test('a middle stop: the stops before keep their times, the next walks both legs, later ones move up', () => {
  assert.deepEqual(view(removeStop(stops, 1)), ['7:30 PM Dinner +0', '8:50 PM Drinks +20', '10:00 PM Walk +10']);
});

test('the first stop: the next one keeps its own time', () => {
  assert.deepEqual(view(removeStop(stops, 0)), ['8:40 PM Dessert +0', '9:20 PM Drinks +10', '10:30 PM Walk +10']);
});

test('the last stop: nothing else moves', () => {
  assert.deepEqual(view(removeStop(stops, 3)), ['7:30 PM Dinner +0', '8:40 PM Dessert +10', '9:20 PM Drinks +10']);
});

test('never below two stops, and a bad index changes nothing', () => {
  const two = stops.slice(0, 2);
  assert.equal(removeStop(two, 0), two);
  assert.equal(removeStop(stops, 4), stops);
  assert.equal(removeStop(stops, -1), stops);
  assert.equal(removeStop(stops, 1.5), stops);
  assert.equal(stops.length, 4); // the input list is untouched
});
