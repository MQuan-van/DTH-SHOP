import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { AIAssetService } from '../backend/commerce/ai-assets/aiAssets.service.mjs';
import { MAX_MODEL_BYTES, MAX_SOURCE_MODEL_BYTES, MAX_PRODUCT_GLB_BYTES } from '../backend/commerce/ai-assets/aiAssets.logic.mjs';
import { exportAiJobAsProductAssets } from '../backend/commerce/ai-assets/aiProducts.export.mjs';
import { MAX_ADMIN_AI_PREVIEW_BYTES } from '../shared/ai-asset-preview.mjs';

const taskId = 'fdaed6ee-9349-4969-9810-903b0fb59e77';
const taskUrl = `https://api.meshy.ai/openapi/v1/image-to-3d/${taskId}`;
const firstUrl = 'https://assets.meshy.ai/first-fixture.glb';
const renewedUrl = 'https://assets.meshy.ai/renewed-fixture.glb';
const legacySizeFailure = '3D generated, download pending: Generated GLB exceeds the 128 MiB viewer limit.';

function taskResponse(url = firstUrl, extra) {
  return Response.json({ id: taskId, status: 'SUCCEEDED', progress: 100, consumed_credits: 30,
    model_urls: { glb: url }, ...extra });
}

function glbHeader(bytes) {
  const contents = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, scenes: [{ nodes: [] }] }));
  const jsonLength = Math.ceil(contents.length / 4) * 4;
  const header = Buffer.alloc(20 + jsonLength, 32);
  header.write('glTF', 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(bytes ?? header.length, 8);
  header.writeUInt32LE(jsonLength, 12);
  header.write('JSON', 16);
  contents.copy(header, 20);
  return header;
}

async function sparseGlb(studio, id, bytes) {
  const header = glbHeader(bytes);
  const bin = Buffer.alloc(8);
  bin.writeUInt32LE(bytes - header.length - bin.length, 0);
  bin.write('BIN\0', 4);
  const filename = path.join(studio.output, `${id}.glb`);
  const file = await fs.open(filename, 'wx', 0o600);
  try { await file.write(Buffer.concat([header, bin])); await file.truncate(bytes); }
  finally { await file.close(); }
  return filename;
}

function existingJob(extra = {}) {
  return { id: randomUUID(), providerType: 'image-to-3d', providerTaskId: taskId,
    status: 'SUCCEEDED', progress: 100, consumedCredits: 30, localFilename: null,
    images: [], publishedTo: [], error: '', ...extra };
}

async function fixture(t, fetchImpl) {
  const parent = await fs.realpath(os.tmpdir());
  const root = await fs.mkdtemp(path.join(parent, 'dth-ai-download-test-'));
  const options = { inbox: path.join(root, 'inbox'), output: path.join(root, 'generated'),
    key: 'fixture-key-not-for-network', fetchImpl };
  const instances = [];
  t.after(async () => {
    for (const studio of instances) studio.close();
    assert.equal(path.dirname(await fs.realpath(root)), parent);
    await fs.rm(root, { recursive: true, force: true });
  });
  const start = async () => {
    const studio = new AIAssetService(options);
    instances.push(studio);
    await studio.start();
    studio.close(); // Tick only when explicitly requested by the test.
    return studio;
  };
  return { studio: await start(), start };
}

async function outputFiles(studio) {
  return (await fs.readdir(studio.output)).filter(name => name !== '.dth-ai-studio');
}

test('announced oversize blocks automatic polling across restart; manual check uses the same task ID and fresh model URL', async t => {
  let taskGets = 0;
  let canceled = false;
  const requestedUrls = [];
  const { studio, start } = await fixture(t, async (url, options = {}) => {
    assert.equal(options.method ?? 'GET', 'GET');
    requestedUrls.push(url);
    if (url === taskUrl) return ++taskGets === 1 ? taskResponse(firstUrl) : taskResponse(renewedUrl, { consumed_credits: 99 });
    assert.equal(new Headers(options.headers).has('authorization'), false);
    if (url === firstUrl) return new Response(new ReadableStream({ cancel() { canceled = true; } }),
      { headers: { 'Content-Length': String(MAX_SOURCE_MODEL_BYTES + 1) } });
    assert.equal(url, renewedUrl);
    return new Response(glbHeader());
  });
  const job = existingJob();
  studio.jobs.push(job);
  await studio.refreshJob(job);
  assert.equal(canceled, true);
  assert.equal(job.status, 'SUCCEEDED');
  assert.equal(job.consumedCredits, 30);
  assert.equal(studio.jobsList()[0].downloadStatus, 'blocked');
  assert.equal(studio.jobsList()[0].downloadErrorCode, 'source-size-limit');
  assert.equal(studio.jobsList()[0].modelAvailable, false);
  assert.deepEqual(await outputFiles(studio), []);

  await studio.tick();
  const restarted = await start();
  await restarted.tick();
  assert.deepEqual(requestedUrls, [taskUrl, firstUrl]);
  await restarted.refreshJob(restarted.getJob(job.id));
  assert.deepEqual(requestedUrls, [taskUrl, firstUrl, taskUrl, renewedUrl]);
  assert.equal(restarted.jobsList()[0].providerTaskId, taskId);
  assert.equal(restarted.jobsList()[0].downloadStatus, 'ready');
  assert.equal(restarted.jobsList()[0].consumedCredits, 30);
  assert.equal(restarted.jobsList()[0].downloadErrorCode ?? null, null);
  assert.deepEqual(await fs.readFile(await restarted.modelFile(job.id)), glbHeader());
});

test('downloads a valid streamed GLB without Content-Length and rejects truncated or oversized streams without partial files', async t => {
  const glb = glbHeader();
  let source = new Response(glb);
  const { studio } = await fixture(t, async () => source);
  const validId = randomUUID();
  const valid = await studio.downloadGLB(firstUrl, validId);
  assert.deepEqual(valid, { filename: `${validId}.glb`, bytes: glb.length });
  assert.deepEqual(await fs.readFile(path.join(studio.output, valid.filename)), glb);

  source = new Response(glb.subarray(0, -4));
  await assert.rejects(studio.downloadGLB(firstUrl, randomUUID()), /not a valid GLB|invalid/i);

  for (const headers of [undefined, { 'Content-Length': String(glb.length) }]) {
    let canceled = false;
    source = new Response(new ReadableStream({
      start(controller) { controller.enqueue(glb); controller.enqueue(new Uint8Array(4)); },
      cancel() { canceled = true; },
    }), { headers });
    await assert.rejects(studio.downloadGLB(firstUrl, randomUUID(), glb.length), /exceeds|too large|limit/i);
    assert.equal(canceled, true);
    assert.deepEqual(await outputFiles(studio), [valid.filename]);
  }
});

test('when hard links are unavailable the original is stored using exclusive creation', async t => {
  const glb = glbHeader();
  const { studio } = await fixture(t, async () => new Response(glb));
  const id = randomUUID();
  const target = path.join(studio.output, `${id}.glb`);
  const link = t.mock.method(fs, 'link', async () => {
    throw Object.assign(new Error('Fixture blocks hard links'), { code: 'EPERM' });
  });
  await studio.downloadGLB(firstUrl, id);
  assert.equal(link.mock.callCount(), 1);
  assert.deepEqual(await fs.readFile(target), glb);
  assert.deepEqual(await outputFiles(studio), [path.basename(target)]);
  const before = await fs.stat(target);
  await studio.downloadGLB(firstUrl, id);
  assert.equal(link.mock.callCount(), 1);
  assert.equal((await fs.stat(target)).mtimeMs, before.mtimeMs);
});

test('legacy viewer-limit failure receives one automatic recovery under the new source limit', async t => {
  const requests = [];
  const job = existingJob({ error: legacySizeFailure });
  const { studio, start } = await fixture(t, async (url, options = {}) => {
    assert.equal(options.method ?? 'GET', 'GET');
    requests.push(url);
    if (url === taskUrl) {
      const saved = JSON.parse(await fs.readFile(studio.statePath, 'utf8')).jobs.find(item => item.id === job.id);
      assert.equal(saved?.providerTaskId, taskId);
      assert.ok(saved?.downloadErrorCode, 'record the upgrade attempt before making provider requests');
      return taskResponse();
    }
    assert.equal(url, firstUrl);
    return new Response(new Uint8Array(0), { headers: { 'Content-Length': String(MAX_SOURCE_MODEL_BYTES + 1) } });
  });
  studio.jobs.push(job);
  await studio.tick();
  assert.deepEqual(requests, [taskUrl, firstUrl]);
  assert.equal(studio.jobsList()[0].downloadStatus, 'blocked');
  assert.equal(studio.jobsList()[0].downloadErrorCode, 'source-size-limit');
  assert.equal(studio.jobsList()[0].consumedCredits, 30);
  assert.deepEqual(await outputFiles(studio), []);

  await studio.tick();
  const restarted = await start();
  await restarted.tick();
  assert.deepEqual(requests, [taskUrl, firstUrl], 'a confirmed source-size block must stop later automatic attempts');
});

test('large original supports Admin preview across restart while NVX and product publication stay blocked', async t => {
  const requested = [];
  const { studio, start } = await fixture(t, async (url, options = {}) => {
    requested.push(url);
    assert.equal(options.method ?? 'GET', 'GET');
    assert.equal(url, taskUrl, 'The existing job file must avoid another CDN download.');
    return taskResponse();
  });
  const job = existingJob();
  studio.jobs.push(job);
  const bytes = MAX_MODEL_BYTES + 16;
  const source = await sparseGlb(studio, job.id, bytes);
  const originalStat = await fs.stat(source);
  await studio.refreshJob(job);
  const publicJob = studio.jobsList()[0];
  assert.equal(publicJob.status, 'SUCCEEDED');
  assert.equal(publicJob.downloadStatus, 'ready');
  assert.equal(publicJob.sourceAvailable, true);
  assert.equal(publicJob.previewAvailable, true);
  assert.equal(publicJob.modelAvailable, false);
  assert.equal(publicJob.modelBytes, bytes);
  assert.equal(publicJob.productExportAvailable, false);
  const sourceStat = await fs.stat(source);
  assert.equal(sourceStat.size, bytes);
  assert.equal(sourceStat.mtimeMs, originalStat.mtimeMs, 'recovery should preserve the existing original');
  assert.deepEqual(await outputFiles(studio), [`${job.id}.glb`]);
  assert.deepEqual(await studio.adminPreviewFile(job.id), { file: source, bytes });

  const exceedsPublicationLimit = error => error.status === 413;
  await assert.rejects(studio.modelFile(job.id), exceedsPublicationLimit);
  await assert.rejects(studio.modelFile(job.id, MAX_ADMIN_AI_PREVIEW_BYTES), exceedsPublicationLimit);
  await studio.classifyAsset(job.id, 'vehicle', true);
  await assert.rejects(studio.publish(job.id, 'v2', true), exceedsPublicationLimit);
  await studio.classifyAsset(job.id, 'part', true);
  await assert.rejects(exportAiJobAsProductAssets(studio, job.id), exceedsPublicationLimit);
  assert.deepEqual(studio.manifest(), {});

  // An old or erroneous pointer still cannot expose the Admin file publicly.
  studio.published.v2 = { jobId: job.id, revision: randomUUID() };
  await studio.save();
  const restarted = await start();
  assert.equal(restarted.jobsList()[0].previewAvailable, true);
  assert.deepEqual(await restarted.adminPreviewFile(job.id), { file: source, bytes });
  assert.deepEqual(restarted.manifest(), {});
  await assert.rejects(restarted.publishedFile('v2'), error => [404, 413].includes(error.status));
  const requestsBeforeTick = requested.length;
  await restarted.tick();
  assert.equal(requested.length, requestsBeforeTick);
});

test('polling reconciles a previously blocked job with a verified original already on disk, without Meshy calls', async t => {
  const { studio, start } = await fixture(t, async () => assert.fail('No network needed for this original'));
  const job = existingJob({ downloadErrorCode: 'source-size-limit' });
  studio.jobs.push(job);
  await studio.save();
  const bytes = MAX_MODEL_BYTES + 16;
  const original = await sparseGlb(studio, job.id, bytes);
  const before = await fs.stat(original);
  await studio.tick();
  assert.equal(studio.jobsList()[0].downloadStatus, 'ready');
  assert.equal(studio.jobsList()[0].modelBytes, bytes);
  assert.equal((await fs.stat(original)).mtimeMs, before.mtimeMs);
  const restarted = await start();
  assert.equal(restarted.jobsList()[0].previewAvailable, true);
  assert.equal(restarted.jobsList()[0].consumedCredits, 30);
});

test('Admin preview accepts its exact byte limit and rejects an oversized source or invalid saved GLB', async t => {
  const { studio, start } = await fixture(t, async () => assert.fail('Preview never contacts Meshy'));
  const atLimit = existingJob({ modelBytes: MAX_ADMIN_AI_PREVIEW_BYTES });
  const tooBig = existingJob({ modelBytes: MAX_ADMIN_AI_PREVIEW_BYTES + 4 });
  const corrupt = existingJob({ modelBytes: 64 });
  for (const job of [atLimit, tooBig, corrupt]) job.localFilename = `${job.id}.glb`;
  const allowed = await sparseGlb(studio, atLimit.id, atLimit.modelBytes);
  await sparseGlb(studio, tooBig.id, tooBig.modelBytes);
  await fs.writeFile(path.join(studio.output, corrupt.localFilename), Buffer.alloc(corrupt.modelBytes), { flag: 'wx' });
  studio.jobs.push(atLimit, tooBig, corrupt);
  await studio.save();

  const restarted = await start();
  const byId = id => restarted.jobsList().find(job => job.id === id);
  assert.equal(byId(atLimit.id).previewAvailable, true);
  assert.deepEqual(await restarted.adminPreviewFile(atLimit.id), { file: allowed, bytes: atLimit.modelBytes });
  assert.equal(byId(tooBig.id).previewAvailable, false);
  assert.equal(byId(tooBig.id).downloadStatus, 'source-only');
  await assert.rejects(restarted.adminPreviewFile(tooBig.id), error => error.status === 413 && /160 MiB/.test(error.message));
  await assert.rejects(restarted.adminPreviewFile(corrupt.id), /not a valid GLB 2\.0/);
});

test('older viewer-eligible files above the product limit retain preview/NVX access but are rejected by product export', async t => {
  const { studio, start } = await fixture(t, async () => assert.fail('Unexpected network request'));
  const job = existingJob();
  const bytes = MAX_PRODUCT_GLB_BYTES + 16;
  const source = await sparseGlb(studio, job.id, bytes);
  job.localFilename = path.basename(source);
  studio.jobs.push(job);
  await studio.save();
  const restarted = await start();
  assert.equal(restarted.jobsList()[0].productExportAvailable, false);
  assert.equal(await restarted.modelFile(job.id), source);
  await restarted.classifyAsset(job.id, 'part', true);
  await assert.rejects(exportAiJobAsProductAssets(restarted, job.id), error => error.status === 413);
  await restarted.classifyAsset(job.id, 'vehicle', true);
  await restarted.publish(job.id, 'v2', true);
  assert.equal(await restarted.publishedFile('v2'), source);
});

test('concurrent checks share a single recovery and UNCERTAIN identity is never fetched or rebound', async t => {
  const urls = [];
  const { studio } = await fixture(t, async (url, options = {}) => {
    assert.equal(options.method ?? 'GET', 'GET');
    urls.push(url);
    if (url === taskUrl) return taskResponse();
    assert.equal(url, firstUrl);
    return new Response(glbHeader());
  });
  const job = existingJob();
  const uncertain = existingJob({ status: 'UNCERTAIN' });
  studio.jobs.push(job, uncertain);
  await Promise.all([studio.refreshJob(job), studio.refreshJob(job)]);
  assert.deepEqual(urls, [taskUrl, firstUrl]);
  assert.equal(await studio.modelFile(job.id), path.join(studio.output, `${job.id}.glb`));
  await Promise.allSettled([studio.refreshJob(uncertain)]);
  await studio.tick();
  assert.equal(uncertain.status, 'UNCERTAIN');
  assert.equal(uncertain.providerTaskId, taskId);
  assert.deepEqual(urls, [taskUrl, firstUrl]);
});

test('redirect outside the trusted Meshy asset host does not send another request or leave a partial file', async t => {
  const urls = [];
  const { studio } = await fixture(t, async (url, options = {}) => {
    urls.push(url);
    assert.equal(options.redirect, 'manual');
    return new Response(null, { status: 302, headers: { Location: 'https://assets.meshy.ai.invalid/not-allowed.glb' } });
  });
  await assert.rejects(studio.downloadGLB(firstUrl, randomUUID()), /trusted/i);
  assert.deepEqual(urls, [firstUrl]);
  assert.deepEqual(await outputFiles(studio), []);
});

test('a completed task response with another ID cannot be used to attach an original', async t => {
  const urls = [];
  const { studio } = await fixture(t, async url => {
    urls.push(url);
    assert.equal(url, taskUrl);
    return taskResponse(firstUrl, { id: randomUUID() });
  });
  const job = existingJob();
  studio.jobs.push(job);
  await assert.rejects(studio.refreshJob(job), /different task ID/i);
  assert.deepEqual(urls, [taskUrl]);
  assert.equal(job.status, 'SUCCEEDED');
  assert.equal(job.providerTaskId, taskId);
  assert.equal(job.consumedCredits, 30);
  assert.deepEqual(await outputFiles(studio), []);
});
