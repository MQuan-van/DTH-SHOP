/** Active Build Studio acceptance with real local GLBs and an isolated fixture catalog. */
import assert from 'node:assert/strict';
import { mkdir, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import viteConfig from '../../frontend/vite.config.mjs';
import { formatMoney } from '../../shared/domain.mjs';
import { buildNVXDemoCatalog } from '../../shared/nvx.mjs';
import { quoteCart } from '../../shared/cartQuote.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
const screenshots = process.env.DTH_STUDIO241_SCREENSHOTS;
assert.ok(screenshots, 'Set DTH_STUDIO241_SCREENSHOTS to the local evidence directory.');
const frontend = fileURLToPath(new URL('../../frontend/', import.meta.url));
const catalog = buildNVXDemoCatalog(require('../../shared/catalog.json'));
const vehicleId = 'yamaha-nvx-v2';
const modelPath = '/models/nvx/nvx-v2.glb';
const referencePart = catalog.products.find(product => product.id === 'vector-suspension');
const ttx = {
  ...referencePart, id: 'ohlins', slug: 'ohlins', name: 'Ohlins TTX', price: 25000000,
  modelUrl: '/models/ai-products/0262d0bd-690d-439e-8132-8b07088abadb.glb',
  imageUrl: '/previews/gallery24/ohlins-ttx.png', vehicleIds: [vehicleId],
  description: 'Ohlins TTX fixture for the isolated Build Studio review.',
};
const products = [...catalog.products, ttx];
const user = {
  id: 'build-241-local', email: 'build-241-local@example.test', role: 'customer',
  garageVehicleIds: [], garageRevision: 0, savedVehicleId: null, createdAt: '2026-01-01T00:00:00.000Z',
};
const saved = {
  id: '10000000-0000-4000-8000-000000000001', name: 'Daily NVX', description: '', revision: 0,
  createdAt: user.createdAt, updatedAt: user.createdAt,
  configuration: { schemaVersion: 1, vehicleId, revision: 0, selections: [{ productId: ttx.id, category: 'suspension' }] },
  catalogReview: { vehicleAvailable: true, total: ttx.price,
    rows: [{ productId: ttx.id, category: 'suspension', name: ttx.name, status: 'available', price: ttx.price }] },
};
const bagKey = 'dth.commerce.bag.v1';
const initialBag = [{ productId: referencePart.id, vehicleId, quantity: 2 }];

process.env.VITE_STORE_MODE = 'api';
process.env.VITE_SHOP_API_URL = '/api/shop';
const vite = await createServer({
  ...viteConfig, root: frontend, configFile: false, envFile: false,
  server: { ...viteConfig.server, port: 5241, strictPort: false, hmr: false, proxy: {} },
});
let browser;
try {
  await vite.listen();
  const base = new URL(vite.resolvedUrls.local[0]);
  browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1.5,
    reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.addInitScript(({ key, bag }) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(bag));
  }, { key: bagKey, bag: initialBag });
  const unexpectedRequests = [];
  await context.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== base.origin) {
      if (url.hostname === 'fonts.googleapis.com') {
        // Match the offline typography used for the before capture without CDN console noise.
        return route.fulfill({ contentType: 'text/css', body: '' });
      }
      return route.abort();
    }
    if (!url.pathname.startsWith('/api/')) return route.continue();
    const json = body => route.fulfill({ json: body });
    if (url.pathname === '/api/shop/cart/quote' && request.method() === 'POST') {
      return json({ data: quoteCart(request.postDataJSON().items, products, catalog.vehicles, { source: 'api' }) });
    }
    if (request.method() === 'GET') {
      switch (url.pathname) {
        case '/api/shop/auth/me': return json({ user, csrf: 'studio-241-fixture' });
        case '/api/shop/products': return json({ data: products });
        case '/api/shop/vehicles': return json({ data: catalog.vehicles });
        case '/api/shop/chat/events': return route.fulfill({ status: 204 });
        case '/api/shop/chat/conversations': return json({ data: [] });
        case '/api/shop/ai-assets/models': return json({ data: {} });
        case '/api/shop/account/garage': return json({ user, garage: { vehicleIds: [], defaultVehicleId: null, revision: 0 } });
        case '/api/shop/account/orders': return json({ data: [], total: 0, pageSize: 10 });
        case '/api/shop/account/builds': return json({ data: [saved] });
        case `/api/shop/account/builds/${saved.id}`: return json({ data: saved });
      }
    }
    unexpectedRequests.push(`${request.method()} ${url.pathname}`);
    return route.abort();
  });

  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [], consoleErrors = [], requestFailures = [], modelStatuses = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push({ text: message.text(), url: message.location().url });
  });
  page.on('requestfailed', request => requestFailures.push({ path: new URL(request.url()).pathname, error: request.failure()?.errorText }));
  page.on('response', response => {
    if (new URL(response.url()).pathname === modelPath) modelStatuses.push(response.status());
  });
  const go = path => page.goto(new URL(path, base).href, { waitUntil: 'domcontentloaded', timeout: 90000 });
  const button = (parent, name) => parent.getByRole('button', { name, exact: true });
  await go('/shop?mode=build');
  const build = page.locator('[data-commerce-build]');
  const stage = build.locator('.c23-vehicle-stage');
  const canvas = stage.locator('canvas[data-spatial-vehicle]');
  const stageReady = () => build.locator('.c23-vehicle-stage[data-ready="true"]').waitFor({ timeout: 120000 });
  const systems = build.getByRole('navigation', { name: 'Vehicle systems' });
  const row = build.locator('.c23-part-row').filter({ has: page.getByRole('heading', { name: ttx.name, exact: true }) });
  const bag = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), bagKey);
  const start = performance.now();
  await button(build.locator('.c23-version-switch'), 'V2').click();
  await stageReady();
  const readyMs = Math.round(performance.now() - start);
  const vehicleCanvas = await canvas.elementHandle();
  assert.ok(vehicleCanvas);
  const sameCanvas = async () => {
    assert.equal(await page.locator('canvas').count(), 1);
    assert.equal(await vehicleCanvas.evaluate(node => node === document.querySelector('canvas[data-spatial-vehicle]')), true);
  };
  const focusControl = stage.getByRole('combobox', { name: 'View a calibrated part' });
  const publishedFocus = await focusControl.count() > 0;
  if (publishedFocus) {
    await focusControl.selectOption({ index: 1 });
    await build.locator('.c23-vehicle-stage[data-mode="focus"]').waitFor();
    await button(stage, 'Full vehicle').click();
  }
  await systems.getByRole('button', { name: /^Suspension/ }).click();
  await row.waitFor();
  await row.locator('img[data-loaded="true"]').waitFor();
  if (!publishedFocus) assert.notEqual(await stage.getAttribute('data-mode'), 'focus');
  await mkdir(screenshots, { recursive: true });
  const metrics = [];
  for (const [width, height] of [[2560, 1440], [1440, 900], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.evaluate(() => scrollTo(0, 0));
    await sameCanvas();
    if (width === 1440 || width === 390) {
      const control = width === 1440 ? button(build, 'Review build') : systems.getByRole('button', { name: /^Mirrors/ });
      const rect = await control.boundingBox();
      const support = await page.locator('.dth-support-widget').boundingBox();
      assert.ok(rect && support);
      const overlaps = rect.x < support.x + support.width && rect.x + rect.width > support.x
        && rect.y < support.y + support.height && rect.y + rect.height > support.y;
      assert.equal(overlaps, false, `Support must leave Build actions accessible at ${width}px.`);
    }
    await page.screenshot({ path: join(screenshots, `step24-1-after-${width}.png`), scale: 'css' });
    const result = await canvas.evaluate(node => {
      const rect = node.getBoundingClientRect();
      return { css: [Math.round(rect.width), Math.round(rect.height)], pixels: [node.width, node.height],
        dpr: devicePixelRatio, canvases: document.querySelectorAll('canvas').length,
        overflow: document.documentElement.scrollWidth > innerWidth + 1 };
    });
    assert.equal(result.overflow, false);
    metrics.push({ width, height, ...result });
  }
  const hideParts = button(build, 'Hide parts');
  if (await hideParts.isVisible()) {
    await button(row, 'Add to build').focus();
    await page.keyboard.press('Escape');
    await row.waitFor({ state: 'hidden' });
    const showParts = button(build, 'Show parts');
    assert.equal(await showParts.evaluate(node => node === document.activeElement), true);
    assert.equal(await systems.getByRole('button', { name: /^Suspension/ }).getAttribute('aria-pressed'), 'true');
    await showParts.press('Space');
    await row.waitFor();
  }
  await row.scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(screenshots, 'step24-1-after-mobile-parts.png'), scale: 'css' });
  await button(row, 'Add to build').click();
  const receipt = page.getByRole('dialog', { name: 'Added to your build' });
  await receipt.waitFor();
  await receipt.getByText(ttx.name, { exact: true }).waitFor();
  await receipt.getByText('Yamaha NVX V2', { exact: true }).waitFor();
  const count = receipt.locator('dl > div').filter({ has: page.getByText('Selected parts', { exact: true }) });
  assert.equal(await count.locator('dd').innerText(), '1');
  await page.screenshot({ path: join(screenshots, 'step24-1-after-mobile-confirmation.png'), scale: 'css' });
  await page.keyboard.press('Escape');
  await receipt.waitFor({ state: 'hidden' });
  assert.deepEqual(await bag(), initialBag);
  await sameCanvas();
  await button(build, 'Review build').click();
  const review = build.locator('[data-build-comparison]');
  await review.getByText('Checked build total', { exact: true }).waitFor();
  assert.equal(await review.locator('[data-build-estimate]').innerText(), formatMoney(ttx.price));
  await button(review, 'Add Build to Bag').click();
  const transfer = page.getByRole('dialog', { name: 'Add Build to Bag' });
  await button(transfer, 'Confirm transfer').click();
  const drawer = page.locator('[data-cart-dialog][open]');
  const transferredLine = drawer.locator(`[data-cart-key="${ttx.id}:${vehicleId}"]`);
  await transferredLine.getByText('Yamaha NVX V2', { exact: true }).waitFor();
  assert.deepEqual(await bag(), [...initialBag, { productId: ttx.id, vehicleId, quantity: 1 }]);
  await button(drawer, 'Close bag').click();
  await button(review, 'Close comparison').click();
  await button(stage, 'Rotate vehicle').click();
  await build.locator('.c23-vehicle-stage[data-mode="orbit"]').waitFor();
  await button(stage, 'Left').click();
  await button(stage, 'Full vehicle').click();
  await build.locator('.c23-vehicle-stage[data-mode="auto"]').waitFor();
  await sameCanvas();

  await go('/account?view=vehicle#my-builds');
  const open = page.getByRole('link', { name: 'Open in Build Studio: Daily NVX' });
  await open.waitFor();
  await open.click();
  await button(page.locator('[data-build-load]'), 'Open saved build').click();
  await build.locator('[data-build-save]').getByRole('heading', { name: saved.name, exact: true }).waitFor();
  await stageReady();
  assert.equal(await page.locator('canvas').count(), 1);
  page.once('dialog', dialog => dialog.accept());
  await button(build.locator('.c23-version-switch'), 'V1').click();
  await stage.getByText('The NVX V1 model has not been supplied.', { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  assert.deepEqual(consoleErrors, []);
  assert.deepEqual(unexpectedRequests, []);
  assert.ok(modelStatuses.includes(200));
  const stats = { readyMs, modelBytes: (await stat(join(frontend, 'public', modelPath))).size,
    modelStatuses, publishedFocus, metrics, consoleErrors, requestFailures, errors };
  await writeFile(join(screenshots, 'step24-1-after-metrics.json'), JSON.stringify(stats, null, 2));
  console.log(JSON.stringify(stats));
} finally {
  try { await browser?.close(); } finally { await vite.close(); }
}
