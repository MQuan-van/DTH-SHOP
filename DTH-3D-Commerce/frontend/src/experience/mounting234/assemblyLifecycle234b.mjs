import { Group, Matrix4, Quaternion } from 'three';
import { validateAssemblyContract234b } from '../../../../shared/assembly-contract234b.mjs';
import { MOUNT_SPACE234, sameAssetBinding234, validateAssetBinding234 } from '../../../../shared/mounting234.mjs';
import { applyAttachment242 } from '../mountCalibration242/scene242.logic.mjs';

const identity = new Matrix4();
const identityRotation = new Quaternion();

function assertSourceFrame({ sourceRoot, vehicleRoot } = {}) {
  if (!sourceRoot?.isGroup || !vehicleRoot?.isObject3D || vehicleRoot.parent !== sourceRoot ||
    sourceRoot.position.lengthSq() !== 0 || !sourceRoot.quaternion.equals(identityRotation) ||
    sourceRoot.scale.x !== 1 || sourceRoot.scale.y !== 1 || sourceRoot.scale.z !== 1 ||
    (!sourceRoot.matrixAutoUpdate && !sourceRoot.matrix.equals(identity))) {
    throw new TypeError('Assembly needs an identity source frame parenting the original vehicle scene.');
  }
}

function inside(object, root) {
  for (let parent = object; parent; parent = parent.parent) {
    if (parent === root) return true;
  }
  return false;
}

const materialsOf = object => Array.isArray(object.material) ? object.material : [object.material];
const hasMeshGeometry = object => object.isMesh && object.geometry?.getAttribute('position')?.count >= 3 &&
  object.geometry.drawRange.count > 0 && (!object.isInstancedMesh || object.count > 0);

function resourceIdentities(root) {
  const resources = new Set();
  const add = resource => {
    if (resource && typeof resource === 'object') resources.add(resource);
  };
  root.traverse(object => {
    add(object);
    add(object.geometry);
    add(object.skeleton);
    add(object.skeleton?.boneTexture);
    for (const material of materialsOf(object)) {
      if (!material) continue;
      add(material);
      for (const value of Object.values(material)) {
        if (!value?.isTexture) continue;
        add(value);
        add(value.source?.data);
      }
    }
  });
  return resources;
}

function stockTargets({ sourceRoot, vehicleRoot, resolveStockNode }, indices, baseline) {
  const targets = indices.map(index => resolveStockNode(index));
  if (targets.some(target => !target?.isObject3D || target === vehicleRoot || !inside(target, vehicleRoot)) ||
    new Set(targets).size !== targets.length ||
    targets.some(target => targets.some(other => target !== other && inside(target, other)))) {
    throw new Error('Stock node identities are missing, ambiguous or outside isolated vehicle branches.');
  }
  const stockWithGeometry = new Set();
  let hasRemainingVehicle = false;
  vehicleRoot.traverse(object => {
    if (!hasMeshGeometry(object)) return;
    const target = targets.find(candidate => inside(object, candidate));
    if (target) {
      stockWithGeometry.add(target);
      return;
    }
    if (!materialsOf(object).some(material => material && material.visible !== false && material.opacity !== 0)) return;
    for (let parent = object; parent; parent = parent.parent) {
      if ((baseline.get(parent) ?? parent.visible) === false) return;
      if (parent === sourceRoot) break;
    }
    hasRemainingVehicle = true;
  });
  if (stockWithGeometry.size !== targets.length || !hasRemainingVehicle) {
    throw new Error('Refusing an empty stock selection or one that would hide the whole visible vehicle.');
  }
  return targets;
}

/** Owns one product attachment in a borrowed source frame. Renderer and vehicle stay stage-owned. */
export function createAssemblyLifecycle234b({ loadOwnedPart, onChange = () => {}, onCleanupError = () => {} } = {}) {
  if (typeof loadOwnedPart !== 'function' || typeof onChange !== 'function' || typeof onCleanupError !== 'function') {
    throw new TypeError('Assembly needs an exclusively owned GLB loader and lifecycle callbacks.');
  }
  const borrowed = new WeakSet();
  const claimed = new WeakSet();
  let vehicle = null;
  let pending = null;
  let current = null;
  let error = null;
  let disposed = false;

  const state = () => ({
    phase: disposed ? 'disposed' : !vehicle ? 'unavailable' : pending ? 'loading' : error ? 'error' : current ? 'attached' : 'stock',
    vehicleId: vehicle?.binding.id ?? null,
    productId: current?.productId ?? null,
    slotId: current?.slotId ?? null,
    mode: current?.mode ?? 'stock',
    error,
  });
  const notify = () => cleanup(() => onChange(state()));

  function cleanup(callback) {
    try { callback(); }
    catch (cleanupError) {
      try { onCleanupError(cleanupError); }
      catch { /* Reporting cannot invalidate cleanup or a committed attachment. */ }
    }
  }

  function claim(asset) {
    if (asset?.ownership !== 'exclusive' || !asset.root?.isObject3D || asset.root.parent || typeof asset.dispose !== 'function') {
      throw new Error('The product loader must return a fresh unparented exclusively owned GLB.');
    }
    const resources = resourceIdentities(asset.root);
    if ([...resources].some(resource => borrowed.has(resource) || claimed.has(resource))) {
      throw new Error('The product loader returned borrowed or already claimed scene resources.');
    }
    for (const resource of resources) claimed.add(resource);
    let released = false;
    return {
      root: asset.root,
      binding: asset.binding,
      release() {
        if (released) return;
        released = true;
        asset.dispose();
      },
    };
  }

  function retire(entry) {
    if (!entry) return;
    cleanup(() => entry.attachment.removeFromParent());
    cleanup(() => entry.asset.root.removeFromParent());
    cleanup(entry.asset.release);
  }

  function reset() {
    const obsolete = pending;
    pending = null;
    obsolete?.abort();
    error = null;
    const previous = current;
    current = null;
    for (const [node, visible] of previous?.stockVisibility ?? []) node.visible = visible;
    retire(previous);
  }

  function setVehicle(next) {
    if (disposed) throw new Error('Assembly lifecycle is disposed.');
    let context = null;
    if (next !== null) {
      assertSourceFrame(next);
      if (!Array.isArray(next.nodeIndices) || typeof next.resolveStockNode !== 'function') {
        throw new TypeError('Assembly needs the loaded glTF node associations.');
      }
      context = {
        sourceRoot: next.sourceRoot,
        vehicleRoot: next.vehicleRoot,
        binding: validateAssetBinding234(next.binding, 'vehicle'),
        nodeIndices: Array.from(next.nodeIndices),
        resolveStockNode: next.resolveStockNode,
        normalizationRevision: next.normalizationRevision,
        orientationRevision: next.orientationRevision,
        stockClassification: next.stockClassification,
        stockIsolation: next.stockIsolation == null ? null : structuredClone(next.stockIsolation),
      };
      const resources = resourceIdentities(next.vehicleRoot);
      if ([...resources].some(resource => claimed.has(resource))) throw new Error('The vehicle contains owned part resources.');
      borrowed.add(next.sourceRoot);
      for (const resource of resources) borrowed.add(resource);
    }
    reset();
    vehicle = context;
    notify();
  }

  async function attach({ mode, profile, productBinding }) {
    if (!vehicle || disposed) throw new Error('Load the calibrated vehicle before attaching a product.');
    const context = vehicle;
    assertSourceFrame(context);
    const plan = validateAssemblyContract234b({ mode, profile }, {
      ...context,
      vehicle: context.binding,
      product: productBinding,
      coordinateFrame: MOUNT_SPACE234,
    });
    const baseline = current?.stockVisibility ?? new Map();
    if (mode === 'replace') stockTargets(context, plan.stockNodeIndices, baseline);

    const obsolete = pending;
    const ticket = new AbortController();
    pending = ticket;
    obsolete?.abort();
    error = null;
    notify();

    let staged;
    let visibilityBeforeCommit;
    const stillCurrent = () => !disposed && pending === ticket && vehicle === context;
    try {
      if (!stillCurrent()) return { status: 'stale' };
      const asset = claim(await loadOwnedPart(plan.product, { signal: ticket.signal }));
      staged = { asset, attachment: new Group() };
      if (!stillCurrent()) {
        retire(staged);
        return { status: 'stale' };
      }
      assertSourceFrame(context);
      if (!sameAssetBinding234(asset.binding, plan.product, 'product')) {
        throw new Error('Owned product GLB does not match the calibrated asset bytes.');
      }
      const targets = mode === 'replace' ? stockTargets(context, plan.stockNodeIndices, baseline) : [];
      const stockVisibility = new Map(targets.map(node => [node, baseline.get(node) ?? node.visible]));
      staged.attachment.name = `dth-assembly:${plan.slotId}`;
      applyAttachment242(staged.attachment, plan.attachment);
      staged.attachment.add(asset.root);
      context.sourceRoot.add(staged.attachment);
      if (!stillCurrent()) {
        retire(staged);
        return { status: 'stale' };
      }

      const previous = current;
      visibilityBeforeCommit = new Map([...baseline.keys(), ...targets].map(node => [node, node.visible]));
      for (const [node, visible] of baseline) node.visible = visible;
      for (const node of targets) node.visible = false;
      current = { ...staged, stockVisibility, mode, productId: plan.product.id, slotId: plan.slotId };
      pending = null;
      retire(previous);
    } catch (failure) {
      for (const [node, visible] of visibilityBeforeCommit ?? []) cleanup(() => { node.visible = visible; });
      retire(staged);
      if (!stillCurrent()) return { status: 'stale' };
      pending = null;
      error = failure instanceof Error ? failure.message : 'Assembly failed.';
      notify();
      throw failure;
    }
    notify();
    return { status: 'attached', mode, physical: 'not-assessed' };
  }

  return {
    attach, setVehicle, state,
    remove() { if (!disposed) { reset(); notify(); } },
    dispose() { if (!disposed) { disposed = true; reset(); vehicle = null; notify(); } },
  };
}
