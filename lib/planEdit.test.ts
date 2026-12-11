import { test } from 'node:test';
import assert from 'node:assert/strict';
import { removeStop, swapStops } from './planEdit';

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

test('retime: every stop moves by the same amount, walks and lengths kept', async () => {
  const { retimeEvening } = await import('./planEdit');
  assert.deepEqual(view(retimeEvening(stops, '18:00')), ['6:00 PM Dinner +0', '7:10 PM Dessert +10', '7:50 PM Drinks +10', '9:00 PM Walk +10']);
  assert.deepEqual(view(retimeEvening(stops, '23:30')).slice(-1), ['2:30 AM Walk +10']); // past midnight wraps
  assert.equal(retimeEvening(stops, '19:30'), stops); // nothing moves: the same list
  assert.equal(retimeEvening(stops, 'soon'), stops);
});

test('Earlier: an hour before the first stop, never before 3 PM, never later than now', async () => {
  const { earlierStart } = await import('./planEdit');
  assert.equal(earlierStart('7:30 PM'), '18:30');
  assert.equal(earlierStart('3:40 PM'), '15:00');
  assert.equal(earlierStart('3:00 PM'), null);
  // An evening that already starts before 3 PM used to move later, to 3 PM.
  assert.equal(earlierStart('2:30 PM'), null);
  assert.equal(earlierStart('12:30 AM'), null);
  assert.equal(earlierStart(''), null);
});

test('swap: two stops trade places, the evening starts at the same time, each place keeps its walk', () => {
  assert.deepEqual(view(swapStops(stops, 1)), ['7:30 PM Dinner +0', '8:40 PM Drinks +10', '9:50 PM Dessert +10', '10:30 PM Walk +10']);
  assert.deepEqual(view(swapStops(stops, 0)), ['7:30 PM Dessert +0', '8:10 PM Dinner +10', '9:20 PM Drinks +10', '10:30 PM Walk +10']);
});

test('swap twice is the evening it was; the last stop has no next to swap with', () => {
  assert.deepEqual(view(swapStops(swapStops(stops, 2), 2)), view(stops));
  assert.equal(swapStops(stops, 3), stops);
  assert.equal(swapStops(stops, -1), stops);
  assert.equal(swapStops(stops, 0.5), stops);
});

test('running late: before the evening everything starts later; at a stop you stay longer; on the way the walk is longer', async () => {
  const { runLate } = await import('./planEdit');
  assert.deepEqual(view(runLate(stops, { state: 'soon', stop: 0 })), ['7:45 PM Dinner +0', '8:55 PM Dessert +10', '9:35 PM Drinks +10', '10:45 PM Walk +10']);
  const atDessert = runLate(stops, { state: 'at', stop: 1 });
  assert.deepEqual(view(atDessert), ['7:30 PM Dinner +0', '8:40 PM Dessert +10', '9:35 PM Drinks +10', '10:45 PM Walk +10']);
  assert.equal(atDessert[1]!.durationMinutes, 45);
  assert.deepEqual(view(runLate(stops, { state: 'between', next: 2 })), ['7:30 PM Dinner +0', '8:40 PM Dessert +10', '9:35 PM Drinks +25', '10:45 PM Walk +10']);
  // Twice is 30 minutes; a bad index or unreadable times change nothing.
  assert.equal(runLate(runLate(stops, { state: 'soon', stop: 0 }), { state: 'soon', stop: 0 })[0]!.approxArrival, '8:00 PM');
  assert.equal(runLate(stops, { state: 'at', stop: 9 }), stops);
  const odd = stops.map((s) => ({ ...s, approxArrival: 'later' }));
  assert.equal(runLate(odd, { state: 'soon', stop: 0 }), odd);
});
