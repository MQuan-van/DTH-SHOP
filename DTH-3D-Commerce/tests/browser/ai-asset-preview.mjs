/** Isolated Admin preview acceptance through the actual AI Asset Studio routes and exact GLB copies. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, mkdtemp, realpath, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import sharp from 'sharp';
import { createServer } from 'vite';
import viteConfig from '../../frontend/vite.config.mjs';
import { installAiAssets } from '../../backend/commerce/ai-assets/aiAssets.routes.mjs';
import { installAiProductFiles } from '../../backend/commerce/ai-assets/aiProducts.export.mjs';
import { AIAssetService } from '../../backend/commerce/ai-assets/aiAssets.service.mjs';
import { installAdmin } from '../../backend/commerce/admin/routes.mjs';
import { Product, Vehicle } from '../../backend/commerce/models.mjs';
import { buildNVXDemoCatalog } from '../../shared/nvx.mjs';
import { DEFAULT_EXPERIENCE } from '../../shared/experience.mjs';
import { isolatedAiShopCatalog } from './ai-shop-catalog-fixture.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
const assetDir = process.env.DTH_AI_PREVIEW_ORIGINALS;
assert.ok(assetDir && isAbsolute(assetDir), 'Set DTH_AI_PREVIEW_ORIGINALS to the absolute directory containing the two original job GLBs.');
const screenshots = process.env.DTH_AI_PREVIEW_SCREENSHOTS;
if (screenshots) assert.ok(isAbsolute(screenshots), 'Set DTH_AI_PREVIEW_SCREENSHOTS to an absolute path.');
const candidatePath = process.env.DTH_WEB_CANDIDATE;
const shopPrepare = process.env.DTH_AI_SHOP_PREPARE === '1';
assert.ok(!shopPrepare || !candidatePath && !process.env.DTH_WEB_LOSSLESS_CONTROL, 'Shop preparation tests generate their own candidate.');
if (candidatePath) assert.ok(isAbsolute(candidatePath), 'Set DTH_WEB_CANDIDATE to the absolute path of the private GLB.');
const losslessPath = process.env.DTH_WEB_LOSSLESS_CONTROL;
if (losslessPath) assert.ok(isAbsolute(losslessPath), 'Set DTH_WEB_LOSSLESS_CONTROL to the absolute path of the Meshopt control.');
async function sha256(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

const cases = [
  { id: '0b6100fa-d2cb-4a1b-b002-362ec1810427', bytes: 134_582_844, name: 'Recovered GLB fixture',
    sha256: '6c2347b1704a18ff279c45025a71f75797656dddcbb4d77b7d0649baddc750e9' },
  { id: '757e9e8c-96bb-4f0e-b2bd-6e87956cb80c', bytes: 40_150_392, name: 'Existing GLB fixture',
    sha256: '1aae680e42f7fac46e806148671cca21bee46546ea7201c9dcffb62a19171eb5' },
];
if (shopPrepare) cases[0] = {
  id: '00647add-a4dd-464f-9f07-4b5f1762ca66', bytes: 114_943_408, name: 'New tire fixture',
  sha256: '808bebfe9ee7fd3b5ec86f07b00c3a239d394ecbd2fb5a052d2d119a18aff581',
};
const catalog = buildNVXDemoCatalog(require('../../shared/catalog.json'));
const candidate = candidatePath ? {
  id: 'df6e7105-d779-4b2d-80c8-2150bfdb6ea2', bytes: (await stat(candidatePath)).size,
  sha256: await sha256(candidatePath), name: 'Tire web candidate fixture', path: candidatePath,
} : null;
if (candidate) cases.push(candidate);
const lossless = losslessPath ? {
  id: '2cef2362-fa7b-4bfc-94a6-5833b6aac761', bytes: (await stat(losslessPath)).size,
  sha256: await sha256(losslessPath), name: 'Tire Meshopt control fixture', path: losslessPath,
} : null;
if (lossless) cases.push(lossless);
const candidateUrl = '/models/ai-products/step25-0b-tire-review.glb';
const legacyUrl = `/models/ai-products/${cases[1].id}.glb`;
const testProduct = { ...catalog.products[0], id: 'review-tire', slug: 'review-tire', name: 'Tire Web Review',
  category: 'tires', finish: 'Candidate', demoOnly: false,
  active: true, vehicleIds: [], variantGroup: 'tire-web-review', modelUrl: candidateUrl,
  imageUrl: `/previews/ai-products/${cases[1].id}.webp`,
};
const legacyProduct = { ...testProduct, id: 'review-reference', slug: 'review-reference',
  name: 'Reference Product', finish: 'Reference', category: 'suspension', modelUrl: legacyUrl };
const admin = { id: 'isolated-asset-preview', email: 'asset-preview@example.test', role: 'admin' };
const api = '/api/shop';
const assets = '/admin/ai-assets';
const modelPath = id => `${api}${assets}/jobs/${id}/model`;
const sessionCookie = 'dth-preview-fixture-session';
const parent = await realpath(tmpdir());
const scratch = await mkdtemp(join(parent, 'dth-ai-preview-browser-'));
const output = join(scratch, 'generated');
let service, apiServer, vite, browser, isolatedCatalog;

const previewButton = (scope, name) => scope.getByRole('button', { name, exact: true });
const jobCard = (page, item) => page.locator('.dth-ai-job').filter({ hasText: '#' + item.id.slice(0, 8) });
const foregroundThreshold = 0.01;

async function sampleCanvas(canvas, background) {
  const png = await canvas.screenshot({ animations: 'disabled', timeout: 60_000 });
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [r, g, b] = background ?? data;
  let foreground = 0;
  for (let i = 0; i < data.length; i += 3) {
    if (Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) > 35) foreground++;
  }
  return { png, data, width: info.width, height: info.height, background: [r, g, b],
    foreground: foreground / (info.width * info.height) };
}

function changedPixels(a, b) {
  assert.equal(a.data.length, b.data.length, 'Canvas dimensions stayed stable during interaction.');
  let changed = 0;
  for (let i = 0; i < a.data.length; i += 3) {
    if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) > 35) changed++;
  }
  return changed / (a.width * a.height);
}

try {
  await mkdir(output);
  for (const item of cases) {
    const basename = `${item.id}.glb`;
    const source = item.path || join(assetDir, basename);
    assert.equal((await stat(source)).size, item.bytes, `Wrong file size for ${item.id}.`);
    const copy = join(output, basename);
    await copyFile(source, copy);
    assert.equal(await sha256(copy), item.sha256, `Wrong GLB checksum for ${item.id}.`);
  }
  const stateDir = join(output, '.dth-ai-studio');
  await mkdir(stateDir);
  const jobs = cases.map((item, index) => ({
    id: item.id, status: 'SUCCEEDED', providerType: 'image-to-3d', providerTaskId: null,
    localFilename: `${item.id}.glb`, ...(index === 0 ? { modelBytes: item.bytes } : {}),
    downloadErrorCode: null,
    createdAt: new Date(1_700_000_000_000 + (shopPrepare ? -index : index)).toISOString(), progress: 100, error: '',
    images: [{ id: 'fixture', name: item.name }], publishedTo: [],
    assetClassification: index === 1 || item === candidate || shopPrepare
      ? { kind: 'part', confirmedAt: '2026-11-16T00:00:00.000Z' } : undefined,
  }));
  await writeFile(join(stateDir, 'state.json'), JSON.stringify({ version: 1, jobs, published: {} }), { flag: 'wx' });

  // Provider and MongoDB are never used; all writes are confined to scratch.
  const createAssetService = () => new AIAssetService({ inbox: join(scratch, 'inbox'), output, key: '', baseUrl: 'https://api.meshy.ai',
    fetchImpl: () => assert.fail('No provider requests are expected in the Admin preview fixture.') });
  service = createAssetService();
  const requests = [];
  const actions = [];
  let failNextSmallPreview = false;
  async function startApi(assetService, port = 0) {
    await assetService.ready();
    assetService.close(); // Explicit browser actions remain available, without polling workers.
    const app = express();
    const router = express.Router();
    const adminProducts = '/admin/studio/products';
    router.use((req, res, next) => {
      if (!['GET', 'HEAD'].includes(req.method)) {
        const assetAction = req.method === 'POST'
          && /^\/admin\/ai-assets\/jobs\/[a-f0-9-]{36}\/(?:shop-candidate|export-product)$/.test(req.path);
        const catalogAction = req.method === 'POST' && req.path === adminProducts
          || req.method === 'PUT' && [`${adminProducts}/fixture-shop-tire`, `${adminProducts}/fixture-shop-reference`].includes(req.path);
        if (!shopPrepare || !(assetAction || catalogAction)) return res.sendStatus(405);
        actions.push(req.path);
      }
      if (req.path.endsWith('/model')) requests.push({ method: req.method, path: req.path });
      return next();
    });
    router.use(express.json());
    router.get('/auth/me', (_req, res) => res.json({ user: admin, csrf: 'fixture' }));
  router.get('/products', async (_req, res) => res.json({ data: isolatedCatalog
      ? (await isolatedCatalog.read()).filter(item => item.active)
          .map(({ aiAssetSource, _id, ...publicProduct }) => publicProduct)
      : candidate ? [testProduct, legacyProduct] : catalog.products }));
    router.get('/vehicles', (_req, res) => res.json({ data: catalog.vehicles }));
    router.get('/experience/home', (_req, res) => res.json({ data: { config: { ...DEFAULT_EXPERIENCE, productId: testProduct.id }, version: 1 }, source: 'fixture' }));
    router.get('/chat/events', (_req, res) => res.sendStatus(204));
    const session = (req, res, next) => {
      const cookie = req.get('Cookie')?.split(';').map(pair => pair.trim()).find(pair => pair.startsWith(`${sessionCookie}=`));
      const role = cookie?.slice(sessionCookie.length + 1);
      if (!['customer', 'admin'].includes(role)) return res.sendStatus(401);
      req.fixtureRole = role;
      return next();
    };
    const adminOnly = (req, res, next) => req.fixtureRole === 'admin' ? next() : res.sendStatus(403);
    router.get(`${assets}/jobs/${cases[1].id}/model`, session, adminOnly, (_req, res, next) => {
      if (!failNextSmallPreview) return next();
      failNextSmallPreview = false;
      return res.set('Cache-Control', 'private, no-store').status(503).json({ message: 'Fixture temporary outage.' });
    });
    const gates = { authenticated: session, admin: adminOnly, writeLimit: (_req, _res, next) => next(), productAssetRoot: scratch };
    installAiAssets(router, { ...gates, ...(isolatedCatalog && { Product }) }, assetService);
    if (isolatedCatalog) {
      installAdmin(router, { ...gates, Product, Vehicle, aiAssetService: assetService });
      installAiProductFiles(app, join(scratch, 'frontend', 'public'));
    }
    router.use((error, _req, res, _next) => {
      res.status(error.status || 500).json({ message: error.message });
    });
    app.use(api, router);
    if (candidate) app.get(candidateUrl, (_req, res) => assetService.streamFile(
      join(output, `${candidate.id}.glb`), res, 'model/gltf-binary', { privateAsset: true, bytes: candidate.bytes }));
    const server = app.listen(port, '127.0.0.1');
    await once(server, 'listening');
    return server;
  }
  if (shopPrepare) {
    await service.ready();
    service.close();
    await mkdir(join(scratch, 'frontend'));
    const [, small] = cases;
    const photoPath = process.env.DTH_AI_SHOP_TIRE_PHOTO;
    const smallReference = fileURLToPath(new URL(`../../frontend/public/previews/ai-products/${small.id}.webp`, import.meta.url));
    await copyFile(smallReference, join(service.inbox, 'reference-poster.webp'));
    if (photoPath) {
      assert.ok(isAbsolute(photoPath));
      await sharp(photoPath).resize({ width: 900, withoutEnlargement: true }).webp()
        .toFile(join(service.inbox, 'tire-poster.webp'));
    }
    await service.scan();
    // Match the known small reference; exercise explicit poster selection for the
    // tire fixture because recovery did not establish that job's image metadata.
    const photo = service.images.find(image => image.name === 'reference-poster.webp');
    assert.ok(photo);
    service.getJob(small.id).images = [{ id: photo.id, name: photo.name }];
    await service.save();
    isolatedCatalog = await isolatedAiShopCatalog(join(scratch, 'catalog.json'), [], catalog.vehicles);
  }
  apiServer = await startApi(service);
  const bindPort = apiServer.address().port;
  const target = `http://127.0.0.1:${bindPort}`;
  const denied = await Promise.all([
    fetch(target + modelPath(cases[0].id)),
    fetch(target + modelPath(cases[0].id), { headers: { Cookie: `${sessionCookie}=customer` } }),
  ]);
  assert.deepEqual(denied.map(response => response.status), [401, 403]);
  await Promise.all(denied.map(response => response.arrayBuffer()));
  requests.length = 0;

  vite = await createServer({
    ...viteConfig,
    root: fileURLToPath(new URL('../../frontend/', import.meta.url)),
    configFile: false, envFile: false,
    cacheDir: join(scratch, 'vite-cache'),
    define: { 'import.meta.env.VITE_STORE_MODE': '"api"', 'import.meta.env.VITE_SHOP_API_URL': '"/api/shop"' },
    server: { ...viteConfig.server, host: '127.0.0.1', port: 5197, strictPort: false, watch: null,
      proxy: { [api]: { target }, ...(candidate && { [candidateUrl]: { target } }),
        ...(shopPrepare && { '/models/ai-products/': { target }, '/previews/ai-products/': { target } }) }, hmr: false },
  });
  await vite.listen();
  const origin = new URL(vite.resolvedUrls.local[0]).origin;
  browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  await context.addCookies([{ name: sessionCookie, value: 'admin', url: origin, httpOnly: true, sameSite: 'Strict' }]);
  await context.addInitScript(userId => {
    sessionStorage.setItem('dth.ignition.seen.v1', '1');
    sessionStorage.setItem(`dth.story.visited.v1:api:${encodeURIComponent(userId)}`, '1');
  }, admin.id);
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const modelResponses = [];
  page.on('response', response => {
    if (new URL(response.url()).pathname.endsWith('/model')) {
      modelResponses.push({ path: new URL(response.url()).pathname, status: response.status(),
        length: response.headers()['content-length'] || null, cacheControl: response.headers()['cache-control'] || '' });
    }
  });
  await page.goto(`${origin}${assets}`);
  await page.getByRole('heading', { name: 'AI Asset Studio.' }).waitFor();
  assert.equal(await page.locator('.dth-ai-preview canvas').count(), 0, 'Review must remain opt-in.');
  await page.evaluate(() => {
    window.maxFixturePreviewCanvases = 0;
    const observer = new MutationObserver(() => {
      window.maxFixturePreviewCanvases = Math.max(window.maxFixturePreviewCanvases,
        document.querySelectorAll('.dth-ai-preview canvas').length);
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
  if (screenshots) await mkdir(screenshots, { recursive: true });
  const report = [];
  const comparableViews = new Map();

  for (const item of cases) {
    const card = jobCard(page, item);
    const canvas = card.locator('canvas');
    const preview = card.locator('.dth-ai-preview');
    const open = previewButton(card, 'Preview GLB 360°');
    const hide = previewButton(card, 'Hide preview');
    await open.waitFor();
    assert.equal(requests.filter(request => request.path === `${assets}/jobs/${item.id}/model`).length, 0);
    const isLarge = item.bytes > 128 * 1024 * 1024;
    assert.equal(await card.getByRole('button', { name: /Publish to Build/ }).count(), 0);
    const draftAction = previewButton(card, 'Open product draft');
    assert.ok(await draftAction.count() === 0 || await draftAction.isDisabled(),
      'A model must be reviewed before opening the draft.');

    async function awaitRendered() {
      const ready = preview.locator('[data-preview-state="ready"]');
      const error = preview.locator('[data-preview-state="error"]');
      await ready.or(error).first().waitFor({ state: 'attached', timeout: 150_000 });
      if (await error.count()) throw new Error(`Admin GLB ${item.id}: ${await error.innerText()}`);
      await canvas.scrollIntoViewIfNeeded();
      assert.equal(await page.locator('.dth-ai-preview canvas').count(), 1);
      const rendered = await sampleCanvas(canvas);
      assert.ok(rendered.foreground > foregroundThreshold, `GLB ${item.id} produced only the background.`);
      return rendered;
    }
    async function openAndWait() {
      await open.click();
      return awaitRendered();
    }

    const started = performance.now();
    const baseline = await openAndWait();
    const firstCanvasSnapshotMs = Math.round(performance.now() - started);
    const box = await canvas.boundingBox();
    assert.ok(box && box.width > 120 && box.height > 120);
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    // Zoom first, while there is no pending damping from a drag.
    await page.mouse.wheel(0, -680);
    await page.waitForTimeout(650);
    const zoomed = await sampleCanvas(canvas, baseline.background);
    const zoomDelta = changedPixels(baseline, zoomed);
    await page.mouse.wheel(0, 680);
    await page.waitForTimeout(650);
    const zoomedBack = await sampleCanvas(canvas, baseline.background);
    const zoomBackDelta = changedPixels(zoomed, zoomedBack);
    const returnDelta = changedPixels(baseline, zoomedBack);
    assert.ok(zoomDelta > 0.01 && zoomBackDelta > 0.01 && returnDelta < zoomDelta,
      `Opposite wheel inputs did not reverse the projection change (${item.id}, ${zoomDelta}, ${zoomBackDelta}, ${returnDelta}).`);

    await page.mouse.down();
    await page.mouse.move(x + 96, y - 24, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(650);
    const orbited = await sampleCanvas(canvas, baseline.background);
    const orbitDelta = changedPixels(zoomedBack, orbited);
    assert.ok(orbitDelta > 0.01, `Orbit geometry did not change (${item.id}, ${orbitDelta}).`);
    if (shopPrepare || candidate && (item === cases[0] || item === candidate)) comparableViews.set(item.id, { baseline, zoomed });
    if (screenshots) {
      const variant = shopPrepare && item === cases[0] ? 'tire-109-62-mib' :
        item === candidate ? 'tire-web-candidate' : item === lossless ? 'tire-meshopt-control'
        : isLarge ? 'large-128-35-mib' : 'existing-38-29-mib';
      await writeFile(join(screenshots, `${variant}-baseline.png`), baseline.png);
      await writeFile(join(screenshots, `${variant}-orbited.png`), orbited.png);
      await writeFile(join(screenshots, `${variant}-zoomed.png`), zoomed.png);
    }
    const firstCanvas = await canvas.elementHandle();
    assert.ok(firstCanvas);
    await hide.click();
    await canvas.waitFor({ state: 'detached' });
    assert.equal(await page.locator('.dth-ai-preview canvas').count(), 0);
    await openAndWait();
    assert.ok(await firstCanvas.evaluate(node => !node.isConnected), 'Closed renderer canvas is still attached.');
    await firstCanvas.dispose();
    await hide.click();
    await canvas.waitFor({ state: 'detached' });

    const found = modelResponses.filter(response => response.path === modelPath(item.id));
    assert.ok(found.some(response => response.status === 200 && Number(response.length) === item.bytes),
      `No actual Admin model response with the expected Content-Length for ${item.id}.`);
    assert.ok(found.every(response => /private/.test(response.cacheControl) && /no-store/.test(response.cacheControl)), 'Admin GLB response must stay private.');
    const record = { ...item, firstCanvasSnapshotMs, orbitDelta, zoomDelta, zoomBackDelta, returnDelta,
      rendering: 'visible pixels', activeCanvases: [0, 1, 0, 1, 0],
      canvas: { width: baseline.width, height: baseline.height, background: baseline.background,
        foreground: [baseline.foreground, orbited.foreground, zoomed.foreground] },
      responses: found, requests: requests.filter(record => record.path === `${assets}/jobs/${item.id}/model`) };
    report.push(record);
    console.log(`Admin preview passed for ${item.id} (${item.bytes} bytes), with orbit, zoom, and one-canvas reopen.`);
  }
  const smallCard = jobCard(page, cases[1]);
  const failed = smallCard.locator('[data-preview-state="error"]');
  failNextSmallPreview = true;
  const responseStart = modelResponses.length;
  await previewButton(smallCard, 'Preview GLB 360°').click();
  await failed.getByRole('alert').filter({ hasText: 'HTTP 503' }).waitFor();
  assert.equal(await page.locator('.dth-ai-preview canvas').count(), 0);
  await previewButton(failed, 'Retry preview').press('Enter');
  await smallCard.locator('[data-preview-state="ready"]').waitFor({ timeout: 100_000 });
  assert.equal(await page.locator('.dth-ai-preview canvas').count(), 1);
  const retryStatuses = modelResponses.slice(responseStart).map(response => response.status);
  assert.deepEqual(retryStatuses, [503, 200]);
  await previewButton(smallCard, 'Hide preview').click();
  await smallCard.locator('canvas').waitFor({ state: 'detached' });
  console.log('Admin preview HTTP 503 and keyboard Retry passed with one canvas.');
  assert.equal(await page.evaluate(() => window.maxFixturePreviewCanvases), 1);
  let preparationReview;
  if (shopPrepare) {
    const [large, small] = cases;
    const card = jobCard(page, large);
    const jobEndpoint = api + assets + '/jobs/' + large.id;
    const headers = { Cookie: sessionCookie + '=admin', 'Content-Type': 'application/json' };
    const post = (path, body, role = 'admin') => fetch(target + path, {
      method: 'POST', headers: { ...headers, Cookie: sessionCookie + '=' + role }, body: JSON.stringify(body),
      signal: AbortSignal.timeout(150_000),
    });
    assert.equal((await post(jobEndpoint + '/shop-candidate', { confirmed: true }, 'customer')).status, 403);
    assert.equal((await post(jobEndpoint + '/shop-candidate', { confirmed: false })).status, 400);
    assert.ok([409, 413].includes((await post(jobEndpoint + '/export-product', {
      confirmed: true, reviewedModelSha256: large.sha256,
    })).status));
    await card.getByRole('checkbox', { name: /Allow mesh simplification/i }).check();
    const pending = page.waitForResponse(response => new URL(response.url()).pathname === jobEndpoint + '/shop-candidate', { timeout: 145_000 });
    await previewButton(card, 'Prepare for Shop').press('Enter');
    assert.equal(await page.locator('.dth-ai-preview canvas').count(), 0);
    const result = await pending;
    assert.equal(result.status(), 200, await result.text());
    const { data: prepared } = await result.json();
    assert.equal(prepared.sourceSha256, large.sha256);
    assert.equal(prepared.sourceBytes, large.bytes);
    assert.equal(prepared.bytes, 51_421_644);
    assert.equal((await post(jobEndpoint + '/shop-candidate', { confirmed: true, allowSimplification: true }).then(response => response.json())).data.revision, prepared.revision);
    assert.equal((await post(jobEndpoint + '/export-product', { confirmed: true, candidateRevision: small.id,
      reviewedModelSha256: small.sha256 })).status, 409);
    const candidateUrl = jobEndpoint + '/shop-candidate/' + prepared.revision + '/model';
    for (const [role, expected] of [['', 401], ['customer', 403]]) {
      const response = await fetch(target + candidateUrl, { headers: role ? { Cookie: sessionCookie + '=' + role } : {} });
      assert.equal(response.status, expected);
      await response.body.cancel();
    }
    assert.ok(await card.getByText('109.62 MiB', { exact: true }).isVisible());
    assert.ok(await card.getByText('49.04 MiB', { exact: true }).isVisible());
    await previewButton(card, 'Preview Shop GLB').click();
    await card.locator('[data-preview-state="ready"]').waitFor({ timeout: 100_000 });
    assert.equal(await page.locator('.dth-ai-preview canvas').count(), 1);
    const canvas = card.locator('canvas');
    const optimizedFrame = await sampleCanvas(canvas);
    assert.ok(optimizedFrame.foreground > foregroundThreshold);
    const box = await canvas.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, -680);
    await page.waitForTimeout(650);
    const closeUp = await sampleCanvas(canvas, optimizedFrame.background);
    assert.ok(changedPixels(optimizedFrame, closeUp) > .01);
    const sourceFrame = comparableViews.get(large.id);
    const visualDelta = { overview: changedPixels(sourceFrame.baseline, optimizedFrame),
      closeUp: changedPixels(sourceFrame.zoomed, closeUp) };
    if (screenshots) {
      await writeFile(join(screenshots, 'shop-candidate.png'), optimizedFrame.png);
      await writeFile(join(screenshots, 'shop-candidate-close-up.png'), closeUp.png);
    }
    assert.equal(await page.evaluate(() => window.maxFixturePreviewCanvases), 1);
    async function reviewDraft(item, expectedSha, revision, productId, name) {
      const expectedId = item.id + (revision ? '-' + revision : '');
      const current = jobCard(page, item);
      const openDraft = previewButton(current, 'Open product draft');
      if (!revision) {
        await previewButton(current, 'Preview GLB 360°').click();
        await current.locator('[data-preview-state="ready"]').waitFor({ timeout: 100_000 });
      }
      const posterSelect = current.getByRole('combobox', { name: /Product preview image/i });
      if (await posterSelect.count() && !await posterSelect.inputValue()) {
        const label = revision && process.env.DTH_AI_SHOP_TIRE_PHOTO ? 'tire-poster.webp' : 'reference-poster.webp';
        await posterSelect.selectOption({ label });
      }
      if (screenshots && revision) {
        const enabledDraft = openDraft.and(current.locator('button:enabled'));
        try { await enabledDraft.waitFor({ timeout: 60_000 }); }
        catch (error) { throw new Error((await current.innerText()) + '\n' + error.message); }
        await enabledDraft.scrollIntoViewIfNeeded();
        await page.screenshot({ path: join(screenshots, '01-eligible-asset.png') });
      }
      const handleDialog = dialog => dialog.accept();
      page.on('dialog', handleDialog);
      try {
        await openDraft.click();
        await page.getByRole('heading', { name: 'New product', exact: true }).waitFor();
      } finally { page.off('dialog', handleDialog); }
      const modelUrl = await page.getByLabel('3D model URL').inputValue();
      const imageUrl = await page.getByLabel('Preview image URL').inputValue();
      assert.equal(modelUrl, '/models/ai-products/' + expectedId + '.glb');
      assert.equal(imageUrl, '/previews/ai-products/' + expectedId + '.webp');
      assert.equal(await page.getByLabel('Visible in shop').isChecked(), false);
      const category = page.getByRole('combobox', { name: /^Category/ });
      const price = page.getByLabel('Price (VND)', { exact: true });
      assert.equal(await category.inputValue(), '');
      assert.equal(await price.inputValue(), '');
      const save = page.getByRole('button', { name: /^Save product/ });
      assert.ok(await save.isDisabled());
      await page.getByLabel('Product ID', { exact: true }).fill(productId);
      await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
      await page.getByLabel('Finish / Colour name', { exact: true }).fill(revision ? 'Black' : 'Silver');
      await page.locator('textarea[name="description"]').fill('Product record in the isolated AI Asset → Shop test catalog.');
      await category.selectOption(revision ? 'tires' : 'suspension');
      await price.fill('1500000');
      const reviewed = page.getByRole('checkbox', { name: /^I reviewed the product details/ });
      await reviewed.check();
      assert.ok(await save.isDisabled(), 'Review cannot substitute for selecting fitment.');
      await page.getByRole('group', { name: 'Vehicle compatibility' }).getByRole('checkbox').first().check();
      await reviewed.check();
      assert.ok(await save.isEnabled());
      await price.fill('1600000');
      assert.equal(await reviewed.isChecked(), false);
      assert.ok(await save.isDisabled());
      // The existing product editor uses the same loader and budgets as Product Detail.
      await previewButton(page, 'Inspect 3D').click();
      const adminCanvas = page.locator('.dth-presentation-view21[data-ready="true"] canvas');
      await adminCanvas.waitFor({ timeout: 100_000 });
      assert.ok((await sampleCanvas(adminCanvas)).foreground > foregroundThreshold, 'The exported GLB must render in the actual product editor.');
      const file = join(scratch, 'frontend', 'public', 'models', 'ai-products', expectedId + '.glb');
      assert.equal(await sha256(file), expectedSha);
      await previewButton(page, 'Image').click();
      await waitForImage(imageUrl);
      if (screenshots && revision) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({ path: join(screenshots, '02-product-draft.png'), fullPage: true });
      }
      await reviewed.check();
      const posted = page.waitForResponse(resp => new URL(resp.url()).pathname === api + '/admin/studio/products' && resp.request().method() === 'POST');
      await save.click();
      const savedResponse = await posted;
      assert.equal(savedResponse.status(), 201, await savedResponse.text());
      const { data: savedProduct } = await savedResponse.json();
      assert.equal(savedProduct.active, false);
      assert.deepEqual(savedProduct.aiAssetSource, { jobId: item.id, candidateRevision: revision || null,
        sourceSha256: item.sha256, modelSha256: expectedSha });
      assert.equal(savedProduct.modelUrl, modelUrl);
      assert.equal(savedProduct.imageUrl, imageUrl);
      await page.waitForURL(origin + '/admin/products/' + productId);
      await page.getByText('Draft saved. This product is hidden from the shop.').waitFor();
      assert.equal(await page.getByRole('link', { name: /^View product/ }).count(), 0);
      assert.equal((await storefront()).some(row => row.id === productId), false);
      return savedProduct;
    }
    async function storefront() {
      const response = await fetch(target + api + '/products');
      assert.equal(response.status, 200);
      return (await response.json()).data;
    }
    async function waitForImage(expectedUrl) {
      await page.waitForFunction(url => Array.from(document.images).some(image => {
        return image.getAttribute('src') === url && image.complete && image.naturalWidth > 0;
      }), expectedUrl);
    }
    const tire = await reviewDraft(large, prepared.sha256, prepared.revision, 'fixture-shop-tire', 'Tire · test catalog');
    await page.goto(origin + assets);
    await reviewDraft(small, small.sha256, null, 'fixture-shop-reference', 'Reference part · test catalog');
    await page.goto(origin + assets);
    await jobCard(page, large).getByRole('link', { name: 'Open linked product', exact: true }).click();
    await page.waitForURL(origin + '/admin/products/' + tire.id);
    assert.equal((await isolatedCatalog.read()).filter(product => product.aiAssetSource?.jobId === large.id).length, 1);
    await page.getByLabel('Visible in shop').check();
    const updated = page.waitForResponse(resp => new URL(resp.url()).pathname === api + '/admin/studio/products/' + tire.id && resp.request().method() === 'PUT');
    await page.getByRole('button', { name: /^Save product/ }).click();
    const updatedResponse = await updated;
    assert.equal(updatedResponse.status(), 200, await updatedResponse.text());
    await page.getByRole('link', { name: /^View product/ }).waitFor();
    const visible = (await storefront()).find(product => product.id === tire.id);
    assert.ok(visible && visible.active && visible.modelUrl === tire.modelUrl && visible.imageUrl === tire.imageUrl);
    assert.deepEqual(service.manifest(), {});
    const saved = service.getJob(large.id).shopCandidate;
    assert.equal(saved.revision, prepared.revision);
    assert.equal(await sha256(join(output, large.id + '.glb')), large.sha256);
    apiServer.closeAllConnections();
    await new Promise((resolveClose, rejectClose) => apiServer.close(error => error ? rejectClose(error) : resolveClose()));
    service = createAssetService();
    apiServer = await startApi(service, bindPort);
    assert.equal(service.jobsList().find(job => job.id === large.id).shopCandidate.revision, saved.revision);
    assert.deepEqual(service.manifest(), {});
    assert.equal((await storefront()).find(product => product.id === tire.id).modelUrl, tire.modelUrl);
    await page.goto(origin + '/products/' + tire.slug);
    await page.getByRole('heading', { name: tire.name, exact: true }).waitFor();
    await waitForImage(tire.imageUrl);
    const readyMedia = page.locator('[data-product-media][data-media-state="ready"]');
    await page.getByRole('button', { name: '3D view', exact: true }).click();
    const shopCanvas = readyMedia.locator('canvas');
    await shopCanvas.waitFor({ timeout: 100_000 });
    const shopFrame = await sampleCanvas(shopCanvas);
    assert.ok(shopFrame.foreground > foregroundThreshold);
    await readyMedia.getByRole('group', { name: /^Product view\. Arrow keys rotate/ }).press('ArrowLeft');
    await page.waitForTimeout(650);
    assert.ok(changedPixels(shopFrame, await sampleCanvas(shopCanvas, shopFrame.background)) > .01);
    if (screenshots) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: join(screenshots, '03-shop-product.png'), fullPage: true });
    }
    const shopModel = await fetch(target + tire.modelUrl);
    assert.equal(shopModel.status, 200);
    assert.equal(Number(shopModel.headers.get('content-length')), prepared.bytes);
    assert.equal(createHash('sha256').update(Buffer.from(await shopModel.arrayBuffer())).digest('hex'), prepared.sha256);
    assert.ok(actions.every(path => path.endsWith('/shop-candidate') || path.endsWith('/export-product') || path.startsWith('/admin/studio/products')));
    preparationReview = { ...prepared, visualDelta, largeDraft: true, smallDraft: true, privatePreview: true,
      originalUnchanged: true, savedHidden: 2, visibleAfterExplicitEdit: 1, linkedWithoutDuplicate: true,
      apiRestart: true, catalog: 'isolated file with actual Admin routes and Mongoose schema', shopRender: true };
    console.log('Real tire prepared, rendered, saved hidden, shown explicitly, and rendered again by Shop after API restart. Real 38.29 MiB GLB saved hidden.');
  }
  assert.deepEqual(pageErrors, []);
  let webReview;
  if (candidate) {
    const sourceFrame = comparableViews.get(cases[0].id);
    const webFrame = comparableViews.get(candidate.id);
    const visualDelta = {
      overview: changedPixels(sourceFrame.baseline, webFrame.baseline),
      closeUp: changedPixels(sourceFrame.zoomed, webFrame.zoomed),
    };
    const studioStart = performance.now();
    await page.goto(`${origin}/`);
    const studio = page.locator('[data-studio="spatial25"][data-live="true"]');
    await studio.waitFor();
    await page.getByRole('heading', { name: testProduct.name, exact: true }).waitFor();
    await studio.locator('xpath=self::*[@data-phase="ready"]').waitFor({ timeout: 100_000 });
    const studioCanvas = studio.locator('canvas');
    assert.equal(await studioCanvas.count(), 1);
    if (screenshots) await studioCanvas.screenshot({ path: join(screenshots, 'tire-web-studio.png') });
    const studioMs = Math.round(performance.now() - studioStart);

    const viewer = page.locator('[data-product-media]');
    const oneFailure = route => route.fulfill({ status: 503, body: 'Isolated review failure' });
    await studio.getByRole('link', { name: 'View product', exact: true }).click();
    await page.getByRole('heading', { name: testProduct.name, exact: true }).waitFor();
    const candidateRequest = origin + candidateUrl;
    await page.route(candidateRequest, oneFailure);
    await page.reload(); // reset the Studio's in-memory asset cache before the outage
    await viewer.getByRole('button', { name: '3D view', exact: true }).click();
    const retry = viewer.getByRole('button', { name: 'Retry 3D' });
    await retry.waitFor();
    await page.unroute(candidateRequest, oneFailure);
    const productStart = performance.now();
    await retry.click();
    await page.locator('[data-product-media][data-media-state="ready"]').waitFor({ timeout: 100_000 });
    const productCanvas = viewer.locator('canvas');
    assert.equal(await productCanvas.count(), 1);
    if (screenshots) await productCanvas.screenshot({ path: join(screenshots, 'tire-web-product.png') });
    const productMs = Math.round(performance.now() - productStart);

    const fresh = await context.newPage(); // fresh app instance with no raw-model cache
    fresh.setDefaultTimeout(20_000);
    fresh.on('pageerror', error => pageErrors.push(error.message));
    const held = Promise.withResolvers(), release = Promise.withResolvers(), finished = Promise.withResolvers();
    await fresh.route(candidateRequest, async route => {
      held.resolve();
      await release.promise;
      try { await route.fulfill({ status: 503, body: 'Late review response' }); }
      catch { /* browser may have canceled the obsolete request */ }
      finally { finished.resolve(); }
    });
    try {
      await fresh.goto(`${origin}/products/${testProduct.slug}`);
      const freshViewer = fresh.locator('[data-product-media]');
      await freshViewer.getByRole('button', { name: '3D view', exact: true }).click();
      const cancelGuard = AbortSignal.timeout(20_000);
      await Promise.race([held.promise, new Promise((_, reject) => cancelGuard.addEventListener('abort', () => reject(cancelGuard.reason), { once: true }))]);
      await fresh.getByRole('navigation', { name: 'Choose product variant' }).locator(`a[href="/products/${legacyProduct.slug}"]`).click();
      await fresh.getByRole('heading', { name: legacyProduct.name, exact: true }).waitFor();
      await freshViewer.getByRole('button', { name: '3D view', exact: true }).click();
      await fresh.locator('[data-product-media][data-media-state="ready"]').waitFor({ timeout: 100_000 });
      release.resolve();
      await finished.promise;
      assert.equal(await freshViewer.locator('canvas').count(), 1);
      assert.equal(await freshViewer.getByRole('button', { name: 'Retry 3D' }).count(), 0);
    } finally {
      release.resolve();
      await fresh.close();
    }
    assert.deepEqual(pageErrors, []);
    webReview = { visualDelta, studioMs, productMs, studio: true, product: true, retry: true, staleProductLoad: true };
  }
  if (screenshots) await writeFile(join(screenshots, 'admin-preview-e2e.json'),
    JSON.stringify({ browser: browser.version(), session: 'isolated Admin fixture', unauthorized: [401, 403],
      softwareWebGL: 'SwiftShader', report, retryStatuses, webReview, preparationReview }, null, 2));
} finally {
  try {
    try { await browser?.close(); } finally { await vite?.close(); }
  } finally {
    service?.close();
    isolatedCatalog?.restore();
    if (apiServer?.listening) {
      apiServer.closeAllConnections();
      await new Promise(resolveClose => apiServer.close(resolveClose));
    }
    const checked = await realpath(scratch);
    assert.ok(dirname(checked) === parent && checked === resolve(scratch));
    await rm(checked, { recursive: true, force: true, maxRetries: 4 });
  }
}
