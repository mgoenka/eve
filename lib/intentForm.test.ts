import test from 'node:test';
import assert from 'node:assert/strict';
import { applyIntent, type IntentForm } from './intentForm';

const form: IntentForm = {
  city: 'Santa Clara, CA',
  vibe: 'date_night',
  party: 2,
  dietary: ['vegetarian'],
  budgetPerPerson: 100,
  cuisinePref: '',
  freeText: '',
};

test('a heard budget and cuisine reach the plan, not only the form', () => {
  const next = applyIntent(form, { location: 'Austin, TX', budgetPerPerson: 45, cuisinePref: 'Thai', party: 4, vibe: 'friends' });
  assert.equal(next.city, 'Austin, TX');
  assert.equal(next.budgetPerPerson, 45);
  assert.equal(next.cuisinePref, 'Thai');
  assert.equal(next.party, 4);
  assert.equal(next.vibe, 'friends');
});

test('fields not heard keep the form; diets are added, unknown ones and vibes dropped', () => {
  const next = applyIntent(form, { location: null, vibe: 'rave', dietary: ['vegan', 'paleo'], budgetPerPerson: null, cuisinePref: '  ', freeText: null });
  assert.deepEqual(next.dietary, ['vegetarian', 'vegan']);
  assert.equal(next.vibe, 'date_night');
  assert.equal(next.city, 'Santa Clara, CA');
  assert.equal(next.budgetPerPerson, 100);
  assert.equal(next.cuisinePref, '');
});

test('numbers stay inside the form limits', () => {
  assert.equal(applyIntent(form, { budgetPerPerson: 5 }).budgetPerPerson, 20);
  assert.equal(applyIntent(form, { budgetPerPerson: 99999 }).budgetPerPerson, 2000);
  assert.equal(applyIntent(form, { party: 50 }).party, 20);
  assert.equal(applyIntent(form, { party: 0 }).party, 2);
  assert.deepEqual(applyIntent(form, null), form);
});
