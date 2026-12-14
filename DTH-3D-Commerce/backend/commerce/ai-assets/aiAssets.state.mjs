import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { ACTIVE_STATUSES, isAssetKind, VERSION_IDS } from './aiAssets.logic.mjs';

const MAX_STATE_BYTES = 8 * 1024 * 1024;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const sha256 = /^[a-f0-9]{64}$/;
const taskId = /^[a-zA-Z0-9-]{8,150}$/;
const statuses = new Set([...ACTIVE_STATUSES, 'SUCCEEDED', 'FAILED', 'CANCELED', 'UNCERTAIN']);
const providerTypes = ['image-to-3d', 'multi-image-to-3d'];
const jobKeys = new Set([
  'id', 'status', 'images', 'providerTaskId', 'providerType', 'progress', 'consumedCredits',
  'localFilename', 'modelBytes', 'error', 'downloadErrorCode', 'createdAt', 'updatedAt',
  'publishedTo', 'assetClassification', 'shopCandidate',
]);
const O_READ = constants.O_RDONLY | (process.platform === 'win32' ? 0 : constants.O_NOFOLLOW);
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const positiveSize = value => Number.isSafeInteger(value) && value > 0;
const dateString = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const matches = (pattern, value) => typeof value === 'string' && pattern.test(value);
const optional = (value, valid) => value == null || valid(value);

const record = value => value !== null && typeof value === 'object' &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

function hasOnlyFields(value, allowed) {
  return record(value) && Object.keys(value).every(key => allowed.includes(key));
}

function validImage(image) {
  return hasOnlyFields(image, ['id', 'name']) && matches(/^[a-zA-Z0-9_-]{1,128}$/, image.id) &&
    matches(/^[^\\/:\0]{1,240}$/, image.name) && !image.name.startsWith('.');
}

function validCandidate(value) {
  return hasOnlyFields(value, ['schema', 'revision', 'sourceSha256', 'sourceBytes', 'sha256', 'bytes', 'vertices', 'triangles']) &&
    value.schema === 1 && matches(uuid, value.revision) && matches(sha256, value.sha256) &&
    matches(sha256, value.sourceSha256) && positiveSize(value.sourceBytes) &&
    positiveSize(value.bytes) && positiveSize(value.vertices) && positiveSize(value.triangles);
}

function validJob(job) {
  if (!record(job) || Object.keys(job).some(key => !jobKeys.has(key)) || !matches(uuid, job.id) || !statuses.has(job.status)) {
    return false;
  }
  return optional(job.images, images => Array.isArray(images) && images.length <= 4 && images.every(validImage)) &&
    optional(job.providerTaskId, value => matches(taskId, value)) &&
    optional(job.providerType, value => providerTypes.includes(value)) &&
    optional(job.progress, value => Number.isFinite(value) && value >= 0 && value <= 100) &&
    optional(job.consumedCredits, value => Number.isFinite(value) && value >= 0) &&
    optional(job.localFilename, value => value === `${job.id}.glb`) &&
    optional(job.modelBytes, positiveSize) &&
    optional(job.error, value => typeof value === 'string' && value.length <= 2000) &&
    optional(job.downloadErrorCode, value => value === 'source-size-limit') &&
    optional(job.createdAt, dateString) && optional(job.updatedAt, dateString) &&
    optional(job.publishedTo, versions => Array.isArray(versions) && new Set(versions).size === versions.length &&
      versions.every(version => VERSION_IDS.includes(version))) &&
    optional(job.assetClassification, value => hasOnlyFields(value, ['kind', 'confirmedAt']) &&
      isAssetKind(value.kind) && dateString(value.confirmedAt)) &&
    optional(job.shopCandidate, validCandidate);
}

/** Structural validation only. Offline recovery separately verifies provenance and asset hashes. */
export function validateAIAssetState(state) {
  if (!hasOnlyFields(state, ['version', 'jobs', 'published']) || state.version !== 1 ||
      !Array.isArray(state.jobs) || !record(state.published)) throw new Error('Unsupported AI Asset state schema.');
  const jobs = new Map();
  for (const job of state.jobs) {
    if (!validJob(job) || jobs.has(job.id)) throw new Error('Invalid or duplicate AI Asset job.');
    jobs.set(job.id, job);
  }
  for (const [version, pointer] of Object.entries(state.published)) {
    if (!VERSION_IDS.includes(version) || !hasOnlyFields(pointer, ['jobId', 'revision', 'publishedAt']) ||
        !matches(uuid, pointer.jobId) || !matches(uuid, pointer.revision) || !optional(pointer.publishedAt, dateString)) {
      throw new Error('Invalid AI Asset publication pointer.');
    }
    const job = jobs.get(pointer.jobId);
    if (job?.status !== 'SUCCEEDED' || job.localFilename !== `${job.id}.glb`) {
      throw new Error('AI Asset publication points to an incomplete or missing job.');
    }
  }
  return state;
}

function parse(bytes) {
  return validateAIAssetState(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
}

export class AIAssetStateError extends Error {
  constructor(message, { code = 'state-recovery-required', status = 500, requiresRecovery = true, retainDependentAssets = false } = {}) {
    super(message);
    this.name = 'AIAssetStateError';
    this.code = code;
    this.status = status;
    this.requiresRecovery = requiresRecovery;
    this.retainDependentAssets = retainDependentAssets;
  }
}

const unreadable = () => new AIAssetStateError(
  'AI Asset Studio state file could not be loaded. Writes are paused. Keep the current files and review verified backups before restoring.',
);
const lockBusy = (requiresRecovery = false) => new AIAssetStateError(
  'Another AI Asset state write may be active or interrupted. Check that the writer has stopped before reviewing the state lock.',
  { code: 'state-write-lock-busy', status: 409, requiresRecovery },
);
const commitUncertain = () => new AIAssetStateError(
  'AI Asset state replacement could not be verified. Writes are paused. Keep the state, backup, lock and related assets for review.',
  { code: 'state-commit-uncertain', retainDependentAssets: true },
);

export class AIAssetStateStore {
  #fs;
  #expected = null;
  #loaded = false;
  #fault = null;
  #queue = Promise.resolve();

  constructor(statePath, { fs: filesystem = fs } = {}) {
    this.file = path.resolve(statePath);
    this.directory = path.dirname(this.file);
    this.backupDirectory = path.join(this.directory, 'state-backups');
    this.lockDirectory = `${this.file}.write-lock`;
    this.#fs = filesystem;
  }

  #run(operation) {
    const next = this.#queue.then(async () => {
      if (this.#fault) throw this.#fault;
      try { return await operation(); }
      catch (error) {
        if (error.requiresRecovery) this.#fault = error;
        throw error;
      }
    });
    this.#queue = next.catch(() => {});
    return next;
  }

  async #optionalStat(file) {
    try { return await this.#fs.lstat(file); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  }

  async #checkDirectory(directory) {
    const stat = await this.#fs.lstat(directory);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Unsafe state directory.');
  }

  async #snapshot(file) {
    const original = await this.#optionalStat(file);
    if (!original) return null;
    if (!original.isFile() || original.isSymbolicLink() || original.size < 1 || original.size > MAX_STATE_BYTES) {
      throw new Error('Invalid state file.');
    }
    const fd = await this.#fs.open(file, O_READ);
    try {
      const opened = await fd.stat();
      if (!opened.isFile() || opened.dev !== original.dev || opened.ino !== original.ino || opened.size !== original.size) {
        throw new Error('State file changed during open.');
      }
      const bytes = Buffer.allocUnsafe(opened.size);
      for (let offset = 0; offset < bytes.length;) {
        const { bytesRead } = await fd.read(bytes, offset, bytes.length - offset, offset);
        if (!bytesRead) throw new Error('State file was truncated during read.');
        offset += bytesRead;
      }
      const current = await this.#fs.lstat(file);
      if (!current.isFile() || current.isSymbolicLink() || current.dev !== opened.dev || current.ino !== opened.ino ||
          current.size !== opened.size || current.mtimeMs !== opened.mtimeMs) throw new Error('State file changed during read.');
      return { bytes, hash: digest(bytes), state: parse(bytes) };
    } finally { await fd.close(); }
  }

  async #readPrimary() {
    try {
      await this.#checkDirectory(this.directory);
      return await this.#snapshot(this.file);
    } catch { throw unreadable(); }
  }

  load() {
    return this.#run(async () => {
      if (await this.#optionalStat(this.lockDirectory)) throw lockBusy(true);
      if (this.#loaded) {
        return (await this.#current())?.state ?? { version: 1, jobs: [], published: {} };
      }
      const primary = await this.#readPrimary();
      if (!primary) {
        const metadata = await this.#fs.readdir(this.directory);
        const generated = await this.#fs.readdir(path.dirname(this.directory));
        if (metadata.length || generated.some(name => /\.(?:glb|part)$/i.test(name))) {
          throw new AIAssetStateError(
            'AI Asset Studio state file is missing from a library with existing assets or recovery files. Review verified backups before restoring.',
          );
        }
      }
      this.#expected = primary?.hash ?? null;
      this.#loaded = true;
      return primary?.state ?? { version: 1, jobs: [], published: {} };
    });
  }

  async #current() {
    if (!this.#loaded) throw new AIAssetStateError('Load AI Asset Studio state before attempting writes.');
    const primary = await this.#readPrimary();
    if ((primary?.hash ?? null) !== this.#expected) {
      throw new AIAssetStateError(
        'AI Asset state changed outside this service. Writes are paused. Review the primary state and stop duplicate writers before restarting.',
        { code: 'state-write-conflict', status: 409 },
      );
    }
    return primary;
  }

  assertCurrent() {
    return this.#run(async () => {
      if (await this.#optionalStat(this.lockDirectory)) throw lockBusy();
      await this.#current();
    });
  }

  async #syncDirectory(directory) {
    // Node cannot portably flush directory handles on Windows. File writes below use flush there.
    if (process.platform === 'win32') return;
    let fd;
    try {
      fd = await this.#fs.open(directory, 'r');
      await fd.sync();
    } catch (error) {
      if (!['EINVAL', 'ENOTSUP', 'EOPNOTSUPP'].includes(error.code)) throw error;
    } finally { await fd?.close(); }
  }

  async #archive(primary) {
    if (!primary) return;
    try { await this.#fs.mkdir(this.backupDirectory, { mode: 0o700 }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    await this.#checkDirectory(this.backupDirectory).catch(() => { throw unreadable(); });
    const file = path.join(this.backupDirectory, `v1-${primary.hash}.json`);
    try { await this.#fs.writeFile(file, primary.bytes, { flag: 'wx', mode: 0o600, flush: true }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    try {
      if ((await this.#snapshot(file))?.hash !== primary.hash) throw new Error('Backup hash mismatch.');
    } catch {
      throw new AIAssetStateError('An AI Asset state backup could not be verified. Writes are paused. Review the existing primary and backup files.');
    }
    await this.#syncDirectory(this.backupDirectory);
  }

  save(state) {
    // Capture the service's in-memory snapshot before work enters the I/O queue.
    let bytes;
    try { bytes = Buffer.from(JSON.stringify(state, null, 2)); } catch { /* reported inside the queue */ }
    return this.#run(async () => {
      try {
        if (!bytes || bytes.length > MAX_STATE_BYTES) throw new Error('Invalid state size.');
        parse(bytes);
      } catch {
        throw new AIAssetStateError('An AI Asset state update failed schema verification. Writes are paused. Review the current state before restarting.');
      }
      return this.#persist(bytes);
    });
  }

  async #persist(bytes) {
    await this.#checkDirectory(this.directory).catch(() => { throw unreadable(); });
    try { await this.#fs.mkdir(this.lockDirectory, { mode: 0o700 }); }
    catch (error) { if (error.code === 'EEXIST') throw lockBusy(); throw error; }
    const tmp = `${this.file}.${randomUUID()}.tmp`;
    const hash = digest(bytes);
    let ownsTemp = false;
    let replaced = false;
    let ambiguous = false;
    let keepTemp = false;
    try {
      const previous = await this.#current();
      if (previous?.hash === hash) return;
      ownsTemp = true;
      try { await this.#fs.writeFile(tmp, bytes, { flag: 'wx', mode: 0o600, flush: true }); }
      catch (error) { if (error.code === 'EEXIST') ownsTemp = false; throw error; }
      try {
        if ((await this.#snapshot(tmp))?.hash !== hash) throw new Error('Temporary state hash mismatch.');
      } catch {
        keepTemp = true;
        throw new AIAssetStateError('A temporary AI Asset state file could not be verified. Writes are paused. Keep the temporary and primary files for review.');
      }
      await this.#archive(previous);
      // A directory sync here also covers the lock and temp on a brand-new library.
      await this.#syncDirectory(this.directory);
      // Catch a change by a process which does not participate in this writer lock.
      await this.#current();
      try {
        await this.#fs.rename(tmp, this.file);
        replaced = true;
      } catch (error) {
        const stillPrevious = await this.#current().then(() => true, () => false);
        if (stillPrevious) throw error;
        ambiguous = true;
        throw commitUncertain();
      }
      try {
        await this.#syncDirectory(this.directory);
        if ((await this.#snapshot(this.file))?.hash !== hash) throw new Error('Installed state hash mismatch.');
      } catch {
        ambiguous = true;
        throw commitUncertain();
      }
      this.#expected = hash;
    } finally {
      // Keep the lock when a verification finding needs inspection after a restart.
      if (!ambiguous && !keepTemp) {
        try {
          if (ownsTemp && !replaced) await this.#fs.rm(tmp, { force: true });
          await this.#fs.rmdir(this.lockDirectory);
        } catch { throw replaced ? commitUncertain() : unreadable(); }
      }
    }
  }
}
