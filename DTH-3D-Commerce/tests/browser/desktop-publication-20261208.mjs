/** Current main-app publication acceptance; all mutable files/catalog records are isolated.
 * Uses an explicitly synthetic completed job around exact existing GLB bytes, not recovered job metadata.
 * Publication ACL below is fixture transport; real app session/CSRF ownership is tested separately.
 */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { AIAssetService } from '../../backend/commerce/ai-assets/aiAssets.service.mjs';
import { installAiAssets } from '../../backend/commerce/ai-assets/aiAssets.routes.mjs';
import { installAiProductFiles } from '../../backend/commerce/ai-assets/aiProducts.export.mjs';
import { installAdmin } from '../../backend/commerce/admin/routes.mjs';
import { Product, Vehicle } from '../../backend/commerce/models.mjs';
import { DEFAULT_EXPERIENCE } from '../../shared/experience.mjs';
import { buildNVXDemoCatalog } from '../../shared/nvx.mjs';
import { isolatedAiShopCatalog } from './ai-shop-catalog-fixture.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const out = path.join(root, 'artifacts/desktop-functional-20261208/publication');
const origin = 'http://127.0.0.1:5173', api = '/api/shop';
const require = createRequire(import.meta.url);
const runtime = path.join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const { chromium } = require(existsSync(path.join(runtime, 'playwright')) ? path.join(runtime, 'playwright') : 'playwright');
const sharp = require(existsSync(path.join(runtime, 'sharp')) ? path.join(runtime, 'sharp') : 'sharp');
const source = path.join(root, 'frontend/public/models/ai-products/757e9e8c-96bb-4f0e-b2bd-6e87956cb80c.glb');
const poster = path.join(root, 'frontend/public/previews/ai-products/757e9e8c-96bb-4f0e-b2bd-6e87956cb80c.webp');
const productId = 'desktop-publication-20261208';
const sourceExpected = '1aae680e42f7fac46e806148671cca21bee46546ea7201c9dcffb62a19171eb5';
const cookieName = 'dth-publication-fixture', csrf = 'isolated-csrf';
const fixtureAdmin = { id: 'desktop-publication-admin', email: 'publication-admin@example.test', role: 'admin' };
const report = { date: '2026-12-08', origin, pass: false, scope: 'Main React application; actual current export/Admin/product routes and validators; isolated synthetic job, private files and file-backed schema catalog; no Mongo/provider/public publication',
  fixtureAuth: true, viewport: { width: 1366, height: 768 }, checks: [], errors: [], writes: [], models: [], screenshots: [] };
let scratch, service, catalog, server, browser, context, page, video, providerRequests = 0;
const check = (name, value = true) => { report.checks.push({ name, value }); console.log('PASS ' + name); };
const hash = async file => { const digest = createHash('sha256'); for await (const chunk of createReadStream(file)) digest.update(chunk); return digest.digest('hex'); };
const bytesHash = value => createHash('sha256').update(value).digest('hex');
const button = name => page.getByRole('button', { name, exact: typeof name === 'string' });
async function shot(name) {
  const file = path.join(out, name + '.png');
  await page.screenshot({ path: file, mask: [page.locator('input[type=password]')] });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 1, name + ' has horizontal overflow');
  report.screenshots.push({ name, file, overflow });
}
async function renderCanvas(canvas) {
  await canvas.waitFor({ timeout: 100_000 });
  await page.waitForTimeout(300);
  const png = await canvas.screenshot();
  const data = await sharp(png).resize(64, 64).removeAlpha().raw().toBuffer();
  let count = 0;
  for (let i = 0; i < data.length; i += 3) if (Math.abs(data[i] - data[0]) + Math.abs(data[i + 1] - data[1]) + Math.abs(data[i + 2] - data[2]) > 55) count++;
  assert.ok(count > 40, 'Real GLB contributes visible foreground pixels');
  return count;
}
try {
  await fs.mkdir(out, { recursive: true });
  const sourceStat = await fs.stat(source), sourceHash = await hash(source), posterHash = await hash(poster);
  assert.equal(sourceStat.size, 40_150_392); assert.equal(sourceHash, sourceExpected);
  report.source = { path: source, bytes: sourceStat.size, sha256: sourceHash, posterSha256: posterHash };
  scratch = await fs.mkdtemp(path.join(await fs.realpath(out), 'isolated-'));
  service = new AIAssetService({ inbox: path.join(scratch, 'inbox'), output: path.join(scratch, 'generated'), key: '', baseUrl: 'https://api.meshy.ai',
    fetchImpl: () => { providerRequests++; assert.fail('No provider request allowed.'); } });
  await service.ready(); service.close();
  const jobId = randomUUID();
  await fs.copyFile(source, path.join(service.output, jobId + '.glb'));
  await fs.copyFile(poster, path.join(service.inbox, 'reference.webp'));
  await service.scan();
  const photo = service.images.find(image => image.name === 'reference.webp'); assert.ok(photo);
  service.jobs.push({ id: jobId, status: 'SUCCEEDED', providerTaskId: null, localFilename: jobId + '.glb', modelBytes: sourceStat.size,
    progress: 100, error: '', images: [{ id: photo.id, name: photo.name }], publishedTo: [],
    assetClassification: { kind: 'part', confirmedAt: '2026-12-08T00:00:00.000Z' } });
  await service.save();
  const privateStateHash = await hash(service.statePath);
  await fs.mkdir(path.join(scratch, 'frontend'));
  const vehicles = buildNVXDemoCatalog(require('../../shared/catalog.json')).vehicles;
  catalog = await isolatedAiShopCatalog(path.join(scratch, 'catalog.json'), [], vehicles);
  const app = express(), router = express.Router(); app.use(express.json({ limit: '32kb' }));
  function role(req) { return req.get('Cookie')?.split(';').map(p => p.trim()).find(p => p.startsWith(cookieName + '='))?.slice(cookieName.length + 1); }
  const authenticated = (req, res, next) => ['admin', 'customer'].includes(role(req)) ? next() : res.sendStatus(401);
  const admin = (req, res, next) => role(req) === 'admin' ? next() : res.sendStatus(403);
  router.use((req, res, next) => {
    if (['GET', 'HEAD'].includes(req.method)) return next();
    const allowed = req.method === 'POST' && (req.path === `/admin/ai-assets/jobs/${jobId}/export-product` || req.path === '/admin/studio/products') || req.method === 'PUT' && req.path === '/admin/studio/products/' + productId;
    if (!allowed) return res.status(405).json({ message: 'Only isolated export/catalog review is allowed.' });
    if (req.get('Origin') !== origin || req.get('X-CSRF-Token') !== csrf) return res.sendStatus(403);
    report.writes.push({ method: req.method, path: req.path }); next();
  });
  router.get('/auth/me', (req, res) => res.json({ user: role(req) === 'admin' ? fixtureAdmin : role(req) === 'customer' ? { ...fixtureAdmin, id: 'publication-customer', role: 'customer' } : null, csrf }));
  router.get('/products', async (_req, res) => res.json({ data: (await catalog.read()).filter(row => row.active).map(({ _id, aiAssetSource, ...row }) => row) }));
  router.get('/vehicles', (_req, res) => res.json({ data: vehicles }));
  router.get('/experience/home', (_req, res) => res.json({ data: { config: { ...DEFAULT_EXPERIENCE, productId }, version: 1 }, source: 'isolated' }));
  router.get('/chat/events', (_req, res) => res.sendStatus(204));
  const gates = { authenticated, admin, writeLimit: (_req, _res, next) => next(), productAssetRoot: scratch, Product };
  installAiAssets(router, gates, service); installAdmin(router, { ...gates, Vehicle, aiAssetService: service });
  app.use(api, router); installAiProductFiles(app, path.join(scratch, 'frontend/public'));
  app.use((error, _req, res, _next) => res.status(error.status || 500).json({ message: error.message }));
  server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  report.ownedPort = server.address().port;
  const target = 'http://127.0.0.1:' + report.ownedPort;
  const request = (url, body, roleName = 'admin', method = 'POST') => fetch(target + api + url, { method: body ? method : 'GET', headers: { Origin: origin, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json', ...(roleName && { Cookie: cookieName + '=' + roleName }) }, ...(body && { body: JSON.stringify(body) }), redirect: 'error', signal: AbortSignal.timeout(30000) });
  const endpoint = `/admin/ai-assets/jobs/${jobId}/export-product`;
  assert.equal((await request(endpoint, { confirmed: true, posterImageId: photo.id, reviewedModelSha256: sourceHash }, 'customer')).status, 403);
  assert.equal((await request(endpoint, { confirmed: true, posterImageId: photo.id, reviewedModelSha256: 'f'.repeat(64) })).status, 409);
  check('Customer export and wrong reviewed hash denied');
  browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  context = await browser.newContext({ viewport: report.viewport, reducedMotion: 'reduce', serviceWorkers: 'block', recordVideo: { dir: out, size: report.viewport } });
  await context.addCookies([{ name: cookieName, value: 'admin', url: origin, httpOnly: true, sameSite: 'Lax' }]);
  await context.addInitScript(() => { sessionStorage.setItem('dth.ignition.seen.v1', '1'); });
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin) return route.abort();
    const isolated = url.pathname.startsWith('/api/') || url.pathname.startsWith('/models/ai-products/' + jobId) || url.pathname.startsWith('/previews/ai-products/' + jobId);
    if (!isolated) return route.continue();
    const response = await route.fetch({ url: target + url.pathname + url.search, headers: { ...req.headers(), origin }, maxRedirects: 0, timeout: 60000 });
    if (url.pathname.endsWith('.glb') || url.pathname.endsWith('/model')) report.models.push({ path: url.pathname, status: response.status() });
    return route.fulfill({ response });
  });
  page = await context.newPage(); video = page.video(); page.setDefaultTimeout(30000);
  page.on('pageerror', e => report.errors.push(e.message)); page.on('dialog', d => d.accept());
  await page.goto(origin + '/admin/ai-assets'); await page.getByRole('heading', { name: 'AI Asset Studio.' }).waitFor();
  const card = page.locator('.dth-ai-job').filter({ hasText: '#' + jobId.slice(0, 8) });
  assert.equal(await card.locator('canvas').count(), 0);
  await card.getByRole('button', { name: 'Preview GLB 360°', exact: true }).click();
  await card.locator('[data-preview-state="ready"]').waitFor({ timeout: 100000 });
  check('Opt-in private Admin preview renders original GLB', await renderCanvas(card.locator('canvas')));
  await card.getByRole('combobox', { name: /Product preview image/ }).selectOption({ label: 'reference.webp' });
  await card.getByRole('button', { name: 'Open product draft', exact: true }).click();
  await page.getByRole('heading', { name: 'New product', exact: true }).waitFor();
  const modelUrl = await page.getByLabel('3D model URL').inputValue(), imageUrl = await page.getByLabel('Preview image URL').inputValue();
  assert.equal(modelUrl, `/models/ai-products/${jobId}.glb`); assert.equal(imageUrl, `/previews/ai-products/${jobId}.webp`);
  assert.equal(await page.getByLabel('Visible in shop').isChecked(), false);
  const save = button(/^Save product/), reviewed = page.getByRole('checkbox', { name: /^I reviewed the product details/ });
  assert.ok(await save.isDisabled());
  await page.getByLabel('Product ID', { exact: true }).fill(productId);
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Publication verification part');
  await page.getByLabel('Finish / Colour name', { exact: true }).fill('Verified existing GLB');
  await page.locator('textarea[name=description]').fill('Isolated desktop publication test. No real catalog mutation.');
  await page.getByRole('combobox', { name: /^Category/ }).selectOption('suspension');
  await page.getByLabel('Price (VND)', { exact: true }).fill('1500000');
  await page.getByRole('group', { name: 'Vehicle compatibility' }).getByRole('checkbox').first().check();
  await reviewed.check(); await shot('01-reviewed-hidden-draft');
  const createdResponse = page.waitForResponse(r => new URL(r.url()).pathname === api + '/admin/studio/products' && r.request().method() === 'POST');
  await save.click(); const created = await createdResponse; assert.equal(created.status(), 201, await created.text());
  const product = (await created.json()).data;
  assert.equal(product.active, false); assert.equal(product.modelUrl, modelUrl); assert.equal(product.imageUrl, imageUrl);
  assert.deepEqual(product.aiAssetSource, { jobId, sourceSha256: sourceHash, modelSha256: sourceHash, candidateRevision: null });
  assert.equal((await (await request('/products', null)).json()).data.length, 0);
  check('Actual Admin product save is hidden and exact proof-linked', { id: product.id, aiAssetSource: product.aiAssetSource });
  await page.waitForURL(origin + '/admin/products/' + productId);
  await page.getByLabel('Visible in shop').check();
  const publishedResponse = page.waitForResponse(r => new URL(r.url()).pathname === api + '/admin/studio/products/' + productId && r.request().method() === 'PUT');
  await button(/^Save product/).click(); const published = await publishedResponse; assert.equal(published.status(), 200, await published.text());
  await page.getByRole('link', { name: /^View product/ }).waitFor(); await shot('02-visible-after-explicit-review');
  const visible = (await (await request('/products', null)).json()).data[0];
  assert.equal(visible.id, productId); assert.equal(visible.active, true); assert.equal(visible.modelUrl, modelUrl); assert.equal(visible.imageUrl, imageUrl);
  const exported = await fetch(target + modelUrl); assert.equal(exported.status, 200); const modelBytes = Buffer.from(await exported.arrayBuffer());
  assert.equal(modelBytes.length, sourceStat.size); assert.equal(bytesHash(modelBytes), sourceHash);
  assert.equal((await fetch(target + imageUrl)).status, 200);
  check('Explicit visibility publishes only isolated record; public GLB bytes and image load', { modelUrl, imageUrl, bytes: modelBytes.length, sha256: sourceHash });
  const linkedResponse = await request(`/admin/ai-assets/jobs/${jobId}/export-product`, { confirmed: true, posterImageId: photo.id, reviewedModelSha256: sourceHash });
  assert.deepEqual(await linkedResponse.json(), { data: { existingProductId: productId } });
  assert.equal((await catalog.read()).length, 1); check('Reopen linked product without duplication');
  await page.goto(origin + '/products/' + visible.slug);
  await page.getByRole('heading', { name: visible.name, exact: true }).waitFor();
  await button('3D view').click();
  const productCanvas = page.locator('[data-product-media][data-media-state="ready"] canvas');
  check('Published exact GLB renders in main Product Detail', await renderCanvas(productCanvas));
  await shot('03-published-product-detail');
  await page.goto(origin + '/');
  const skip = button('Skip intro'); if (await skip.count()) await skip.click();
  // The real statement intro deliberately starts black and does not mount its
  // scene until reached. Use native scroll, not a timeline/state seek.
  const studioSkip = button('Skip to Studio'); await studioSkip.waitFor({ state: 'attached' });
  await studioSkip.focus(); await studioSkip.press('Enter');
  const panel = page.locator('[data-carousel-panel]'); await panel.waitFor({ state: 'attached' });
  await panel.scrollIntoViewIfNeeded();
  const view = page.locator(`[data-carousel-action="view-product"][data-product-id="${productId}"]`); await view.waitFor({ timeout: 60000 });
  check('Studio active product identity is exact', { href: await view.getAttribute('href'), id: await view.getAttribute('data-product-id') });
  const studioCanvas = page.locator(`.s25-stage-canvas[data-phase="ready"][data-display-product="${productId}"] canvas`);
  check('Published GLB renders in Studio', await renderCanvas(studioCanvas));
  await shot('04-published-studio');
  assert.equal(await hash(service.statePath), privateStateHash, 'Export must not rewrite job history/credits/state');
  assert.deepEqual(service.manifest(), {}, 'Part publication never changes NVX Build pointers');
  assert.equal(await hash(source), sourceHash); assert.equal(await hash(poster), posterHash); assert.equal(providerRequests, 0);
  assert.deepEqual(report.errors, []); report.product = visible; check('Original source/poster/state unchanged, no NVX publish or provider call');
  report.pass = true;
} catch (error) {
  report.failure = error.stack || String(error);
  if (page) await page.screenshot({ path: path.join(out, 'failure.png') }).catch(() => {});
  throw error;
} finally {
  await context?.close().catch(() => {});
  if (video) await video.saveAs(path.join(out, 'publication-main-app.webm')).catch(() => {});
  await browser?.close().catch(() => {});
  service?.close();
  if (server?.listening) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  catalog?.restore();
  report.providerRequests = providerRequests; report.cleanup = { apiClosed: !server?.listening, sourceOriginal: source, scratchRemoved: false };
  if (scratch) {
    const actual = await fs.realpath(scratch); assert.equal(path.dirname(actual), await fs.realpath(out)); assert.ok(path.basename(actual).startsWith('isolated-'));
    await fs.rm(actual, { recursive: true, force: true, maxRetries: 4 }); report.cleanup.scratchRemoved = true;
  }
  await fs.writeFile(path.join(out, 'acceptance.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ pass: report.pass, checks: report.checks.length, providerRequests, cleanup: report.cleanup }));
}
