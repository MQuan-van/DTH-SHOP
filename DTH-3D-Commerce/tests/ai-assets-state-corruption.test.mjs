import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AIAssetService } from '../backend/commerce/ai-assets/aiAssets.service.mjs';
import { validateAIAssetState } from '../backend/commerce/ai-assets/aiAssets.state.mjs';

const jobId = '10000000-0000-4000-8000-000000000001';
const savedState = {
  version: 1,
  jobs: [{ id: jobId, status: 'SUCCEEDED', localFilename: null }],
  published: {},
};
const savedBytes = Buffer.from(JSON.stringify(savedState));
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const backupFile = (dir, bytes) => path.join(dir, 'state-backups', `v1-${sha256(bytes)}.json`);

async function fixture(t) {
  const parent = await fs.realpath(tmpdir());
  const root = await fs.mkdtemp(path.join(parent, 'dth-state-fixture-'));
  const provider = t.mock.fn(async () => { throw new Error('Unexpected provider access'); });
  const service = new AIAssetService({
    inbox: path.join(root, 'inbox'),
    output: path.join(root, 'generated'),
    key: '',
    fetchImpl: provider,
  });
  t.after(async () => {
    service.close();
    const checked = await fs.realpath(root);
    assert.equal(checked, root);
    assert.equal(path.dirname(checked), parent);
    await fs.rm(checked, { recursive: true, force: true, maxRetries: 4 });
  });
  const dir = path.dirname(service.statePath);
  await fs.mkdir(dir, { recursive: true });
  return { service, provider, dir };
}

const corruptions = [
  ['9,441 NUL bytes', Buffer.alloc(9441)],
  ['empty file', Buffer.alloc(0)],
  ['truncated JSON', savedBytes.subarray(0, savedBytes.length - 1)],
];

for (const [description, corrupt] of corruptions) {
  test(`AI Asset startup preserves ${description} and adjacent recovery candidates`, async t => {
    const { service, provider, dir } = await fixture(t);
    const backup = `${service.statePath}.bak`;
    const temp = `${service.statePath}.20000000-0000-4000-8000-000000000001.tmp`;
    await fs.writeFile(service.statePath, corrupt, { flag: 'wx' });
    await fs.writeFile(backup, corrupt, { flag: 'wx' });
    await fs.writeFile(temp, savedBytes, { flag: 'wx' });
    const before = (await fs.readdir(dir)).sort();

    await assert.rejects(service.ready(), { status: 500, message: /state file could not be loaded/i });
    await assert.rejects(service.ready(), { status: 500 });
    assert.match(service.status().lastError, /state file could not be loaded/i);
    assert.equal(service.clock, null);
    assert.equal(provider.mock.callCount(), 0);
    assert.deepEqual((await fs.readdir(dir)).sort(), before);
    assert.deepEqual(await fs.readFile(service.statePath), corrupt);
    assert.deepEqual(await fs.readFile(backup), corrupt);
    assert.deepEqual(await fs.readFile(temp), savedBytes);
  });
}

for (const failedPhase of ['write', 'rename']) {
  test(`an interrupted state ${failedPhase} preserves the previous file and the queue can retry`, async t => {
    const { service, provider, dir } = await fixture(t);
    await fs.writeFile(service.statePath, savedBytes, { flag: 'wx' });
    await service.ready();
    service.getJob(jobId).progress = 100;

    const injectedError = Object.assign(new Error('Injected filesystem failure'), { code: 'EIO' });
    const writeFile = fs.writeFile;
    const rename = fs.rename;
    const failure = failedPhase === 'write'
      ? t.mock.method(fs, 'writeFile', async (target, data, options) => {
        if (path.dirname(target) !== dir || !target.endsWith('.tmp')) return writeFile(target, data, options);
        await writeFile(target, data.slice(0, 18), options);
        throw injectedError;
      })
      : t.mock.method(fs, 'rename', async (source, target) => {
        if (target === service.statePath) throw injectedError;
        return rename(source, target);
      });
    await assert.rejects(service.save(), { code: 'EIO' });
    failure.mock.restore();

    assert.deepEqual(await fs.readFile(service.statePath), savedBytes);
    const entries = (await fs.readdir(dir)).sort();
    assert.deepEqual(entries, failedPhase === 'rename' ? ['state-backups', 'state.json'] : ['state.json']);
    if (failedPhase === 'rename') assert.deepEqual(await fs.readFile(backupFile(dir, savedBytes)), savedBytes);
    await service.save();
    const recovered = JSON.parse(await fs.readFile(service.statePath, 'utf8'));
    assert.deepEqual(recovered, { ...savedState, jobs: [{ ...savedState.jobs[0], progress: 100 }] });
    assert.deepEqual((await fs.readdir(dir)).sort(), ['state-backups', 'state.json']);
    assert.deepEqual(await fs.readFile(backupFile(dir, savedBytes)), savedBytes);
    assert.equal(provider.mock.callCount(), 0);
  });
}

test('startup on an unused output directory leaves the primary state file absent', async t => {
  const { service, provider, dir } = await fixture(t);
  await service.ready();
  assert.deepEqual(await fs.readdir(dir), []);
  assert.equal(provider.mock.callCount(), 0);
});

test('a missing primary with an existing asset pauses state writes', async t => {
  const { service, provider } = await fixture(t);
  const asset = path.join(service.output, `${jobId}.glb`);
  await fs.writeFile(asset, 'fixture evidence', { flag: 'wx' });
  await assert.rejects(service.ready(), { code: 'state-recovery-required' });
  await assert.rejects(service.save(), { code: 'state-recovery-required' });
  await assert.rejects(fs.stat(service.statePath), { code: 'ENOENT' });
  assert.equal(await fs.readFile(asset, 'utf8'), 'fixture evidence');
  assert.equal(provider.mock.callCount(), 0);
});

test('state schema rejects malformed history, duplicate jobs, path traversal and unknown publication references', () => {
  const job = savedState.jobs[0];
  assert.equal(validateAIAssetState(savedState), savedState);
  for (const bad of [
    {},
    { ...savedState, version: 2 },
    { ...savedState, jobs: [job, job] },
    { ...savedState, jobs: [{ ...job, providerTaskId: '../task' }] },
    { ...savedState, jobs: [{ ...job, localFilename: `../${job.id}.glb` }] },
    { ...savedState, published: { v2: { jobId, revision: jobId, publishedAt: '2026-10-24T00:00:00Z' } } },
  ]) assert.throws(() => validateAIAssetState(bad));
});

test('a zero-filled temporary read-back freezes the writer and preserves a valid primary', async t => {
  const { service, dir } = await fixture(t);
  await fs.writeFile(service.statePath, savedBytes, { flag: 'wx' });
  await service.ready();
  const writeFile = fs.writeFile;
  t.mock.method(fs, 'writeFile', async (target, data, options) => {
    if (path.dirname(target) === dir && target.endsWith('.tmp')) {
      return writeFile(target, Buffer.alloc(data.length), options);
    }
    return writeFile(target, data, options);
  });
  const job = service.getJob(jobId);
  await assert.rejects(service.updateJob(job, { progress: 100 }), error => error.requiresRecovery === true);
  assert.equal(service.status().stateRecoveryRequired, true);
  assert.equal(service.clock, null);
  await assert.rejects(service.updateJob(job, { progress: 100 }), error => error.requiresRecovery === true);
  assert.deepEqual(await fs.readFile(service.statePath), savedBytes);
  const kept = await fs.readdir(dir);
  assert.equal(kept.filter(name => name.endsWith('.tmp')).length, 1);
  assert.ok(kept.includes('state.json.write-lock'));
});

test('uncertain installation preserves the prior backup and survives restart as recovery required', async t => {
  const { service, provider, dir } = await fixture(t);
  await fs.writeFile(service.statePath, savedBytes, { flag: 'wx' });
  await service.ready();
  const rename = fs.rename;
  t.mock.method(fs, 'rename', async (source, target) => {
    await rename(source, target);
    if (target === service.statePath) {
      const bytes = (await fs.stat(target)).size;
      await fs.writeFile(target, Buffer.alloc(bytes));
    }
  });
  const job = service.getJob(jobId);
  await assert.rejects(service.updateJob(job, { progress: 100 }),
    error => error.code === 'state-commit-uncertain' && error.retainDependentAssets);
  const damaged = await fs.readFile(service.statePath);
  assert.equal(damaged.some(Boolean), false);
  assert.deepEqual(await fs.readFile(backupFile(dir, savedBytes)), savedBytes);
  assert.equal(await fs.lstat(`${service.statePath}.write-lock`).then(stat => stat.isDirectory()), true);
  assert.equal(service.status().stateRecoveryRequired, true);
  await assert.rejects(service.tick(), { code: 'state-commit-uncertain' });
  const reopened = new AIAssetService({ inbox: service.inbox, output: service.output, key: '', fetchImpl: provider });
  t.after(() => reopened.close());
  await assert.rejects(reopened.ready(), error => error.requiresRecovery === true);
  assert.equal(reopened.status().stateRecoveryRequired, true);
  assert.deepEqual(await fs.readFile(service.statePath), damaged);
  assert.equal(provider.mock.callCount(), 0);
});

test('versioned backups are verified before replacement, and a bad existing generation stays intact', async t => {
  const { service, dir } = await fixture(t);
  await fs.writeFile(service.statePath, savedBytes, { flag: 'wx' });
  await service.ready();
  const job = service.getJob(jobId);
  await service.updateJob(job, { progress: 60 });
  const next = await fs.readFile(service.statePath);
  await service.updateJob(job, { progress: 100 });
  const last = await fs.readFile(service.statePath);
  assert.deepEqual(await fs.readFile(backupFile(dir, savedBytes)), savedBytes);
  assert.deepEqual(await fs.readFile(backupFile(dir, next)), next);
  const invalidBackup = Buffer.alloc(last.length);
  await fs.writeFile(backupFile(dir, last), invalidBackup, { flag: 'wx' });
  await assert.rejects(service.updateJob(job, { consumedCredits: 30 }), error => error.requiresRecovery === true);
  assert.deepEqual(await fs.readFile(service.statePath), last);
  assert.deepEqual(await fs.readFile(backupFile(dir, savedBytes)), savedBytes);
  assert.deepEqual(await fs.readFile(backupFile(dir, last)), invalidBackup);
});

test('two instances cannot replace the primary concurrently or save a stale snapshot', async t => {
  const { service, provider, dir } = await fixture(t);
  await fs.writeFile(service.statePath, savedBytes, { flag: 'wx' });
  await service.ready();
  const other = new AIAssetService({ inbox: service.inbox, output: service.output, key: '', fetchImpl: provider });
  await other.ready();
  t.after(() => other.close());
  const enter = Promise.withResolvers();
  const release = Promise.withResolvers();
  const rename = fs.rename;
  t.mock.method(fs, 'rename', async (source, target) => {
    if (target === service.statePath) {
      enter.resolve();
      await release.promise;
    }
    return rename(source, target);
  });
  const first = service.updateJob(service.getJob(jobId), { progress: 100 });
  try {
    await Promise.race([enter.promise, first]);
    await assert.rejects(other.updateJob(other.getJob(jobId), { consumedCredits: 30 }), { code: 'state-write-lock-busy' });
  } finally { release.resolve(); }
  await first;
  await assert.rejects(other.updateJob(other.getJob(jobId), { consumedCredits: 30 }), { code: 'state-write-conflict' });
  assert.equal(other.status().stateRecoveryRequired, true);
  const stored = JSON.parse(await fs.readFile(service.statePath, 'utf8'));
  assert.equal(stored.jobs[0].progress, 100);
  assert.equal(Object.hasOwn(stored.jobs[0], 'consumedCredits'), false);
  assert.deepEqual(await fs.readFile(backupFile(dir, savedBytes)), savedBytes);
});

test('a concurrent update cannot persist fields from another update that rolled back', async t => {
  const { service, dir } = await fixture(t);
  await fs.writeFile(service.statePath, savedBytes, { flag: 'wx' });
  await service.ready();
  const writeFile = fs.writeFile;
  let failed = false;
  t.mock.method(fs, 'writeFile', async (target, data, options) => {
    if (!failed && path.dirname(target) === dir && target.endsWith('.tmp')) {
      failed = true;
      throw Object.assign(new Error('Injected write failure'), { code: 'EIO' });
    }
    return writeFile(target, data, options);
  });
  const job = service.getJob(jobId);
  const results = await Promise.allSettled([
    service.updateJob(job, { progress: 100 }),
    service.updateJob(job, { consumedCredits: 30 }),
  ]);
  assert.equal(results[0].reason?.code, 'EIO');
  assert.equal(results[1].status, 'fulfilled');
  const stored = JSON.parse(await fs.readFile(service.statePath, 'utf8'));
  assert.deepEqual(stored.jobs[0], { ...savedState.jobs[0], consumedCredits: 30 });
});
