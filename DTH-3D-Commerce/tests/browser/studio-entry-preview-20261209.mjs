/**
 * Public Studio entry design-preview proof. Genuine catalog GLBs; browser-only
 * failure/latency fixtures are labelled. Actual auth/ACL uses a disposable API
 * and MongoDB on OS ports, never the user's API5000, Atlas or external providers.
 */
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startDesktopTestApi } from '../../tools/run-desktop-test-api.mjs';

const require = createRequire(import.meta.url);
const moduleRoot = join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || (existsSync(join(moduleRoot, 'playwright')) ? join(moduleRoot, 'playwright') : 'playwright'));
const origin = process.env.DTH_STUDIO_ENTRY_ORIGIN || 'http://127.0.0.1:5173';
const target = origin + '/studio-entry-preview.html?catalog=snapshot';
const only = process.env.DTH_STUDIO_ENTRY_ONLY || '';
const output = fileURLToPath(new URL('../../artifacts/studio-entry-preview-20261209/', import.meta.url));
const source = JSON.parse(await readFile(new URL('../../artifacts/demo-order-loop-20261206/catalog.json', import.meta.url), 'utf8'));
const catalog = new Map(source.products.map(product => [product.id, product]));
const report = { date: '2026-12-09', pass: false, target, checks: [], failures: [], pageErrors: [], requests: [], writes: [],
  screenshots: [], videos: [], fixtureCases: [], cleanup: {},
  scope: 'Isolated public Studio preview. Explicit dated catalog snapshot with genuine GLBs; current public API/auth also exercised on private test Mongo. Main route policy remains unchanged.',
  notRun: ['Physical trackpad feel', 'Native browser-toolbar zoom', 'OS password-manager autofill UI', 'Render FPS benchmarking'] };
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const root = page => page.getByTestId('studio-entry-preview');
const scroller = page => page.getByTestId('studio-entry-scroll');
const stage = page => root(page).locator('.dth-industrial-stage');
const entry = page => root(page).getByTestId('entry-product-stage');
const productButton = (page, name) => root(page).getByRole('button', { name, exact: true });
const testEmail = `studio-entry-${randomBytes(6).toString('hex')}@dth.test`;
const testPassword = randomBytes(18).toString('base64url') + '!';
let browser, api;
const contexts = new Set();
const check = (name, evidence = true) => { report.checks.push({ name, evidence }); console.log('PASS ' + name); };
async function scenario(name, callback) {
  if (only && !new RegExp(only, 'i').test(name)) return;
  console.log('RUN ' + name);
  try { await callback(); }
  catch (error) { report.failures.push({ name, message: error.message, stack: error.stack }); console.error('FAIL ' + name + ': ' + error.message); }
}

async function setup(viewport, options = {}) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', reducedMotion: options.reduced ? 'reduce' : 'no-preference',
    ...(options.video ? { recordVideo: { dir: output, size: viewport } } : {}) });
  contexts.add(context);
  await context.addInitScript(() => {
    window.studioEntryQA = { wheelPrevented: 0, draws: 0, nextCanvas: 0, maximumStageCanvases: 0, firstModelRequestedAt: null, loaderCompleteAt: null };
    const prevent = Event.prototype.preventDefault;
    Event.prototype.preventDefault = function (...args) { if (this.type === 'wheel') window.studioEntryQA.wheelPrevented++; return prevent.apply(this, args); };
    for (const type of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
      const prototype = window[type]?.prototype;
      if (!prototype) continue;
      for (const method of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']) {
        const original = prototype[method];
        if (typeof original !== 'function') continue;
        prototype[method] = function (...args) { if (this.canvas?.isConnected) window.studioEntryQA.draws++; return original.apply(this, args); };
      }
    }
    const originalFetch = window.fetch;
    window.fetch = function (resource, ...args) {
      const url = String(resource?.url || resource);
      if (/\.glb(?:[?#]|$)/.test(url) && window.studioEntryQA.firstModelRequestedAt === null) window.studioEntryQA.firstModelRequestedAt = performance.now();
      return originalFetch.call(this, resource, ...args);
    };
    new MutationObserver(() => {
      const canvases = document.querySelectorAll('[data-testid="entry-product-stage"] canvas');
      window.studioEntryQA.maximumStageCanvases = Math.max(window.studioEntryQA.maximumStageCanvases, canvases.length);
      for (const canvas of canvases) if (!canvas.dataset.qaIdentity) canvas.dataset.qaIdentity = String(++window.studioEntryQA.nextCanvas);
      if (document.querySelector('[data-dth-intro-state="complete"]') && window.studioEntryQA.loaderCompleteAt === null) window.studioEntryQA.loaderCompleteAt = performance.now();
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-dth-intro-state'] });
  });
  const state = { requests: [] };
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== origin) return route.abort('blockedbyclient');
    if (!url.pathname.startsWith('/api/shop/')) return route.continue();
    if (!['GET','HEAD','OPTIONS'].includes(request.method()) && !/^\/api\/shop\/auth\/(login|register|logout)$/.test(url.pathname)) {
      report.writes.push({ method: request.method(), path: url.pathname }); return route.abort('blockedbyclient');
    }
    const item = { case: options.label || `${viewport.width}x${viewport.height}`, method: request.method(), path: url.pathname };
    state.requests.push(item); report.requests.push(item);
    try {
      const response = await route.fetch({ url: api.apiURL.replace(/\/api\/shop$/, '') + url.pathname + url.search, timeout: 20000 });
      item.status = response.status(); await route.fulfill({ response });
    } catch { item.error = 'Private API forwarding failed'; await route.abort('failed').catch(() => {}); }
  });
  const page = await context.newPage(); page.setDefaultTimeout(20000);
  page.on('pageerror', error => report.pageErrors.push({ case: options.label || `${viewport.width}x${viewport.height}`, message: error.message }));
  page.on('request', request => {
    const url = new URL(request.url());
    if (/\.glb$/.test(url.pathname)) state.requests.push({ path: url.pathname, method: request.method(), asset: true });
  });
  return { context, page, state };
}
async function closeContext(context, page, name) {
  const video = page?.video();
  await context.close(); contexts.delete(context);
  if (video && name) {
    const temporary = await video.path(), file = join(output, name + '.webm');
    await rename(temporary, file).catch(async () => writeFile(file, await readFile(temporary)));
    report.videos.push(file);
  }
}
async function open(page, url = target) {
  await page.goto(url, { waitUntil: 'domcontentloaded' }); await root(page).waitFor();
  await page.waitForFunction(() => document.querySelector('[data-dth-intro-state="complete"]'), null, { timeout: 18000 });
}
async function sample(page) {
  return root(page).evaluate(element => {
    const view = element.querySelector('[data-testid="entry-product-stage"]'), model = element.querySelector('.dth-industrial-stage');
    return { progress: Number(element.dataset.seProgress || 0), target: Number(element.dataset.seTarget || 0), offset: Number(element.dataset.seOffset || 0),
      distance: Number(element.dataset.seDistance || 0), phase: element.dataset.sePhase, moving: element.dataset.seMoving,
      interactive: element.dataset.seInteractive, productId: model?.dataset.productId, modelPhase: model?.dataset.phase,
      entry: Number(view?.dataset.entryProgress || 0), cameraDistance: Number(view?.dataset.cameraDistance || 0),
      multiplier: Number(view?.dataset.cameraMultiplier || 0), owner: view?.dataset.cameraOwner, controlsReady: view?.dataset.cameraControlsReady,
      canvas: view?.querySelector('canvas')?.dataset.qaIdentity };
  });
}
async function settle(page) {
  await wait(80);
  await page.waitForFunction(() => {
    const root = document.querySelector('[data-testid="studio-entry-preview"]'), scroll = document.querySelector('[data-testid="studio-entry-scroll"]');
    return root && scroll && root.dataset.seMoving === 'false' && Math.abs(Number(root.dataset.seOffset) - Number(root.dataset.seTarget)) <= 3 && Math.abs(scroll.scrollTop - Number(root.dataset.seTarget)) <= 2;
  });
}
async function seek(page, value) {
  await scroller(page).evaluate((element, progress) => { element.scrollTop = Number(element.closest('[data-testid="studio-entry-preview"]').dataset.seDistance) * progress; }, value);
  await settle(page);
}
async function ready(page) {
  await page.waitForFunction(() => {
    const model = document.querySelector('[data-testid="studio-entry-preview"] .dth-industrial-stage');
    return model?.dataset.phase === 'ready' && model.dataset.drawnProductId === model.dataset.productId && window.studioEntryQA?.draws > 0;
  }, null, { timeout: 90000 });
  const result = await sample(page); assert.ok(catalog.has(result.productId), 'Selected product is in the real dated catalog'); return result;
}
async function capture(page, name) {
  await wait(250);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 1, 'No horizontal overflow');
  const file = join(output, name + '.png'); await page.screenshot({ path: file, fullPage: true }); report.screenshots.push({ file, overflow });
}

async function desktop(viewport) {
  const label = `${viewport.width}x${viewport.height}`, { context, page, state } = await setup(viewport, { video: viewport.width === 1366 });
  try {
    const load = page.goto(target, { waitUntil: 'domcontentloaded' });
    await page.locator('[data-dth-ignition]').waitFor(); await capture(page, label + '-loading'); await load;
    await page.waitForFunction(() => document.querySelector('[data-dth-intro-state="complete"]'), null, { timeout: 18000 });
    await root(page).waitFor(); await capture(page, label + '-greeting-opening');
    const initial = await sample(page); assert.ok(initial.progress < .01); assert.equal(await page.locator('form.workshop-form').count(), 0);
    assert.ok(await page.getByText('Welcome to DTH.', { exact: false }).count() || await page.locator('[data-statement-word]').count());
    check(label + ' guest enters existing Loading then visible new greeting without an auth form', initial);
    const first = await ready(page), canvas = first.canvas;
    const initialRequests = state.requests.filter(item => item.asset);
    assert.ok(initialRequests.length >= 1 && initialRequests.every(item => item.path === catalog.get(first.productId).modelUrl), 'Initial asset preparation loads the selected product only');
    const times = await page.evaluate(() => window.studioEntryQA);
    assert.ok(times.firstModelRequestedAt !== null && times.firstModelRequestedAt <= times.loaderCompleteAt, 'First selected GLB begins before loader hands off');
    check(label + ' first authentic GLB is prepared during loading/intro; no full-catalog preload', { first, initialRequests, times });
    await seek(page, .35); await capture(page, label + '-greeting-read');
    const words = await page.locator('[data-statement-word]').evaluateAll(nodes => nodes.map(node => ({ reveal: Number(node.dataset.reveal), blur: getComputedStyle(node).filter })));
    assert.equal(words.length, 10); assert.ok(words.every(word => word.reveal > .995));
    const read = await sample(page); assert.equal(read.canvas, canvas); assert.ok(read.multiplier > 2.3);
    check(label + ' full ten-word greeting has a scroll read hold and a distant prepared camera', { read, words });
    await seek(page, .65); await capture(page, label + '-overlap'); const overlap = await sample(page);
    assert.equal(overlap.canvas, canvas); assert.ok(overlap.multiplier > 1 && overlap.multiplier < read.multiplier);
    assert.equal(overlap.controlsReady, 'false'); assert.equal(overlap.owner, 'entry');
    const transforms = await entry(page).evaluate(element => [element, element.parentElement].map(node => getComputedStyle(node).transform));
    assert.ok(transforms.every(value => value === 'none' || value.startsWith('matrix(1, 0, 0, 1,')), 'The stage is not CSS-scaled alongside its camera');
    check(label + ' greeting and product overlap while one camera-distance mechanism advances', { overlap, transforms });
    // Ordinary native wheel: response, stopping, reversal, with no wheel zoom handler.
    const box = await entry(page).boundingBox(); assert.ok(box);
    await page.mouse.move(box.x + box.width * .55, box.y + box.height * .5);
    const prevented = await page.evaluate(() => window.studioEntryQA.wheelPrevented);
    await page.mouse.wheel(0, 130); await wait(70); const advancing = await sample(page);
    assert.ok(advancing.offset > overlap.offset);
    await page.mouse.wheel(0, -100); await wait(70); const reversed = await sample(page);
    assert.ok(reversed.offset < advancing.offset, 'Reverse reacts from the displayed position without a queued move');
    await settle(page);
    assert.equal(await page.evaluate(() => window.studioEntryQA.wheelPrevented), prevented, 'Native wheel is not taken by the viewer');
    check(label + ' native wheel responds, reverses and settles without competing viewer zoom', { advancing, reversed, final: await sample(page) });
    await seek(page, 1); const landed = await ready(page); await capture(page, label + '-suspension');
    assert.ok(landed.interactive === 'true' && landed.controlsReady === 'true'); assert.ok(Math.abs(landed.multiplier - 1) < .015); assert.equal(landed.canvas, canvas);
    assert.equal(state.requests.filter(item => item.asset).length, initialRequests.length, 'No new GLB request at the section boundary');
    check(label + ' same canvas/model lands fully framed with product interaction enabled', landed);
    const before = await entry(page).locator('canvas').screenshot();
    await page.mouse.move(box.x + box.width * .5, box.y + box.height * .48); await page.mouse.down();
    await page.mouse.move(box.x + box.width * .65, box.y + box.height * .5, { steps: 12 }); await page.mouse.up(); await wait(200);
    const after = await entry(page).locator('canvas').screenshot();
    assert.notEqual(createHash('sha256').update(before).digest('hex'), createHash('sha256').update(after).digest('hex'));
    await productButton(page, 'Zoom in').click(); await productButton(page, 'Reset view').click();
    await productButton(page, 'View details').click(); const details = page.getByTestId('industrial-details'); await details.waitFor({ state: 'visible' }); await wait(350);
    assert.equal(await details.getByRole('link', { name: 'View in Shop', exact: true }).getAttribute('href'), '/products/' + catalog.get(landed.productId).slug);
    await capture(page, label + '-details'); await page.keyboard.press('Escape'); await details.waitFor({ state: 'hidden' });
    assert.ok(await productButton(page, 'View details').evaluate(node => node === document.activeElement));
    check(label + ' final drag/zoom/reset/details and matching Shop route work with Escape focus return');
    await productButton(page, 'Next product').click(); const next = await ready(page); assert.notEqual(next.productId, landed.productId); assert.equal(next.canvas, canvas);
    assert.equal(await root(page).locator('.se-product-information h3').innerText(), catalog.get(next.productId).name);
    await capture(page, label + '-next-product');
    check(label + ' manual product controls keep stage identity and real catalog selection paired', next);
    await seek(page, .35); assert.equal((await sample(page)).canvas, canvas); await capture(page, label + '-reverse-greeting');
    await seek(page, 1); await ready(page); assert.equal((await sample(page)).productId, next.productId);
    assert.equal(await page.evaluate(() => window.studioEntryQA.maximumStageCanvases), 1);
    check(label + ' reverse scroll restores greeting without replacing the selected product/canvas');
    await scroller(page).focus(); await page.keyboard.press('Home'); await settle(page); assert.ok((await sample(page)).progress < .01);
    await page.keyboard.press('End'); await settle(page); assert.ok((await sample(page)).progress >= .995);
    check(label + ' native keyboard Home/End reaches both ends without wheel capture');
    await page.goto(origin + '/welcome-auth-preview.html', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('welcome-auth-preview').waitFor();
    await page.goBack({ waitUntil: 'domcontentloaded' }); await root(page).waitFor(); await ready(page); await settle(page);
    const returned = await sample(page); assert.equal(returned.productId, next.productId); assert.ok(returned.progress >= .995);
    assert.equal(await page.locator('[data-dth-ignition]').count(), 0);
    await page.reload({ waitUntil: 'domcontentloaded' }); await root(page).waitFor(); await ready(page); await settle(page);
    const reloaded = await sample(page); assert.equal(reloaded.productId, next.productId); assert.ok(reloaded.progress >= .995);
    assert.equal(await page.locator('[data-dth-ignition]').count(), 0);
    check(label + ' actual route leave/back and reload restore product/progress without repeating Loading', { returned, reloaded });
    await root(page).locator('[data-category="tires"]').click();
    await root(page).getByRole('heading', { name: 'No products here yet.', exact: true }).waitFor();
    assert.ok(await productButton(page, 'Next product').isDisabled());
    await capture(page, label + '-empty-category');
    await root(page).locator('[data-category="suspension"]').click(); const restoredCategory = await ready(page);
    assert.equal(catalog.get(restoredCategory.productId).category, 'suspension');
    check(label + ' an empty category is explicit and returning to Suspension restores a valid real model', restoredCategory);
  } finally { await closeContext(context, page, viewport.width === 1366 ? 'loading-greeting-suspension-reverse' : null); }
}

async function publicApiAndFailure() {
  await scenario('Public API source / API failure', async () => {
    const { context, page, state } = await setup({ width: 1366, height: 768 }, { label: 'public-api' }); let fail = true;
    try {
      await context.route('**/api/shop/products', route => fail
        ? route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Isolated public catalog unavailable' }) }) : route.fallback());
      await open(page, origin + '/studio-entry-preview.html'); await seek(page, 1);
      await root(page).getByRole('heading', { name: 'Collection unavailable', exact: true }).waitFor();
      assert.equal(await stage(page).getAttribute('data-drawn-product-id'), null);
      await capture(page, 'public-api-unavailable');
      fail = false; await root(page).getByRole('button', { name: 'Retry catalog', exact: true }).click();
      const recovered = await ready(page); assert.ok(recovered.progress >= .995);
      const sourceLabel = root(page).locator('.dth-industrial-data-source');
      assert.ok((await sourceLabel.innerText()).includes('Live public catalog API')); assert.ok(await sourceLabel.isVisible());
      assert.ok(state.requests.some(item => item.path === '/api/shop/products' && item.status === 200));
      assert.equal(state.requests.filter(item => item.path === '/api/shop/vehicles').length, 0, 'Public product entry has no vehicle dependency');
      await capture(page, 'live-public-api-recovered');
      report.fixtureCases.push({ kind: 'public-api-503', scope: 'Browser-only503 restored to genuine public endpoint on disposable current backend with dated catalog seed' });
      check('Public product endpoint works as guest; failed API remains honest and Retry retains final progress without a vehicle dependency', { recovered, requests: state.requests });
      await seek(page, .5); await page.mouse.move(1040, 425);
      const forwardStart = Date.now(); await page.mouse.wheel(0, 200); await wait(70); const forwardResponse = await sample(page); await settle(page);
      const forwardStop = Date.now() - forwardStart, stopped = await sample(page);
      const reverseStart = Date.now(); await page.mouse.wheel(0, -160); await wait(70); const reverseResponse = await sample(page); await settle(page);
      const reverseStop = Date.now() - reverseStart, stoppedReverse = await sample(page);
      assert.ok(forwardResponse.offset > recovered.distance * .5 && reverseResponse.offset < stopped.offset);
      assert.ok(forwardStop < 1500 && reverseStop < 1500, 'Scroll settles within a short bounded interval');
      await wait(300); const held = await sample(page); assert.ok(Math.abs(held.offset - stoppedReverse.offset) < .3);
      check('Measured ordinary-wheel response and settling on the current public API composition', {
        observationMs: 70, forwardSettledMs: forwardStop, reverseSettledMs: reverseStop,
        forwardResponse, stopped, reverseResponse, stoppedReverse, after300ms: held,
        caveat: 'Chrome automation on this machine; not an FPS or physical trackpad benchmark' });
    } finally { await closeContext(context, page); }
  });
}

async function slowAndFailedModels() {
  await scenario('Late GLB readiness', async () => {
    const { context, page } = await setup({ width: 1366, height: 768 }, { label: 'slow-glb-fixture' });
    try {
      await context.route('**/*.glb*', async route => { await wait(8000); await route.continue(); });
      await open(page); await seek(page, 1); const pending = await sample(page); assert.equal(pending.modelPhase, 'loading');
      await capture(page, 'slow-glb-at-suspension'); const late = await ready(page);
      assert.ok(late.progress >= .995 && Math.abs(late.multiplier - 1) < .015); assert.equal(await page.locator('[data-dth-ignition]').count(), 0);
      report.fixtureCases.push({ kind: 'slow-glb', scope: 'Browser-only 8-second GLB response latency; original file unchanged', pending, late });
      check('A slow first GLB does not block greeting/page progress and appears at current final camera state', late);
    } finally { await closeContext(context, page); }
  });
  for (const kind of ['404', 'invalid']) await scenario('GLB ' + kind + ' / Retry', async () => {
    const { context, page } = await setup({ width: 1366, height: 768 }, { label: 'glb-' + kind + '-fixture' }); let fail = true;
    try {
      await context.route('**/*.glb*', route => fail ? route.fulfill(kind === '404'
        ? { status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Isolated GLB transport fixture' }) }
        : { status: 200, contentType: 'model/gltf-binary', body: Buffer.from('Isolated invalid GLB fixture. Original bytes untouched.') }) : route.continue());
      await open(page); await page.waitForFunction(() => document.querySelector('.dth-industrial-stage')?.dataset.phase === 'error');
      const focusTargets = [];
      for (let index = 0; index < 10; index++) { await page.keyboard.press('Tab'); focusTargets.push(await page.evaluate(() => document.activeElement?.textContent?.trim())); }
      assert.ok(focusTargets.every(label => label !== 'Retry 3D'), 'Hidden loading-error controls are outside the intro Tab order');
      assert.ok(await stage(page).getByRole('button', { name: 'Retry 3D', exact: true }).evaluate(button => !!button.closest('[inert]')));
      check('GLB ' + kind + ' hidden Retry is excluded from the genuine browser Tab order until handoff', focusTargets);
      await seek(page, 1);
      assert.equal(await stage(page).getAttribute('data-drawn-product-id'), null); await capture(page, 'glb-' + kind + '-error-at-suspension');
      fail = false; await productButton(page, 'Retry 3D').click(); const recovered = await ready(page); assert.ok(recovered.progress >= .995);
      report.fixtureCases.push({ kind: 'glb-' + kind, scope: 'Browser-only failed responses restored before Retry; source GLB unchanged', recovered });
      check('GLB ' + kind + ' has an honest Retry path; real recovery preserves intro progress', recovered);
    } finally { await closeContext(context, page); }
  });
}

async function deepLinksReducedAndAuth() {
  await scenario('Main private route guards', async () => {
    const { context, page, state } = await setup({ width: 1366, height: 768 }, { label: 'main-private-route-guards' });
    try {
      for (const path of ['/account', '/admin']) {
        await page.goto(origin + path, { waitUntil: 'domcontentloaded' });
        if (path === '/admin') {
          await page.getByRole('heading', { name: 'Administrator access required.', exact: true }).waitFor();
          assert.equal(await page.getByRole('link', { name: 'Go to account', exact: true }).getAttribute('href'), '/account');
          const privateStatus = await page.evaluate(async () => (await fetch('/api/shop/admin/products', { credentials: 'include' })).status); assert.equal(privateStatus, 401);
          await capture(page, 'guest-main-admin-guard');
          check('Guest main /admin renders its existing Administrator access required guard with Account link and API401', { url: page.url(), privateStatus });
          continue;
        }
        const form = page.locator('form.workshop-form[aria-label="Sign in"]');
        try { await page.locator('.workshop-auth-header').waitFor({ state: 'attached', timeout: 6000 }); }
        catch (error) { await capture(page, 'guest-main-' + path.slice(1) + '-observed'); report.fixtureCases.push({ kind: 'main-route-observation', path, text: await page.locator('body').innerText(), requests: state.requests }); throw error; }
        const enter = page.locator('button.workshop-enter'); if (await enter.isVisible()) await enter.click();
        try { await form.waitFor({ state: 'visible', timeout: 12000 }); }
        catch (error) { await capture(page, 'guest-main-' + path.slice(1) + '-observed'); report.fixtureCases.push({ kind: 'main-route-observation', path, text: await page.locator('body').innerText(), requests: state.requests }); throw error; }
        assert.equal(await form.locator('[name="email"]').count(), 1); assert.equal(await form.locator('[name="password"]').count(), 1);
        assert.ok(state.requests.some(item => item.path === '/api/shop/auth/me' && [200, 401].includes(item.status)));
        const privateStatus = await page.evaluate(async () => (await fetch('/api/shop/account/profile', { credentials: 'include' })).status); assert.equal(privateStatus, 401);
        await capture(page, 'guest-main-' + path.slice(1) + '-guard');
        check('Guest main ' + path + ' renders the existing real Sign in guard, without exposing its private route', { url: page.url(), formLabel: await form.getAttribute('aria-label'), privateStatus });
      }
    } finally { await closeContext(context, page); }
  });
  await scenario('Product deep link / reduced motion', async () => {
    const { context, page } = await setup({ width: 1366, height: 768 }, { reduced: true, label: 'deep-reduced' });
    try {
      await open(page, target + '&product=profender'); await ready(page); await settle(page); const selected = await sample(page);
      assert.equal(selected.productId, 'profender'); assert.ok(selected.progress >= .995); assert.ok(Math.abs(selected.multiplier - 1) < .015);
      await capture(page, 'deep-product-reduced-motion'); await seek(page, .35); assert.ok((await sample(page)).progress < .36);
      check('A validated product deep link enters its product directly; reduced motion remains reversible', selected);
    } finally { await closeContext(context, page); }
  });
  await scenario('Deep link history restoration', async () => {
    const { context, page } = await setup({ width: 1366, height: 768 }, { label: 'deep-history' });
    try {
      await open(page, target + '&product=profender'); await ready(page); await settle(page); assert.equal((await sample(page)).productId, 'profender');
      await productButton(page, 'Next product').click(); const changed = await ready(page); assert.notEqual(changed.productId, 'profender');
      await seek(page, .35); const before = await sample(page);
      await page.reload({ waitUntil: 'domcontentloaded' }); await root(page).waitFor(); await ready(page); await settle(page);
      const restored = await sample(page); report.fixtureCases.push({ kind: 'deep-link-history', changed, before, restored });
      assert.equal(restored.productId, changed.productId); assert.ok(Math.abs(restored.progress - before.progress) < .005, JSON.stringify({ before, restored }));
      assert.equal(await page.locator('[data-dth-ignition]').count(), 0); await capture(page, 'deep-link-restored-history');
      check('After a fresh valid deep link, product change plus reverse scroll/reload restores current context instead of forcing the original query', { changed, before, restored });
    } finally { await closeContext(context, page); }
  });
  await scenario('Auth return and private guards', async () => {
    const { context, page } = await setup({ width: 1366, height: 768 }, { label: 'auth-private-api' });
    try {
      await open(page, target + '&product=profender'); const selected = await ready(page); await settle(page);
      const guest = await page.evaluate(async () => {
        const results = await Promise.all(['/api/shop/account/profile','/api/shop/admin/products'].map(async path => ({ path, status: (await fetch(path, { credentials: 'include' })).status })));
        return results;
      });
      assert.ok(guest.every(result => result.status === 401));
      check('Guest Studio remains public while current private Account/Admin API guards return401', guest);
      await root(page).getByRole('button', { name: 'Sign in', exact: true }).click();
      const auth = page.getByTestId('welcome-auth-preview'); await auth.waitFor({ state: 'visible' });
      await page.getByRole('button', { name: 'Back to Studio', exact: true }).click(); await auth.waitFor({ state: 'hidden' });
      assert.ok(await root(page).getByRole('button', { name: 'Sign in', exact: true }).evaluate(node => node === document.activeElement), 'Back to Studio restores focus to its opener');
      assert.equal((await sample(page)).canvas, selected.canvas);
      check('Closing optional Auth returns focus and the original Studio Canvas without a loader');
      await root(page).getByRole('button', { name: 'Sign in', exact: true }).click(); await auth.waitFor({ state: 'visible' });
      const enterButton = auth.locator('button.workshop-enter'); if (await enterButton.isVisible()) await enterButton.click();
      const register = auth.locator('[data-workshop-mode="register"]'); await register.waitFor({ state: 'visible' }); await register.click();
      await page.waitForFunction(() => document.querySelector('form.workshop-form')?.getAttribute('aria-label') === 'Create a new account');
      const form = auth.locator('form.workshop-form');
      await form.locator('[name="email"]').fill(testEmail); await form.locator('[name="password"]').fill(testPassword); await form.locator('[name="confirmPassword"]').fill(testPassword);
      const response = page.waitForResponse(value => new URL(value.url()).pathname === '/api/shop/auth/register' && value.request().method() === 'POST');
      await form.locator('button[type="submit"]').click(); assert.equal((await response).status(), 201);
      await auth.waitFor({ state: 'hidden' }); await settle(page); const restored = await ready(page);
      assert.equal(restored.productId, selected.productId); assert.equal(restored.canvas, selected.canvas); assert.ok(Math.abs(restored.progress - selected.progress) < .01);
      assert.equal(await page.locator('[data-dth-ignition]').count(), 0);
      const session = await page.evaluate(async () => { const response = await fetch('/api/shop/auth/me', { credentials: 'include' }); const body = await response.json(); return { status: response.status, userId: body.user?.id, role: body.user?.role }; });
      assert.equal(session.status, 200); assert.ok(session.userId); assert.equal(session.role, 'customer');
      const denied = await page.evaluate(async () => (await fetch('/api/shop/admin/products', { credentials: 'include' })).status); assert.equal(denied, 403);
      await capture(page, 'verified-auth-return-to-studio');
      check('Existing Auth registers against actual private backend then resumes the same Studio product/canvas/progress; customer Admin403 preserved', { restored, session, adminStatus: denied });
    } finally { await closeContext(context, page); }
  });
}

async function walkthroughVideo() {
  await scenario('Native wheel walkthrough recording', async () => {
    const { context, page } = await setup({ width: 1366, height: 768 }, { video: true, label: 'native-wheel-video' });
    try {
      const started = Date.now(), timeline = [{ name: 'Loading', timeSeconds: .85 }];
      const mark = async (name, back = 0) => timeline.push({ name, timeSeconds: (Date.now() - started - back) / 1000, state: await sample(page) });
      await open(page); await ready(page); await wait(1000);
      await mark('Greeting opening', 400);
      await page.mouse.move(1040, 425);
      async function wheelTowards(destination) {
        const current = await sample(page), direction = Math.sign(destination - current.progress);
        for (let index = 0; index < 28; index++) {
          const state = await sample(page);
          if (direction > 0 ? state.target / state.distance >= destination : state.target / state.distance <= destination) break;
          await page.mouse.wheel(0, direction * 70); await wait(180);
        }
        await settle(page);
      }
      await wheelTowards(.35); await wait(1200); await mark('Greeting read', 600);
      await wheelTowards(.66); await wait(1000); await mark('Greeting and Suspension overlap', 500);
      const advanced = await sample(page); await wheelTowards(.48); const reversed = await sample(page);
      assert.ok(reversed.progress < advanced.progress); await wait(800); await mark('Partial reverse', 400);
      await wheelTowards(1); await ready(page); assert.ok((await sample(page)).progress >= .995); await wait(1400); await mark('Final Suspension', 700);
      await wheelTowards(.35); await wait(1000); await mark('Reverse to greeting', 500);
      await writeFile(join(output, 'native-wheel-timeline.json'), JSON.stringify(timeline, null, 2));
      check('A continuous genuine DTH recording shows Loading, greeting, normal native wheel, pause, overlap, reversal, Suspension and reverse');
    } finally { await closeContext(context, page, 'native-wheel-loading-greeting-suspension-reverse'); }
  });
}

async function mediaEvidence() {
  await scenario('Media evidence', async () => {
    const file = join(output, 'native-wheel-loading-greeting-suspension-reverse.webm');
    assert.ok(existsSync(file), 'Run the native wheel recording first');
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } }); contexts.add(context);
    const page = await context.newPage();
    try {
      const url = origin + '/studio-entry-qa-media.html';
      await page.route(url, route => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><title>Local DTH recording frame extraction</title><video preload="auto" muted></video>' }));
      await page.goto(url); const sourceURL = origin + '/@fs/' + file.replaceAll('\\', '/');
      const metadata = await page.evaluate(async source => {
        const video = document.querySelector('video'); video.src = source;
        await new Promise((resolve, reject) => { video.onloadedmetadata = resolve; video.onerror = () => reject(new Error('Recorded WebM could not decode')); setTimeout(() => reject(new Error('Recorded WebM metadata timeout')), 15000); });
        if (!Number.isFinite(video.duration)) {
          video.currentTime = 1e10;
          await new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error('Recorded WebM duration timeout')), 15000); video.ontimeupdate = () => { if (Number.isFinite(video.duration)) { clearTimeout(timer); video.ontimeupdate = null; resolve(); } }; });
        }
        return { durationSeconds: video.duration, width: video.videoWidth, height: video.videoHeight };
      }, sourceURL);
      const frames = [];
      const timelineFile = join(output, 'native-wheel-timeline.json');
      const timeline = existsSync(timelineFile) ? JSON.parse(await readFile(timelineFile, 'utf8')) : [.04, .18, .34, .48, .63, .83, .96].map(fraction => ({ name: 'DTH recording', timeSeconds: metadata.durationSeconds * fraction }));
      for (const [index, mark] of timeline.entries()) {
        const time = Math.max(.01, Math.min(metadata.durationSeconds - .1, mark.timeSeconds)), fraction = time / metadata.durationSeconds;
        const data = await page.evaluate(async time => {
          const video = document.querySelector('video'); video.currentTime = time;
          await new Promise((resolve, reject) => { video.onseeked = resolve; setTimeout(() => reject(new Error('Recorded WebM seek timeout')), 10000); });
          const canvas = document.createElement('canvas'); canvas.width = video.videoWidth; canvas.height = video.videoHeight;
          canvas.getContext('2d').drawImage(video, 0, 0); return canvas.toDataURL('image/png').split(',')[1];
        }, time);
        const path = join(output, `recording-frame-${String(index + 1).padStart(2, '0')}.png`);
        await writeFile(path, Buffer.from(data, 'base64')); frames.push({ name: mark.name, fraction, timeSeconds: Number(time.toFixed(2)), path, data });
      }
      const contact = await page.evaluate(async frames => {
        const width = 683, height = 384, label = 32, canvas = document.createElement('canvas'); canvas.width = width * 2; canvas.height = (height + label) * 4;
        const ctx = canvas.getContext('2d'); ctx.fillStyle = '#020617'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        for (let index = 0; index < frames.length; index++) {
          const frame = frames[index], image = new Image(); image.src = 'data:image/png;base64,' + frame.data; await image.decode();
          const x = index % 2 * width, y = Math.floor(index / 2) * (height + label); ctx.drawImage(image, x, y, width, height);
          ctx.fillStyle = '#e8eef8'; ctx.font = '16px sans-serif'; ctx.fillText(frame.name + ' · ' + frame.timeSeconds + ' seconds', x + 12, y + height + 23);
        }
        return canvas.toDataURL('image/png').split(',')[1];
      }, frames);
      const contactFile = join(output, 'recording-contact-sheet.png'); await writeFile(contactFile, Buffer.from(contact, 'base64'));
      report.media = { file, ...metadata, frames: frames.map(({ data, ...frame }) => frame), contactFile, extraction: 'Decoded actual final WebM in local Chrome; canvas crops only, no generated imagery' };
      await writeFile(join(output, 'recording-metadata.json'), JSON.stringify(report.media, null, 2));
      check('Final DTH native-wheel WebM decodes, with timestamped extracted frames/contact sheet', report.media);
    } finally { await closeContext(context, page); }
  });
}

await mkdir(output, { recursive: true });
try {
  assert.equal((await fetch(target, { signal: AbortSignal.timeout(10000) })).status, 200);
  if (only !== 'Media evidence') {
    api = await startDesktopTestApi({ apiPort: 0 });
    report.backend = { disposable: api.disposable, port: api.port, mongoPort: api.mongoPort, providerDisabled: api.providerDisabled };
  }
  browser = await chromium.launch({ executablePath: process.env.DTH_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  await scenario('Laptop1366×768', () => desktop({ width: 1366, height: 768 }));
  await scenario('Desktop1920×1080', () => desktop({ width: 1920, height: 1080 }));
  await slowAndFailedModels(); await publicApiAndFailure(); await deepLinksReducedAndAuth(); await walkthroughVideo(); await mediaEvidence();
  assert.equal(report.writes.length, 0, 'No mutation outside isolated auth'); assert.equal(report.pageErrors.length, 0, 'No uncaught JavaScript errors');
  report.pass = report.failures.length === 0;
} catch (error) { report.failures.push({ name: 'Runner', message: error.message, stack: error.stack }); }
finally {
  for (const context of contexts) await context.close().catch(() => {});
  await browser?.close(); report.cleanup.browserClosed = true;
  try { await api?.close(); report.cleanup.privateApiAndMongoClosed = true; }
  catch (error) { report.cleanup.error = error.message; report.pass = false; }
  const encodedReport = JSON.stringify({ ...report, focused: only || false }, null, 2);
  await writeFile(join(output, only ? 'browser-report-focused.json' : 'browser-report.json'), encodedReport);
  if (only) await writeFile(join(output, 'browser-report-focused-' + only.replace(/[^a-z0-9]+/ig, '-').toLowerCase() + '.json'), encodedReport);
  console.log(JSON.stringify({ pass: report.pass, checks: report.checks.length, failures: report.failures, cleanup: report.cleanup, output }, null, 2));
}
if (!report.pass) process.exitCode = 1;
