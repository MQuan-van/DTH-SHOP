import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { constants } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import sharp from 'sharp';
import { createServer as createViteServer } from 'vite';
import { AVAILABILITY, commerceAvailability } from '../shared/productCommerce.mjs';
import { DEFAULT_STUDIO21, STUDIO_PRESETS21, normalizeStudio21, studioDpr21, formatAssetStats21 } from '../frontend/src/shop/product/premium21/studio21.mjs';
import { makeSaveReceipt21, receiptMatches21 } from '../frontend/src/shop/admin/premium21/saveReceipt21.mjs';
import { ignoreGeneratedAssets21, GENERATED_ASSET21 } from '../frontend/devWatch21.mjs';

test('stored availability codes are not translated', () => assert.deepEqual(AVAILABILITY, ['demo','in_stock','preorder','out_of_stock']));
test('pre-order English label and singular day', () => {
  const state = commerceAvailability({availabilityStatus:'preorder',leadTimeDays:1});
  assert.equal(state.label,'Pre-order (demo)'); assert.match(state.detail,/1 day\./); assert.equal(state.orderable,true);
});
test('pre-order English plural and unconfirmed lead time', () => {
  assert.match(commerceAvailability({availabilityStatus:'preorder',leadTimeDays:2}).detail,/2 days/);
  assert.match(commerceAvailability({availabilityStatus:'preorder',leadTimeDays:0}).detail,/confirmed/);
});
test('out-of-stock cannot be ordered', () => {
  const state = commerceAvailability({availabilityStatus:'out_of_stock'});
  assert.equal(state.label,'Out of stock'); assert.equal(state.orderable,false); assert.equal(state.max,0);
});
test('in-stock retains quantity gate, including zero stock', () => {
  const p = {availabilityStatus:'in_stock',stockQty:2};
  assert.equal(commerceAvailability(p,2).orderable,true);assert.equal(commerceAvailability(p,3).orderable,false);
  assert.equal(commerceAvailability({...p,stockQty:0}).orderable,false);
});
test('unknown availability still falls back to demo', () => assert.equal(commerceAvailability({availabilityStatus:'bad'}).kind,'demo'));
test('lighting defaults are bounded and immutable', () => {
  assert.deepEqual(normalizeStudio21(null),DEFAULT_STUDIO21);assert.equal(Object.isFrozen(DEFAULT_STUDIO21),true);
  assert.equal(normalizeStudio21({preset:'__proto__'}).preset,'studio');
});
test('exposure clamps without NaN or string coercion', () => {
  assert.equal(normalizeStudio21({exposure:99}).exposure,1.4);assert.equal(normalizeStudio21({exposure:-2}).exposure,.7);
  assert.equal(normalizeStudio21({exposure:NaN}).exposure,1);assert.equal(normalizeStudio21({exposure:'1.2'}).exposure,1);
});
test('original lighting retains original intensity values', () => {
  assert.equal(STUDIO_PRESETS21.original.environment,.7);assert.equal(STUDIO_PRESETS21.original.key,2);
  assert.equal(STUDIO_PRESETS21.original.fill,1.25);assert.equal(STUDIO_PRESETS21.original.rim,0);
});
test('display quality changes DPR only and caps eco mode', () => {
  assert.deepEqual(studioDpr21({quality:'sharp'}),[1,2]);assert.deepEqual(studioDpr21({},false,1.5),[1,1.5]);
  assert.deepEqual(studioDpr21({quality:'sharp'},true),[1,1]);assert.deepEqual(studioDpr21({},false,Infinity),[1,1.5]);
});
test('asset statistics use measured report, never invent counts', () => {
  assert.equal(formatAssetStats21(null),'');assert.equal(formatAssetStats21({byteLength:-1,triangles:3}),'');
  assert.equal(formatAssetStats21({byteLength:1048576,triangles:1123140}),'1.0 MiB · 1,123,140 triangles');
});
const saved={id:'x1r-red',slug:'x1r-red',name:'X1R-GT4',active:true,updatedAt:'2026-10-25T00:00:00.000Z'};
test('save receipt follows ID and version', () => {
  const receipt=makeSaveReceipt21(saved);assert.equal(receiptMatches21(receipt,saved),true);
  assert.equal(receiptMatches21(receipt,{...saved,id:'another'}),false);
  assert.equal(receiptMatches21(receipt,{...saved,updatedAt:'later'}),false);
});
test('save notice is hidden for unsaved edits and visibility changes', () => {
  const receipt=makeSaveReceipt21(saved);assert.equal(receiptMatches21(receipt,saved,true),false);
  assert.equal(receiptMatches21(receipt,{...saved,active:false}),false);
});
test('draft receipt never marks product visible', () => {
  const product={...saved,active:false};const receipt=makeSaveReceipt21(product);
  assert.equal(receipt.visible,false);assert.equal(receiptMatches21(receipt,product),true);
});
test('receipt cannot link external routes', () => {
  assert.equal(makeSaveReceipt21({...saved,id:'../outside'}),null);
  assert.equal(makeSaveReceipt21({...saved,slug:'https://invalid.test'}).slug,saved.id);
  assert.equal(receiptMatches21({...makeSaveReceipt21(saved),slug:'//invalid.test'},saved),false);
});
test('watch guard ignores temporary AI exports while watching their folders and finalized assets', () => {
  assert.equal(GENERATED_ASSET21.test('C:\\Của Quân\\frontend\\public\\models\\ai-products\\abc.glb.123.tmp'),true);
  assert.equal(GENERATED_ASSET21.test('/app/frontend/public/previews/ai-products/a.webp.123.tmp'),true);
  assert.equal(GENERATED_ASSET21.test('/app/frontend/public/models/ai-products'),false);
  assert.equal(GENERATED_ASSET21.test('/app/frontend/public/models/ai-products/abc.glb'),false);
  assert.equal(GENERATED_ASSET21.test('C:\\Của Quân\\frontend\\public\\previews\\ai-products\\a.webp'),false);
  assert.equal(GENERATED_ASSET21.test('/app/frontend/src/shop/Product.jsx'),false);
  assert.equal(GENERATED_ASSET21.test('/app/frontend/public/models/nvx/nvx-v3.glb'),false);
});
test('watch guard preserves existing options, proxy and ignore function', () => {
  const old=()=>false;const config={server:{proxy:{'/api':'existing'},watch:{ignored:old,usePolling:true}}};
  const plugin=ignoreGeneratedAssets21();plugin.config(config);plugin.config(config);
  assert.equal(config.server.watch.ignored[0],old);assert.equal(config.server.watch.ignored.length,2);
  assert.equal(config.server.watch.usePolling,true);assert.equal(config.server.proxy['/api'],'existing');assert.equal(plugin.apply,'serve');
});
test('disabled watcher remains disabled', () => {const c={server:{watch:null}};ignoreGeneratedAssets21().config(c);assert.equal(c.server.watch,null);});

test('running Vite serves a newly exported GLB and WebP on the same URLs', { timeout: 10000 }, async t => {
  const temp = await realpath(tmpdir());
  const root = await mkdtemp(join(temp, 'dth-generated-asset-watch-'));
  let vite;
  let http;
  t.after(async () => {
    try {
      if (http?.listening) await new Promise((resolve, reject) => http.close(error => error ? reject(error) : resolve()));
    } finally {
      await vite?.close();
      assert.equal(dirname(root), temp);
      assert.match(basename(root), /^dth-generated-asset-watch-/);
      await rm(root, { recursive: true, force: true });
    }
  });
  const publicDir = join(root, 'public');
  await mkdir(publicDir);
  await writeFile(join(root, 'index.html'), '<!doctype html><title>Shop fixture</title>');
  const modelDir = join(publicDir, 'models', 'ai-products');
  const previewDir = join(publicDir, 'previews', 'ai-products');
  const modelPath = '/models/ai-products/fixture.glb';
  const previewPath = '/previews/ai-products/fixture.webp';

  vite = await createViteServer({ root, configFile: false, envFile: false, plugins: [ignoreGeneratedAssets21()],
    optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false } });
  http = createHttpServer(vite.middlewares);
  http.listen(0, '127.0.0.1');
  await once(http, 'listening');
  const base = `http://127.0.0.1:${http.address().port}`;
  const before = await fetch(`${base}${modelPath}`);
  assert.notEqual(before.headers.get('content-type'), 'model/gltf-binary');
  await before.arrayBuffer();

  // Match the Meshy export: a temporary GLB, an exclusive final copy and a new poster.
  const scene = Buffer.from('{"asset":{"version":"2.0"},"scenes":[{}]}');
  const paddedLength = Math.ceil(scene.length / 4) * 4;
  const glb = Buffer.alloc(20 + paddedLength, 32);
  glb.write('glTF', 0);
  glb.writeUInt32LE(2, 4);
  glb.writeUInt32LE(glb.length, 8);
  glb.writeUInt32LE(paddedLength, 12);
  glb.write('JSON', 16);
  scene.copy(glb, 20);
  const poster = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'blue' } }).webp().toBuffer();
  await mkdir(modelDir, { recursive: true });
  await mkdir(previewDir, { recursive: true });
  const tempModel = join(modelDir, 'fixture.glb.export.tmp');
  await writeFile(tempModel, glb, { flag: 'wx' });
  await copyFile(tempModel, join(modelDir, 'fixture.glb'), constants.COPYFILE_EXCL);
  await writeFile(join(previewDir, 'fixture.webp'), poster, { flag: 'wx' });
  await rm(tempModel);

  async function assertServed(path, mime, expected) {
    const deadline = Date.now() + 4000;
    let observed;
    do {
      const response = await fetch(`${base}${path}`);
      observed = `${response.status} ${response.headers.get('content-type')}`;
      const bytes = Buffer.from(await response.arrayBuffer());
      if (response.ok && response.headers.get('content-type') === mime) {
        assert.deepEqual(bytes, expected);
        return;
      }
      await delay(30);
    } while (Date.now() < deadline);
    assert.fail(`${path} returned ${observed} after the finalized file appeared`);
  }
  await Promise.all([assertServed(modelPath, 'model/gltf-binary', glb), assertServed(previewPath, 'image/webp', poster)]);
});

test('studio module does not fetch textures, mutate the asset, or remesh', async () => {
  const text=await readFile(new URL('../frontend/src/shop/product/premium21/ProductLighting21.jsx',import.meta.url),'utf8');
  assert.doesNotMatch(text,/fetch\(|\.metalness\s*=|\.roughness\s*=|\.geometry\s*=|\.scale\.set/);
  assert.match(text,/original\?\.dispose\(\)/);assert.match(text,/studioTarget\?\.dispose\(\)/);
});
