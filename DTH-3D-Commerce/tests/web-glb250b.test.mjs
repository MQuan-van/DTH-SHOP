import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { aiProductLimits250b, prepareWebGLB250b } from '../tools/prepare-web-glb250b.mjs';
import { parseGLBForAudit } from '../tools/lib/glb-part-audit.mjs';
import { inspectGLB } from '../frontend/src/shop/product/3d/modelValidation.mjs';
import { MeshoptDecoder } from 'meshoptimizer';
import { AIAssetService } from '../backend/commerce/ai-assets/aiAssets.service.mjs';
import { shopCandidateFile } from '../backend/commerce/ai-assets/aiShop.prepare.mjs';

const id = '01234567-1111-2222-3333-444455556666';
const hash = data => createHash('sha256').update(data).digest('hex');
const glbName = '01234567-web-v1.glb';

function fixture(overrides = {}, paddingBytes = 0) {
  const attributes = [
    new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
    new Float32Array([0, 0, 1, 0, 0, 1]),
    new Uint32Array([0, 1, 2]),
  ];
  let offset = 0;
  const bin = Buffer.concat(attributes.map(data => Buffer.from(data.buffer)));
  const bufferViews = attributes.map(data => {
    const entry = { buffer: 0, byteOffset: offset, byteLength: data.byteLength };
    offset += data.byteLength;
    return entry;
  });
  const doc = {
    asset: { version: '2.0' }, buffers: [{ byteLength: bin.length + paddingBytes }], bufferViews,
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: 3, type: 'VEC2' },
      { bufferView: 3, componentType: 5125, count: 3, type: 'SCALAR' },
    ],
    materials: [{ doubleSided: true }], meshes: [{ primitives: [{
      attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0,
    }] }],
    nodes: [{ mesh: 0, translation: [1, 2, 3], extras: { anchor: 'fixture' } }],
    scene: 0, scenes: [{ nodes: [0] }], ...overrides,
  };
  const jsonText = JSON.stringify(doc);
  const json = Buffer.from(jsonText.padEnd(Math.ceil(jsonText.length / 4) * 4, ' '));
  const header = Buffer.alloc(20);
  [0x46546c67, 2, 28 + json.length + bin.length + paddingBytes, json.length, 0x4e4f534a]
    .forEach((value, index) => header.writeUInt32LE(value, index * 4));
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(bin.length + paddingBytes, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, json, binHeader, bin]);
}

async function folders(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dth-web-glb250b-'));
  // Each test removes only its known private files and directories.
  const output = path.join(root, 'out');
  const source = path.join(root, 'source.glb');
  t.after(async () => {
    const expected = ['01234567-source-audit.json', glbName, '01234567-web-v2.glb', '01234567-manifest.json'];
    for (const file of [source, ...expected.map(name => path.join(output, name))]) await fs.rm(file, { force: true });
    await fs.rmdir(output).catch(error => { if (error.code !== 'ENOENT') throw error; });
    await fs.rmdir(root);
  });
  return { output, source };
}

test('Web GLB preparation fails closed on a broken header, an LFS pointer and an undeclared decoder workflow', async t => {
  const { output, source } = await folders(t);
  const cases = [
    [Buffer.alloc(32), 'header'],
    [Buffer.from('version https://git-lfs.github.com/spec/v1\noid sha256:' + '0'.repeat(64)), 'lfs-pointer'],
    [fixture({ extensionsUsed: ['KHR_texture_basisu'], extensionsRequired: ['KHR_texture_basisu'] }), /uncompressed/],
  ];
  for (const [data, error] of cases) {
    await fs.writeFile(source, data);
    await assert.rejects(prepareWebGLB250b(source, output, id), actual => error instanceof RegExp ? error.test(actual.message) : actual.code === error);
    assert.equal(hash(await fs.readFile(source)), hash(data));
  }
  await assert.rejects(fs.stat(output), { code: 'ENOENT' });
});

test('Shop preparation rolls back an interrupted state update, then reuses only a verified installed candidate', async t => {
  const parent = await fs.realpath(os.tmpdir());
  const scratch = await fs.mkdtemp(path.join(parent, 'dth-shop-prepare-test-'));
  const output = path.join(scratch, 'output');
  const studio = new AIAssetService({ inbox: path.join(scratch, 'inbox'), output, key: '' });
  t.after(async () => {
    studio.close();
    const checked = await fs.realpath(scratch);
    assert.equal(checked, scratch);
    assert.equal(path.dirname(checked), parent);
    await fs.rm(checked, { recursive: true, force: true, maxRetries: 4 });
  });
  await studio.ready();
  studio.close();
  const paddingBytes = aiProductLimits250b.bytes;
  const header = fixture({}, paddingBytes);
  const sourcePath = path.join(output, `${id}.glb`);
  const candidateFolder = path.join(output, '.dth-ai-studio', 'shop-candidates');
  await fs.writeFile(sourcePath, header, { flag: 'wx' });
  const sourceBytes = header.length + paddingBytes;
  await fs.truncate(sourcePath, sourceBytes);
  const sourceHash = async () => {
    const digest = createHash('sha256');
    for await (const chunk of createReadStream(sourcePath)) digest.update(chunk);
    return digest.digest('hex');
  };
  const originalHash = await sourceHash();
  const part = { id, status: 'SUCCEEDED', assetClassification: { kind: 'part', confirmedAt: '2026-01-01T00:00:00Z' }, modelBytes: sourceBytes,
    localFilename: `${id}.glb`, images: [], publishedTo: [] };
  studio.jobs.push(part);
  await studio.save();
  const before = await fs.readFile(studio.statePath);
  const failedWrite = t.mock.method(studio, 'updateJob', async () => { throw new Error('Simulated state write failure'); });
  await assert.rejects(studio.prepareForShop(id), /Simulated state write failure/);
  assert.deepEqual(await fs.readFile(studio.statePath), before);
  assert.deepEqual(await fs.readdir(candidateFolder), []);
  assert.equal(studio.getJob(id).shopCandidate, undefined);
  failedWrite.mock.restore();

  const candidate = await studio.prepareForShop(id);
  assert.equal(candidate.sourceSha256, originalHash);
  const { file } = await shopCandidateFile(studio, studio.getJob(id), candidate.revision);
  assert.deepEqual(await studio.prepareForShop(id), candidate);
  assert.deepEqual(await fs.readdir(candidateFolder), [path.basename(file)]);
  await fs.writeFile(file, Buffer.alloc(candidate.bytes));
  await assert.rejects(shopCandidateFile(studio, studio.getJob(id), candidate.revision), /missing, changed, or fails Shop validation/);
  await fs.rm(file);
  await assert.rejects(shopCandidateFile(studio, studio.getJob(id), candidate.revision), /missing, changed, or fails Shop validation/);
  assert.equal(await sourceHash(), originalHash);
});

test('Web GLB preparation refuses to write a source path as candidate', async t => {
  const { output } = await folders(t);
  await fs.mkdir(output);
  const source = path.join(output, glbName);
  const data = fixture();
  await fs.writeFile(source, data);
  await assert.rejects(prepareWebGLB250b(source, output, id), /Source and output must differ/);
  assert.deepEqual(await fs.readFile(source), data);
});

test('Web GLB product preflight enforces byte and geometry limits independently', () => {
  const file = fixture();
  assert.throws(() => inspectGLB(file, { ...aiProductLimits250b, bytes: file.length - 1 }), { code: 'size' });
  assert.throws(() => inspectGLB(file, { ...aiProductLimits250b, triangles: 0 }), { code: 'complexity' });
});

test('Web GLB preparation preserves source and exact decoded streams, hashes the candidate and refuses overwrite', async t => {
  const { output, source } = await folders(t);
  const data = fixture();
  await fs.writeFile(source, data);
  const written = await prepareWebGLB250b(source, output, id);
  assert.equal(written.sourceSha256, hash(data));
  assert.equal(written.status, 'needs-review');
  assert.equal(written.candidates.length, 1);
  assert.equal(written.candidates[0].preflight.status, 'pass');
  const encoded = await fs.readFile(path.join(output, glbName));
  assert.notEqual(hash(encoded), hash(data));
  assert.equal(written.candidates[0].sha256, hash(encoded));
  assert.equal(written.candidates[0].bytes, encoded.length);
  const original = parseGLBForAudit(data), candidate = parseGLBForAudit(encoded);
  assert.deepEqual(candidate.json.nodes, original.json.nodes);
  assert.deepEqual(candidate.json.materials, original.json.materials);
  await MeshoptDecoder.ready;
  for (const [i, view] of candidate.json.bufferViews.entries()) {
    const compression = view.extensions.EXT_meshopt_compression;
    const decoded = Buffer.alloc(view.byteLength);
    MeshoptDecoder.decodeGltfBuffer(decoded, compression.count, compression.byteStride,
      candidate.bin.subarray(compression.byteOffset, compression.byteOffset + compression.byteLength), compression.mode);
    const sourceView = original.json.bufferViews[i];
    assert.deepEqual(decoded, original.bin.subarray(sourceView.byteOffset, sourceView.byteOffset + sourceView.byteLength));
  }
  await assert.rejects(prepareWebGLB250b(source, output, id), /already exists/);
  assert.deepEqual(await fs.readFile(path.join(output, glbName)), encoded);
  assert.deepEqual(await fs.readFile(source), data);
});
