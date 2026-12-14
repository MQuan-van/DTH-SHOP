import test from 'node:test';
import assert from 'node:assert/strict';
import { workshopScrollGeometry } from '../frontend/src/experience/workshop/workshop-navigation.mjs';
import { welcomeAuthGeometry, welcomeAuthState, followWelcomeOffset, createWelcomeWheelGuard,
  normalizeWelcomeWheel, resizeWelcomeOffset, isWelcomeNativeScrollIntent } from '../frontend/src/experience/welcomeAuthPreview/welcomeAuthProgress.logic.mjs';

test('preview semantic scroll distances lengthen existing controller by 28%', () => {
  for (const height of [768, 1080]) {
    const previous = workshopScrollGeometry(height), next = welcomeAuthGeometry(height);
    for (const key of ['intro', 'hold', 'transition']) assert.equal(next[key], Math.round(previous[key] * 1.28));
    assert.equal(next.track, next.viewport + next.register);
    assert.equal(welcomeAuthState(next.signIn, next).mode, 'signIn');
    assert.equal(welcomeAuthState(next.register, next).mode, 'register');
  }
});
test('single inertia burst cannot skip Sign in even when wheel events keep arriving', () => {
  const shape = welcomeAuthGeometry(768), guard = createWelcomeWheelGuard(() => shape);
  let offset = 0;
  for (let i = 0; i < 30; i++) offset = guard.accept({ offset, delta: 160, now: i * 20 }).target;
  assert.equal(offset, shape.signIn);
  const newGesture = guard.accept({ offset, delta: 300, now: 1000 });
  assert.ok(newGesture.target > shape.signIn);
});
test('reverse gesture retargets immediately from displayed position, not stale destination', () => {
  const shape = welcomeAuthGeometry(768), guard = createWelcomeWheelGuard(() => shape);
  guard.accept({ offset: 0, delta: shape.signIn * .9, now: 0 });
  const reversed = guard.accept({ offset: shape.signIn * .9, shown: 300, delta: -90, now: 20 });
  assert.equal(reversed.target, 210);
  assert.equal(reversed.preventDefault, true);
});
test('user wheel interrupts a programmatic section move at its currently displayed position', () => {
  const shape = welcomeAuthGeometry(768), guard = createWelcomeWheelGuard(() => shape);
  const interrupted = guard.accept({ offset: shape.register, shown: 200, delta: 80, now: 0, programmatic: true });
  assert.equal(interrupted.target, 280);
  assert.equal(interrupted.aligned, true);
});
test('typing blocks remaining events of the same gesture, not a later deliberate gesture', () => {
  const shape = welcomeAuthGeometry(768), guard = createWelcomeWheelGuard(() => shape);
  guard.accept({ offset: shape.signIn, delta: 20, now: 0 });
  guard.block(10);
  assert.equal(guard.accept({ offset: shape.signIn, delta: 100, now: 30 }).target, shape.signIn);
  assert.ok(guard.accept({ offset: shape.signIn, delta: 100, now: 400 }).target > shape.signIn);
});
test('follower responds on first frame, settles softly within .8sec, reverses without velocity queue', () => {
  let shown = followWelcomeOffset(0, 1000, 16);
  assert.ok(shown > 0 && shown < 150);
  for (let i = 0; i < 47; i++) shown = followWelcomeOffset(shown, 1000, 16);
  assert.ok(1000 - shown < 3);
  assert.ok(followWelcomeOffset(shown, 200, 16) < shown);
  assert.equal(followWelcomeOffset(shown, 200, 16, true), 200);
});
test('wheel modes normalize finite deltas without inventing movement', () => {
  assert.equal(normalizeWelcomeWheel({ deltaY: 3, deltaMode: 1 }, 768), 48);
  assert.equal(normalizeWelcomeWheel({ deltaY: 1, deltaMode: 2 }, 768), 768);
  assert.equal(normalizeWelcomeWheel({ deltaY: NaN, deltaMode: 0 }, 768), 0);
});
test('resizing preserves semantic positions rather than resetting the active form', () => {
  const old = welcomeAuthGeometry(768), next = welcomeAuthGeometry(1080);
  assert.equal(resizeWelcomeOffset(old.signIn, old, next), next.signIn);
  assert.equal(resizeWelcomeOffset(old.register, old, next), next.register);
});
test('native keyboard navigation releases a recent wheel latch without treating text editing as navigation', () => {
  const shape = welcomeAuthGeometry(768), guard = createWelcomeWheelGuard(() => shape);
  guard.accept({ offset: 0, delta: 5000, now: 0 });
  assert.equal(guard.clamp(shape.register, 30), shape.signIn);
  assert.equal(isWelcomeNativeScrollIntent({ key: 'End', defaultPrevented: false }), true);
  guard.reset();
  assert.equal(guard.clamp(shape.register, 40), shape.register);
  assert.equal(isWelcomeNativeScrollIntent({ key: 'ArrowDown', defaultPrevented: false }, true), false);
  assert.equal(isWelcomeNativeScrollIntent({ key: 'PageDown', defaultPrevented: true }), false);
  assert.equal(isWelcomeNativeScrollIntent({ key: 'Enter', defaultPrevented: false }), false);
});
