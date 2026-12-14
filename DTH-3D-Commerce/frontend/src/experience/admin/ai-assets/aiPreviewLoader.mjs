import { Group, LoadingManager, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MAX_ADMIN_AI_PREVIEW_BYTES } from '../../../../../shared/ai-asset-preview.mjs';
import { ASSET_LIMITS, AssetValidationError, inspectGLB } from '../../../shop/product/3d/modelValidation.mjs';
import { inspectProductGeometry } from '../../../shop/product/3d/profileTransform.mjs';
import { disposeProductAsset } from '../../../shop/product/3d/useProfiledModel.js';
import { publicAsset } from '../../../shop/discovery174/nvx3d/nvx3d.config.mjs';

// This viewer can inspect dense vehicle models inside Admin. It never changes public viewer policy.
const previewLimits = Object.freeze({
  ...ASSET_LIMITS,
  bytes: MAX_ADMIN_AI_PREVIEW_BYTES,
  decodedBytes: 256 * 1024 * 1024,
  vertices: 5_000_000,
  triangles: 5_000_000,
});
export const previewTimeoutMs = 90_000;
const sizeError = () => new AssetValidationError('size', `GLB exceeds the ${previewLimits.bytes / (1024 * 1024)} MiB Admin preview limit.`);
const transferError = () => new AssetValidationError('transfer', 'The GLB transfer was incomplete. Retry the preview.');
const httpProblems = {
  400: 'The saved file failed GLB validation.',
  401: 'Sign in again to preview the saved GLB.',
  403: 'Admin access is required. Sign in again as an administrator to preview the saved GLB.',
  404: 'The saved GLB could not be found.',
  409: 'The saved Shop candidate changed or is missing. Run Prepare again to verify it.',
  422: 'The saved file failed GLB validation.',
};

export async function readAdminPreviewBytes(response, signal) {
  const length = response.headers.get('content-length');
  const announced = length === null ? null : Number(length);
  if (!response.ok || announced !== null && (!Number.isSafeInteger(announced) || announced <= 0 || announced > previewLimits.bytes)) {
    await response.body?.cancel().catch(() => {});
    if (!response.ok) {
      if (response.status === 413) throw sizeError();
      const message = httpProblems[response.status] ?? `Unable to open the saved GLB (HTTP ${response.status}).`;
      throw new AssetValidationError('http', message);
    }
    throw announced > previewLimits.bytes ? sizeError() : transferError();
  }
  if (!response.body) throw transferError();

  // Successful local responses provide a verified length. Allocate it once instead of buffering
  // a second copy of a 100+ MiB file when the HTTP length is known.
  const output = announced === null ? null : new Uint8Array(announced);
  const chunks = [];
  const reader = response.body.getReader();
  let received = 0;
  try {
    while (true) {
      signal.throwIfAborted();
      const { done, value } = await reader.read();
      if (done) break;
      const next = received + value.byteLength;
      if (next > previewLimits.bytes) throw sizeError();
      if (output) {
        if (next > output.byteLength) throw transferError();
        output.set(value, received);
      } else chunks.push(value);
      received = next;
    }
    signal.throwIfAborted();
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  if (output) {
    if (received !== output.byteLength) throw transferError();
    return output;
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function parseAdminPreview(bytes, signal) {
  if (bytes.byteLength > previewLimits.bytes) throw sizeError();
  if (bytes.byteLength < 20) throw new AssetValidationError('header', 'The saved file is too short to contain a GLB header.');
  const report = inspectGLB(bytes, previewLimits, { allowDraco: true });
  signal.throwIfAborted();
  const resources = new LoadingManager();
  let missingResources = false;
  resources.onError = () => { missingResources = true; };
  resources.setURLModifier(url => {
    if (url.startsWith('blob:')) return url;
    throw new AssetValidationError('external', 'Embed all assets in the GLB before previewing.');
  });
  const usesDraco = report.extensions.includes('KHR_draco_mesh_compression');
  const decoderResources = usesDraco ? new LoadingManager() : null;
  const draco = usesDraco
    ? new DRACOLoader(decoderResources).setDecoderPath(publicAsset('decoders/nvx3d/draco/')).setWorkerLimit(1)
    : null;
  const abortResources = () => {
    resources.abort();
    decoderResources?.abort();
    draco?.dispose();
  };
  signal.addEventListener('abort', abortResources, { once: true });

  let gltf;
  try {
    const loader = new GLTFLoader(resources).setMeshoptDecoder(MeshoptDecoder);
    if (draco) loader.setDRACOLoader(draco);
    const buffer = bytes.byteLength === bytes.buffer.byteLength ? bytes.buffer
      : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    gltf = await loader.parseAsync(buffer, '');
    signal.throwIfAborted();
    if (missingResources) throw new AssetValidationError('texture', 'An embedded GLB texture could not be read.');
    const { box } = inspectProductGeometry(gltf.scene, previewLimits);
    const scale = 3 / Math.max(...box.getSize(new Vector3()).toArray());
    const displayed = new Group();
    displayed.scale.setScalar(scale);
    displayed.position.copy(box.getCenter(new Vector3())).multiplyScalar(-scale);
    displayed.add(gltf.scene);
    return { displayed, dispose: () => disposeProductAsset(gltf) };
  } catch (error) {
    if (gltf) disposeProductAsset(gltf);
    if (error instanceof AssetValidationError || signal.aborted) throw error;
    throw new AssetValidationError('decode', 'The GLB could not be decoded in this viewer.');
  } finally {
    signal.removeEventListener('abort', abortResources);
    draco?.dispose();
  }
}
