import test from 'node:test';
import assert from 'node:assert/strict';
import { STUDIO_ENTRY_GREETING_LINES, STUDIO_ENTRY_GREETING_WORDS, STUDIO_ENTRY_MOTION,
  studioEntryGeometry, sampleStudioEntry, followStudioEntryOffset, resizeStudioEntryOffset,
  resolveStudioEntryTarget, studioEntryInitialProgress } from '../frontend/src/experience/studioEntryPreview/studioEntry.logic.mjs';

test('greeting content is exact and native transition length is 2H, not a long legacy spacer', () => {
  assert.deepEqual(STUDIO_ENTRY_GREETING_LINES, ['Welcome to DTH.', 'Discover parts for your bike in 3D.']);
  assert.equal(STUDIO_ENTRY_GREETING_WORDS.length, 10);
  assert.deepEqual(studioEntryGeometry(768), { viewport: 768, distance: 1536, track: 2304 });
  assert.deepEqual(studioEntryGeometry(1080), { viewport: 1080, distance: 2160, track: 3240 });
});
test('entry is purposeful at zero; words complete by .30 and remain fully readable across a scroll hold', () => {
  const opening = sampleStudioEntry(0);
  assert.equal(opening.statement.opacity, 1);
  assert.equal(opening.statement.words[0].opacity, 1);
  assert.ok(opening.statement.words.slice(0, 3).every(word => word.opacity === 1 && word.blur === 0 && word.y === 0));
  assert.ok(opening.statement.reveal < 1);
  for (const progress of [.30, .35, .40]) {
    const sample = sampleStudioEntry(progress);
    assert.equal(sample.statement.opacity, 1);
    assert.equal(sample.statement.fullyRevealed, true);
    assert.ok(sample.statement.words.every(word => word.opacity === 1 && word.blur === 0 && word.y === 0));
  }
});
test('Suspension appears before greeting disappears; one entry value settles at display framing', () => {
  const overlap = sampleStudioEntry(.55), end = sampleStudioEntry(1);
  assert.ok(overlap.scene > 0 && overlap.statement.opacity > 0);
  assert.ok(overlap.entry > 0 && overlap.entry < 1);
  assert.equal(end.statement.opacity, 0);
  assert.equal(end.entry, 1); assert.equal(end.scene, 1);
  assert.equal(end.content.title, 1); assert.equal(end.content.product, 1); assert.equal(end.content.controls, 1);
  assert.equal(end.interactive, true);
  assert.equal(sampleStudioEntry(.79).interactive, false);
});
test('sampling is reversible and accepts a bounded different greeting word count', () => {
  const before = sampleStudioEntry(.63);
  sampleStudioEntry(.9);
  assert.deepEqual(sampleStudioEntry(.63), before);
  assert.equal(sampleStudioEntry(.3, { wordCount: 7 }).statement.words.length, 7);
  assert.throws(() => sampleStudioEntry(NaN));
  assert.throws(() => sampleStudioEntry(.2, { wordCount: 0 }));
});
test('single follower responds immediately and stops within .8 sec for a complete section target', () => {
  const destination = studioEntryGeometry(1080).distance;
  let shown = followStudioEntryOffset(0, destination, 1000 / 60);
  assert.ok(shown > 0 && shown < destination);
  for (let index = 1; index < 48; index++) shown = followStudioEntryOffset(shown, destination, 1000 / 60);
  assert.equal(shown, destination);
  assert.equal(STUDIO_ENTRY_MOTION.followTimeConstantMs, 120);
});
test('reverse native scroll retargets from shown position immediately, while explicit keyboard seeks stay absolute', () => {
  const geometry = studioEntryGeometry(768);
  const reversed = resolveStudioEntryTarget(400, 1000, 900, 1000, geometry);
  assert.equal(reversed, 300);
  assert.ok(followStudioEntryOffset(400, reversed, 16) < 400);
  assert.equal(resolveStudioEntryTarget(400, 1000, 900, 1000, geometry, true), 900);
  assert.equal(resolveStudioEntryTarget(400, 1000, 1100, 1000, geometry), 1100);
});
test('resize and validated deep-link/auth return keep their semantic position without replay', () => {
  const first = studioEntryGeometry(768), next = studioEntryGeometry(1080);
  assert.equal(resizeStudioEntryOffset(first.distance * .6, first, next), next.distance * .6);
  assert.equal(studioEntryInitialProgress({ requestedProductId: 'ohlins', productIds: ['ohlins'] }), 1);
  assert.equal(studioEntryInitialProgress({ requestedProductId: 'not-published', productIds: ['ohlins'] }), 0);
  assert.equal(studioEntryInitialProgress({ requestedProductId: 'ohlins', productIds: ['ohlins'], restoredProgress: .6 }), .6);
});
test('reduced motion keeps greeting readable and skips spatial zoom while retaining native progress', () => {
  const sample = sampleStudioEntry(.55, { reduced: true });
  assert.equal(sample.entry, 1); assert.equal(sample.statement.scale, 1); assert.equal(sample.statement.y, 0);
  assert.ok(sample.statement.words.every(word => word.blur === 0 && word.y === 0 && word.opacity === 1));
  assert.equal(followStudioEntryOffset(0, 1000, 16, true), 1000);
});
