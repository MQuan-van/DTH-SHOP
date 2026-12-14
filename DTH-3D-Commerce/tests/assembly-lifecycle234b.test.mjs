import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, Quaternion, Scene, Texture, Vector3 } from 'three';
import { createAssemblyLifecycle234b } from '../frontend/src/experience/mounting234/assemblyLifecycle234b.mjs';
import { CALIBRATION_NORMALIZATION242, CALIBRATION_ORIENTATION242 } from '../shared/mount-calibration242.mjs';
import { MOUNT_SPACE234 } from '../shared/mounting234.mjs';

// Synthetic geometry and transforms. These values say nothing about real NVX assets.
const vehicle = { id: 'yamaha-nvx-v2', assetUrl: '/models/nvx/nvx-v2.glb', sha256: 'a'.repeat(64), rotationXYZ: [0, Math.PI / 2, 0] };
const product = { id: 'fixture-shock-pair', assetUrl: '/models/test/shock-pair.glb', sha256: 'b'.repeat(64), category: 'suspension' };
const revisions = { normalizationRevision: CALIBRATION_NORMALIZATION242, orientationRevision: CALIBRATION_ORIENTATION242 };
const slotId = 'suspension-rear';
const review = { kind: 'visual-only', note: 'Synthetic box fixture.' };
const attachment = {
  position: [.5, 1, -.3],
  quaternion: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), .7).toArray(),
  scale: .4,
};

function profile({ separable = true } = {}) {
  return {
    schemaVersion: 2,
    vehicleId: vehicle.id,
    productId: product.id,
    slotId,
    vehicle,
    product,
    coordinateFrame: MOUNT_SPACE234,
    units: 'scene-units',
    display: { space: 'normalized-stage-4-v1', ...revisions, rotationXYZ: vehicle.rotationXYZ },
    attachment,
    partInstance: { id: 'whole-asset-1', scope: 'whole-asset', count: 1, pivot: 'part-source-origin-v1' },
    stock: separable
      ? { classification: 'separable', nodeRefs: [{ nodeIndex: 1, assetSha256: vehicle.sha256 }], review }
      : { classification: 'merged', nodeRefs: [], review: null },
    calibrationStatus: 'reviewed',
    review,
    notes: '',
    physicalCompatibility: 'not-assessed',
  };
}

function mesh() {
  return new Mesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial());
}

function vehicleScene(binding = vehicle) {
  const scene = new Scene();
  const display = new Group();
  display.rotation.fromArray([...binding.rotationXYZ, 'XYZ']);
  display.position.set(2, .6, -1);
  display.scale.setScalar(2.4);
  const sourceRoot = new Group();
  const vehicleRoot = new Group();
  const body = mesh();
  const stock = new Group();
  stock.add(mesh(), mesh());
  vehicleRoot.add(body, stock);
  sourceRoot.add(vehicleRoot);
  display.add(sourceRoot);
  scene.add(display);
  return {
    scene, display, body, stock, sourceRoot, vehicleRoot, binding, ...revisions,
    nodeIndices: [1],
    resolveStockNode: index => index === 1 ? stock : null,
    stockIsolation: {
      schemaVersion: 1, vehicle: binding, slotId, coordinateFrame: MOUNT_SPACE234, ...revisions,
      nodeIndices: [1], review: { reviewer: 'Fixture reviewer', evidence: 'Separate fixture meshes.', reviewedAt: '2026-11-11T00:00:00.000Z' },
    },
  };
}

function ownedAsset(binding = product) {
  const root = new Group();
  root.position.set(.1, .2, .3);
  const left = mesh();
  const right = mesh();
  right.position.set(0, 0, 1);
  root.add(left, right);
  let releases = 0;
  return {
    root, binding, ownership: 'exclusive',
    get releases() { return releases; },
    dispose() {
      releases++;
      root.traverse(object => { object.geometry?.dispose(); object.material?.dispose(); });
    },
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const request = { mode: 'replace', profile: profile(), productBinding: product };

test('attaches the original pair once under the same renderer source and restores stock exactly', async () => {
  const fixture = vehicleScene();
  const owned = ownedAsset();
  const phases = [];
  let borrowedDisposals = 0;
  fixture.vehicleRoot.traverse(object => object.geometry?.addEventListener('dispose', () => borrowedDisposals++));
  const controller = createAssemblyLifecycle234b({ loadOwnedPart: async () => owned, onChange: state => phases.push(state.phase) });
  assert.equal(controller.state().phase, 'unavailable');
  controller.setVehicle(fixture);
  const worldOrigin = fixture.display.localToWorld(new Vector3(...attachment.position));
  const rawPosition = owned.root.position.clone();
  assert.deepEqual(await controller.attach(request), { status: 'attached', mode: 'replace', physical: 'not-assessed' });
  assert.equal(fixture.sourceRoot.parent, fixture.display);
  assert.equal(fixture.display.parent, fixture.scene);
  assert.equal(fixture.sourceRoot.children[0], fixture.vehicleRoot);
  assert.equal(fixture.sourceRoot.children[1], owned.root.parent);
  assert.equal(owned.root.children.length, 2);
  assert.ok(owned.root.position.equals(rawPosition));
  const mounted = owned.root.parent;
  assert.ok(mounted.getWorldPosition(new Vector3()).distanceTo(worldOrigin) < 1e-10);
  assert.ok(mounted.quaternion.angleTo(new Quaternion(...attachment.quaternion)) < 1e-7);
  assert.ok(mounted.getWorldScale(new Vector3()).distanceTo(new Vector3(.96, .96, .96)) < 1e-10);
  assert.equal(fixture.body.visible, true);
  assert.equal(fixture.stock.visible, false);
  controller.remove();
  controller.remove();
  controller.dispose();
  controller.dispose();
  assert.deepEqual(fixture.sourceRoot.children, [fixture.vehicleRoot]);
  assert.equal(fixture.stock.visible, true);
  assert.equal(owned.releases, 1);
  assert.equal(borrowedDisposals, 0);
  assert.deepEqual(phases, ['stock', 'loading', 'attached', 'stock', 'stock', 'disposed']);
});

test('an overlay leaves merged stock intact and replacement requires independent isolation', async () => {
  const fixture = { ...vehicleScene(), stockIsolation: null };
  let loads = 0;
  const controller = createAssemblyLifecycle234b({ loadOwnedPart: async () => { loads++; return ownedAsset(); } });
  controller.setVehicle(fixture);
  await assert.rejects(controller.attach({ ...request, stockIsolation: vehicleScene().stockIsolation }), /isolation manifest/);
  assert.equal(loads, 0);
  const result = await controller.attach({ ...request, mode: 'overlay', profile: profile({ separable: false }) });
  assert.equal(result.mode, 'overlay');
  assert.equal(fixture.stock.visible, true);
  assert.equal(fixture.body.visible, true);
  controller.dispose();
});

test('previously hidden stock keeps its baseline across replacement, overlay and removal', async () => {
  const fixture = vehicleScene();
  fixture.stock.visible = false;
  const assets = [ownedAsset(), ownedAsset(), ownedAsset()];
  let loads = 0;
  const controller = createAssemblyLifecycle234b({ loadOwnedPart: async () => assets[loads++] });
  controller.setVehicle(fixture);
  await controller.attach(request);
  await controller.attach(request);
  await controller.attach({ ...request, mode: 'overlay' });
  assert.equal(fixture.stock.visible, false);
  assert.deepEqual(assets.map(asset => asset.releases), [1, 1, 0]);
  controller.remove();
  assert.equal(fixture.stock.visible, false);
  assert.deepEqual(assets.map(asset => asset.releases), [1, 1, 1]);
  controller.dispose();
});

test('switching or clearing a vehicle cancels pending load and disposes a late owned parse once', async () => {
  const fixture = vehicleScene();
  const another = vehicleScene({ ...vehicle, id: 'yamaha-nvx-v3', assetUrl: '/models/nvx/nvx-v3.glb' });
  const late = deferred();
  const asset = ownedAsset();
  const mounted = ownedAsset();
  let loads = 0;
  let signal;
  const controller = createAssemblyLifecycle234b({ loadOwnedPart: async (_, options) => {
    if (++loads === 1) return mounted;
    signal = options.signal;
    return late.promise;
  } });
  controller.setVehicle(fixture);
  await controller.attach(request);
  assert.equal(fixture.stock.visible, false);
  const inFlight = controller.attach(request);
  controller.setVehicle(another);
  assert.equal(signal.aborted, true);
  assert.equal(mounted.releases, 1);
  assert.equal(fixture.stock.visible, true);
  late.resolve(asset);
  assert.equal((await inFlight).status, 'stale');
  assert.equal(asset.releases, 1);
  assert.deepEqual(fixture.sourceRoot.children, [fixture.vehicleRoot]);
  assert.deepEqual(another.sourceRoot.children, [another.vehicleRoot]);
  assert.equal(fixture.stock.visible, true);
  assert.equal(controller.state().vehicleId, another.binding.id);
  controller.setVehicle(null);
  assert.equal(controller.state().phase, 'unavailable');
  controller.dispose();
});

test('superseding a pending attach uses the last request and releases an older parse', async () => {
  const fixture = vehicleScene();
  const waiting = [deferred(), deferred()];
  const signals = [];
  const first = ownedAsset();
  const second = ownedAsset();
  const controller = createAssemblyLifecycle234b({ loadOwnedPart: (_, { signal }) => waiting[signals.push(signal) - 1].promise });
  controller.setVehicle(fixture);
  const earlier = controller.attach(request);
  const later = controller.attach({ ...request, mode: 'overlay' });
  assert.equal(signals[0].aborted, true);
  waiting[1].resolve(second);
  assert.equal((await later).mode, 'overlay');
  waiting[0].resolve(first);
  assert.equal((await earlier).status, 'stale');
  assert.equal(first.releases, 1);
  assert.equal(second.releases, 0);
  assert.equal(fixture.stock.visible, true);
  controller.dispose();
  assert.equal(second.releases, 1);
});

test('wrong product, vehicle, source revision and invalid transforms fail before loading', async () => {
  const fixture = vehicleScene();
  let loads = 0;
  const controller = createAssemblyLifecycle234b({ loadOwnedPart: async () => { loads++; return ownedAsset(); } });
  controller.setVehicle(fixture);
  await assert.rejects(controller.attach({ ...request, productBinding: { ...product, id: 'different-product' } }), /Product identity/);
  await assert.rejects(controller.attach({ ...request, productBinding: { ...product, sha256: 'c'.repeat(64) } }), /Product identity/);
  await assert.rejects(controller.attach({ ...request, profile: { ...request.profile, vehicleId: 'yamaha-nvx-v3' } }), /Vehicle identity/);
  await assert.rejects(controller.attach({ ...request, profile: { ...request.profile, attachment: { ...attachment, quaternion: [0, 0, 0, 0] } } }), /quaternion/);
  controller.setVehicle({ ...fixture, orientationRevision: 'wrong-revision' });
  await assert.rejects(controller.attach(request), /coordinate|orientation/);
  assert.equal(loads, 0);
  controller.dispose();
});

test('hash mismatch or attachment error leaves the previous assembly and stock state intact', async () => {
  const fixture = vehicleScene();
  const assets = [ownedAsset(), ownedAsset({ ...product, sha256: 'c'.repeat(64) }), ownedAsset()];
  let loads = 0;
  const controller = createAssemblyLifecycle234b({ loadOwnedPart: async () => assets[loads++] });
  controller.setVehicle(fixture);
  await controller.attach(request);
  const previous = assets[0].root.parent;
  await assert.rejects(controller.attach(request), /calibrated asset bytes/);
  const failAdd = () => { throw new Error('Synthetic stage attachment failure'); };
  fixture.sourceRoot.addEventListener('childadded', failAdd);
  await assert.rejects(controller.attach({ ...request, mode: 'overlay' }), /Synthetic stage attachment failure/);
  fixture.sourceRoot.removeEventListener('childadded', failAdd);
  assert.deepEqual(fixture.sourceRoot.children, [fixture.vehicleRoot, previous]);
  assert.deepEqual(assets.map(asset => asset.releases), [0, 1, 1]);
  assert.equal(fixture.stock.visible, false);
  assert.equal(controller.state().mode, 'replace');
  assert.equal(controller.state().phase, 'error');
  controller.remove();
  assert.equal(fixture.stock.visible, true);
  assert.equal(assets[0].releases, 1);
  controller.dispose();
});

test('refuses scene roots, foreign nodes or hiding every visible mesh despite renderer helpers', async () => {
  const fixture = vehicleScene();
  let loads = 0;
  const controller = createAssemblyLifecycle234b({ loadOwnedPart: async () => { loads++; return ownedAsset(); } });
  for (const invalid of [fixture.sourceRoot, fixture.vehicleRoot, mesh(), new Group()]) {
    controller.setVehicle({ ...fixture, resolveStockNode: () => invalid });
    await assert.rejects(controller.attach(request), /Stock node identities/);
  }
  fixture.stock.visible = false;
  fixture.sourceRoot.add(mesh()); // A stage helper cannot count as vehicle geometry.
  controller.setVehicle({ ...fixture, resolveStockNode: () => fixture.body });
  await assert.rejects(controller.attach(request), /hide the whole visible vehicle/);
  assert.equal(loads, 0);
  assert.equal(fixture.body.visible, true);
  controller.dispose();
});

test('never releases borrowed or previously claimed resources masquerading as exclusive', async () => {
  const fixture = vehicleScene();
  const texture = new Texture({ data: new Uint8Array(4), width: 1, height: 1 });
  fixture.body.material.map = texture;
  const aliased = ownedAsset();
  aliased.root.children[0].material.map = texture.clone();
  const owned = ownedAsset();
  const assets = [aliased, owned, { ...owned }];
  let loads = 0;
  const controller = createAssemblyLifecycle234b({ loadOwnedPart: async () => assets[loads++] });
  controller.setVehicle(fixture);
  await assert.rejects(controller.attach(request), /borrowed or already claimed/);
  assert.equal(aliased.releases, 0);
  await controller.attach(request);
  await assert.rejects(controller.attach(request), /fresh unparented/);
  assert.equal(owned.releases, 0);
  controller.dispose();
  assert.equal(owned.releases, 1);
});

test('disposal cancels an in-flight request even if the loader later returns an old borrowed vehicle', async () => {
  const fixture = vehicleScene();
  const late = deferred();
  let releases = 0;
  const controller = createAssemblyLifecycle234b({ loadOwnedPart: () => late.promise });
  controller.setVehicle(fixture);
  const attaching = controller.attach(request);
  controller.dispose();
  late.resolve({ root: fixture.scene, binding: product, ownership: 'exclusive', dispose() { releases++; } });
  assert.equal((await attaching).status, 'stale');
  assert.equal(releases, 0);
  assert.equal(fixture.vehicleRoot.parent, fixture.sourceRoot);
  assert.equal(controller.state().phase, 'disposed');
});
