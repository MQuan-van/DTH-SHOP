import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { lstat, open, readdir, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { NVX_MODELS } from '../frontend/src/shop/discovery174/nvx3d/nvx3d.config.mjs';
import { STUDIO_STILLS25 } from '../frontend/src/experience/spatial25/static-previews25.mjs';
import { MAX_MODEL_BYTES } from '../backend/commerce/ai-assets/aiAssets.logic.mjs';
import { backendEnv, distDir, localJson, publicDir, readJson, root, runtimeDirs } from './lib/release-config.mjs';

const assetRef = /^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+\.(?:glb|gltf|bin|ktx2|jpe?g|png|webp|avif|gif|svg|js|wasm|json|txt|mp4|webm)$/i;
const idPattern = /^[a-zA-Z0-9_-]{1,128}$/;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const publicUnsafe = /(?:^|\/)(?:backups?|web-candidates|\.dth-ai-studio)(?:\/|$)|\.(?:blend\d*|fbx|zip|bak|pem|pfx|key|7z|bson)$/i;
const within = (parent, file) => {
  const rel = relative(parent, file);
  return rel !== '' && rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel);
};

export async function inspectFile(directory, ref, { hash = true } = {}) {
  const file = resolve(directory, ref);
  if (!within(directory, file)) return { status: 'UNSAFE_PATH' };
  try {
    const stat = await lstat(file);
    if (!stat.isFile() || !within(await realpath(directory), await realpath(file))) return { status: 'UNSAFE_PATH' };
    const handle = await open(file, 'r');
    const header = Buffer.alloc(32);
    try { await handle.read(header, 0, 32, 0); } finally { await handle.close(); }
    if (header.toString('ascii').startsWith('version https://git-lfs.github')) return { status: 'LFS_POINTER', bytes: stat.size };
    if (/\.glb$/i.test(ref) && (stat.size < 20 || header.toString('ascii', 0, 4) !== 'glTF' ||
      header.readUInt32LE(4) !== 2 || header.readUInt32LE(8) !== stat.size)) {
      return { status: 'INVALID_GLB', bytes: stat.size };
    }
    if (stat.size === 0) return { status: 'EMPTY', bytes: 0 };
    if (!hash) return { status: 'PRESENT', bytes: stat.size };
    const digest = createHash('sha256');
    for await (const chunk of createReadStream(file)) digest.update(chunk);
    return { status: 'PRESENT', bytes: stat.size, sha256: digest.digest('hex') };
  } catch (error) {
    return { status: error.code === 'ENOENT' ? 'MISSING' : 'UNREADABLE' };
  }
}

async function fileList(directory, prefix = '') {
  const entries = await readdir(join(directory, prefix), { withFileTypes: true }).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return [];
  });
  const refs = [];
  for (const entry of entries) {
    const ref = prefix ? prefix + '/' + entry.name : entry.name;
    if (entry.isDirectory() && !entry.isSymbolicLink()) refs.push(...await fileList(directory, ref));
    else refs.push(ref);
  }
  return refs;
}

export function vehicleBindingIssue(file, knownPartHashes) {
  if (file.status !== 'PRESENT') return file.status;
  if (file.bytes > MAX_MODEL_BYTES) return 'OVER_VEHICLE_BYTE_LIMIT';
  return knownPartHashes.has(file.sha256) ? 'MATCHES_KNOWN_PRODUCT_GLB' : null;
}

export async function inventory({ env, live = false, build = false, bundleOnly = false } = {}) {
  if (live || !bundleOnly) env ??= await backendEnv();
  const files = [], failed = [], pending = [];
  const publicRefs = new Map();
  function reference(value, category, use) {
    if (!value) return;
    const ref = typeof value === 'string' && value.split(/[?#]/, 1)[0];
    if (!ref || !assetRef.test(ref)) {
      const machine = typeof value === 'string' && /^(?:[a-z]:[\\/]|\\\\|file:)/i.test(value);
      const issue = { category, status: machine ? 'MACHINE_PATH' : 'UNSUPPORTED_REFERENCE', uses: [use] };
      files.push(issue);
      failed.push(issue);
      return;
    }
    const record = publicRefs.get(ref) || { category, ref, uses: [] };
    if (!record.uses.includes(use)) record.uses.push(use);
    publicRefs.set(ref, record);
  }
  function catalog(records, source) {
    for (const [index, product] of records.entries()) {
      const sku = idPattern.test(product?.id || '') ? product.id : 'row-' + (index + 1);
      reference(product?.modelUrl, 'A', source + ' ' + sku + ' model');
      reference(product?.imageUrl, 'C', source + ' ' + sku + ' fallback');
    }
  }
  const baseline = await readJson(join(root, 'shared', 'catalog.json'));
  catalog(baseline.products, 'Bundled catalog/seed');
  const liveResult = live ? await localJson('/api/shop/products', env) : null;
  if (liveResult?.ok && Array.isArray(liveResult.data?.data) && liveResult.data.data.length) {
    catalog(liveResult.data.data, 'Active API catalog');
  } else {
    const reason = live ? (liveResult.reason || 'CATALOG_EMPTY_OR_INVALID') : 'NOT_REQUESTED';
    pending.push({ check: 'Active API catalog', status: live ? 'BLOCKED' : 'NOT RUN', reason });
    if (live) failed.push({ check: 'Active API catalog', status: 'BLOCKED', reason });
  }
  for (const [id, model] of Object.entries(NVX_MODELS)) {
    if (model.file) reference('/' + model.file, 'B', 'Build/Garage base ' + id);
    else pending.push({ check: id + ' base GLB', status: 'UNCONFIGURED', reason: 'No bundled GLB; published manifest can supply one.' });
  }
  reference('/previews/gallery24/manifest.json', 'C', 'Gallery 24 manifest');
  const gallery = await readJson(join(publicDir, 'previews', 'gallery24', 'manifest.json')).catch(() => ({ records: [] }));
  for (const { modelUrl, image } of gallery.records) {
    reference(modelUrl, 'A', 'Gallery 24 capture source');
    reference(image, 'C', 'Gallery 24 fallback');
  }
  for (const { modelUrl, src } of STUDIO_STILLS25) {
    reference(modelUrl, 'A', 'Studio 25 capture source');
    reference(src, 'C', 'Studio 25 still');
    reference(modelUrl.replace(/^\/models\//, '/previews/').replace(/\.glb$/, '.webp'), 'C', 'Shop imported product fallback');
  }
  for (const decoder of ['draco/draco_decoder.js', 'draco/draco_decoder.wasm', 'draco/draco_wasm_wrapper.js',
    'basis/basis_transcoder.js', 'basis/basis_transcoder.wasm', 'THREE-LICENSE.txt']) {
    reference('/decoders/nvx3d/' + decoder, 'D', 'Three.js vehicle/product viewer');
  }
  for (const file of await fileList(publicDir)) {
    if (publicUnsafe.test(file) || /(?:^|\/)\.env(?:\.|$)/i.test(file)) {
      failed.push({ check: 'Unexpected file under frontend/public', status: 'PRIVATE_OR_CANDIDATE_FILE' });
      continue;
    }
    const category = file.startsWith('models/nvx/') ? 'B' : file.startsWith('models/') ? 'A' :
      file.startsWith('decoders/') ? 'D' : 'C';
    if (!publicRefs.has('/' + file)) reference('/' + file, category, 'Bundled public asset; catalog use unverified');
  }
  for (const entry of publicRefs.values()) {
    const ref = entry.ref.slice(1);
    const file = { ...entry, ...await inspectFile(publicDir, ref), deployment: 'Vite public → frontend/dist' };
    if (build && file.status === 'PRESENT') {
      const copy = await inspectFile(distDir, ref);
      file.buildStatus = copy.status !== 'PRESENT' ? copy.status : copy.sha256 === file.sha256 ? 'PRESENT' : 'HASH_MISMATCH';
    }
    files.push(file);
    if (file.status !== 'PRESENT' || (file.buildStatus && file.buildStatus !== 'PRESENT')) failed.push(file);
  }

  let runtime = [];
  if (bundleOnly) pending.push({ check: 'Runtime AI assets', status: 'NOT RUN', reason: 'Isolated bundle scope; run release:assets -- --live --build on the intended host.' });
  else runtime = await inspectRuntime(env, files, failed, pending);
  const candidatesDir = join(root, 'assets', 'web-candidates', 'step25-0b');
  for (const ref of await fileList(candidatesDir)) {
    if (!/^[A-Za-z0-9_-]+\.(?:glb|json)$/.test(ref)) continue;
    files.push({ category: 'F', ref: 'assets/web-candidates/step25-0b/' + ref, ...await inspectFile(candidatesDir, ref),
      uses: ['Step 25.0B review only'], deployment: 'Excluded; approval/publish workflow required' });
  }
  return { liveCatalog: liveResult?.ok && Array.isArray(liveResult.data?.data) ? liveResult.data.data.length : null,
    buildCompared: build, runtime, pending, failed, files };
}

async function inspectRuntime(env, files, failed, pending) {
  const { inbox, output } = runtimeDirs(env);
  const runtime = Object.entries({ inbox, output }).map(([key, dir]) => {
    if (dir === publicDir || within(publicDir, dir) || dir === distDir || within(distDir, dir)) {
      failed.push({ check: 'AI asset ' + key, status: 'RUNTIME_DIR_INSIDE_PUBLIC_BUILD' });
    }
    return { key, outsideProject: !within(root, dir), machinePath: /^[a-z]:[\\/]/i.test(dir),
      deployment: 'Configure a persistent private volume; lives outside public bundle.' };
  });
  const state = await readJson(join(output, '.dth-ai-studio', 'state.json')).catch(error => {
    if (error.code !== 'ENOENT') failed.push({ check: 'AI asset state', status: 'UNREADABLE' });
    else pending.push({ check: 'AI asset state', status: 'NOT FOUND', reason: 'Optional when Meshy and published overrides are unused.' });
    return null;
  });
  const bindings = new Map();
  for (const version of ['v1', 'v2', 'v3']) {
    const pointer = state?.published?.[version];
    if (!pointer) continue;
    const job = Array.isArray(state?.jobs) && state.jobs.find(row => row.id === pointer.jobId);
    if (!uuid.test(pointer.jobId || '') || job?.localFilename !== pointer.jobId + '.glb') {
      failed.push({ check: 'NVX ' + version + ' published binding', status: 'INVALID_BINDING' });
      continue;
    }
    const name = job.localFilename;
    const uses = bindings.get(name) || [];
    uses.push('/api/shop/ai-assets/models/' + version + '.glb');
    bindings.set(name, uses);
  }
  const outputNames = (await readdir(output).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return [];
  })).filter(name => uuid.test(name.replace(/\.glb$/, '')) && name.endsWith('.glb'));
  const knownPartHashes = new Set(files.filter(file => file.category === 'A' && file.sha256 &&
    file.uses.some(use => use !== 'Bundled public asset; catalog use unverified')).map(file => file.sha256));
  for (const ref of new Set([...outputNames, ...bindings.keys()])) {
    const uses = bindings.get(ref);
    const file = { category: 'E', ref: 'AI_ASSET_OUTPUT/' + ref, ...await inspectFile(output, ref),
      uses: uses || ['Private generated/source asset'], deployment: 'Private persistent volume' };
    files.push(file);
    if (uses) {
      const status = vehicleBindingIssue(file, knownPartHashes);
      if (status) failed.push({ check: uses.join(', '), status, ref: file.ref });
    }
  }
  return runtime;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const report = await inventory({ live: process.argv.includes('--live'), build: process.argv.includes('--build'),
      bundleOnly: process.argv.includes('--bundle') });
    if (process.argv.includes('--json')) console.log(JSON.stringify(report, null, 2));
    else {
      console.log(report.files.length + ' assets inspected, ' + report.failed.length + ' required issues.');
      for (const item of report.failed) console.log('FAIL', item.check || item.ref || item.uses?.join(', '), item.buildStatus || item.status);
      for (const item of report.pending) console.log(item.status, item.check + ' · ' + item.reason);
    }
    if (report.failed.length) process.exitCode = 1;
  } catch {
    console.error('FAIL Asset inventory could not read its configured source directories or manifests.');
    process.exitCode = 1;
  }
}
