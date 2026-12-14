import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import sharp from 'sharp';
import { AIAssetService } from '../backend/commerce/ai-assets/aiAssets.service.mjs';
import { installAiAssets } from '../backend/commerce/ai-assets/aiAssets.routes.mjs';
import { aiProductRecordId, exportAiJobAsProductAssets, findLinkedShopProducts, verifyAiProductDraft } from '../backend/commerce/ai-assets/aiProducts.export.mjs';

const prefix = '/admin/ai-assets/jobs';
const json = { 'Content-Type': 'application/json' };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

test('Admin can see recovery instructions while state corruption blocks mutations', async t => {
  const { studio, addJob, http } = await fixture(t);
  const job = await addJob();
  const request = await http();
  const status = '/admin/ai-assets/status';
  assert.equal(await request(status, undefined, 'customer').then(response => response.status), 403);
  assert.equal(await request(status).then(response => response.json()).then(value => value.data.stateRecoveryRequired), false);

  const damaged = Buffer.alloc((await fs.stat(studio.statePath)).size);
  await fs.writeFile(studio.statePath, damaged);
  const write = await request(`${prefix}/${job.id}/classification`, { kind: 'part', confirmed: true });
  assert.equal(write.status, 500);
  const diagnostic = await request(status).then(response => response.json()).then(value => value.data);
  assert.equal(diagnostic.stateRecoveryRequired, true);
  assert.match(diagnostic.lastError, /review verified backups/i);
  assert.equal(await request(prefix).then(response => response.status), 500);
  assert.deepEqual(await fs.readFile(studio.statePath), damaged);
});

function fixtureGlb(override = {}) {
  const bin = Buffer.alloc(36);
  bin.writeFloatLE(1, 12);
  bin.writeFloatLE(1, 28);
  const jsonChunk = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    buffers: [{ byteLength: bin.length }], bufferViews: [{ buffer: 0, byteLength: bin.length }],
    accessors: [{ bufferView: 0, componentType: 5126, type: 'VEC3', count: 3, min: [0, 0, 0], max: [1, 1, 0] }],
    ...override }));
  const dataSize = Math.ceil(jsonChunk.byteLength / 4) * 4;
  const buffer = Buffer.alloc(28 + dataSize + bin.length, 32);
  buffer.write('glTF', 0);
  buffer.writeUInt32LE(2, 4);
  buffer.writeUInt32LE(buffer.byteLength, 8);
  buffer.writeUInt32LE(dataSize, 12);
  buffer.write('JSON', 16);
  jsonChunk.copy(buffer, 20);
  buffer.writeUInt32LE(bin.length, 20 + dataSize);
  buffer.write('BIN\0', 24 + dataSize);
  bin.copy(buffer, 28 + dataSize);
  return buffer;
}

async function fixture(t) {
  const parent = await fs.realpath(os.tmpdir());
  const scratch = await fs.mkdtemp(path.join(parent, 'dth-asset-publication-test-'));
  const options = { inbox: path.join(scratch, 'inbox'), output: path.join(scratch, 'generated'),
    key: '', baseUrl: 'https://api.meshy.ai', fetchImpl: () => assert.fail('Publication fixtures never contact Meshy.') };
  const studio = new AIAssetService(options);
  const restarted = [];
  let server;
  t.after(async () => {
    studio.close();
    for (const instance of restarted) instance.close();
    if (server?.listening) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    const checked = await fs.realpath(scratch);
    assert.ok(path.dirname(checked) === parent && checked === path.resolve(scratch));
    await fs.rm(checked, { recursive: true, force: true, maxRetries: 4 });
  });
  await studio.ready();
  studio.close();
  const glb = fixtureGlb();
  const addJob = async (extra = {}, model = glb) => {
    const id = randomUUID();
    const job = { id, status: 'SUCCEEDED', localFilename: id + '.glb', modelBytes: model.length, progress: 100,
      providerTaskId: 'existing-provider-fixture', images: [], publishedTo: [], consumedCredits: 30, ...extra };
    await fs.writeFile(path.join(studio.output, job.localFilename), model, { flag: 'wx' });
    studio.jobs.push(job);
    await studio.save();
    return job;
  };
  const start = async () => {
    const instance = new AIAssetService(options);
    restarted.push(instance);
    await instance.ready();
    instance.close();
    return instance;
  };
  const http = async (Product) => {
    const app = express();
    const router = express.Router();
    app.use(express.json());
    const authenticated = (req, res, next) => req.get('X-Fixture-Role') ? next() : res.sendStatus(401);
    const admin = (req, res, next) => req.get('X-Fixture-Role') === 'admin' ? next() : res.sendStatus(403);
    installAiAssets(router, { authenticated, admin, writeLimit: (_req, _res, next) => next(), productAssetRoot: scratch, Product }, studio);
    app.use('/api/shop', router);
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = `http://127.0.0.1:${server.address().port}/api/shop`;
    return (endpoint, body, role = 'admin') => fetch(url + endpoint, { redirect: 'error',
      signal: AbortSignal.timeout(3000),
      ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
      headers: role ? { ...json, 'X-Fixture-Role': role } : json,
    });
  };
  return { studio, scratch, glb, addJob, start, http };
}

test('HTTP publication endpoints require explicit kind, deny tampered client labels, and persist the confirmed vehicle kind', async t => {
  const { studio, addJob, start, http } = await fixture(t);
  const legacy = await addJob();
  const endpoint = `${prefix}/${legacy.id}`;
  const request = await http();
  const postPublish = `${endpoint}/publish`;
  const postExport = `${endpoint}/export-product`;
  const classify = `${endpoint}/classification`;
  const chooseVehicle = { kind: 'vehicle', confirmed: true };
  assert.equal((await request(classify, chooseVehicle, null)).status, 401);
  assert.equal((await request(classify, chooseVehicle, 'customer')).status, 403);
  assert.equal((await request(classify, { kind: 'vehicle', confirmed: 'true' })).status, 400);
  assert.equal((await request(classify, { kind: 'unknown', confirmed: true })).status, 400);

  const rejectBuild = await request(postPublish, { version: 'v2', kind: 'vehicle', confirmed: true });
  assert.equal(rejectBuild.status, 409);
  assert.match((await rejectBuild.json()).message, /confirm.*complete vehicle/i);
  const rejectExport = await request(postExport, { kind: 'part', confirmed: true });
  assert.equal(rejectExport.status, 409);
  assert.match((await rejectExport.json()).message, /confirm.*part/i);
  assert.deepEqual(studio.manifest(), {});
  assert.equal((await start()).jobsList()[0].assetKind, 'unclassified');

  const chosen = await request(classify, chooseVehicle);
  assert.equal(chosen.status, 200);
  assert.equal((await chosen.json()).data.assetKind, 'vehicle');
  assert.equal((await start()).jobsList()[0].assetKind, 'vehicle');
  assert.deepEqual(studio.manifest(), {}, 'classification alone must not publish');
  assert.equal((await request(postPublish, { version: 'v2', confirmed: false })).status, 400);
  assert.equal((await request(postExport, { confirmed: true })).status, 409);
  const published = await request(postPublish, { version: 'v2', confirmed: true });
  assert.equal(published.status, 200);
  const { data } = await published.json();
  assert.match(studio.manifest()['yamaha-nvx-v2'].url, new RegExp(data.revision));
  const restarted = await start();
  assert.equal(restarted.jobsList()[0].assetKind, 'vehicle');
  assert.equal(restarted.jobsList()[0].consumedCredits, 30);
  assert.equal(restarted.jobsList()[0].providerTaskId, 'existing-provider-fixture');
});

test('only a confirmed part exports a product draft inside the isolated checkout', { timeout: 10_000 }, async t => {
  const { studio, scratch, glb, addJob, http } = await fixture(t);
  const part = await addJob({ publishedTo: ['v1'] });
  const endpoint = `${prefix}/${part.id}`;
  const request = await http();
  assert.equal((await request(`${endpoint}/classification`, { kind: 'part', confirmed: true })).status, 200);
  for (const restorePrevious of [false, true]) {
    const response = await request(`${endpoint}/publish`, { version: 'v1', confirmed: true, restorePrevious });
    assert.equal(response.status, 409);
  }
  assert.deepEqual(studio.manifest(), {});
  assert.equal(studio.jobsList()[0].assetKind, 'part');
  assert.deepEqual(studio.jobsList()[0].restorableNvxVersions, []);
  const frontend = path.join(scratch, 'frontend');
  await fs.mkdir(frontend);
  const reference = path.join(studio.inbox, 'fixture.png');
  const image = await sharp({ create: { width: 24, height: 24, channels: 3, background: 'red' } }).png().toBuffer();
  await fs.writeFile(reference, image, { flag: 'wx' });
  await studio.scan();
  const photo = studio.images[0];
  part.images = [{ id: photo.id, name: photo.name }];

  const draft = await exportAiJobAsProductAssets(studio, part.id, scratch);
  assert.equal(draft.sourceTaskId, part.id);
  assert.equal('active' in draft, false);
  const publicRoot = path.join(frontend, 'public');
  assert.deepEqual(await fs.readFile(path.join(publicRoot, draft.modelUrl)), glb);
  assert.equal((await sharp(await fs.readFile(path.join(publicRoot, draft.imageUrl))).metadata()).format, 'webp');
  assert.deepEqual(studio.manifest(), {});
});

async function posterFixture(studio, scratch, color = 'navy') {
  await fs.mkdir(path.join(scratch, 'frontend'), { recursive: true });
  const name = 'poster-' + color + '.png';
  await sharp({ create: { width: 32, height: 30, channels: 3, background: color } })
    .png().toFile(path.join(studio.inbox, name));
  return (await studio.scan()).find(photo => photo.name === name).id;
}

test('Shop draft requires review of exact model bytes and accepts explicit poster for recovered jobs without references', async t => {
  const { studio, scratch, glb, addJob, http } = await fixture(t);
  const job = await addJob();
  await studio.classifyAsset(job.id, 'part', true);
  const posterImageId = await posterFixture(studio, scratch);
  const request = await http();
  const endpoint = prefix + '/' + job.id + '/export-product';
  const state = await fs.readFile(studio.statePath);

  const missingReview = await request(endpoint, { confirmed: true, posterImageId });
  assert.equal(missingReview.status, 409);
  assert.match((await missingReview.json()).message, /preview the current/i);
  const missingPoster = await request(endpoint, { confirmed: true, reviewedModelSha256: hash(glb) });
  assert.equal(missingPoster.status, 409);
  assert.match((await missingPoster.json()).message, /select a reference image/i);
  const body = { confirmed: true, posterImageId, reviewedModelSha256: hash(glb) };
  assert.equal((await request(endpoint, body, 'customer')).status, 403);
  const result = await request(endpoint, body);
  assert.equal(result.status, 200);
  const { data: draft } = await result.json();
  assert.deepEqual(await verifyAiProductDraft(studio, draft, scratch), draft.aiAssetSource);
  assert.deepEqual(draft.aiAssetSource, { jobId: job.id, sourceSha256: hash(glb), modelSha256: hash(glb), candidateRevision: null });
  assert.deepEqual(await (await request(endpoint, body)).json(), { data: draft });
  assert.deepEqual(await fs.readFile(studio.statePath), state);
  assert.equal(hash(await fs.readFile(path.join(studio.output, job.localFilename))), hash(glb));

  await assert.rejects(verifyAiProductDraft(studio, { ...draft, imageUrl: '/previews/wrong.webp' }, scratch), /do not match/i);
  await assert.rejects(verifyAiProductDraft(studio, { ...draft, aiAssetSource: { ...draft.aiAssetSource, modelSha256: 'f'.repeat(64) } }, scratch), /ai asset changed/i);
  const replacementPoster = await posterFixture(studio, scratch, 'red');
  const unchanged = await fs.readFile(path.join(scratch, 'frontend', 'public', draft.imageUrl));
  const refused = await request(endpoint, { ...body, posterImageId: replacementPoster });
  assert.equal(refused.status, 409);
  assert.match((await refused.json()).message, /already has a different shop poster/i);
  assert.deepEqual(await fs.readFile(path.join(scratch, 'frontend', 'public', draft.imageUrl)), unchanged);
});

test('valid GLB header with no Shop geometry does not become a draft', async t => {
  const { studio, scratch, addJob } = await fixture(t);
  const job = await addJob({}, fixtureGlb({ meshes: [], nodes: [], scenes: [{ nodes: [] }] }));
  await studio.classifyAsset(job.id, 'part', true);
  const posterImageId = await posterFixture(studio, scratch);
  await assert.rejects(exportAiJobAsProductAssets(studio, job.id, scratch, undefined, { posterImageId }),
    error => error.status === 422 && /geometry budget/i.test(error.message));
  await assert.rejects(fs.stat(path.join(scratch, 'frontend', 'public')), { code: 'ENOENT' });
});

test('export cleans up a failure after poster promotion and retries without changing state, original GLB, or existing files', async t => {
  const { studio, scratch, glb, addJob, start } = await fixture(t);
  const job = await addJob();
  await studio.classifyAsset(job.id, 'part', true);
  const notice = await addJob({ status: 'UNCERTAIN' });
  const posterImageId = await posterFixture(studio, scratch);
  const state = await fs.readFile(studio.statePath);
  const link = fs.link;
  const fault = t.mock.method(fs, 'link', async (source, destination) => {
    if (destination.endsWith('.glb')) throw Object.assign(new Error('fixture destination failure'), { code: 'EIO' });
    return link(source, destination);
  });
  const exportDraft = options => exportAiJobAsProductAssets(options.service ?? studio, job.id, scratch, undefined, { posterImageId });
  try { await assert.rejects(exportDraft({}), error => error.status === 503 && /could not store/i.test(error.message)); }
  finally { fault.mock.restore(); }
  const products = path.join(scratch, 'frontend', 'public');
  for (const directory of ['models', 'previews']) {
    assert.deepEqual(await fs.readdir(path.join(products, directory, 'ai-products')), []);
  }
  assert.deepEqual(await fs.readdir(path.join(scratch, 'data', 'ai-product-export')), []);
  const service = await start();
  assert.equal(service.getJob(notice.id).status, 'UNCERTAIN');
  const draft = await exportDraft({ service });
  assert.deepEqual(await fs.readFile(path.join(products, draft.modelUrl)), glb);
  assert.deepEqual(await fs.readFile(path.join(studio.output, job.localFilename)), glb);
  assert.deepEqual(await fs.readFile(studio.statePath), state);
});

test('existing Shop links use immutable bytes across a reloaded AI Studio, not product names', async t => {
  const { studio, scratch, glb, addJob, start, http } = await fixture(t);
  const job = await addJob();
  await studio.classifyAsset(job.id, 'part', true);
  const posterImageId = await posterFixture(studio, scratch);
  const draft = await exportAiJobAsProductAssets(studio, job.id, scratch, undefined, { posterImageId });
  const product = { _id: aiProductRecordId(job.id), name: 'Catalog name edited independently', id: 'existing-shop-part',
    modelUrl: draft.modelUrl, aiAssetSource: draft.aiAssetSource };
  const rows = [{ id: 'same-name-unrelated', name: product.name, modelUrl: '/models/other.glb' }];
  const Product = { find: query => ({ select: () => ({ lean: async () => rows.filter(row =>
    query.$or[0]['aiAssetSource.jobId'].$in.includes(row.aiAssetSource?.jobId) || query.$or[1].modelUrl.$regex.test(row.modelUrl)) }) }) };
  const restarted = await start();
  const lookup = () => findLinkedShopProducts(restarted, Product, scratch, [job]).then(found => found.get(job.id));
  assert.equal(await lookup(), undefined);
  rows.push(product);
  assert.deepEqual(await lookup(), { shopProduct: { id: product.id } });
  const request = await http(Product);
  const listed = await (await request(prefix)).json();
  assert.deepEqual(listed.data.find(item => item.id === job.id).shopProduct, { id: product.id });
  const linked = await request(prefix + '/' + job.id + '/export-product', { confirmed: true });
  assert.deepEqual(await linked.json(), { data: { existingProductId: product.id } });
  delete product.aiAssetSource; // exact canonical legacy path and original hash still prove linkage
  assert.deepEqual(await lookup(), { shopProduct: { id: product.id } });
  rows.push({ ...product, id: 'existing-duplicate' });
  assert.match((await lookup()).shopProductConflict, /multiple products/i);
  rows.pop();
  const changed = Buffer.from(glb);
  changed[changed.length - 1] ^= 1;
  await fs.writeFile(path.join(scratch, 'frontend', 'public', draft.modelUrl), changed);
  assert.match((await lookup()).shopProductConflict, /could not be verified/i);
});

test('unclassified legacy publication stays active and restores only the exact recorded NVX version', async t => {
  const { studio, glb, addJob, start, http } = await fixture(t);
  const legacy = await addJob({ publishedTo: ['v1'] });
  const previous = { jobId: legacy.id, revision: randomUUID(), publishedAt: '2026-01-01T00:00:00Z' };
  studio.published.v1 = previous;
  await studio.save();
  const untouched = await fs.readFile(studio.statePath);
  const restarted = await start();
  assert.deepEqual(await fs.readFile(studio.statePath), untouched);
  assert.equal(restarted.jobsList()[0].assetKind, 'unclassified');
  assert.deepEqual(restarted.jobsList()[0].restorableNvxVersions, ['v1']);
  assert.deepEqual(await fs.readFile(await restarted.publishedFile('v1')), glb);

  const publish = `${prefix}/${legacy.id}/publish`;
  const request = await http();
  const existing = await request('/ai-assets/models/v1.glb', undefined, null);
  assert.equal(existing.status, 200);
  assert.deepEqual(Buffer.from(await existing.arrayBuffer()), glb);
  assert.equal((await request(publish, { version: 'v1', confirmed: true })).status, 409);
  assert.equal((await request(publish, { version: 'v2', confirmed: true, restorePrevious: true })).status, 409);
  assert.deepEqual(studio.published.v1, previous);
  assert.equal((await request('/admin/ai-assets/unpublish', { version: 'v1', confirmed: true })).status, 200);
  assert.equal((await request('/ai-assets/models/v1.glb', undefined, null)).status, 404);
  assert.equal((await request(publish, { version: 'v1', confirmed: true, restorePrevious: true })).status, 200);
  assert.equal(studio.published.v1.jobId, legacy.id);
  assert.equal(studio.published.v2, undefined);
  assert.equal(studio.jobsList()[0].assetKind, 'unclassified');
});

test('classification rejects incomplete or missing originals and rolls back on failed state write', async t => {
  const { studio, addJob, start } = await fixture(t);
  const unfinished = await addJob({ status: 'UNCERTAIN' });
  await assert.rejects(studio.classifyAsset(unfinished.id, 'vehicle', true), error => error.status === 404);
  const missing = await addJob();
  await fs.unlink(path.join(studio.output, missing.localFilename));
  await assert.rejects(studio.classifyAsset(missing.id, 'part', true), error => error.status === 404);
  const succeeded = await addJob();
  const save = studio.save;
  studio.save = async () => { throw new Error('Fixture state write failure'); };
  await assert.rejects(studio.classifyAsset(succeeded.id, 'part', true), /Fixture state write failure/);
  studio.save = save;
  assert.ok(studio.jobsList().every(job => job.assetKind === 'unclassified'));
  assert.ok((await start()).jobsList().every(job => job.assetKind === 'unclassified'));
});
