import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FAILED_ID_MS, actionKey, createActionIds } from './actionIds';

const REQUEST_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

function ids() {
  let n = 0;
  let t = 1_000_000;
  const a = createActionIds(() => `rid${String(++n).padStart(8, '0')}`, () => t);
  return { a, advance: (ms: number) => (t += ms) };
}

test('a new action gets a new id each time', () => {
  const { a } = ids();
  const k = actionKey('/api/plan-experience/skeleton', { city: 'Austin' });
  const first = a.start(k);
  a.finish(k, first, 'ok');
  assert.notEqual(a.start(k), first);
  assert.match(first, REQUEST_ID_RE);
});

test("the user's Try again after a failure reuses the failed id (charged once on the server)", () => {
  const { a, advance } = ids();
  const k = actionKey('/api/plan-experience/skeleton', { city: 'Austin', vibe: 'romantic' });
  const id = a.start(k);
  a.finish(k, id, 'failed');
  advance(30_000);
  assert.equal(a.start(k), id);
});

test('a different request never borrows a failed id', () => {
  const { a } = ids();
  const k1 = actionKey('/api/plan-experience/skeleton', { city: 'Austin' });
  const k2 = actionKey('/api/plan-experience/skeleton', { city: 'Boston' });
  const id = a.start(k1);
  a.finish(k1, id, 'failed');
  assert.notEqual(a.start(k2), id);
  assert.notEqual(actionKey('/api/eve-refine', { city: 'Austin' }), k1);
});

test('a failed id expires before the server forgets it (3 min)', () => {
  const { a, advance } = ids();
  assert.ok(FAILED_ID_MS < 180_000);
  const k = actionKey('/api/suggest-special', { restaurantName: 'Oyster' });
  const id = a.start(k);
  a.finish(k, id, 'failed');
  advance(FAILED_ID_MS + 1);
  assert.notEqual(a.start(k), id);
});

test('success after a reused id clears it', () => {
  const { a } = ids();
  const k = actionKey('/api/eve-refine', { message: 'later' });
  const id = a.start(k);
  a.finish(k, id, 'failed');
  assert.equal(a.start(k), id);
  a.finish(k, id, 'ok');
  assert.notEqual(a.start(k), id);
});

test('the key does not contain the request text', () => {
  const k = actionKey('/api/eve-refine', { message: 'my secret anniversary plan' });
  assert.ok(!k.includes('secret'));
  assert.match(k, /^\d+:[0-9a-z]+$/);
});

test('a double tap while the first is still running sends the same id (one charge on the server)', () => {
  const { a } = ids();
  const k = actionKey('/api/plan-experience/skeleton', { city: 'Austin' });
  const first = a.start(k);
  const second = a.start(k);
  assert.equal(second, first);
  a.finish(k, first, 'ok');
  a.finish(k, second, 'ok');
  assert.notEqual(a.start(k), first);
});

test('a cancelled request is not kept for a retry', () => {
  const { a } = ids();
  const k = actionKey('/api/content-pack', { dishName: 'Tart' });
  const id = a.start(k);
  a.finish(k, id, 'aborted');
  assert.notEqual(a.start(k), id);
});
