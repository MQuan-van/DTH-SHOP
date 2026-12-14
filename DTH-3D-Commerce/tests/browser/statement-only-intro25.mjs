/** Real Chrome/React/GLB QA. All API/session responses are isolated browser fixtures.
 * The login POST below is fulfilled in-memory; it never reaches an API or database.
 * No model generation service, credits, production writer, geometry or material edit.
 * DTH_STATEMENT_EVIDENCE=<absolute output> node tests/browser/statement-only-intro25.mjs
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
import { STATEMENT_TEXT25 } from '../../frontend/src/experience/spatial25/statement-intro25.logic.mjs';

const require = createRequire(import.meta.url);
const bundled = join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || (existsSync(bundled) ? bundled : 'playwright'));
const output = process.env.DTH_STATEMENT_EVIDENCE;
assert.ok(output, 'Set DTH_STATEMENT_EVIDENCE to an evidence directory.');
await mkdir(output, { recursive: true });
const snapshotPath = process.env.DTH_STATEMENT_SNAPSHOT || join(homedir(), '.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/showroom-carousel-20261130/catalog-readonly-snapshot.json');
const snapshot = JSON.parse(await readFile(snapshotPath, 'utf8'));
const products = spatialCatalog25(snapshot.products);
const desktop = { width: 1440, height: 900 }, mobile = { width: 390, height: 844 };
const user = { id: 'statement-intro-isolated', email: 'statement-intro@example.test', role: 'customer', garageVehicleIds: [], garageRevision: 0, savedVehicleId: null, createdAt: '2026-01-01T00:00:00.000Z' };
const rootSelector = '[data-studio="spatial25"][data-live="true"]';
const root = page => page.locator(rootSelector), carousel = page => page.locator('[data-showroom-carousel]');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const shot = (page, name) => page.screenshot({ path: join(output, `${name}.png`) });
const nav = (page, direction = 1) => carousel(page).getByRole('button', { name: direction > 0 ? 'Next product' : 'Previous product', exact: true });

async function assets() {
  return Promise.all(products.map(async product => {
    const path = fileURLToPath(new URL(`../../frontend/public${product.modelUrl.split('?')[0]}`, import.meta.url));
    const bytes = await readFile(path);
    assert.equal(bytes.readUInt32LE(0), 0x46546c67); assert.equal(bytes.readUInt32LE(4), 2); assert.equal(bytes.readUInt32LE(8), bytes.length);
    return { id: product.id, url: product.modelUrl, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  }));
}
async function fixture(browser, base, options = {}) {
  const viewport = options.viewport || desktop;
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', reducedMotion: options.reduced ? 'reduce' : 'no-preference',
    hasTouch: viewport.width < 600, isMobile: viewport.width < 600, ...(options.video ? { recordVideo: { dir: output, size: viewport } } : {}) });
  let signedIn = !options.login;
  const evidence = { apiMode: 'isolated browser route fixtures; no real authentication/database', errors: [], consoleErrors: [], unexpected: [], blockedWrites: [], fixtureWrites: [], external: [], glbs: [], failedGLBs: [] };
  await context.addInitScript(() => {
    sessionStorage.setItem('dth.ignition.seen.v1', '1');
    window.statementQA = { draws: 0, detachedDraws: 0, maxCanvases: 0, ids: new WeakMap(), nextId: 1 };
    const owned = new WeakSet();
    new MutationObserver(() => { window.statementQA.maxCanvases = Math.max(window.statementQA.maxCanvases, document.querySelectorAll('[data-studio="spatial25"] canvas').length); }).observe(document, { subtree: true, childList: true });
    for (const name of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
      const proto = window[name]?.prototype; if (!proto) continue;
      for (const method of ['drawArrays', 'drawElements']) {
        const original = proto[method]; proto[method] = function (...args) {
          if (this.canvas.closest('[data-studio="spatial25"]')) owned.add(this.canvas);
          if (owned.has(this.canvas)) { window.statementQA.draws++; if (!this.canvas.isConnected) window.statementQA.detachedDraws++; }
          return original.apply(this, args);
        };
      }
    }
  });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== base.origin) { evidence.external.push(url.origin); return route.abort(); }
    if (url.pathname.endsWith('.glb')) {
      evidence.glbs.push({ path: url.pathname, at: Date.now() });
      if (options.failModel === url.pathname) { evidence.failedGLBs.push(url.pathname); return route.fulfill({ status: 503, body: 'Isolated QA asset failure.' }); }
      if (options.slowModels) await wait(1800);
    }
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (request.method() === 'POST' && url.pathname === '/api/shop/auth/login' && options.login) {
      const body = request.postDataJSON(); assert.equal(body.email, user.email); assert.ok(typeof body.password === 'string' && body.password.length >= 12);
      signedIn = true; evidence.fixtureWrites.push('POST /api/shop/auth/login fulfilled in memory only');
      return route.fulfill({ json: { user, csrf: 'isolated-statement-csrf' } });
    }
    if (request.method() !== 'GET') { evidence.blockedWrites.push(`${request.method()} ${url.pathname}`); return route.fulfill({ status: 405, json: {} }); }
    const records = options.empty ? [] : snapshot.products;
    const responses = {
      '/api/shop/auth/me': { user: signedIn ? user : null, csrf: 'isolated-statement-csrf' },
      '/api/shop/products': { data: records }, '/api/shop/vehicles': { data: snapshot.vehicles },
      '/api/shop/ai-assets/models': { data: snapshot.models || {} },
      '/api/shop/chat/conversations': { data: [] }, '/api/shop/account/builds': { data: [] },
      '/api/shop/account/garage': { user, garage: { vehicleIds: [], defaultVehicleId: null, revision: 0 } },
      '/api/shop/experience/home': { data: { config: { ...DEFAULT_EXPERIENCE, productId: 'ohlins' }, version: 1 } },
    };
    if (url.pathname === '/api/shop/chat/events') return route.fulfill({ status: 204 });
    if (responses[url.pathname]) return route.fulfill({ json: responses[url.pathname] });
    evidence.unexpected.push(url.pathname); return route.fulfill({ status: 404, json: {} });
  });
  const page = await context.newPage(); page.setDefaultTimeout(30000);
  page.on('pageerror', error => evidence.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') evidence.consoleErrors.push(message.text()); });
  return { page, context, evidence };
}
async function read(page) {
  return page.evaluate(rootSelector => {
    const host = document.querySelector(rootSelector), intro = host?.querySelector('.dsp25-statement'), stage = host?.querySelector('.s25-stage-canvas'), canvas = stage?.querySelector('canvas'), carousel = host?.querySelector('[data-showroom-carousel]');
    const rect = node => { const r = node?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom } : null; };
    const style = node => node ? Object.fromEntries(['opacity', 'visibility', 'display', 'backgroundColor', 'transform'].map(key => [key, getComputedStyle(node)[key]])) : null;
    const visible = node => { for (let el = node; el; el = el.parentElement) { const s = getComputedStyle(el); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) <= .001) return false; } return !!node; };
    const parse = text => { try { return JSON.parse(text); } catch { return null; } };
    const qa = window.statementQA, gl = canvas?.getContext('webgl2'), debug = gl?.getExtension('WEBGL_debug_renderer_info');
    if (canvas && !qa.ids.has(canvas)) qa.ids.set(canvas, qa.nextId++);
    return { now: performance.now(), scrollY, viewport: { width: innerWidth, height: innerHeight }, overflow: document.documentElement.scrollWidth - innerWidth,
      tailSpace: host ? Number.parseFloat(getComputedStyle(host).getPropertyValue('--showroom-tail-space')) || 0 : 0,
      root: { ...host?.dataset }, runway: { ...host?.querySelector('.dsp25-motion-runway')?.dataset }, intro: { ...intro?.dataset, text: intro?.textContent.replace(/\s+/g, ' ').trim(), ariaHidden: intro?.getAttribute('aria-hidden'), inert: intro?.inert, style: style(intro), rect: rect(intro), heading: rect(intro?.querySelector('h2')), visible: visible(intro) },
      words: [...(intro?.querySelectorAll('[data-statement-word]') || [])].map(node => ({ text: node.textContent, reveal: Number(node.dataset.reveal), opacity: Number(getComputedStyle(node).opacity), transform: getComputedStyle(node).transform, filter: getComputedStyle(node).filter, rect: rect(node) })),
      stage: { ...stage?.dataset }, models: parse(stage?.dataset.showroomModels) || [], oldModels: parse(stage?.dataset.galleryModels) || [], canvas: { count: host?.querySelectorAll('canvas').length || 0, visible: visible(canvas), id: canvas ? qa.ids.get(canvas) : null, rect: rect(canvas) },
      carousel: { ...carousel?.dataset, visible: visible(carousel), inert: carousel?.inert, ariaHidden: carousel?.getAttribute('aria-hidden') },
      studioUI: [...(carousel?.children || [])].filter(el => !el.classList.contains('showroom25-announcement')).map(el => ({ class: el.className?.baseVal ?? el.className, translate: getComputedStyle(el).translate, rect: rect(el) })),
      gpu: debug ? { vendor: gl.getParameter(debug.UNMASKED_VENDOR_WEBGL), renderer: gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) } : null,
      graphicsError: gl?.getError(), qa: { draws: qa.draws, detachedDraws: qa.detachedDraws, maxCanvases: qa.maxCanvases },
      topLayers: document.elementsFromPoint(innerWidth / 2, innerHeight / 2).slice(0, 8).map(el => ({ tag: el.tagName, class: el.className?.baseVal ?? el.className, z: getComputedStyle(el).zIndex, opacity: getComputedStyle(el).opacity })),
      bodyOverflow: getComputedStyle(document.body).overflowY, htmlOverflow: getComputedStyle(document.documentElement).overflowY };
  }, rootSelector);
}
async function seek(page, p) {
  await page.evaluate(p => { const track = document.querySelector('.dsp25-motion-runway'); scrollTo({ top: (p === 1 ? Math.ceil : Math.round)(Number(track.dataset.galleryStart) + Number(track.dataset.galleryDistance) * p) + (p === 1 ? 2 : 0), behavior: 'instant' }); }, p);
  await page.waitForFunction(p => Math.abs(Number(document.querySelector('[data-studio="spatial25"]').dataset.galleryProgress) - p) < .0006, p);
  await wait(80); return read(page);
}
async function open(page, base, path = '/') {
  await page.goto(new URL(path, base).href, { waitUntil: 'domcontentloaded' }); await root(page).waitFor();
  await root(page).and(page.locator('[data-allowed="true"]')).waitFor({ timeout: 60000 });
  await page.evaluate(() => document.fonts.ready); await page.locator('.dsp25-motion-runway[data-gallery-distance]').waitFor();
  return seek(page, 0);
}
async function pause(page) {
  const button = carousel(page).getByRole('button', { name: /pause.*autoplay/i }); if (await button.count()) await button.click();
}
async function settle(page, allowError = false) {
  await page.waitForFunction(allowError => {
    const el = document.querySelector('[data-showroom-carousel]'), stage = document.querySelector('[data-studio="spatial25"] .s25-stage-canvas');
    if (!el || el.dataset.carouselMoving !== 'false') return false;
    if (allowError && stage?.dataset.phase === 'error') return true;
    if (el.dataset.ready !== 'true') return false;
    return JSON.parse(stage?.dataset.showroomModels || '[]').some(m => m.id === el.dataset.carouselProduct && m.ready && m.visible && m.rendered && Math.abs(m.offset) < .001);
  }, allowError, { timeout: 120000 });
  await wait(100); return read(page);
}
function clean(evidence) {
  assert.deepEqual(evidence.blockedWrites, []); assert.deepEqual(evidence.unexpected, []); assert.deepEqual(evidence.errors, []);
  assert.deepEqual(evidence.consoleErrors.filter(s => /shader error|validate_status|framebuffer.*incomplete|invalid_(?:operation|enum|value)/i.test(s)), []);
  assert.ok(evidence.external.every(origin => ['https://fonts.googleapis.com', 'https://fonts.gstatic.com'].includes(origin)), 'Only existing font CSS may attempt an external request; all external requests are blocked.');
}
function layout(state) {
  assert.ok(state.overflow <= 1, `Horizontal overflow ${state.overflow}`); assert.ok(state.canvas.count <= 1); assert.ok(state.qa.maxCanvases <= 1); assert.equal(state.qa.detachedDraws, 0);
  assert.ok(!/hidden|clip/.test(state.bodyOverflow)); assert.ok(!/hidden|clip/.test(state.htmlOverflow));
}
function statement(state) {
  layout(state); assert.equal(state.intro.text, STATEMENT_TEXT25); assert.equal(state.words.map(w => w.text).join(' '), STATEMENT_TEXT25);
  assert.equal(state.intro.ariaHidden, 'false'); assert.equal(state.intro.inert, false);
  assert.ok(state.words.every(w => w.rect.x >= -1 && w.rect.right <= state.viewport.width + 1), 'Every word fits the viewport.');
  assert.equal(state.carousel.inert, true, 'Hidden Studio controls remain inert.');
  assert.ok(!state.canvas.visible || !state.models.some(model => model.visible), 'The retained scene has no visible 3D during the statement.');
}
async function blackPixels(page) {
  const png = await page.screenshot();
  return page.evaluate(async encoded => {
    const data = Uint8Array.from(atob(encoded), c => c.charCodeAt(0)), image = await createImageBitmap(new Blob([data], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(image.width, image.height), ctx = canvas.getContext('2d'); ctx.drawImage(image, 0, 0);
    const samples = [.25, .5, .75].flatMap(x => [.28, .5, .72].map(y => [...ctx.getImageData(Math.round(image.width * x), Math.round(image.height * y), 1, 1).data]));
    const area = ctx.getImageData(Math.round(image.width * .2), Math.round(image.height * .25), Math.round(image.width * .6), Math.round(image.height * .5)).data;
    let brightPixels = 0; for (let i = 0; i < area.length; i += 4) if (area[i] > 100 && area[i + 1] > 100 && area[i + 2] > 100) brightPixels++;
    return { samples, maxRGB: Math.max(...samples.flatMap(pixel => pixel.slice(0, 3))), brightPixels };
  }, png.toString('base64'));
}
async function drag(page) {
  const surface = page.locator('[data-carousel-drag]').first(), box = await surface.boundingBox(); assert.ok(box);
  const x = box.x + box.width * .68, y = box.y + Math.min(box.height * .4, 250);
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - Math.min(320, box.width * .4), y + 2, { steps: 18 });
  const release = await read(page); await page.mouse.up(); const after = await read(page);
  assert.ok(Math.abs(Number(release.root.carouselProgress) - Number(after.root.carouselProgress)) < .12);
  return { release, after, settled: await settle(page) };
}
async function acceptance(browser, base, viewport, reduced = false) {
  const label = `${viewport.width}${reduced ? '-reduced' : ''}`, { page, context, evidence } = await fixture(browser, base, { viewport, reduced });
  const result = { label, viewport, reduced, evidence, checks: [] };
  try {
    result.opening = await open(page, base); await wait(450); result.blackPixels = await blackPixels(page); await shot(page, `opening-${label}`);
    assert.ok(result.blackPixels.maxRGB <= 4, `Opening field is black: ${JSON.stringify(result.blackPixels)}`);
    assert.equal(evidence.glbs.length, 0, 'The black opening has no GLB dependency.'); assert.equal(result.opening.canvas.count, 0); assert.equal(result.opening.intro.ariaHidden, 'true');
    const distance = Number(result.opening.runway.galleryDistance); assert.ok(distance > viewport.height && distance < viewport.height * 4.5, 'Intro travel is bounded, without the old long model runway.');
    result.early = await seek(page, .24); statement(result.early);
    result.middle = await seek(page, .34); statement(result.middle);
    assert.ok(result.middle.words[0].opacity >= result.middle.words.at(-1).opacity);
    assert.ok(result.middle.words.every((word, i, list) => !i || list[i - 1].opacity >= word.opacity), 'Actual word opacity follows sentence order.');
    assert.ok(result.middle.words.some(w => w.opacity > .05) && result.middle.words.some(w => w.opacity < .95), 'The sentence reveals in ordered words.');
    if (!reduced) assert.ok(result.middle.intro.heading.y < result.early.intro.heading.y - 3, 'The text rises vertically as native scroll advances.');
    await wait(750); result.stopped = await read(page);
    assert.ok(Math.abs(Number(result.stopped.root.galleryProgress) - Number(result.middle.root.galleryProgress)) < .00001, 'Stopping scroll stops the director.');
    assert.deepEqual(result.stopped.words.map(w => [w.opacity, w.transform]), result.middle.words.map(w => [w.opacity, w.transform]));
    result.readStart = await seek(page, .54); result.readEnd = await seek(page, .62); statement(result.readEnd);
    assert.ok(result.readEnd.words.every(w => w.opacity >= .999)); assert.equal(result.readEnd.intro.fullyRevealed, 'true');
    assert.ok(result.readEnd.intro.heading.y >= 0 && result.readEnd.intro.heading.bottom <= viewport.height, 'The complete sentence fits vertically during its read hold.');
    assert.deepEqual(result.readStart.words.map(w => [w.opacity, w.transform]), result.readEnd.words.map(w => [w.opacity, w.transform]));
    if (reduced) assert.ok(result.readEnd.words.every(w => w.transform === 'none' && w.filter === 'none'));
    await shot(page, `statement-${label}`); assert.equal(evidence.glbs.length, 0, 'The complete readable sentence needs no model request.');
    result.exiting = await seek(page, .75); assert.ok(Number(result.exiting.intro.style.opacity) < .99 && Number(result.exiting.intro.style.opacity) > 0);
    result.cleared = await seek(page, .85); assert.equal(result.cleared.intro.ariaHidden, 'true'); assert.equal(result.cleared.carousel.inert, true); assert.equal(evidence.glbs.length, 0);
    await seek(page, 1); await pause(page); result.studio = await settle(page); layout(result.studio);
    assert.ok(result.studio.gpu?.renderer && !/SwiftShader|software/i.test(result.studio.gpu.renderer), 'Actual Chrome must use hardware WebGL.');
    assert.ok(result.studio.models.some(m => m.id === result.studio.carousel.carouselProduct && m.visible && m.rendered)); assert.equal(result.studio.canvas.count, 1); assert.equal(result.studio.intro.ariaHidden, 'true');
    assert.equal(result.studio.stage.showroomCameraOwner, 'carousel'); assert.ok(!result.studio.oldModels.some(m => m.visible && !m.showroom), 'The old model introduction is absent; galleryModels is also a compatibility alias for showroom diagnostics.');
    assert.ok(result.studio.canvas.rect.x >= -1 && result.studio.canvas.rect.right <= viewport.width + 1, 'The real Canvas stays within the intended Studio viewport.');
    assert.ok(result.studio.tailSpace <= (viewport.width < 600 ? 400 : 200), 'The native tail reserves only the natural panel height, without an extra blank screen.');
    await shot(page, `studio-${label}`); result.checks.push('Black opening, native vertical rise, ordered reveal, stopped scroll, read hold, complete text exit, then real GLB carousel.');
    if (reduced) {
      result.reducedHandoff = await seek(page, .94); await wait(200); result.reducedHandoff = await read(page);
      assert.ok(result.reducedHandoff.studioUI.every(item => item.translate === 'none'), 'Reduced-motion Studio UI fades without screen-sized travel.');
      const completeModel = result.studio.models.find(model => model.id === result.studio.carousel.carouselProduct && model.visible);
      const handoffModel = result.reducedHandoff.models.find(model => model.id === result.studio.carousel.carouselProduct && model.visible);
      assert.ok(completeModel && handoffModel, 'The reduced-motion handoff uses the actual active GLB.');
      assert.ok(completeModel.position.every((n, i) => Math.abs(n - handoffModel.position[i]) < .001), 'Reduced-motion GLB handoff fades in place.');
      await shot(page, `reduced-handoff-${label}`); await seek(page, 1);
    }
    if (!reduced) {
      const id = result.studio.carousel.carouselProduct; await nav(page).click(); result.next = await settle(page); assert.notEqual(result.next.carousel.carouselProduct, id);
      result.drag = await drag(page); const active = products.find(p => p.id === result.drag.settled.carousel.carouselProduct); assert.ok(active);
      await page.getByRole('button', { name: 'Inspect', exact: true }).click(); await page.getByRole('button', { name: 'Rotate right', exact: true }).waitFor();
      result.inspect = await read(page); assert.equal(result.inspect.stage.showroomCameraOwner, 'inspect'); assert.equal(result.inspect.canvas.id, result.studio.canvas.id);
      await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Inspect', exact: true }).waitFor();
      const product = page.getByRole('link', { name: 'View product', exact: true }).first(); assert.equal(await product.getAttribute('href'), `/products/${active.slug}`);
      await product.click(); await page.waitForURL(`**/products/${active.slug}`); result.productURL = page.url();
      await page.goBack(); await root(page).waitFor(); await seek(page, 1); await pause(page); await settle(page);
      await nav(page).focus(); await page.keyboard.press('Tab'); result.nativeTab = await page.evaluate(() => ({ tag: document.activeElement?.tagName, name: document.activeElement?.getAttribute('aria-label') || document.activeElement?.textContent, scrollY }));
      assert.equal(result.nativeTab.name, 'Play showroom autoplay'); assert.ok(Number((await read(page)).root.galleryProgress) >= .999);
      result.checks.push('Next, continuous drag release, Inspect/Escape, exact View product route and native Tab remain usable.');
    }
    result.reverse = await seek(page, .58); statement(result.reverse); await wait(250); result.reversePixels = await blackPixels(page); await shot(page, `reverse-${label}`);
    assert.ok(result.reversePixels.brightPixels > 500, 'The reversed statement is actually painted and readable, not an empty black frame.');
    const reversedDraws = result.reverse.qa.draws; await wait(500); result.reverseStopped = await read(page); assert.equal(result.reverseStopped.qa.draws, reversedDraws, 'Retained GLBs stop render work behind the statement.');
    await page.evaluate(() => { const track = document.querySelector('.dsp25-motion-runway'), start = Number(track.dataset.galleryStart), d = Number(track.dataset.galleryDistance); for (const p of [.1, .94, .21]) scrollTo({ top: Math.round(start + d * p), behavior: 'instant' }); });
    await wait(400); result.fastReverse = await read(page); assert.ok(Math.abs(Number(result.fastReverse.root.galleryProgress) - .21) < .002);
    await seek(page, .58); const beforeResize = await read(page); await page.setViewportSize({ width: viewport.width, height: viewport.height - 80 }); await wait(350); result.resize = await read(page);
    assert.ok(Math.abs(Number(result.resize.root.galleryProgress) - Number(beforeResize.root.galleryProgress)) < .002); statement(result.resize);
    await page.setViewportSize(viewport);
    await page.waitForFunction(previous => document.querySelector('.dsp25-motion-runway')?.dataset.galleryDistance !== previous, result.resize.runway.galleryDistance);
    await wait(80); await seek(page, 0); result.finalOpening = await read(page); assert.equal(result.finalOpening.intro.ariaHidden, 'true'); assert.ok(!result.finalOpening.models.some(model => model.visible));
    layout(result.finalOpening); clean(evidence); result.checks.push('Reverse restores the statement; hidden retained scene stops drawing; fast reverse and resize preserve native progress.');
  } catch (error) { result.failure = { message: error.message, stack: error.stack }; result.failureState = await read(page).catch(() => null); await shot(page, `failure-${label}`).catch(() => {}); throw error; }
  finally { await context.close(); await writeFile(join(output, `acceptance-${label}.json`), JSON.stringify(result, null, 2)); }
  return result;
}
async function edge(browser, base, name, options) {
  const { page, context, evidence } = await fixture(browser, base, options), result = { name, evidence };
  try {
    result.opening = await open(page, base); result.statement = await seek(page, .58); statement(result.statement); assert.equal(evidence.glbs.length, 0); await shot(page, `${name}-statement`);
    await seek(page, 1); await pause(page);
    if (!options.empty) result.studio = await settle(page, !!options.failModel); else { await wait(250); result.studio = await read(page); assert.equal(result.studio.canvas.count, 0); }
    if (options.failModel) { assert.equal(result.studio.stage.phase, 'error'); assert.ok(evidence.failedGLBs.includes(options.failModel)); await nav(page).click(); result.recovered = await settle(page); }
    result.reverse = await seek(page, .58); statement(result.reverse); clean(evidence);
  } catch (error) { result.failure = error.message; result.failureState = await read(page).catch(() => null); await shot(page, `${name}-failure`).catch(() => {}); throw error; }
  finally { await context.close(); await writeFile(join(output, `${name}.json`), JSON.stringify(result, null, 2)); }
  return result;
}
async function auth(browser, base, requested = '') {
  const { page, context, evidence } = await fixture(browser, base, { login: true }), result = { requested, evidence };
  const label = requested ? 'auth-valid-return' : 'auth-default';
  try {
    await page.goto(new URL(`/login${requested ? `?return=${encodeURIComponent(requested)}` : ''}`, base).href, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Email', { exact: true }).fill(user.email); await page.getByLabel('Password', { exact: true }).fill('StatementQa2026!');
    await page.getByRole('button', { name: 'Sign in', exact: true }).last().click();
    await page.waitForURL(url => url.pathname + url.search === (requested || '/')); result.destination = page.url();
    if (!requested) { await root(page).waitFor(); await root(page).and(page.locator('[data-allowed="true"]')).waitFor(); await wait(300); result.state = await read(page); assert.ok(Number(result.state.root.galleryProgress) < .001); assert.equal(result.state.canvas.count, 0); result.blackPixels = await blackPixels(page); assert.ok(result.blackPixels.maxRGB <= 4); }
    assert.equal(evidence.fixtureWrites.length, 1); clean(evidence); await shot(page, label);
  } catch (error) { result.failure = error.message; result.url = page.url(); await shot(page, `${label}-failure`).catch(() => {}); throw error; }
  finally { await context.close(); await writeFile(join(output, `${label}.json`), JSON.stringify(result, null, 2)); }
  return result;
}
async function record(browser, base) {
  const { page, context, evidence } = await fixture(browser, base, { video: true }), result = { evidence, chapters: [] }; let video;
  const chapter = async label => { const state = await read(page); result.chapters.push({ label, at: Date.now(), progress: Number(state.root.galleryProgress), product: state.carousel.carouselProduct }); };
  try {
    await open(page, base); video = page.video(); result.recordingStart = Date.now(); await chapter('Black opening'); await wait(650);
    const distance = Number((await read(page)).runway.galleryDistance);
    for (let i = 0; i < 9; i++) { await page.mouse.wheel(0, distance * .058); await wait(150); }
    await chapter('Full statement; native scroll stopped'); await wait(950);
    for (let i = 0; i < 9; i++) { await page.mouse.wheel(0, distance * .058); await wait(130); }
    await seek(page, 1); await pause(page); await settle(page); await chapter('Studio carousel'); await wait(450); await nav(page).click(); await settle(page); await chapter('Next product');
    await page.getByRole('button', { name: 'Inspect', exact: true }).click(); await page.getByRole('button', { name: 'Rotate right', exact: true }).click(); await wait(600); await page.keyboard.press('Escape');
    await chapter('Native reverse to statement'); for (let i = 0; i < 9; i++) { await page.mouse.wheel(0, -distance * .052); await wait(130); } await wait(650);
    result.recordingEnd = Date.now(); result.final = await read(page); clean(evidence);
  } catch (error) { result.failure = error.message; throw error; }
  finally { await context.close(); if (video) result.video = await video.path(); await writeFile(join(output, 'recording.json'), JSON.stringify(result, null, 2)); }
  return result;
}

process.env.VITE_STORE_MODE = 'api'; process.env.VITE_SHOP_API_URL = '/api/shop'; process.env.VITE_EXPERIENCE_TESTS = 'true';
const probe = portProbe(); await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve)); const port = probe.address().port; await new Promise(resolve => probe.close(resolve));
const vite = await createServer({ ...viteConfig, root: fileURLToPath(new URL('../../frontend/', import.meta.url)), configFile: false, envFile: false, cacheDir: join(output, 'vite-cache'), server: { ...viteConfig.server, host: '127.0.0.1', port, strictPort: true, hmr: false, proxy: {} } });
let browser;
try {
  await writeFile(join(output, 'catalog-readonly-snapshot.json'), JSON.stringify(snapshot, null, 2)); const original = await assets(), results = [];
  const priorAssets = join(homedir(), '.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/showroom-carousel-20261130/before/assets.json');
  if (existsSync(priorAssets)) assert.deepEqual(original, JSON.parse(await readFile(priorAssets, 'utf8')), 'The catalog GLBs match the pre-existing carousel baseline.');
  await vite.listen(); const base = new URL(vite.resolvedUrls.local[0]); browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const flags = process.argv.slice(2), all = flags.length === 0;
  if (all || flags.includes('--auth')) { results.push(await auth(browser, base)); results.push(await auth(browser, base, '/shop')); }
  if (all || flags.includes('--desktop')) results.push(await acceptance(browser, base, desktop));
  if (all || flags.includes('--mobile')) { results.push(await acceptance(browser, base, mobile)); results.push(await acceptance(browser, base, mobile, true)); }
  if (flags.includes('--reduced')) results.push(await acceptance(browser, base, mobile, true));
  if (all || flags.includes('--edge')) { results.push(await edge(browser, base, 'slow-glbs', { slowModels: true })); results.push(await edge(browser, base, 'failed-glb', { failModel: products.find(p => p.id === 'ohlins').modelUrl.split('?')[0] })); results.push(await edge(browser, base, 'empty-catalog', { empty: true })); }
  if (all || flags.includes('--record')) results.push(await record(browser, base));
  assert.deepEqual(await assets(), original, 'Every original catalog GLB hash must remain unchanged.');
  await writeFile(join(output, `suite${all ? '' : `-${flags.map(f => f.replace(/^--/, '')).join('-')}`}.json`), JSON.stringify({ browser: await browser.version(), base: base.origin, sourceSnapshot: snapshotPath, originalAssets: original, results, limitations: ['API/session/login are isolated response fixtures, not live authentication.', 'Desktop Chrome uses hardware WebGL; 390px is viewport/touch emulation, not a physical phone.', 'No physical-display FPS or GPU timing benchmark was requested or claimed.'] }, null, 2));
  console.log(`PASS ${results.length} real Chrome statement/GLB cases; isolated API/session fixtures; no backend writes; ${original.length} original GLB hashes unchanged.`);
} finally { try { await browser?.close(); } finally { await vite.close(); } }
