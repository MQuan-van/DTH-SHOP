import test from 'node:test';
import assert from 'node:assert/strict';
import { aiDraftSaveReason, productAiAssetSource } from '../frontend/src/shop/admin/aiProductForm.logic.mjs';

const jobId = '11111111-0000-4000-8000-000000000001';
const revision = '11111111-0000-4000-8000-000000000002';
const sourceSha256 = 'a'.repeat(64);
const modelSha256 = 'b'.repeat(64);
const source = { jobId, sourceSha256, modelSha256, candidateRevision: revision };
const original = { jobId, sourceSha256, modelSha256: sourceSha256, candidateRevision: null };
const modelUrl = '/models/ai-products/' + jobId + '-' + revision + '.glb';
const imageUrl = '/previews/ai-products/' + jobId + '-' + revision + '.webp';

test('the editor accepts a matched AI model and poster pair with the canonical source', () => {
  assert.deepEqual(productAiAssetSource({ sourceTaskId: jobId, aiAssetSource: source, modelUrl, imageUrl }), source);
  assert.deepEqual(productAiAssetSource({
    aiAssetSource: original, modelUrl: '/models/ai-products/' + jobId + '.glb',
    imageUrl: '/previews/ai-products/' + jobId + '.webp',
  }), original);
});

test('an AI handoff rejects mixed revisions, wrong job IDs and mismatched original hashes', () => {
  const handoff = { sourceTaskId: jobId, aiAssetSource: source, modelUrl, imageUrl };
  assert.equal(productAiAssetSource({ ...handoff, imageUrl: '/previews/ai-products/' + jobId + '.webp' }), null);
  assert.equal(productAiAssetSource({ ...handoff, sourceTaskId: revision }), null);
  assert.equal(productAiAssetSource({ ...handoff, aiAssetSource: { ...source, candidateRevision: '../' } }), null);
  assert.equal(productAiAssetSource({
    ...handoff, aiAssetSource: { ...original, modelSha256 }, modelUrl: '/models/ai-products/' + jobId + '.glb',
    imageUrl: '/previews/ai-products/' + jobId + '.webp',
  }), null);
  assert.equal(productAiAssetSource({ ...handoff, aiAssetSource: undefined }), null);
});

test('AI drafts require decisions and accept saving a hidden product after review', () => {
  const draft = {
    id: 'shop-example', name: 'Example', category: 'suspension', price: '2400000',
    finish: 'Graphite', description: 'Demo example', vehicleIds: ['yamaha-nvx-v2'], active: false,
  };
  assert.match(aiDraftSaveReason({ ...draft, id: ' ' }, true), /product ID/);
  assert.match(aiDraftSaveReason({ ...draft, category: '' }, true), /category/);
  assert.match(aiDraftSaveReason({ ...draft, price: '' }, true), /price/);
  assert.match(aiDraftSaveReason({ ...draft, vehicleIds: [] }, true), /vehicle/);
  assert.match(aiDraftSaveReason(draft, false), /review/);
  assert.equal(aiDraftSaveReason(draft, true), '');
  assert.equal(draft.active, false);
});
