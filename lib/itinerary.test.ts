import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eveningEnds, itineraryText, shareWhen, walkingDirectionsUrl } from './itinerary.ts';

test('the shared message lists each stop with its time', () => {
  const text = itineraryText({
    title: 'Candlelight in the Mission',
    city: 'San Francisco, CA',
    when: 'Tonight',
    stops: [
      { name: 'Foreign Cinema', kind: 'dinner', approxArrival: '7:30 PM' },
      { name: 'Bi-Rite Creamery', kind: 'dessert', approxArrival: '8:40 PM' },
      { name: '', kind: 'walk' },
    ],
  });
  assert.equal(text, 'Candlelight in the Mission\nSan Francisco, CA · Tonight\n7:30 PM  Foreign Cinema (dinner)\n8:40 PM  Bi-Rite Creamery (dessert)\nPlanned by Eve');
});

test('long or odd input stays short and on one line per stop', () => {
  const text = itineraryText({ title: 'x\n'.repeat(200), stops: Array.from({ length: 9 }, (_, n) => ({ name: `Stop ${n}\nline`, kind: 'nope' })) });
  const lines = text.split('\n');
  assert.equal(lines.length, 1 + 6 + 1);
  assert.ok(lines.every((l) => l.length <= 90));
  assert.equal(lines[1], 'Stop 0 line');
});

test('a shared evening carries its calendar date, so a later reader knows which night', () => {
  assert.equal(shareWhen('2026-12-01', 'Tonight', 'en-US'), 'Tonight, Tue, Dec 1');
  assert.equal(shareWhen('2026-12-02', 'Tomorrow', 'en-US'), 'Tomorrow, Wed, Dec 2');
  assert.equal(shareWhen('2026-12-05', 'Sat, Dec 5', 'en-US'), 'Sat, Dec 5');
  assert.equal(shareWhen('bad', 'Tonight', 'en-US'), 'Tonight');
  // A DST night or a far-west time zone never shifts the day (local date, not UTC).
  assert.equal(shareWhen('2026-03-08', 'Sun, Mar 8', 'en-US'), 'Sun, Mar 8');
});

test('the evening says when it ends, past midnight too', () => {
  assert.equal(eveningEnds([{ approxArrival: '7:30 PM', durationMinutes: 90 }, { approxArrival: '9:10 PM', durationMinutes: 120 }]), '11:10 PM');
  assert.equal(eveningEnds([{ approxArrival: '11:00 PM', durationMinutes: 60 }, { approxArrival: '12:10 AM', durationMinutes: 50 }]), '1:00 AM');
  assert.equal(eveningEnds([{ approxArrival: 'soon' }]), '');
  assert.equal(eveningEnds([]), '');
  const text = itineraryText({ title: 'Night', city: 'Austin, TX', when: 'Tonight', endsAt: '11:10 PM', stops: [{ name: 'Suerte', approxArrival: '7:30 PM' }] });
  assert.equal(text.split('\n')[1], 'Austin, TX · Tonight · until 11:10 PM');
});

test('walking directions go from the stop before to this one', () => {
  const url = new URL(walkingDirectionsUrl('Bi-Rite Creamery', 'San Francisco, CA', 'Foreign Cinema'));
  assert.equal(url.origin + url.pathname, 'https://www.google.com/maps/dir/');
  assert.equal(url.searchParams.get('destination'), 'Bi-Rite Creamery San Francisco, CA');
  assert.equal(url.searchParams.get('origin'), 'Foreign Cinema San Francisco, CA');
  assert.equal(url.searchParams.get('travelmode'), 'walking');
  assert.equal(new URL(walkingDirectionsUrl('Suerte & Co', 'Austin')).searchParams.get('origin'), null);
});
