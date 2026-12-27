// "Delete my account and data" (Settings, /delete-data): what the server removes is what the in-app text and the
// website's delete page promise — this device's published specials and its connected brand records (Instagram
// account id + access token), nothing of anyone else's. In-memory store only (never the real Firestore).
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.EVE_MEMORY_STORE = '1';

test('deleteOwnedData removes this device’s specials and Instagram brand records only', async () => {
  const fs = await import('./firestore');
  const mine = 'a'.repeat(64);
  const theirs = 'b'.repeat(64);
  await fs.addSpecial({ ownerKeyHash: mine, restaurantName: 'Mine', city: 'Austin', cuisine: '', dishName: 'x', caption: '', postedAtISO: new Date().toISOString() } as never);
  await fs.addSpecial({ ownerKeyHash: theirs, restaurantName: 'Theirs', city: 'Austin', cuisine: '', dishName: 'y', caption: '', postedAtISO: new Date().toISOString() } as never);
  await fs.saveBrand('mine-austin', { instagramAccessToken: 'tok', instagramBusinessAccountId: '1', instagramPublishKeyHash: 'h', ownerKeyHash: mine });
  await fs.saveBrand('shop-mine-austin', { instagramAccessToken: 'tok2', instagramBusinessAccountId: '2', ownerKeyHash: mine });
  await fs.saveBrand('theirs-austin', { instagramAccessToken: 'tok3', instagramBusinessAccountId: '3', ownerKeyHash: theirs });

  assert.deepEqual(await fs.deleteOwnedData(mine), { specials: 1, brands: 2 });
  assert.equal(await fs.getBrand('mine-austin'), null);
  assert.equal(await fs.getBrand('shop-mine-austin'), null);
  assert.ok(await fs.getBrand('theirs-austin'));
  assert.deepEqual((await fs.listSpecials(50)).map((s) => s.restaurantName), ['Theirs']);
  // Again: nothing left; a malformed key deletes nothing.
  assert.deepEqual(await fs.deleteOwnedData(mine), { specials: 0, brands: 0 });
  assert.deepEqual(await fs.deleteOwnedData('not-a-hash'), { specials: 0, brands: 0 });
});
