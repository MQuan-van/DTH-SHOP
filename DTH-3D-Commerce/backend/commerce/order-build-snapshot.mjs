/** Immutable order references. Original GLBs are read, never copied or modified. */
import { createHash } from 'node:crypto';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { InputError } from '../../shared/domain.mjs';
import { isNVXId } from '../../shared/nvx.mjs';
import { categoryId } from '../../shared/categories.mjs';
import { isSavedBuildId236, validateSavedBuildConfiguration236 } from '../../shared/saved-builds236.mjs';
import { isPresentationModel21, getPresentation21 } from '../../shared/productPresentation21.mjs';
import { AI_PRODUCT_LIMITS, ASSET_LIMITS, inspectGLB } from '../../frontend/src/shop/product/3d/modelValidation.mjs';
import { readGLBReport23 } from '../../frontend/src/experience/commerce23/spatial23.logic.mjs';
import { SavedBuild } from './models.mjs';

const publicRoot = fileURLToPath(new URL('../../frontend/public/', import.meta.url));
const vehicleFiles = Object.freeze({ 'yamaha-nvx-v1': null, 'yamaha-nvx-v2': '/models/nvx/nvx-v2.glb', 'yamaha-nvx-v3': '/models/nvx/nvx-v3.glb' });
const maximumVehicle = 128 * 1024 * 1024;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const inside = (base, file) => { const p = relative(base, file); return p && !isAbsolute(p) && p !== '..' && !p.startsWith(`..${sep}`); };
const copy = value => JSON.parse(JSON.stringify(value));

async function publicFile(url, root) {
  if (!isPresentationModel21(url)) throw new InputError('The ordered asset has no supported local GLB source.', 409);
  try {
    const base = await realpath(root), source = resolve(base, url.split('?')[0].slice(1));
    const [actual, info] = await Promise.all([realpath(source), lstat(source)]);
    if (!inside(base, actual) || !info.isFile() || info.isSymbolicLink()) throw new InputError('The ordered asset path is unsafe.', 409);
    return { file: actual, size: info.size };
  } catch (error) {
    if (error instanceof InputError) throw error;
    throw new InputError('The original ordered model is unavailable. Contact DTH; no substitute was loaded.', 409);
  }
}

function validateVehicle(bytes) {
  const report = readGLBReport23(bytes);
  const size = bytes.readUInt32LE(12), metadata = JSON.parse(bytes.subarray(20, 20 + size).toString('utf8').trim());
  if (!report.meshes.length || [...(metadata.buffers || []), ...(metadata.images || [])].some(row => row.uri !== undefined)) {
    throw new InputError('The ordered vehicle needs usable, self-contained GLB geometry.', 409);
  }
}

/** Re-resolve the saved descriptor; never follow a new vehicle publication. */
export async function readOrderBuildAsset(descriptor, { assetRoot = publicRoot, aiAssetService } = {}) {
  if (!descriptor || !['vehicle', 'part'].includes(descriptor.kind)) throw new InputError('Ordered asset not found.', 404);
  let source;
  if (descriptor.source === 'published-vehicle') {
    if (descriptor.kind !== 'vehicle' || !/^[a-f0-9-]{36}$/.test(descriptor.jobId || '') || !aiAssetService) throw new InputError('The ordered vehicle source is unavailable.', 409);
    const file = await aiAssetService.modelFile(descriptor.jobId);
    source = { file: file.file || file, size: file.bytes };
    const info = await lstat(source.file);
    if (!info.isFile() || info.isSymbolicLink()) throw new InputError('The ordered vehicle source is unsafe.', 409);
    source.size = info.size;
  } else if (descriptor.source === 'public') source = await publicFile(descriptor.url, assetRoot);
  else throw new InputError('Unsupported ordered asset source.', 409);
  const limits = descriptor.kind === 'vehicle' ? { bytes: maximumVehicle }
    : descriptor.budget === 'ai-product' ? AI_PRODUCT_LIMITS : ASSET_LIMITS;
  if (!Number.isSafeInteger(source.size) || source.size < 20 || source.size > limits.bytes) throw new InputError('The ordered model exceeds its existing viewer budget.', 409);
  const bytes = await readFile(source.file, { signal: AbortSignal.timeout(15000) });
  if (bytes.length !== source.size || bytes.length > limits.bytes) throw new InputError('The ordered model changed while being read.', 409);
  const digest = hash(bytes);
  if (descriptor.sha256 && (descriptor.sha256 !== digest || descriptor.bytes !== bytes.length)) {
    throw new InputError('This model no longer matches the ordered version. Contact DTH; no newer model was substituted.', 409);
  }
  if (descriptor.kind === 'vehicle') validateVehicle(bytes); else inspectGLB(bytes, limits);
  return { bytes, sha256: digest, size: bytes.length };
}

export async function captureOrderBuildSnapshot({ items, products, vehicles, userId, requestedBuild, aiAssetService, assetRoot = publicRoot }) {
  const capturedAt = new Date().toISOString(), reasons = [];
  const vehicleIds = [...new Set(items.map(row => row.vehicleId))];
  const productById = new Map(products.map(row => [row.id, row]));
  const selected = items.map(row => productById.get(row.productId));
  const vehicle = vehicleIds.length === 1 ? vehicles.find(row => row.id === vehicleIds[0]) : null;
  let configuration = null, sourceBuild;
  try {
    if (!vehicle || !isNVXId(vehicle.id)) throw new Error('A single supported vehicle is required for the 3D handoff.');
    if (selected.some(row => !row || !categoryId(row.category)) || new Set(selected.map(row => categoryId(row.category))).size !== selected.length) {
      throw new Error('The ordered parts need an explicit one-part-per-category preparation.');
    }
    configuration = validateSavedBuildConfiguration236({ schemaVersion: 1, vehicleId: vehicle.id, revision: 0,
      selections: selected.map(row => ({ productId: row.id, category: categoryId(row.category) })) });
  } catch (error) { reasons.push(error.message); }
  if (requestedBuild !== undefined && requestedBuild !== null) {
    if (!isSavedBuildId236(requestedBuild.id) || !Number.isSafeInteger(requestedBuild.revision) || requestedBuild.revision < 0 ||
        Object.keys(requestedBuild).some(key => !['id', 'revision'].includes(key))) throw new InputError('Choose a valid saved build version.');
    const saved = await SavedBuild.findOne({ id: requestedBuild.id, userId, pendingUntil: { $exists: false } }).lean();
    if (!saved) throw new InputError('Saved build not found.', 404);
    const key = value => value.selections.map(row => `${row.category}:${row.productId}`).sort().join('|');
    if (saved.revision !== requestedBuild.revision || !configuration || saved.configuration.vehicleId !== configuration.vehicleId || key(saved.configuration) !== key(configuration)) {
      throw new InputError('The saved build changed or does not match the ordered parts. Review it before ordering.', 409);
    }
    sourceBuild = { id: saved.id, revision: saved.revision, name: saved.name };
    configuration.revision = saved.configuration.revision;
  }
  const snapshotAssets = {};
  async function pin(key, descriptor) {
    try {
      const checked = await readOrderBuildAsset(descriptor, { assetRoot, aiAssetService });
      snapshotAssets[key] = { ...descriptor, sha256: checked.sha256, bytes: checked.size };
    } catch (error) { reasons.push(`${key}: ${error instanceof InputError || error.name === 'AssetValidationError' ? error.message : 'Required ordered asset is unavailable.'}`); }
  }
  let vehicleSnapshot = vehicle ? { id: vehicle.id, make: vehicle.make, model: vehicle.model, rotation: [0, 0, 0] } : null;
  if (vehicle) {
    const published = aiAssetService?.published?.[vehicle.id.slice(-2)];
    if (published) await pin('vehicle', { kind: 'vehicle', source: 'published-vehicle', jobId: published.jobId, revision: published.revision, version: vehicle.id.slice(-2) });
    else if (vehicleFiles[vehicle.id]) await pin('vehicle', { kind: 'vehicle', source: 'public', url: vehicleFiles[vehicle.id] });
    else reasons.push('vehicle: This vehicle has no verified local model.');
  }
  const frozenProducts = [];
  for (let index = 0; index < selected.length; index++) {
    const product = selected[index]; if (!product) continue;
    const assetKey = `part-${index}`;
    await pin(assetKey, { kind: 'part', source: 'public', url: product.modelUrl,
      budget: product.modelUrl?.startsWith('/models/ai-products/') ? 'ai-product' : 'standard' });
    frozenProducts.push({ id: product.id, name: product.name, category: categoryId(product.category), finish: product.finish || '',
      price: product.price, currency: product.currency || 'VND', quantity: items[index].quantity, imageUrl: product.imageUrl || '',
      originalModelUrl: product.modelUrl || '', assetKey, settings: getPresentation21(product),
      buildReleasePolicy: product.buildReleasePolicy === 'automatic' ? 'automatic' : 'admin-review' });
  }
  const assetReady = Boolean(configuration && snapshotAssets.vehicle && frozenProducts.length === selected.length &&
    frozenProducts.every(row => snapshotAssets[row.assetKey]));
  if (frozenProducts.some(row => row.buildReleasePolicy !== 'automatic')) reasons.push('DTH must review this configuration before release.');
  return copy({ version: 1, capturedAt, configuration, sourceBuild: sourceBuild || null, products: frozenProducts, vehicle: vehicleSnapshot,
    snapshotAssets, assetReady, releasePolicy: assetReady && !reasons.length ? 'automatic' : 'admin-review', reviewReason: reasons.join(' ') });
}

/** Private route installed before static public files. No filesystem path comes from the URL. */
export function installOrderBuildAssets(app, { authenticated, service, aiAssetService, assetRoot = publicRoot }) {
  app.get(/^\/models\/order-builds\/(DTH-[A-Z0-9-]{5,76})\/(vehicle|part-[0-9]{1,2})\.glb$/, authenticated, (req, res, next) => {
    Promise.resolve().then(async () => {
      const record = await service.getOwnedReleasedBuild(req.auth.user._id, req.params[0]);
      const descriptor = record.snapshot?.snapshotAssets?.[req.params[1]];
      const asset = await readOrderBuildAsset(descriptor, { assetRoot, aiAssetService });
      res.set({ 'Content-Type': 'model/gltf-binary', 'Content-Length': String(asset.bytes.length), 'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff', 'X-Asset-SHA256': asset.sha256 }).end(asset.bytes);
    }).catch(next);
  });
}
