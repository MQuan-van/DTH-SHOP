import test from 'node:test';
import assert from 'node:assert/strict';
import { SHOWROOM_CAROUSEL25, carouselCanPlay25, carouselDragPixels25, carouselDragTarget25, carouselEase25, carouselPalette25, carouselReleaseCurve25, carouselStep25, wrapCarouselIndex25 } from '../frontend/src/experience/spatial25/showroom-carousel25.logic.mjs';

test('the real collection wraps in both directions, including zero and one product', () => {
  assert.equal(wrapCarouselIndex25(0, 0), -1);
  for (const count of [1, 2, 3, 20]) {
    assert.equal(wrapCarouselIndex25(count, count), 0);
    assert.equal(wrapCarouselIndex25(-1, count), count - 1);
    assert.equal(wrapCarouselIndex25(count * 101 + 1, count), 1 % count);
  }
  assert.equal(carouselStep25(-8), -1);
  assert.throws(() => carouselStep25(0));
  assert.throws(() => wrapCarouselIndex25(Infinity, 4));
});

test('manual release lands at the nearest item or advances in actual flick direction', () => {
  assert.equal(carouselDragTarget25(.3, 0, 0), 0);
  assert.equal(carouselDragTarget25(.7, 0, 0), 1);
  assert.equal(carouselDragTarget25(.1, 0, .46), 1);
  assert.equal(carouselDragTarget25(.7, 0, -.46), 0);
  assert.equal(carouselDragTarget25(-.7, 0, 0), -1);
  assert.equal(carouselDragTarget25(4.2, 0, .8), 5);
  assert.throws(() => carouselDragTarget25(NaN, 0, 0));
  assert.ok(carouselDragPixels25(390) >= 180);
  assert.equal(carouselDragPixels25(1440), 1440 * .539);
});

test('the reference curve is monotonic and its inverse rejoins the same trajectory', () => {
  assert.equal(SHOWROOM_CAROUSEL25.transitionMs, 1400);
  assert.equal(SHOWROOM_CAROUSEL25.restMs, 2000);
  let previous = 0;
  for (let i = 0; i <= 100; i++) {
    const t = i / 100, eased = carouselEase25(t);
    assert.ok(eased >= previous - 1e-7 && eased <= 1);
    assert.ok(Math.abs(carouselEase25(eased, true) - t) < 2e-6);
    previous = eased;
  }
  for (const [position, target] of [[.2, 1], [.8, 1], [-.4, -1], [19.9, 20], [.7, 0]]) {
    const curve = carouselReleaseCurve25(position, target);
    assert.ok(curve.durationMs > 0 && curve.durationMs <= 1400);
    assert.ok(Math.abs(curve.ease(0)) < 1e-5);
    assert.ok(Math.abs(curve.ease(1) - 1) < 1e-5);
    const remaining = Math.abs(target - position), joinedTime = 1 - curve.durationMs / 1400;
    for (const t of [.1, .5, .9]) {
      const actual = position + (target - position) * curve.ease(t);
      const expected = target - Math.sign(target - position) * (1 - carouselEase25(joinedTime + (1 - joinedTime) * t));
      assert.ok(Math.abs(actual - expected) < 2e-6, `${position} → ${target} at ${t}`);
    }
    assert.ok(remaining > 0);
  }
});

test('palette follows the same continuous scalar across last/first and negative progress', () => {
  for (const count of [1, 2, 3, 20]) {
    assert.deepEqual(carouselPalette25(count, count), carouselPalette25(0, count));
    assert.deepEqual(carouselPalette25(-.5, count), carouselPalette25(count - .5, count));
  }
  assert.deepEqual(carouselPalette25(0, 0), carouselPalette25(0, 1));
  assert.notDeepEqual(carouselPalette25(.5, 2), carouselPalette25(0, 2));
});

test('autoplay waits for a ready, settled, visible scene and respects every interaction gate', () => {
  const ready = { count: 20, enabled: true, active: true, ready: true, blocked: false, hidden: false, reduced: false, saveData: false, moving: false, dragging: false, stopped: false };
  assert.equal(carouselCanPlay25(ready), true);
  for (const flag of ['blocked', 'hidden', 'reduced', 'saveData', 'moving', 'dragging', 'stopped']) assert.equal(carouselCanPlay25({ ...ready, [flag]: true }), false, flag);
  for (const flag of ['enabled', 'active', 'ready']) assert.equal(carouselCanPlay25({ ...ready, [flag]: false }), false, flag);
  for (const count of [0, 1]) assert.equal(carouselCanPlay25({ ...ready, count }), false);
});
