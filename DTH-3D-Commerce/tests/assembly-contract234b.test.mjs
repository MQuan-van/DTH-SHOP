import assert from 'node:assert/strict';
import test from 'node:test';
import { STOCK_ISOLATION_SCHEMA234B, validateAssemblyContract234b } from '../shared/assembly-contract234b.mjs';
import {
  CALIBRATION_NORMALIZATION242, CALIBRATION_ORIENTATION242, CALIBRATION_SLOT242,
  createCalibration242, editCalibration242, reviewCalibration242,
} from '../shared/mount-calibration242.mjs';
import { MOUNT_SPACE234, createMountDraft234 } from '../shared/mounting234.mjs';

// Synthetic identities, nodes and transforms. These fixtures authorize no real GLB.
function fixture({ isolated = true, mode = 'replace', reviewed = true } = {}) {
  const vehicle = {
    id: 'yamaha-nvx-v2', assetUrl: '/api/shop/ai-assets/models/v2.glb?rev=4400b2a5-7e0a-44e6-bbb5-67fff6de755a',
    sha256: 'a'.repeat(64), rotationXYZ: [0, Math.PI / 2, 0],
  };
  const product = { id: 'pair-fixture', assetUrl: '/models/test/pair.glb', sha256: 'b'.repeat(64), category: 'suspension' };
  const frame = {
    coordinateFrame: MOUNT_SPACE234,
    normalizationRevision: CALIBRATION_NORMALIZATION242,
    orientationRevision: CALIBRATION_ORIENTATION242,
  };
  const context = { vehicle, product, ...frame, nodeIndices: [0, 1, 3, 9], stockClassification: 'merged' };
  let profile = createCalibration242(context);
  if (isolated) {
    context.stockClassification = 'separable';
    context.stockIsolation = {
      schemaVersion: STOCK_ISOLATION_SCHEMA234B, vehicle: structuredClone(vehicle), slotId: CALIBRATION_SLOT242,
      ...frame, nodeIndices: [3, 1],
      review: { reviewer: 'Fixture reviewer', evidence: 'Fixture scene contains two distinct stock shock nodes.', reviewedAt: '2026-11-11T00:00:00.000Z' },
    };
    profile.stock = {
      classification: 'separable',
      nodeRefs: [1, 3].map(nodeIndex => ({ assetSha256: vehicle.sha256, nodeIndex })),
      review: { kind: 'visual-only', note: 'Checked stock suspension nodes in this fixture.' },
    };
  }
  profile = editCalibration242(profile, {
    position: [7, -2, .5], quaternion: [0, 0, Math.sin(.31), Math.cos(.31)], scale: .0625,
  }, context);
  if (reviewed) profile = reviewCalibration242(profile, 'Checked both sides of the fixture.', context);
  return { request: { mode, profile }, context };
}

test('maps reviewed schema v2 to one source-space quaternion transform and the reviewed stock indices', () => {
  const { request, context } = fixture();
  const before = structuredClone({ request, context });
  const assembly = validateAssemblyContract234b(request, context);
  assert.deepEqual(assembly, {
    mode: 'replace', slotId: 'suspension-rear', vehicle: context.vehicle, product: context.product,
    attachment: request.profile.attachment, stockNodeIndices: [1, 3],
  });
  assembly.attachment.position[0] = 42;
  assembly.vehicle.rotationXYZ[0] = 23;
  assembly.stockNodeIndices.length = 0;
  assert.deepEqual({ request, context }, before);
});

test('reviewed merged geometry only supports an overlay with no hide selectors', () => {
  const { request, context } = fixture({ isolated: false, mode: 'overlay' });
  assert.deepEqual(validateAssemblyContract234b(request, context).stockNodeIndices, []);
  assert.throws(() => validateAssemblyContract234b({ ...request, mode: 'replace' }, context), /isolation manifest/);
  assert.throws(() => validateAssemblyContract234b({ ...request, mode: 'unknown' }, context), /Assembly mode/);
});

test('a valid separable profile can overlay without applying its stock selectors', () => {
  const { request, context } = fixture({ mode: 'overlay' });
  assert.deepEqual(validateAssemblyContract234b(request, context).stockNodeIndices, []);
  const { stockIsolation, ...missingIsolation } = context;
  assert.throws(() => validateAssemblyContract234b(request, missingIsolation), /separately reviewed/);
  assert.throws(() => validateAssemblyContract234b({ ...request, stockIsolation }, missingIsolation), /request fields/);
});

test('rejects older Euler definitions and visually unreviewed quaternion profiles', () => {
  const { request, context } = fixture({ reviewed: false });
  const legacy = createMountDraft234({ vehicle: context.vehicle, product: context.product, mountId: CALIBRATION_SLOT242 });
  assert.throws(() => validateAssemblyContract234b({ ...request, profile: legacy }, context), /quaternion calibration schema v2/);
  assert.throws(() => validateAssemblyContract234b(request, context), /reviewed visual calibration/);
});

test('rejects stale or wrong vehicle and product identities and unsupported coordinate revisions', () => {
  const { request, context } = fixture();
  for (const patch of [
    { vehicle: { ...context.vehicle, id: 'yamaha-nvx-v3' } },
    { vehicle: { ...context.vehicle, sha256: 'd'.repeat(64) } },
    { vehicle: { ...context.vehicle, rotationXYZ: [0, 0, 0] } },
    { product: { ...context.product, id: 'other-product' } },
    { product: { ...context.product, assetUrl: '/models/test/different-pair.glb' } },
    { product: { ...context.product, sha256: 'd'.repeat(64) } },
    { coordinateFrame: 'display-root' },
    { normalizationRevision: undefined },
    { orientationRevision: 'nvx-config-v0' },
  ]) assert.throws(() => validateAssemblyContract234b(request, { ...context, ...patch }));
});

test('refuses invalid transforms, duplicated shock pairs and unproven stock selectors', () => {
  for (const change of [
    profile => { profile.attachment.quaternion = [0, 0, 0, 2]; },
    profile => { profile.attachment.scale = 0; },
    profile => { profile.partInstance.count = 2; },
    profile => { profile.stock.nodeRefs = [{ assetSha256: profile.vehicle.sha256, nodeIndex: 9 }]; },
    profile => { profile.stock.nodeRefs[0].assetSha256 = 'd'.repeat(64); },
  ]) {
    const { request, context } = fixture();
    change(request.profile);
    assert.throws(() => validateAssemblyContract234b(request, context));
  }
  const { request, context } = fixture();
  assert.throws(() => validateAssemblyContract234b(request, { ...context, nodeIndices: [0, 3] }), /does not exist/);
  assert.throws(() => validateAssemblyContract234b(request, { ...context, nodeIndices: [0, 1, 3, 1] }), /ambiguous/);
});

test('requires a versioned, independent isolation manifest with concrete review evidence', () => {
  for (const change of [
    manifest => { manifest.schemaVersion = 2; },
    manifest => { manifest.vehicle.assetUrl = '/models/nvx/nvx-v2.glb'; },
    manifest => { manifest.slotId = 'suspension-front'; },
    manifest => { manifest.normalizationRevision = 'other'; },
    manifest => { manifest.review.reviewer = ''; },
    manifest => { manifest.review.evidence = '   '; },
    manifest => { manifest.review.reviewedAt = '2026-11-11'; },
    manifest => { manifest.nodeIndices = [1, 1]; },
    manifest => { manifest.nodeIndices = new Array(1); },
    manifest => { manifest.nodeIndices = [1, 9]; },
  ]) {
    const { request, context } = fixture();
    change(context.stockIsolation);
    assert.throws(() => validateAssemblyContract234b(request, context));
  }
});
