/** Product Decision acceptance using the active app, fixture API and checked-in GLBs. */
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import viteConfig from '../../frontend/vite.config.mjs';
import { quoteCart } from '../../shared/cartQuote.mjs';
import { DEFAULT_EXPERIENCE } from '../../shared/experience.mjs';
import { buildNVXDemoCatalog } from '../../shared/nvx.mjs';
import sharp from 'sharp';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
const screenshots = process.env.DTH_PRODUCT244A_SCREENSHOTS;
assert.ok(screenshots, 'Set DTH_PRODUCT244A_SCREENSHOTS to the evidence directory.');
await mkdir(screenshots, { recursive: true });
const phase = process.argv.includes('--before') ? 'before' : 'after';
const desktop = { width: 1440, height: 900 };
const viewports = [desktop, { width: 1366, height: 768 }, { width: 390, height: 844 }];
const frontend = fileURLToPath(new URL('../../frontend/', import.meta.url));
const catalog = buildNVXDemoCatalog(require('../../shared/catalog.json'));
const v2 = 'yamaha-nvx-v2';
const ttxPath = '/models/ai-products/0262d0bd-690d-439e-8132-8b07088abadb.glb';
const ttxPoster = '/previews/ai-products/0262d0bd-690d-439e-8132-8b07088abadb.webp';
const ttx = {
  ...catalog.products.find(({ id }) => id === 'vector-suspension'),
  id: 'ohlins-ttx', slug: 'ohlins-ttx', name: 'Ohlins TTX', price: 25000000, finish: 'Yellow - Black',
  description: '', specs: {}, modelUrl: ttxPath, imageUrl: ttxPoster, vehicleIds: [v2], active: true,
};
const products = [ttx, ...catalog.products];
const vector = catalog.products.find(({ id }) => id === 'vector-suspension');
const vectorExhaust = catalog.products.find(({ id }) => id === 'vector-exhausts');
const variantGroup = 'fixture-suspension-choices';
const variant = { ...vector, name: 'Vector Coilover', variantGroup };
const demoIssue = (slug, fields) => ({
  ...variant, id: slug, slug, name: slug, modelUrl: '', variantGroup: '', ...fields,
});
const soldOutVariant = demoIssue('unavailable-part', {
  name: 'Out of stock fixture', finish: 'Sold-out finish', variantGroup, availabilityStatus: 'out_of_stock',
});
const inactiveVariant = demoIssue('inactive-part', { name: 'Inactive fixture', variantGroup, active: false });
const commerceProducts = [
  { ...ttx, variantGroup }, variant, ...catalog.products.filter(item => item !== vector),
  demoIssue('unknown-fitment', { name: 'Unknown fitment fixture', vehicleIds: null }),
  demoIssue('unpriced-part', { name: 'Unpriced fixture', price: 0 }),
  soldOutVariant,
  demoIssue('preorder-part', { name: 'Pre-order fixture', availabilityStatus: 'preorder', leadTimeDays: 7 }),
  inactiveVariant,
  demoIssue('long-name-part', { name: 'Long suspension name with a detailed finish and extended reservoir adjustment description for Yamaha NVX',
    vehicleIds: [v2], imageUrl: vector.imageUrl }),
];
const user = { id: 'product-244a-fixture', email: 'product-244a@example.test', role: 'customer',
  garageVehicleIds: [], garageRevision: 0, savedVehicleId: null, createdAt: '2026-01-01T00:00:00.000Z' };
const detail = page => page.locator('[data-product-detail]');
const media = page => detail(page).locator('[data-product-media]');
const state = (page, value) => detail(page).locator(`[data-media-state="${value}"]`);
const button = (scope, name, exact = typeof name === 'string') => scope.getByRole('button', { name, exact });
const heading = (page, name) => detail(page).getByRole('heading', { name, exact: true });
const ttxUrl = '/products/ohlins-ttx';
const exactTtx = { ...ttx, id: 'ohlins', slug: 'ohlins', availabilityStatus: 'preorder', vehicleIds: ['yamaha-nvx-v1', v2, 'yamaha-nvx-v3'] };
const bagKey = 'dth.commerce.bag.v1';
const vehicleKey = 'dth.commerce.vehicle.v1';
const originalBag = [{ productId: 'apex-mirrors', vehicleId: 'yamaha-nvx-v1', quantity: 1 }];

async function fixture(browser, base, options = {}) {
  const { viewport = desktop, reducedMotion = 'no-preference', failModel = false, failPoster = false,
    initialVehicle, initialBag, saveData = false, extendedCatalog = false, skipVehicleModels = false,
    exactProductIdentity = false, disableWebGL = false, liveCatalog = false, recordVideo = false } = options;
  const liveProducts = liveCatalog ? await (await fetch(new URL('/api/shop/products', base))).json() : null;
  const liveVehicles = liveCatalog ? await (await fetch(new URL('/api/shop/vehicles', base))).json() : null;
  const records = liveCatalog ? liveProducts.data : exactProductIdentity ? [exactTtx, ...catalog.products] : extendedCatalog ? commerceProducts : products;
  const vehicles = liveCatalog ? liveVehicles.data : catalog.vehicles;
  const control = { failModel, failPoster, failCatalog: false, holdModel: null, productModelResponse: null, holdVehicle: null, removedProductIds: new Set() };
  const currentProducts = () => records.filter(product => !control.removedProductIds.has(product.id));
  const context = await browser.newContext({ viewport, reducedMotion, serviceWorkers: 'block',
    ...(recordVideo ? { recordVideo: { dir: screenshots, size: viewport } } : {}) });
  const evidence = { models: [], posters: [], unexpected: [], errors: [], writes: [] };
  await context.addInitScript(({ saveData, bagKey, vehicleKey, initialVehicle, initialBag, userId, disableWebGL }) => {
    sessionStorage.setItem('dth.ignition.seen.v1', '1');
    sessionStorage.setItem(`dth.story.visited.v1:api:${encodeURIComponent(userId)}`, '1');
    if (initialBag && localStorage.getItem(bagKey) === null) localStorage.setItem(bagKey, JSON.stringify(initialBag));
    if (initialVehicle && localStorage.getItem(vehicleKey) === null) localStorage.setItem(vehicleKey, JSON.stringify(initialVehicle));
    if (saveData) Object.defineProperty(navigator.connection, 'saveData', { value: true });
    if (disableWebGL) {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        return /webgl/i.test(kind) ? null : getContext.call(this, kind, ...args);
      };
    }
  }, { saveData, bagKey, vehicleKey, initialVehicle, initialBag, userId: user.id, disableWebGL });
  await context.route('**/*', async route => {
    const request = route.request();
    const { origin, pathname } = new URL(request.url());
    if (origin !== base.origin) {
      if (origin === 'https://fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' });
      return route.abort();
    }
    if (pathname.endsWith('.glb')) {
      evidence.models.push(pathname);
      if (skipVehicleModels && pathname.startsWith('/models/nvx/')) return route.fulfill({ status: 404 });
      const heldVehicle = control.holdVehicle;
      if (heldVehicle?.path === pathname) {
        heldVehicle.started.resolve();
        await heldVehicle.release.promise;
        try { return await route.fulfill({ status: 503, body: 'Expired fixture vehicle request' }); }
        finally { heldVehicle.finished.resolve(); }
      }
      if (pathname === ttxPath) {
        if (control.holdModel) {
          control.holdModel.started.resolve();
          await control.holdModel.release.promise;
        }
        if (control.failModel) return route.fulfill({ status: 503, body: 'Fixture GLB unavailable' });
        if (control.productModelResponse) return route.fulfill(control.productModelResponse);
      }
    }
    if (pathname === ttxPoster) {
      evidence.posters.push(pathname);
      if (control.failPoster) return route.fulfill({ status: 503, body: 'Fixture poster unavailable' });
    }
    if (!pathname.startsWith('/api/')) return route.continue();
    const method = request.method();
    const json = body => route.fulfill({ json: body });
    if (method === 'GET') {
      switch (pathname) {
        case '/api/shop/auth/me': return json({ user, csrf: 'product-244a-fixture-csrf' });
        case '/api/shop/products': return control.failCatalog ? route.fulfill({ status: 503, json: { message: 'Isolated catalog unavailable. Try again.' } }) : json({ data: currentProducts() });
        case '/api/shop/vehicles': return json({ data: vehicles });
        case '/api/shop/chat/events': return route.fulfill({ status: 204 });
        case '/api/shop/chat/conversations':
        case '/api/shop/account/builds': return json({ data: [] });
        case '/api/shop/ai-assets/models': return json({ data: {} });
        case '/api/shop/account/garage': return json({ user, garage: { vehicleIds: [], defaultVehicleId: null, revision: 0 } });
        case '/api/shop/experience/home': return json({ data: { config: { ...DEFAULT_EXPERIENCE, productId: records[0].id }, version: 1 }, source: 'fixture' });
      }
    }
    if (method === 'POST' && pathname === '/api/shop/cart/quote') {
      return json({ data: quoteCart(request.postDataJSON().items, currentProducts(), catalog.vehicles, { source: 'api' }) });
    }
    if (method !== 'GET') evidence.writes.push(`${method} ${pathname}`);
    evidence.unexpected.push(`${method} ${pathname}`);
    return route.fulfill({ status: 404, json: { message: 'Unknown isolated fixture request.' } });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => evidence.errors.push(error.message));
  return { context, page, evidence, control };
}

async function capture(page, name) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const image = document.querySelector('[data-ux17-stage] img');
    await image?.decode().catch(() => {});
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.screenshot({ path: join(screenshots, `${phase}-${name}.png`), animations: 'disabled' });
}

async function captureProduct(browser, base, viewport, options = {}) {
  const { context, page, evidence } = await fixture(browser, base, { viewport, ...options });
  try {
    await page.goto(new URL(ttxUrl, base).href, { waitUntil: 'domcontentloaded' });
    await detail(page).getByRole('heading', { name: ttx.name, exact: true }).waitFor();
    await detail(page).locator('[data-media-state="ready"], [data-media-state="fallback"]').waitFor({ timeout: 65000 });
    const mediaState = await media(page).getAttribute('data-media-state');
    const poster = media(page).locator('[data-ux17-stage] img');
    if (phase === 'after') {
      if (options.failPoster) await media(page).getByRole('img', { name: /image unavailable/i }).waitFor();
      else await poster.evaluate(image => image.decode());
    }
    const geometry = await page.evaluate(() => ({
      width: innerWidth, height: innerHeight, overflow: document.documentElement.scrollWidth - innerWidth,
      canvas: document.querySelectorAll('[data-product-media] canvas').length,
      header: document.querySelector('[data-ux17-mediaheader]')?.innerText,
      stageText: document.querySelector('[data-ux17-stage]')?.innerText,
      poster: document.querySelector('[data-ux17-stage] img')?.getAttribute('src') || null,
      headingTop: Math.round(document.querySelector('[data-product-detail] h1').getBoundingClientRect().top),
      stageBottom: Math.round(document.querySelector('[data-ux17-stage]').getBoundingClientRect().bottom),
      addBagTop: Math.round(document.querySelector('[data-product-detail] form button[type=submit]').getBoundingClientRect().top),
      actionsBottom: Math.round(document.querySelector('[data-product-detail] form button[type=submit]').getBoundingClientRect().bottom),
      supportTop: Math.round(document.querySelector('.r232-support-trigger, .dth-support-launcher')?.getBoundingClientRect().top ?? innerHeight),
    }));
    if (phase === 'after') {
      assert.equal(geometry.overflow, 0);
      assert.ok(geometry.headingTop < viewport.height, 'The product name appears in the first viewport.');
      assert.equal(geometry.canvas, options.failModel ? 0 : 1);
      if (viewport.width === 1366) assert.ok(geometry.actionsBottom <= geometry.supportTop,
        `Short desktop action row ends at ${geometry.actionsBottom}px, Support starts at ${geometry.supportTop}px.`);
      if (options.failModel) {
        assert.equal(mediaState, 'fallback');
        assert.doesNotMatch(geometry.header, /interactive 3D/i);
        assert.equal(geometry.poster, options.failPoster ? null : ttxPoster);
      } else {
        assert.equal(mediaState, 'ready');
        assert.match(geometry.header, /interactive 3D/i);
      }
      assert.deepEqual(evidence.errors, []);
      assert.deepEqual(evidence.writes, []);
    }
    const name = `ttx-${viewport.width}${options.failModel ? '-failed' : ''}${options.failPoster ? '-no-image' : ''}${options.initialVehicle ? '-compatible' : ''}`;
    await capture(page, name);
    console.log(JSON.stringify({ phase, name, state: mediaState, geometry, evidence }));
    return { name, state: mediaState, geometry, evidence };
  } finally { await context.close(); }
}

const vectorUrl = `/products/${vector.slug}`;
const buildUrl = '/shop?mode=build';
const build = page => page.locator('[data-commerce-build]');
const bag = page => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '[]'), bagKey);
const fitmentPanel = page => detail(page).locator('[data-fitment-status]').first();
const addBuild = page => button(detail(page), /^(Add to build|Replace selection|Replace in build)$/i);
const actions = page => detail(page).getByRole('region', { name: 'Product actions', exact: true });
const addBag = page => actions(page).locator('button[type=submit]');
const receipt = page => actions(page).getByRole('status').filter({ has: page.getByRole('link', { name: 'View bag', exact: true }) });
const stage = page => media(page).locator('[data-ux17-stage]');
const viewBuild = page => detail(page).getByRole('link', { name: 'View build', exact: true });
const selectedPart = (page, id) => build(page).locator(`[data-build-view="custom"] [data-build-selection="${id}"]`);
const row = (page, name) => build(page).locator('.c23-part-row').filter({ has: page.getByRole('heading', { name, exact: true }) });
const variantLink = (page, item) => detail(page).getByRole('navigation', { name: /choose product colour|variant/i }).locator(`[href="/products/${item.slug}"]`);
const start = (page, base, path) => page.goto(new URL(path, base).href, { waitUntil: 'domcontentloaded' });

async function chooseVehicle(page, fromStatus, version, toStatus) {
  const panel = fitmentPanel(page);
  assert.equal(await panel.getAttribute('data-fitment-status'), fromStatus);
  await button(panel, fromStatus === 'unselected' ? 'Choose vehicle' : 'Change vehicle').click();
  const dialog = page.getByRole('dialog', { name: 'Choose your Yamaha NVX' });
  await dialog.getByRole('radio', { name: `NVX ${version}`, exact: true }).check();
  await button(dialog, `Use NVX ${version}`).click();
  await dialog.waitFor({ state: 'hidden' });
  await fitmentPanel(page).and(page.locator(`[data-fitment-status="${toStatus}"]`)).waitFor();
}

async function checkViewer(browser, base) {
  const { context, page, evidence, control } = await fixture(browser, base, { failModel: true, initialVehicle: v2, reducedMotion: 'reduce' });
  try {
    await start(page, base, ttxUrl);
    await state(page, 'fallback').waitFor({ timeout: 30000 });
    const image = stage(page).locator('img');
    assert.ok(await image.evaluate(node => node.decode().then(() => node.naturalWidth > 0)));
    assert.equal(await addBag(page).isEnabled(), true);
    assert.equal(await addBuild(page).isEnabled(), true);
    assert.equal(evidence.models.filter(path => path === ttxPath).length, 1);
    control.failModel = false;
    await button(media(page), 'Retry 3D').click();
    await state(page, 'ready').waitFor({ timeout: 65000 });
    assert.equal(evidence.models.filter(path => path === ttxPath).length, 2, 'Retry requests exactly the same asset once.');
    assert.equal(await media(page).locator('canvas').count(), 1);
    assert.equal(await button(detail(page), 'Reduced motion').isDisabled(), true);
    assert.equal(await button(media(page), 'Auto rotate').isDisabled(), true);
    await stage(page).focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('+');
    await page.keyboard.press('Home');
    await detail(page).getByLabel('Quantity', { exact: true }).selectOption('2');
    assert.equal(evidence.models.filter(path => path === ttxPath).length, 2, 'Quantity does not reload GLB.');
    await button(media(page), 'Image').click();
    await state(page, 'image').waitFor();
    assert.equal(await media(page).locator('canvas').count(), 0);
    await button(media(page), '3D view').click();
    await state(page, 'ready').waitFor({ timeout: 65000 });
    assert.equal(await media(page).locator('canvas').count(), 1);
    assert.deepEqual(evidence.errors, []);
    return { retry: true, fallbackImage: true, reducedMotion: true, keyboard: true, quantityKeptSameAsset: true, oneCanvas: true, evidence };
  } finally { await context.close(); }
}

async function checkSaveData(browser, base) {
  const { context, page, evidence } = await fixture(browser, base, { saveData: true });
  try {
    await start(page, base, ttxUrl);
    await state(page, 'image').waitFor();
    assert.equal(await page.evaluate(() => navigator.connection.saveData), true);
    assert.deepEqual(evidence.models, []);
    await button(media(page), '3D view').click();
    await state(page, 'ready').waitFor({ timeout: 65000 });
    assert.deepEqual(evidence.models, [ttxPath]);
    assert.deepEqual(evidence.errors, []);
    return { saveDataImageFirst: true, explicitGlbRequest: true };
  } finally { await context.close(); }
}

async function checkRapidSku(browser, base) {
  const { context, page, evidence, control } = await fixture(browser, base, { extendedCatalog: true, reducedMotion: 'reduce' });
  const hold = { started: Promise.withResolvers(), release: Promise.withResolvers() };
  control.holdModel = hold;
  try {
    const firstRequest = page.waitForRequest(request => new URL(request.url()).pathname === ttxPath);
    await start(page, base, ttxUrl);
    await heading(page, ttx.name).waitFor();
    await state(page, 'loading').waitFor();
    assert.doesNotMatch(await media(page).locator('[data-ux17-mediaheader]').innerText(), /interactive 3D/i);
    await firstRequest;
    await hold.started.promise;
    await variantLink(page, vector).click();
    await heading(page, vector.name).waitFor();
    hold.release.resolve();
    control.holdModel = null;
    await state(page, 'ready').waitFor({ timeout: 65000 });
    assert.equal(await media(page).locator('canvas').count(), 1);
    assert.ok(evidence.models.includes(vector.modelUrl), 'Second product downloads its own GLB.');
    assert.equal(await heading(page, ttx.name).count(), 0);
    await capture(page, 'vector-1440');
    await page.goBack();
    await heading(page, ttx.name).waitFor();
    await page.goForward();
    await heading(page, vector.name).waitFor();
    await detail(page).getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link').click();
    await page.waitForURL('**/shop');
    await media(page).waitFor({ state: 'detached' });
    assert.deepEqual(evidence.errors, []);
    return { staleTtxLoadBlocked: true, vectorAssetRendered: true, backForward: true, leftProduct: true, evidence };
  } finally {
    hold.release.resolve();
    await context.close();
  }
}

async function checkEntryRoutes(browser, base) {
  const { context, page, evidence } = await fixture(browser, base, { reducedMotion: 'reduce', saveData: true, initialVehicle: v2 });
  try {
    await start(page, base, '/');
    const studio = page.locator('[data-studio="spatial25"]');
    const view = studio.getByRole('link', { name: 'View product', exact: true });
    await view.waitFor();
    assert.equal(await view.getAttribute('href'), ttxUrl);
    await view.click();
    await heading(page, ttx.name).waitFor();
    assert.equal(await page.locator('.dth-demo-banner').count(), 0);
    assert.equal(await page.locator('.dth-footer').getByText('Prices and stock are indicative. No payments or shipping.', { exact: true }).count(), 1);
    assert.doesNotMatch(await detail(page).innerText(), /demo price|demo catalog|demo limit|synthetic demo data|simulated purchase/i);
    assert.equal(await detail(page).locator('#dth-product-specs').count(), 0, 'A SKU without specifications has no empty disclosure.');
    await fitmentPanel(page).getByText('Catalog match', { exact: true }).waitFor();
    await detail(page).getByRole('link', { name: 'Back to Studio', exact: true }).click();
    await page.waitForURL(new URL('/', base).href);
    await studio.waitFor();
    await page.locator('.dth-demo-banner').waitFor();

    const shopUrl = '/shop?mode=shop&view=story&category=suspension&q=Ohlins&fit=match&chapter=ohlins-ttx';
    await start(page, base, shopUrl);
    await page.locator(`a[href="${ttxUrl}"]`).filter({ hasText: 'View details' }).click();
    await heading(page, ttx.name).waitFor();
    await detail(page).getByRole('link', { name: 'Back to parts', exact: true }).click();
    await page.waitForURL(new URL(shopUrl, base).href);
    assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), vehicleKey), v2);
    assert.deepEqual(evidence.errors, []);
    assert.deepEqual(evidence.writes, []);
    assert.deepEqual(evidence.unexpected, []);
    return { studioDetailsAndBack: true, filteredShopDetailsAndBack: true, vehicleKept: true };
  } finally { await context.close(); }
}

async function checkCommerce(browser, base) {
  const { context, page, evidence } = await fixture(browser, base, {
    viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', saveData: true, extendedCatalog: true,
    initialBag: originalBag, skipVehicleModels: true,
  });
  try {
    await start(page, base, ttxUrl);
    await heading(page, ttx.name).waitFor();
    await fitmentPanel(page).waitFor();
    const jump = detail(page).getByRole('link', { name: 'Fit & actions', exact: true });
    const jumpBox = await jump.boundingBox();
    assert.ok(jumpBox && jumpBox.y + jumpBox.height < 844, 'Fit & actions is available in the first mobile viewport.');
    await jump.click();
    await page.waitForFunction(() => {
      const region = document.getElementById('dth-product-buying');
      const top = region?.getBoundingClientRect().top;
      return location.hash === '#dth-product-buying' && top >= 0 && top < innerHeight / 2;
    });
    assert.equal(await addBuild(page).isDisabled(), true);
    assert.equal(await viewBuild(page).count(), 0);
    await chooseVehicle(page, 'unselected', 'V1', 'incompatible');
    assert.equal(await addBuild(page).isDisabled(), true);
    assert.match(await addBag(page).innerText(), /choose/i);
    await chooseVehicle(page, 'incompatible', 'V2', 'compatible');
    assert.deepEqual(await bag(page), originalBag);

    await addBuild(page).focus();
    await page.keyboard.press('Enter');
    const added = await assertCenteredReceipt(page);
    await button(added, 'Tiếp tục chọn phụ tùng').click();
    await viewBuild(page).waitFor();
    assert.equal(await detail(page).locator('button[data-product-build-state]').getAttribute('aria-disabled'), 'true');
    assert.deepEqual(await bag(page), originalBag, 'Adding to Build does not add a Bag line.');
    await capture(page, 'ttx-mobile-selected-build');
    await viewBuild(page).click();
    await build(page).waitFor();
    await button(build(page), 'Review build').click();
    await selectedPart(page, ttx.id).waitFor();
    assert.equal(await selectedPart(page, ttx.id).count(), 1, 'Duplicate product is absent.');
    await button(build(page), 'Close comparison').click();

    const systems = build(page).getByRole('navigation', { name: 'Vehicle systems' });
    await systems.scrollIntoViewIfNeeded();
    const buildScrollBefore = await page.evaluate(() => scrollY);
    await button(systems, /^Exhaust/).click();
    await row(page, vectorExhaust.name).waitFor();
    assert.ok(Math.abs(await page.evaluate(() => scrollY) - buildScrollBefore) < 30, 'A Build category query does not reset the page viewport.');
    await button(row(page, vectorExhaust.name), 'Add to build').click();
    await button(page, 'Continue building').click();
    await button(systems, /^Suspension/).click();
    await row(page, vector.name).getByRole('link', { name: 'Details', exact: true }).click();
    await heading(page, vector.name).waitFor();
    const backToBuild = detail(page).getByRole('link', { name: 'Back to Build', exact: true });
    await backToBuild.waitFor();
    await addBuild(page).click();
    const replace = page.getByRole('dialog').filter({ hasText: ttx.name });
    await replace.waitFor();
    assert.equal(await replace.evaluate(dialog => dialog.contains(document.activeElement)), true);
    assert.match(await replace.innerText(), /Ohlins TTX/);
    assert.match(await replace.innerText(), /Vector Coilover/);
    const replaceBounds = await replace.boundingBox();
    assert.ok(replaceBounds && Math.abs(replaceBounds.x + replaceBounds.width / 2 - 195) < 5);
    await capture(page, 'build-replace-390');
    await page.keyboard.press('Escape');
    await replace.waitFor({ state: 'hidden' });
    assert.equal(await addBuild(page).evaluate(node => node === document.activeElement), true);
    assert.equal(await viewBuild(page).count(), 0);
    await backToBuild.click();
    await button(build(page), 'Review build').click();
    await selectedPart(page, ttx.id).waitFor();
    await selectedPart(page, vectorExhaust.id).waitFor();
    await button(build(page), 'Close comparison').click();

    if (await row(page, vector.name).count() === 0) await button(systems, /^Suspension/).click();
    await row(page, vector.name).getByRole('link', { name: 'Details', exact: true }).click();
    await addBuild(page).click();
    await replace.waitFor();
    await button(replace, /^(Replace part|Replace selection|Replace in build|Replace Ohlins TTX|Replace)$/i).click();
    await button(await assertCenteredReceipt(page), 'Tiếp tục chọn phụ tùng').click();
    await viewBuild(page).waitFor();
    await detail(page).getByLabel('Quantity', { exact: true }).selectOption('2');
    await addBag(page).click();
    const drawer = page.locator('dialog[data-cart-dialog][open]');
    if (await drawer.isVisible()) await button(drawer, 'Close bag').click();
    await receipt(page).getByText(/2 × Vector Coilover/).waitFor();
    const expectedBag = [...originalBag, { productId: vector.id, vehicleId: v2, quantity: 2 }];
    await page.waitForFunction(({ key, length }) => JSON.parse(localStorage.getItem(key) || '[]').length === length, { key: bagKey, length: 2 });
    assert.deepEqual(await bag(page), expectedBag);

    await button(fitmentPanel(page), 'Change vehicle').click();
    const picker = page.getByRole('dialog', { name: 'Choose your Yamaha NVX' });
    await picker.getByRole('radio', { name: 'NVX V1', exact: true }).check();
    const confirm = page.waitForEvent('dialog');
    const selecting = button(picker, 'Use NVX V1').click();
    const prevent = await confirm;
    assert.match(prevent.message(), /clear.*Build draft/i);
    await prevent.dismiss();
    await selecting;
    if (await picker.isVisible()) await page.keyboard.press('Escape');
    await picker.waitFor({ state: 'hidden' });
    assert.equal(await fitmentPanel(page).getAttribute('data-fitment-status'), 'compatible');
    assert.deepEqual(await bag(page), expectedBag);

    await variantLink(page, ttx).click();
    await heading(page, ttx.name).waitFor();
    assert.equal(await receipt(page).count(), 0);
    await page.goBack();
    await heading(page, vector.name).waitFor();
    await viewBuild(page).click();
    await button(build(page), 'Review build').click();
    await selectedPart(page, vector.id).waitFor();
    await selectedPart(page, vectorExhaust.id).waitFor();
    assert.equal(await selectedPart(page, ttx.id).count(), 0);
    assert.deepEqual(await bag(page), expectedBag, 'Build review and changes preserve both Bag lines.');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    assert.deepEqual(evidence.errors, []);
    assert.deepEqual(evidence.writes, []);
    return { fitmentUnselectedCompatibleIncompatible: true, keyboardAdd: true, buildDeduplicated: true, buildDetailsAndBack: true,
      replacementCancelledAndConfirmed: true, unrelatedBuildSelectionKept: true, bagSeparate: true, vehicleCancelPreservedDraft: true,
      variantReceiptCleared: true, mobile: true, mobileFitAndActionsJump: true, replacementFocusRestored: true,
      buildQueryPreservesViewport: true };
  } finally { await context.close(); }
}

async function checkAvailability(browser, base) {
  const { context, page, evidence, control } = await fixture(browser, base, { saveData: true, initialVehicle: v2, extendedCatalog: true });
  try {
    await start(page, base, ttxUrl);
    await heading(page, ttx.name).waitFor();
    await addBag(page).click();
    const drawer = page.locator('dialog[data-cart-dialog][open]');
    if (await drawer.isVisible()) await button(drawer, 'Close bag').click();
    await receipt(page).getByText(/1 × Ohlins TTX/).waitFor();
    await chooseVehicle(page, 'compatible', 'V1', 'incompatible');
    assert.equal(await receipt(page).count(), 0, 'An accepted vehicle change clears the previous receipt.');
    assert.deepEqual(await bag(page), [{ productId: ttx.id, vehicleId: v2, quantity: 1 }]);
    await chooseVehicle(page, 'incompatible', 'V2', 'compatible');

    assert.equal(await variantLink(page, inactiveVariant).count(), 0);
    await variantLink(page, soldOutVariant).click();
    await heading(page, soldOutVariant.name).waitFor();
    assert.equal(new URL(page.url()).pathname, `/products/${soldOutVariant.slug}`);
    assert.equal(await variantLink(page, soldOutVariant).getAttribute('aria-current'), 'page');
    assert.equal(await addBag(page).isDisabled(), true);
    assert.equal(await addBuild(page).isEnabled(), true, 'Build planning does not reserve stock.');
    assert.match(await detail(page).innerText(), /Out of stock/);
    control.removedProductIds.add(soldOutVariant.id);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'This part of the studio is empty.', exact: true }).waitFor();
    assert.equal(await detail(page).count(), 0, 'A stale variant URL must not substitute another finish.');
    assert.deepEqual(await bag(page), [{ productId: ttx.id, vehicleId: v2, quantity: 1 }]);
    await start(page, base, ttxUrl);
    await heading(page, ttx.name).waitFor();
    await variantLink(page, vector).waitFor();
    assert.equal(await variantLink(page, soldOutVariant).count(), 0);

    await start(page, base, '/products/unknown-fitment');
    await fitmentPanel(page).and(page.locator('[data-fitment-status="unknown"]')).waitFor();
    assert.equal(await addBuild(page).isDisabled(), true);
    assert.match(await addBag(page).innerText(), /choose/i);
    await start(page, base, '/products/unpriced-part');
    await heading(page, 'Unpriced fixture').waitFor();
    assert.equal(await addBag(page).isDisabled(), true);
    assert.equal(await addBuild(page).isEnabled(), true, 'Build planning retains the existing contract for compatible products without a buyable price.');
    assert.match(await detail(page).innerText(), /Price unavailable/);
    await start(page, base, '/products/preorder-part');
    await heading(page, 'Pre-order fixture').waitFor();
    assert.equal(await addBag(page).isEnabled(), true);
    assert.match(await addBag(page).innerText(), /pre-order/i);
    for (const slug of ['inactive-part', 'missing-product244a']) {
      await start(page, base, `/products/${slug}`);
      await page.getByRole('heading', { name: 'This part of the studio is empty.', exact: true }).waitFor();
      assert.equal(await detail(page).count(), 0);
    }
    assert.deepEqual(evidence.errors, []);
    assert.deepEqual(evidence.writes, []);
    return { unknown: true, unpriced: true, outOfStockVariant: true, removedVariant: true, preorder: true, inactiveAndMissing: true,
      acceptedVehicleChangeClearsReceipt: true, bagKeepsItsVehicle: true, buildPlanningKeptSeparate: true };
  } finally { await context.close(); }
}

async function forceContextLoss(canvas) {
  const lost = await canvas.evaluate(node => {
    const extension = node.getContext('webgl2')?.getExtension('WEBGL_lose_context');
    if (!extension) return false;
    extension.loseContext();
    return true;
  });
  assert.ok(lost, 'Chromium must provide WEBGL_lose_context for the recovery test.');
}

async function canvasForListenerInspection(cdp, selector) {
  const { result } = await cdp.send('Runtime.evaluate', {
    expression: `document.querySelector(${JSON.stringify(selector)})`,
    objectGroup: 'dth-canvas-retry',
  });
  assert.ok(result.objectId, 'The active canvas must be available for listener inspection.');
  return result.objectId;
}

async function contextListenerCounts(cdp, objectId) {
  const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId });
  const types = ['webglcontextlost', 'webglcontextrestored', 'webglcontextcreationerror'];
  return Object.fromEntries(types.map(type => [type, listeners.filter(listener => listener.type === type).length]));
}

async function assertRetryListeners(cdp, selector, previousCanvas, before) {
  const currentCanvas = await canvasForListenerInspection(cdp, selector);
  const after = await contextListenerCounts(cdp, currentCanvas);
  assert.deepEqual(after, before, 'Retry must not add context listeners to the active canvas.');
  const retired = await contextListenerCounts(cdp, previousCanvas);
  assert.ok(Object.values(retired).every(count => count === 0), 'The retired canvas must release all context listeners.');
  await cdp.send('Runtime.releaseObjectGroup', { objectGroup: 'dth-canvas-retry' });
  await cdp.detach();
  return { before, after, retired };
}

async function assertProductPoster(page) {
  await state(page, 'fallback').waitFor({ timeout: 30000 });
  assert.equal(await media(page).locator('canvas').count(), 0);
  assert.ok(await stage(page).locator('img').evaluate(image => image.decode().then(() => image.naturalWidth > 0)));
  assert.equal(await addBag(page).isEnabled(), true);
  assert.equal(await addBuild(page).isEnabled(), true);
}

async function checkAssetReliability(browser, base) {
  const productUrl = `/products/${exactTtx.slug}`;
  const options = { exactProductIdentity: true, initialVehicle: v2, initialBag: originalBag, reducedMotion: 'reduce' };
  const product = await fixture(browser, base, options);
  let productRetryListeners;
  try {
    const { page, control, evidence } = product;
    const failures = [
      { label: 'missing-glb', response: { status: 404, body: 'Fixture missing GLB' }, error: /404/ },
      { label: 'lfs-pointer', response: { status: 200, contentType: 'application/octet-stream',
        body: `version https://git-lfs.github.com/spec/v1\noid sha256:${'1'.repeat(64)}\nsize 43225496\n` }, error: /valid glTF 2.0 GLB header/ },
      { label: 'invalid-html-response', response: { status: 200, contentType: 'text/html',
        body: '<!doctype html><title>Static asset fallback</title>' }, error: /valid glTF 2.0 GLB header/ },
    ];
    control.productModelResponse = failures[0].response;
    await start(page, base, productUrl);
    await heading(page, exactTtx.name).waitFor();
    for (const [index, failure] of failures.entries()) {
      if (index > 0) {
        control.productModelResponse = failure.response;
        await button(media(page), 'Retry 3D').click();
      }
      await assertProductPoster(page);
      await media(page).getByText(failure.error).waitFor();
      assert.equal(evidence.models.filter(path => path === ttxPath).length, index + 1);
      await capture(page, `product-${failure.label}`);
    }
    control.productModelResponse = null;
    await button(media(page), 'Retry 3D').click();
    await state(page, 'ready').waitFor({ timeout: 65000 });
    const canvas = media(page).locator('canvas');
    const productSelector = '[data-product-media] canvas';
    const cdp = await product.context.newCDPSession(page);
    const previousCanvas = await canvasForListenerInspection(cdp, productSelector);
    const before = await contextListenerCounts(cdp, previousCanvas);
    assert.ok(before.webglcontextlost > 0 && before.webglcontextrestored > 0);
    await forceContextLoss(canvas);
    await assertProductPoster(page);
    await media(page).getByText(/WebGL context was lost/).waitFor();
    await capture(page, 'product-context-lost');
    await button(media(page), 'Retry 3D').click();
    await state(page, 'ready').waitFor({ timeout: 65000 });
    assert.equal(await canvas.count(), 1);
    productRetryListeners = await assertRetryListeners(cdp, productSelector, previousCanvas, before);
    assert.equal(evidence.models.filter(path => path === ttxPath).length, failures.length + 2);
    assert.deepEqual(await bag(page), originalBag);
    assert.deepEqual(evidence.errors, []);
    assert.deepEqual(evidence.writes, []);
  } finally { await product.context.close(); }

  const unsupported = await fixture(browser, base, { ...options, viewport: viewports[2], disableWebGL: true });
  try {
    const { page, evidence } = unsupported;
    await start(page, base, productUrl);
    await assertProductPoster(page);
    assert.equal(await button(media(page), '3D view').isDisabled(), true);
    assert.equal(await button(media(page), 'Retry 3D').count(), 0);
    assert.equal(evidence.models.includes(ttxPath), false);
    await capture(page, 'product-no-webgl');
    await addBuild(page).click();
    await button(await assertCenteredReceipt(page), 'Tiếp tục chọn phụ tùng').click();
    await viewBuild(page).click();
    const car = build(page).locator('[data-hotspots233]');
    await car.getByText(/could not start WebGL/i).waitFor();
    await button(build(page), 'Review build').click();
    await selectedPart(page, exactTtx.id).waitFor();
    assert.deepEqual(await bag(page), originalBag);
    assert.deepEqual(evidence.errors, []);
    assert.deepEqual(evidence.writes, []);
    await capture(page, 'build-selection-no-webgl');
  } finally { await unsupported.context.close(); }

  const vehicle = await fixture(browser, base, options);
  let buildRetryListeners;
  const hold = { path: '/models/nvx/nvx-v3.glb', started: Promise.withResolvers(), release: Promise.withResolvers(), finished: Promise.withResolvers() };
  vehicle.control.holdVehicle = hold;
  try {
    const { page, evidence } = vehicle;
    await start(page, base, buildUrl);
    const versions = build(page).locator('.c23-version-switch');
    const car = build(page).locator('[data-hotspots233]');
    const canvas = car.locator('canvas[data-spatial-vehicle]');
    const ready = () => car.and(page.locator('[data-ready="true"]')).waitFor({ timeout: 90000 });
    await ready();
    const firstCanvas = await canvas.elementHandle();
    const pendingV3 = page.waitForRequest(request => new URL(request.url()).pathname === hold.path);
    await button(versions, 'V3').click();
    await pendingV3;
    await hold.started.promise;
    await button(versions, 'V2').click();
    await ready();
    hold.release.resolve();
    await hold.finished.promise;
    assert.equal(await firstCanvas.evaluate(node => node === document.querySelector('canvas[data-spatial-vehicle]')), true);
    assert.equal(await canvas.count(), 1);
    assert.equal(await button(car, 'Retry 3D').count(), 0);
    const buildSelector = '[data-hotspots233] canvas[data-spatial-vehicle]';
    const cdp = await vehicle.context.newCDPSession(page);
    const previousCanvas = await canvasForListenerInspection(cdp, buildSelector);
    const before = await contextListenerCounts(cdp, previousCanvas);
    assert.ok(before.webglcontextlost > 0 && before.webglcontextrestored > 0);
    await forceContextLoss(canvas);
    await car.getByText(/WebGL context lost/i).waitFor();
    await capture(page, 'build-context-lost');
    await button(car, 'Retry 3D').click();
    await ready();
    assert.equal(await firstCanvas.evaluate(node => node.isConnected), false);
    assert.equal(await canvas.count(), 1);
    buildRetryListeners = await assertRetryListeners(cdp, buildSelector, previousCanvas, before);
    assert.deepEqual(evidence.models.filter(path => path.startsWith('/models/nvx/')),
      ['/models/nvx/nvx-v2.glb', hold.path, '/models/nvx/nvx-v2.glb', '/models/nvx/nvx-v2.glb']);
    assert.deepEqual(await bag(page), originalBag);
    assert.deepEqual(evidence.errors, []);
    assert.deepEqual(evidence.writes, []);
    await capture(page, 'build-v2-recovered');
  } finally { hold.release.resolve(); await vehicle.context.close(); }

  return { productId: exactTtx.id, missingGlb: true, lfsPointer: true, invalidHtml: true, productContextLossRetry: true,
    noWebGL: true, buildSelectionWithoutWebGL: true, rapidVehicleSwitch: true, buildContextLossRetry: true, bagPreserved: true,
    productRetryListeners, buildRetryListeners };
}

const shop = page => page.locator('[data-shop-ux="17"]');
const buildReceipt = page => page.locator('dialog.s253-build-receipt[open]');
async function darkCommerceHeader(page) {
  const surface = await page.locator('header.c23-header').evaluate(node => ({
    classes: node.className, background: getComputedStyle(node).backgroundColor,
    color: getComputedStyle(node).color,
  }));
  const channels = surface.background.match(/[\d.]+/g)?.slice(0, 3).map(Number);
  assert.ok(channels?.length === 3 && channels.every(value => value < 100), 'The actual commerce header must use the dark route surface.');
  return surface;
}
async function assertCenteredReceipt(page) {
  const dialog = buildReceipt(page);
  await dialog.waitFor();
  await page.waitForFunction(() => {
    const bounds = document.querySelector('dialog.s253-build-receipt[open]')?.getBoundingClientRect();
    return bounds && Math.abs(bounds.x + bounds.width / 2 - innerWidth / 2) < 5
      && Math.abs(bounds.y + bounds.height / 2 - innerHeight / 2) < 5;
  }, null, { timeout: 3000 });
  const bounds = await dialog.boundingBox(), viewport = page.viewportSize();
  assert.ok(bounds && Math.abs(bounds.x + bounds.width / 2 - viewport.width / 2) < 5
    && Math.abs(bounds.y + bounds.height / 2 - viewport.height / 2) < 5, 'Build receipt must be centered in the viewport.');
  assert.ok(await dialog.evaluate(node => node.contains(document.activeElement)), 'The receipt owns focus while open.');
  return dialog;
}
async function frameBytes(canvas) {
  const { data } = await sharp(await canvas.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return data;
}
function frameChange(before, after) {
  assert.equal(before.length, after.length);
  let changed = 0;
  for (let i = 0; i < before.length; i += 3) {
    if (Math.abs(before[i] - after[i]) + Math.abs(before[i + 1] - after[i + 1]) + Math.abs(before[i + 2] - after[i + 2]) > 24) changed++;
  }
  return changed / (before.length / 3);
}
async function checkShopBuildPolish(browser, base) {
  const results = [];
  for (const viewport of [desktop, viewports[2]]) {
    const sample = await fixture(browser, base, { viewport, liveCatalog: true, reducedMotion: 'reduce',
      skipVehicleModels: true, recordVideo: viewport.width === desktop.width });
    const { page, context, evidence } = sample;
    const recording = page.video();
    try {
      await start(page, base, '/shop?mode=shop&view=grid');
      await shop(page).waitFor();
      await shop(page).getByRole('group', { name: 'Yamaha NVX version' }).getByRole('button', { name: 'NVX V2', exact: true }).click();
      const categories = shop(page).getByRole('group', { name: 'Product categories' });
      await categories.getByRole('button', { name: /^Suspension/ }).focus();
      await page.keyboard.press('Enter');
      await page.waitForURL(url => url.searchParams.getAll('category').includes('suspension'));
      await page.waitForFunction(() => [...document.querySelectorAll('[aria-label="Product categories"] button')]
        .some(node => node.textContent.startsWith('Suspension') && node.getAttribute('aria-pressed') === 'true'));
      await shop(page).getByLabel('Sort parts').selectOption('price-high');
      await page.waitForURL(url => url.searchParams.get('sort') === 'price-high' && url.searchParams.getAll('category').includes('suspension'));
      const headerSurface = await darkCommerceHeader(page);
      const card = shop(page).locator('[data-shop-id="ohlins"]');
      await card.waitFor();
      await page.evaluate(() => window.scrollTo(0, 0));
      await capture(page, `shop-${viewport.width}`);
      if (viewport.width === viewports[2].width) {
        const filters = shop(page).getByRole('button', { name: /^Filters/ });
        await filters.focus();
        await page.keyboard.press('Enter');
        const filterDialog = page.getByRole('dialog', { name: 'Refine your search', exact: true });
        await filterDialog.waitFor();
        assert.ok(await filterDialog.evaluate(node => node.contains(document.activeElement)));
        assert.equal(await filterDialog.getByRole('checkbox', { name: /^Suspension/ }).isChecked(), true);
        await capture(page, 'shop-filters-390');
        await page.keyboard.press('Tab');
        assert.ok(await filterDialog.evaluate(node => node.contains(document.activeElement)));
        await page.keyboard.press('Escape');
        await filterDialog.waitFor({ state: 'detached' });
        assert.ok(await filters.evaluate(node => node === document.activeElement));
      }
      const actions = card.locator('.ux17-card-actions');
      const details = actions.getByRole('link', { name: 'Details', exact: true });
      const adding = actions.getByRole('button', { name: /Add to build/i });
      const actionBounds = await Promise.all([details.boundingBox(), adding.boundingBox()]);
      assert.ok(actionBounds.every(Boolean) && Math.abs(actionBounds[0].y - actionBounds[1].y) < 2
        && Math.abs(actionBounds[0].height - actionBounds[1].height) < 2, 'Details and Add to Build share a row and height.');
      await details.scrollIntoViewIfNeeded();
      await capture(page, `shop-cards-${viewport.width}`);
      const beforeShop = { url: page.url(), y: await page.evaluate(() => scrollY) };
      await details.click();
      await detail(page).getByRole('heading', { name: 'Ohlins TTX', exact: true }).waitFor();
      await state(page, 'ready').waitFor({ timeout: 65000 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await capture(page, `product-${viewport.width}`);
      await darkCommerceHeader(page);
      assert.match(await detail(page).innerText(), /25\.000\.000|25,000,000/);
      await fitmentPanel(page).and(page.locator('[data-fitment-status="compatible"]')).waitFor();
      const fitmentColors = await fitmentPanel(page).evaluate(node => [...node.querySelectorAll('strong,p,span')]
        .filter(item => item.textContent.trim()).map(item => ({ text: item.textContent.trim(), color: getComputedStyle(item).color })));
      let orbitDelta = null, zoomDelta = null;
      if (viewport.width === desktop.width) {
        const productCanvas = media(page).locator('canvas');
        const before = await frameBytes(productCanvas);
        await button(media(page), 'Rotate left').click();
        await page.waitForTimeout(500);
        const rotated = await frameBytes(productCanvas);
        orbitDelta = frameChange(before, rotated);
        assert.ok(orbitDelta > .002, 'Rotation must change real rendered GLB pixels.');
        await button(media(page), 'Zoom in').click();
        await page.waitForTimeout(500);
        zoomDelta = frameChange(rotated, await frameBytes(productCanvas));
        assert.ok(zoomDelta > .002, 'Zoom must change real rendered GLB pixels.');
      }
      await detail(page).getByRole('link', { name: 'Back to parts', exact: true }).click();
      await page.waitForURL(beforeShop.url);
      await shop(page).waitFor();
      try { await page.waitForFunction(expected => Math.abs(scrollY - expected) < 30, beforeShop.y, { timeout: 3000 }); }
      catch { throw new Error(`Back to Shop scroll differs ${JSON.stringify({ before: beforeShop, after: await page.evaluate(() => ({ y: scrollY, height: document.documentElement.scrollHeight })) })}`); }
      assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), vehicleKey), v2);
      await shop(page).locator('[data-shop-id="ohlins"]').getByRole('link', { name: 'Details', exact: true }).click();
      await heading(page, 'Ohlins TTX').waitFor();
      const trigger = detail(page).locator('button[data-product-build-state]');
      await trigger.focus();
      await page.keyboard.press('Enter');
      const dialog = await assertCenteredReceipt(page);
      await dialog.getByText('Ohlins TTX', { exact: true }).waitFor();
      await capture(page, `build-receipt-${viewport.width}`);
      if (viewport.width === desktop.width) {
        await dialog.getByRole('button', { name: 'Xem bản build', exact: true }).or(dialog.getByRole('link', { name: 'Xem bản build', exact: true })).click();
      } else {
        await page.keyboard.press('Tab');
        assert.ok(await dialog.evaluate(node => node.contains(document.activeElement)), 'Tab stays inside the native modal.');
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'detached' });
        assert.ok(await trigger.evaluate(node => node === document.activeElement), 'Closing receipt returns focus to the Add action.');
        // A selected part cannot add itself again or fabricate a second receipt.
        await trigger.evaluate(node => node.click());
        assert.equal(await buildReceipt(page).count(), 0);
        await detail(page).getByRole('link', { name: 'View build', exact: true }).click();
      }
      await build(page).waitFor();
      await button(build(page), 'Review build').click();
      await selectedPart(page, 'ohlins').waitFor();
      assert.equal(await selectedPart(page, 'ohlins').count(), 1);
      await capture(page, `build-selection-${viewport.width}`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      assert.deepEqual(evidence.errors, []);
      assert.deepEqual(evidence.writes, []);
      results.push({ viewport, productId: 'ohlins', vehicleId: v2, catalog: 'live GET snapshot',
        realGLB: true, orbitDelta, zoomDelta, fitmentColors, headerSurface, categoryAndSortPreserved: true,
        filtersAndScrollRestored: true, centeredReceipt: true,
        focusAndDuplicateChecked: viewport.width !== desktop.width, mobileFilterKeyboard: viewport.width !== desktop.width });
    } catch (error) {
      await capture(page, `shop-build-failure-${viewport.width}`);
      console.error(JSON.stringify({ check: 'shop-build-failure', viewport, url: page.url(),
        media: await media(page).innerText().catch(() => 'not on product'), errors: evidence.errors }));
      throw error;
    } finally {
      await context.close();
      if (recording) { await recording.saveAs(join(screenshots, 'shop-product-add-to-build.webm')); await recording.delete(); }
    }
  }
  return results;
}

async function checkShopStates(browser, base) {
  const sample = await fixture(browser, base, { extendedCatalog: true, saveData: true, initialVehicle: v2, skipVehicleModels: true });
  const { page, context, evidence, control } = sample;
  try {
    await start(page, base, '/shop?mode=shop&view=grid&fit=all&category=suspension');
    await shop(page).waitFor();
    await darkCommerceHeader(page);
    const long = shop(page).locator('[data-shop-id="long-name-part"]');
    await long.waitFor();
    const actions = long.locator('.ux17-card-actions');
    const boxes = await Promise.all([actions.getByRole('link', { name: 'Details', exact: true }).boundingBox(), actions.getByRole('button', { name: /Add to build/i }).boundingBox()]);
    assert.ok(boxes.every(Boolean) && Math.abs(boxes[0].y - boxes[1].y) < 2);
    await long.scrollIntoViewIfNeeded();
    await capture(page, 'shop-long-name');
    const unknown = shop(page).locator('[data-shop-id="unknown-fitment"]');
    await unknown.waitFor();
    assert.match(await unknown.innerText(), /not confirmed|not listed|unknown|unconfirmed/i);
    await start(page, base, '/products/unknown-fitment');
    await fitmentPanel(page).and(page.locator('[data-fitment-status="unknown"]')).waitFor();
    assert.equal(await addBuild(page).isDisabled(), true);
    await start(page, base, '/shop?mode=shop&view=grid&q=no-such-part-253');
    try { await shop(page).getByRole('heading', { name: 'No matching parts.', exact: true }).waitFor(); }
    catch { await capture(page, 'shop-empty-failure'); throw new Error(`Empty result failed ${page.url()} ${(await page.locator('main#dth-content').innerText()).slice(0, 1400)}`); }
    await capture(page, 'shop-empty');
    await button(shop(page), 'Reset product filters').click();
    await shop(page).locator('[data-shop-id]').first().waitFor();
    control.failCatalog = true;
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'We could not load the store.', exact: true }).waitFor();
    await capture(page, 'shop-api-error');
    control.failCatalog = false;
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await shop(page).waitFor();
    await start(page, base, ttxUrl);
    await state(page, 'image').waitFor();
    control.failModel = true;
    await button(media(page), '3D view').click();
    await state(page, 'fallback').waitFor({ timeout: 30000 });
    assert.ok(await stage(page).locator('img').evaluate(image => image.decode().then(() => image.naturalWidth > 0)));
    await capture(page, 'product-model-error');
    await start(page, base, '/shop?mode=shop&view=grid&fit=all');
    await shop(page).getByRole('button', { name: 'Clear selected vehicle', exact: true }).click();
    await start(page, base, ttxUrl);
    await fitmentPanel(page).and(page.locator('[data-fitment-status="unselected"]')).waitFor();
    assert.equal(await addBuild(page).isDisabled(), true);
    assert.equal(await buildReceipt(page).count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    assert.deepEqual(evidence.errors, []);
    assert.deepEqual(evidence.writes, []);
    return { fixture: true, longNames: true, unknownFitment: true, noVehicle: true, emptyAndReset: true, apiRetry: true, modelErrorPoster: true };
  } finally { await context.close(); }
}

async function checkBuildReceiptMotion(browser, base) {
  const sample = await fixture(browser, base, { liveCatalog: true, initialVehicle: v2,
    skipVehicleModels: true, recordVideo: true });
  const { page, context, evidence } = sample;
  const recording = page.video();
  try {
    await start(page, base, '/products/ohlins');
    await heading(page, 'Ohlins TTX').waitFor();
    await state(page, 'ready').waitFor({ timeout: 65000 });
    const trigger = detail(page).locator('button[data-product-build-state]');
    await trigger.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await trigger.click();
    await buildReceipt(page).waitFor();
    await page.waitForTimeout(400);
    const dialog = await assertCenteredReceipt(page);
    await capture(page, 'build-receipt-motion-1440');
    await button(dialog, 'Tiếp tục chọn phụ tùng').click();
    await dialog.waitFor({ state: 'detached' });
    await page.waitForTimeout(400);
    assert.equal(await trigger.getAttribute('aria-disabled'), 'true');
    assert.deepEqual(evidence.errors, []);
    assert.deepEqual(evidence.writes, []);
    return { catalog: 'live GET snapshot', realGLB: true, reducedMotion: 'no-preference', centeredReceipt: true, openAndClose: true };
  } finally {
    await context.close();
    if (recording) { await recording.saveAs(join(screenshots, 'shop-add-build-motion.webm')); await recording.delete(); }
  }
}

async function checkShopShowcase(browser, base) {
  const motionPolicy = process.env.DTH_SHOWCASE_MOTION === 'on' ? 'no-preference' : 'reduce';
  const sample = await fixture(browser, base, { liveCatalog: true, initialVehicle: v2,
    reducedMotion: motionPolicy, skipVehicleModels: true });
  const { page, context, evidence } = sample;
  try {
    await start(page, base, '/shop?mode=shop&category=suspension&chapter=ohlins');
    const showcase = page.locator('[data-story-shop="21.4"]');
    await showcase.waitFor();
    const stage = showcase.locator('.dth-story214-stage');
    await stage.locator('canvas').waitFor({ timeout: 65000 });
    await stage.locator('.dth-story214-model-status').waitFor({ state: 'hidden', timeout: 65000 });
    const jump = showcase.getByLabel('Jump to product', { exact: true });
    await page.waitForFunction(() => document.querySelector('select[aria-label="Jump to product"]')?.value === 'ohlins');
    const options = await jump.locator('option').evaluateAll(nodes => nodes.map(node => ({ id: node.value, name: node.textContent })));
    await jump.selectOption(options[0].id);
    await page.waitForFunction(id => document.querySelector('select[aria-label="Jump to product"]')?.value === id, options[0].id);
    await page.waitForFunction(() => {
      const root = document.querySelector('.dth-story214');
      const runway = root.querySelector('.dth-story214-runway');
      const bar = root.querySelector('.dth-story214-bar');
      const target = runway.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(root).getPropertyValue('--story214-header')) - bar.getBoundingClientRect().height - 10;
      return Math.abs(scrollY - target) < 4;
    });
    await page.mouse.move(400, 400);
    await page.mouse.wheel(0, 1600);
    await page.waitForFunction(id => document.querySelector('select[aria-label="Jump to product"]')?.value === id, options[1].id);
    await jump.selectOption('ohlins');
    const copy = showcase.locator('.dth-story214-copy[aria-hidden="false"]').filter({ has: page.getByRole('heading', { name: 'Ohlins TTX', exact: true }) });
    await copy.waitFor();
    await stage.locator('.dth-story214-model-status').waitFor({ state: 'hidden', timeout: 65000 });
    const surfaces = await Promise.all([stage, copy].map(item => item.evaluate(node => ({ background: getComputedStyle(node).backgroundColor, color: getComputedStyle(node).color }))));
    assert.ok(surfaces[0].background.match(/[\d.]+/g)?.slice(0, 3).map(Number).every(value => value < 100), 'The actual Showcase stage is dark.');
    await copy.getByRole('link', { name: 'Details', exact: true }).waitFor();
    const adding = copy.getByRole('button', { name: /Add to build/i });
    assert.equal(await adding.isEnabled(), true);
    await capture(page, 'shop-showcase-1440');
    await copy.getByRole('link', { name: 'Details', exact: true }).click();
    await heading(page, 'Ohlins TTX').waitFor();
    await detail(page).getByRole('link', { name: 'Back to parts', exact: true }).click();
    await showcase.waitFor();
    assert.equal(new URL(page.url()).searchParams.get('chapter'), 'ohlins');
    assert.equal(new URL(page.url()).searchParams.get('category'), 'suspension');
    await copy.waitFor();
    await adding.click();
    const dialog = await assertCenteredReceipt(page);
    await dialog.getByText('Ohlins TTX', { exact: true }).waitFor();
    await capture(page, 'shop-showcase-receipt-1440');
    await button(dialog, 'Tiếp tục chọn phụ tùng').click();
    assert.deepEqual(evidence.errors, []);
    assert.deepEqual(evidence.writes, []);
    return { catalog: 'live GET snapshot', productId: 'ohlins', vehicleId: v2, motionPolicy, initialChapter: true,
      nativeWheelChangesProduct: true, jumpToProduct: true, detailsBackChapter: true, darkSurfaces: surfaces,
      realGLB: true, activeActions: true, centeredReceipt: true };
  } catch (error) {
    await capture(page, 'shop-showcase-failure');
    console.error(JSON.stringify({ check: 'showcase-failure', url: page.url(), text: (await page.locator('body').innerText()).slice(0, 1200), errors: evidence.errors }));
    console.error(JSON.stringify(await page.evaluate(() => ({ scrollY, height: document.documentElement.scrollHeight,
      runway: [...document.querySelectorAll('.dth-story214-runway,.dth-story214-stage')].map(node => ({ className: node.className,
        offsetHeight: node.offsetHeight, top: node.getBoundingClientRect().top, height: node.getBoundingClientRect().height })),
      selected: document.querySelector('select[aria-label="Jump to product"]')?.value,
      copies: [...document.querySelectorAll('.dth-story214-copy')].map(node => ({ name: node.querySelector('h2').textContent, ariaHidden: node.getAttribute('aria-hidden') })) }))));
    console.error(JSON.stringify(await page.evaluate(async () => {
      const source = performance.getEntriesByType('resource').find(entry => /gsap_ScrollTrigger\.js/.test(entry.name))?.name;
      if (!source) return { scrollTriggerModule: 'not found' };
      const { ScrollTrigger } = await import(source);
      const triggers = ScrollTrigger.getAll();
      return { scrollTriggers: triggers.map(item => ({ start: item.start, end: item.end, progress: item.progress,
        scroll: item.scroll(), animationProgress: item.animation?.progress(), sourcePosition: item.animation?.targets?.()?.[0]?.position,
        trigger: item.trigger?.className, active: item.isActive, onUpdate: item.animation?.vars?.onUpdate?.toString() })) };
    })));
    throw error;
  } finally { await context.close(); }
}

async function checkShowcaseFooter(browser, base) {
  const results = [];
  for (const viewport of [desktop, viewports[2]]) {
    const { page, context } = await fixture(browser, base, { viewport, exactProductIdentity: true,
      initialVehicle: v2, reducedMotion: 'reduce', skipVehicleModels: true });
    try {
      await start(page, base, '/shop?mode=shop&category=suspension&chapter=ohlins');
      const footer = page.locator('.dth-story214-stage-footer');
      await footer.waitFor();
      await footer.scrollIntoViewIfNeeded();
      await page.waitForTimeout(150);
      const controls = await page.locator('.dth-story214-step-buttons').boundingBox();
      const support = await page.locator('.r232-support-trigger, .dth-support-launcher').first().boundingBox();
      assert.ok(controls && support, 'Chapter controls and Support are visible.');
      assert.ok(controls.x + controls.width <= support.x || controls.y + controls.height <= support.y ||
        support.x + support.width <= controls.x || support.y + support.height <= controls.y,
      'Support must not cover the chapter controls.');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      await capture(page, `shop-showcase-footer-${viewport.width}`);
      const categories = await page.locator('.dth-story214-categories button').evaluateAll(nodes => nodes.map(node => {
        const rect = node.getBoundingClientRect(); return { left: rect.left, right: rect.right, width: rect.width, scrollWidth: node.scrollWidth };
      }));
      assert.ok(categories.every((box, index) => box.scrollWidth <= box.width + 1 && (!index || box.left >= categories[index - 1].right - 1)),
        'Showcase categories keep their text width without overlapping neighbouring buttons.');
      results.push({ viewport, layoutOnly: true, noHorizontalOverflow: true, controls, support, noOverlap: true, categoryRailReadable: true });
    } finally { await context.close(); }
  }
  return results;
}

async function checkShopMobileSurfaces(browser, base) {
  const sample = await fixture(browser, base, { liveCatalog: true, initialVehicle: v2, viewport: viewports[2],
    reducedMotion: 'reduce', skipVehicleModels: true });
  const { page, context, control, evidence } = sample;
  const held = { started: Promise.withResolvers(), release: Promise.withResolvers() };
  control.holdModel = held;
  try {
    await start(page, base, '/shop?mode=shop&view=grid&category=suspension&sort=price-high');
    await shop(page).waitFor();
    await darkCommerceHeader(page);
    await capture(page, 'shop-390');
    const card = shop(page).locator('[data-shop-id="ohlins"]');
    await card.scrollIntoViewIfNeeded();
    await held.started.promise;
    const pending = card.locator('.dth-card-message21:visible,.dth-presentation-overlay21:visible').first();
    await pending.waitFor();
    const [status, quick] = await Promise.all([pending.boundingBox(), card.getByRole('button', { name: 'Quick view Ohlins TTX', exact: true }).boundingBox()]);
    assert.ok(status && quick && (status.y + status.height <= quick.y || status.x + status.width <= quick.x), 'Loading status does not overlap Quick view.');
    await capture(page, 'shop-cards-390');
    const filters = shop(page).getByRole('button', { name: /^Filters/ });
    await filters.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Refine your search', exact: true });
    await dialog.waitFor();
    const close = dialog.getByRole('button', { name: 'Close dialog', exact: true });
    const background = await close.evaluate(node => getComputedStyle(node).backgroundColor);
    assert.ok(background.match(/[\d.]+/g)?.slice(0, 3).map(Number).every(value => value < 100));
    await capture(page, 'shop-filters-390');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    assert.deepEqual(evidence.errors, []);
    assert.deepEqual(evidence.writes, []);
    return { viewport: viewports[2], catalog: 'live GET snapshot', loadingDoesNotOverlapQuickView: true, filterCloseBackground: background, overflow: 0 };
  } finally { held.release.resolve(); await context.close(); }
}

process.env.VITE_STORE_MODE = 'api';
process.env.VITE_SHOP_API_URL = '/api/shop';
const externalBase = process.env.DTH_PRODUCT244A_BASE_URL;
const vite = externalBase ? null : await createServer({
  ...viteConfig, root: frontend, configFile: false, envFile: false,
  server: { ...viteConfig.server, port: 5244, strictPort: false, hmr: false, proxy: {} },
});
let browser;
try {
  await vite?.listen();
  const base = new URL(externalBase || vite.resolvedUrls.local[0]);
  assert.equal(base.hostname, '127.0.0.1', 'Browser acceptance must use the local project server.');
  browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  if (!process.argv.includes('--check')) {
    const measurements = [];
    for (const viewport of viewports) measurements.push(await captureProduct(browser, base, viewport));
    measurements.push(await captureProduct(browser, base, desktop, { failModel: true }));
    if (phase === 'after') {
      measurements.push(await captureProduct(browser, base, desktop, { failModel: true, failPoster: true }));
      measurements.push(await captureProduct(browser, base, viewports[1], { initialVehicle: v2 }));
    }
    await writeFile(join(screenshots, `${phase}-metrics.json`), JSON.stringify(measurements, null, 2));
  }
  if (phase === 'after' && !process.argv.includes('--views-only')) {
    const checks = process.argv.includes('--check')
      ? await readFile(join(screenshots, 'after-browser-checks.json'), 'utf8').then(JSON.parse).catch(error => { if (error.code === 'ENOENT') return {}; throw error; })
      : {};
    for (const [name, check] of Object.entries({ checkViewer, checkSaveData, checkRapidSku, checkEntryRoutes, checkCommerce, checkAvailability, checkAssetReliability, checkShopBuildPolish, checkShopStates, checkBuildReceiptMotion, checkShopShowcase, checkShopMobileSurfaces, checkShowcaseFooter })) {
      if (process.argv.includes('--check') && !process.argv.includes(name)) continue;
      const result = await check(browser, base);
      checks[name] = name === 'checkShopShowcase' ? { ...checks[name], [result.motionPolicy]: result } : result;
      console.log(JSON.stringify({ name, ...checks[name] }));
      await writeFile(join(screenshots, 'after-browser-checks.json'), JSON.stringify(checks, null, 2));
    }
  }
} finally {
  await browser?.close();
  await vite?.close();
}
