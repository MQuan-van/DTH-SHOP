/** Active React UI, real read-only catalog snapshot/assets; all account writes are isolated fixtures. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer as portProbe } from 'node:net';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { createServer } from 'vite';
import viteConfig from '../../frontend/vite.config.mjs';
import { quoteCart } from '../../shared/cartQuote.mjs';
import { DEFAULT_EXPERIENCE } from '../../shared/experience.mjs';
import { readSavedBuild236, reviewSavedBuild236, validateSavedBuildConfiguration236 } from '../../shared/saved-builds236.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
const output = process.env.DTH_SHOP_BUILD_EVIDENCE;
assert.ok(output, 'Set DTH_SHOP_BUILD_EVIDENCE.'); await mkdir(output, { recursive: true });
const before = process.argv.includes('--before');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const desktop = { width: 1440, height: 900 }, mobile = { width: 390, height: 844 };
const v2 = 'yamaha-nvx-v2', v3 = 'yamaha-nvx-v3';
const fixtureId = '1d4b734e-2e04-4fb2-9c03-3273374df357';
const user = { id: 'shop-build-completion-isolated', email: 'shop-build@example.test', role: 'customer',
  garageVehicleIds: [], garageRevision: 0, savedVehicleId: null, createdAt: '2026-01-01T00:00:00.000Z' };
const source = 'http://127.0.0.1:5000/api/shop';
let snapshot;
try {
  const get = async path => { const r = await fetch(source + path, { signal: AbortSignal.timeout(7000) }); assert.equal(r.status, 200); return r.json(); };
  const [products, vehicles, models] = await Promise.all([get('/products'), get('/vehicles'), get('/ai-assets/models')]);
  snapshot = { capturedAt: new Date().toISOString(), source: 'read-only local API GET', products: products.data, vehicles: vehicles.data, models: models.data };
  await writeFile(join(output, 'catalog-readonly-snapshot.json'), JSON.stringify(snapshot, null, 2));
} catch (error) {
  snapshot = JSON.parse(await readFile(join(output, 'catalog-readonly-snapshot.json'), 'utf8'));
  console.log('Using existing verified read-only snapshot:', error.code || error.cause?.code || error.message);
}
const ttx = snapshot.products.find(p => p.id === 'ohlins');
const alternate = snapshot.products.find(p => p.id === 'profender');
assert.ok(ttx && alternate && ttx.slug === 'ohlins' && ttx.vehicleIds.includes(v2));
assert.ok(ttx.modelUrl.startsWith('/models/') && ttx.imageUrl.startsWith('/previews/'));
const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const shop = page => page.locator('[data-shop-ux="17"]');
const detail = page => page.locator('[data-product-detail]');
const build = page => page.locator('[data-commerce-build]');
const fitment = page => detail(page).locator('[data-fitment-status]').first();
const form = page => page.locator('.workshop-form');
const selected = (page, id) => build(page).locator(`[data-build-view="custom"] [data-build-selection="${id}"]`);
const media = page => detail(page).locator('[data-product-media]');
const add = page => detail(page).locator('[data-product-build-state]');
const productLink = page => shop(page).locator('[data-shop-id="ohlins"]').getByRole('link', { name: 'Details', exact: true });

async function fixture(browser, base, options = {}) {
  const context = await browser.newContext({ viewport: options.viewport || desktop, reducedMotion: 'reduce', serviceWorkers: 'block',
    ...(options.video ? { recordVideo: { dir: output, size: options.viewport || desktop } } : {}) });
  const control = { products: structuredClone(snapshot.products), user: options.guest ? null : structuredClone(user), records: new Map(), failModel: false, failImage: false, failCatalog: false };
  if (options.unknown) control.products.find(p => p.id === 'vector-suspension').vehicleIds = null;
  const evidence = { errors: [], unexpected: [], writes: [], glbs: [], images: [] };
  await context.addInitScript(({ vehicle, userId, imageOnly }) => {
    sessionStorage.setItem('dth.ignition.seen.v1', '1');
    sessionStorage.setItem(`dth.story.visited.v1:api:${encodeURIComponent(userId)}`, '1');
    if (vehicle && localStorage.getItem('dth.commerce.vehicle.v1') === null) localStorage.setItem('dth.commerce.vehicle.v1', JSON.stringify(vehicle));
    if (imageOnly && navigator.connection) Object.defineProperty(navigator.connection, 'saveData', { value: true });
  }, { vehicle: options.vehicle, userId: user.id, imageOnly: options.imageOnly });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== base.origin) return route.abort();
    if (url.pathname.endsWith('.glb')) {
      evidence.glbs.push(url.pathname);
      if (options.skipVehicle && url.pathname.startsWith('/models/nvx/')) return route.fulfill({ status: 404 });
      if (control.failModel && url.pathname === ttx.modelUrl) return route.fulfill({ status: 503 });
    }
    if (url.pathname === ttx.imageUrl) { evidence.images.push(url.pathname); if (control.failImage) return route.fulfill({ status: 503 }); }
    if (!url.pathname.startsWith('/api/')) return route.continue();
    const json = value => route.fulfill({ json: value });
    if (request.method() === 'GET') {
      if (url.pathname === '/api/shop/auth/me') return json({ user: control.user, csrf: 'isolated-shop-build-csrf' });
      if (url.pathname === '/api/shop/products') return control.failCatalog ? route.fulfill({ status: 503, json: { message: 'Isolated catalog unavailable. Try again.' } }) : json({ data: control.products });
      if (url.pathname === '/api/shop/vehicles') return json({ data: snapshot.vehicles });
      if (url.pathname === '/api/shop/ai-assets/models') return json({ data: snapshot.models || {} });
      if (url.pathname === '/api/shop/chat/events') return route.fulfill({ status: 204 });
      if (url.pathname === '/api/shop/chat/conversations') return json({ data: [] });
      if (url.pathname === '/api/shop/account/garage') return json({ user: control.user, garage: { vehicleIds: [], defaultVehicleId: null, revision: 0 } });
      if (url.pathname === '/api/shop/experience/home') return json({ data: { config: { ...DEFAULT_EXPERIENCE, productId: ttx.id }, version: 1 } });
      if (url.pathname === '/api/shop/account/builds') return json({ data: [...control.records.values()] });
      if (url.pathname.startsWith('/api/shop/account/builds/')) {
        const record = control.records.get(url.pathname.split('/').at(-1));
        return record ? json({ data: record }) : route.fulfill({ status: 404, json: { message: 'Fixture build unavailable.' } });
      }
    }
    if (request.method() === 'POST' && url.pathname === '/api/shop/cart/quote') return json({ data: quoteCart(request.postDataJSON().items, control.products, snapshot.vehicles, { source: 'api' }) });
    if (request.method() === 'POST' && url.pathname === '/api/shop/account/builds') {
      const body = request.postDataJSON();
      evidence.writes.push({ path: url.pathname, body });
      const record = readSavedBuild236({ id: fixtureId, name: body.name, description: body.description,
        revision: 0, createdAt: '2026-11-29T00:00:00.000Z', updatedAt: '2026-11-29T00:00:00.000Z',
        configuration: validateSavedBuildConfiguration236(body.configuration), catalogReview: reviewSavedBuild236(body.configuration, { products: control.products, vehicles: snapshot.vehicles }) });
      control.records.set(fixtureId, record); return json({ data: record });
    }
    if (request.method() === 'POST' && /\/api\/shop\/auth\/(login|register)$/.test(url.pathname)) {
      evidence.writes.push({ path: url.pathname, fixture: true }); control.user = structuredClone(user); return json({ user: control.user, csrf: 'isolated-shop-build-csrf' });
    }
    evidence.unexpected.push(`${request.method()} ${url.pathname}`);
    return route.fulfill({ status: 404, json: { message: 'Unknown isolated request.' } });
  });
  const page = await context.newPage(); page.setDefaultTimeout(20000);
  page.on('pageerror', error => evidence.errors.push(error.message));
  return { page, context, control, evidence };
}
async function go(page, base, path) { await page.goto(new URL(path, base).href, { waitUntil: 'domcontentloaded' }); }
async function capture(page, name) { await page.evaluate(() => document.fonts.ready); await wait(150); await page.screenshot({ path: join(output, `${before ? 'before' : 'after'}-${name}.png`), animations: 'disabled' }); }
async function noOverflow(page) { assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); }
async function receipt(page) {
  const modal = page.getByRole('dialog', { name: /Added to your build|Build selection updated/ }); await modal.waitFor();
  const box = await modal.boundingBox(), viewport = page.viewportSize();
  assert.ok(Math.abs(box.x + box.width / 2 - viewport.width / 2) < 5 && Math.abs(box.y + box.height / 2 - viewport.height / 2) < 5, 'Receipt is centered.');
  return modal;
}
async function review(page) { await button(build(page), 'Review build').click(); await page.locator('[data-build-comparison]').waitFor(); }
async function startDetail(page, base, slug = ttx.slug) { await go(page, base, `/products/${slug}`); await detail(page).waitFor(); }
async function clientProduct(page, product) {
  await page.getByRole('link', { name: 'Shop', exact: true }).first().click();
  await button(page, 'Catalog').click(); await shop(page).waitFor();
  const search = shop(page).getByRole('combobox', { name: 'Search parts by name or finish', exact: true });
  await search.fill(product.name); await search.press('Escape'); await button(shop(page).getByRole('search'), 'Search').click();
  await shop(page).locator(`[data-shop-id="${product.id}"]`).getByRole('link', { name: 'Details', exact: true }).click();
  await detail(page).getByRole('heading', { name: product.name, exact: true }).waitFor();
}
async function useVehicle(page, version) {
  const panel = fitment(page); await button(panel, /Choose vehicle|Change vehicle/).click();
  const picker = page.getByRole('dialog', { name: 'Choose your Yamaha NVX' }); await picker.waitFor();
  await picker.getByRole('radio', { name: `NVX ${version}`, exact: true }).check();
  await button(picker, `Use NVX ${version}`).click(); await picker.waitFor({ state: 'detached' });
}
async function basic(browser, base, viewport) {
  const { page, context, evidence } = await fixture(browser, base, { viewport, vehicle: v2, video: !before && viewport.width === 1440, skipVehicle: true });
  const video = page.video();
  try {
    await go(page, base, '/shop?mode=shop&view=grid&category=suspension&sort=price-high'); await shop(page).waitFor();
    await capture(page, `shop-${viewport.width}`); await noOverflow(page);
    await shop(page).locator('[data-shop-id="ohlins"]').scrollIntoViewIfNeeded(); await capture(page, `cards-${viewport.width}`);
    await productLink(page).scrollIntoViewIfNeeded(); const sourceScrollY = await page.evaluate(() => scrollY);
    await productLink(page).click(); await detail(page).getByRole('heading', { name: ttx.name, exact: true }).waitFor();
    await page.locator('[data-product-media][data-media-state="ready"],[data-product-media][data-media-state="fallback"]').waitFor({ timeout: 90000 });
    const rendered = await media(page).getAttribute('data-media-state');
    assert.equal(rendered, 'ready', 'Actual catalog product GLB is rendered.');
    const stage = media(page).locator('[data-ux17-stage]'); await stage.focus(); const initialPixels = await stage.screenshot();
    await page.keyboard.press('ArrowLeft'); await page.keyboard.press('+'); await wait(250);
    assert.equal(initialPixels.equals(await stage.screenshot()), false, 'Rotation/zoom changes the actual product viewer.');
    await capture(page, `product-${viewport.width}`); await noOverflow(page);
    const sourceQuery = new URL(page.url());
    await detail(page).getByRole('link', { name: 'Back to parts', exact: true }).click(); await shop(page).waitFor();
    await page.waitForFunction(expected => Math.abs(scrollY - expected) < 40, sourceScrollY);
    const returned = new URL(page.url()); assert.equal(returned.searchParams.get('category'), 'suspension'); assert.equal(returned.searchParams.get('sort'), 'price-high');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('dth.commerce.vehicle.v1'))), v2);
    await productLink(page).click(); await detail(page).getByRole('heading', { name: ttx.name, exact: true }).waitFor();
    assert.equal(new URL(page.url()).pathname, sourceQuery.pathname);
    await page.locator('[data-product-media][data-media-state="ready"]').waitFor({ timeout: 90000 });
    await add(page).evaluate(node => node.scrollIntoView({ block: 'end', behavior: 'instant' })); await wait(100);
    const scrollMargin = await add(page).evaluate(node => getComputedStyle(node).scrollMarginBlock);
    assert.equal(scrollMargin, '112px 96px', 'The scoped action margin must win the legacy global CSS cascade.');
    const primaryBox = await add(page).boundingBox(), supportBox = await page.locator('.r232-support-trigger,.dth-support-launcher').first().boundingBox();
    assert.ok(!supportBox || primaryBox.y + primaryBox.height <= supportBox.y || primaryBox.x + primaryBox.width <= supportBox.x || supportBox.x + supportBox.width <= primaryBox.x,
      `Native control scroll target leaves Add to Build clear of Support: ${JSON.stringify({ viewport, primaryBox, supportBox })}`);
    await add(page).click(); const modal = await receipt(page); await modal.getByText(ttx.name, { exact: true }).waitFor();
    await capture(page, `receipt-${viewport.width}`); await button(modal, 'Xem bản build').click(); await build(page).waitFor();
    await capture(page, `build-handoff-${viewport.width}`);
    const url = new URL(page.url());
    if (!before) {
      assert.equal(url.searchParams.get('category'), 'suspension'); assert.equal(url.searchParams.get('spotlight'), ttx.id);
      await build(page).locator('.c23-part-study').waitFor();
      await build(page).locator('.c23-part-study').getByRole('heading', { name: ttx.name, exact: true }).waitFor();
      await build(page).locator('.c23-part-study [data-ready="true"] canvas').waitFor({ timeout: 90000 });
      const captionBox = await build(page).locator('.b241-stock-reference figcaption').boundingBox();
      const statusBox = await build(page).locator('.c23-part-study > p').boundingBox();
      assert.ok(captionBox && statusBox && captionBox.y + captionBox.height <= statusBox.y + 1, 'Vehicle reference caption does not overlap selected/separate-preview status.');
      await capture(page, `build-handoff-${viewport.width}`);
    }
    await review(page); await selected(page, ttx.id).waitFor(); await capture(page, `build-review-${viewport.width}`);
    const row = await selected(page, ttx.id).innerText(); assert.match(row, /Ohlins TTX/);
    assert.deepEqual(evidence.errors, []); assert.deepEqual(evidence.unexpected, []);
    return { viewport, productId: ttx.id, vehicleId: v2, price: ttx.price, exactCatalog: true, actualProductGLB: rendered, rotationZoomPixelChange: true,
      backPreservesFilterAndVehicle: true, nativeAddScrollClearsSupport: true, scrollMargin,
      buildHref: url.pathname + url.search, exactBuildReview: true, models: [...new Set(evidence.glbs)], writes: evidence.writes };
  } catch (error) { await capture(page, `failure-${viewport.width}`); throw error; }
  finally { await context.close(); if (video) { await video.saveAs(join(output, 'shop-product-build.webm')); await video.delete(); } }
}

async function selectionLifecycle(browser, base) {
  const { page, context, evidence, control } = await fixture(browser, base, { vehicle: v2, imageOnly: true, skipVehicle: true });
  try {
    await startDetail(page, base); await add(page).click(); await button(await receipt(page), 'Tiếp tục chọn phụ tùng').click();
    await add(page).evaluate(node => { node.click(); node.click(); });
    assert.equal(await page.getByRole('dialog', { name: /Added to your build|Build selection updated/ }).count(), 0, 'A selected SKU does not create another receipt.');
    await clientProduct(page, alternate); await add(page).click();
    const replace = page.getByRole('dialog', { name: 'Replace selected part?', exact: true }); await replace.waitFor();
    await button(replace, 'Keep current part').click();
    await add(page).click(); await button(replace, 'Replace part').click();
    const changed = await receipt(page); await changed.getByText(alternate.name, { exact: true }).waitFor();
    await button(changed, 'Xem bản build').click(); await build(page).waitFor(); await review(page);
    await selected(page, alternate.id).waitFor(); assert.equal(await selected(page, ttx.id).count(), 0);
    await button(selected(page, alternate.id), `Remove ${alternate.name} from build`).click(); assert.equal(await selected(page, alternate.id).count(), 0);
    await clientProduct(page, ttx); await add(page).click(); await button(await receipt(page), 'Xem bản build').click(); await build(page).waitFor();
    const saving = page.locator('[data-build-save]'); await button(saving, 'Save build').click();
    const dialog = page.getByRole('dialog', { name: 'Save build', exact: true }); await dialog.waitFor();
    await dialog.getByLabel('Build name', { exact: true }).fill('Browser Ohlins V2'); await button(dialog, 'Save build').click(); await dialog.waitFor({ state: 'detached' });
    assert.equal(control.records.size, 1); assert.deepEqual(control.records.get(fixtureId).configuration.selections, [{ productId: ttx.id, category: 'suspension' }]);
    await page.reload({ waitUntil: 'domcontentloaded' }); await build(page).waitFor(); await review(page);
    assert.equal(await selected(page, ttx.id).count(), 0, 'The unsaved page draft is not falsely described as persisted.');
    await go(page, base, '/account?view=vehicle#my-builds');
    const open = page.getByRole('link', { name: 'Open in Build Studio: Browser Ohlins V2', exact: true }); await open.waitFor();
    await capture(page, 'garage-saved-build'); await open.click(); await page.locator('[data-build-load]').waitFor();
    await button(page.locator('[data-build-load]'), 'Open saved build').click(); await review(page); await selected(page, ttx.id).waitFor();
    await capture(page, 'saved-build-reopened');
    await page.getByRole('link', { name: 'Shop', exact: true }).first().click(); await button(page, 'Catalog').click(); await shop(page).waitFor();
    const version = () => shop(page).getByRole('group', { name: 'Yamaha NVX version', exact: true });
    page.once('dialog', dialog => dialog.dismiss()); await button(version(), 'NVX V3').click();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('dth.commerce.vehicle.v1'))), v2, 'Cancelling inline vehicle change preserves the existing Build vehicle.');
    page.once('dialog', dialog => dialog.accept()); await button(version(), 'NVX V3').click();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('dth.commerce.vehicle.v1'))), v3);
    await page.getByRole('link', { name: 'Build', exact: true }).first().click(); await build(page).waitFor(); await review(page);
    assert.equal(await build(page).locator('[data-build-view="custom"] [data-build-selection]').count(), 0, 'Confirmed vehicle change clears only the current draft.');
    assert.deepEqual(evidence.errors, []); assert.deepEqual(evidence.unexpected, []);
    return { duplicateIsIdempotent: true, explicitCategoryReplacement: true, removal: true, unsavedReloadClears: true,
      savedReopensAfterReload: true, inlineVehicleCancelPreservesDraft: true, inlineVehicleAcceptClearsDraft: true,
      savedProductId: ttx.id, savedVehicleId: v2, persistence: 'isolated Saved Build API fixture, existing production contract', writes: evidence.writes };
  } catch (error) { await capture(page, 'selection-lifecycle-failure'); throw error; }
  finally { await context.close(); }
}

async function guardedFitment(browser, base) {
  const results = [];
  for (const options of [{ slug: ttx.slug, expected: 'unselected' }, { slug: 'touring-suspension', expected: 'incompatible', vehicle: v2 },
    { slug: 'vector-suspension', expected: 'unknown', vehicle: v2, unknown: true }]) {
    const { page, context, evidence } = await fixture(browser, base, { ...options, imageOnly: true, skipVehicle: true, viewport: mobile });
    try {
      await startDetail(page, base, options.slug); assert.equal(await fitment(page).getAttribute('data-fitment-status'), options.expected);
      await add(page).click(); const dialog = page.getByRole('dialog').last(); await dialog.waitFor();
      assert.equal(await page.getByRole('dialog', { name: /Added to your build|Build selection updated/ }).count(), 0);
      await capture(page, `guard-${options.expected}`);
      if (options.expected === 'unselected') {
        await button(dialog, 'Choose motorcycle').click();
        const picker = page.getByRole('dialog', { name: 'Choose your Yamaha NVX' }); await picker.waitFor();
        await picker.getByRole('radio', { name: 'NVX V2', exact: true }).check(); await button(picker, 'Use NVX V2').click();
        await picker.waitFor({ state: 'detached' }); assert.equal(await fitment(page).getAttribute('data-fitment-status'), 'compatible');
        await useVehicle(page, 'V3'); assert.equal(await fitment(page).getAttribute('data-fitment-status'), 'compatible');
      } else if (options.expected === 'incompatible') {
        await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'detached' });
        await useVehicle(page, 'V3'); assert.equal(await fitment(page).getAttribute('data-fitment-status'), 'compatible');
      } else { await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'detached' }); }
      await noOverflow(page); assert.deepEqual(evidence.errors, []); assert.deepEqual(evidence.unexpected, []);
      results.push({ ...options, explanatoryModal: true, noFalseReceipt: true, vehicleChangeUpdatesFitment: options.expected !== 'unknown' });
    } catch (error) { await capture(page, `guard-failure-${options.expected}`); throw error; }
    finally { await context.close(); }
  }
  return results;
}

async function cardAndFailureStates(browser, base) {
  const { page, context, evidence, control } = await fixture(browser, base, { vehicle: v2, imageOnly: true, skipVehicle: true });
  try {
    control.products.find(p => p.id === ttx.id).modelUrl = '';
    control.products.find(p => p.id === alternate.id).modelUrl = '/models/ai-products/isolated-unavailable.glb';
    control.products.find(p => p.id === 'vector-suspension').name = 'Vector Coilover with an extra long suspension name and detailed adjustable reservoir finish for the selected Yamaha NVX motorcycle';
    await go(page, base, '/shop?mode=shop&view=grid&category=suspension&sort=price-high'); await shop(page).waitFor();
    const card = shop(page).locator('[data-shop-id="ohlins"]'); await card.scrollIntoViewIfNeeded();
    assert.equal(await card.locator('canvas').count(), 0); assert.doesNotMatch(await card.innerText(), /supported GLB|Preparing 3D/);
    assert.equal(await card.locator('img').evaluate(node => node.decode().then(() => node.naturalWidth > 0)), true);
    const broken = shop(page).locator('[data-shop-id="profender"]'); await broken.scrollIntoViewIfNeeded(); await wait(1200);
    assert.equal(await broken.locator('canvas').count(), 0, 'Failed card viewer is removed and the real photograph remains.');
    await capture(page, 'card-image-only-and-fallback');
    const rows = await shop(page).locator('[data-shop-id]').evaluateAll(items => items.map(item => {
      const card = item.getBoundingClientRect(), actions = [...item.querySelectorAll('.ux17-card-actions > a,.ux17-card-actions > button')].map(node => {
        const box = node.getBoundingClientRect(); return { y: box.y, height: box.height };
      }); return { top: card.y, id: item.dataset.shopId, actions };
    }));
    for (const row of rows) assert.ok(row.actions.length === 2 && Math.abs(row.actions[0].y - row.actions[1].y) < 2 && Math.abs(row.actions[0].height - row.actions[1].height) < 2);
    for (const row of rows) for (const other of rows.filter(other => Math.abs(other.top - row.top) < 2)) assert.ok(Math.abs(row.actions[0].y - other.actions[0].y) < 2, 'Card actions align across the row even with a long name.');
    await shop(page).locator('[data-shop-id="vector-suspension"]').scrollIntoViewIfNeeded(); await capture(page, 'card-long-name');
    const search = shop(page).getByRole('combobox', { name: 'Search parts by name or finish', exact: true });
    await search.fill('no-such-isolated-part'); await search.press('Escape'); await button(shop(page).getByRole('search'), 'Search').click();
    await shop(page).getByRole('heading', { name: 'No matching parts.', exact: true }).waitFor(); await capture(page, 'shop-empty');
    await button(shop(page), 'Reset product filters').click(); await shop(page).locator('[data-shop-id]').first().waitFor();
    control.failCatalog = true; await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'We could not load the store.', exact: true }).waitFor(); await capture(page, 'shop-api-error');
    control.failCatalog = false; await button(page, 'Try again').click(); await shop(page).waitFor();
    control.products.find(p => p.id === ttx.id).modelUrl = ttx.modelUrl; control.failModel = true;
    await startDetail(page, base); await button(media(page), '3D view').click();
    await page.locator('[data-product-media][data-media-state="fallback"]').waitFor({ timeout: 90000 });
    assert.equal(await media(page).locator('img').evaluate(node => node.decode().then(() => node.naturalWidth > 0)), true); await capture(page, 'product-model-fallback');
    control.failImage = true; await page.reload({ waitUntil: 'domcontentloaded' }); await detail(page).waitFor();
    await media(page).getByRole('img', { name: `${ttx.name}: image unavailable`, exact: true }).waitFor(); await capture(page, 'product-missing-image');
    await noOverflow(page); assert.deepEqual(evidence.errors, []); assert.deepEqual(evidence.unexpected, []);
    return { imageOnlyCardNoCanvas: true, failedCardDisposes: true, imageFallback: true, nativeSearchEmptyReset: true,
      longNameActionAlignment: true, catalogErrorRetry: true, detailModelFallback: true, missingImageState: true };
  } catch (error) { await capture(page, 'fallback-failure'); throw error; }
  finally { await context.close(); }
}

async function welcomeAuth(browser, base) {
  const results = [];
  for (const register of [false, true]) {
    const { page, context, evidence } = await fixture(browser, base, { guest: true, imageOnly: true, skipVehicle: true });
    try {
      await go(page, base, '/'); await page.locator('.workshop-shell').waitFor();
      await page.locator('[data-dth-intro-state="complete"]').waitFor({ state: 'attached', timeout: 45000 });
      const anchors = await page.locator('.workshop-shell').evaluate(node => ({ signIn: Number(node.dataset.signinScroll), register: Number(node.dataset.registerScroll) }));
      await page.mouse.wheel(0, anchors.signIn); await wait(350); await page.getByRole('form', { name: 'Sign in', exact: true }).waitFor();
      await page.mouse.wheel(0, anchors.register - anchors.signIn); await wait(350); await page.getByRole('form', { name: 'Create a new account', exact: true }).waitFor();
      await page.mouse.wheel(0, -anchors.register); await wait(350); await page.locator('.workshop-shell[data-phase="welcome"]').waitFor();
      await button(page, 'Enter workshop').click(); if (register) await button(page, 'Create a new account').click();
      const active = form(page); await active.getByLabel('Email', { exact: true }).fill('isolated-auth@example.test');
      await active.getByLabel('Password', { exact: true }).fill('DthFlow2026!test');
      if (register) await active.getByLabel('Confirm password', { exact: true }).fill('DthFlow2026!test');
      await button(active, register ? 'Create account' : 'Sign in').click();
      await page.waitForURL(url => url.pathname === '/story' && url.searchParams.get('intro') === '1');
      await page.locator('.workshop-shell').waitFor({ state: 'detached' });
      await page.getByRole('link', { name: 'Shop', exact: true }).first().click();
      await page.waitForURL(url => url.pathname === '/shop');
      assert.deepEqual(evidence.errors, []); assert.deepEqual(evidence.unexpected, []);
      results.push({ register, nativeForwardReverse: true, activeFormMatched: true, fixtureAuthCallbackAndRedirect: true,
        existingDefaultDestination: '/story?intro=1', shopNavigationWorks: true, realBackendAuthentication: 'NOT RUN' });
    } finally { await context.close(); }
  }
  return results;
}

async function stockModel(browser, base) {
  const { page, context, evidence } = await fixture(browser, base, { vehicle: v2 });
  try {
    await go(page, base, '/shop?mode=build'); await build(page).waitFor();
    await build(page).locator('[data-hotspots233][data-ready="true"] canvas').waitFor({ timeout: 120000 });
    await capture(page, 'stock-nvx-v2-real'); assert.deepEqual(evidence.errors, []); assert.deepEqual(evidence.unexpected, []);
    return { actualVehicleGLB: true, models: [...new Set(evidence.glbs)], fittedReplacement: false };
  } catch (error) { await capture(page, 'stock-nvx-v2-failure'); throw error; }
  finally { await context.close(); }
}

async function handoffFocus(browser, base) {
  const results = [];
  for (const viewport of [desktop, mobile]) {
    const { page, context, evidence } = await fixture(browser, base, { vehicle: v2, imageOnly: true, skipVehicle: true, viewport });
    try {
      await startDetail(page, base); await add(page).click(); const modal = await receipt(page);
      await page.keyboard.press('Tab'); assert.equal(await modal.evaluate(node => node.contains(document.activeElement)), true);
      await page.keyboard.press('Escape'); await modal.waitFor({ state: 'detached' });
      assert.equal(await add(page).evaluate(node => node === document.activeElement), true, 'Closing the receipt restores the Add trigger.');
      await detail(page).getByRole('link', { name: 'View build', exact: true }).click(); await build(page).waitFor();
      const study = build(page).locator('[data-build-part-id="ohlins"][data-build-selection="selected"]');
      await study.locator('[data-ready="true"] canvas').waitFor({ timeout: 90000 });
      await button(study, 'Return to vehicle').click(); await study.waitFor({ state: 'detached' });
      assert.equal(await page.evaluate(() => document.activeElement?.tagName === 'BUTTON' && Boolean(document.activeElement.closest('[data-commerce-build]'))), true);
      const inspect = build(page).getByRole('button', { name: 'Inspect Ohlins TTX in 3D', exact: true }); await inspect.click();
      await study.locator('[data-ready="true"] canvas').waitFor({ timeout: 90000 }); await page.keyboard.press('Escape');
      await study.waitFor({ state: 'detached' });
      assert.equal(await page.evaluate(() => document.activeElement?.tagName === 'BUTTON' && Boolean(document.activeElement.closest('[data-commerce-build]'))), true);
      assert.deepEqual(evidence.errors, []); assert.deepEqual(evidence.unexpected, []);
      results.push({ viewport, centeredModal: true, receiptTabContained: true, receiptEscapeRestoresAdd: true,
        returnVehicleRestoresControl: true, escapeStudyRestoresControl: true });
    } catch (error) { await capture(page, `focus-failure-${viewport.width}`); throw error; }
    finally { await context.close(); }
  }
  return results;
}

async function videoCheck(browser) {
  const context = await browser.newContext();
  try {
    const page = await context.newPage(); await page.goto(pathToFileURL(join(output, 'shop-product-build.webm')).href);
    await page.waitForFunction(() => { const v = document.querySelector('video'); return v?.readyState >= 2 && Number.isFinite(v.duration); });
    await page.locator('video').evaluate(async v => { v.muted = true; await v.play(); }); await wait(500);
    const media = await page.locator('video').evaluate(v => ({ duration: v.duration, width: v.videoWidth, height: v.videoHeight, currentTime: v.currentTime, error: v.error?.message }));
    assert.ok(media.currentTime > 0 && !media.error); return media;
  } finally { await context.close(); }
}

process.env.VITE_STORE_MODE = 'api'; process.env.VITE_SHOP_API_URL = '/api/shop';
const probe = portProbe(); await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve)); const port = probe.address().port; await new Promise(resolve => probe.close(resolve));
const vite = await createServer({ ...viteConfig, root: fileURLToPath(new URL('../../frontend/', import.meta.url)), configFile: false, envFile: false,
  server: { ...viteConfig.server, host: '127.0.0.1', port, strictPort: true, hmr: false, proxy: {} } });
let browser;
try {
  await vite.listen(); const base = new URL(vite.resolvedUrls.local[0]);
  browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const selectedChecks = process.argv.filter(value => value.startsWith('--')).map(value => value.slice(2));
  const results = before ? [] : selectedChecks.length ? await readFile(join(output, 'after-results.json'), 'utf8').then(JSON.parse).catch(() => ({})) : {};
  if (before) {
    for (const viewport of [desktop, mobile]) { results.push(await basic(browser, base, viewport)); console.log('PASS before', viewport.width); }
    await writeFile(join(output, 'before-results.json'), JSON.stringify(results, null, 2));
  } else {
    const checks = { desktop: () => basic(browser, base, desktop), mobile: () => basic(browser, base, mobile),
      lifecycle: () => selectionLifecycle(browser, base), fitment: () => guardedFitment(browser, base),
      fallback: () => cardAndFailureStates(browser, base), auth: () => welcomeAuth(browser, base),
      focus: () => handoffFocus(browser, base), stock: () => stockModel(browser, base), video: () => videoCheck(browser) };
    const names = selectedChecks;
    for (const [name, check] of Object.entries(checks)) {
      if (names.length && !names.includes(name)) continue;
      results[name] = await check(); console.log('PASS', name); await writeFile(join(output, 'after-results.json'), JSON.stringify(results, null, 2));
    }
  }
} finally { try { await browser?.close(); } finally { await vite.close(); } }
