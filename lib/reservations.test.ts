import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookingSlot, openTableUrl } from './reservations';

const stops = [
  { approxArrival: '7:30 PM', durationMinutes: 90 },
  { approxArrival: '9:15 PM', durationMinutes: 45 },
  { approxArrival: '12:10 AM', durationMinutes: 60 },
];

test('each stop is booked for its own arrival, after midnight on the next day', () => {
  assert.deepEqual(bookingSlot('2026-12-31', '19:30', stops, 0), { whenISO: '2026-12-31', startTime: '19:30' });
  assert.deepEqual(bookingSlot('2026-12-31', '19:30', stops, 1), { whenISO: '2026-12-31', startTime: '21:15' });
  assert.deepEqual(bookingSlot('2026-12-31', '19:30', stops, 2), { whenISO: '2027-01-01', startTime: '00:10' });
  const url = decodeURIComponent(openTableUrl({ restaurantName: 'Gelato', city: 'Austin', party: 3, ...bookingSlot('2026-12-31', '19:30', stops, 1) }));
  assert.match(url, /dateTime=2026-12-31T21:15&covers=3/);
});

test('no stop or no date: the evening date and start time', () => {
  assert.deepEqual(bookingSlot('2026-12-31', '18:00', stops, 9), { whenISO: '2026-12-31', startTime: '18:00' });
  assert.deepEqual(bookingSlot('', '18:00', stops, 1), { whenISO: '', startTime: '18:00' });
  assert.deepEqual(bookingSlot('2026-12-31', '19:30', stops, -1), { whenISO: '2026-12-31', startTime: '19:30' });
});

test('a missing date books today on the device calendar (not the UTC date)', () => {
  const url = decodeURIComponent(openTableUrl({ restaurantName: 'X', city: 'Y' }));
  const d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  assert.match(url, new RegExp(`dateTime=${today}T19:30`));
});
