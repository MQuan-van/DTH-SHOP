import test from 'node:test';
import assert from 'node:assert/strict';
import { workshopResizeOffset, workshopScrollAnchor, workshopScrollGeometry, workshopScrollState } from '../frontend/src/experience/workshop/workshop-navigation.mjs';

const geometry = workshopScrollGeometry(900);
test('native anchors progress Welcome then Sign in then Register', () => {
  assert.equal(workshopScrollAnchor('welcome', geometry), 0);
  assert.ok(geometry.signIn > 0 && geometry.register > geometry.signIn);
  assert.equal(workshopScrollState(0, geometry).progress, 0);
  assert.equal(workshopScrollState(geometry.signIn, geometry).progress, 1);
  assert.equal(workshopScrollState(geometry.register, geometry).progress, 2);
});
test('intro follows document offset and reverses at the same position', () => {
  const positions = [0, 0.2, 0.35, 0.7, 1].map(p => p * geometry.intro);
  const forward = positions.map(p => workshopScrollState(p, geometry).intro);
  forward.forEach((value, index) => assert.ok(Math.abs(value - [0, 0.2, 0.35, 0.7, 1][index]) < 1e-10));
  assert.deepEqual(positions.reverse().map(p => workshopScrollState(p, geometry).intro), forward.reverse());
});
test('Sign in has a native scroll hold before form transition begins', () => {
  assert.equal(workshopScrollState(geometry.signIn + geometry.hold * 0.9, geometry).auth, 0);
  assert.equal(workshopScrollState(geometry.signIn + geometry.hold * 0.9, geometry).mode, 'signIn');
});
test('spatial dead band prevents mode jitter without counting input events', () => {
  const offset = fraction => geometry.signIn + geometry.hold + geometry.transition * fraction;
  assert.equal(workshopScrollState(offset(0.59), geometry).mode, 'register');
  for (const p of [0.49, 0.51, 0.48, 0.52]) {
    assert.equal(workshopScrollState(offset(p), geometry, { mode: 'register' }).mode, 'register');
    assert.equal(workshopScrollState(offset(p), geometry, { mode: 'signIn' }).mode, 'signIn');
  }
  assert.equal(workshopScrollState(offset(0.4), geometry, { mode: 'register' }).mode, 'signIn');
});
test('upward native scroll returns from auth to Welcome', () => {
  assert.equal(workshopScrollState(geometry.intro * 0.96, geometry, { phase: 'auth' }).phase, 'welcome');
  assert.equal(workshopScrollState(0, geometry, { phase: 'auth', mode: 'register' }).mode, 'signIn');
});
test('short viewport leaves a natural tail to reach the entire form', () => {
  const small = workshopScrollGeometry(500, 900);
  assert.equal(small.track - small.viewport - small.register, 400);
  assert.equal(workshopScrollState(small.track, small).mode, 'register');
});
test('resize preserves intro, auth blend and end-of-form position', () => {
  const resized = workshopScrollGeometry(600, 850);
  const intro = workshopResizeOffset(geometry.intro * 0.35, geometry, resized);
  assert.ok(Math.abs(workshopScrollState(intro, resized).intro - 0.35) < 1e-10);
  const blend = geometry.signIn + geometry.hold + geometry.transition * 0.8;
  assert.ok(Math.abs(workshopScrollState(workshopResizeOffset(blend, geometry, resized), resized).auth - 0.8) < 1e-10);
  assert.equal(workshopResizeOffset(geometry.register + 100, geometry, resized), resized.register + 100);
});
test('malformed offsets stay bounded without phantom transitions', () => {
  for (const value of [-100, NaN, Infinity, -Infinity]) assert.equal(workshopScrollState(value, geometry).progress, 0);
  assert.equal(workshopScrollState(1e8, geometry).progress, 2);
  assert.throws(() => workshopScrollAnchor('unknown', geometry), TypeError);
});
