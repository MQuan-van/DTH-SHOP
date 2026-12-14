import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import postcss from 'postcss';
import { NVX_MODELS, NVX_STAGE } from '../frontend/src/shop/discovery174/nvx3d/nvx3d.config.mjs';
import { modelSpec22A } from '../frontend/src/shop/account22a/account22a.logic.mjs';
import { vehicleBinding, vehicleSource, fetchVehicleBytes, GARAGE_SCENE_LIMITS, sceneActivity, garageFrame, workspaceFrame } from '../frontend/src/shop/account/accountA/vehicleScene.logic.mjs';
import { captureCameraPose, restoreCameraPose } from '../frontend/src/shop/account/accountA/camera-pose.logic.mjs';

const vehicle = version => ({ id: `yamaha-nvx-v${version}`, make: 'Yamaha', model: `NVX V${version}` });
const revision = '12345678-1234-1234-1234-123456789abc';
const published = version => ({ id: `yamaha-nvx-v${version}`, file: `api/shop/ai-assets/models/v${version}.glb?rev=${revision}`, rotation: [.1, .2, .3] });

test('actual catalog records bind through current config with no fabricated V1 model', () => {
  assert.equal(vehicleBinding(vehicle(1)), null);
  for (const version of [2, 3]) {
    const record = vehicle(version), spec = modelSpec22A(record, NVX_MODELS);
    const binding = vehicleBinding(record, spec);
    assert.equal(binding.id, record.id);
    assert.equal(binding.file, NVX_MODELS[record.id].file);
    assert.equal(binding.url, `/${spec.file}`);
    assert.deepEqual(binding.rotation, spec.rotation);
  }
  assert.equal(GARAGE_SCENE_LIMITS.bytes, NVX_STAGE.maxModelBytes);
  assert.equal(GARAGE_SCENE_LIMITS.timeout, NVX_STAGE.fetchTimeoutMs);
});

test('published binding keeps exact version, revision and authored orientation', () => {
  for (const version of [1, 2, 3]) {
    const spec = published(version), binding = vehicleBinding(vehicle(version), spec);
    assert.equal(binding.published, true);
    assert.equal(binding.file, spec.file);
    assert.deepEqual(binding.rotation, [.1, .2, .3]);
    assert.ok(binding.key.includes(spec.file));
  }
  assert.notEqual(vehicleSource(published(3)).key, vehicleSource({ ...published(3), file: published(3).file.replace(revision, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') }).key);
});

test('wrong versions, nonmanifest URLs and invalid orientation are rejected', () => {
  assert.throws(() => vehicleBinding(vehicle(1), modelSpec22A(vehicle(3), NVX_MODELS)), /identity/);
  for (const file of ['models/nvx/nvx-v3.glb', published(3).file, 'https://example.com/model.glb', '/api/shop/ai-assets/models/v1.glb?rev=' + revision, 'api/shop/ai-assets/models/v1.glb?rev=wrong']) {
    assert.throws(() => vehicleSource({ id: vehicle(1).id, file }), /source/);
  }
  assert.throws(() => vehicleSource({ ...published(2), rotation: [0, Infinity, 0] }), /orientation/);
  assert.throws(() => vehicleBinding({ id: 'some-other-vehicle' }, published(2)), /recognized/);
});

test('published fetch uses same-origin credentials and preserves the byte budget', async () => {
  const source = vehicleSource(published(2));
  let request;
  const result = await fetchVehicleBytes(source, { fetcher: async (url, options) => {
    request = { url, options };
    return { ok: true, headers: new Headers(), arrayBuffer: async () => Uint8Array.from([1, 2, 3]).buffer };
  } });
  assert.deepEqual([...result], [1, 2, 3]);
  assert.equal(request.url, source.url);
  assert.equal(request.options.credentials, 'same-origin');
  assert.equal(request.options.redirect, 'error');
  let cancelled = false;
  await assert.rejects(fetchVehicleBytes(source, { fetcher: async () => ({ ok: true, headers: new Headers({ 'content-length': String(GARAGE_SCENE_LIMITS.bytes + 1) }), body: { cancel: () => { cancelled = true; } } }) }), /128 MiB/);
  assert.equal(cancelled, true);
  await assert.rejects(fetchVehicleBytes({ ...source, url: 'https://example.com/asset.glb' }), /URL/);
});

test('streamed published fetch stops an excessive body before allocating its payload', async () => {
  let cancelled = false, released = false;
  await assert.rejects(fetchVehicleBytes(vehicleSource(published(3)), { fetcher: async () => ({
    ok: true, headers: new Headers(), body: { getReader: () => ({
      read: async () => ({ done: false, value: { byteLength: GARAGE_SCENE_LIMITS.bytes + 1 } }),
      cancel: async () => { cancelled = true; }, releaseLock: () => { released = true; },
    }) },
  }) }), /128 MiB/);
  assert.equal(cancelled, true);
  assert.equal(released, true);
});

test('camera restoration is exact for one decoded model and rejects stale identity', () => {
  const camera = new THREE.PerspectiveCamera(34, 1.7, .01, 100);
  camera.position.set(3.34, 2.5, -4.2); camera.zoom = 1.4;
  const controls = { target: new THREE.Vector3(.1, .8, -.2), minDistance: 2, maxDistance: 15, minPolarAngle: .3, maxPolarAngle: 1.5, rotateSpeed: .65, dampingFactor: .09, enableZoom: false, enablePan: false, update() { camera.position.x += .1; } };
  camera.lookAt(controls.target); camera.updateMatrixWorld(true);
  const binding = { key: vehicleSource(published(3)).key, serial: 4 };
  const pose = captureCameraPose(camera, controls, binding, true);
  camera.position.set(5, 8, 9); camera.zoom = .8; controls.target.set(1, 1, 1);
  const previous = camera.position.toArray();
  assert.equal(restoreCameraPose(camera, controls, pose, { ...binding, serial: 5 }), null);
  assert.deepEqual(camera.position.toArray(), previous);
  assert.ok(restoreCameraPose(camera, controls, pose, binding));
  assert.deepEqual(camera.position.toArray(), pose.position);
  assert.deepEqual(camera.quaternion.toArray(), pose.quaternion);
  assert.deepEqual(controls.target.toArray(), pose.target);
  assert.equal(camera.zoom, pose.zoom);
  assert.equal(controls.enableDamping, false);
});

test('scene suspends for dialogs and visibility gates while reduced motion keeps manual controls', () => {
  for (const gate of [{ active: false }, { hidden: true }, { blocked: true }]) assert.deepEqual(sceneActivity({ ...gate, inspect: true }), { render: false, interactive: false, idle: false, parallax: false });
  assert.deepEqual(sceneActivity({ reduced: true, inspect: true }), { render: true, interactive: true, idle: false, parallax: false });
  assert.deepEqual(sceneActivity({ typing: true }), { render: true, interactive: false, idle: false, parallax: false });
});

test('direct data views allow first-load and resize frames without ambient or camera interaction work', () => {
  const parked = { render: true, interactive: false, idle: false, parallax: false };
  for (const hasAsset of [false, true]) {
    // Demand remains available both before the GLB arrives and after a viewport
    // resize; no idle or pointer source can schedule a continuous data-view loop.
    assert.deepEqual(sceneActivity({ workMode: true, inspect: true, hasAsset }), parked);
  }
  for (const gate of [{ active: false }, { hidden: true }, { blocked: true }]) {
    assert.deepEqual(sceneActivity({ workMode: true, ...gate }), { render: false, interactive: false, idle: false, parallax: false });
  }
});

test('fit interpolation remains finite at desktop and mobile aspect ratios', () => {
  const bounds = { min: [-2, 0, -.5], max: [2, 1.8, .5] };
  const from = garageFrame(bounds, 16 / 9);
  for (const aspect of [16 / 9, 390 / 560]) {
    const to = garageFrame(bounds, aspect);
    for (const progress of [0, .25, .5, .75, 1]) {
      const pose = workspaceFrame(from, to, progress, bounds, aspect);
      assert.ok([pose.radius, pose.theta, pose.phi, ...pose.target].every(Number.isFinite));
      assert.ok(pose.radius >= garageFrame(bounds, aspect, pose).radius);
    }
  }
});

test('all CSS selectors belong to Account A and shipping modules import no demos', () => {
  const base = new URL('../frontend/src/shop/account/accountA/', import.meta.url);
  for (const file of ['account-a.css', 'account-motion.css']) {
    const css = postcss.parse(fs.readFileSync(new URL(file, base), 'utf8'));
    css.walkRules(rule => {
      if (rule.parent.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
      for (const selector of rule.selectors) assert.ok(selector.startsWith('.account-a'), selector);
    });
  }
  for (const file of ['VehicleScene.jsx', 'vehicleScene.logic.mjs', 'camera-pose.logic.mjs', 'useAccountMotion.js']) {
    const source = fs.readFileSync(new URL(file, base), 'utf8');
    assert.doesNotMatch(source, /(?:from|import)\s*['"][^'"]*(?:demos\/|account-workspace-20261202|frontend\/src)/);
  }
});
