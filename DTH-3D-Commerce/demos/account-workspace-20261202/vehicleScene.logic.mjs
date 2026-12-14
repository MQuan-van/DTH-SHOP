import { fitBox23, boundsCorners23 } from '../../frontend/src/experience/commerce23/spatial23.logic.mjs';

export const GARAGE_SCENE_LIMITS = Object.freeze({ bytes: 128 * 1024 * 1024, rawCache: 2, decodedCache: 2, timeout: 90000 });
export const WORKSPACE_MOTION = Object.freeze({ resizeSeconds: .32, settleSeconds: .16, idlePeriod: 17, idleTheta: .012, idlePhi: .0035, pointerTheta: .018, pointerPhi: .008 });
const clamp = (value, min, max) => Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

/** A panel may stop interaction without blanking the one shared renderer. */
export function sceneActivity({ active = true, hidden = false, blocked = false, inspect = false, reduced = false, typing = false, idle = true, parallax = true, hasAsset = true } = {}) {
  const render = active && !hidden;
  const interactive = render && !blocked && !typing && inspect && hasAsset;
  const ambient = render && !blocked && !typing && !inspect && !reduced && hasAsset;
  return { render, interactive, idle: ambient && idle, parallax: ambient && parallax };
}

/** Small camera offsets only: the GLB transform, authored materials and geometry stay untouched. */
export function ambientAngles(seconds, pointer, activity) {
  const x = clamp(pointer?.[0] || 0, -1, 1), y = clamp(pointer?.[1] || 0, -1, 1);
  const phase = Number.isFinite(seconds) ? seconds * Math.PI * 2 / WORKSPACE_MOTION.idlePeriod : 0;
  return { theta: (activity.idle ? Math.sin(phase) * WORKSPACE_MOTION.idleTheta : 0) + (activity.parallax ? x * WORKSPACE_MOTION.pointerTheta : 0),
    phi: (activity.idle ? Math.sin(phase * .7) * WORKSPACE_MOTION.idlePhi : 0) + (activity.parallax ? y * WORKSPACE_MOTION.pointerPhi : 0) };
}

export function dampScalar(current, target, seconds, settle = WORKSPACE_MOTION.settleSeconds) {
  if (![current, target].every(Number.isFinite)) throw Error('Invalid camera motion.');
  const dt = clamp(seconds, 0, .05), amount = 1 - Math.exp(-dt * 6 / settle);
  return Math.abs(target - current) < .00001 ? target : current + (target - current) * amount;
}

/** Ease after parent layout changes; containment is checked against the current viewport. */
export function workspaceFrame(from, to, progress, bounds, aspect, contain = true) {
  const p = clamp(progress, 0, 1), eased = p * p * (3 - 2 * p), mix = (a, b) => a + (b - a) * eased;
  const thetaEnd = from.theta + Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta));
  const pose = { radius: mix(from.radius, to.radius), theta: mix(from.theta, thetaEnd), phi: mix(from.phi, to.phi), target: from.target.map((value, i) => mix(value, to.target[i])) };
  if (contain) pose.radius = Math.max(pose.radius, garageFrame(bounds, aspect, { theta: pose.theta, phi: pose.phi }).radius);
  return pose;
}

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
