/**
 * Standalone Studio design-review proof. Real local catalog GLBs are rendered in
 * Chromium; failure cases modify HTTP responses in this browser context only.
 * No account/auth fixture, backend start, API write, Atlas, provider or GLB write.
 * Start the existing frontend Vite server, then run this file from the repo root.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const modules = join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || (existsSync(join(modules, 'playwright')) ? join(modules, 'playwright') : 'playwright'));
const origin = process.env.DTH_STUDIO_PREVIEW_ORIGIN || 'http://127.0.0.1:5173';
const target = origin + '/studio-industrial-preview.html?catalog=snapshot';
const probeOnly = process.argv.includes('--probe');
const webglOnly = process.argv.includes('--webgl-only');
const laptopOnly = process.argv.includes('--laptop-only');
const output = fileURLToPath(new URL('../../artifacts/studio-industrial-preview-20261209/', import.meta.url));
const snapshot = JSON.parse(await readFile(new URL('../../artifacts/demo-order-loop-20261206/catalog.json', import.meta.url), 'utf8'));
const catalog = new Map(snapshot.products.map(product => [product.id, product]));
const report = {
  date: '2026-12-09', pass: false, target,
  scope: 'Standalone React/Vite design preview only. Explicit 2026-12-06 catalog snapshot; genuine local GLBs. No live-auth, current-API or production-data claim.',
  checks: [], failures: [], screenshots: [], videos: [], pageErrors: [], writes: [], requests: [], fixtureCases: [],
};
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const check = (name, evidence = true) => { report.checks.push({ name, evidence }); console.log('PASS ' + name); };
const controls = page => page.getByTestId('industrial-preview');
const stage = page => controls(page).locator('[data-product-id][data-phase]').first();
const button = (page, name) => controls(page).getByRole('button', { name, exact: true });
let browser;
const contexts = new Set();

async function scenario(name, callback) {
  console.log('RUN ' + name);
  try { await callback(); }
  catch (error) { report.failures.push({ name, message: error.message, stack: error.stack }); console.error('FAIL ' + name + ': ' + error.message); }
}

async function contextFor(viewport, options = {}) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', reducedMotion: options.reduced ? 'reduce' : 'no-preference',
    ...(options.video ? { recordVideo: { dir: output, size: viewport } } : {}) });
  contexts.add(context);
  await context.addInitScript(() => {
    window.industrialQA = { drawCalls: 0, wheelPrevented: 0, maximumCanvases: 0, contexts: [] };
    const prevent = Event.prototype.preventDefault;
    Event.prototype.preventDefault = function (...args) {
      if (this.type === 'wheel') window.industrialQA.wheelPrevented++;
      return prevent.apply(this, args);
    };
    for (const name of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
      const prototype = window[name]?.prototype;
      if (!prototype) continue;
      for (const method of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
        const original = prototype[method];
        if (typeof original !== 'function') continue;
        prototype[method] = function (...args) {
          if (this.canvas?.isConnected) window.industrialQA.drawCalls++;
          return original.apply(this, args);
        };
      }
    }
    new MutationObserver(() => {
      window.industrialQA.maximumCanvases = Math.max(window.industrialQA.maximumCanvases,
        document.querySelectorAll('[data-testid="industrial-preview"] canvas').length);
    }).observe(document, { subtree: true, childList: true });
  });
  // Mutation requests are prohibited, including accidental requests from fixtures.
  await context.route('**/*', async route => {
    const request = route.request();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
      report.writes.push({ method: request.method(), path: new URL(request.url()).pathname });
      return route.abort('blockedbyclient');
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  page.on('pageerror', error => report.pageErrors.push({ viewport, case: options.label || 'snapshot', message: error.message }));
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.origin === origin && (/\.glb$/.test(url.pathname) || url.pathname.startsWith('/api/'))) {
      report.requests.push({ case: options.label || 'snapshot', path: url.pathname, method: response.request().method(), status: response.status() });
    }
  });
  return { page, context };
}

async function closeContext(context, page, videoName) {
  const video = page?.video();
  await context.close(); contexts.delete(context);
  if (video && videoName) {
    const source = await video.path(), destination = join(output, videoName + '.webm');
    if (source !== destination) await rename(source, destination);
    report.videos.push(destination);
  }
}

async function ready(page) {
  await controls(page).waitFor();
  try { await page.waitForFunction(() => {
    const element = document.querySelector('[data-testid="industrial-preview"] [data-product-id][data-phase]');
    return ['error', 'missing'].includes(element?.dataset.phase) || element?.dataset.phase === 'ready' && window.industrialQA?.drawCalls > 0;
  }, null, { timeout: 90000 });
    assert.equal(await stage(page).getAttribute('data-phase'), 'ready', 'Model must actually be ready: ' + await stage(page).innerText());
  }
  catch (error) {
    const state = await page.evaluate(() => ({ body: document.body.innerText, qa: window.industrialQA, stage: document.querySelector('[data-testid="industrial-preview"] [data-product-id][data-phase]')?.outerHTML.slice(0, 2200) }));
    console.log('READY DIAGNOSTIC ' + JSON.stringify(state));
    await page.screenshot({ path: join(output, 'ready-failure-' + page.viewportSize().width + '.png'), fullPage: true });
    throw error;
  }
  assert.equal(await controls(page).locator('canvas').count(), 1, 'One live Studio canvas');
  const id = await stage(page).getAttribute('data-product-id');
  assert.equal(await stage(page).getAttribute('data-drawn-product-id'), id, 'Ready identifies the actual drawn model');
  assert.ok(catalog.has(id), 'Real snapshot product ID');
  const product = catalog.get(id);
  assert.equal((await controls(page).getByRole('heading', { level: 1 }).innerText()).trim(), product.name);
  return { id, name: product.name, modelUrl: product.modelUrl, draws: await page.evaluate(() => window.industrialQA.drawCalls) };
}

async function capture(page, name) {
  await pause(250);
  const overflow = await page.evaluate(() => ({ horizontal: document.documentElement.scrollWidth - innerWidth, vertical: document.documentElement.scrollHeight - innerHeight }));
  assert.ok(overflow.horizontal <= 1, `${name}: no horizontal overflow`);
  for (const locator of [controls(page).getByRole('heading', { level: 1 }), button(page, 'Previous product'), button(page, 'Next product'), button(page, 'View details')]) {
    const bounds = await locator.boundingBox();
    assert.ok(bounds && bounds.x >= -1 && bounds.y >= -1 && bounds.x + bounds.width <= page.viewportSize().width + 1 && bounds.y + bounds.height <= page.viewportSize().height + 1,
      `${name}: primary content is inside the viewport`);
  }
  const file = join(output, name + '.png');
  await page.screenshot({ path: file, fullPage: true });
  report.screenshots.push({ file, overflow });
}

async function details(page, label) {
  const trigger = button(page, 'View details');
  await trigger.click();
  const dialog = page.getByTestId('industrial-details');
  await dialog.waitFor({ state: 'visible' });
  await pause(450); // Review the settled panel, separately from its short entry transition.
  const id = await stage(page).getAttribute('data-product-id');
  const shop = dialog.getByRole('link', { name: /shop/i }).first();
  const href = await shop.getAttribute('href');
  assert.equal(href, '/products/' + catalog.get(id).slug);
  const file = join(output, label + '-details.png');
  await page.screenshot({ path: file, fullPage: true }); report.screenshots.push({ file });
  await shop.scrollIntoViewIfNeeded();
  await pause(200);
  const linkBounds = await shop.boundingBox();
  const bottom = join(output, label + '-details-bottom.png');
  await page.screenshot({ path: bottom, fullPage: true }); report.screenshots.push({ file: bottom });
  assert.ok(linkBounds && linkBounds.y >= -1 && linkBounds.y + linkBounds.height <= page.viewportSize().height + 1, 'Long detail content scrolls to its Shop action: ' + JSON.stringify(linkBounds));
  await page.keyboard.press('Tab');
  assert.ok(await dialog.evaluate(element => element.contains(document.activeElement)), 'Keyboard stays in the details panel');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.ok(await trigger.evaluate(element => element === document.activeElement), 'Escape returns focus to View details');
  check(label + ' details, valid product Shop link, keyboard and Escape focus return', { id, href });
}

async function switchNext(page) {
  const before = await ready(page);
  const observed = [];
  await button(page, 'Next product').click();
  const started = Date.now();
  while (Date.now() - started < 90000) {
    const state = await page.evaluate(() => {
      const root = document.querySelector('[data-testid="industrial-preview"]');
      const stage = root?.querySelector('[data-product-id][data-phase]');
      return { id: stage?.dataset.productId, phase: stage?.dataset.phase, name: root?.querySelector('h1')?.textContent.trim() };
    });
    observed.push(state);
    if (catalog.has(state.id)) assert.equal(state.name, catalog.get(state.id).name, 'Product text and stage identity remain synchronized');
    if (state.id !== before.id && state.phase === 'ready') break;
    await pause(50);
  }
  const after = await ready(page);
  assert.notEqual(after.id, before.id, 'Next changes product');
  check('Manual Next changes real GLB and matching metadata', { before, after, observedPhases: [...new Set(observed.map(item => item.phase))] });
  return after;
}

async function zoomControls(page, label) {
  const canvas = controls(page).locator('canvas');
  const pixels = async () => createHash('sha256').update(await canvas.screenshot()).digest('hex');
  let before = await pixels();
  for (const name of ['Zoom in', 'Reset view', 'Zoom out', 'Reset view']) {
    await button(page, name).click(); await pause(220);
    const after = await pixels();
    assert.notEqual(after, before, name + ' changes actual rendered framing');
    before = after;
  }
  check(label + ' zoom in/out and reset update actual rendered pixels');
}

async function mainDesktop(viewport) {
  const { context, page } = await contextFor(viewport, { video: viewport.width === 1366 });
  const label = `${viewport.width}x${viewport.height}`;
  try {
    await page.goto(target, { waitUntil: 'domcontentloaded' });
    const first = await ready(page);
    check(label + ' actual WebGL draw and real product/GLB ready', first);
    await capture(page, label + '-main');
    if (viewport.width === 1366) {
      await pause(1000); await details(page, label);
      await switchNext(page); await capture(page, label + '-next');
      const categories = controls(page).locator('button[data-category]');
      const choices = await categories.evaluateAll(elements => elements.map(element => ({ id: element.dataset.category, active: element.getAttribute('aria-pressed') === 'true' })));
      const category = choices.find(choice => choice.id !== 'all' && choice.id !== 'suspension' && !choice.active) || choices.find(choice => !choice.active && choice.id !== 'all');
      assert.ok(category, 'Another actual catalog category is available');
      await controls(page).locator(`button[data-category="${category.id}"]`).click();
      const selected = await ready(page);
      const expectedCategory = catalog.get(selected.id).category === 'wheels' ? 'rims' : catalog.get(selected.id).category;
      assert.equal(expectedCategory, category.id);
      await capture(page, label + '-category-' + category.id);
      check('Category updates selection to its catalog product', { category: category.id, ...selected });
      const canvas = controls(page).locator('canvas'), box = await canvas.boundingBox();
      assert.ok(box);
      const beforeImage = await canvas.screenshot();
      await page.mouse.move(box.x + box.width * .6, box.y + box.height * .5);
      await page.mouse.down(); await page.mouse.move(box.x + box.width * .72, box.y + box.height * .56, { steps: 12 }); await page.mouse.up();
      await pause(500);
      const afterImage = await canvas.screenshot();
      assert.notEqual(createHash('sha256').update(beforeImage).digest('hex'), createHash('sha256').update(afterImage).digest('hex'), 'Drag changes rendered pixels');
      check('Real canvas changes after drag orbit');
      await zoomControls(page, label);
      const wheelBefore = await page.evaluate(() => window.industrialQA.wheelPrevented);
      await page.mouse.wheel(0, 350); await pause(200);
      assert.equal(await page.evaluate(() => window.industrialQA.wheelPrevented), wheelBefore, 'Canvas does not prevent native page wheel');
      check('Native wheel remains unprevented over canvas');
      await button(page, 'Previous product').focus(); await page.keyboard.press('Enter'); await ready(page);
      check('Previous control is keyboard operable');
      await controls(page).locator('button[data-category="tires"]').click();
      await controls(page).getByRole('heading', { name: 'No products here yet.', exact: true }).waitFor();
      assert.equal(await controls(page).locator('canvas').count(), 0, 'Empty category does not render another product');
      const emptyFile = join(output, label + '-empty-tires.png');
      await page.screenshot({ path: emptyFile, fullPage: true }); report.screenshots.push({ file: emptyFile });
      check('Actual empty Tires category has an honest empty state and no substitute model');
      await controls(page).locator(`button[data-category="${category.id}"]`).click(); await ready(page);
      assert.equal(await page.evaluate(() => window.industrialQA.maximumCanvases), 1, 'No duplicate canvas during selections');
      check('At most one attached canvas during product/category/details changes');
    } else {
      await details(page, label);
      await switchNext(page); await capture(page, label + '-next');
      await controls(page).locator('button[data-category="rims"]').click();
      const selected = await ready(page);
      assert.equal(catalog.get(selected.id).category, 'wheels');
      await capture(page, label + '-category-rims');
      check(label + ' category and real GLB update', selected);
      await zoomControls(page, label);
    }
  } finally { await closeContext(context, page, viewport.width === 1366 ? 'desktop-interactions' : null); }
}

async function assetFailureCase(kind) {
  const { context, page } = await contextFor({ width: 1366, height: 768 }, { label: kind });
  let injected = false, failedPath = '';
  try {
    await context.route('**/*.glb*', route => {
      if (injected) return route.continue();
      injected = true; failedPath = new URL(route.request().url()).pathname;
      return kind === 'invalid-glb-fixture'
        ? route.fulfill({ status: 200, contentType: 'model/gltf-binary', body: Buffer.from('not a valid glb') })
        : route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Isolated missing-asset transport fixture' }) });
    });
    await page.goto(target, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('[data-testid="industrial-preview"] [data-product-id][data-phase]')?.dataset.phase === 'error', null, { timeout: 90000 });
    assert.ok(injected, 'Fixture intercepted the requested GLB');
    assert.equal(await stage(page).getAttribute('data-drawn-product-id'), null, 'Failed model is not marked rendered');
    const error = await stage(page).getByRole('status').innerText();
    assert.ok(error.trim() && !/loading/i.test(error), 'Specific failure is visible');
    const file = join(output, kind + '.png'); await page.screenshot({ path: file, fullPage: true }); report.screenshots.push({ file, fixture: true });
    await button(page, 'Retry 3D').click(); const recovered = await ready(page);
    report.fixtureCases.push({ kind, failedPath, error, recovered, scope: 'Browser-only first response; original GLB and server unchanged' });
    check(kind + ' fails honestly then Retry renders original real GLB', { failedPath, error, recovered });
  } finally { await closeContext(context, page); }
}

async function missingMetadataCase() {
  const { context, page } = await contextFor({ width: 1366, height: 768 }, { label: 'missing-model-metadata-fixture' });
  let intercepted = false;
  try {
    await context.route(url => url.pathname.endsWith('/artifacts/demo-order-loop-20261206/catalog.json'), route => {
      intercepted = true;
      const copy = structuredClone(snapshot), record = copy.products.find(product => product.id === 'apex-wheels');
      assert.ok(record); record.modelUrl = '';
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(copy) });
    });
    await page.goto(target, { waitUntil: 'domcontentloaded' }); await ready(page);
    assert.ok(intercepted, 'Snapshot HTTP response was isolated');
    await controls(page).locator('button[data-category="rims"]').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="industrial-preview"] [data-product-id][data-phase]')?.dataset.phase === 'missing');
    assert.equal(await stage(page).getAttribute('data-product-id'), 'apex-wheels');
    assert.equal(await stage(page).getAttribute('data-drawn-product-id'), null);
    const message = await stage(page).getByRole('status').innerText();
    assert.match(message, /not|missing|no|unavailable/i);
    const file = join(output, 'missing-model-metadata-fixture.png'); await page.screenshot({ path: file, fullPage: true }); report.screenshots.push({ file, fixture: true });
    report.fixtureCases.push({ kind: 'missing-model-metadata-fixture', productId: 'apex-wheels', message, scope: 'Browser-only copy of catalog JSON; original catalog record unchanged' });
    check('Missing model metadata keeps correct product identity without substituting a GLB', { productId: 'apex-wheels', message });
  } finally { await closeContext(context, page); }
}

async function unavailableCatalogCase() {
  const { context, page } = await contextFor({ width: 1366, height: 768 }, { label: 'api-unavailable-fixture' });
  let blockedReads = 0;
  try {
    await context.route('**/api/shop/**', route => {
      blockedReads++;
      return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Isolated API unavailable fixture' }) });
    });
    await page.goto(origin + '/studio-industrial-preview.html', { waitUntil: 'domcontentloaded' });
    await controls(page).getByRole('heading', { name: 'Collection unavailable', exact: true }).waitFor();
    assert.ok(blockedReads > 0, 'Default preview attempted the existing API');
    assert.equal(await controls(page).locator('canvas').count(), 0);
    const count = blockedReads; await button(page, 'Retry catalog').click();
    await page.waitForFunction(() => document.querySelector('[data-testid="industrial-preview"] [role="alert"] h1')?.textContent === 'Collection unavailable');
    assert.ok(blockedReads > count, 'Retry actually reads API again');
    const file = join(output, 'default-api-unavailable-fixture.png'); await page.screenshot({ path: file, fullPage: true }); report.screenshots.push({ file, fixture: true });
    report.fixtureCases.push({ kind: 'api-unavailable-fixture', blockedReads, scope: 'Read-only API responses replaced by503 only in this browser context' });
    check('Default API failure displays Retry with no silent snapshot or model fallback', { blockedReads });
  } finally { await closeContext(context, page); }
}

async function unsupportedWebGLCase() {
  const { context, page } = await contextFor({ width: 1366, height: 768 }, { label: 'webgl-unavailable-fixture' });
  try {
    await context.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        return /^(webgl2?|experimental-webgl)$/.test(kind) ? null : original.call(this, kind, ...args);
      };
      window.industrialRestoreWebGLFixture = () => { HTMLCanvasElement.prototype.getContext = original; };
    });
    await page.goto(target, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('[data-testid="industrial-preview"] [data-product-id][data-phase]')?.dataset.phase === 'error');
    const error = await stage(page).getByRole('status').innerText();
    assert.match(error, /WebGL|context/i);
    assert.equal(await stage(page).getAttribute('data-drawn-product-id'), null);
    assert.equal(await page.evaluate(() => window.industrialQA.drawCalls), 0);
    const file = join(output, 'webgl-unavailable-fixture.png'); await page.screenshot({ path: file, fullPage: true }); report.screenshots.push({ file, fixture: true });
    await page.evaluate(() => window.industrialRestoreWebGLFixture());
    await button(page, 'Retry 3D').click(); const recovered = await ready(page);
    report.fixtureCases.push({ kind: 'webgl-unavailable-fixture', error, recovered, scope: 'Browser-only getContext unsupported response; restored before Retry. No extra renderer probe.' });
    check('Real renderer-creation failure reaches boundary; Retry recreates canvas and renders actual GLB', { error, recovered });
  } finally { await closeContext(context, page); }
}

async function shopDestinationCase() {
  const { context, page } = await contextFor({ width: 1366, height: 768 }, { label: 'actual-shop-route-api-off' });
  try {
    await page.goto(target, { waitUntil: 'domcontentloaded' }); const product = await ready(page);
    await button(page, 'View details').click();
    const dialog = page.getByTestId('industrial-details'); await dialog.waitFor({ state: 'visible' }); await pause(450);
    const href = '/products/' + catalog.get(product.id).slug;
    await dialog.getByRole('link', { name: 'View in Shop', exact: true }).click();
    await page.waitForURL(url => url.pathname === href, { waitUntil: 'domcontentloaded' });
    await pause(4500);
    assert.equal(new URL(page.url()).pathname, href);
    assert.equal(await page.getByTestId('industrial-preview').count(), 0, 'Navigation leaves the standalone design preview');
    const state = { href, signInFormVisible: await page.getByRole('form', { name: 'Sign in', exact: true }).isVisible().catch(() => false),
      body: (await page.locator('body').innerText()).slice(0, 1800), productDetailData: 'NOT RUN: main application API is unavailable; auth and access guards are unchanged' };
    const file = join(output, 'shop-destination-current-api-off.png'); await page.screenshot({ path: file, fullPage: true }); report.screenshots.push({ file });
    check('Actual Shop link navigates to matching existing main-app product route', state);
  } finally { await closeContext(context, page); }
}

await mkdir(output, { recursive: true });
try {
  assert.equal((await fetch(target, { signal: AbortSignal.timeout(10000) })).status, 200, 'Existing frontend dev server is available');
  browser = await chromium.launch({ executablePath: process.env.DTH_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  if (probeOnly) {
    const { context, page } = await contextFor({ width: 1366, height: 768 }, { label: 'diagnostic' });
    await page.goto(target, { waitUntil: 'domcontentloaded' }); await pause(8000);
    const state = await page.evaluate(() => ({ body: document.body.innerText, qa: window.industrialQA, stage: document.querySelector('[data-testid="industrial-preview"] [data-product-id][data-phase]')?.outerHTML.slice(0, 2200) }));
    console.log('PROBE ' + JSON.stringify(state));
    await page.screenshot({ path: join(output, 'probe-current.png'), fullPage: true });
    await writeFile(join(output, 'probe-current.json'), JSON.stringify(state, null, 2));
    await closeContext(context, page); report.pass = true;
  } else if (webglOnly) await scenario('Unsupported WebGL', unsupportedWebGLCase);
  else if (laptopOnly) await scenario('Laptop 1366x768', () => mainDesktop({ width: 1366, height: 768 }));
  else {
  await scenario('Laptop 1366x768', () => mainDesktop({ width: 1366, height: 768 }));
  await scenario('Desktop 1920x1080', () => mainDesktop({ width: 1920, height: 1080 }));
  await scenario('Reduced motion', async () => {
    const { context, page } = await contextFor({ width: 1366, height: 768 }, { reduced: true });
    try {
      await page.goto(target, { waitUntil: 'domcontentloaded' }); const first = await ready(page);
      assert.ok(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches));
      await pause(2500); assert.equal(await stage(page).getAttribute('data-product-id'), first.id, 'No automatic product switch');
      await switchNext(page); await capture(page, 'reduced-motion');
      check('Reduced motion renders real GLB and remains manually operable');
    } finally { await closeContext(context, page); }
  });
  await scenario('Missing asset response / retry', () => assetFailureCase('missing-asset-fixture'));
  await scenario('Invalid GLB response / retry', () => assetFailureCase('invalid-glb-fixture'));
  await scenario('Missing model metadata', missingMetadataCase);
  await scenario('Default API unavailable', unavailableCatalogCase);
  await scenario('Unsupported WebGL', unsupportedWebGLCase);
  await scenario('Actual Shop destination route / unchanged guard', shopDestinationCase);
  }
  assert.equal(report.writes.length, 0, 'No mutation requests');
  assert.equal(report.pageErrors.length, 0, 'No uncaught JavaScript exceptions');
  report.pass = report.failures.length === 0;
} catch (error) { report.failures.push({ name: 'Runner', message: error.message, stack: error.stack }); }
finally {
  for (const context of contexts) await context.close().catch(() => {});
  await browser?.close();
  await writeFile(join(output, probeOnly ? 'probe-report.json' : webglOnly ? 'webgl-unavailable-report.json' : 'browser-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ pass: report.pass, checks: report.checks.length, failures: report.failures, output }, null, 2));
}
if (!report.pass) process.exitCode = 1;
