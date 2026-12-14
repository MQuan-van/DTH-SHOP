import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  GALLERY_MOTION25 as config, GALLERY_MODELS25, GALLERY_STATEMENT25, GALLERY_WORDS25,
  galleryIntroductionWindow25 as introduction, galleryMotionSchedule25 as schedule,
  galleryPartWindow25 as partWindow, gallerySequenceProducts25, sampleGalleryMotion25 as sample,
  sampleStudioPose25, validateGalleryMotionConfig25, gallerySphereFrustum25,
} from './fixtures/legacy-gallery-motion25.logic.mjs';

const middle = range => (range[0] + range[1]) / 2;
const distance = (a, b) => Math.hypot(...a.map((value, index) => value - b[index]));
const near = (a, b, tolerance = 1e-8) => assert.ok(Math.abs(a - b) <= tolerance, a + ' != ' + b);
const pose = (p, index = 0, count = 4, aspect = 16 / 9) => sample(p, count, aspect).parts[index];
const records = () => GALLERY_MODELS25.map((binding, index) => ({ ...binding, name: 'Current product ' + index, price: 100 + index }));

test('the statement is exact semantic text, with twelve words in reading order', () => {
  assert.equal(GALLERY_STATEMENT25, 'This project is a chance to learn, experiment and push my limits.');
  assert.equal(GALLERY_WORDS25.length, 12);
  assert.equal(sample(.4, 4).statement.words.map(word => word.text).join(' '), GALLERY_STATEMENT25);
});

test('dynamic schedules stay valid for one through eight models and preserve the read hold', () => {
  assert.equal(validateGalleryMotionConfig25(), config);
  for (let count = 1; count <= 8; count++) {
    const value = schedule(count);
    assert.equal(value.midpointOrdinal, Math.ceil(count / 2));
    near(value.statementReveal[0], value.introductions[value.midpointOrdinal - 1].vacated + config.textDelay / value.totalUnits);
    near(value.units.orbit[0] - Math.max(value.units.introduction[1], value.units.statementReveal[1]), config.readHold);
    near(value.units.statementReveal[1] - value.units.statementReveal[0], config.textWordStagger * 11 + config.textWordDuration);
    near(value.units.statementFade[1] - value.units.statementFade[0], config.statementFadeDuration);
    near(value.units.studio[1] - value.units.studio[0], config.studioDuration);
    near(value.scrollScreens, config.baseScrollScreens * value.totalUnits);
    assert.equal(value.orbit[1], value.exit[0]);
    assert.equal(value.exit[1], value.statementFade[0]);
    assert.equal(value.statementFade[1], value.studio[0]);
    assert.ok(value.studio[0] < 1 && value.studio[1] === 1);
    assert.notEqual(value.statementReveal[0], .5);
  }
  near(schedule(4).units.statementReveal[0], .4791272727272726);
  near(schedule(4).units.orbit[0], .7191272727272726);
  near(schedule(4).units.orbit[1] - schedule(4).units.orbit[0], .225);
  near(schedule(4).totalUnits, 1.4908214876033057);
  assert.throws(() => schedule(0), /count/);
  assert.throws(() => schedule(9), /count/);
  assert.throws(() => schedule(4, { ...config, readHold: -.8 }), /configuration/);
  assert.throws(() => validateGalleryMotionConfig25({ ...config, modelSpacing: .1 }), /configuration/);
  assert.equal(config.scrubSeconds, .18);
  assert.throws(() => validateGalleryMotionConfig25({ ...config, scrubSeconds: 0 }), /configuration/);
  assert.throws(() => validateGalleryMotionConfig25({ ...config, mobileOrbitX: NaN }), /configuration/);
});

test('first-half introductions enter from the left, ease into a fixed centre hold, then leave right', () => {
  for (const aspect of [16 / 9, 390 / 844]) {
    const first = introduction(0, 4), initial = pose(0, 0, 4, aspect);
    assert.equal(initial.visible, false);
    assert.ok(initial.position[0] < 0);
    assert.equal(gallerySphereFrustum25(initial.position, initial.scale, aspect).outside, true);
    const early = pose(first.arrival[0] + (first.arrival[1] - first.arrival[0]) * .1, 0, 4, aspect);
    const later = pose(first.arrival[0] + (first.arrival[1] - first.arrival[0]) * .9, 0, 4, aspect);
    const earlyTravel = distance(initial.position, early.position);
    const lateTravel = distance(later.position, pose(first.arrival[1], 0, 4, aspect).position);
    assert.ok(earlyTravel > lateTravel * 5);
    const quarter = pose(first.arrival[0] + (first.arrival[1] - first.arrival[0]) * .25, 0, 4, aspect);
    assert.ok(distance(initial.position, quarter.position) < distance(initial.position, pose(first.arrival[1], 0, 4, aspect).position) * .5);
    const held = pose(middle(first.hold), 0, 4, aspect);
    assert.deepEqual(held.position, [0, 0, .35]);
    assert.equal(held.phase, 'hold');
    assert.deepEqual(pose(first.hold[0] + 1e-6, 0, 4, aspect).position, pose(first.hold[1] - 1e-6, 0, 4, aspect).position);
    const departing = pose(middle(first.departure), 0, 4, aspect);
    assert.ok(departing.position[0] > .1);
    assert.equal(departing.scale, held.scale);
    assert.equal(departing.phase, 'departure');
    assert.ok(sample(0, 4, aspect).parts.every(part => !part.visible));
  }
});

test('only one model occupies the centre during each introduction and later models remain peripheral', () => {
  for (let count = 2; count <= 8; count++) {
    const value = schedule(count);
    for (let index = 0; index < value.midpointOrdinal; index++) {
      const p = middle(introduction(index, count).hold);
      const now = sample(p, count);
      const central = now.parts.filter(part => part.visible && Math.hypot(part.position[0], part.position[1]) < .5);
      assert.equal(central.length, 1);
      assert.equal(central[0].index, index);
    }
    for (const aspect of [16 / 9, 390 / 844]) {
      for (let index = value.midpointOrdinal; index < count; index++) {
        const window = introduction(index, count);
        for (let step = 0; step <= 20; step++) {
          const part = pose(window.start + (window.end - window.start) * step / 20, index, count, aspect);
          assert.ok(Math.abs(part.position[0]) > .8 || Math.abs(part.position[1]) > .8);
          assert.equal(part.central, false);
        }
      }
    }
  }
});

test('statement starts only after the midpoint model has completely vacated the centre', () => {
  for (let count = 1; count <= 8; count++) {
    const value = schedule(count), start = value.statementReveal[0];
    const before = sample(start - 1e-7, count), at = sample(start, count);
    assert.equal(before.statement.opacity, 0);
    assert.ok(before.statement.words.every(word => word.opacity === 0));
    assert.equal(at.statement.started, true);
    const midpoint = at.parts[value.midpointOrdinal - 1];
    assert.equal(midpoint.vacated, true);
    assert.equal(midpoint.outside, true);
    assert.ok(Math.hypot(midpoint.position[0], midpoint.position[1]) > 1);
  }
});

test('word opacity, blur and small displacement reveal in order and remain stationary at a stopped progress', () => {
  const value = schedule(4), p = value.statementReveal[0] + config.textWordDuration / value.totalUnits * .8;
  const now = sample(p, 4);
  assert.ok(now.statement.words[0].reveal > now.statement.words[1].reveal);
  assert.ok(now.statement.words[1].reveal > now.statement.words.at(-1).reveal);
  assert.ok(now.statement.words[0].blur < now.statement.words[1].blur);
  assert.ok(now.statement.words[0].opacity > now.statement.words[1].opacity);
  assert.ok(now.statement.words[0].y < now.statement.words[1].y);
  assert.deepEqual(sample(p, 4), now);
  const fully = sample(value.statementReveal[1], 4);
  assert.equal(fully.statement.fullyRevealed, true);
  assert.ok(fully.statement.words.every(word => word.opacity === 1 && word.blur === 0 && word.y === 0));
  assert.equal(sample(middle(value.read), 4).statement.opacity, 1);
});

test('all models share a depth orbit only after full text and the additional reading interval', () => {
  const value = schedule(4), start = sample(value.orbit[0], 4), middleOrbit = sample(middle(value.orbit), 4);
  assert.equal(start.orbitAngle, 0);
  assert.equal(start.statement.fullyRevealed, true);
  assert.equal(start.statement.opacity, 1);
  assert.ok(middleOrbit.orbitAngle > 0);
  assert.ok(middleOrbit.parts.some((part, index) => distance(part.position, start.parts[index].position) > 1));
  assert.ok(middleOrbit.parts.some(part => part.position[2] > .1));
  assert.ok(middleOrbit.parts.some(part => part.position[2] < -.1));
  assert.ok(middleOrbit.parts.every(part => part.exit === 0 && part.visible));
});

test('position and scale are continuous with settled joins from introduction through orbit and exit', () => {
  const count = 4, value = schedule(count), epsilon = 1e-8;
  for (let index = 0; index < count; index++) {
    const window = introduction(index, count);
    const joins = [window.arrival[1], window.hold[1], window.departure[1], window.settle[1], window.end, value.orbit[0], value.orbit[1], partWindow(index, count, 'exit')[0]];
    for (const p of joins) {
      const a = pose(p - epsilon, index), b = pose(p, index), c = pose(p + epsilon, index);
      assert.ok(distance(a.position, c.position) < 1e-3);
      assert.ok(Math.abs(a.scale - c.scale) < 1e-3);
      if (p === window.end || p === value.orbit[0] || p === value.orbit[1]) {
        assert.ok(distance(a.position, b.position) / epsilon < .01);
        assert.ok(distance(c.position, b.position) / epsilon < .01);
      }
    }
  }
});

test('models leave individually on spatial continuations; statement stays sharp until the last leaves', () => {
  const value = schedule(4), orbital = sample(value.exit[0], 4);
  for (let index = 0; index < 4; index++) {
    const window = partWindow(index, 4, 'exit'), now = sample(middle(window), 4);
    assert.ok(now.parts[index].exit > 0 && now.parts[index].exit < 1);
    assert.ok(distance(now.parts[index].position, orbital.parts[index].position) > .1);
    for (let next = index + 1; next < 4; next++) assert.deepEqual(now.parts[next].position, orbital.parts[next].position);
    assert.ok(now.parts.slice(0, index).every(part => !part.visible));
    assert.equal(now.statement.opacity, 1);
    if (index < 3) assert.ok(window[1] < partWindow(index + 1, 4, 'exit')[0]);
  }
  const cleared = sample(value.exit[1], 4);
  assert.ok(cleared.parts.every(part => !part.visible));
  assert.equal(cleared.statement.opacity, 1);
  const fading = sample(middle(value.statementFade), 4);
  assert.ok(fading.statement.opacity > 0 && fading.statement.opacity < 1);
  assert.equal(fading.studio, 0);
  assert.equal(sample(value.studio[0], 4).statement.opacity, 0);
});

test('Studio handoff begins only after statement disappearance and has no special TTX hero', () => {
  const value = schedule(4);
  const before = sample(value.studio[0], 4), during = sample(middle(value.studio), 4), end = sample(1, 4);
  assert.equal(before.studio, 0);
  assert.ok(during.studio > 0 && during.studio < 1);
  assert.equal(during.statement.opacity, 0);
  assert.equal(end.studio, 1);
  assert.equal(end.theme, 1);
  assert.ok(end.parts.every(part => !part.visible));
  assert.equal('ttx' in end, false);
  for (const aspect of [16 / 9, 390 / 844]) {
    assert.equal(sampleStudioPose25(aspect, 0).visible, false);
    const final = sampleStudioPose25(aspect, 1);
    assert.equal(final.visible, true);
    const halfHeight = Math.tan(36 * Math.PI / 360) * 10;
    assert.ok(Math.abs(final.position[0]) + final.scale < halfHeight * aspect);
    assert.ok(Math.abs(final.position[1]) + final.scale < halfHeight);
  }
});

test('forward, reverse and arbitrary seeks produce identical finite states for all valid counts', () => {
  for (let count = 1; count <= 8; count++) {
    const value = schedule(count);
    const points = [...new Set([0, 1, ...Object.values(value).filter(Array.isArray).filter(range => range.every(Number.isFinite)).flat(), ...Array.from({ length: 101 }, (_, index) => index / 100)])];
    const forward = new Map(points.map(p => [p, sample(p, count)]));
    for (const p of [...points].reverse()) {
      const now = sample(p, count);
      assert.deepEqual(now, forward.get(p));
      assert.ok(now.parts.flatMap(part => [...part.position, ...part.rotation, part.scale]).every(Number.isFinite));
    }
  }
  assert.deepEqual(sample(-1, 4), sample(0, 4));
  assert.deepEqual(sample(2, 4), sample(1, 4));
});

test('reduced motion keeps the statement and Studio accessible without large paths or orbit motion', () => {
  const value = schedule(4), options = { reduced: true };
  const start = sample(value.statementReveal[0], 4, 16 / 9, options);
  assert.equal(start.statement.fullyRevealed, true);
  assert.ok(start.statement.words.every(word => word.blur === 0 && word.y === 0));
  const a = sample(value.orbit[0], 4, 16 / 9, options), b = sample(value.orbit[1], 4, 16 / 9, options);
  assert.deepEqual(a.parts.map(part => part.position), b.parts.map(part => part.position));
  assert.equal(b.orbitAngle, 0);
  assert.equal(sample(1, 4, 16 / 9, options).studio, 1);
});

test('verified live records are ordered without fabricated data or special TTX selection', () => {
  const products = records(), before = structuredClone(products);
  const result = gallerySequenceProducts25([products[3], products[1], products[0], products[2], products[3]]);
  assert.deepEqual(result.models, products);
  assert.equal(result.models[3], products[3]);
  assert.equal(result.available, true);
  assert.deepEqual(products, before);
  assert.equal(gallerySequenceProducts25(products.slice(0, 1)).available, false);
  assert.equal(gallerySequenceProducts25(products.slice(0, 2)).available, true);
  assert.equal(gallerySequenceProducts25([{ ...products[3], id: 'similar-name' }]).models.length, 0);
  assert.equal(gallerySequenceProducts25([{ ...products[3], modelUrl: products[0].modelUrl }]).models.length, 0);
  assert.equal(gallerySequenceProducts25([{ id: 'demo', modelUrl: '/models/dth-demo/apex.glb' }]).models.length, 0);
});

test('strict published SHA queries preserve source URLs and cannot accept foreign or malformed bindings', () => {
  const version = 'a'.repeat(64), products = records().map(product => Object.freeze({ ...product, modelUrl: product.modelUrl + '?v=' + version }));
  const result = gallerySequenceProducts25([...products, { ...products[0], modelUrl: GALLERY_MODELS25[0].modelUrl }]);
  assert.deepEqual(result.models, products);
  assert.equal(result.models[0], products[0]);
  for (const suffix of ['?v=short', '?other=' + version, '?v=' + version + '&extra=1', '#' + version]) {
    assert.equal(gallerySequenceProducts25([{ ...products[3], modelUrl: GALLERY_MODELS25[3].modelUrl + suffix }]).models.length, 0);
  }
  assert.equal(gallerySequenceProducts25([{ ...products[0], modelUrl: 'https://example.com' + GALLERY_MODELS25[0].modelUrl }]).models.length, 0);
  assert.throws(() => gallerySequenceProducts25(products, { maxModels: 20 }), /catalog/);
  assert.throws(() => sample(NaN, 4), /sample/);
  assert.throws(() => sample(.5, 4, 0), /sample/);
});

test('sphere clearance agrees with the real Three perspective frustum rather than centre-only projection', () => {
  for (const aspect of [16 / 9, 390 / 844, 390 / 680]) {
    const camera = new THREE.PerspectiveCamera(36, aspect, .01, 100);
    camera.position.set(0, 0, 10); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true);
    const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (let index = 0; index < 120; index++) {
      const position = [Math.sin(index * 1.73) * 10, Math.cos(index * .83) * 7, Math.sin(index * .37) * 13];
      const radius = .1 + (index % 11) * .17;
      const expected = frustum.intersectsSphere(new THREE.Sphere(new THREE.Vector3(...position), radius));
      assert.equal(gallerySphereFrustum25(position, radius, aspect).intersects, expected);
    }
  }
  const edge = gallerySphereFrustum25([5.9, 0, 0], 1.4, 16 / 9);
  assert.equal(edge.intersects, true); // Centre is beyond the right edge; silhouette is not.
  assert.throws(() => gallerySphereFrustum25([NaN, 0, 0], 1, 1), /bounds/);
});

test('model flights double physical scroll while text, hold, fade and Studio retain their physical budgets', () => {
  for (let count = 1; count <= 8; count++) {
    const value = schedule(count), oldEnd = count === 1 ? .32 : .48;
    const oldSlot = oldEnd / (1 + (count - 1) * .84);
    for (const window of value.units.introductions) {
      near(window.arrival[1] - window.arrival[0], oldSlot * .32 * 2);
      if (window.central) {
        near(window.hold[1] - window.hold[0], oldSlot * .16);
        near(window.departure[1] - window.departure[0], oldSlot * .52 * 2);
        near(window.settle[1] - window.settle[0], config.settleDuration);
      }
    }
    near(value.units.orbit[1] - value.units.orbit[0], .15 * 1.5);
    assert.ok(value.units.exitFlight >= oldSlot * .32 * 2 - 1e-10);
    assert.ok(value.units.exitFlight >= .16 / count * .88 * 2 - 1e-10);
    near(value.units.studio[1] - value.units.studio[0], .09);
    assert.equal(config.scrubSeconds, .18);
  }
});

function boundary25(range, predicate) {
  let low = range[0], high = range[1];
  for (let step = 0; step < 40; step++) {
    const mid = (low + high) / 2;
    if (predicate(mid)) high = mid; else low = mid;
  }
  return high;
}

test('actual intersecting-sphere scroll lengths exceed twice the captured prior cadence', () => {
  // Conservative display-sphere baseline from the previous formulas, not GLB
  // pixel/FPS evidence. The real browser recording verifies perceived cadence.
  const baselines = [
    { aspect: 16 / 9, arrival: [.03692509, .03556364, .029136, .03250909], exit: [.00791296, .0121968, .00791296, .00926464] },
    { aspect: 390 / 844, arrival: [.02886982, .02857309, .01950545, .02135564], exit: [.00649792, .0107712, .0064416, .00782848] },
  ];
  const value = schedule(4);
  for (const baseline of baselines) for (let index = 0; index < 4; index++) {
    const intersects = p => { const part = pose(p, index, 4, baseline.aspect); return gallerySphereFrustum25(part.position, part.scale, baseline.aspect).intersects; };
    const arrival = introduction(index, 4).arrival;
    const firstSeen = boundary25(arrival, intersects);
    const exit = partWindow(index, 4, 'exit');
    const lastSeen = boundary25(exit, p => !intersects(p));
    const visibleArrivalUnits = (arrival[1] - firstSeen) * value.totalUnits;
    const visibleExitUnits = (lastSeen - exit[0]) * value.totalUnits;
    assert.ok(visibleArrivalUnits >= baseline.arrival[index] * 1.95);
    assert.ok(visibleExitUnits >= baseline.exit[index] * 1.95);
    near((lastSeen - exit[0]) / (exit[1] - exit[0]), config.exitClearFraction, .002);
  }
});

test('hero scale stays fixed through full departure and shrinks only beyond the complete silhouette', () => {
  for (const aspect of [16 / 9, 390 / 844]) for (let index = 0; index < 2; index++) {
    const window = introduction(index, 4), hero = pose(window.hold[0], index, 4, aspect).scale;
    for (let step = 0; step <= 100; step++) {
      const p = window.departure[0] + (window.departure[1] - window.departure[0]) * step / 100;
      assert.equal(pose(p, index, 4, aspect).scale, hero);
    }
    assert.equal(pose(window.departure[1], index, 4, aspect).outside, true);
    let previous = pose(window.settle[0], index, 4, aspect);
    for (let step = 1; step <= 120; step++) {
      const part = pose(window.settle[0] + (window.settle[1] - window.settle[0]) * step / 120, index, 4, aspect);
      if (Math.abs(part.scale - previous.scale) > 1e-8) {
        assert.equal(previous.outside, true);
        assert.equal(part.outside, true);
      }
      previous = part;
    }
  }
});

test('no exiting model is hidden while its sphere intersects; cache reuse cannot change a pose', () => {
  for (let count = 1; count <= 8; count++) for (const aspect of [16 / 9, 390 / 844, 390 / 680]) {
    for (let index = 0; index < count; index++) {
      const range = partWindow(index, count, 'exit');
      for (let step = 0; step <= 30; step++) {
        const part = pose(range[0] + (range[1] - range[0]) * step / 30, index, count, aspect);
        if (!part.visible) assert.equal(gallerySphereFrustum25(part.position, part.scale, aspect).outside, true);
        assert.equal(part.scale, pose(range[0], index, count, aspect).scale);
      }
      assert.equal(pose(range[1], index, count, aspect).outside, true);
    }
  }
  const freshConfig = { ...config };
  for (const p of [.7, .8, .9, 1, .8, .7]) assert.deepEqual(sample(p, 4, 16 / 9), sample(p, 4, 16 / 9, { config: freshConfig }));
});

test('settle shrink follows the safe right plane and returns at peripheral height with fixed small scale', () => {
  for (const aspect of [16 / 9, 390 / 844]) for (let index = 0; index < 2; index++) {
    const window = introduction(index, 4), range = window.settle;
    const join = range[0] + (range[1] - range[0]) * config.settleShrinkFraction;
    for (let step = 0; step <= 80; step++) {
      const part = pose(range[0] + (join - range[0]) * step / 80, index, 4, aspect);
      const sphere = gallerySphereFrustum25(part.position, part.scale, aspect);
      assert.equal(sphere.outside, true);
      near(sphere.planes[0] + part.scale, -config.entryOutsideMargin);
    }
    const target = pose(range[1], index, 4, aspect), spawn = pose(join, index, 4, aspect);
    assert.ok(spawn.position[0] > target.position[0]);
    let previousX = spawn.position[0];
    for (let step = 0; step <= 80; step++) {
      const part = pose(join + (range[1] - join) * step / 80, index, 4, aspect);
      near(part.position[1], target.position[1]);
      near(part.position[2], target.position[2]);
      assert.equal(part.scale, target.scale);
      assert.ok(part.position[0] <= previousX + 1e-8);
      previousX = part.position[0];
    }
  }
});

test('settle joins are continuous and its visible return does not recreate a high-speed late sweep', () => {
  const value = schedule(4), aspect = 16 / 9, width = 1440, viewportHeight = 900;
  const scrollDistance = value.scrollScreens * viewportHeight + 76;
  const screen = part => {
    const depth = 10 - part.position[2], tangent = Math.tan(Math.PI / 10);
    return [part.position[0] / (depth * tangent * aspect) * width / 2,
      part.position[1] / (depth * tangent) * width / aspect / 2];
  };
  for (let index = 0; index < 2; index++) {
    const range = introduction(index, 4).settle;
    const join = range[0] + (range[1] - range[0]) * config.settleShrinkFraction;
    for (const p of [range[0], join, range[1]]) {
      const epsilon = 1e-8, a = pose(p - epsilon, index), b = pose(p, index), c = pose(p + epsilon, index);
      assert.ok(distance(a.position, c.position) < 1e-4);
      assert.ok(distance(a.position, b.position) / epsilon < .01);
      assert.ok(distance(c.position, b.position) / epsilon < .01);
      assert.ok(Math.abs(a.scale - c.scale) < 1e-4);
    }
    let previous = null, maximumPixelsPerScroll = 0;
    for (let step = 0; step <= 600; step++) {
      const p = range[0] + (range[1] - range[0]) * step / 600;
      const part = pose(p, index), point = screen(part);
      if (previous && !part.outside && !previous.outside) {
        maximumPixelsPerScroll = Math.max(maximumPixelsPerScroll,
          distance(point, previous.point) / ((p - previous.p) * scrollDistance));
      }
      previous = { p, point, outside: part.outside };
    }
    assert.ok(maximumPixelsPerScroll > 0 && maximumPixelsPerScroll < 2);
  }
});
