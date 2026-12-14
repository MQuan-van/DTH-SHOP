/** Offline preparation for a static, packed, indexed GLB with POSITION/NORMAL/TEXCOORD_0. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { auditGLBBytes, AUDIT_LIMITS, parseGLBForAudit } from './lib/glb-part-audit.mjs';
import { AI_PRODUCT_LIMITS, embeddedImageSize, inspectGLB } from '../frontend/src/shop/product/3d/modelValidation.mjs';

const sourceLimits = { ...AUDIT_LIMITS, bytes: 160 * 1024 * 1024 };
export const aiProductLimits250b = AI_PRODUCT_LIMITS;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const align4 = n => Math.ceil(n / 4) * 4;
const codec = 'EXT_meshopt_compression';
const attributes = [['POSITION', 3], ['NORMAL', 3], ['TEXCOORD_0', 2]];
const roundTripVersion = 0;

function checkedSource(bytes) {
  const audit = auditGLBBytes(bytes, { limits: sourceLimits });
  const parsed = parseGLBForAudit(bytes, sourceLimits);
  const doc = parsed.json;
  const primitive = doc.meshes?.[0]?.primitives?.[0];
  assert.ok(audit.counts.meshes === 1 && audit.counts.primitives === 1 && !audit.externalResources.length &&
    audit.chunks.length === 2 && doc.buffers?.length === 1 && !doc.extensionsUsed?.length && !doc.extensionsRequired?.length &&
    !doc.extensions && !doc.skins?.length && !doc.animations?.length && !primitive?.targets?.length && !primitive?.extensions &&
    (primitive?.mode ?? 4) === 4 && Number.isInteger(primitive?.indices) && Object.keys(primitive.attributes).length === attributes.length,
  'Expected one static, uncompressed, embedded indexed triangle primitive.');
  const streams = [...attributes.map(([semantic, width]) => [primitive.attributes[semantic], width]), [primitive.indices, 1]]
    .map(([accessorIndex, width], i) => {
      const accessor = doc.accessors[accessorIndex], isIndex = i === attributes.length;
      const view = doc.bufferViews[accessor?.bufferView];
      const componentWidth = isIndex && accessor?.componentType === 5123 ? 2 : 4;
      const stride = width * componentWidth;
      assert.ok(view && !view.extensions && !view.byteStride && !accessor.sparse && !accessor.normalized &&
        !accessor.byteOffset && accessor.type === ['SCALAR', 'VEC2', 'VEC3'][width - 1] &&
        accessor.componentType === (isIndex ? componentWidth === 2 ? 5123 : 5125 : 5126) &&
        accessor.count * stride === view.byteLength, 'Expected packed float attributes and unsigned indices.');
      const start = view.byteOffset ?? 0;
      const data = parsed.bin.subarray(start, start + view.byteLength);
      return { accessorIndex, accessor, viewIndex: accessor.bufferView, width, stride, data, isIndex };
    });
  assert.ok(streams.slice(0, 3).every(({accessor}) => accessor.count === streams[0].accessor.count), 'Attribute lengths disagree.');
  const images = doc.images || [];
  const usedViews = [...streams.map(stream => stream.viewIndex), ...images.map(image => image.bufferView)];
  assert.ok(new Set(usedViews).size === doc.bufferViews.length && usedViews.length === doc.bufferViews.length &&
    streams.length === doc.accessors.length && new Set(streams.map(stream => stream.accessorIndex)).size === doc.accessors.length,
  'Each bufferView must belong to exactly one supported accessor or embedded image.');
  return { ...parsed, audit, streams,
    images: images.map(({ bufferView, mimeType }) => {
      const view = doc.bufferViews[bufferView];
      const start = view.byteOffset ?? 0;
      const data = parsed.bin.subarray(start, start + view.byteLength);
      return { bufferView, mimeType, data, dimensions: embeddedImageSize(data, mimeType), bytes: data.byteLength, sha256: hash(data) };
    }) };
}

function packGLB(json, buffers) {
  const body = Buffer.from(JSON.stringify(json));
  const metadata = Buffer.alloc(align4(body.length), 0x20);
  body.copy(metadata);
  const binLength = buffers.reduce((sum, buffer) => sum + align4(buffer.byteLength), 0);
  const header = Buffer.alloc(20);
  const binHeader = Buffer.alloc(8);
  [0x46546c67, 2, 28 + metadata.length + binLength, metadata.length, 0x4e4f534a]
    .forEach((value, index) => header.writeUInt32LE(value, index * 4));
  binHeader.writeUInt32LE(binLength, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, metadata, binHeader, ...buffers.flatMap(buffer => {
    const padding = align4(buffer.byteLength) - buffer.byteLength;
    return padding ? [buffer, Buffer.alloc(padding)] : [buffer];
  })]);
}

function repackage(source, streamPayloads, compressed) {
  const json = structuredClone(source.json);
  const payloads = [];
  let offset = 0, decodedOffset = 0;
  const append = data => {
    const start = offset;
    offset += align4(data.byteLength);
    payloads.push(data);
    return start;
  };
  source.streams.forEach((stream, index) => {
    const changed = streamPayloads[index];
    const start = append(changed.data);
    const view = json.bufferViews[stream.viewIndex];
    const accessor = json.accessors[stream.accessorIndex];
    accessor.count = changed.count;
    if (changed.bounds) Object.assign(accessor, changed.bounds);
    const uncompressedLength = changed.count * stream.stride;
    if (compressed) {
      Object.assign(view, { buffer: 1, byteOffset: decodedOffset, byteLength: uncompressedLength,
        extensions: { [codec]: { buffer: 0, byteOffset: start, byteLength: changed.data.byteLength,
          byteStride: stream.stride, count: changed.count, mode: changed.mode } } });
      decodedOffset += align4(uncompressedLength);
    } else Object.assign(view, { byteOffset: start, byteLength: changed.data.byteLength });
  });
  for (const image of source.images) json.bufferViews[image.bufferView].byteOffset = append(image.data);
  json.buffers[0].byteLength = offset;
  if (compressed) {
    json.extensionsUsed = [codec];
    json.extensionsRequired = [codec];
    json.buffers.push({ byteLength: decodedOffset, extensions: { [codec]: { fallback: true } } });
  }
  return packGLB(json, payloads);
}

function preflight(bytes) {
  if (bytes.byteLength > aiProductLimits250b.bytes) {
    return { status: 'blocked', code: 'size', message: 'GLB exceeds the 64 MiB AI Product viewer limit.' };
  }
  try { return { status: 'pass', ...inspectGLB(bytes, aiProductLimits250b) }; }
  catch (error) { return { status: 'blocked', code: error.code, message: error.message }; }
}

export async function losslessWebGLB250b(source) {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const payloads = source.streams.map(stream => {
    // INDICES (instead of TRIANGLES) preserves the exact index sequence and order.
    const mode = stream.isIndex ? 'INDICES' : 'ATTRIBUTES';
    const count = stream.accessor.count;
    const data = MeshoptEncoder.encodeGltfBuffer(stream.data, count, stream.stride, mode, roundTripVersion);
    const roundTrip = new Uint8Array(stream.data.byteLength);
    MeshoptDecoder.decodeGltfBuffer(roundTrip, count, stream.stride, data, mode);
    assert.ok(Buffer.compare(roundTrip, stream.data) === 0, 'Meshopt round-trip changed bytes.');
    return { data, mode, count };
  });
  return repackage(source, payloads, true);
}

const arrayBytes = array => Buffer.from(array.buffer, array.byteOffset, array.byteLength);
const floats = stream => new Float32Array(stream.data.buffer, stream.data.byteOffset, stream.accessor.count * stream.width);

export async function simplifyWebGLB250b(source, { targetTriangles = 1_450_000, maxRelativeError = 0.0005 } = {}) {
  await MeshoptSimplifier.ready;
  const [positions, normals, uv, indexStream] = source.streams;
  const position = floats(positions), normal = floats(normals), uv0 = floats(uv);
  const { count: sourceVertices } = positions.accessor;
  const indices = indexStream.stride === 2
    ? Uint32Array.from(new Uint16Array(indexStream.data.buffer, indexStream.data.byteOffset, indexStream.accessor.count))
    : new Uint32Array(indexStream.data.buffer, indexStream.data.byteOffset, indexStream.accessor.count);
  assert.ok(Number.isInteger(targetTriangles) && targetTriangles >= 1 && targetTriangles * 3 < indices.length &&
    Number.isFinite(maxRelativeError) && maxRelativeError > 0 && maxRelativeError <= 0.001, 'Enter a reduced target and a bounded relative error up to 0.1%.');
  const appearance = new Float32Array(sourceVertices * 5);
  for (let i = 0; i < sourceVertices; i++) {
    appearance[i * 5] = normal[i * 3];
    appearance[i * 5 + 1] = normal[i * 3 + 1];
    appearance[i * 5 + 2] = normal[i * 3 + 2];
    appearance[i * 5 + 3] = uv0[i * 2];
    appearance[i * 5 + 4] = uv0[i * 2 + 1];
  }
  const weights = [1, 1, 1, 1, 1], flags = ['LockBorder'];
  const [simplified, relativeError] = MeshoptSimplifier.simplifyWithAttributes(indices, position, 3, appearance, 5, weights, null,
    targetTriangles * 3, maxRelativeError, flags);
  const [remap, count] = MeshoptSimplifier.compactMesh(simplified);
  const payloads = [position, normal, uv0].map((values, i) => {
    const sourceStream = source.streams[i], width = sourceStream.width;
    const data = new Float32Array(count * width);
    const min = Array(width).fill(Infinity), max = Array(width).fill(-Infinity);
    for (let from = 0; from < remap.length; from++) {
      const to = remap[from];
      if (to === 0xffffffff) continue;
      for (let axis = 0; axis < width; axis++) {
        const v = values[from * width + axis];
        data[to * width + axis] = v;
        min[axis] = Math.min(min[axis], v);
        max[axis] = Math.max(max[axis], v);
      }
    }
    return { data: arrayBytes(data), count, bounds: { min, max } };
  });
  payloads.push({ data: arrayBytes(indexStream.stride === 2 ? Uint16Array.from(simplified) : simplified), count: simplified.length });
  const scale = MeshoptSimplifier.getScale(position, 3);
  return { bytes: repackage(source, payloads, false),
    simplification: { targetTriangles, maxRelativeError, relativeError, extentScale: scale,
      estimatedErrorInSourceUnits: relativeError * scale, normalWeights: weights.slice(0, 3),
      uvWeights: weights.slice(3), flags, achievedTriangles: simplified.length / 3 } };
}

async function writeNew(file, data) {
  const fd = await fs.open(file, 'wx');
  try {
    try { await fd.writeFile(data); }
    finally { await fd.close(); }
  } catch (error) {
    await fs.rm(file, { force: true });
    throw error;
  }
}

const encode = object => JSON.stringify(object, null, 2) + '\n';
const auditImages = source => source.images.map(({ data, ...row }) => row);
const checkPreservation = (source, candidate) => {
  for (const key of ['nodes', 'scenes', 'meshes', 'materials', 'images', 'textures', 'samplers']) {
    assert.deepEqual(candidate.json[key], source.json[key], `Changed ${key} metadata.`);
  }
  for (const image of source.images) {
    const view = candidate.json.bufferViews[image.bufferView];
    assert.equal(hash(candidate.bin.subarray(view.byteOffset, view.byteOffset + view.byteLength)), image.sha256);
  }
};

export async function prepareWebGLB250b(sourcePath, outputDirectory, sourceJobId, options = {}) {
  assert.match(sourceJobId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  const name = sourceJobId.slice(0, 8);
  const outputNames = [`${name}-source-audit.json`, `${name}-web-v1.glb`, `${name}-web-v2.glb`, `${name}-manifest.json`];
  const files = outputNames.map(file => path.resolve(outputDirectory, file));
  const stat = await fs.lstat(sourcePath);
  assert.ok(stat.isFile() && !stat.isSymbolicLink() && stat.size <= sourceLimits.bytes, 'Source must be a regular, bounded file.');
  const actualSource = await fs.realpath(sourcePath);
  const samePath = (a, b) => process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
  assert.ok(!files.some(file => samePath(file, actualSource)), 'Source and output must differ.');
  for (const file of files) {
    const exists = await fs.lstat(file).then(() => true, error => {
      if (error.code !== 'ENOENT') throw error;
      return false;
    });
    if (!exists) continue;
    const actualOutput = await fs.realpath(file).catch(error => {
      if (error.code !== 'ENOENT') throw error;
      return null; // A dangling link still occupies the requested filename.
    });
    assert.ok(!actualOutput || !samePath(actualOutput, actualSource), 'Source and output must differ.');
    assert.fail('The candidate output already exists. Choose a new output directory.');
  }
  const source = checkedSource(await fs.readFile(actualSource));
  await fs.mkdir(outputDirectory, { recursive: true });
  const [auditName, losslessName, reducedName] = outputNames;
  const version = JSON.parse(await fs.readFile(new URL('package.json', import.meta.resolve('meshoptimizer')), 'utf8')).version;
  const audit = { sourceJobId, ...source.audit, images: auditImages(source),
    geometryBytes: source.streams.reduce((sum, stream) => sum + stream.data.byteLength, 0),
    textureBytes: source.images.reduce((sum, image) => sum + image.data.byteLength, 0),
    sourceShape: { asset: source.json.asset, primitive: source.json.meshes[0].primitives[0], materials: source.json.materials } };
  await writeNew(files[0], encode(audit)); // record source evidence before transformation
  const lossless = await losslessWebGLB250b(source);
  checkPreservation(source, parseGLBForAudit(lossless, sourceLimits));
  await writeNew(files[1], lossless);
  const losslessPreflight = preflight(lossless);
  const candidates = [{ path: losslessName, method: 'Meshopt v0 lossless byte round-trip', bytes: lossless.byteLength,
    sha256: hash(lossless), vertices: audit.counts.positions, triangles: audit.counts.triangles,
    extensionsRequired: [codec], preflight: losslessPreflight, reviewStatus: 'needs-review' }];
  if (losslessPreflight.status !== 'pass' && options.allowSimplification === true) {
    const { bytes, simplification } = await simplifyWebGLB250b(source, options);
    const reduced = checkedSource(bytes);
    checkPreservation(source, reduced);
    await writeNew(files[2], bytes);
    const originalBounds = audit.sceneBounds.bounds;
    const newBounds = reduced.audit.sceneBounds.bounds;
    const boundsDelta = Object.fromEntries(['min', 'max'].map(key => [key, newBounds[key].map((value, i) => value - originalBounds[key][i])]));
    candidates.push({ path: reducedName, method: 'Normal- and UV-aware Meshopt simplification into plain GLB',
      bytes: bytes.byteLength, sha256: hash(bytes), vertices: reduced.audit.counts.positions, triangles: reduced.audit.counts.triangles,
      sceneBounds: newBounds, boundsDelta, simplification, extensionsRequired: [], preflight: preflight(bytes), reviewStatus: 'needs-review' });
  }
  assert.equal(hash(await fs.readFile(actualSource)), audit.sha256, 'Source bytes changed during preparation.');
  const manifest = { schemaVersion: 1, sourceJobId, sourceSha256: audit.sha256, sourceAudit: auditName,
    tool: { name: 'meshoptimizer', version, dependency: 'existing lockfile' },
    sourceBytes: audit.bytes, sourceBounds: audit.sceneBounds.bounds, imagesUnchanged: audit.images, status: 'needs-review', candidates };
  await writeNew(files[3], encode(manifest));
  return manifest;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const [sourcePath, outputDirectory, jobId] = args.filter(arg => arg !== '--allow-simplification');
  if (!sourcePath || !outputDirectory || !jobId) {
    process.stderr.write('Usage: node tools/prepare-web-glb250b.mjs <source.glb> <new-output-directory> <local-job-uuid> [--allow-simplification]\n');
    process.exitCode = 1;
  } else {
    try {
      const manifest = await prepareWebGLB250b(sourcePath, outputDirectory, jobId, {
        allowSimplification: args.includes('--allow-simplification'),
      });
      process.stdout.write(encode(manifest));
    }
    catch (error) { process.stderr.write(`Asset preparation failed: ${error.message}\n`); process.exitCode = 1; }
  }
}
