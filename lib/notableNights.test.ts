import test from 'node:test';
import assert from 'node:assert/strict';
import { notableNight, notableNightPromptLine } from './notableNights';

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

test('notableNight: Diwali and Holi by their per-year dates, and no guess for a year with no entry', () => {
  for (const iso of ['2025-10-20', '2026-11-08', '2027-10-29', '2028-10-17', '2029-11-05', '2030-10-26']) {
    assert.equal(notableNight(iso)?.name, 'Diwali', iso);
  }
  for (const iso of ['2026-03-04', '2027-03-22', '2028-03-11', '2029-03-01', '2030-03-20']) {
    assert.equal(notableNight(iso)?.name, 'Holi', iso);
  }
  // Another year's date is a plain day, and so is a year with no entry.
  assert.equal(notableNight('2027-11-08'), null);
  assert.equal(notableNight('2026-10-29'), null);
  assert.equal(notableNight('2025-03-14'), null);
  assert.equal(notableNight('2031-11-14'), null);
  // Fixed-date nights still win their day.
  assert.equal(notableNight('2029-10-31')?.name, 'Halloween');
});

test('notableNight: Diwali and Holi names carry no country label', () => {
  for (const iso of ['2026-11-08', '2027-03-22']) {
    const night = notableNight(iso)!;
    assert.doesNotMatch(`${night.name} ${night.note}`, /India/i);
  }
});

test('notableNightPromptLine: the planner is told to plan around Diwali and Holi, and nothing on a plain day', () => {
  const diwali = notableNightPromptLine('2026-11-08');
  assert.match(diwali, /^\nIt is Diwali\. /);
  assert.match(diwali, /book ahead/);
  assert.match(diwali, /fireworks/);
  const holi = notableNightPromptLine('2027-03-22');
  assert.match(holi, /^\nIt is Holi\. /);
  assert.match(holi, /colours/);
  assert.match(notableNightPromptLine('2026-12-31'), /^\nIt is New Year's Eve\. .*midnight/);
  assert.equal(notableNightPromptLine('2026-12-30'), '');
  assert.equal(notableNightPromptLine(''), '');
});
