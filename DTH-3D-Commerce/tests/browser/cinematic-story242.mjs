/** Visual acceptance of the active Story route with the real local GLB and an isolated API fixture. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import viteConfig from '../../frontend/vite.config.mjs';
import { buildNVXDemoCatalog } from '../../shared/nvx.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
const screenshots = process.env.DTH_STORY242_SCREENSHOTS;
assert.ok(screenshots, 'Set DTH_STORY242_SCREENSHOTS to the local evidence directory.');
const phase = process.argv.includes('--before') ? 'before' : 'after';
const checks = new Set(process.argv.filter(arg => ['--views', '--zoom', '--journey', '--retry'].includes(arg)));
const runs = check => !checks.size || checks.has(check);
const catalog = buildNVXDemoCatalog(require('../../shared/catalog.json'));
const modelPath = '/models/ai-products/40762c2a-50bd-4514-a523-1ff523c9a9f0.glb';
const product = { ...catalog.products.find(item => item.id === 'apex-suspension'),
  id: 'x1r-gtr', slug: 'x1r-gtr', name: 'X1R GTR MONOSHOCK', finish: 'Original finish', modelUrl: modelPath,
  imageUrl: '/previews/ai-products/40762c2a-50bd-4514-a523-1ff523c9a9f0.webp' };
const user = { id: 'story-242-local', email: 'story-242-local@example.test', role: 'customer',
  garageVehicleIds: [], garageRevision: 0, savedVehicleId: null, createdAt: '2026-01-01T00:00:00.000Z' };
const frontend = fileURLToPath(new URL('../../frontend/', import.meta.url));
process.env.VITE_STORE_MODE = 'api';
process.env.VITE_SHOP_API_URL = '/api/shop';
const vite = await createServer({ ...viteConfig, root: frontend, configFile: false, envFile: false,
  server: { ...viteConfig.server, port: 5242, strictPort: false, hmr: false, proxy: {} } });
const launch = { executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] };
const contextOptions = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5,
  reducedMotion: 'no-preference', serviceWorkers: 'block' };
const unexpectedRequests = [];
const modelFault = { remaining: 0 };

function installFixture(context, base) {
  return context.route('**/*', route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== base.origin) {
      if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' });
      return route.abort();
    }
    if (url.pathname === modelPath && modelFault.remaining > 0) {
      modelFault.remaining -= 1;
      return route.fulfill({ status: 503, body: 'Temporary GLB fixture failure.' });
    }
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (request.method() === 'GET') {
      switch (url.pathname) {
        case '/api/shop/auth/me': return route.fulfill({ json: { user, csrf: 'story-242-fixture' } });
        case '/api/shop/products': return route.fulfill({ json: { data: [product, ...catalog.products] } });
        case '/api/shop/vehicles': return route.fulfill({ json: { data: catalog.vehicles } });
        case '/api/shop/chat/events': return route.fulfill({ status: 204 });
        case '/api/shop/chat/conversations': return route.fulfill({ json: { data: [] } });
        case '/api/shop/ai-assets/models': return route.fulfill({ json: { data: {} } });
      }
    }
    unexpectedRequests.push(`${request.method()} ${url.pathname}`);
    return route.fulfill({ status: 404, json: {} });
  });
}

const articleIn = page => page.getByRole('article', { name: 'DTH Story' });
const navIn = page => page.getByRole('navigation', { name: 'Story chapters' });
const viewportInfo = page => page.evaluate(() => ({ width: innerWidth, height: innerHeight,
  scrollWidth: document.documentElement.scrollWidth, dpr: devicePixelRatio, pinchScale: visualViewport.scale }));
const settleScroll = page => page.evaluate(async () => {
  let last = scrollY;
  let settled = 0;
  for (let frame = 0; frame < 120 && settled < 6; frame += 1) {
    await new Promise(requestAnimationFrame);
    settled = Math.abs(scrollY - last) < .5 ? settled + 1 : 0;
    last = scrollY;
  }
});
const capture = (page, label) => page.screenshot({ path: join(screenshots, `step24-2-${phase}-${label}.png`) });

async function openStory(page, base, hash = '') {
  await page.goto(new URL(`/story${hash}`, base).href, { waitUntil: 'domcontentloaded' });
  await articleIn(page).waitFor();
  await page.locator('[data-dth-intro-state="complete"]').waitFor({ state: 'attached' });
}

async function chapter(page, name, keyboard = false) {
  const link = navIn(page).getByRole('link', { name, exact: true });
  if (keyboard) { await link.focus(); await page.keyboard.press('Enter'); }
  else await link.click();
  await page.waitForFunction(value => document.querySelector('nav[aria-label="Story chapters"] [aria-current="step"]')?.textContent.trim() === value, name);
  await settleScroll(page);
}

async function checkZoom(base) {
  const tempRoot = resolve(tmpdir());
  const profile = await mkdtemp(join(tempRoot, 'dth-story242-chrome-'));
  let context;
  try {
    const defaults = join(profile, 'Default');
    await mkdir(defaults);
    // Chromium uses the empty storage partition's key x in a regular profile.
    await writeFile(join(defaults, 'Preferences'), JSON.stringify({ partition: { default_zoom_level: { x: Math.log(2) / Math.log(1.2) } } }));
    context = await chromium.launchPersistentContext(profile, { ...launch, ...contextOptions, reducedMotion: 'reduce' });
    await installFixture(context, base);
    const page = context.pages()[0];
    await openStory(page, base);
    await page.locator('#s22-opening img').evaluate(node => node.decode());
    await settleScroll(page);
    const info = await viewportInfo(page);
    assert.deepEqual([info.width, info.height, info.dpr, info.pinchScale], [720, 450, 3, 1]);
    assert.equal(info.scrollWidth, info.width, 'Story fits a 200% browser zoom layout.');
    const cdp = await context.newCDPSession(page);
    // Native zoom plus Playwright's synthetic screenshot clip can capture the wrong scroll offset.
    const captureZoom = async label => {
      const frame = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
      await writeFile(join(screenshots, `step24-2-after-zoom200-${label}.png`), Buffer.from(frame.data, 'base64'));
    };
    await captureZoom('opening');
    await chapter(page, 'The detail', true);
    await page.locator('[data-model-state="ready"]').waitFor();
    await settleScroll(page);
    const framing = await page.evaluate(() => {
      const heading = document.getElementById('s22-detail').getBoundingClientRect();
      const nav = document.querySelector('nav[aria-label="Story chapters"]').getBoundingClientRect();
      const stage = document.querySelector('[data-model-state="ready"] canvas').getBoundingClientRect();
      return { headingTop: heading.top, navBottom: nav.bottom, stageTop: stage.top, stageBottom: stage.bottom, scrollY };
    });
    assert.ok(framing.headingTop >= framing.navBottom - 1 && framing.headingTop < info.height, JSON.stringify(framing));
    await captureZoom('detail');
    await page.evaluate(distance => window.scrollBy(0, distance), Math.round(framing.stageTop - framing.navBottom - 14));
    await settleScroll(page);
    const stageInViewport = await page.locator('[data-model-state="ready"] canvas').evaluate(node => {
      const rect = node.getBoundingClientRect();
      return rect.bottom <= innerHeight && rect.top >= document.querySelector('nav[aria-label="Story chapters"]').getBoundingClientRect().bottom;
    });
    assert.ok(stageInViewport, 'The whole model canvas can scroll into view at 200% zoom.');
    await captureZoom('model');
    const overview = page.getByRole('group', { name: 'Product camera positions' }).getByRole('button', { name: 'Overview' });
    await overview.focus();
    await settleScroll(page);
    await page.keyboard.press('Space');
    assert.equal(await overview.getAttribute('aria-pressed'), 'true');
    await captureZoom('controls');
    assert.equal((await viewportInfo(page)).scrollWidth, info.width, 'Detail fits a 200% browser zoom layout.');
    return { ...info, framing, stageInViewport };
  } finally {
    await context?.close();
    if (dirname(profile) === tempRoot && basename(profile).startsWith('dth-story242-chrome-')) await rm(profile, { recursive: true, force: true });
  }
}

async function checkJourney(browser, base) {
  const context = await browser.newContext({ ...contextOptions, viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const bagKey = 'dth.commerce.bag.v1';
  const vehicleKey = 'dth.commerce.vehicle.v1';
  const vehicle = 'yamaha-nvx-v2';
  const bag = [{ productId: 'apex-suspension', vehicleId: vehicle, quantity: 2 }];
  try {
    await installFixture(context, base);
    await context.addInitScript(({ bagKey, vehicleKey, vehicle, bag }) => {
      if (localStorage.getItem(bagKey) === null) localStorage.setItem(bagKey, JSON.stringify(bag));
      if (localStorage.getItem(vehicleKey) === null) localStorage.setItem(vehicleKey, JSON.stringify(vehicle));
    }, { bagKey, vehicleKey, vehicle, bag });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await openStory(page, base, '#s22-detail');
    await page.locator('[data-model-state="ready"]').waitFor();
    const tabs = page.getByRole('group', { name: 'Product camera positions' });
    const overview = tabs.getByRole('button', { name: 'Overview' });
    const detail = tabs.getByRole('button', { name: 'Detail' });
    await detail.and(page.locator('[aria-pressed="true"]')).waitFor();
    assert.equal(await articleIn(page).getAttribute('data-motion'), 'off');
    assert.equal(await navIn(page).getByRole('link', { name: 'The detail' }).getAttribute('aria-current'), 'step');
    assert.equal(await navIn(page).getByRole('link', { name: 'The form' }).getAttribute('href'), '#s22-form');
    await capture(page, 'reduced-detail-390');
    await overview.scrollIntoViewIfNeeded();
    const scrollBefore = await page.evaluate(() => scrollY);
    await overview.focus();
    await page.keyboard.press('Space');
    await overview.and(page.locator('[aria-pressed="true"]')).waitFor();
    assert.equal(await page.evaluate(() => scrollY), scrollBefore, 'The compact camera control changes view without scrolling.');
    await chapter(page, 'The crew', true);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 's22-riders-title');
    const closer = page.getByRole('button', { name: 'Closer crop', exact: true });
    await closer.focus();
    await page.keyboard.press('Space');
    assert.equal(await closer.getAttribute('aria-pressed'), 'true');
    await chapter(page, 'The detail', true);
    assert.equal(new URL(page.url()).hash, '#s22-detail');
    assert.equal(await page.evaluate(() => document.activeElement?.id), 's22-detail');
    assert.equal(await page.getByRole('link', { name: 'View product' }).getAttribute('href'), '/products/x1r-gtr');
    await page.goBack();
    await page.waitForFunction(() => location.hash === '#s22-riders' && document.querySelector('[aria-current="step"]')?.textContent === 'The crew');
    await page.goForward();
    await page.waitForFunction(() => location.hash === '#s22-detail' && document.querySelector('[aria-current="step"]')?.textContent === 'The detail');
    const menu = page.getByRole('button', { name: 'Open menu' });
    await menu.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Close menu' }).waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await menu.getAttribute('aria-expanded'), 'false');
    assert.ok(await menu.evaluate(node => document.activeElement === node));
    await chapter(page, 'Your next', true);
    assert.equal(await page.locator('#s22-closing').getByRole('link', { name: 'Build your NVX' }).getAttribute('href'), '/shop?mode=build');
    await navIn(page).getByRole('link', { name: 'Skip story' }).click();
    await page.waitForURL(url => url.pathname === '/shop');
    const retained = await page.evaluate(({ bagKey, vehicleKey, id }) => ({ bag: JSON.parse(localStorage.getItem(bagKey)),
      vehicle: JSON.parse(localStorage.getItem(vehicleKey)), visited: sessionStorage.getItem(`dth.story.visited.v1:api:${id}`) }), { bagKey, vehicleKey, id: user.id });
    assert.deepEqual(retained, { bag, vehicle, visited: '1' });
    assert.deepEqual(errors, []);
    return { keyboard: true, reducedMotion: true, cameraButtonScrollDelta: 0, chapterHistory: true, escapeReturnsFocus: true, cartAndVehicleRetained: true };
  } finally {
    await context.close();
  }
}

async function checkFailure(browser, base) {
  const context = await browser.newContext({ ...contextOptions, reducedMotion: 'reduce' });
  try {
    await installFixture(context, base);
    const page = await context.newPage();
    const statuses = [];
    const errors = [];
    page.on('response', response => { if (new URL(response.url()).pathname === modelPath) statuses.push(response.status()); });
    page.on('pageerror', error => errors.push(error.message));
    modelFault.remaining = 1;
    await openStory(page, base, '#s22-form');
    const retry = page.getByRole('button', { name: 'Retry 3D' });
    await retry.waitFor();
    await page.getByText('Product image', { exact: true }).waitFor();
    assert.equal(await articleIn(page).locator('canvas').count(), 0);
    assert.ok(await page.getByRole('link', { name: 'View product' }).isVisible());
    await capture(page, 'fallback-1440');
    await retry.click();
    await page.locator('[data-model-state="ready"]').waitFor();
    assert.deepEqual(statuses, [503, 200]);
    assert.deepEqual(errors, []);
    assert.equal(await articleIn(page).locator('canvas').count(), 1);
    return statuses;
  } finally {
    modelFault.remaining = 0;
    await context.close();
  }
}

let browser;
try {
  await vite.listen();
  const base = new URL(vite.resolvedUrls.local[0]);
  browser = await chromium.launch(launch);
  const context = await browser.newContext(contextOptions);
  await installFixture(context, base);
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errors = [], consoleErrors = [], failed = [], statuses = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('requestfailed', request => failed.push([new URL(request.url()).pathname, request.failure()?.errorText]));
  page.on('response', response => { if (new URL(response.url()).pathname === modelPath) statuses.push(response.status()); });
  await mkdir(screenshots, { recursive: true });
  const ready = page.locator('[data-model-state="ready"]');
  const canvas = ready.locator('canvas');
  const views = [];
  for (const [width, height] of runs('--views') ? [[1440, 900], [390, 844], [2560, 1440]] : []) {
    await page.setViewportSize({ width, height });
    await openStory(page, base);
    await page.locator('#s22-opening img').evaluate(node => node.decode());
    await settleScroll(page);
    await capture(page, `opening-${width}`);
    if (phase === 'after') {
      assert.ok(await navIn(page).getByRole('link', { name: 'Skip story' }).isVisible());
      await chapter(page, 'The crew', width === 390);
      await page.locator('#s22-riders img').first().evaluate(node => node.decode());
      await capture(page, `crew-${width}`);
    }
    await chapter(page, 'The form');
    await ready.waitFor();
    await settleScroll(page);
    await capture(page, `form-${width}`);
    const geometry = await canvas.evaluate(node => ({ css: [node.clientWidth, node.clientHeight],
      buffer: [node.width, node.height], scrollWidth: document.documentElement.scrollWidth, innerWidth,
      canvasCount: document.querySelectorAll('article[aria-label="DTH Story"] canvas').length }));
    const currentCanvas = await canvas.elementHandle();
    await chapter(page, 'The detail');
    await settleScroll(page);
    await capture(page, `detail-${width}`);
    if (phase === 'after') {
      assert.equal(geometry.scrollWidth, geometry.innerWidth);
      assert.equal(geometry.canvasCount, 1);
      assert.equal(await currentCanvas.evaluate(node => node === document.querySelector('article[aria-label="DTH Story"] canvas')), true);
      if (width === 390) {
        const visibleStage = await canvas.evaluate(node => {
          const rect = node.getBoundingClientRect();
          const top = document.querySelector('nav[aria-label="Story chapters"]').getBoundingClientRect().bottom;
          const heading = document.getElementById('s22-detail').getBoundingClientRect();
          return { viewportFraction: (Math.min(innerHeight, rect.bottom) - Math.max(top, rect.top)) / rect.height,
            headingClearsNav: heading.top >= top - 1 };
        });
        assert.ok(visibleStage.viewportFraction >= .93, 'Mobile detail keeps the canvas in the viewport.');
        assert.ok(visibleStage.headingClearsNav, 'The mobile detail heading clears the chapter nav.');
      }
      if (width === 1440) {
        const wheel = await canvas.evaluate(node => {
          const { left, top, width, height } = node.getBoundingClientRect();
          const runway = node.closest('#s22-study');
          const panel = runway.querySelector('.s242-study-stage');
          return { x: left + width / 2, y: top + height / 2, distance: Math.round((runway.offsetHeight - panel.offsetHeight) * .67), start: scrollY };
        });
        await page.mouse.move(wheel.x, wheel.y);
        await page.mouse.wheel(0, -wheel.distance);
        await page.waitForFunction(start => scrollY < start && document.querySelector('[aria-current="step"]')?.textContent === 'The form', wheel.start);
        await settleScroll(page);
        geometry.nativeWheelChangesChapter = true;
      }
      await chapter(page, 'Your next');
      await capture(page, `closing-${width}`);
    }
    views.push({ width, height, geometry });
  }
  const zoom = phase === 'after' && runs('--zoom') ? await checkZoom(base) : null;
  const journey = phase === 'after' && runs('--journey') ? await checkJourney(browser, base) : null;
  const retry = phase === 'after' && runs('--retry') ? await checkFailure(browser, base) : null;
  const data = { phase, modelPath, modelBytes: (await stat(join(frontend, 'public', modelPath.slice(1)))).size,
    views, zoom, journey, retry, errors, consoleErrors, failed, statuses, unexpectedRequests };
  if (!checks.size) await writeFile(join(screenshots, `step24-2-${phase}-metrics.json`), JSON.stringify(data, null, 2));
  console.log(JSON.stringify(data));
  assert.deepEqual(errors, []);
  assert.deepEqual(consoleErrors, []);
  assert.deepEqual(unexpectedRequests, []);
  if (runs('--views')) assert.ok(statuses.includes(200));
} finally {
  try { await browser?.close(); } finally { await vite.close(); }
}
