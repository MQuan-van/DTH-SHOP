/** Real React/GLB carousel QA. Browser API responses are isolated read-only fixtures.
 * No source geometry, materials, Admin settings, credentials or backend data are changed.
 * Run with DTH_SHOWROOM_EVIDENCE and optionally --desktop, --mobile, --edge or --record.
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { createServer as portProbe } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import viteConfig from '../../frontend/vite.config.mjs';
import { DEFAULT_EXPERIENCE } from '../../shared/experience.mjs';
import { spatialCatalog25 } from '../../frontend/src/experience/spatial25/spatial25.logic.mjs';
import { STATEMENT_INTRO25 } from '../../frontend/src/experience/spatial25/statement-intro25.logic.mjs';

const require = createRequire(import.meta.url);
const bundled = join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || (existsSync(bundled) ? bundled : 'playwright'));
const output = process.env.DTH_SHOWROOM_EVIDENCE;
assert.ok(output, 'Set DTH_SHOWROOM_EVIDENCE to an evidence directory.');
await mkdir(output, { recursive: true });
const desktop = { width: 1440, height: 900 }, mobile = { width: 390, height: 844 }, laptop = { width: 1366, height: 768 };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const snapshotPath = process.env.DTH_SHOWROOM_SNAPSHOT || join(homedir(), '.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/gallery-rhythm-20261130/catalog-readonly-snapshot.json');
const snapshot = JSON.parse(await readFile(snapshotPath, 'utf8'));
await writeFile(join(output, 'catalog-readonly-snapshot.json'), JSON.stringify(snapshot, null, 2));
const products = spatialCatalog25(snapshot.products), user = { id: 'showroom-carousel-isolated', email: 'showroom-carousel@example.test', role: 'customer',
  garageVehicleIds: [], garageRevision: 0, savedVehicleId: null, createdAt: '2026-01-01T00:00:00.000Z' };
assert.ok(products.length > 1);
const rootSelector = '[data-studio="spatial25"][data-live="true"]';
const carouselSelector = '[data-showroom-carousel]';
const root = page => page.locator(rootSelector), carousel = page => page.locator(carouselSelector);
const nav = (page, direction) => carousel(page).getByRole('button', { name: direction === 1 ? /next/i : /previous/i }).first();

async function assets() {
  return Promise.all(products.map(async product => {
    const path = fileURLToPath(new URL(`../../frontend/public${product.modelUrl.split('?')[0]}`, import.meta.url));
    const bytes = await readFile(path);
    assert.equal(bytes.readUInt32LE(0), 0x46546c67, `${product.id} must use an actual GLB.`);
    assert.equal(bytes.readUInt32LE(4), 2); assert.equal(bytes.readUInt32LE(8), bytes.length);
    return { id: product.id, url: product.modelUrl, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  }));
}

async function fixture(browser, base, options = {}) {
  const viewport = options.viewport || desktop, records = options.records || snapshot.products;
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', reducedMotion: options.reduced ? 'reduce' : 'no-preference',
    hasTouch: viewport.width < 600, isMobile: viewport.width < 600,
    ...(options.video ? { recordVideo: { dir: output, size: viewport } } : {}) });
  const evidence = { errors: [], consoleErrors: [], warnings: [], unexpected: [], writes: [], external: [], glbs: [], failedGLBs: [] };
  await context.addInitScript(userId => {
    sessionStorage.setItem('dth.ignition.seen.v1', '1');
    sessionStorage.setItem(`dth.story.visited.v1:api:${encodeURIComponent(userId)}`, '1');
    window.showroomQA = { canvasIds: new WeakMap(), nextId: 1, maxCanvases: 0, draws: 0, detachedDraws: 0, clears: [], measuring: false, longTasks: [] };
    try { new PerformanceObserver(list => window.showroomQA.longTasks.push(...list.getEntries().map(e => ({ start: e.startTime, duration: e.duration })))).observe({ type: 'longtask', buffered: true }); } catch {}
    const owned = new WeakSet();
    new MutationObserver(() => { window.showroomQA.maxCanvases = Math.max(window.showroomQA.maxCanvases, document.querySelectorAll('[data-studio="spatial25"] canvas').length); }).observe(document, { subtree: true, childList: true });
    for (const name of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
      const proto = window[name]?.prototype; if (!proto) continue;
      for (const method of ['drawArrays', 'drawElements']) {
        const original = proto[method]; proto[method] = function (...args) {
          if (this.canvas.closest('[data-studio="spatial25"]')) owned.add(this.canvas);
          if (owned.has(this.canvas)) { window.showroomQA.draws++; if (!this.canvas.isConnected) window.showroomQA.detachedDraws++; }
          return original.apply(this, args);
        };
      }
      const original = proto.clear; proto.clear = function (...args) {
        if (window.showroomQA.measuring && this.canvas.closest('[data-studio="spatial25"]')) window.showroomQA.clears.push(performance.now());
        return original.apply(this, args);
      };
    }
  }, user.id);
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== base.origin) { evidence.external.push(url.origin); return route.abort(); }
    if (url.pathname.endsWith('.glb')) {
      evidence.glbs.push(url.pathname);
      if (options.failModel === url.pathname) { evidence.failedGLBs.push(url.pathname); return route.fulfill({ status: 503, body: 'Isolated QA asset failure.' }); }
      if (options.delayModel === url.pathname) await wait(1800);
    }
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (request.method() !== 'GET') { evidence.writes.push(`${request.method()} ${url.pathname}`); return route.fulfill({ status: 405, json: {} }); }
    const responses = {
      '/api/shop/auth/me': { user, csrf: 'isolated-showroom-csrf' },
      '/api/shop/products': { data: records }, '/api/shop/vehicles': { data: snapshot.vehicles },
      '/api/shop/ai-assets/models': { data: snapshot.models || {} },
      '/api/shop/chat/conversations': { data: [] }, '/api/shop/account/builds': { data: [] },
      '/api/shop/account/garage': { user, garage: { vehicleIds: [], defaultVehicleId: null, revision: 0 } },
      '/api/shop/experience/home': { data: { config: { ...DEFAULT_EXPERIENCE, productId: records.find(p => p.id === 'ohlins')?.id || records[0]?.id || 'ohlins' }, version: 1 } },
    };
    if (url.pathname === '/api/shop/chat/events') return route.fulfill({ status: 204 });
    if (responses[url.pathname]) return route.fulfill({ json: responses[url.pathname] });
    evidence.unexpected.push(url.pathname); return route.fulfill({ status: 404, json: {} });
  });
  evidence.pageCreatedAt = Date.now();
  const page = await context.newPage(); page.setDefaultTimeout(30000);
  page.on('pageerror', error => evidence.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') evidence.consoleErrors.push(message.text()); else if (message.type() === 'warning') evidence.warnings.push(message.text()); });
  return { page, context, evidence };
}

async function read(page) {
  return page.evaluate(({ rootSelector, carouselSelector }) => {
    const root = document.querySelector(rootSelector), el = document.querySelector(carouselSelector), stage = root?.querySelector('.s25-stage-canvas'), canvas = stage?.querySelector('canvas');
    const parse = value => { try { return JSON.parse(value); } catch { return null; } };
    const rect = node => { const r = node?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom } : null; };
    const id = node => { if (!node) return null; const qa = window.showroomQA; if (!qa.canvasIds.has(node)) qa.canvasIds.set(node, qa.nextId++); return qa.canvasIds.get(node); };
    const gl = canvas?.getContext('webgl2'), debug = gl?.getExtension('WEBGL_debug_renderer_info');
    const info = root?.querySelector('[data-carousel-panel], .dsp25-callout');
    return { now: performance.now(), scrollY, viewport: { width: innerWidth, height: innerHeight, devicePixelRatio }, raster: canvas ? { width: canvas.width, height: canvas.height } : null, overflow: document.documentElement.scrollWidth - innerWidth,
      root: { ...root?.dataset }, carousel: { ...el?.dataset }, stage: { ...stage?.dataset }, canvasId: id(canvas), canvases: root?.querySelectorAll('canvas').length || 0,
      palette: root ? Object.fromEntries(['top', 'mid', 'floor'].map(key => [key, getComputedStyle(root).getPropertyValue(`--showroom-${key}`).trim()])) : null,
      models: parse(stage?.dataset.carouselModels || stage?.dataset.showroomModels || stage?.dataset.galleryModels) || [],
      displayRect: parse(stage?.dataset.showroomDisplayRect), reference: parse(stage?.dataset.showroomReference), tier: stage?.dataset.showroomTier,
      camera: parse(canvas?.dataset.spatialCamera25), control: parse(canvas?.dataset.carouselControl25 || canvas?.dataset.galleryControl25),
      gpu: debug ? { vendor: gl.getParameter(debug.UNMASKED_VENDOR_WEBGL), renderer: gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) } : null,
      graphicsError: gl?.getError(),
      geometry: { hero: rect(root?.querySelector('.dsp25-hero')), carousel: rect(el), canvas: rect(canvas), panel: rect(info), headline: rect(root?.querySelector('[data-carousel-headline]')),
        previous: rect(el?.querySelector('[aria-label="Previous product"]')), next: rect(el?.querySelector('[aria-label="Next product"]')) },
      panel: info ? { text: info.textContent.replace(/\s+/g, ' ').trim(), data: { ...info.dataset }, inert: info.inert || !!info.closest('[inert]'), hrefs: [...info.querySelectorAll('a')].map(a => ({ text: a.textContent, href: a.getAttribute('href'), disabled: a.getAttribute('aria-disabled'), tabIndex: a.tabIndex })),
        buttons: [...info.querySelectorAll('button')].map(b => ({ text: b.textContent, label: b.getAttribute('aria-label'), disabled: b.disabled, pressed: b.getAttribute('aria-pressed') })) } : null,
      qa: { maxCanvases: window.showroomQA.maxCanvases, draws: window.showroomQA.draws, detachedDraws: window.showroomQA.detachedDraws },
      bodyOverflow: getComputedStyle(document.body).overflowY, htmlOverflow: getComputedStyle(document.documentElement).overflowY };
  }, { rootSelector, carouselSelector });
}
const indexOf = state => Number(state.carousel.carouselIndex ?? state.carousel.activeIndex ?? state.carousel.index);
const progressOf = state => Number(state.carousel.carouselProgress ?? state.root.carouselProgress ?? state.carousel.progress);
const moving = state => String(state.carousel.carouselMoving ?? state.carousel.moving) === 'true';
const activeId = state => state.carousel.carouselProduct ?? state.carousel.activeProductId ?? state.carousel.productId ?? state.stage.displayProduct;
async function shot(page, name) { await page.screenshot({ path: join(output, `${name}.png`) }); }
async function seek(page, p) {
  await page.evaluate(p => {
    const runway = document.querySelector('.dsp25-motion-runway');
    if (runway) scrollTo({ top: (p === 1 ? Math.ceil : Math.round)(Number(runway.dataset.galleryStart) + Number(runway.dataset.galleryDistance) * p), behavior: 'instant' });
  }, p);
  if (await page.locator('.dsp25-motion-runway').count()) await page.waitForFunction(p => Math.abs(Number(document.querySelector('[data-studio="spatial25"]').dataset.galleryProgress) - p) < .0003, p);
  await wait(100);
  if (p === 1 && await page.locator('.dsp25-motion-runway').count()) {
    // Resize/font/scrollbar measurements may finish after the first seek. Start
    // tests from the exact completed native endpoint, never a tolerance below1.
    for (let attempt = 0; attempt < 3; attempt++) {
      if (await root(page).getAttribute('data-gallery-complete') === 'true') break;
      await page.evaluate(() => { const runway = document.querySelector('.dsp25-motion-runway'); scrollTo({ top: Math.ceil(Number(runway.dataset.galleryStart) + Number(runway.dataset.galleryDistance)) + 2, behavior: 'instant' }); }); await wait(220);
    }
    await root(page).and(page.locator('[data-gallery-complete="true"]')).waitFor();
  }
  return read(page);
}
async function open(page, base, { empty = false } = {}) {
  await page.goto(base.href, { waitUntil: 'domcontentloaded' }); await root(page).waitFor();
  await root(page).and(page.locator('[data-allowed="true"]')).waitFor({ timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  if (!empty) await page.locator('.s25-stage-canvas').waitFor({ timeout: 60000 });
  await seek(page, 1); await carousel(page).waitFor();
}
async function settle(page, { timeout = 120000, allowError = false } = {}) {
  await page.waitForFunction(({ sel, allowError }) => {
    const el = document.querySelector(sel), stage = document.querySelector('[data-studio="spatial25"] .s25-stage-canvas');
    if (!el || (el.dataset.carouselMoving ?? el.dataset.moving) !== 'false') return false;
    if (stage?.dataset.phase === 'error' && stage.dataset.displayProduct === el.dataset.carouselProduct) {
      if (allowError) return true;
      throw new Error(document.querySelector('.dsp25-showroom-error')?.textContent || `Actual GLB failed for ${el.dataset.carouselProduct}.`);
    }
    if (el.dataset.ready !== 'true') return false;
    const models = JSON.parse(stage?.dataset.showroomModels || '[]'), id = el.dataset.carouselProduct;
    return models.some(model => model.id === id && model.ready && model.visible && model.rendered && Math.abs(model.offset) < .001);
  }, { sel: carouselSelector, allowError }, { timeout });
  await wait(80); return read(page);
}
function clean(evidence) {
  assert.deepEqual(evidence.writes, []); assert.deepEqual(evidence.unexpected, []); assert.deepEqual(evidence.errors, []);
  assert.deepEqual(evidence.consoleErrors.filter(message => /shader error|validate_status|framebuffer.*incomplete|invalid_(?:operation|enum|value)/i.test(message)), [], 'Real GL shader/framebuffer errors are not allowed.');
}
function layout(state) {
  assert.ok(state.overflow <= 1, `Horizontal overflow: ${state.overflow}px`);
  assert.equal(state.canvases, 1); assert.equal(state.qa.maxCanvases, 1); assert.equal(state.qa.detachedDraws, 0);
  assert.ok(!/hidden|clip/.test(state.bodyOverflow)); assert.ok(!/hidden|clip/.test(state.htmlOverflow));
  assert.ok(state.geometry.headline?.width > state.geometry.canvas.width * .55 && state.geometry.headline.height > 24, 'RIDE OUT retains its large reference headline bounds.');
  assert.equal(state.graphicsError, 0); assert.ok(Number(state.stage.residentCount) <= 8);
  assert.ok(Number(state.stage.showroomRegistryCount) <= 8, 'Actual loaded registry remains bounded.');
  const centre = state.models.find(model => model.id === activeId(state) && model.showroom && model.visible);
  if (!moving(state) && state.carousel.inspect !== 'true') {
    assert.ok(centre?.ready && centre.rendered && centre.bounds, 'A settled slide must contain its rendered real active GLB and measured bounds.');
    assert.equal(state.stage.showroomCameraOwner, 'carousel');
    assert.ok(Math.abs(centre.offset) < .001); assert.ok(centre.blur < .001, 'Active original GLB remains sharp.');
    const b = centre.bounds, display = state.displayRect;
    assert.ok(display && [display.left, display.right, display.top, display.bottom].every(Number.isFinite), 'The real renderer exposes the active reference-tier fitting window.');
    assert.ok(display.left >= 0 && display.top >= 0 && display.right <= 1 && display.bottom <= 1);
    assert.ok(b.left >= display.left - .008 && b.right <= display.right + .008 && b.top >= display.top - .008 && b.bottom <= display.bottom + .008, `Actual ${centre.id} projected bounds escaped the display window: ${JSON.stringify(b)}`);
    assert.ok(state.geometry.canvas.y + b.bottom * state.geometry.canvas.height <= state.geometry.panel.y + 1, 'The active real GLB fits above the product information panel.');
    for (const neighbor of state.models.filter(model => model.showroom && model.visible && Math.abs(model.offset) >= .9 && model.opacity > .1)) assert.ok(neighbor.blur > 0, 'Blur belongs only to side GLBs.');
  }
}
function fixedLayout(before, after) {
  for (const key of ['headline', 'panel', 'previous', 'next']) for (const value of ['x', 'y', 'width', 'height']) {
    assert.ok(before.geometry[key] && after.geometry[key], `${key} geometry is exposed by the DOM.`);
    assert.ok(Math.abs(before.geometry[key][value] - after.geometry[key][value]) <= 1, `${key} ${value} moved during the carousel transition.`);
  }
}
function productAgreement(state, records = products) {
  const product = records.find(p => p.id === activeId(state)); assert.ok(product, `Unknown active product ${activeId(state)}.`);
  assert.ok(state.panel?.text.includes(product.name));
  assert.ok(state.panel.hrefs.some(a => a.href === `/products/${product.slug}`), `CTA mismatch for ${product.id}.`);
  return product;
}
async function pause(page) {
  const button = carousel(page).getByRole('button', { name: /pause.*(?:carousel|autoplay)|stop.*(?:carousel|autoplay)/i });
  if (await button.count()) await button.first().click();
}
async function visibleClick(page, locator) {
  const point = await locator.evaluate(node => { const r = node.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, hit = document.elementFromPoint(x, y); return { x, y, hit: node === hit || node.contains(hit), inert: node.inert || !!node.closest('[inert]'), target: hit?.tagName }; });
  assert.ok(point.hit && !point.inert, `Visible pointer target is blocked: ${JSON.stringify(point)}`);
  const trace = { point, before: await read(page) }; await page.mouse.move(point.x, point.y); await page.mouse.down(); trace.down = await read(page); await page.mouse.up(); trace.up = await read(page); return trace;
}
async function resume(page) {
  const button = carousel(page).getByRole('button', { name: /resume.*(?:carousel|autoplay)|play.*(?:carousel|autoplay)|start.*(?:carousel|autoplay)/i });
  assert.ok(await button.count(), 'A named autoplay resume control is available.'); await button.first().click();
}
async function touchGesture(page, context, horizontal) {
  const surface = page.locator('[data-carousel-drag], .dsp25-carousel-drag').first(), box = await surface.boundingBox();
  assert.ok(box); const cdp = await context.newCDPSession(page);
  const from = { x: box.x + box.width * .7, y: box.y + Math.min(280, box.height * .55) };
  const to = horizontal ? { x: box.x + box.width * .22, y: from.y + 4 } : { x: from.x + 3, y: Math.max(90, from.y - 230) };
  try {
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...from, id: 0 }] });
    for (let i = 1; i <= 14; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (to.x - from.x) * i / 14, y: from.y + (to.y - from.y) * i / 14, id: 0 }] }); await wait(22); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally { await cdp.detach(); }
}
async function drag(page, direction = 1, reverse = false) {
  const surface = page.locator('[data-carousel-drag], .dsp25-carousel-drag').first();
  const box = await surface.boundingBox(); assert.ok(box, 'Carousel drag surface is visible.');
  const x = box.x + box.width * .58, y = box.y + Math.min(box.height * .42, 260), span = Math.min(320, box.width * .3);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - direction * span, y + 3, { steps: 15 });
  await wait(80); const beforeRelease = await read(page);
  if (reverse) { await page.mouse.move(x + direction * span * .2, y + 2, { steps: 16 }); await wait(80); }
  const atRelease = await read(page); await page.mouse.up(); const afterRelease = await read(page);
  if (reverse) assert.ok(progressOf(atRelease) < progressOf(beforeRelease), 'Reversing a horizontal drag reverses the shared progress.');
  assert.ok(Math.abs(progressOf(afterRelease) - progressOf(atRelease)) < .12, 'Release must continue from current progress, without snapping.');
  return { beforeRelease, atRelease, afterRelease, settled: await settle(page) };
}
async function multiSlideDrag(page) {
  const surface = page.locator('[data-carousel-drag]').first(), box = await surface.boundingBox(); assert.ok(box);
  const y = box.y + box.height * .32, start = await read(page);
  await page.mouse.move(box.x + box.width * .84, y); await page.mouse.down();
  await page.mouse.move(box.x + box.width * .08, y + 2, { steps: 36 });
  const release = await read(page); assert.ok(progressOf(release) - progressOf(start) > 1.2, 'Long drag can cross more than one carousel cell.');
  await page.mouse.up(); const afterRelease = await read(page);
  assert.ok(Math.abs(progressOf(afterRelease) - progressOf(release)) < .12, 'Long drag release remains continuous.');
  return { start, release, afterRelease, settled: await settle(page) };
}
async function frameMeasure(page, action) {
  await page.evaluate(() => {
    const qa = window.showroomQA; qa.clears = []; qa.rafTimes = []; qa.measuring = true; qa.measureStart = performance.now();
    qa.measureProduct = document.querySelector('[data-showroom-carousel]')?.dataset.carouselProduct;
    const heartbeat = now => { if (!qa.measuring) return; qa.rafTimes.push(now); requestAnimationFrame(heartbeat); }; requestAnimationFrame(heartbeat);
  });
  await action();
  return page.evaluate(() => {
    const qa = window.showroomQA; qa.measuring = false;
    // clear() may run several times for the side blur passes. Deduplicate commands
    // inside a 1 ms cluster; this is render cadence, not GPU timing or display FPS.
    const frames = qa.clears.filter((v, i, a) => !i || v - a[i - 1] > 1), intervals = frames.slice(1).map((v, i) => v - frames[i]), sorted = [...intervals].sort((a, b) => a - b);
    const percentile = p => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : null;
    const rafIntervals = qa.rafTimes.slice(1).map((v, i) => v - qa.rafTimes[i]), rafSorted = [...rafIntervals].sort((a, b) => a - b);
    const stage = document.querySelector('[data-studio="spatial25"] .s25-stage-canvas'), canvas = stage?.querySelector('canvas');
    return { elapsed: performance.now() - qa.measureStart, renderCommandClusters: frames.length, intervals, medianMs: percentile(.5), p95Ms: percentile(.95), over33Ms: intervals.filter(v => v > 33.4).length,
      workload: { fromProduct: qa.measureProduct, toProduct: document.querySelector('[data-showroom-carousel]')?.dataset.carouselProduct, raster: canvas ? [canvas.width, canvas.height] : null, dpr: devicePixelRatio, passes: stage?.dataset.showroomPasses, drawCalls: stage?.dataset.showroomDrawCalls, triangles: stage?.dataset.showroomTriangles },
      browserRAF: { callbacks: qa.rafTimes.length, intervals: rafIntervals, medianMs: rafSorted[Math.floor(rafSorted.length * .5)] ?? null, p95Ms: rafSorted[Math.floor(rafSorted.length * .95)] ?? null, over33Ms: rafIntervals.filter(v => v > 33.4).length },
      longTasks: qa.longTasks.filter(e => e.start >= qa.measureStart), limitation: 'Browser RAF scheduling plus clustered WebGL clear command cadence in instrumented headless hardware Chrome. No GPU timer query, physical display FPS, thermal or real mobile GPU claim.' };
  });
}
async function startPoseTrace(page) {
  await page.evaluate(() => {
    const qa = window.showroomQA; qa.poseFrames = []; qa.poseTracing = true;
    const sample = time => {
      if (!qa.poseTracing) return;
      const root = document.querySelector('[data-studio="spatial25"]'), stage = root?.querySelector('.s25-stage-canvas');
      qa.poseFrames.push({ time, progress: Number(root?.dataset.carouselProgress), models: JSON.parse(stage?.dataset.showroomModels || '[]') }); requestAnimationFrame(sample);
    }; requestAnimationFrame(sample);
  });
}
async function finishPoseTrace(page) {
  return page.evaluate(() => { window.showroomQA.poseTracing = false; return window.showroomQA.poseFrames; });
}
function continuousPoses(frames) {
  let compared = 0, maximumNormalizedCenterStep = 0;
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1], b = frames[i], dt = b.time - a.time; if (dt > 80 || dt <= 0) continue;
    for (const m of b.models) {
      const before = a.models.find(v => v.id === m.id);
      if (!before?.visible || !m.visible || Math.min(before.opacity, m.opacity) < .15 || !before.projected || !m.projected) continue;
      const step = Math.hypot(m.projected[0] - before.projected[0], m.projected[1] - before.projected[1]);
      maximumNormalizedCenterStep = Math.max(maximumNormalizedCenterStep, step); compared++;
      assert.ok(step < .16, `Visible real ${m.id} jumped ${step.toFixed(3)} viewport units within ${dt.toFixed(1)}ms.`);
    }
  }
  assert.ok(compared > 3, 'Physical transition continuity must compare several rendered samples.');
  return { compared, maximumNormalizedCenterStep, limitation: 'Continuity threshold covers sampled visible projected centers; it is not pixel-perfect optical flow.' };
}

async function acceptance(browser, base, viewport, reduced = false) {
  const label = `${viewport.width}${reduced ? '-reduced' : ''}`, { page, context, evidence } = await fixture(browser, base, { viewport, reduced });
  const result = { viewport, reduced, checks: [], evidence }; let video;
  try {
    await open(page, base); video = page.video(); await pause(page); result.initial = await settle(page); layout(result.initial); productAgreement(result.initial);
    assert.ok(result.initial.gpu?.renderer && !/SwiftShader|software/i.test(result.initial.gpu.renderer));
    const canvasId = result.initial.canvasId, start = indexOf(result.initial), count = products.length;
    await shot(page, `settled-${label}`);
    if (viewport.width < 600) await page.locator('.dsp25-hero').screenshot({ path: join(output, `settled-full-scene-${label}.png`) });
    await nav(page, 1).click();
    if (!reduced) {
      await wait(420); result.midpoint = await read(page); assert.ok(moving(result.midpoint)); assert.equal(activeId(result.midpoint), activeId(result.initial));
      assert.ok(result.midpoint.panel.inert || result.midpoint.panel.hrefs.every(a => a.disabled === 'true' || a.tabIndex < 0), 'Product CTAs must be gated while a different model is moving into place.');
      assert.ok(result.midpoint.panel.buttons.filter(b => /inspect/i.test(b.text)).every(b => b.disabled));
      fixedLayout(result.initial, result.midpoint);
      assert.notDeepEqual(result.initial.palette, result.midpoint.palette);
      await shot(page, `mid-transition-${label}`);
    }
    result.next = await settle(page); assert.equal(indexOf(result.next), (start + 1) % count); productAgreement(result.next);
    fixedLayout(result.initial, result.next);
    assert.notDeepEqual(result.initial.palette, result.next.palette);
    await nav(page, -1).click(); result.previous = await settle(page); assert.equal(indexOf(result.previous), start);
    result.checks.push('Next/Previous commit matching product identity at a settled slide.');
    if (!reduced) {
      await nav(page, 1).click(); await wait(170); await nav(page, 1).click(); await nav(page, 1).click(); await wait(3100);
      result.queued = await settle(page); assert.equal(indexOf(result.queued), (start + 2) % count);
      result.checks.push('Only one additional step is queued during a transition.');
      await nav(page, 1).click(); await wait(100); await nav(page, 1).click(); await wait(100);
      result.queueInterrupt = await drag(page, -1);
      assert.equal(result.queueInterrupt.beforeRelease.root.carouselQueued, '0', 'Drag ownership clears the older queued step.');
      assert.ok(Math.abs(progressOf(result.queueInterrupt.settled) - Number(result.queueInterrupt.afterRelease.root.carouselTarget)) < .00001, 'A stale queued step must not run after drag landing.');
      await wait(1600); assert.equal(progressOf(await read(page)), progressOf(result.queueInterrupt.settled));
      result.checks.push('Interrupting Next plus queued Next with a reverse drag clears the stale queued step.');
      result.drag = await drag(page); result.reverseDrag = await drag(page, 1, true);
      productAgreement(result.drag.settled); productAgreement(result.reverseDrag.settled);
      if (viewport.width === desktop.width) { result.multiDrag = await multiSlideDrag(page); productAgreement(result.multiDrag.settled); }
      result.checks.push('Horizontal drag and direction reversal keep the continuous release position.');
    }
    const beforeWrap = await read(page), wrapStart = indexOf(beforeWrap);
    for (let i = 0; i < count; i++) {
      const before = await read(page), lastToFirst = indexOf(before) === count - 1 && !reduced;
      if (lastToFirst) await startPoseTrace(page);
      await nav(page, 1).click(); const settled = await settle(page); layout(settled); productAgreement(settled);
      if (lastToFirst) { result.wrapFrames = await finishPoseTrace(page); result.wrapContinuity = continuousPoses(result.wrapFrames); }
    }
    result.wrap = await read(page); assert.equal(indexOf(result.wrap), wrapStart); productAgreement(result.wrap); await shot(page, `wrap-${label}`);
    result.checks.push(`Loop wraps over the actual ${count}-product filtered catalog.`);
    if (viewport.width === desktop.width && !reduced) {
      const trigger = carousel(page).getByRole('button', { name: /the collection/i });
      await visibleClick(page, trigger); await page.locator('.dsp25-dialog').waitFor(); await page.keyboard.press('Escape'); await page.locator('.dsp25-dialog').waitFor({ state: 'hidden' });
      await page.waitForFunction(() => { const trigger = document.querySelector('.showroom25-links > button'); return trigger && document.activeElement === trigger && !trigger.closest('[inert]'); }, null, { timeout: 1500 }).catch(() => {});
      result.collectionEscapeFocus = await carousel(page).locator('.showroom25-links > button').evaluate(node => ({ restored: document.activeElement === node, activeText: document.activeElement?.textContent, activeTag: document.activeElement?.tagName, inert: node.inert || !!node.closest('[inert]') }));
      assert.ok(result.collectionEscapeFocus.restored, 'Closing collection with Escape returns keyboard focus to its real trigger.');
      await visibleClick(page, trigger);
      const dialog = page.locator('.dsp25-dialog'); await dialog.waitFor(); assert.equal(await dialog.locator('.dsp25-collection-product').count(), count);
      const wheel = products.find(p => p.category === 'rims'); assert.ok(wheel);
      await dialog.getByLabel('Search parts', { exact: true }).fill(wheel.name);
      await dialog.locator('.dsp25-collection-product').filter({ hasText: wheel.name }).click();
      await dialog.waitFor({ state: 'hidden' }); result.collectionSelected = await settle(page);
      assert.equal(activeId(result.collectionSelected), wheel.id); productAgreement(result.collectionSelected); layout(result.collectionSelected);
      result.checks.push('Existing collection uses the actual filtered catalog and search selects the exact wheel product.');
    }
    if (viewport.width < 600 && !reduced) {
      const prior = await read(page); await touchGesture(page, context, true); result.touch = await settle(page);
      assert.notEqual(indexOf(result.touch), indexOf(prior)); productAgreement(result.touch);
      const beforeVertical = await read(page); await touchGesture(page, context, false); await wait(550); result.verticalTouch = await read(page);
      assert.ok(result.verticalTouch.scrollY > beforeVertical.scrollY + 30, 'Vertical touch continues native document scrolling.');
      await seek(page, 1); await settle(page); result.checks.push('Native touch swipes change the carousel; vertical touch scrolls the document.');
    }
    result.wrap = await read(page);
    const current = productAgreement(result.wrap);
    await page.getByRole('button', { name: 'Inspect', exact: true }).click();
    await page.getByRole('button', { name: 'Rotate right', exact: true }).waitFor(); result.inspect = await read(page);
    assert.equal(activeId(result.inspect), current.id); assert.equal(result.inspect.canvasId, canvasId);
    assert.equal(result.inspect.stage.showroomCameraOwner, 'inspect');
    assert.ok(result.inspect.models.some(model => model.id === current.id && model.visible && model.rendered), 'Inspect renders the exact committed GLB.');
    assert.ok(result.inspect.models.filter(model => model.id !== current.id).every(model => !model.visible), 'Inspect isolates the exact committed GLB.');
    await shot(page, `inspect-${label}`); await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Inspect', exact: true }).waitFor();
    const link = page.getByRole('link', { name: /view product|view details/i }).first();
    assert.equal(await link.getAttribute('href'), `/products/${current.slug}`);
    await link.click(); await page.waitForURL(`**/products/${current.slug}`); result.productURL = page.url();
    await page.goBack(); await root(page).waitFor(); await seek(page, 1); await carousel(page).waitFor(); await pause(page); await settle(page);
    result.checks.push('Inspect retains the real active GLB/Canvas; View product opens the exact active slug.');
    result.performance = await frameMeasure(page, async () => { await nav(page, 1).click(); await settle(page); });
    if (!reduced) {
      await resume(page); await page.keyboard.press('Tab'); await nav(page, 1).focus();
      const focusOnly = await read(page); await wait(3700); result.focusOnly = await read(page);
      assert.equal(indexOf(result.focusOnly), indexOf(focusOnly)); assert.equal(progressOf(result.focusOnly), progressOf(focusOnly));
      const focusStyle = await nav(page, 1).evaluate(node => { const c = getComputedStyle(node); return { visible: node.matches(':focus-visible'), style: c.outlineStyle, width: c.outlineWidth }; });
      assert.ok(focusStyle.visible && focusStyle.style !== 'none' && Number.parseFloat(focusStyle.width) > 0);
    }
    await nav(page, 1).focus(); await page.keyboard.press('Enter'); await settle(page); const keyed = await read(page); await wait(3700);
    result.afterKeyboard = await read(page); assert.equal(indexOf(result.afterKeyboard), indexOf(keyed));
    result.checks.push('Keyboard navigation works and stays paused until an explicit resume.');
    if (!reduced) {
      await resume(page); const beforeAuto = await read(page); await wait(3700); result.autoplay = await settle(page);
      assert.notEqual(indexOf(result.autoplay), indexOf(beforeAuto));
      await pause(page); const stopped = await read(page); await wait(3700); result.userPaused = await read(page);
      assert.equal(indexOf(result.userPaused), indexOf(stopped));
      await resume(page); await page.evaluate(() => {
        // This route's natural footer leaves ~95 px of the hero visible at max
        // scroll. A fixture-only spacer enables a genuinely offscreen IO input.
        const spacer = document.createElement('div'); spacer.dataset.showroomQaTail = 'true'; spacer.setAttribute('aria-hidden', 'true'); spacer.inert = true; spacer.style.height = `${innerHeight}px`; document.body.append(spacer);
        scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
      });
      await page.waitForFunction(() => document.querySelector('[data-studio="spatial25"]').dataset.active === 'false'); await wait(300);
      const outside = await read(page); await wait(3700); result.offscreen = await read(page); assert.equal(indexOf(result.offscreen), indexOf(outside));
      assert.ok(result.offscreen.geometry.hero.bottom < 0); assert.equal(result.offscreen.qa.draws, outside.qa.draws);
      await page.evaluate(() => document.querySelector('[data-showroom-qa-tail]')?.remove());
      await seek(page, 1); await pause(page); result.checks.push('Explicit autoplay runs, user pause persists, and a fully offscreen hero gates progress and render work (native IO with fixture-only tail space).');
      if (viewport.width === desktop.width) {
        await resume(page);
        await page.evaluate(() => {
          window.showroomQA.hiddenFixture = true;
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.showroomQA.hiddenFixture });
          Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.showroomQA.hiddenFixture ? 'hidden' : 'visible' });
          document.dispatchEvent(new Event('visibilitychange'));
        });
        await wait(300); const hidden = await read(page); await wait(3700); result.visibilityFixture = { before: hidden, after: await read(page), limitation: 'Synthetic document visibilitychange fixture; headless Chrome keeps real tabs visible even after bringToFront/minimize. No actual hidden-tab claim.' };
        assert.equal(indexOf(result.visibilityFixture.after), indexOf(hidden));
        await page.evaluate(() => { window.showroomQA.hiddenFixture = false; document.dispatchEvent(new Event('visibilitychange')); }); await wait(200); await pause(page);
        result.checks.push('Synthetic visibilitychange input gates autoplay; actual tab visibility remains unverified in headless Chrome.');
      }
    } else {
      const before = await read(page); await wait(3700); result.reducedStill = await read(page); assert.equal(indexOf(result.reducedStill), indexOf(before));
      result.checks.push('System reduced motion keeps autoplay disabled.');
    }
    const vehicleButton = carousel(page).getByRole('button', { name: 'Choose your NVX', exact: true });
    await vehicleButton.click(); await page.getByRole('dialog', { name: 'Choose your Yamaha NVX', exact: true }).waitFor(); await wait(450);
    const dialogState = await read(page); await wait(450); result.vehicleDialog = await read(page);
    assert.equal(result.vehicleDialog.qa.draws, dialogState.qa.draws, 'Existing vehicle dialog gates finite scene rendering.');
    await page.keyboard.press('Escape'); await page.getByRole('dialog', { name: 'Choose your Yamaha NVX', exact: true }).waitFor({ state: 'detached' });
    result.checks.push('Choose vehicle opens the existing picker and gates scene work without selecting or writing a vehicle.');
    const p = (STATEMENT_INTRO25.reveal[0] + STATEMENT_INTRO25.reveal[1]) / 2;
    const reverse = await seek(page, p); assert.ok(Number(reverse.root.galleryProgress) < 1); assert.equal(reverse.stage.showroomCameraOwner, 'statement'); await shot(page, `reverse-intro-${label}`);
    await seek(page, 1); await pause(page); result.final = await settle(page); layout(result.final);
    assert.equal(result.final.qa.maxCanvases, 1); clean(evidence);
  } catch (error) { result.failure = { message: error.message, stack: error.stack }; result.failureState = await read(page).catch(() => null); await shot(page, `failure-${label}`).catch(() => {}); throw error; }
  finally { await context.close(); if (video) result.video = await video.path(); await writeFile(join(output, `acceptance-${label}.json`), JSON.stringify(result, null, 2)); }
  return result;
}

async function edgeCase(browser, base, name, options, check) {
  const { page, context, evidence } = await fixture(browser, base, options), result = { name, evidence };
  try {
    await open(page, base, { empty: options.records?.length === 0 }); await pause(page);
    if (options.records?.length !== 0) await settle(page, { allowError: !!options.failModel });
    result.state = await read(page); await check(page, result); await shot(page, name); clean(evidence);
  }
  catch (error) { result.failure = error.message; await shot(page, `${name}-failure`).catch(() => {}); throw error; }
  finally { await context.close(); await writeFile(join(output, `${name}.json`), JSON.stringify(result, null, 2)); }
  return result;
}

async function recordCase(browser, base) {
  const { page, context, evidence } = await fixture(browser, base, { video: true }), result = { evidence, chapters: [] }; let video;
  const chapter = async label => { const state = await read(page); result.chapters.push({ label, at: Date.now(), progress: state.root.galleryProgress, product: activeId(state) }); };
  try {
    await open(page, base); video = page.video(); await pause(page); await settle(page); await seek(page, .8); await wait(350);
    result.recordingStart = Date.now(); await chapter('Original intro: final exits, then Studio');
    await wait(900);
    for (let i = 0; i < 14 && Number((await read(page)).root.galleryProgress) < 1; i++) { await page.mouse.wheel(0, 320); await wait(180); }
    await seek(page, 1); await pause(page); await settle(page); await wait(600);
    await chapter('Next and Previous'); await nav(page, 1).click(); await settle(page); await nav(page, -1).click(); await settle(page);
    await chapter('Drag then release'); result.drag = await drag(page);
    await chapter('Reverse drag then release'); result.reversedDrag = await drag(page, 1, true);
    const before = await settle(page), current = productAgreement(before);
    await chapter(`Inspect exact product: ${current.name}`); await page.getByRole('button', { name: 'Inspect', exact: true }).click();
    await page.getByRole('button', { name: 'Rotate right', exact: true }).click(); await wait(650); await page.keyboard.press('Escape'); await wait(250);
    await chapter(`View product: ${current.slug}`); await page.getByRole('link', { name: /view product|view details/i }).first().click();
    await page.waitForURL(`**/products/${current.slug}`); await page.locator('[data-product-detail]').waitFor(); await page.getByRole('heading', { name: current.name, exact: true }).waitFor(); await wait(1000);
    await page.goBack(); await root(page).waitFor(); await seek(page, 1); await pause(page); await settle(page);
    await chapter('Native wheel reverse into the intro'); for (let i = 0; i < 10; i++) { await page.mouse.wheel(0, -320); await wait(130); }
    await wait(600); result.recordingEnd = Date.now(); result.final = await read(page); clean(evidence);
  } catch (error) { result.failure = error.message; throw error; }
  finally { await context.close(); if (video) result.video = await video.path(); await writeFile(join(output, 'recording.json'), JSON.stringify(result, null, 2)); }
  return result;
}

async function smokeCase(browser, base) {
  const { page, context, evidence } = await fixture(browser, base), result = { evidence };
  try {
    await open(page, base); await pause(page); result.initial = await settle(page); layout(result.initial); productAgreement(result.initial);
    assert.ok(result.initial.models.some(model => model.showroom && model.rendered), 'Real GLB must have produced a visible draw.');
    assert.ok(result.initial.gpu?.renderer && !/SwiftShader|software/i.test(result.initial.gpu.renderer));
    await shot(page, 'smoke-desktop'); await nav(page, 1).click(); await wait(500); result.mid = await read(page); await shot(page, 'smoke-mid-transition');
    result.next = await settle(page); layout(result.next); productAgreement(result.next); clean(evidence);
    await page.getByRole('button', { name: 'Inspect', exact: true }).click(); await page.getByRole('button', { name: 'Rotate right', exact: true }).waitFor();
    result.inspect = await read(page); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Inspect', exact: true }).waitFor();
  } catch (error) { result.failure = error.message; await shot(page, 'smoke-failure').catch(() => {}); throw error; }
  finally { await context.close(); await writeFile(join(output, 'smoke.json'), JSON.stringify(result, null, 2)); }
  return result;
}
async function focusCase(browser, base) {
  const { page, context, evidence } = await fixture(browser, base), result = { evidence };
  try {
    page.setDefaultTimeout(5000);
    await open(page, base); await pause(page); await settle(page);
    const trigger = carousel(page).locator('.showroom25-links > button'); result.before = await read(page); result.hitBefore = await trigger.evaluate(node => { const r = node.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { inert: node.inert || !!node.closest('[inert]'), hit: hit?.outerHTML.slice(0, 250), style: getComputedStyle(node).pointerEvents }; });
    result.pointer = await visibleClick(page, trigger); await page.locator('.dsp25-dialog').waitFor(); await page.keyboard.press('Escape'); await page.locator('.dsp25-dialog').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => { const trigger = document.querySelector('.showroom25-links > button'); return trigger && document.activeElement === trigger && !trigger.closest('[inert]'); }, null, { timeout: 1500 }).catch(() => {});
    result.focus = await trigger.evaluate(node => ({ restored: document.activeElement === node, expected: node.textContent, activeText: document.activeElement?.textContent?.slice(0, 300), activeTag: document.activeElement?.tagName, inert: node.inert || !!node.closest('[inert]') }));
    result.state = await read(page); assert.ok(result.focus.restored, `Escape focus failed: ${JSON.stringify(result.focus)}`);
    await page.keyboard.press('Tab'); result.tab = await page.evaluate(() => ({ tag: document.activeElement?.tagName, text: document.activeElement?.textContent, href: document.activeElement?.getAttribute('href'), scrollY }));
    await page.keyboard.press('Shift+Tab'); assert.ok(await trigger.evaluate(node => document.activeElement === node));
    await page.keyboard.press('Enter'); await page.locator('.dsp25-dialog').waitFor(); await page.keyboard.press('Escape'); await page.locator('.dsp25-dialog').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement === document.querySelector('.showroom25-links > button'), null, { timeout: 1500 });
    result.keyboardClose = await read(page); clean(evidence);
  } catch (error) { result.failure = error.message; result.state = await read(page).catch(() => null); result.focus ||= await page.locator('.showroom25-links > button').evaluate(node => ({ restored: document.activeElement === node, expected: node.textContent, activeText: document.activeElement?.textContent?.slice(0, 300), activeTag: document.activeElement?.tagName, inert: node.inert || !!node.closest('[inert]') })).catch(() => null); throw error; }
  finally { await shot(page, 'collection-escape-focus').catch(() => {}); await context.close(); await writeFile(join(output, 'collection-escape-focus.json'), JSON.stringify(result, null, 2)); }
  return result;
}
async function performanceCase(browser, base, viewport) {
  const { page, context, evidence } = await fixture(browser, base, { viewport }), result = { viewport, evidence };
  try {
    await open(page, base); await pause(page); result.initial = await settle(page);
    assert.equal(activeId(result.initial), 'ohlins');
    await nav(page, 1).click(); await settle(page); await nav(page, -1).click(); await settle(page);
    result.measured = await frameMeasure(page, async () => { await nav(page, 1).click(); await settle(page); });
    result.final = await read(page); assert.equal(activeId(result.final), 'profender'); layout(result.final); clean(evidence);
  } catch (error) { result.failure = error.message; throw error; }
  finally { await context.close(); await writeFile(join(output, `performance-uploaded-${viewport.width}.json`), JSON.stringify(result, null, 2)); }
  return result;
}
async function mobileMediaCase(browser, base) {
  const { page, context, evidence } = await fixture(browser, base, { viewport: mobile }), result = { evidence };
  try {
    await open(page, base); await pause(page); result.initial = await settle(page); layout(result.initial); await shot(page, 'final-mobile-top');
    const { hero, panel } = result.initial.geometry;
    await page.mouse.wheel(0, Math.max(0, Math.ceil(panel.bottom - mobile.height + 40))); await wait(350); result.panel = await read(page); await shot(page, 'final-mobile-panel');
    result.actions = await page.locator('[data-carousel-panel] .showroom25-product-actions > *').evaluateAll(nodes => {
      const support = document.querySelector('.dth-support-launcher')?.getBoundingClientRect();
      return nodes.map(node => { const r = node.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { text: node.textContent, box: { x: r.x, y: r.y, right: r.right, bottom: r.bottom }, centreUnobstructed: node === hit || node.contains(hit), supportOverlap: support ? Math.max(0, Math.min(r.right, support.right) - Math.max(r.x, support.x)) * Math.max(0, Math.min(r.bottom, support.bottom) - Math.max(r.y, support.y)) : 0 }; });
    });
    assert.ok(result.actions.every(a => a.centreUnobstructed && a.supportOverlap === 0 && a.box.y >= 0 && a.box.bottom <= mobile.height), 'Mobile actions remain fully readable and clear of Support.');
    await visibleClick(page, page.getByRole('button', { name: 'Inspect', exact: true })); await page.getByRole('button', { name: 'Rotate right', exact: true }).waitFor(); await wait(120);
    result.inspect = await read(page); result.toolbar = await page.locator('.dsp25-tools').evaluate(node => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, bottom: r.bottom }; });
    assert.ok(result.toolbar.height <= 60 && result.toolbar.height >= 40, 'Mobile Inspect toolbar remains a compact usable row.'); await shot(page, 'final-mobile-inspect');
    await page.keyboard.press('Escape'); clean(evidence);
  } catch (error) { result.failure = error.message; await shot(page, 'final-mobile-media-failure').catch(() => {}); throw error; }
  finally { await context.close(); await writeFile(join(output, 'mobile-media.json'), JSON.stringify(result, null, 2)); }
  return result;
}

process.env.VITE_STORE_MODE = 'api'; process.env.VITE_SHOP_API_URL = '/api/shop'; process.env.VITE_EXPERIENCE_TESTS = 'true';
const probe = portProbe(); await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port; await new Promise(resolve => probe.close(resolve));
const vite = await createServer({ ...viteConfig, root: fileURLToPath(new URL('../../frontend/', import.meta.url)), configFile: false, envFile: false,
  cacheDir: join(output, 'vite-cache'), server: { ...viteConfig.server, host: '127.0.0.1', port, strictPort: true, hmr: false, proxy: {} } });
let browser;
try {
  const original = await assets(), results = [];
  const baseline = join(output, 'before/assets.json'); if (existsSync(baseline)) assert.deepEqual(original, JSON.parse(await readFile(baseline, 'utf8')), 'Original GLB bytes must match the pre-integration baseline.');
  await vite.listen(); const base = new URL(vite.resolvedUrls.local[0]);
  browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const flag = process.argv.slice(2), all = !flag.length;
  if (flag.includes('--smoke')) results.push(await smokeCase(browser, base));
  if (flag.includes('--focus')) results.push(await focusCase(browser, base));
  if (flag.includes('--performance')) for (const viewport of [desktop, mobile]) results.push(await performanceCase(browser, base, viewport));
  if (flag.includes('--media')) results.push(await mobileMediaCase(browser, base));
  if (all || flag.includes('--desktop')) results.push(await acceptance(browser, base, desktop));
  if (all || flag.includes('--mobile')) for (const reduced of [false, true]) results.push(await acceptance(browser, base, mobile, reduced));
  if (all || flag.includes('--record')) results.push(await recordCase(browser, base));
  if (all || flag.includes('--edge')) {
    results.push(await edgeCase(browser, base, 'empty-catalog', { records: [] }, async (page, result) => { assert.equal(result.state.canvases, 0); assert.match(await root(page).innerText(), /no .*3d|no .*model|no .*parts/i); }));
    results.push(await edgeCase(browser, base, 'single-real-glb', { records: [products[0]] }, async (page, result) => { assert.equal(await nav(page, 1).isDisabled(), true); assert.equal(await nav(page, -1).isDisabled(), true); productAgreement(result.state, [products[0]]); }));
    for (const count of [2, 3]) results.push(await edgeCase(browser, base, `${count}-real-glbs`, { records: products.slice(0, count) }, async (page, result) => {
      const start = indexOf(result.state); result.steps = [];
      for (let i = 0; i < count + 1; i++) {
        await nav(page, 1).click(); const state = await settle(page); layout(state); productAgreement(state, products.slice(0, count));
        assert.equal(new Set(state.models.map(m => m.id)).size, state.models.length, 'A small catalog must not duplicate a physical GLB.'); result.steps.push(state);
      }
      assert.equal(indexOf(result.steps.at(-1)), (start + 1) % count);
      await nav(page, -1).click(); result.reversed = await settle(page); assert.equal(indexOf(result.reversed), start);
    }));
    results.push(await edgeCase(browser, base, 'failed-real-glb', { failModel: products[0].modelUrl }, async (page, result) => {
      assert.equal(result.state.stage.phase, 'error'); assert.equal(activeId(result.state), products[0].id); assert.ok(result.evidence.failedGLBs.includes(products[0].modelUrl));
      productAgreement(result.state); assert.ok(result.state.panel.buttons.filter(b => /inspect/i.test(b.text)).every(b => b.disabled));
      const status = page.getByRole('alert').filter({ hasText: products[0].name }); assert.ok(await status.isVisible()); assert.ok((await status.innerText()).includes(products[0].name));
      await nav(page, 1).click(); result.next = await settle(page); assert.notEqual(activeId(result.next), products[0].id);
    }));
    results.push(await edgeCase(browser, base, 'laptop-layout', { viewport: laptop }, async (page, result) => { await settle(page); layout(await read(page)); }));
    results.push(await edgeCase(browser, base, 'short-wide-layout', { viewport: { width: 1440, height: 650 } }, async (page, result) => { await settle(page); layout(await read(page)); }));
    results.push(await edgeCase(browser, base, 'tablet-portrait-layout', { viewport: { width: 768, height: 1024 } }, async (page, result) => { await settle(page); layout(await read(page)); }));
  }
  assert.deepEqual(await assets(), original);
  const resultName = all ? 'results.json' : `suite-${flag.map(v => v.replace(/^--/, '')).join('-')}.json`;
  await writeFile(join(output, resultName), JSON.stringify({ browser: await browser.version(), sourceSnapshot: snapshotPath, originalAssets: original, results }, null, 2));
  console.log(`PASS ${results.length} actual React/GLB carousel cases; no backend writes; original GLB hashes unchanged.`);
} finally { try { await browser?.close(); } finally { await vite.close(); } }
