import test from 'node:test';
import assert from 'node:assert/strict';
import { AUTH_DEPTH_MOTION, authSnapshotFieldText } from '../frontend/src/experience/welcomeAuthPreview/authDepthTransition.logic.mjs';

test('outgoing password visuals never read the password, even after visibility toggles', () => {
  for (const details of [{ type: 'password', name: 'password' }, { type: 'text', name: 'password' },
    { type: 'text', name: 'confirmPassword' }, { type: 'text', name: 'different', autocomplete: 'new-password' }]) {
    const control = { ...details, get value() { throw new Error('Sensitive value must never be read'); } };
    assert.deepEqual(authSnapshotFieldText(control), { text: '••••••••', placeholder: false, masked: true });
  }
});
test('required empty password visual remains empty without reading its value', () => {
  const control = { type: 'text', name: 'password', required: true, validity: { valueMissing: true },
    get value() { throw new Error('Sensitive value must never be read'); } };
  assert.deepEqual(authSnapshotFieldText(control), { text: '', placeholder: false, masked: true });
});
test('nonsecret field visual keeps the source value or its placeholder without storing attributes', () => {
  assert.deepEqual(authSnapshotFieldText({ type: 'email', name: 'email', value: 'preview@dth.test', placeholder: 'you@example.com' }),
    { text: 'preview@dth.test', placeholder: false, masked: false });
  assert.deepEqual(authSnapshotFieldText({ type: 'email', name: 'email', value: '', placeholder: 'you@example.com' }),
    { text: 'you@example.com', placeholder: true, masked: false });
});
test('content choreography finishes within the requested interval without a queue', () => {
  assert.equal(AUTH_DEPTH_MOTION.enterDelaySeconds + AUTH_DEPTH_MOTION.enterSeconds, 0.42);
  assert.ok(AUTH_DEPTH_MOTION.exitSeconds < AUTH_DEPTH_MOTION.frameSeconds);
  assert.equal(AUTH_DEPTH_MOTION.travelPx, 8);
});
