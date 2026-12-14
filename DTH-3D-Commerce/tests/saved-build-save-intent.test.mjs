import test from 'node:test';
import assert from 'node:assert/strict';
import { savedBuildSaveIntent236 } from '../frontend/src/shop/discovery174/savedBuildSave236.logic.mjs';

const config = { schemaVersion: 1, vehicleId: 'yamaha-nvx-v2', revision: 5,
  selections: [{ productId: 'ohlins', category: 'suspension' }, { productId: 'wheel', category: 'rims' }] };
const body = { name: 'My NVX', description: '', configuration: config };

test('lost-ACK retries retain exact create/update intent while irrelevant local revisions and row order cannot duplicate a save', () => {
  const scope = Symbol(), key = () => 'stable-request-key';
  for (const record of [null, { id: 'original-build', revision: 8 }]) {
    const intent = savedBuildSaveIntent236(null, scope, body, record, key);
    const reordered = { ...body, configuration: { ...config, revision: 200, selections: [...config.selections].reverse() } };
    assert.equal(savedBuildSaveIntent236(intent, scope, reordered, record, () => assert.fail('retry generated a new key')), intent);
    assert.equal(intent.body.configuration.revision, 0);
    assert.equal(intent.body.revision, record?.revision);
    assert.equal(intent.recordId, record?.id || null);
    assert.notEqual(intent.body.configuration.selections, config.selections);
    assert.deepEqual(config.selections.map(ref => ref.productId), ['ohlins', 'wheel']);
  }
});

test('different owners, targets, revisions, names or selections never replay another save intent', () => {
  const scope = Symbol(), record = { id: 'original-build', revision: 8 };
  const original = savedBuildSaveIntent236(null, scope, body, record, () => 'first-key');
  for (const [nextScope, nextBody, nextRecord] of [
    [Symbol(), body, record], [scope, body, { ...record, id: 'another-build' }],
    [scope, body, { ...record, revision: 9 }], [scope, { ...body, name: 'Different' }, record],
    [scope, { ...body, configuration: { ...config, selections: [] } }, record], [scope, body, null],
  ]) {
    const next = savedBuildSaveIntent236(original, nextScope, nextBody, nextRecord, () => 'new-key');
    assert.notEqual(next, original);
    assert.equal(next.key, 'new-key');
  }
});
