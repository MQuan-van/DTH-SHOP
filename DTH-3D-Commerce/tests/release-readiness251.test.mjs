import assert from 'node:assert/strict';
import { mkdtemp, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { inspectFile, vehicleBindingIssue } from '../tools/release-assets.mjs';
import { frontendEnvSummary, localApi } from '../tools/lib/release-config.mjs';

test('asset audit detects LFS pointers, truncated GLBs and project boundary errors', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dth-release-asset-'));
  try {
    const binary = Buffer.alloc(20);
    binary.write('glTF');
    binary.writeUInt32LE(2, 4);
    binary.writeUInt32LE(binary.length, 8);
    await writeFile(join(root, 'actual.glb'), binary);
    await writeFile(join(root, 'broken.glb'), binary.subarray(0, -1));
    await writeFile(join(root, 'pointer.glb'), 'version https://git-lfs.github.com/spec/v1\n');
    const good = await inspectFile(root, 'actual.glb');
    assert.equal(good.status, 'PRESENT');
    assert.equal(good.bytes, 20);
    assert.match(good.sha256, /^[a-f0-9]{64}$/);
    assert.equal((await inspectFile(root, 'broken.glb')).status, 'INVALID_GLB');
    assert.equal((await inspectFile(root, 'pointer.glb')).status, 'LFS_POINTER');
    assert.equal((await inspectFile(root, 'missing.glb')).status, 'MISSING');
    assert.equal((await inspectFile(root, '../escape.glb')).status, 'UNSAFE_PATH');
  } finally {
    // The only files removed are the named files created in this test.
    for (const file of ['actual.glb', 'broken.glb', 'pointer.glb']) await rm(join(root, file), { force: true });
    await rmdir(root);
  }
});

test('diagnostic API checks are restricted to the configured loopback port', () => {
  assert.equal(localApi({ HOST: '0.0.0.0', PORT: '5501' }).origin, 'http://127.0.0.1:5501');
  assert.equal(localApi({ HOST: '::' }).origin, 'http://[::1]:5000');
  assert.equal(localApi({ HOST: 'preview.example.test' }), null);
  assert.equal(localApi({ PORT: '65536' }), null);
});

test('a published vehicle binding fails if bytes are missing, oversized or equal to a known part', () => {
  const valid = { status: 'PRESENT', bytes: 1024, sha256: 'example-hash' };
  assert.equal(vehicleBindingIssue(valid, new Set()), null);
  assert.equal(vehicleBindingIssue(valid, new Set([valid.sha256])), 'MATCHES_KNOWN_PRODUCT_GLB');
  assert.equal(vehicleBindingIssue({ ...valid, status: 'LFS_POINTER' }, new Set()), 'LFS_POINTER');
  assert.equal(vehicleBindingIssue({ ...valid, bytes: 128 * 1024 * 1024 + 1 }, new Set()), 'OVER_VEHICLE_BYTE_LIMIT');
});

test('frontend config flags VITE Mongo credentials without returning any value', async () => {
  const key = 'VITE_RELEASE_FIXTURE';
  const prior = process.env[key];
  const fixture = 'mongodb+srv://private-user:private-password@example.test/db';
  process.env[key] = fixture;
  try {
    const summary = await frontendEnvSummary();
    assert.equal(summary.secretLike, true);
    assert.doesNotMatch(JSON.stringify(summary), /private-user|private-password|example\.test/);
  } finally {
    if (prior === undefined) delete process.env[key];
    else process.env[key] = prior;
  }
});
