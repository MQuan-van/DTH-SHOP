import {
  CALIBRATION_NORMALIZATION242, CALIBRATION_ORIENTATION242, CALIBRATION_SCHEMA242, CALIBRATION_SLOT242,
  validateCalibration242,
} from './mount-calibration242.mjs';
import { MOUNT_SPACE234, sameAssetBinding234 } from './mounting234.mjs';

export const STOCK_ISOLATION_SCHEMA234B = 1;

function exactFields(value, fields, title) {
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value)) ||
    Object.keys(value).length !== fields.length || !fields.every(field => Object.hasOwn(value, field))) {
    throw new TypeError(`Invalid ${title} fields.`);
  }
}

function reviewText(value, limit) {
  return typeof value === 'string' && value.length <= limit && value.trim().length > 0;
}

function isolationNodeIndices(isolation, context) {
  exactFields(isolation, [
    'schemaVersion', 'vehicle', 'slotId', 'coordinateFrame', 'normalizationRevision', 'orientationRevision',
    'nodeIndices', 'review',
  ], 'stock isolation manifest');
  if (isolation.schemaVersion !== STOCK_ISOLATION_SCHEMA234B || isolation.slotId !== CALIBRATION_SLOT242 ||
    isolation.coordinateFrame !== context.coordinateFrame ||
    isolation.normalizationRevision !== context.normalizationRevision ||
    isolation.orientationRevision !== context.orientationRevision ||
    !sameAssetBinding234(isolation.vehicle, context.vehicle, 'vehicle')) {
    throw new TypeError('Stock isolation manifest must match the loaded vehicle bytes, slot and coordinate revisions.');
  }
  const { review, nodeIndices } = isolation;
  exactFields(review, ['reviewer', 'evidence', 'reviewedAt'], 'stock isolation review');
  const timestamp = typeof review.reviewedAt === 'string' ? Date.parse(review.reviewedAt) : NaN;
  if (!reviewText(review.reviewer, 120) || !reviewText(review.evidence, 2000) ||
    !Number.isFinite(timestamp) || new Date(timestamp).toISOString() !== review.reviewedAt) {
    throw new TypeError('Stock isolation needs a named reviewer, evidence and an ISO timestamp.');
  }
  if (!Array.isArray(nodeIndices) || !nodeIndices.length || nodeIndices.length > 32 ||
    Array.from(nodeIndices).some(index => !Number.isSafeInteger(index) || index < 0 || index > 100000) ||
    new Set(nodeIndices).size !== nodeIndices.length) {
    throw new TypeError('Stock isolation needs unique glTF node indices.');
  }
  return new Set(nodeIndices);
}

/**
 * Adapt the Admin v2 attachment directly into the vehicle source frame. Euler v1
 * definitions have two transforms and require separate authoring before use here.
 * The caller supplies identities measured for this load and a separately reviewed
 * isolation manifest from trusted project configuration. The scene must still
 * resolve the declared indices and verify that some visible stock remains.
 */
export function validateAssemblyContract234b(request, context) {
  exactFields(request, ['mode', 'profile'], 'assembly request');
  const { mode, profile } = request;
  if (mode !== 'overlay' && mode !== 'replace') throw new TypeError('Assembly mode must be overlay or replace.');
  if (profile?.schemaVersion !== CALIBRATION_SCHEMA242) {
    throw new TypeError('Assembly requires the Admin quaternion calibration schema v2.');
  }
  if (context?.coordinateFrame !== MOUNT_SPACE234 ||
    context.normalizationRevision !== CALIBRATION_NORMALIZATION242 ||
    context.orientationRevision !== CALIBRATION_ORIENTATION242 || !Array.isArray(context.nodeIndices)) {
    throw new TypeError('Assembly needs the loaded source, normalization and orientation revisions and node identities.');
  }

  const isolation = context.stockIsolation == null ? null : isolationNodeIndices(context.stockIsolation, context);
  if (!isolation && (mode === 'replace' || profile.stock?.classification === 'separable')) {
    throw new TypeError('Separable stock needs a separately reviewed, asset-bound isolation manifest.');
  }
  const calibration = validateCalibration242(profile, {
    ...context,
    stockClassification: isolation ? 'separable' : context.stockClassification ?? profile.stock?.classification,
  });
  if (calibration.calibrationStatus !== 'reviewed') throw new TypeError('Assembly needs reviewed visual calibration.');

  const nodeIndices = calibration.stock.nodeRefs.map(ref => ref.nodeIndex);
  if (isolation && (isolation.size !== nodeIndices.length || nodeIndices.some(index => !isolation.has(index)))) {
    throw new TypeError('Calibration stock references differ from the reviewed isolation manifest.');
  }
  return {
    vehicle: calibration.vehicle,
    product: calibration.product,
    slotId: calibration.slotId,
    attachment: calibration.attachment,
    stockNodeIndices: mode === 'replace' ? nodeIndices : [],
    mode,
  };
}
