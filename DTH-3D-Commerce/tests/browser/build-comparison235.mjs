/** Local Build acceptance with an intercepted demo catalog and isolated browser storage. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {formatMoney} from '../../shared/domain.mjs';
import {buildNVXDemoCatalog} from '../../shared/nvx.mjs';
import {quoteCart} from '../../shared/cartQuote.mjs';

const require = createRequire(import.meta.url);
const {chromium} = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
const frontend = fileURLToPath(new URL('../../frontend/', import.meta.url));
const catalog = buildNVXDemoCatalog(require('../../shared/catalog.json'));
const v2 = 'yamaha-nvx-v2';
const alternate = catalog.products.find(product => product.id === 'vector-suspension');
const exhaust = catalog.products.find(product => product.id === 'vector-exhausts');
const v3Suspension = catalog.products.find(product => product.id === 'touring-suspension');
const ttx = {
  ...alternate,
  id: 'ohlins', slug: 'ohlins', name: 'Ohlins TTX', price: 2175000,
  modelUrl: '/models/ai-products/0262d0bd-690d-439e-8132-8b07088abadb.glb',
  imageUrl: '/previews/gallery24/ohlins-ttx.png', vehicleIds: [v2],
  description: 'Synthetic browser-test catalog entry.',
};
const products = [...catalog.products, ttx];
const bagKey = 'dth.commerce.bag.v1';
const originalBag = [{productId: alternate.id, vehicleId: v2, quantity: 2}];
const realStock = process.argv.includes('--real-stock-v2');
const glbMime = 'model/gltf-binary';

function syntheticVehicleGlb() {
  const vertices = Buffer.alloc(36);
  [-.7,-.35,0, .7,-.35,0, 0,.35,0].forEach((value, i) => vertices.writeFloatLE(value,i*4));
  const body = Buffer.from(JSON.stringify({
    asset:{version:'2.0'}, scene:0, scenes:[{nodes:[0]}], nodes:[{mesh:0}],
    meshes:[{primitives:[{attributes:{POSITION:0},material:0}]}], materials:[{doubleSided:true}],
    accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[-.7,-.35,0],max:[.7,.35,0]}],
    bufferViews:[{buffer:0,byteLength:vertices.length,target:34962}], buffers:[{byteLength:vertices.length}],
  }));
  const padded = Buffer.concat([body, Buffer.alloc((4-body.length%4)%4,0x20)]);
  const header = Buffer.alloc(20), binaryHeader = Buffer.alloc(8);
  [0x46546c67,2,28+padded.length+vertices.length,padded.length,0x4e4f534a].forEach((value,i) => header.writeUInt32LE(value,i*4));
  binaryHeader.writeUInt32LE(vertices.length,0);
  binaryHeader.writeUInt32LE(0x004e4942,4);
  return Buffer.concat([header,padded,binaryHeader,vertices]);
}

const fixtureVehicle = syntheticVehicleGlb();
process.env.VITE_STORE_MODE = 'api';
process.env.VITE_SHOP_API_URL = '/api/shop';
const server = await createServer({root:frontend,configFile:`${frontend}/vite.config.mjs`,server:{port:5185,strictPort:false}});
let browser;
try {
  await server.listen();
  const base = new URL(server.resolvedUrls.local[0]);
  browser = await chromium.launch({
    executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  });
  const context = await browser.newContext({reducedMotion:'reduce',viewport:{width:1366,height:850},serviceWorkers:'block'});
  await context.addInitScript(({key, bag}) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(bag));
  }, {key:bagKey,bag:originalBag});

  const writes = [], partRequests = [];
  const saveAttempts = [];
  const savedId = '23500235-0235-4235-8235-000000000001';
  let failSave = false;
  let userId = 'build-235-a';
  const fixtureUser = () => ({ id: userId, email: `${userId}@example.test`, role: 'customer' });
  const v2Path = '/models/nvx/nvx-v2.glb';
  const v3Path = '/models/nvx/nvx-v3.glb';
  await context.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== base.origin) return route.abort();
    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/shop/cart/quote' && request.method() === 'POST') {
        const {items} = request.postDataJSON();
        return route.fulfill({json:{data:quoteCart(items, products, catalog.vehicles, {source:'api'})}});
      }
      if (url.pathname === '/api/shop/account/builds' && request.method() === 'POST') {
        const { name, description, configuration, idempotencyKey } = request.postDataJSON();
        saveAttempts.push({ name, configuration, idempotencyKey });
        if (failSave) {
          failSave = false;
          return route.fulfill({ status: 401, json: { message: 'Fixture session expired.' } });
        }
        return route.fulfill({ status: 201, json: { data: { id: savedId, name, description, configuration, revision: 0,
          createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' } } });
      }
      if (url.pathname === '/api/shop/auth/login' && request.method() === 'POST') {
        const { email } = request.postDataJSON();
        assert.equal(email, `${userId}@example.test`);
        return route.fulfill({ json: { user: fixtureUser(), csrf: 'synthetic-build-235' } });
      }
      if (request.method() !== 'GET') {
        writes.push(`${request.method()} ${url.pathname}`);
        return route.abort();
      }
      if (url.pathname === '/api/shop/auth/me') return route.fulfill({json:{user:fixtureUser(),csrf:'synthetic-build-235'}});
      if (url.pathname === '/api/shop/products') return route.fulfill({json:{data:products}});
      if (url.pathname === '/api/shop/vehicles') return route.fulfill({json:{data:catalog.vehicles}});
      if (url.pathname === '/api/shop/chat/events') return route.fulfill({status:204});
      if (url.pathname === '/api/shop/chat/conversations') return route.fulfill({json:{data:[]}});
      if (url.pathname === '/api/shop/ai-assets/models') return route.fulfill({json:{data:{}}});
      return route.fulfill({status:404,json:{message:'No response defined for this local test path.'}});
    }
    if (url.pathname === v2Path && realStock) return route.continue();
    if (url.pathname === v2Path) return route.fulfill({contentType:glbMime,body:fixtureVehicle});
    if (url.pathname === v3Path) return route.fulfill({contentType:glbMime,body:fixtureVehicle});
    if (url.pathname.endsWith('.glb')) {
      partRequests.push(url.pathname);
      return route.abort();
    }
    return route.continue();
  });

  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(new URL('/shop?mode=build',base).href);
  const build = page.locator('[data-commerce-build]');
  const stage = build.locator('.c23-vehicle-stage');
  const choose = (version, pressed) => build.locator('.c23-version-switch').getByRole('button',{name:version,exact:true,pressed});
  const system = name => build.getByRole('navigation',{name:'Vehicle systems'}).getByRole('button',{name});
  const suspension = () => system(/^Suspension/);
  const row = name => build.locator('.c23-part-row').filter({has: page.getByRole('heading',{name,exact:true})});
  const review = build.getByRole('button',{name:'Review build',exact:true});
  const comparison = build.locator('[data-build-comparison]');
  const stock = comparison.locator('[data-build-view="stock"]');
  const custom = comparison.locator('[data-build-view="custom"]');
  const selection = id => custom.locator(`[data-build-selection="${id}"]`);
  const customEstimate = custom.locator('[data-build-estimate]');
  const closeComparison = comparison.getByRole('button',{name:'Close comparison'});
  const reset = build.getByRole('button',{name:'Reset build',exact:true});
  const receipt = page.getByRole('button',{name:'Continue building',exact:true});
  const stockTimeout = realStock ? 120000 : 30000;
  const assertBag = async () => assert.deepEqual(await page.evaluate(key => JSON.parse(localStorage.getItem(key)),bagKey),originalBag);

  await choose('V2').click();
  await build.locator('.c23-vehicle-stage[data-ready="true"]').waitFor({timeout:stockTimeout});
  const vehicleCanvas = await stage.locator('canvas[data-spatial-vehicle]').elementHandle();
  const assertOneVehicleCanvas = async () => {
    assert.equal(await page.locator('canvas[data-spatial-vehicle]').count(),1);
    assert.equal(await vehicleCanvas.evaluate(node => node === document.querySelector('canvas[data-spatial-vehicle]')),true);
  };
  await build.getByRole('button',{name:'Rotate vehicle',exact:true}).click();
  await build.getByRole('button',{name:'Full vehicle',exact:true}).click();
  await review.focus();
  await page.keyboard.press('Enter');
  const comparisonHeading = comparison.getByRole('heading',{name:'Build comparison'});
  await comparisonHeading.waitFor();
  assert.equal(await comparisonHeading.evaluate(node => node === document.activeElement),true);
  assert.equal(await customEstimate.innerText(),formatMoney(0));
  await page.keyboard.press('Escape');
  await comparison.waitFor({state:'hidden'});
  assert.equal(await review.evaluate(node => node === document.activeElement),true);

  await suspension().click();
  await row(ttx.name).waitFor();
  assert.equal(await row(v3Suspension.name).count(),0);
  await row(ttx.name).getByRole('button',{name:'Add to build',exact:true}).click();
  await receipt.waitFor();
  await build.locator('.c23-vehicle-stage[data-blocked="true"]').waitFor();
  await page.keyboard.press('Escape');
  await receipt.waitFor({state:'hidden'});
  await build.locator('.c23-vehicle-stage[data-blocked="false"]').waitFor();
  await assertBag();

  await review.focus();
  await page.keyboard.press('Enter');
  await comparisonHeading.waitFor();
  await stock.getByRole('heading',{name:'Stock configuration'}).waitFor();
  await custom.getByRole('heading',{name:'Custom configuration'}).waitFor();
  assert.match(await stock.innerText(),/NVX V2/);
  assert.ok((await custom.innerText()).includes(ttx.name));
  assert.equal(await customEstimate.innerText(),formatMoney(ttx.price));
  assert.match(await build.innerText(),/Vehicle part replacement is unavailable/i);
  await assertOneVehicleCanvas();
  assert.equal(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches),true);
  await closeComparison.click();
  await comparison.waitFor({state:'hidden'});
  assert.equal(await review.evaluate(node => node === document.activeElement),true);

  await system(/^Exhaust/).click();
  await row(exhaust.name).getByRole('button',{name:'Add to build',exact:true}).click();
  await receipt.click();
  await suspension().click();
  await row(alternate.name).getByRole('button',{name:'Replace selection',exact:true}).click();
  await receipt.click();
  await review.click();
  assert.ok((await selection(alternate.id).innerText()).includes(alternate.name));
  assert.match(await comparison.locator('[data-build-edit="changed"]').innerText(),/Ohlins TTX.*Vector Coilover/);
  assert.equal(await selection(ttx.id).count(),0);
  assert.equal(await customEstimate.innerText(),formatMoney(alternate.price+exhaust.price));
  await custom.getByRole('button',{name:`Remove ${alternate.name} from build`,exact:true}).click();
  await selection(alternate.id).waitFor({state:'detached'});
  assert.match(await comparison.locator('[data-build-edit="removed"]').innerText(),/Vector Coilover/);
  assert.equal(await customEstimate.innerText(),formatMoney(exhaust.price));
  await assertOneVehicleCanvas();
  await assertBag();

  if (await comparison.isVisible()) await closeComparison.click();
  await row(ttx.name).getByRole('button',{name:'Add to build',exact:true}).click();
  await receipt.click();
  page.once('dialog', dialog => dialog.dismiss());
  await reset.click();
  await row(ttx.name).getByRole('button',{name:'Remove from build',exact:true}).waitFor();
  page.once('dialog', dialog => dialog.accept());
  await reset.click();
  await row(ttx.name).getByRole('button',{name:'Add to build',exact:true}).waitFor();
  await assertBag();

  await row(ttx.name).getByRole('button',{name:'Add to build',exact:true}).click();
  await receipt.click();
  page.once('dialog', dialog => dialog.dismiss());
  await choose('V3').click();
  assert.equal(await choose('V2').getAttribute('aria-pressed'),'true');
  page.once('dialog', dialog => dialog.accept());
  await choose('V3').click();
  await choose('V3',true).waitFor();
  assert.equal(await row(ttx.name).count(),0);
  await assertOneVehicleCanvas();

  await page.setViewportSize({width:390,height:844});
  await choose('V2').click();
  await build.locator('.c23-vehicle-stage[data-ready="true"]').waitFor({timeout:stockTimeout});
  if (await row(ttx.name).count() === 0) await suspension().click();
  await row(ttx.name).getByRole('button',{name:'Add to build',exact:true}).click();
  await receipt.click();
  await review.click();
  await custom.getByText(ttx.name,{exact:true}).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth+1));
  await assertOneVehicleCanvas();
  await assertBag();

  userId = 'build-235-b';
  await page.reload();
  await choose('V2',true).waitFor();
  if (await row(ttx.name).count() === 0) await suspension().click();
  await row(ttx.name).getByRole('button',{name:'Add to build',exact:true}).waitFor();
  assert.deepEqual(partRequests,[]);
  assert.deepEqual(writes,[]);

  const savePanel = build.locator('[data-build-save]');
  const saveBuild = async (action, name) => {
    await savePanel.getByRole('button', { name: action, exact: true }).click();
    const form = page.getByRole('dialog', { name: action, exact: true });
    await form.getByLabel('Build name').fill(name);
    await form.getByRole('button', { name: action, exact: true }).click();
  };
  const signInAgain = async () => {
    const form = page.locator('form').filter({ has: page.getByLabel('Password', { exact: true }) });
    await form.getByLabel('Email', { exact: true }).fill(fixtureUser().email);
    await form.getByLabel('Password', { exact: true }).fill('FixturePassword123!');
    await form.getByLabel('Password', { exact: true }).press('Enter');
    await form.waitFor({ state: 'detached' });
  };
  await row(ttx.name).getByRole('button', { name: 'Add to build', exact: true }).click();
  await receipt.click();
  failSave = true;
  await saveBuild('Save build', 'Session recovery');
  await signInAgain();
  await choose('V2', true).waitFor();
  await row(ttx.name).getByRole('button', { name: 'Remove from build', exact: true }).waitFor();
  await saveBuild('Save build', 'Session recovery');
  await savePanel.getByText('Saved Session recovery to My Builds.', { exact: true }).waitFor();
  assert.equal(saveAttempts[0].idempotencyKey, saveAttempts[1].idempotencyKey);
  assert.deepEqual(saveAttempts[1].configuration.selections, [{ productId: ttx.id, category: 'suspension' }]);
  failSave = true;
  await saveBuild('Save as new', 'Owner-only build');
  userId = 'build-235-c';
  await signInAgain();
  await choose('V2').click();
  if (await row(ttx.name).count() === 0) await suspension().click();
  await row(ttx.name).getByRole('button', { name: 'Add to build', exact: true }).waitFor();

  assert.deepEqual(errors,[]);
  console.log(`Build comparison passed with ${realStock ? 'local stock V2 bytes' : 'synthetic vehicle GLBs'} and an intercepted demo catalog.`);
  console.log('Covered V2 Ohlins selection and price, keyboard review, replacement/removal, reset, bag separation, same canvas, mobile layout and owner-scoped Save resumption.');
} finally {
  try {await browser?.close();} finally {await server.close();}
}
