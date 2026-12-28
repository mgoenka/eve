import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanStory, cleanStoryStrict, isEcho, narrationPrompt, reelOrDefault, storyJsonSchema, storyPrompt } from './evePrompts.ts';

const stop = (n: number) => ({ name: `Venue ${n}`, kind: 'dinner', oneLineVibe: 'warm' });
const base = { opening: 'o', atStop1: 'a1', transition1to2: 't12', atStop2: 'a2', closing: 'c', moodArc: 'm', weatherCue: 'w' };

test('story prompt names the real number of stops', () => {
  const p2 = storyPrompt({ title: 'T', stops: [stop(1), stop(2)], vibe: 'casual', city: 'Austin, TX', party: 2 });
  assert.match(p2, /The 2 stops you planned/);
  assert.match(p2, /there is no Stop 3/);
  const p5 = storyPrompt({ title: 'T', stops: [1, 2, 3, 4, 5].map(stop), vibe: 'casual', city: 'Austin, TX', party: 2 });
  assert.match(p5, /exactly 2 strings/);
  assert.match(p5, /Venue 5/);
  assert.doesNotMatch(p5, /Bay Area/);
});

test('a 2-stop story needs no Stop 3 beats', () => {
  const s = cleanStory(base, 2);
  assert.ok(s);
  assert.equal(s!.atStop3, '');
  assert.deepEqual(s!.laterStops, []);
  assert.equal(cleanStory(base, 3), null);
  assert.deepEqual(storyJsonSchema(2).required.includes('atStop3'), false);
});

test('later stops are kept, never more than the plan has', () => {
  const s = cleanStory({ ...base, transition2to3: 't', atStop3: 'a3', laterStops: ['a4', 'a5', 'a6', 'a7'] }, 5);
  assert.deepEqual(s!.laterStops, ['a4', 'a5']);
  // On-device answers must carry every later beat.
  assert.equal(cleanStoryStrict({ ...base, transition2to3: 't', atStop3: 'a3', laterStops: ['a4'] }, 5), null);
});

test('the mic hearing Eve back is an echo; the user talking over her is not', () => {
  const line = 'You walk into Lucca Osteria and the candlelight finds you first.';
  assert.equal(isEcho('walk into Lucca Osteria and the candlelight', line), true);
  assert.equal(isEcho('swap the second stop for live music', line), false);
  assert.equal(isEcho('दिल्ली हाट चलते हैं', 'चलो, दिल्ली हाट चलते हैं!'), true);
  assert.equal(isEcho('कुछ सस्ता बताओ', 'चलो, दिल्ली हाट चलते हैं!'), false);
  assert.equal(isEcho('no', line), false);
});

test('the narration is in Eve\'s voice for the vibe', () => {
  const p = narrationPrompt({ title: 'T', vibe: 'friends', stops: [{ kind: 'dinner', name: 'Venue 1', approxArrival: '7:00 PM', oneLineVibe: 'loud', whyThisFits: 'fun' }] });
  assert.match(p, /You are Eve/);
  assert.match(p, /playful/);
});

test('the Reel always has the 3 scenes that get pictures', () => {
  const six = { scenes: Array.from({ length: 6 }, (_, i) => ({ description: `shot ${i}`, voiceover: `line ${i}` })), fullVoiceoverScript: 'all' };
  const fromSix = reelOrDefault(six, 'Pad Thai');
  assert.equal(fromSix.scenes.length, 3);
  assert.equal(fromSix.scenes[2].description, 'shot 2');
  const two = reelOrDefault({ scenes: six.scenes.slice(0, 2) }, 'Pad Thai');
  assert.equal(two.scenes.length, 3);
  assert.match(two.scenes[0].description, /Pad Thai/);
  assert.equal(reelOrDefault(null, '').scenes.length, 3);
  assert.ok(reelOrDefault('junk', 'Soup').fullVoiceoverScript);
});

// ---------- Shops studio: the same pack for a shop's product of the day ----------
import { businessKind, contentSharedContext, copyChannelPrompt, copyPrompt, reelPrompt } from './evePrompts.ts';

const dhanuka = {
  kind: 'shop' as const,
  restaurantName: 'Dhanuka Silks',
  city: 'Varanasi, UP',
  cuisine: 'Banarasi silk sarees',
  voice: 'Proud, heritage-rich',
  signatureDishes: 'Kadhua katan silk sarees, tanchoi weaves',
  dishName: 'Kadhua katan silk saree in deep maroon',
  dishDescription: 'Real zari border',
};

test('businessKind: only "shop" is a shop', () => {
  assert.equal(businessKind('shop'), 'shop');
  assert.equal(businessKind('restaurant'), 'restaurant');
  assert.equal(businessKind(undefined), 'restaurant');
  assert.equal(businessKind('SHOP'), 'restaurant');
});

test('shop context speaks of the shop and its product, never a dish', () => {
  const ctx = contentSharedContext(dhanuka);
  assert.match(ctx, /^Shop: Dhanuka Silks \(sells Banarasi silk sarees, Varanasi, UP\)/);
  assert.match(ctx, /Today's featured product: "Kadhua katan silk saree in deep maroon"/);
  assert.doesNotMatch(ctx, /dish|Restaurant/i);
  // No category typed: still a sentence.
  assert.match(contentSharedContext({ ...dhanuka, cuisine: '' }), /\(a local shop, Varanasi, UP\)/);
});

test('shop copy asks for a price card with product tags and no invented offers', () => {
  const ctx = contentSharedContext(dhanuka);
  const all = copyPrompt(ctx, 'shop');
  assert.match(all, /material, weave, technique/);
  assert.match(all, /Never invent offers, discounts, certifications/);
  assert.match(all, /₹14,500/);
  assert.doesNotMatch(all, /allergen\/dietary|ingredient|\$18/i);
  assert.match(copyChannelPrompt(ctx, 'menuCard', 'shop'), /the price card/);
  assert.match(reelPrompt(ctx, 'shop'), /drapes/);
  // Restaurants keep their own wording.
  const r = copyPrompt('Restaurant: X');
  assert.match(r, /allergen/);
  assert.match(copyChannelPrompt('Restaurant: X', 'menuCard'), /the menu card/);
});

test('shop fallback reel is about the product, 3 scenes', () => {
  const reel = reelOrDefault(null, 'Banarasi dupatta', 'shop');
  assert.equal(reel.scenes.length, 3);
  assert.match(reel.scenes[0].description, /Banarasi dupatta/);
  assert.doesNotMatch(reel.fullVoiceoverScript, /seat|table/i);
});
