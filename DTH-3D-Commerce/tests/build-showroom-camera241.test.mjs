import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { boundsCorners23 } from '../frontend/src/experience/commerce23/spatial23.logic.mjs';
import { mixPose233, posePosition233 } from '../frontend/src/experience/hotspots233/hotspots233.logic.mjs';
import { showroomJourney241, showroomOverview241, showroomPixelRatio241 } from '../frontend/src/experience/hotspots233/showroom241.mjs';

const bounds = { min: [-.52, 0, -2], max: [.52, 2.13, 2] };

test('Showroom overview fits stock model bounds on narrow and wide viewports', () => {
  for (const aspect of [.88, 1.4, 2.65]) {
    const camera = new THREE.PerspectiveCamera(35, aspect, .04, 60);
    const pose = showroomOverview241(bounds, aspect);
    camera.position.fromArray(posePosition233(pose));
    camera.lookAt(new THREE.Vector3(...pose.target));
    camera.updateMatrixWorld(true);
    for (const corner of boundsCorners23(bounds.min, bounds.max)) {
      const p = new THREE.Vector3(...corner).project(camera);
      assert.ok(Math.abs(p.x) < .9 && Math.abs(p.y) < .9 && Math.abs(p.z) < 1, `${aspect} ${p.toArray()}`);
    }
  }
});

test('DPR stays device- and area-bounded at representative viewport sizes', () => {
  assert.equal(showroomPixelRatio241(1300, 740, 1), 1);
  assert.equal(showroomPixelRatio241(390, 420, 3, true), 1.25);
  for (const [width, height, budget, compact] of [[1440, 900, 1_750_000, false], [2300, 1120, 1_750_000, false], [980, 900, 900_000, true]]) {
    const ratio = showroomPixelRatio241(width, height, 2, compact);
    assert.ok(width * height * ratio ** 2 <= budget);
  }
});

test('Short motion uses a safe direct leg and a far-side focus routes around the vehicle', () => {
  const overview = showroomOverview241(bounds, 1.6);
  assert.deepEqual(showroomJourney241(overview, overview, bounds), []);
  const nearby = { ...overview, theta: overview.theta + .18 };
  assert.equal(showroomJourney241(overview, nearby, bounds).length, 1);

  const opposite = { ...overview, radius: 1.3, target: [0, 1, 0], theta: overview.theta + Math.PI };
  const path = showroomJourney241(overview, opposite, bounds);
  assert.equal(path.length, 3);
  assert.deepEqual(path.at(-1).to, opposite);
  const center = bounds.min.map((n, i) => (n + bounds.max[i]) / 2);
  const radius = Math.hypot(...bounds.min.map((n, i) => n - bounds.max[i])) / 2;
  for (let n = 0; n <= 20; n++) {
    const point = posePosition233(mixPose233(path[0].to, path[1].to, n / 20));
    assert.ok(Math.hypot(...point.map((v, i) => v - center[i])) > radius + .1);
  }
});
