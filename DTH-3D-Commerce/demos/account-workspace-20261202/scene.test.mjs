import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GARAGE_SCENE_LIMITS, WORKSPACE_MOTION, ambientAngles, dampScalar, garageFrame, projectedBounds, sceneActivity, vehicleBinding, vehicleSource, workspaceFrame } from './vehicleScene.logic.mjs';

const bounds = { min: [-2, 0, -.78], max: [2, 2.36, .78] };
function projected(pose, aspect) {
  const camera = new THREE.PerspectiveCamera(34, aspect, .01, 100);
  camera.position.setFromSphericalCoords(pose.radius, pose.phi, pose.theta).add(new THREE.Vector3(...pose.target));
  camera.lookAt(...pose.target); camera.updateMatrixWorld(true);
  return projectedBounds(bounds, point => new THREE.Vector3(...point).project(camera).toArray());
}
function assertFits(pose, aspect) {
  const result = projected(pose, aspect);
  assert.ok(result.min.every(value => value >= -1), JSON.stringify(result));
  assert.ok(result.max.every(value => value <= 1), JSON.stringify(result));
}

test('exact original vehicle identities cannot substitute product, publication, or another version', () => {
  assert.equal(vehicleBinding({ id: 'yamaha-nvx-v1', spec: { file: null } }), null);
  assert.throws(() => vehicleBinding({ id: 'yamaha-nvx-v2', spec: { id: 'yamaha-nvx-v3', file: 'models/nvx/nvx-v3.glb' } }), /identity/);
  for (const file of ['models/products/part.glb', 'api/shop/ai-assets/models/v2.glb?rev=any', '../nvx-v3.glb', 'https://example.com/nvx-v3.glb']) {
    assert.throws(() => vehicleSource({ id: 'yamaha-nvx-v3', file }), /original local/);
  }
  for (const version of [2, 3]) assert.equal(vehicleBinding({ id: `yamaha-nvx-v${version}`, spec: { file: `models/nvx/nvx-v${version}.glb` } }).key.split('|')[0], `yamaha-nvx-v${version}`);
  assert.throws(() => vehicleBinding({ id: 'unknown', spec: { file: null } }), /recognized/);
});

test('asset orientation is finite and cannot be silently replaced', () => {
  for (const rotation of [[0, 0], [0, NaN, 0], '0,0,0', [0, Infinity, 0]]) assert.throws(() => vehicleSource({ file: 'models/nvx/nvx-v2.glb', rotation }), /orientation/);
  const rotation = [.1, -.2, .3], source = vehicleSource({ file: 'models/nvx/nvx-v2.glb', rotation });
  source.rotation[0] = 5; assert.equal(rotation[0], .1);
  assert.equal(GARAGE_SCENE_LIMITS.bytes, 128 * 1024 * 1024);
});

test('right panels and typing park movement while preserving the visible renderer', () => {
  assert.deepEqual(sceneActivity({ blocked: true }), { render: true, interactive: false, idle: false, parallax: false });
  assert.deepEqual(sceneActivity({ typing: true }), { render: true, interactive: false, idle: false, parallax: false });
  assert.deepEqual(sceneActivity({ inspect: true }), { render: true, interactive: true, idle: false, parallax: false });
  assert.equal(sceneActivity({ inspect: true, typing: true }).interactive, false);
});

test('hidden, inactive and missing-asset states never schedule ambient work', () => {
  for (const gate of [{ hidden: true }, { active: false }]) assert.deepEqual(sceneActivity(gate), { render: false, interactive: false, idle: false, parallax: false });
  assert.deepEqual(sceneActivity({ hasAsset: false }), { render: true, interactive: false, idle: false, parallax: false });
  assert.deepEqual(sceneActivity({ reduced: true }), { render: true, interactive: false, idle: false, parallax: false });
  assert.equal(sceneActivity({ reduced: true, inspect: true }).interactive, true, 'reduced motion preserves deliberate Inspect controls');
});

test('idle and pointer motion are tiny, bounded, and disabled by the activity gate', () => {
  const activity = sceneActivity();
  for (let second = 0; second <= 60; second += .25) {
    const angles = ambientAngles(second, [20, -20], activity);
    assert.ok(Math.abs(angles.theta) <= WORKSPACE_MOTION.idleTheta + WORKSPACE_MOTION.pointerTheta + 1e-9);
    assert.ok(Math.abs(angles.phi) <= WORKSPACE_MOTION.idlePhi + WORKSPACE_MOTION.pointerPhi + 1e-9);
  }
  assert.notDeepEqual(ambientAngles(0, [0, 0], activity), ambientAngles(4, [0, 0], activity));
  for (const state of [{ reduced: true }, { typing: true }, { blocked: true }, { inspect: true }]) assert.deepEqual(ambientAngles(4, [1, 1], sceneActivity(state)), { theta: 0, phi: 0 });
});

test('camera settling is monotonic and reaches rest shortly after typing begins', () => {
  let value = .03;
  for (let frame = 0; frame < 30; frame++) {
    const next = dampScalar(value, 0, 1 / 60);
    assert.ok(next >= 0 && next <= value); value = next;
  }
  assert.equal(value, 0);
  assert.equal(dampScalar(.01, .03, 0), .01);
  assert.throws(() => dampScalar(NaN, 0, .016), /Invalid camera/);
});

test('hero, side panel and mobile rectangles contain actual bounds at ambient extremes', () => {
  for (const [width, height] of [[1440, 620], [1000, 620], [680, 580], [390, 390], [360, 220]]) {
    const aspect = width / height;
    for (const theta of [-.6, -.57, -.54]) for (const phi of [1.2685, 1.28, 1.2915]) assertFits(garageFrame(bounds, aspect, { theta, phi }), aspect);
  }
});

test('every resize interpolation step remains bounded in the current viewport', () => {
  const from = garageFrame(bounds, 1440 / 620), to = garageFrame(bounds, 680 / 580);
  for (let step = 0; step <= 20; step++) {
    const progress = step / 20, aspect = (1440 + (680 - 1440) * progress) / (620 + (580 - 620) * progress);
    assertFits(workspaceFrame(from, to, progress, bounds, aspect), aspect);
  }
  assert.deepEqual(workspaceFrame(from, to, 1, bounds, 680 / 580), to);
  const middle = workspaceFrame(from, to, .5, bounds, 1);
  assert.ok(middle.radius >= garageFrame(bounds, 1).radius);
  assert.equal(WORKSPACE_MOTION.resizeSeconds, .32);
});

test('Inspect framing takes the short angular path and can preserve a deliberate close view', () => {
  const from = { ...garageFrame(bounds, 2), theta: Math.PI - .1 }, to = { ...from, theta: -Math.PI + .1, radius: from.radius * .7 };
  const middle = workspaceFrame(from, to, .5, bounds, 2, false);
  assert.ok(Math.abs(middle.theta - Math.PI) < 1e-9);
  assert.ok(middle.radius < from.radius);
});
