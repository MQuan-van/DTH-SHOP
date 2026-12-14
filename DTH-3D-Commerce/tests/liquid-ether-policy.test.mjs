import test from 'node:test';
import assert from 'node:assert/strict';
import { liquidAutoActive, liquidWelcomeOpacity } from '../frontend/src/experience/workshop/liquidEther/liquid-ether-policy.mjs';

test('autonomous flow starts without pointer input', () => {
  assert.equal(liquidAutoActive({ now: 0 }), true);
});
test('stationary pointer inside the page does not inhibit auto resumption', () => {
  assert.equal(liquidAutoActive({ now: 1900, lastMotion: 1000, delay: 900, pointerInside: true }), true);
  assert.equal(liquidAutoActive({ now: 1900, lastMotion: 1000, delay: 900, pointerInside: false }), true);
});
test('recent genuine motion gives pointer interaction time to settle', () => {
  assert.equal(liquidAutoActive({ now: 1899, lastMotion: 1000, delay: 900 }), false);
  assert.equal(liquidAutoActive({ now: 2000, lastMotion: 1900, delay: 900 }), false);
});
test('paused and disabled backgrounds never resume their simulation', () => {
  assert.equal(liquidAutoActive({ now: 5000, paused: true }), false);
  assert.equal(liquidAutoActive({ now: 5000, enabled: false }), false);
  assert.equal(liquidAutoActive({ now: NaN }), false);
});
test('shared blue field stays fully opaque across Welcome and both auth stages', () => {
  for (const p of [-1, 0, 0.35, 0.8, 0.9, 1, 1.5, 2, 3, NaN, undefined]) {
    assert.equal(liquidWelcomeOpacity(p), 1);
  }
});
