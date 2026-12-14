import { pose21, rotatePoint21 } from '../../shop/presentation21/presentationMath21.mjs';
import { STORY22S, clamp22S, smooth22S } from './story22s.logic.mjs';

export const STORY_STUDY_DPR = Object.freeze({ compact: 1.25, desktop: 1.6 });

/** The loader's measured bounds in the same space as its displayed wrapper. */
export function storyStudyCorners242(presentation) {
  const { sourceBounds: bounds, scale, rotation, offset, center } = presentation;
  const corners = [];
  for (const x of [bounds.min[0], bounds.max[0]]) {
    for (const y of [bounds.min[1], bounds.max[1]]) {
      for (const z of [bounds.min[2], bounds.max[2]]) {
        const point = [x + offset[0], y + offset[1], z + offset[2]];
        corners.push(rotatePoint21(point, rotation).map((axis, i) => axis * scale + center[i]));
      }
    }
  }
  return corners;
}

/** Form and Detail share the original, intact model. Fit its corners in the current projection. */
export function storyStudyPose242(camera, corners, aspect, progress, zoom = 1) {
  const { position, target } = camera.presets.front;
  const [x, y, z] = position.map((axis, i) => axis - target[i]);
  const t = smooth22S((progress - STORY22S.openingHold) / (STORY22S.closingHold - STORY22S.openingHold));
  const yaw = Math.atan2(x, z) + 0.5 * t;
  const pitch = clamp22S(Math.atan2(y, Math.hypot(x, z)) + 0.09 * t, -1.14, 1.14);
  const fit = clamp22S((0.78 + 0.13 * t) * zoom, 0.52, 0.94);
  const vertical = Math.tan(camera.fov * Math.PI / 360) * fit;
  const horizontal = vertical * aspect;
  const cosYaw = Math.cos(yaw), sinYaw = Math.sin(yaw);
  const cosPitch = Math.cos(pitch), sinPitch = Math.sin(pitch);
  let distance = 0.5;

  for (const corner of corners) {
    const [dx, dy, dz] = corner.map((axis, i) => axis - target[i]);
    const lateral = dx * cosYaw - dz * sinYaw;
    const facing = dx * sinYaw + dz * cosYaw;
    const height = dy * cosPitch - facing * sinPitch;
    const depth = dy * sinPitch + facing * cosPitch;
    distance = Math.max(distance, depth + Math.max(0.15, Math.abs(lateral) / horizontal, Math.abs(height) / vertical));
  }

  return pose21(yaw, pitch, distance, target);
}
