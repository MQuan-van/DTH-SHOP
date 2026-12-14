import { createReadStream, constants } from 'node:fs';
import fs from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { AI_PRODUCT_LIMITS, inspectGLB } from '../../../frontend/src/shop/product/3d/modelValidation.mjs';
import { MAX_ADMIN_AI_PREVIEW_BYTES } from '../../../shared/ai-asset-preview.mjs';
import { confirmedAssetKind, MAX_PRODUCT_GLB_BYTES } from './aiAssets.logic.mjs';

export const shopPrepareTimeoutMs = 120_000;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const digest = /^[a-f0-9]{64}$/;
const fail = (message, status = 409) => Object.assign(new Error(message), { status });
const validCount = (count, max) => Number.isSafeInteger(count) && count > 0 && count <= max;
const budgetMessages = {
  size: 'The prepared GLB exceeds the 64 MiB Shop limit.',
  complexity: 'The prepared GLB exceeds the Shop geometry limit of 2,000,000 vertices or 1,500,000 triangles.',
  memory: 'The prepared GLB exceeds the Shop decoded geometry memory limit.',
  'texture-size': 'A texture exceeds the Shop limit of 4096 pixels per side.',
  'texture-memory': 'The textures exceed the Shop pixel budget.',
};

export function shopCandidateFor(job) {
  const value = job.shopCandidate;
  if (job.status !== 'SUCCEEDED' || confirmedAssetKind(job) !== 'part' || value?.schema !== 1 ||
      !uuid.test(value.revision) || !digest.test(value.sha256) || !digest.test(value.sourceSha256) ||
      value.sourceBytes !== job.modelBytes || !validCount(value.sourceBytes, MAX_ADMIN_AI_PREVIEW_BYTES) ||
      !validCount(value.bytes, MAX_PRODUCT_GLB_BYTES) || !validCount(value.vertices, AI_PRODUCT_LIMITS.vertices) ||
      !validCount(value.triangles, AI_PRODUCT_LIMITS.triangles)) return null;
  const { revision, bytes, sha256, sourceBytes, sourceSha256, vertices, triangles } = value;
  return { revision, bytes, sha256, sourceBytes, sourceSha256, vertices, triangles };
}

export async function fileSha256(file, bytes) {
  const hash = createHash('sha256');
  let received = 0;
  for await (const chunk of createReadStream(file, { end: bytes })) {
    received += chunk.length;
    hash.update(chunk);
  }
  if (received !== bytes) throw fail('File size changed. Check the saved GLB and try again.');
  return hash.digest('hex');
}

async function candidateDirectory(service, create = false) {
  const parent = await fs.realpath(service.output);
  const base = path.join(parent, '.dth-ai-studio', 'shop-candidates');
  if (create) await fs.mkdir(base, { recursive: true, mode: 0o700 });
  const actual = await fs.realpath(base);
  if (path.relative(base, actual) !== '') throw fail('The Shop candidate directory is not inside the local asset library.');
  return actual;
}

function preparedFile(directory, id, revision) {
  if (!uuid.test(id) || !uuid.test(revision)) throw fail('Invalid Shop candidate identity.', 400);
  return path.join(directory, id + '-' + revision + '.glb');
}

async function checkedCandidate(service, file, candidate) {
  try {
    await service.verifyGLB(file, candidate.bytes, MAX_PRODUCT_GLB_BYTES);
    const bytes = await fs.readFile(file);
    if (bytes.length !== candidate.bytes || createHash('sha256').update(bytes).digest('hex') !== candidate.sha256) throw new Error();
    const preflight = inspectGLB(bytes, AI_PRODUCT_LIMITS);
    if (preflight.vertices !== candidate.vertices || preflight.triangles !== candidate.triangles) throw new Error();
  } catch {
    throw fail('The saved Shop candidate is missing, changed, or fails Shop validation. Run Prepare for Shop again.');
  }
}

export async function shopCandidateFile(service, job, revision) {
  const candidate = shopCandidateFor(job);
  if (!candidate || candidate.revision !== revision) throw fail('The Shop candidate has changed. Refresh the job and review the current preview.');
  const source = await service.adminPreviewFile(job.id);
  if (await fileSha256(source.file, source.bytes) !== candidate.sourceSha256) {
    throw fail('The source GLB changed. Run Prepare for Shop again.');
  }
  const directory = await candidateDirectory(service).catch(() => {
    throw fail('The Shop candidate folder is missing. Run Prepare for Shop again.');
  });
  const file = preparedFile(directory, job.id, revision);
  await checkedCandidate(service, file, candidate);
  return { file, ...candidate };
}

function optimize(source, staging, jobId, allowSimplification) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./aiShop.worker.mjs', import.meta.url), {
      workerData: { source, staging, jobId, allowSimplification }, execArgv: [], resourceLimits: { maxOldGenerationSizeMb: 256 },
      env: {},
    });
    let result, timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      void worker.terminate();
    }, shopPrepareTimeoutMs);
    worker.on('message', data => { result = data; });
    worker.on('error', () => {});
    worker.once('exit', code => {
      clearTimeout(timer);
      if (timedOut) reject(fail('Shop preparation timed out. Retry or prepare a smaller GLB offline.', 504));
      else if (code !== 0 || !result) reject(fail('The local GLB optimizer could not finish.', 503));
      else if (result.failure === 'input') reject(fail('Local preparation requires a supported static, embedded GLB. Check its layout or optimize it offline.', 422));
      else if (result.failure === 'budget') {
        const reason = budgetMessages[result.code] || 'The prepared GLB does not pass Shop validation.';
        reject(fail(reason + (allowSimplification ? ' Prepare a compatible copy offline.'
          : ' Allow mesh simplification explicitly or prepare a compatible copy offline.'), 422));
      }
      else resolve(result);
    });
  });
}

export async function prepareShopCandidate(service, job, { allowSimplification = false } = {}) {
  if (job.status !== 'SUCCEEDED' || confirmedAssetKind(job) !== 'part') {
    throw fail('Confirm a finished part asset before preparing a Shop candidate.');
  }
  const source = await service.adminPreviewFile(job.id);
  const previous = shopCandidateFor(job);
  if (previous && await shopCandidateFile(service, job, previous.revision).then(() => true, () => false)) return previous;
  if (source.bytes <= MAX_PRODUCT_GLB_BYTES) {
    let compatible = false;
    try { compatible = Boolean(inspectGLB(await fs.readFile(source.file), AI_PRODUCT_LIMITS)); }
    catch (error) {
      if (!Object.hasOwn(budgetMessages, error.code)) {
        throw fail('The source GLB is not supported by the current Shop renderer. Prepare a compatible, embedded GLB offline.', 422);
      }
    }
    if (compatible) throw fail('This GLB already meets Shop limits. Preview the original and open the product draft.');
  }
  const directory = await candidateDirectory(service, true);
  const staging = await fs.mkdtemp(path.join(directory, 'prepare-'));
  let storedFile;
  try {
    const { candidateFile, ...report } = await optimize(source.file, staging, job.id, allowSimplification);
    if (!/^[a-f0-9]{8}-web-v[12]\.glb$/.test(candidateFile) || await fileSha256(source.file, source.bytes) !== report.sourceSha256) {
      throw fail('The source GLB changed during preparation. Try again.');
    }
    const candidate = { schema: 1, revision: randomUUID(), ...report };
    const temporary = path.join(staging, candidateFile);
    await checkedCandidate(service, temporary, candidate);
    await service.assertWritable();
    const destination = preparedFile(directory, job.id, candidate.revision);
    await fs.copyFile(temporary, destination, constants.COPYFILE_EXCL);
    storedFile = destination;
    const installed = await fs.open(destination, 'r+');
    try { await installed.sync(); } finally { await installed.close(); }
    await checkedCandidate(service, destination, candidate);
    try { await service.updateJob(job, { shopCandidate: candidate }); }
    catch (error) {
      // An uncertain state replacement might already reference this installed file.
      if (error.retainDependentAssets) storedFile = undefined;
      throw error;
    }
    storedFile = undefined;
    return shopCandidateFor(job);
  } finally {
    if (storedFile) await fs.rm(storedFile, { force: true }).catch(() => {});
    await fs.rm(staging, { recursive: true, force: true }).catch(() => {});
  }
}
