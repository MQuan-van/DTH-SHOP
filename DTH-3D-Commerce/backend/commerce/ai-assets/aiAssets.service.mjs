import fs from 'node:fs/promises';
import { constants, createReadStream } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { MAX_ADMIN_AI_PREVIEW_BYTES } from '../../../shared/ai-asset-preview.mjs';
import { prepareShopCandidate, shopCandidateFor } from './aiShop.prepare.mjs';
import { AIAssetStateStore } from './aiAssets.state.mjs';
import { ACTIVE_STATUSES, MAX_IMAGE_BYTES, MAX_MODEL_BYTES, MAX_SOURCE_MODEL_BYTES, MAX_PRODUCT_GLB_BYTES, VERSION_IDS, imageId, isGLBHeader, safeDownloadUrl, safeName, validateSelection, validateVersion, cleanTaskResponse, confirmedAssetKind, isAssetKind } from './aiAssets.logic.mjs';

const PROJECT_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const now = () => new Date().toISOString();
const ALLOWED_HOSTS = ['assets.meshy.ai'];
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const contentType = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const jobFilename = job => `${job.id}.glb`;
const hasSource = job => job.localFilename === jobFilename(job);
const legacySizeBlock = job => /^3D generated, download pending: Generated GLB exceeds (?:the )?128 MiB\b/.test(job.error || '');
const sizeBlocked = job => job.downloadErrorCode === 'source-size-limit' || legacySizeBlock(job);
const wasPublishedTo = (job, published, version) => published[version]?.jobId === job.id ||
  (Array.isArray(job.publishedTo) && job.publishedTo.includes(version));

function publicJob(job, published = {}, preparingId = null) {
  const { providerTaskId, localFilename, assetClassification, shopCandidate: _candidate, ...visible } = job;
  const sourceAvailable = hasSource(job);
  const modelBytes = Number.isSafeInteger(job.modelBytes) && job.modelBytes > 0 ? job.modelBytes : null;
  const previewAvailable = sourceAvailable && job.status === 'SUCCEEDED' && modelBytes !== null && modelBytes <= MAX_ADMIN_AI_PREVIEW_BYTES;
  const modelAvailable = sourceAvailable && (modelBytes === null || modelBytes <= MAX_MODEL_BYTES);
  const blocked = !sourceAvailable && sizeBlocked(job);
  const assetKind = confirmedAssetKind(job);
  const shopCandidate = shopCandidateFor(job);
  const restorableNvxVersions = assetKind === 'unclassified' ? VERSION_IDS.filter(version => wasPublishedTo(job, published, version)) : [];
  return { ...visible, providerTaskId: providerTaskId || null, assetKind, restorableNvxVersions, sourceAvailable, previewAvailable, modelAvailable, modelBytes,
    shopCandidate, shopPreparing: preparingId === job.id,
    productExportAvailable: Boolean(shopCandidate) || modelAvailable && (modelBytes === null || modelBytes <= MAX_PRODUCT_GLB_BYTES),
    downloadStatus: sourceAvailable ? (previewAvailable ? 'ready' : 'source-only') : (blocked ? 'blocked' : 'pending'),
    downloadErrorCode: blocked ? 'source-size-limit' : null,
    error: blocked && legacySizeBlock(job) ? 'The previous download exceeded the old 128 MiB download limit. Retry to save the original GLB.' : job.error,
  };
}
function serviceError(message, status = 400) {
  return Object.assign(new Error(message), { status });
}
function sourceSizeError(limit, bytes = null) {
  return Object.assign(serviceError(`The original GLB exceeds the ${limit / (1024 * 1024)} MiB source download limit.`, 413),
    { code: 'source-size-limit', bytes });
}
function recordDownload(job, { filename, bytes }) {
  job.localFilename = filename;
  job.modelBytes = bytes;
  job.downloadErrorCode = null;
  job.error = '';
}
export class AIAssetService {
  constructor(options = {}) {
    this.inbox = path.resolve(options.inbox || process.env.AI_ASSET_INBOX || path.join(PROJECT_ROOT, 'data/ai-assets/inbox'));
    this.output = path.resolve(options.output || process.env.AI_ASSET_OUTPUT || path.join(PROJECT_ROOT, 'data/ai-assets/generated'));
    if (this.inbox === this.output || this.inbox.startsWith(this.output + path.sep) || this.output.startsWith(this.inbox + path.sep)) {
      throw serviceError('Inbox and generated folders must be separate.', 500);
    }
    this.statePath = path.join(this.output, '.dth-ai-studio', 'state.json');
    this.stateStore = new AIAssetStateStore(this.statePath, { fs: options.stateFs });
    this.stateFailure = null;
    this.key = options.key ?? process.env.MESHY_API_KEY ?? '';
    const requestedApi = options.baseUrl || process.env.MESHY_API_BASE || 'https://api.meshy.ai';
    if (requestedApi !== 'https://api.meshy.ai') throw serviceError('Meshy API base must be https://api.meshy.ai.', 500);
    this.fetch = options.fetchImpl || fetch;
    this.images = [];
    this.jobs = [];
    this.published = {};
    this.stateUpdates = Promise.resolve();
    this.scanQueue = null;
    this.refreshes = new Map();
    this.assetActions = new Set();
    this.shopPreparingId = null;
    this.tickBusy = false;
    this.initPromise = null;
    this.submitBusy = false;
    this.lastScan = '';
    this.lastError = '';
    this.clock = null;
  }
  start() {
    if (this.initPromise) return this.initPromise;
    this.initPromise = this.initialize();
    this.initPromise.catch(error => {
      this.recordStateFailure(error);
      this.lastError = this.stateFailure?.message || 'AI Asset Studio could not start. Check the local asset folders.';
    });
    return this.initPromise;
  }
  async initialize() {
    await fs.mkdir(this.inbox, { recursive: true });
    await fs.mkdir(this.output, { recursive: true });
    await fs.mkdir(path.dirname(this.statePath), { recursive: true });
    const state = await this.stateStore.load();
    this.jobs = state.jobs;
    this.published = state.published;
    // An HTTP request may have reached Meshy before a crash. Never auto-resubmit a task.
    let recovered = false;
    for (const job of this.jobs) {
      if (job.status === 'SUBMITTING') {
        job.status = 'UNCERTAIN';
        job.error = 'Backend restarted during submission. Check Meshy logs before generating again.';
        recovered = true;
      }
      if (hasSource(job) && !Number.isSafeInteger(job.modelBytes)) {
        const stat = await fs.lstat(path.join(this.output, job.localFilename)).catch(() => null);
        if (stat?.isFile()) job.modelBytes = stat.size;
      }
    }
    if (recovered) await this.save();
    await this.scan();
    this.clock = setInterval(() => { void this.tick().catch(e => { this.lastError = e.message; }); }, 12000);
    this.clock.unref?.();
  }
  async ready() {
    await this.start();
    await this.stateUpdates;
    if (this.stateFailure) throw this.stateFailure;
  }
  close() { if (this.clock) clearInterval(this.clock); this.clock = null; }
  recordStateFailure(error) {
    if (!error?.requiresRecovery) return;
    this.stateFailure ??= error;
    this.close();
  }
  async assertWritable() {
    await this.ready();
    try { await this.stateStore.assertCurrent(); }
    catch (error) { this.recordStateFailure(error); throw error; }
  }
  status() {
    return { keyConfigured: this.key.trim().length > 10, inbox: this.inbox, output: this.output,
      images: this.images.length, jobs: this.jobs.length, lastScan: this.lastScan,
      lastError: this.stateFailure?.message || this.lastError, stateRecoveryRequired: Boolean(this.stateFailure),
      activeJobs: this.jobs.filter(j => ACTIVE_STATUSES.has(j.status)).length };
  }
  async scan() {
    if (this.scanQueue) return this.scanQueue;
    this.scanQueue = (async () => {
      const filenames = await fs.readdir(this.inbox);
      const images = [];
      for (const name of filenames.sort((a, b) => a.localeCompare(b))) {
        if (!safeName(name)) continue;
        const filename = path.join(this.inbox, name);
        let stat;
        try { stat = await fs.lstat(filename); } catch { continue; }
        if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 24 || stat.size > MAX_IMAGE_BYTES) continue;
        images.push({ id: imageId(name, stat), name, size: stat.size, modifiedAt: stat.mtime.toISOString() });
        if (images.length >= 300) break;
      }
      this.images = images;
      this.lastScan = now();
      this.lastError = '';
      return images;
    })().finally(() => { this.scanQueue = null; });
    return this.scanQueue;
  }
  getImage(id) {
    const record = this.images.find(item => item.id === id);
    if (!record) throw serviceError('Image changed or was removed. Refresh the library.', 404);
    return record;
  }
  async safeReadImage(record) {
    const filename = path.join(this.inbox, record.name);
    const stat = await fs.lstat(filename).catch(() => null);
    if (!stat?.isFile() || stat.isSymbolicLink() || imageId(record.name, stat) !== record.id || stat.size > MAX_IMAGE_BYTES) {
      throw serviceError('Selected image changed. Refresh the library.', 409);
    }
    const bytes = await fs.readFile(filename);
    if (bytes.length > MAX_IMAGE_BYTES || bytes.length !== stat.size) throw serviceError('Image exceeds Meshy 20 MB limit.', 413);
    let metadata;
    try { metadata = await sharp(bytes, { limitInputPixels: 50_000_000 }).metadata(); }
    catch { throw serviceError(`Unsupported or damaged image: ${record.name}`); }
    if (!contentType[metadata.format] || !metadata.width || !metadata.height) throw serviceError('Unsupported image format. Use JPG, PNG, or WEBP.');
    const latest = await fs.lstat(filename);
    if (imageId(record.name, latest) !== record.id) throw serviceError('Image changed while reading. Refresh and select it again.', 409);
    return { bytes, mime: contentType[metadata.format] };
  }
  async thumbnail(id) {
    const image = this.getImage(id);
    const { bytes } = await this.safeReadImage(image);
    return sharp(bytes, { limitInputPixels: 50_000_000 }).rotate().resize(400, 280, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 70 }).toBuffer();
  }
  async save() {
    if (this.stateFailure) throw this.stateFailure;
    try { await this.stateStore.save({ version: 1, jobs: this.jobs, published: this.published }); }
    catch (error) { this.recordStateFailure(error); throw error; }
  }
  changeState(apply) {
    // Keep a failed mutation out of every later snapshot, including concurrent requests.
    const pending = this.stateUpdates.then(async () => {
      if (this.stateFailure) throw this.stateFailure;
      const undo = apply();
      if (!undo) return;
      try { await this.save(); }
      catch (error) { undo(); throw error; }
    });
    this.stateUpdates = pending.catch(() => {});
    return pending;
  }
  updateJob(job, fields) {
    return this.changeState(() => {
      if (!this.jobs.includes(job)) throw serviceError('This task changed before it could be saved.', 409);
      const entries = Object.keys(fields).map(key => [key, Object.hasOwn(job, key), job[key]]);
      Object.assign(job, fields);
      return () => {
        for (const [key, present, value] of entries) {
          if (present) job[key] = value;
          else delete job[key];
        }
      };
    });
  }
  jobsList() { return [...this.jobs].reverse().map(job => publicJob(job, this.published, this.shopPreparingId)); }
  getJob(id) { const job = this.jobs.find(item => item.id === id); if (!job) throw serviceError('Task not found.', 404); return job; }
  async createJob({ imageIds, confirmed }) {
    if (confirmed !== true) throw serviceError('Confirm that Meshy may consume paid credits.');
    if (!this.key.trim()) throw serviceError('MESHY_API_KEY is not configured in backend/.env.', 503);
    validateSelection(imageIds);
    await this.assertWritable();
    if (this.submitBusy || this.jobs.some(job => ACTIVE_STATUSES.has(job.status))) {
      throw serviceError('A generation task is already running. Wait for it to finish before spending more credits.', 409);
    }
    this.submitBusy = true;
    try {
      await this.scan();
      const chosen = imageIds.map(id => this.getImage(id));
      // Check the full inputs before sending a chargeable request.
      const inputs = [];
      for (const image of chosen) {
        const { bytes, mime } = await this.safeReadImage(image);
        inputs.push(`data:${mime};base64,${bytes.toString('base64')}`);
      }
      const job = { id: randomUUID(), images: chosen.map(({ id, name }) => ({ id, name })),
        providerType: inputs.length === 1 ? 'image-to-3d' : 'multi-image-to-3d', providerTaskId: null,
        status: 'SUBMITTING', progress: 0, consumedCredits: null, localFilename: null,
        error: '', createdAt: now(), updatedAt: now(), publishedTo: [] };
      await this.changeState(() => {
        const previous = this.jobs;
        const jobs = [...previous, job];
        // Keep published and in-use jobs reachable even after many generations.
        const pinned = new Set(Object.values(this.published).map(value => value.jobId));
        this.jobs = jobs.length <= 300 ? jobs : jobs.filter((item, index) =>
          pinned.has(item.id) || this.assetActions.has(item.id) || this.refreshes.has(item.id) || index >= jobs.length - 200);
        return () => { this.jobs = previous; };
      });
      // Return immediately to the browser. The POST to Meshy runs only once in this process.
      queueMicrotask(() => {
        void this.submit(job, inputs).catch(e => { this.lastError = e.message; })
          .finally(() => { this.submitBusy = false; });
      });
      return publicJob(job);
    } catch (e) { this.submitBusy = false; throw e; }
  }
  async apiJSON(route, method = 'GET', body) {
    const response = await this.fetch(`https://api.meshy.ai/openapi/v1/${route}`, {
      method,
      headers: { Authorization: `Bearer ${this.key}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(45000), redirect: 'error',
    });
    if (!response.ok) {
      const known = { 400: 'Invalid image or parameters.', 401: 'API key is invalid or expired.', 402: 'Insufficient Meshy credits.', 403: 'Meshy denied this request.', 413: 'Image request too large.', 429: 'Meshy rate limit exceeded.' };
      const err = serviceError(`Meshy HTTP ${response.status}: ${known[response.status] || 'Request failed. See Meshy request logs.'}`, 502);
      err.providerStatus = response.status;
      throw err;
    }
    return response.json();
  }
  async submit(job, inputs) {
    // The submission intent was saved first. Recheck before an irreversible provider call.
    await this.assertWritable();
    let changes;
    try {
      const payload = { ai_model: 'meshy-7.1', model_type: 'standard', geometry_resolution: 'standard',
        should_texture: true, enable_pbr: true, texture_resolution: '2k', target_formats: ['glb'],
        ...(inputs.length === 1 ? { image_url: inputs[0] } : { image_urls: inputs }) };
      const reply = await this.apiJSON(job.providerType, 'POST', payload);
      if (typeof reply?.result !== 'string' || reply.result.length < 8 || reply.result.length > 150 || !/^[a-zA-Z0-9-]+$/.test(reply.result)) {
        throw serviceError('Meshy returned no usable task ID.', 502);
      }
      changes = { providerTaskId: reply.result, status: 'PENDING' };
    } catch (error) {
      // If a network timeout occurred after Meshy accepted a task, automatic retries might charge twice.
      const uncertain = !error?.status || error?.providerStatus >= 500 || error?.name === 'TimeoutError' || error?.name === 'AbortError';
      changes = {
        status: uncertain ? 'UNCERTAIN' : 'FAILED',
        error: uncertain ? 'Network failed during submission. Check Meshy Request Logs before trying again.' : error.message.slice(0, 240),
      };
    }
    await this.updateJob(job, { ...changes, updatedAt: now() }).catch(e => {
      // The provider may already have accepted the request. Keep the saved intent and
      // pause further work until a restart and review of the provider logs.
      this.recordStateFailure(Object.assign(serviceError(
        'The Meshy submission result could not be saved. Preserve local files and review Meshy Request Logs before retrying.', 500),
      { requiresRecovery: true }));
      throw e;
    });
  }
  async tick() {
    if (this.tickBusy) return;
    this.tickBusy = true;
    try {
      await this.assertWritable();
      await this.scan();
      for (const job of this.jobs) {
        const upgradeAttempt = !job.downloadErrorCode && legacySizeBlock(job);
        if (job.status === 'SUCCEEDED' && !hasSource(job) && sizeBlocked(job) && !this.refreshes.has(job.id)) {
          // A valid original can outlive an interrupted state save. Reuse it without contacting Meshy.
          const stored = await this.storedOriginal(job.id, MAX_SOURCE_MODEL_BYTES).catch(() => null);
          if (stored) {
            const changes = { updatedAt: now() };
            recordDownload(changes, stored);
            await this.updateJob(job, changes);
            continue;
          }
        }
        const pendingDownload = job.status === 'SUCCEEDED' && !hasSource(job) && (!sizeBlocked(job) || upgradeAttempt);
        if (this.key.trim() && job.providerTaskId && (ACTIVE_STATUSES.has(job.status) || pendingDownload)) {
          if (pendingDownload && upgradeAttempt) {
            // Try once with the new source budget, even across a restart mid-transfer.
            await this.updateJob(job, { downloadErrorCode: 'source-size-limit' });
          }
          await this.refreshJob(job).catch(error => {
            if (error.requiresRecovery) throw error;
            return this.updateJob(job, {
              error: error.status ? error.message : 'Meshy task check failed. Try checking the same task again.',
              updatedAt: now(),
            });
          });
        }
      }
    } finally { this.tickBusy = false; }
  }
  refreshJob(job) {
    if (!job.providerTaskId || (!ACTIVE_STATUSES.has(job.status) && job.status !== 'SUCCEEDED') || hasSource(job)) return;
    const current = this.refreshes.get(job.id);
    if (current) return current;
    const run = this.refreshKnownJob(job).finally(() => this.refreshes.delete(job.id));
    this.refreshes.set(job.id, run);
    return run;
  }
  async refreshKnownJob(job) {
    if (!this.key.trim()) throw serviceError('MESHY_API_KEY is not configured in backend/.env.', 503);
    if (!['image-to-3d', 'multi-image-to-3d'].includes(job.providerType) || !/^[A-Za-z0-9-]{8,150}$/.test(job.providerTaskId)) {
      throw serviceError('This job has an invalid Meshy task reference.', 409);
    }
    await this.assertWritable();
    const task = await this.apiJSON(`${job.providerType}/${encodeURIComponent(job.providerTaskId)}`);
    await this.assertWritable();
    if (task?.id != null && task.id !== job.providerTaskId) throw serviceError('Meshy returned a different task ID.', 502);
    const parsed = cleanTaskResponse(task);
    const alreadySucceeded = job.status === 'SUCCEEDED';
    if (alreadySucceeded && parsed.status !== 'SUCCEEDED') throw serviceError('Meshy did not return the completed result for this task.', 502);
    const changes = { status: parsed.status, progress: parsed.status === 'SUCCEEDED' ? 100 : parsed.progress, updatedAt: now() };
    if (parsed.consumedCredits !== null && (!alreadySucceeded || !Number.isFinite(job.consumedCredits))) changes.consumedCredits = parsed.consumedCredits;
    const hadSizeBlock = sizeBlocked(job);
    if (parsed.status === 'FAILED' || parsed.status === 'CANCELED') changes.error = parsed.failureMessage || 'Meshy ended the task without generating a model.';
    if (parsed.status === 'SUCCEEDED' && !hasSource(job)) {
      try {
        const url = task.model_urls?.glb;
        if (!url) throw serviceError('Meshy finished but did not return a GLB URL.');
        recordDownload(changes, await this.downloadGLB(url, job.id));
      } catch (error) {
        const overLimit = error.code === 'source-size-limit';
        changes.downloadErrorCode = overLimit || hadSizeBlock ? 'source-size-limit' : null;
        changes.modelBytes = overLimit ? error.bytes : (hadSizeBlock ? job.modelBytes ?? null : null);
        changes.error = error.status ? error.message : 'Could not download the GLB. Retry the same task.';
      }
    }
    await this.updateJob(job, changes);
  }
  async storedOriginal(id, maxBytes) {
    const filename = jobFilename({ id });
    const file = path.join(this.output, filename);
    let stat;
    try { stat = await fs.lstat(file); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    if (stat.isFile() && stat.size > maxBytes) throw sourceSizeError(maxBytes, stat.size);
    return { filename, bytes: await this.verifyGLB(file, stat.size, maxBytes) };
  }
  async downloadGLB(url, id, maxBytes = MAX_SOURCE_MODEL_BYTES) {
    if (!/^[a-f0-9-]{36}$/.test(id || '')) throw serviceError('Invalid local asset ID.');
    if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0 || maxBytes > MAX_SOURCE_MODEL_BYTES) {
      throw serviceError('Invalid source download limit.', 500);
    }
    let current = safeDownloadUrl(url, ALLOWED_HOSTS);
    const filename = jobFilename({ id });
    const target = path.join(this.output, filename);
    // An earlier save may have failed after the original was promoted.
    const existing = await this.storedOriginal(id, maxBytes);
    if (existing) return existing;

    const signal = AbortSignal.timeout(180000);
    let response;
    for (let hop = 0; hop < 3; hop++) {
      response = await this.fetch(current, { signal, redirect: 'manual' });
      if (!REDIRECT_STATUSES.has(response.status)) break;
      await response.body?.cancel().catch(() => {});
      const location = response.headers.get('location');
      if (!location) throw serviceError('Meshy asset redirect was missing its destination.');
      current = safeDownloadUrl(new URL(location, current).href, ALLOWED_HOSTS);
    }
    if (response?.status !== 200 || !response.body) {
      await response?.body?.cancel().catch(() => {});
      throw serviceError(`Meshy GLB download failed (${response?.status || 'network'}).`, 502);
    }
    const announced = response.headers.get('content-length');
    if (announced !== null && /^\d+$/.test(announced) && Number(announced) > maxBytes) {
      await response.body.cancel().catch(() => {});
      const bytes = Number(announced);
      throw sourceSizeError(maxBytes, Number.isSafeInteger(bytes) ? bytes : null);
    }
    const tmp = path.join(this.output, `${id}.${randomUUID()}.part`);
    let total = 0;
    let file;
    const reader = response.body.getReader();
    try {
      file = await fs.open(tmp, 'wx', 0o600);
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > maxBytes) throw sourceSizeError(maxBytes);
        let written = 0;
        while (written < value.byteLength) {
          const result = await file.write(value, written, value.byteLength - written);
          if (!result.bytesWritten) throw serviceError('Unable to write downloaded GLB.');
          written += result.bytesWritten;
        }
      }
      await file.close();
      await this.verifyGLB(tmp, total, maxBytes);
      try {
        await fs.link(tmp, target).catch(error => {
          if (!['EPERM', 'EACCES', 'ENOTSUP', 'EOPNOTSUPP'].includes(error.code)) throw error;
          // Some Windows environments forbid hard links. Keep destination creation exclusive.
          return fs.copyFile(tmp, target, constants.COPYFILE_EXCL);
        });
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        const stored = await this.storedOriginal(id, maxBytes);
        if (!stored) throw error;
        return stored;
      }
      return { filename, bytes: total };
    } catch (error) {
      await reader.cancel().catch(() => {});
      throw error;
    } finally {
      reader.releaseLock();
      if (file) {
        try { await file.close(); } finally { await fs.rm(tmp, { force: true }); }
      }
    }
  }
  async verifyGLB(file, knownSize = null, maxBytes = MAX_MODEL_BYTES) {
    const stat = await fs.lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 28 || (knownSize !== null && stat.size !== knownSize)) throw serviceError('GLB file size is invalid.');
    if (stat.size > maxBytes) throw serviceError(`GLB exceeds the ${maxBytes / (1024 * 1024)} MiB limit for this action.`, 413);
    const fd = await fs.open(file, 'r');
    try {
      const head = Buffer.alloc(20);
      await fd.read(head, 0, head.length, 0);
      if (!isGLBHeader(head, stat.size)) throw serviceError('Meshy returned a file that is not a valid GLB 2.0 asset.');
      const jsonLength = head.readUInt32LE(12);
      if (jsonLength < 16 || jsonLength > 8 * 1024 * 1024) throw serviceError('GLB JSON chunk is invalid.');
      const json = Buffer.alloc(jsonLength);
      await fd.read(json, 0, jsonLength, 20);
      let contents;
      try { contents = JSON.parse(json.toString('utf8').trim()); }
      catch { throw serviceError('GLB JSON chunk is invalid.'); }
      if (contents?.asset?.version !== '2.0') throw serviceError('GLB contains an unsupported glTF version.');
    } finally { await fd.close(); }
    return stat.size;
  }
  async validatedModelFile(job, limit) {
    if (!hasSource(job)) throw serviceError('This task has no downloaded GLB yet.', 404);
    if (job.modelBytes > limit) throw serviceError(`GLB exceeds the ${limit / (1024 * 1024)} MiB limit for this action.`, 413);
    const file = path.join(this.output, job.localFilename);
    try {
      const bytes = await this.verifyGLB(file, job.modelBytes ?? null, limit);
      return { file, bytes };
    } catch (error) {
      if (error.code === 'ENOENT') throw serviceError('The saved GLB could not be found.', 404);
      throw error;
    }
  }
  async modelFile(jobId, maxBytes = MAX_MODEL_BYTES) {
    const { file } = await this.validatedModelFile(this.getJob(jobId), Math.min(maxBytes, MAX_MODEL_BYTES));
    return file;
  }
  async adminPreviewFile(jobId) {
    const job = this.getJob(jobId);
    if (job.status !== 'SUCCEEDED') throw serviceError('This task has no completed GLB to preview.', 404);
    return this.validatedModelFile(job, MAX_ADMIN_AI_PREVIEW_BYTES);
  }
  async withAssetAction(jobId, action) {
    await this.assertWritable();
    if (this.assetActions.has(jobId)) throw serviceError('Another action for this asset is still in progress.', 409);
    const job = this.getJob(jobId);
    this.assetActions.add(jobId);
    try { return await action(job); } finally { this.assetActions.delete(jobId); }
  }
  async prepareForShop(jobId, options) {
    if (this.shopPreparingId) throw serviceError('Another Shop model is still being prepared.', 409);
    this.shopPreparingId = jobId;
    try { return await this.withAssetAction(jobId, job => prepareShopCandidate(this, job, options)); }
    finally { this.shopPreparingId = null; }
  }
  async classifyAsset(jobId, kind, confirmed) {
    if (confirmed !== true || !isAssetKind(kind)) throw serviceError('Explicitly confirm that this GLB is a part or a complete vehicle.');
    return this.withAssetAction(jobId, async job => {
      await this.adminPreviewFile(jobId);
      if (confirmedAssetKind(job) === kind) return publicJob(job, this.published);
      await this.updateJob(job, { assetClassification: { kind, confirmedAt: now() } });
      return publicJob(job, this.published);
    });
  }
  async publish(jobId, version, confirmed, restorePrevious = false) {
    validateVersion(version);
    if (confirmed !== true) throw serviceError('Confirm publishing the model to the storefront.');
    return this.withAssetAction(jobId, async job => {
      const kind = confirmedAssetKind(job);
      const history = Array.isArray(job.publishedTo) ? job.publishedTo : [];
      const allowedKind = restorePrevious === true
        ? kind === 'unclassified' && wasPublishedTo(job, this.published, version)
        : kind === 'vehicle';
      if (job.status !== 'SUCCEEDED' || !allowedKind) {
        throw serviceError('Confirm this asset as a complete vehicle before publishing it to Build.', 409);
      }
      const file = await this.modelFile(jobId);
      let result;
      await this.changeState(() => {
        const previous = this.published[version];
        const url = `/api/shop/ai-assets/models/${version}.glb`;
        if (previous?.jobId === jobId) {
          result = { version, url, revision: previous.revision };
          return;
        }
        const revision = randomUUID();
        const previousHistory = job.publishedTo;
        this.published[version] = { jobId, revision, publishedAt: now() };
        job.publishedTo = Array.from(new Set([...history, version]));
        result = { version, url: `${url}?rev=${revision}`, revision, filename: path.basename(file) };
        return () => {
          if (previous) this.published[version] = previous; else delete this.published[version];
          if (previousHistory === undefined) delete job.publishedTo; else job.publishedTo = previousHistory;
        };
      });
      return result;
    });
  }
  async unpublish(version, confirmed) {
    validateVersion(version);
    if (confirmed !== true) throw serviceError('Confirm restoring the local NVX model.');
    await this.assertWritable();
    await this.changeState(() => {
      const previous = this.published[version];
      if (!previous) return;
      delete this.published[version];
      return () => { this.published[version] = previous; };
    });
    return { version, restored: true };
  }
  manifest() {
    const data = {};
    for (const version of ['v1', 'v2', 'v3']) {
      const published = this.published[version];
      if (!published || !this.jobs.some(j => j.id === published.jobId && publicJob(j).modelAvailable)) continue;
      data[`yamaha-nvx-${version}`] = { url: `api/shop/ai-assets/models/${version}.glb?rev=${published.revision}`, updatedAt: published.publishedAt };
    }
    return data;
  }
  async publishedFile(version) {
    validateVersion(version);
    const pointer = this.published[version];
    if (!pointer) throw serviceError('This NVX version has no published AI model.', 404);
    return this.modelFile(pointer.jobId);
  }
  streamFile(file, res, mime, { privateAsset = false, bytes } = {}) {
    if (res.destroyed) return;
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', !privateAsset && mime === 'model/gltf-binary' ? 'public, max-age=60' : 'private, no-store');
    if (bytes !== undefined) res.setHeader('Content-Length', bytes);
    const stream = createReadStream(file, bytes === undefined ? undefined : { end: bytes - 1 });
    res.once('close', () => stream.destroy());
    stream.on('error', () => {
      if (res.headersSent) res.destroy();
      else { res.removeHeader('Content-Length'); res.status(500).end(); }
    }).pipe(res);
  }
}
