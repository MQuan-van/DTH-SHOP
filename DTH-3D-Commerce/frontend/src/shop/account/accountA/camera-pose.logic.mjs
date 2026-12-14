// Ephemeral camera snapshots belong to one decoded vehicle instance, never persisted user data.
export const CAMERA_POSE_VERSION = 1;
const finite = value => Number.isFinite(value);
const vector = (value, size) => Array.isArray(value) && value.length === size && value.every(finite);

export function validateCameraPose(value, {assetKey, assetSerial} = {}) {
  if (!value || value.version !== CAMERA_POSE_VERSION || typeof value.assetKey !== 'string' || !value.assetKey ||
      !Number.isSafeInteger(value.assetSerial) || value.assetSerial < 1 || typeof value.inspect !== 'boolean') return null;
  if (assetKey !== undefined && value.assetKey !== assetKey || assetSerial !== undefined && value.assetSerial !== assetSerial) return null;
  if (!vector(value.position, 3) || !vector(value.target, 3) || !vector(value.up, 3) || !vector(value.quaternion, 4)) return null;
  const distance = Math.hypot(...value.position.map((n,i)=>n-value.target[i]));
  if (!(distance > 1e-6) || Math.abs(Math.hypot(...value.up) - 1) > 1e-4 || Math.abs(Math.hypot(...value.quaternion) - 1) > 1e-4) return null;
  if (!(finite(value.zoom) && value.zoom >= .01 && value.zoom <= 100 && finite(value.fov) && value.fov > 1 && value.fov < 179)) return null;
  const control = value.controls;
  if (!control || !['minDistance','maxDistance','minPolarAngle','maxPolarAngle','rotateSpeed','dampingFactor'].every(key=>finite(control[key])) ||
      !(control.minDistance > 0 && control.maxDistance >= control.minDistance && control.minPolarAngle >= 0 && control.maxPolarAngle <= Math.PI && control.maxPolarAngle > control.minPolarAngle && control.rotateSpeed > 0 && control.dampingFactor >= 0 && control.dampingFactor <= 1) ||
      typeof control.enableZoom !== 'boolean' || typeof control.enablePan !== 'boolean') return null;
  return {version:CAMERA_POSE_VERSION,assetKey:value.assetKey,assetSerial:value.assetSerial,position:[...value.position],target:[...value.target],up:[...value.up],quaternion:[...value.quaternion],zoom:value.zoom,fov:value.fov,inspect:value.inspect,
    controls:Object.fromEntries(['minDistance','maxDistance','minPolarAngle','maxPolarAngle','rotateSpeed','dampingFactor','enableZoom','enablePan'].map(key=>[key,control[key]]))};
}

export function captureCameraPose(camera, controls, binding, inspect) {
  if (!camera || !controls || !binding) return null;
  return validateCameraPose({version:CAMERA_POSE_VERSION,assetKey:binding.key,assetSerial:binding.serial,
    position:camera.position.toArray(),target:controls.target.toArray(),quaternion:camera.quaternion.toArray(),up:camera.up.toArray(),zoom:camera.zoom,fov:camera.fov,inspect:!!inspect,
    controls:Object.fromEntries(['minDistance','maxDistance','minPolarAngle','maxPolarAngle','rotateSpeed','dampingFactor','enableZoom','enablePan'].map(key=>[key,controls[key]]))}, {assetKey:binding.key,assetSerial:binding.serial});
}

/** Called only by the scene's camera owner, never by a second animation loop. */
export function restoreCameraPose(camera, controls, value, binding) {
  if(!camera||!controls||!binding)return null;
  const pose=validateCameraPose(value,{assetKey:binding.key,assetSerial:binding.serial});
  if(!pose)return null;
  // Drain residual OrbitControls delta before setting target/position. The final camera
  // assignment is exact, rather than a new fit or a reconstructed spherical estimate.
  controls.enabled=false;controls.enableDamping=false;controls.update();
  for(const [key,entry] of Object.entries(pose.controls))controls[key]=entry;
  camera.up.fromArray(pose.up);controls.target.fromArray(pose.target);camera.position.fromArray(pose.position);camera.zoom=pose.zoom;camera.fov=pose.fov;
  controls.update();camera.position.fromArray(pose.position);camera.quaternion.fromArray(pose.quaternion);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  return pose;
}
