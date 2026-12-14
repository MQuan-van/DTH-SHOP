import { fitBox23, boundsCorners23 } from '../../../experience/commerce23/spatial23.logic.mjs';
import { modelSpec22A, validVehicle22A } from '../../account22a/account22a.logic.mjs';
import { NVX_MODELS, NVX_STAGE, publicAsset } from '../../discovery174/nvx3d/nvx3d.config.mjs';
import { fetchModelBytes } from '../../product/3d/modelValidation.mjs';

export const GARAGE_SCENE_LIMITS = Object.freeze({ bytes: NVX_STAGE.maxModelBytes, rawCache: 2, decodedCache: 2, timeout: NVX_STAGE.fetchTimeoutMs });
export const WORKSPACE_MOTION = Object.freeze({ resizeSeconds: .32, settleSeconds: .16, idlePeriod: 17, idleTheta: .012, idlePhi: .0035, pointerTheta: .018, pointerPhi: .008 });
const clamp = (value, min, max) => Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

/** Data tasks allow a load/resize frame; dialogs and hidden/offscreen views suspend rendering. */
export function sceneActivity({ active = true, hidden = false, blocked = false, workMode = false, inspect = false, reduced = false, typing = false, idle = true, parallax = true, hasAsset = true } = {}) {
  const render = active && !hidden && !blocked;
  const interactive = render && !workMode && !typing && inspect && hasAsset;
  const ambient = render && !workMode && !typing && !inspect && !reduced && hasAsset;
  return { render, interactive, idle: ambient && idle, parallax: ambient && parallax };
}

/** Small camera offsets only; authored model transforms, materials and geometry stay intact. */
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

/** Ease after parent layout changes; containment uses the current viewport. */
export function workspaceFrame(from, to, progress, bounds, aspect, contain = true) {
  const p = clamp(progress, 0, 1), eased = p * p * (3 - 2 * p), mix = (a, b) => a + (b - a) * eased;
  const thetaEnd = from.theta + Math.atan2(Math.sin(to.theta - from.theta), Math.cos(to.theta - from.theta));
  const pose = { radius: mix(from.radius, to.radius), theta: mix(from.theta, thetaEnd), phi: mix(from.phi, to.phi), target: from.target.map((value, i) => mix(value, to.target[i])) };
  if (contain) pose.radius = Math.max(pose.radius, garageFrame(bounds, aspect, { theta: pose.theta, phi: pose.phi }).radius);
  return pose;
}

/** Actual catalog selection is authoritative; a presentation spec cannot change its identity. */
export function vehicleBinding(vehicle, modelSpec = modelSpec22A(vehicle, NVX_MODELS)) {
  if (!vehicle) return null;
  if (!validVehicle22A(vehicle.id)) throw Error('Choose a recognized NVX vehicle.');
  if (modelSpec?.id && modelSpec.id !== vehicle.id) throw Error('Vehicle identity does not match its model.');
  return vehicleSource({ ...modelSpec, id: vehicle.id });
}

/** Accept only the selected version's configured asset or its approved published endpoint. */
export function vehicleSource(spec) {
  if (!spec?.file) return null;
  if (!validVehicle22A(spec.id)) throw Error('Choose a recognized NVX vehicle.');
  const local = NVX_MODELS[spec.id];
  const published = new RegExp(`^api/shop/ai-assets/models/${spec.id.slice(-2)}\\.glb\\?rev=[a-f0-9-]{36}$`).test(spec.file);
  if (spec.file !== local?.file && !published) throw Error('Vehicle identity does not match an approved model source.');
  const rotation = spec.rotation || [0, 0, 0];
  if (!Array.isArray(rotation) || rotation.length !== 3 || !rotation.every(Number.isFinite)) throw Error('Invalid vehicle orientation.');
  return { id: spec.id, file: spec.file, url: publicAsset(spec.file), published, rotation: [...rotation], key: `${spec.id}|${spec.file}|${rotation.join(',')}` };
}

/** The product loader remains unchanged; published vehicle URLs have their own bounded fetch. */
export async function fetchVehicleBytes(source, { signal, fetcher = globalThis.fetch } = {}) {
  const approved = vehicleSource(source);
  if (!approved || approved.url !== source.url) throw Error('Unsupported vehicle model URL.');
  if (!approved.published) return fetchModelBytes(approved.url, { signal, fetcher, maximum: GARAGE_SCENE_LIMITS.bytes });
  const response = await fetcher(approved.url, { signal, credentials: 'same-origin', redirect: 'error', cache: 'no-cache' });
  if (!response.ok) throw Error(`Vehicle model request failed (${response.status}).`);
  const maximum = GARAGE_SCENE_LIMITS.bytes;
  if (Number(response.headers.get('content-length')) > maximum) {
    await response.body?.cancel?.();
    throw Error('The vehicle exceeds the existing 128 MiB safety limit.');
  }
  if (!response.body?.getReader) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > maximum) throw Error('The vehicle exceeds the existing 128 MiB safety limit.');
    return bytes;
  }
  const reader = response.body.getReader(), chunks = [];
  let received = 0;
  try {
    while (true) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maximum) { await reader.cancel(); throw Error('The vehicle exceeds the existing 128 MiB safety limit.'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(received);
  let cursor = 0;
  for (const chunk of chunks) { bytes.set(chunk, cursor); cursor += chunk.length; }
  return bytes;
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
