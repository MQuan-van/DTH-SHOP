import { fitBox23, boundsCorners23 } from '../../frontend/src/experience/commerce23/spatial23.logic.mjs';

export const GARAGE_SCENE_LIMITS = Object.freeze({ bytes: 128 * 1024 * 1024, rawCache: 2, decodedCache: 2, timeout: 90000 });

/** The outer selection identity is authoritative; a spec cannot override it. */
export function vehicleBinding(vehicle) {
  if (!vehicle) return null;
  if (!['yamaha-nvx-v1', 'yamaha-nvx-v2', 'yamaha-nvx-v3'].includes(vehicle.id)) throw Error('Choose a recognized NVX vehicle.');
  return vehicleSource({ ...vehicle.spec, id: vehicle.id });
}

/** This demo uses the existing local vehicle sources, never a product or publication URL. */
export function vehicleSource(spec) {
  if (!spec?.file) return null;
  if (!['models/nvx/nvx-v2.glb', 'models/nvx/nvx-v3.glb'].includes(spec.file)) throw Error('The demo only loads the original local NVX vehicle models.');
  const expected = spec.file.includes('v2') ? 'yamaha-nvx-v2' : 'yamaha-nvx-v3';
  if (spec.id && spec.id !== expected) throw Error('Vehicle identity does not match its model.');
  const rotation = spec.rotation || [0, 0, 0];
  if (!Array.isArray(rotation) || rotation.length !== 3 || !rotation.every(Number.isFinite)) throw Error('Invalid vehicle orientation.');
  return { url: '/' + spec.file, rotation: [...rotation], key: `${expected}|${spec.file}|${rotation.join(',')}` };
}

export function garageFrame(bounds, aspect, { theta = -.57, phi = 1.28 } = {}) {
  return fitBox23({ min: bounds.min, max: bounds.max, aspect, fov: 34, theta, phi, padding: 1.1 });
}

export function projectedBounds(bounds, project) {
  const points = boundsCorners23(bounds.min, bounds.max).map(project);
  if (points.some(p => p.some(n => !Number.isFinite(n)))) throw Error('Invalid projected vehicle bounds.');
  return { min: [Math.min(...points.map(p => p[0])), Math.min(...points.map(p => p[1]))],
    max: [Math.max(...points.map(p => p[0])), Math.max(...points.map(p => p[1]))] };
}
