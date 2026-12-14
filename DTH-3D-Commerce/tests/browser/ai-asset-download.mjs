/** Browser acceptance against an isolated API fixture. No provider or live admin requests. */
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import viteConfig from '../../frontend/vite.config.mjs';
import { buildNVXDemoCatalog } from '../../shared/nvx.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
const screenshots = process.env.DTH_AI_ASSET_DOWNLOAD_SCREENSHOTS;
const catalog = buildNVXDemoCatalog(require('../../shared/catalog.json'));
const admin = { id: 'ai-asset-fixture', email: 'asset-review@example.test', role: 'admin' };
const api = '/api/shop';
const assets = `${api}/admin/ai-assets`;
const bytes = 134_582_844;
const sourceOnly = { modelAvailable: false, sourceAvailable: true, modelBytes: bytes,
  downloadStatus: 'source-only', productExportAvailable: false };
const job = (id, changes = {}) => ({
  id: `${id}00000-0000-4000-8000-000000000001`,
  providerTaskId: `fixture-meshy-${id}`,
  providerType: 'image-to-3d',
  status: 'SUCCEEDED', progress: 100, consumedCredits: 30, createdAt: '2026-01-01T00:00:00Z',
  images: [{ name: `${id}.png` }], modelAvailable: false, sourceAvailable: false, ...changes,
});
const blocked = job('002', { downloadStatus: 'blocked', error: 'The download exceeded the earlier size limit.' });
const legacy = job('004', { modelAvailable: true, sourceAvailable: true, publishedTo: ['v2'], restorableNvxVersions: ['v2'] });
const overShopLimit = { modelAvailable: true, sourceAvailable: true, modelBytes: 80 * 1024 * 1024, downloadStatus: 'ready', productExportAvailable: false };
const vehicle = job('005', overShopLimit);
const jobs = [
  blocked,
  job('001', sourceOnly),
  job('003', { downloadStatus: 'pending' }),
  legacy,
  vehicle,
  job('006', { status: 'UNCERTAIN' }),
  job('007', { status: 'IN_PROGRESS', progress: 50 }),
  job('008', { ...overShopLimit, assetKind: 'part' }),
];
const checks = [];
const classifications = [];
const apiRequests = [];
const recovery = Promise.withResolvers();
const vite = await createServer({
  ...viteConfig,
  root: fileURLToPath(new URL('../../frontend/', import.meta.url)),
  configFile: false, envFile: false,
  define: { 'import.meta.env.VITE_STORE_MODE': '"api"', 'import.meta.env.VITE_SHOP_API_URL': '"/api/shop"' },
  server: { ...viteConfig.server, host: '127.0.0.1', port: 5196, strictPort: false, proxy: {}, hmr: false },
});
let browser;
try {
  await vite.listen();
  const origin = new URL(vite.resolvedUrls.local[0]).origin;
  browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.addInitScript(() => sessionStorage.setItem('dth.ignition.seen.v1', '1'));
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin || url.pathname.endsWith('.glb')) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    const method = request.method();
    const json = data => route.fulfill({ json: data });
    apiRequests.push([method, url.pathname]);
    if (method === 'GET') {
      switch (url.pathname) {
        case `${api}/auth/me`: return json({ user: admin, csrf: 'fixture' });
        case `${api}/products`: return json({ data: catalog.products });
        case `${api}/vehicles`: return json({ data: catalog.vehicles });
        case `${api}/chat/events`: return route.fulfill({ status: 204 });
        case `${assets}/status`: return json({ data: { keyConfigured: true, inbox: 'Fixture inbox' } });
        case `${assets}/images`: return json({ data: [] });
        case `${assets}/jobs`: return json({ data: jobs });
      }
    }
    if (method === 'POST' && url.pathname === `${assets}/jobs/${blocked.id}/check`) {
      checks.push(request.postDataJSON());
      await recovery.promise;
      Object.assign(blocked, sourceOnly, { error: '' });
      return json({ data: blocked });
    }
    if (method === 'POST') {
      const record = [legacy, vehicle].find(item => url.pathname === `${assets}/jobs/${item.id}/classification`);
      if (record) {
        const { kind, confirmed } = request.postDataJSON();
        classifications.push({ id: record.id, kind, confirmed });
        Object.assign(record, { assetKind: kind, restorableNvxVersions: [] });
        return json({ data: record });
      }
    }
    return route.fulfill({ status: 404, json: { message: 'Unrecognized fixture request.' } });
  });

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.name));
  await page.goto(`${origin}/admin/ai-assets`);
  await page.getByRole('heading', { name: 'AI Asset Studio.' }).waitFor();
  const card = id => page.locator('.dth-ai-job').filter({ hasText: `${id}.png` });
  const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
  const hasNoPreviewActions = async scope => {
    assert.equal(await button(scope, /Preview GLB|Publish to Build|Create Shop Product/).count(), 0);
    assert.equal(await scope.locator('canvas').count(), 0);
  };

  await card('001').getByText('Generation succeeded', { exact: true }).waitFor();
  await card('001').getByText('Source GLB saved. Preview unavailable.', { exact: true }).waitFor();
  await card('001').getByText(/128\.35 MiB/).waitFor();
  await hasNoPreviewActions(card('001'));
  assert.equal(await button(card('001'), 'Retry download').count(), 0);
  await card('002').getByText('Download blocked. Preview unavailable.', { exact: true }).waitFor();
  await hasNoPreviewActions(card('002'));
  await card('003').getByText('Download pending', { exact: true }).waitFor();
  assert.ok(await button(card('003'), 'Retry download').isVisible());
  assert.ok(await button(card('004'), 'Preview GLB 360°').isVisible());
  for (const id of ['004', '005']) {
    await card(id).getByText('Unclassified', { exact: true }).waitFor();
    assert.equal(await button(card(id), /Publish to Build|Create Shop Product/).count(), 0);
    assert.equal(await card(id).getByRole('combobox', { name: 'Asset type' }).inputValue(), '');
    assert.ok(await button(card(id), 'Confirm asset type').isDisabled());
  }
  const legacyTarget = card('004').getByRole('combobox', { name: 'Previous NVX version' });
  assert.deepEqual(await legacyTarget.locator('option').evaluateAll(options => options.map(option => option.value)), ['', 'v2']);
  assert.ok(await button(card('004'), 'Restore previous NVX model').isDisabled());
  if (screenshots) {
    await mkdir(screenshots, { recursive: true });
    await card('004').screenshot({ path: join(screenshots, 'asset-unclassified.png'), animations: 'disabled' });
  }
  await legacyTarget.selectOption('v2');
  page.once('dialog', dialog => {
    assert.match(dialog.message(), /Restore the previous model.+Yamaha NVX V2/);
    return dialog.dismiss();
  });
  await button(card('004'), 'Restore previous NVX model').click();
  assert.equal(await button(card('006'), /Retry download|Check now/).count(), 0);
  assert.equal(await button(card('006'), 'Confirm asset type').count(), 0);
  assert.ok(await button(card('007'), 'Check now').isVisible());
  assert.deepEqual(checks, []);
  assert.deepEqual(classifications, []);

  await button(card('002'), 'Retry download').press('Enter');
  await card('002').getByText('Downloading existing result…', { exact: true }).waitFor();
  assert.ok(await button(card('002'), 'Retrying download…').isDisabled());
  recovery.resolve();
  await card('002').getByText('Source GLB saved. Preview unavailable.', { exact: true }).waitFor();
  await hasNoPreviewActions(card('002'));
  assert.equal(await button(card('002'), 'Retry download').count(), 0);
  assert.deepEqual(checks, [{}]);

  await card('004').getByRole('combobox', { name: 'Asset type' }).selectOption('part');
  assert.deepEqual(classifications, []);
  await button(card('004'), 'Confirm asset type').press('Enter');
  await card('004').locator('.dth-ai-asset-kind').getByText('Part asset', { exact: true }).waitFor();
  assert.ok(await button(card('004'), 'Create Shop Product').isVisible());
  assert.equal(await button(card('004'), /Publish to Build|Restore previous NVX model/).count(), 0);
  assert.ok(await page.getByRole('button', { name: 'Restore original NVX' }).isVisible());
  assert.equal(await button(card('008'), /Publish to Build|Create Shop Product/).count(), 0);
  assert.ok(await button(card('008'), 'Prepare for Shop').isVisible());

  await card('005').getByRole('combobox', { name: 'Asset type' }).selectOption('vehicle');
  await button(card('005'), 'Confirm asset type').click();
  await card('005').locator('.dth-ai-asset-kind').getByText('Complete vehicle', { exact: true }).waitFor();
  assert.equal(await button(card('005'), 'Create Shop Product').count(), 0);
  const publish = button(card('005'), 'Publish to Build');
  const version = card('005').getByRole('combobox', { name: 'NVX version' });
  assert.equal(await version.inputValue(), '');
  assert.ok(await publish.isDisabled());
  await version.selectOption('v3');
  page.once('dialog', dialog => {
    assert.match(dialog.message(), /Publish the complete vehicle.+Yamaha NVX V3/);
    return dialog.dismiss();
  });
  await publish.click();
  assert.deepEqual(classifications, [
    { id: legacy.id, kind: 'part', confirmed: true },
    { id: vehicle.id, kind: 'vehicle', confirmed: true },
  ]);
  assert.deepEqual(apiRequests.filter(([method]) => method !== 'GET'), [
    ['POST', `${assets}/jobs/${blocked.id}/check`],
    ['POST', `${assets}/jobs/${legacy.id}/classification`],
    ['POST', `${assets}/jobs/${vehicle.id}/classification`],
  ]);
  assert.ok(apiRequests.every(([, pathname]) => !/\/(model|publish|export-product)$/.test(pathname)));
  assert.deepEqual(errors, []);

  if (screenshots) {
    await card('004').screenshot({ path: join(screenshots, 'asset-part.png'), animations: 'disabled' });
    await card('005').screenshot({ path: join(screenshots, 'asset-vehicle.png'), animations: 'disabled' });
    await card('002').scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(screenshots, 'asset-source-desktop.png'), animations: 'disabled' });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await card('002').scrollIntoViewIfNeeded();
  assert.ok(await card('002').getByText('Source GLB saved. Preview unavailable.', { exact: true }).isVisible());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  if (screenshots) await page.screenshot({ path: join(screenshots, 'asset-source-mobile.png'), animations: 'disabled' });
  console.log('AI Asset Studio download, keyboard retry and explicit part/vehicle publication gates passed on desktop and mobile.');
} finally {
  recovery.resolve();
  try { await browser?.close(); } finally { await vite.close(); }
}
