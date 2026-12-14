import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { industrialCatalog, industrialSelection, stepIndustrialProduct, industrialShopHref,
  acceptsIndustrialStatus, industrialFacts, industrialPrice } from '../frontend/src/experience/studioIndustrialPreview/industrial.logic.mjs';

const snapshot = JSON.parse(await readFile(new URL('../artifacts/demo-order-loop-20261206/catalog.json', import.meta.url), 'utf8'));
const source = structuredClone(snapshot.products);
const products = industrialCatalog(source);

test('real snapshot uses existing Studio publication/display policy without mutating records', () => {
  assert.equal(products.length, 20);
  assert.deepEqual(source, snapshot.products);
  assert.ok(products.some(item => item.id === 'ohlins' && item.modelUrl.includes('/models/ai-products/')));
  assert.ok(!products.some(item => item.category === 'suspension' && item.modelUrl.includes('/dth-demo/')));
  assert.ok(products.find(item => item.id === 'apex-wheels').category === 'rims');
});
test('inactive, duplicate and invalid Shop records cannot enter the showcase', () => {
  const sample = source.find(item => item.id === 'ohlins');
  const list = industrialCatalog([sample, sample, { ...sample, id: 'inactive', slug: 'inactive', active: false },
    { ...sample, id: 'bad-route', slug: '../account' }]);
  assert.deepEqual(list.map(item => item.id), ['ohlins']);
});
test('category switch cannot retain another category product; empty category has no substitute', () => {
  const changed = industrialSelection(products, 'rims', 'ohlins');
  assert.equal(changed.product.category, 'rims');
  assert.equal(changed.index, 0);
  assert.deepEqual(industrialSelection(products, 'tires', 'ohlins'), { list: [], product: null, index: -1 });
});
test('manual previous/next wrap within the actual category, not the complete catalog', () => {
  const { list } = industrialSelection(products, 'suspension');
  assert.equal(list.length, 4);
  assert.equal(stepIndustrialProduct(list, list.at(-1).id, 1), list[0].id);
  assert.equal(stepIndustrialProduct(list, list[0].id, -1), list.at(-1).id);
  assert.equal(stepIndustrialProduct([], 'ohlins', 1), null);
});
test('late GLB readiness cannot mark a newer selection ready', () => {
  assert.equal(acceptsIndustrialStatus('profender', { productId: 'ohlins', phase: 'ready' }), false);
  assert.equal(acceptsIndustrialStatus('profender', { productId: 'profender', phase: 'error' }), true);
  assert.equal(acceptsIndustrialStatus(null, { productId: null, phase: 'ready' }), false);
});
test('missing model remains an explicit catalog record; another product model is never substituted', () => {
  const record = { ...source.find(item => item.id === 'apex-brakes'), modelUrl: '' };
  const result = industrialCatalog([record]);
  assert.equal(result.length, 1);
  assert.equal(result[0].modelUrl, '');
  assert.equal(industrialShopHref(result[0]), '/products/apex-brakes');
});
test('published hash binding applies only to its exact asset URL and preserves demo disclosure', () => {
  const sample = source.find(item => item.id === 'ohlins'), sha256 = 'a'.repeat(64);
  const result = industrialCatalog([sample], { modelUrl: sample.modelUrl, sha256 })[0];
  assert.equal(result.modelUrl, `${sample.modelUrl}?v=${sha256}`);
  assert.equal(result.demoOnly, true);
  assert.equal(industrialCatalog([sample], { modelUrl: '/models/other.glb', sha256 })[0].modelUrl, sample.modelUrl);
});
test('details render only source-backed scalar facts and valid integer VND price', () => {
  assert.deepEqual(industrialFacts({ finish: 'Black', specs: { Width: '100 mm', Flag: true, Missing: null } }),
    [['Finish', 'Black'], ['Width', '100 mm']]);
  assert.equal(industrialPrice({ price: 25.5, currency: 'VND' }), null);
  assert.equal(industrialPrice({ currency: 'VND' }), null);
  assert.match(industrialPrice({ price: 25000000, currency: 'VND' }), /25\.000\.000/);
});
