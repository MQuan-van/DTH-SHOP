/** Export a completed private AI job to immutable, same-origin storefront assets.
 * Product creation and visibility still require the Admin product form.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { AI_PRODUCT_LIMITS, inspectGLB } from '../../../frontend/src/shop/product/3d/modelValidation.mjs';
import { confirmedAssetKind, MAX_PRODUCT_GLB_BYTES } from './aiAssets.logic.mjs';
import { fileSha256, shopCandidateFile, shopCandidateFor } from './aiShop.prepare.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const fail = (message, status = 409) => Object.assign(new Error(message), { status });
const uuid = '[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}';
const uuidPattern = new RegExp('^' + uuid + '$');
const hashPattern = /^[a-f0-9]{64}$/;
const modelPrefix = '/models/ai-products/';
const imagePrefix = '/previews/ai-products/';
const modelPattern = new RegExp('^' + modelPrefix + '(' + uuid + ')(?:-(' + uuid + '))?\\.glb$');
const imagePattern = new RegExp('^' + imagePrefix + '(' + uuid + ')(?:-(' + uuid + '))?\\.webp$');
const exportedPath = new RegExp(modelPattern.source + '|' + imagePattern.source);
const maxPosterBytes = 8 * 1024 * 1024;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const hasUuid = value => typeof value === 'string' && uuidPattern.test(value);
const hasHash = value => typeof value === 'string' && hashPattern.test(value);
const urlsFor = (id, revision) => {
  const basename = revision ? id + '-' + revision : id;
  return { modelUrl: modelPrefix + basename + '.glb', imageUrl: imagePrefix + basename + '.webp' };
};
const identityOf = value => value && typeof value === 'object' && hasUuid(value.jobId) &&
  (value.candidateRevision === null || hasUuid(value.candidateRevision)) && hasHash(value.sourceSha256) &&
  hasHash(value.modelSha256) ? { jobId: value.jobId, sourceSha256: value.sourceSha256,
    modelSha256: value.modelSha256, candidateRevision: value.candidateRevision } : null;

export const usesAiProductAssets = ({ modelUrl, imageUrl }) =>
  (typeof modelUrl === 'string' && modelUrl.startsWith(modelPrefix)) ||
  (typeof imageUrl === 'string' && imageUrl.startsWith(imagePrefix));
export const sameAiAssetSource = (left, right) => {
  const a = identityOf(left), b = identityOf(right);
  return Boolean(a && b && Object.keys(a).every(key => a[key] === b[key]));
};
// One Product per AI job (across candidate revisions), using MongoDB's existing unique _id.
export const aiProductRecordId = jobId => sha256('DTH AI Asset product:' + jobId).slice(0, 24);

// Express builds may receive a newly exported SKU after Vite copied public into dist.
// Serve only final, public export names. Temporary files and private candidates never match.
export function installAiProductFiles(app, publicRoot) {
  app.get(exportedPath, (req, res, next) => {
    const relative = req.path.slice(1);
    const file = path.join(publicRoot, relative);
    Promise.all([fs.realpath(publicRoot), fs.realpath(file), fs.lstat(file)]).then(([base, actual, stat]) => {
      if (!stat.isFile() || path.relative(path.join(base, relative), actual)) return next();
      if (relative.endsWith('.glb')) res.type('model/gltf-binary');
      return res.sendFile(actual, error => { if (error) next(error); });
    }).catch(error => error.code === 'ENOENT' ? next() : next(error));
  });
}

async function checkedDirectory(base, components, create) {
  // Refuse symlinked/junction ancestors before making any directories.
  let directory = base;
  for (const component of components) {
    directory = path.join(directory, component);
    const stat = await fs.lstat(directory).catch(error => {
      if (error.code !== 'ENOENT' || !create) throw error;
      return null;
    });
    if (stat && !stat.isDirectory()) throw fail('The Shop asset directory is not a regular directory.');
    if (!stat) await fs.mkdir(directory).catch(error => { if (error.code !== 'EEXIST') throw error; });
    if (path.relative(directory, await fs.realpath(directory))) {
      throw fail('The Shop asset directory does not resolve inside the local checkout.');
    }
  }
  return directory;
}

async function storeDirectory(projectRoot, prefix, create = false) {
  const base = await fs.realpath(projectRoot);
  const frontend = await checkedDirectory(base, ['frontend'], false).catch(() => null);
  if (!frontend) throw fail('The local frontend directory is unavailable for Shop assets.', 503);
  return checkedDirectory(frontend, ['public', ...prefix.split('/').filter(Boolean)], create);
}

async function regularStat(file) {
  const stat = await fs.lstat(file);
  if (!stat.isFile() || path.relative(file, await fs.realpath(file))) throw fail('The Shop asset is not a regular file.');
  return stat;
}

async function readBounded(file, max) {
  const info = await regularStat(file);
  if (info.size < 1 || info.size > max) throw fail('The saved asset exceeds its file limits.');
  const fd = await fs.open(file, 'r');
  try {
    const stat = await fd.stat();
    if (stat.dev !== info.dev || stat.ino !== info.ino || stat.size !== info.size) throw fail('The saved asset changed. Try again.');
    const buffer = Buffer.allocUnsafe(info.size);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await fd.read(buffer, offset, buffer.length - offset, offset);
      if (!bytesRead) throw fail('The saved asset changed. Try again.');
      offset += bytesRead;
    }
    if ((await fd.read(Buffer.allocUnsafe(1), 0, 1, offset)).bytesRead) throw fail('The saved asset changed. Try again.');
    return buffer;
  } finally { await fd.close(); }
}

async function checkedPoster(bytes) {
  try {
    const image = sharp(bytes, { limitInputPixels: 1200 * 1000 });
    const { format, width, height } = await image.metadata();
    if (format !== 'webp' || !width || width > 1200 || !height || height > 1000) throw new Error();
    await image.raw().toBuffer();
  } catch { throw fail('The Shop poster is missing or invalid. Select an inbox image and reopen the draft.'); }
}

async function productSource(service, job, candidateRevision) {
  if (job.status !== 'SUCCEEDED' || confirmedAssetKind(job) !== 'part') {
    throw fail('Confirm this finished GLB is a part before creating a Shop product.');
  }
  if (candidateRevision === null || candidateRevision !== undefined && !hasUuid(candidateRevision)) {
    throw fail('The Shop candidate version is invalid. Refresh and review the current preview.');
  }
  if (candidateRevision === undefined && job.modelBytes > MAX_PRODUCT_GLB_BYTES) {
    throw fail('This GLB exceeds the Shop product size limit. Prepare for Shop, then review the candidate.', 413);
  }
  const candidate = candidateRevision === undefined ? null : await shopCandidateFile(service, job, candidateRevision);
  const file = candidate?.file ?? await service.modelFile(job.id, MAX_PRODUCT_GLB_BYTES);
  const model = await readBounded(file, MAX_PRODUCT_GLB_BYTES);
  const modelSha256 = sha256(model);
  if (candidate && modelSha256 !== candidate.sha256) {
    throw fail('The Shop candidate changed. Refresh and review the current preview.');
  }
  try { inspectGLB(model, AI_PRODUCT_LIMITS); }
  catch (error) { throw fail(error.message + ' Prepare for Shop or review a compatible GLB.', 422); }
  return { model, proof: { jobId: job.id, sourceSha256: candidate?.sourceSha256 ?? modelSha256,
    modelSha256, candidateRevision: candidate?.revision ?? null } };
}

async function selectedPoster(service, job, posterImageId) {
  const requestedId = posterImageId ?? job.images?.[0]?.id;
  if (typeof requestedId !== 'string' || !requestedId || requestedId.length > 128) {
    throw fail('Select a reference image from the inbox to use as the Shop poster.');
  }
  await service.scan();
  const record = service.images.find(image => image.id === requestedId);
  if (!record) throw fail('The original reference image is unavailable. Select a current inbox image for the Shop poster.');
  const { bytes } = await service.safeReadImage(service.getImage(record.id));
  let poster;
  try {
    poster = await sharp(bytes).rotate().resize(1200, 1000, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84 }).toBuffer();
  } catch { throw fail('The selected image cannot be used as a Shop poster. Choose another inbox image.'); }
  await checkedPoster(poster);
  return { poster, imageName: record.name };
}

async function stageExport(stagingDir, target, bytes, replacementMessage) {
  const temporary = path.join(stagingDir, randomUUID() + '.tmp');
  const expected = sha256(bytes);
  const verify = async file => {
    const stat = await regularStat(file);
    if (stat.size !== bytes.length || await fileSha256(file, stat.size) !== expected) throw fail(replacementMessage);
  };
  const exists = await verify(target).then(() => true, error => {
    if (error.code === 'ENOENT') return false;
    throw error;
  });
  if (exists) return { verify, target };
  try {
    await fs.writeFile(temporary, bytes, { flag: 'wx', flush: true });
    await verify(temporary);
    return { verify, target, temporary };
  } catch (error) {
    if (error.code !== 'EEXIST') await fs.rm(temporary, { force: true });
    throw error;
  }
}

async function installStaged(entry) {
  if (entry.temporary) {
    // Link an already complete file exclusively. Unlike COPYFILE_EXCL the public
    // destination can never expose a partially written GLB or poster.
    try { await fs.link(entry.temporary, entry.target); entry.installed = true; }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  await entry.verify(entry.target);
}

async function cleanExport(entries, rollback) {
  let failure;
  for (const entry of entries) {
    if (!entry.temporary) continue;
    try {
      if (rollback && entry.installed) {
        const owned = await fs.lstat(entry.temporary, { bigint: true });
        const current = await fs.lstat(entry.target, { bigint: true }).catch(error => {
          if (error.code === 'ENOENT') return null;
          throw error;
        });
        if (current && owned.dev === current.dev && owned.ino === current.ino) await fs.unlink(entry.target);
      }
    } catch (error) { failure ??= error; }
    try { await fs.rm(entry.temporary, { force: true }); }
    catch (error) { failure ??= error; }
  }
  if (failure) throw failure;
}

export async function exportAiJobAsProductAssets(service, id, projectRoot = root, candidateRevision = undefined,
  { posterImageId, reviewedModelSha256, requireReview = false } = {}) {
  if (!hasUuid(id)) throw fail('Invalid AI asset job ID.', 400);
  return service.withAssetAction(id, async job => {
    const { model, proof } = await productSource(service, job, candidateRevision);
    if ((requireReview || reviewedModelSha256 !== undefined) && reviewedModelSha256 !== proof.modelSha256) {
      throw fail('Preview the current Shop GLB before opening its product draft.');
    }
    const { poster, imageName } = await selectedPoster(service, job, posterImageId);
    const urls = urlsFor(id, proof.candidateRevision);
    const entries = [];
    let complete = false;
    try {
      const modelDir = await storeDirectory(projectRoot, modelPrefix, true);
      const previewDir = await storeDirectory(projectRoot, imagePrefix, true);
      // Not in Vite's public directory, so an interrupted process cannot expose temp files.
      const stagingDir = await checkedDirectory(await fs.realpath(projectRoot), ['data', 'ai-product-export'], true);
      try {
        entries.push(await stageExport(stagingDir, path.join(previewDir, path.posix.basename(urls.imageUrl)), poster,
          'This GLB revision already has a different Shop poster. Reopen the draft with the same inbox image.'));
        entries.push(await stageExport(stagingDir, path.join(modelDir, path.posix.basename(urls.modelUrl)), model,
          'A different GLB already exists at this Shop export path. No files were replaced.'));
        for (const entry of entries) await installStaged(entry);
        complete = true;
      } finally { await cleanExport(entries, !complete); }
    } catch (error) {
      if (['EPERM', 'ENOTSUP', 'EXDEV', 'EACCES', 'EIO', 'ENOSPC'].includes(error.code)) {
        throw fail('Could not store the Shop GLB and poster safely. Check free space and write access on the local project disk, then retry.', 503);
      }
      throw error;
    }
    return { ...urls, sourceTaskId: job.id, imageName, aiAssetSource: proof };
  });
}

export async function verifyAiProductDraft(service, draft, projectRoot = root) {
  const claimed = identityOf(draft.aiAssetSource);
  if (!claimed || !service) throw fail('Open the AI Asset Studio product draft again to verify its asset links.');
  const expected = urlsFor(claimed.jobId, claimed.candidateRevision);
  if (draft.modelUrl !== expected.modelUrl || draft.imageUrl !== expected.imageUrl) {
    throw fail('The product URLs do not match the reviewed AI asset.');
  }
  await service.ready();
  const job = service.getJob(claimed.jobId);
  const { proof, model } = await productSource(service, job, claimed.candidateRevision ?? undefined);
  if (!sameAiAssetSource(proof, claimed)) throw fail('The AI asset changed. Reopen and review the current product draft.');
  try {
    const modelDir = await storeDirectory(projectRoot, modelPrefix);
    const file = path.join(modelDir, path.posix.basename(expected.modelUrl));
    const stat = await regularStat(file);
    if (stat.size !== model.length || await fileSha256(file, stat.size) !== claimed.modelSha256) throw new Error();
    const previewDir = await storeDirectory(projectRoot, imagePrefix);
    await checkedPoster(await readBounded(path.join(previewDir, path.posix.basename(expected.imageUrl)), maxPosterBytes));
  } catch {
    throw fail('The exported GLB or poster is missing or changed. Reopen the draft from AI Asset Studio.');
  }
  return proof;
}

// Fast repeated reads during Admin status polling; invalidate on stat identity change.
const verifiedHashes = new Map();
async function hashRegular(file, maxBytes) {
  const stat = await regularStat(file);
  if (stat.size < 1 || stat.size > maxBytes) throw fail('The saved asset is outside the file limits.');
  const key = [stat.dev, stat.ino, stat.size, stat.mtimeMs, stat.ctimeMs].join(':');
  if (verifiedHashes.get(file)?.key === key) return verifiedHashes.get(file).hash;
  const hash = await fileSha256(file, stat.size);
  if (verifiedHashes.size >= 128) verifiedHashes.delete(verifiedHashes.keys().next().value);
  verifiedHashes.set(file, { key, hash });
  return hash;
}

async function matchesLinkedProduct(service, job, product, modelDir) {
  const match = modelPattern.exec(product.modelUrl ?? '');
  if (!match || match[1] !== job.id || job.status !== 'SUCCEEDED' || !job.localFilename) return false;
  const revision = match[2] ?? null;
  const { file } = await service.adminPreviewFile(job.id);
  const sourceHash = await hashRegular(file, job.modelBytes);
  let modelHash;
  if (product.aiAssetSource) {
    const proof = identityOf(product.aiAssetSource);
    if (!proof || proof.jobId !== job.id || proof.sourceSha256 !== sourceHash || proof.candidateRevision !== revision) return false;
    if (revision === null && proof.modelSha256 !== sourceHash) return false;
    modelHash = proof.modelSha256;
  } else if (revision === null) {
    modelHash = sourceHash;
  } else {
    const candidate = shopCandidateFor(job);
    if (!candidate || candidate.revision !== revision || candidate.sourceSha256 !== sourceHash) return false;
    modelHash = candidate.sha256;
  }
  return await hashRegular(path.join(modelDir, path.posix.basename(product.modelUrl)), MAX_PRODUCT_GLB_BYTES) === modelHash;
}

/** Product names/labels are never provenance; require the exact model path and matching bytes. */
export async function findLinkedShopProducts(service, Product, projectRoot = root, jobs) {
  const jobIds = new Set(jobs.map(job => job.id).filter(hasUuid));
  const result = new Map();
  if (!Product || !jobIds.size) return result;
  // Bounded query expression independent of job count, anchored to the reserved generated model path.
  const products = await Product.find({ $or: [{ 'aiAssetSource.jobId': { $in: [...jobIds] } },
    { modelUrl: { $regex: modelPattern } }] }).select('id modelUrl +aiAssetSource').lean();
  const matched = new Map();
  for (const product of products) {
    const refs = new Set([modelPattern.exec(product.modelUrl ?? '')?.[1], product.aiAssetSource?.jobId]);
    for (const id of refs) if (jobIds.has(id)) {
      if (!matched.has(id)) matched.set(id, []);
      matched.get(id).push(product);
    }
  }
  if (!matched.size) return result;
  const modelDir = await storeDirectory(projectRoot, modelPrefix).catch(() => null);
  for (const [id, candidates] of matched) {
    const [product] = candidates;
    const valid = candidates.length === 1 && modelDir && typeof product.id === 'string' && product.id &&
      await matchesLinkedProduct(service, service.getJob(id), product, modelDir).catch(() => false);
    if (valid) result.set(id, { shopProduct: { id: product.id } });
    else result.set(id, { shopProductConflict: candidates.length > 1
      ? 'Multiple products reference this AI asset. Resolve those links in Products before creating another.'
      : 'A product already references this AI asset, but its GLB link could not be verified. Check that product in Products.' });
  }
  return result;
}
