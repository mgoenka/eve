import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CURRENCY_CODES, clampBudget, currencyIn, deviceCurrency, formatMoney } from './currency.ts';
import { applyIntent } from './intentForm.ts';
import { sanitizeEvening } from '../services/savedEvenings.ts';
import { refinePrompt } from '../server/refine.ts';

test('the device picks its own money: India time on an en-US phone is rupees, Americas are dollars', () => {
  assert.equal(deviceCurrency({ timeZone: 'Asia/Kolkata', languages: ['en-US'] }), 'INR');
  assert.equal(deviceCurrency({ timeZone: 'Asia/Calcutta', languages: [] }), 'INR');
  assert.equal(deviceCurrency({ timeZone: 'America/Los_Angeles', languages: ['en-US'] }), 'USD');
  assert.equal(deviceCurrency({ timeZone: 'America/Toronto', languages: ['en-CA'] }), 'CAD');
  assert.equal(deviceCurrency({ timeZone: 'Europe/London', languages: ['en-US'] }), 'GBP');
  assert.equal(deviceCurrency({ timeZone: 'Europe/Berlin', languages: ['de-DE'] }), 'EUR');
  assert.equal(deviceCurrency({ timeZone: 'UTC', languages: ['hi-IN'] }), 'INR');
  assert.equal(deviceCurrency({ timeZone: 'UTC', languages: ['en'] }), 'USD');
});

test('budgets clamp to each currency range and print with its sign and grouping', () => {
  assert.equal(clampBudget(150000, 'INR'), 150000);
  assert.equal(clampBudget(150000, 'USD'), 2000);
  assert.equal(clampBudget(5, 'USD'), 20);
  assert.equal(clampBudget('x', 'INR'), 2000);
  assert.equal(formatMoney(150000, 'INR'), '₹1,50,000');
  assert.equal(formatMoney(2400, 'USD'), '$2,400');
  assert.equal(formatMoney(350, 'AED'), 'AED 350');
  assert.equal(currencyIn('__proto__'), 'USD');
  assert.deepEqual(CURRENCY_CODES, [...CURRENCY_CODES].sort());
});

test('a budget Eve hears is read in the form currency (₹5,000 is not cut to 2,000)', () => {
  const form = { city: 'Delhi', vibe: 'family' as const, party: 4, dietary: [], budgetPerPerson: 2000, cuisinePref: '', freeText: '' };
  assert.equal(applyIntent(form, { budgetPerPerson: 5000 }, 'INR').budgetPerPerson, 5000);
  assert.equal(applyIntent(form, { budgetPerPerson: 5000 }).budgetPerPerson, 2000);
});

test('saved evenings keep their currency; older saves are dollars', () => {
  const stops = [{ name: 'A', kind: 'dinner' }];
  assert.equal(sanitizeEvening({ title: 't', city: 'Pune', vibe: 'family', budgetPerPerson: 3000, currency: 'INR', stops })?.budgetPerPerson, 3000);
  const old = sanitizeEvening({ title: 't', city: 'SF', vibe: 'family', budgetPerPerson: 3000, stops });
  assert.equal(old?.currency, 'USD');
  assert.equal(old?.budgetPerPerson, 2000);
});

test('the refine prompt quotes the budget in its money', () => {
  const p = (currency?: 'INR') => refinePrompt({ userMessage: 'cheaper', previousStops: [], vibe: 'family', city: 'Delhi', party: 4, dietary: [], budgetUSD: 8000, currency, adjust: false });
  assert.match(p('INR'), /budget ~₹8,000\./);
  assert.match(p(), /budget ~\$8,000\./);
});
