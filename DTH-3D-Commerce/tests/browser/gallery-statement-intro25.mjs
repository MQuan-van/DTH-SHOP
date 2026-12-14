/** Actual React/GLB acceptance; all browser API/session responses are isolated fixtures. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer as portProbe } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import viteConfig from '../../frontend/vite.config.mjs';
import { DEFAULT_EXPERIENCE } from '../../shared/experience.mjs';
// Historical model-intro acceptance; current entry is statement-only-intro25.mjs.
import * as motion25 from '../fixtures/legacy-gallery-motion25.logic.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
const sharp = require('sharp');
const output = process.env.DTH_GALLERY_STATEMENT_EVIDENCE;
assert.ok(output, 'Set DTH_GALLERY_STATEMENT_EVIDENCE.'); await mkdir(output, { recursive: true });
const smoke = process.argv.includes('--smoke');
const mobileOnly = process.argv.includes('--mobile');
const integrationOnly = process.argv.includes('--integration');
const hardware = process.env.DTH_GALLERY_SOFTWARE !== 'true';
const desktop = { width: 1440, height: 900 }, mobile = { width: 390, height: 844 };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const user = { id: 'gallery-statement-isolated', email: 'gallery-statement@example.test', role: 'customer',
  garageVehicleIds: [], garageRevision: 0, savedVehicleId: null, createdAt: '2026-01-01T00:00:00.000Z' };
let snapshot;
try {
  const get = async path => { const response = await fetch(`http://127.0.0.1:5000/api/shop${path}`, { signal: AbortSignal.timeout(7000) }); assert.equal(response.status, 200); return response.json(); };
  const [products, vehicles, models] = await Promise.all([get('/products'), get('/vehicles'), get('/ai-assets/models')]);
  snapshot = { capturedAt: new Date().toISOString(), source: 'read-only local API GET', products: products.data, vehicles: vehicles.data, models: models.data };
  await writeFile(join(output, 'catalog-readonly-snapshot.json'), JSON.stringify(snapshot, null, 2));
} catch (error) {
  snapshot = JSON.parse(await readFile(join(output, 'catalog-readonly-snapshot.json'), 'utf8').catch(() =>
    readFile('C:/Users/ROG STRIX/.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/shop-build-completion-20261129/catalog-readonly-snapshot.json', 'utf8')));
  console.log('Using prior verified read-only catalog snapshot:', error.code || error.cause?.code || error.message);
}
const ttx = snapshot.products.find(product => product.id === 'ohlins'); assert.ok(ttx?.modelUrl);

async function fixture(browser, base, options = {}) {
  const viewport = options.viewport || desktop;
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', hasTouch: viewport.width < 600, isMobile: viewport.width < 600,
    reducedMotion: options.reduced ? 'reduce' : 'no-preference',
    ...(options.video ? { recordVideo: { dir: output, size: options.viewport || desktop } } : {}) });
  const evidence = { errors: [], unexpected: [], writes: [], glbs: [] };
  await context.addInitScript(() => {
    sessionStorage.setItem('dth.ignition.seen.v1', '1');
    sessionStorage.setItem('dth.story.visited.v1:api:gallery-statement-isolated', '1');
    window.galleryMotionEvidence = { maximumCanvases: 0, draws: 0, detachedDraws: 0, wheelListeners: 0, measureFrames: false, frameClears: [] };
    window.galleryMotionIdentities = { objects: new WeakMap(), next: 1 };
    const ownedCanvases = new WeakSet();
    new MutationObserver(() => { window.galleryMotionEvidence.maximumCanvases = Math.max(window.galleryMotionEvidence.maximumCanvases,
      document.querySelectorAll('[data-studio="spatial25"] canvas').length); }).observe(document, { subtree: true, childList: true });
    for (const name of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
      const proto = window[name]?.prototype; if (!proto) continue;
      for (const method of ['drawElements', 'drawArrays']) {
        const original = proto[method]; proto[method] = function (...args) {
          if (this.canvas.closest('[data-studio="spatial25"]')) ownedCanvases.add(this.canvas);
          if (ownedCanvases.has(this.canvas)) {
            window.galleryMotionEvidence.draws++; if (!this.canvas.isConnected) window.galleryMotionEvidence.detachedDraws++;
          }
          return original.apply(this, args);
        };
      }
      const clear = proto.clear; proto.clear = function (...args) {
        if (window.galleryMotionEvidence.measureFrames && this.canvas.closest('[data-studio="spatial25"]')) window.galleryMotionEvidence.frameClears.push(performance.now());
        return clear.apply(this, args);
      };
    }
  });
  await context.route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== base.origin) return route.abort();
    if (url.pathname.endsWith('.glb')) evidence.glbs.push(url.pathname);
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (request.method() !== 'GET') { evidence.writes.push(`${request.method()} ${url.pathname}`); return route.fulfill({ status: 405, json: {} }); }
    const responses = {
      '/api/shop/auth/me': { user, csrf: 'isolated-gallery-motion-csrf' },
      '/api/shop/products': { data: snapshot.products }, '/api/shop/vehicles': { data: snapshot.vehicles },
      '/api/shop/ai-assets/models': { data: snapshot.models || {} },
      '/api/shop/chat/conversations': { data: [] },
      '/api/shop/experience/home': { data: { config: { ...DEFAULT_EXPERIENCE, productId: ttx.id }, version: 1 } },
    };
    if (url.pathname === '/api/shop/chat/events') return route.fulfill({ status: 204 });
    if (responses[url.pathname]) return route.fulfill({ json: responses[url.pathname] });
    evidence.unexpected.push(url.pathname); return route.fulfill({ status: 404, json: {} });
  });
  evidence.pageCreatedAt = Date.now();
  const page = await context.newPage(); page.setDefaultTimeout(30000); page.on('pageerror', error => evidence.errors.push(error.message));
  return { page, context, evidence };
}
const studio = page => page.locator('[data-studio="spatial25"][data-live="true"]');
async function open(page, base) {
  await page.goto(base.href, { waitUntil: 'domcontentloaded' });
  await studio(page).waitFor(); await page.evaluate(() => document.fonts.ready);
  await studio(page).and(page.locator('[data-allowed="true"]')).waitFor({ timeout: 60000 });
}
async function capture(page, name) { await page.screenshot({ path: join(output, `${name}.png`) }); }
async function noOverflow(page) { assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }

/** Read actual rendered registry telemetry, never fixture scene geometry. */
async function readScene(page) {
  return page.evaluate(() => {
    const root = document.querySelector('[data-studio="spatial25"][data-live="true"]');
    const stage = root?.querySelector('.s25-stage-canvas');
    if (!root || !stage) throw new Error('Active Spatial25 scene is missing.');
    const parse = (value, fallback = null) => { try { return JSON.parse(value); } catch { return fallback; } };
    const identity = object => {
      const cache = window.galleryMotionIdentities; if (!object) return null;
      if (!cache.objects.has(object)) cache.objects.set(object, cache.next++);
      return cache.objects.get(object);
    };
    const rect = element => { const r = element?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, width: r.width, height: r.height, bottom: r.bottom, right: r.right } : null; };
    const context = stage.querySelector('canvas')?.getContext('webgl2'), debug = context?.getExtension('WEBGL_debug_renderer_info');
    const statement = root.querySelector('[data-gallery-statement], .dsp25-statement, .dsp25-motion-statement');
    const words = statement ? [...statement.querySelectorAll('[data-statement-word], [data-gallery-word], .dsp25-statement-word, .dsp25-motion-word')].map(node => {
      const style = getComputedStyle(node);
      return { text: node.textContent, opacity: Number(style.opacity), blur: Number(/blur\(([\d.]+)px\)/.exec(style.filter)?.[1] || 0), y: style.transform === 'none' ? 0 : new DOMMatrixReadOnly(style.transform).m42, transform: style.transform, rect: rect(node) };
    }) : [];
    const statementStyle = statement ? getComputedStyle(statement) : null;
    const callout = root.querySelector('.dsp25-callout'), calloutStyle = callout ? getComputedStyle(callout) : null;
    const ancestors = []; for (let node = root.querySelector('.dsp25-motion-pin'); node; node = node.parentElement) {
      const c = getComputedStyle(node); ancestors.push({ tag: node.tagName, class: node.className, rect: rect(node), position: c.position, overflowX: c.overflowX, overflowY: c.overflowY, transform: c.transform, contain: c.contain });
    }
    return {
      progress: Number(root.dataset.galleryProgress), phase: root.dataset.galleryPhase,
      rootState: { ...root.dataset },
      targetProgress: Number(root.dataset.galleryRawProgress ?? root.dataset.galleryTargetProgress ?? root.dataset.galleryProgress),
      studioProgress: Number(root.dataset.galleryStudio ?? 0),
      orbit: Number(root.dataset.galleryOrbitDeg), reveal: Number(root.dataset.galleryReveal), theme: Number(root.dataset.galleryTheme),
      models: parse(stage.dataset.galleryModels, []), stagePhase: stage.dataset.phase,
      camera: parse(stage.querySelector('canvas')?.dataset.spatialCamera25),
      control: parse(stage.querySelector('canvas')?.dataset.galleryControl25),
      gpu: debug ? { vendor: context.getParameter(debug.UNMASKED_VENDOR_WEBGL), renderer: context.getParameter(debug.UNMASKED_RENDERER_WEBGL) } : null,
      canvases: root.querySelectorAll('canvas').length,
      identity: { canvas: identity(stage.querySelector('canvas')), field: identity(root.querySelector('.dsp25-color-wash')) },
      statement: statement ? { text: statement.textContent.replace(/\s+/g, ' ').trim(), ariaLabel: statement.getAttribute('aria-label'),
        ariaHidden: statement.getAttribute('aria-hidden'), opacity: Number(statementStyle.opacity), visibility: statementStyle.visibility,
        data: { ...statement.dataset }, rect: rect(statement), headingRect: rect(statement.querySelector('h2')), words } : null,
      callout: callout ? { ariaHidden: callout.getAttribute('aria-hidden'), opacity: Number(calloutStyle.opacity), visibility: calloutStyle.visibility, rect: rect(callout) } : null,
      wash: { pointer: root.querySelector('.dsp25-color-wash')?.dataset.pointer,
        running: root.querySelector('.dsp25-color-wash')?.dataset.running,
        response: getComputedStyle(root.querySelector('.dsp25-color-wash-response')).transform,
        pool: getComputedStyle(root.querySelector('.dsp25-color-wash-pool')).transform },
      draws: { ...window.galleryMotionEvidence },
      geometry: { pin: rect(root.querySelector('.dsp25-motion-pin')), hero: rect(root.querySelector('.dsp25-hero')), canvas: rect(stage.querySelector('canvas')), ancestors },
    };
  });
}

async function sourceAssets() {
  const selection = motion25.gallerySequenceProducts25(snapshot.products); assert.ok(selection.available);
  const products = selection.models || [...selection.parts, selection.ttx];
  return Promise.all(products.map(async product => {
    const bytes = await readFile(fileURLToPath(new URL(`../../frontend/public${product.modelUrl}`, import.meta.url)));
    assert.equal(bytes.readUInt32LE(0), 0x46546c67, `${product.id} must be a real GLB.`);
    assert.equal(bytes.readUInt32LE(4), 2); assert.equal(bytes.readUInt32LE(8), bytes.length);
    return { id: product.id, url: product.modelUrl, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  }));
}

function almost(a, b, tolerance = .003) { assert.ok(Math.abs(a - b) <= tolerance, `${a} differs from ${b} by more than ${tolerance}.`); }
const rounded = value => typeof value === 'number' ? Math.round(value * 1e6) / 1e6 : Array.isArray(value) ? value.map(rounded) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, child]) => [key, rounded(child)])) : value;
const scenePose = scene => rounded({ models: scene.models.map(({ id, uuid, position, rotation, scale, visible }) => ({ id, uuid, position, rotation, scale, visible })), camera: scene.camera });
async function imageDifference(left, right) {
  const a = await sharp(left).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const b = await sharp(right).resize(a.info.width, a.info.height).removeAlpha().raw().toBuffer();
  let sum = 0; for (let index = 0; index < b.length; index++) sum += Math.abs(a.data[index] - b[index]);
  return sum / b.length;
}

const statementText = 'This project is a chance to learn, experiment and push my limits.';
const findModel = (scene, id) => { const model = scene.models.find(model => model.id === id); assert.ok(model, `Missing real model ${id}.`); return model; };
const introPose = scene => rounded({ models: scene.models.map(({ id, uuid, position, rotation, radius, visible }) => ({ id, uuid, position, rotation, radius, visible })), camera: scene.camera,
  words: scene.statement?.words.map(({ opacity, blur, transform }) => ({ opacity, blur, transform })), statementOpacity: scene.statement?.opacity });
async function ready(page, base) {
  await open(page, base); await page.locator('.s25-stage-canvas[data-phase="ready"]').waitFor({ timeout: 180000 });
  await page.waitForFunction(() => JSON.parse(document.querySelector('.s25-stage-canvas')?.dataset.galleryModels || '[]').filter(model => model.ready).length === 4, null, { timeout: 180000 });
}
async function seek(page, target, settle = true) {
  await page.evaluate(p => {
    const runway = document.querySelector('.dsp25-motion-runway');
    window.scrollTo({ top: (p === 1 ? Math.ceil : Math.round)(Number(runway.dataset.galleryStart) + Number(runway.dataset.galleryDistance) * p), behavior: 'instant' });
  }, target);
  await page.waitForFunction(p => Math.abs(Number(document.querySelector('[data-studio="spatial25"]').dataset.galleryRawProgress) - p) < .001, target);
  if (settle) await page.waitForFunction(p => Math.abs(Number(document.querySelector('[data-studio="spatial25"]').dataset.galleryProgress) - p) < .0002, target);
  if (settle) await wait(100); const scene = await readScene(page);
  assert.ok(scene.geometry.canvas.bottom > 100 && scene.geometry.canvas.y < 200, `Pinned canvas escaped viewport at ${target}.`);
  return scene;
}
async function firstDraw(page, id) {
  await page.waitForFunction(id => JSON.parse(document.querySelector('.s25-stage-canvas')?.dataset.galleryModels || '[]').some(model => model.id === id && model.rendered), id, { timeout: 20000 });
}
async function smokeCase(browser, base, viewport) {
  const { page, context, evidence } = await fixture(browser, base, { viewport }); const samples = [];
  try {
    await ready(page, base);
    for (const p of [0, .06, .18, .27, .34, .48, .6, .75, .85, .89, .95, 1]) {
      samples.push(await seek(page, p)); await capture(page, `smoke-${viewport.width}-${p}`); await noOverflow(page);
    }
    assert.equal(evidence.errors.length, 0); assert.equal(evidence.unexpected.length, 0); assert.equal(evidence.writes.length, 0);
  } finally { await context.close(); await writeFile(join(output, `smoke-${viewport.width}.json`), JSON.stringify({ samples, evidence }, null, 2)); }
}

async function sampleTail(page, p) {
  return page.evaluate(async target => {
    const root = document.querySelector('[data-studio="spatial25"]'), runway = document.querySelector('.dsp25-motion-runway');
    const started = performance.now(), samples = [];
    window.scrollTo({ top: Number(runway.dataset.galleryStart) + Number(runway.dataset.galleryDistance) * target, behavior: 'instant' });
    await new Promise(resolve => {
      const frame = now => {
        samples.push({ ms: now - started, raw: Number(root.dataset.galleryRawProgress), p: Number(root.dataset.galleryProgress) });
        if (now - started < 450) requestAnimationFrame(frame); else resolve();
      }; requestAnimationFrame(frame);
    }); return samples;
  }, p);
}
async function nativeTour(page, from, to, duration) {
  await page.evaluate(async ({ from, to, duration }) => {
    const runway = document.querySelector('.dsp25-motion-runway'), start = Number(runway.dataset.galleryStart), distance = Number(runway.dataset.galleryDistance), started = performance.now();
    await new Promise(resolve => { const frame = now => {
      const t = Math.min(1, (now - started) / duration); window.scrollTo({ top: start + distance * (from + (to - from) * t), behavior: 'instant' });
      if (t < 1) requestAnimationFrame(frame); else requestAnimationFrame(resolve);
    }; requestAnimationFrame(frame); });
  }, { from, to, duration });
}
async function touchPan(page, context, viewport, up = true) {
  const touch = await context.newCDPSession(page), from = viewport.height * (up ? .75 : .35), to = viewport.height * (up ? .35 : .75);
  try {
    await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: viewport.width / 2, y: from, id: 0 }] });
    for (let index = 1; index <= 12; index++) { await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: viewport.width / 2, y: from + (to - from) * index / 12, id: 0 }] }); await wait(20); }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(400);
  } finally { await touch.detach(); }
}
function statementClear(scene) {
  const box = scene.statement.headingRect, canvas = scene.geometry.canvas;
  assert.ok(box.x >= 0 && box.x + box.width <= canvas.right + 1);
  for (const model of scene.models.filter(model => model.visible && model.projected)) {
    const x = canvas.x + model.projected[0] * canvas.width, y = canvas.y + model.projected[1] * canvas.height;
    assert.ok(!(x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height), `Real model ${model.id} centre covers statement at p${scene.progress}.`);
  }
}
async function acceptance(browser, base, viewport, reduced = false) {
  const { page, context, evidence } = await fixture(browser, base, { viewport, reduced, video: viewport.width === desktop.width && !reduced });
  const result = { viewport, reduced, checks: [], samples: [] }; let video;
  const sequence = motion25.gallerySequenceProducts25(snapshot.products), ids = sequence.models.map(product => product.id), schedule = motion25.galleryMotionSchedule25(ids.length);
  try {
    await ready(page, base); video = page.video(); const initial = await seek(page, 0);
    result.gpu = initial.gpu; if (hardware) assert.ok(initial.gpu?.renderer && !/SwiftShader|software/i.test(initial.gpu.renderer));
    const identity = initial.identity, uuids = Object.fromEntries(initial.models.map(model => [model.id, model.uuid])), requests = evidence.glbs.length;
    assert.equal(ids.length, 4); assert.ok(initial.models.every(model => !model.visible)); assert.ok(initial.models[0].position[0] < 0);
    for (let index = 0; index < schedule.midpointOrdinal; index++) {
      const w = schedule.introductions[index], span = w.arrival[1] - w.arrival[0];
      const early = await seek(page, w.arrival[0] + span * .2), near = await seek(page, w.arrival[0] + span * .85);
      const h1 = await seek(page, w.hold[0] + (w.hold[1] - w.hold[0]) * .25); await firstDraw(page, ids[index]);
      const h2 = await seek(page, w.hold[0] + (w.hold[1] - w.hold[0]) * .75), departing = await seek(page, w.departure[0] + (w.departure[1] - w.departure[0]) * .65);
      if (!reduced) { assert.ok(findModel(early, ids[index]).position[0] < findModel(near, ids[index]).position[0]); assert.ok(findModel(departing, ids[index]).position[0] > .3); }
      assert.deepEqual(rounded(findModel(h1, ids[index]).position), rounded(findModel(h2, ids[index]).position));
      almost(findModel(h2, ids[index]).projected[0], .5, .015);
      assert.equal(findModel(departing, ids[index]).uuid, uuids[ids[index]]);
      result.samples.push(h2, departing); await seek(page, (w.hold[0] + w.hold[1]) / 2); await capture(page, `centre-${index + 1}-${viewport.width}${reduced ? '-reduced' : ''}`);
    }
    result.checks.push('First two real GLBs arrive from left, hold at centre, then depart right with stable identities.');
    const beforeText = await seek(page, schedule.statementReveal[0] - .001); assert.equal(beforeText.statement.ariaHidden, 'true');
    assert.ok(findModel(beforeText, ids[schedule.midpointOrdinal - 1]).position[0] > .3);
    const partialP = (schedule.statementReveal[0] + schedule.statementReveal[1]) / 2;
    let partial = await seek(page, partialP); result.samples.push(partial);
    assert.equal(await page.getByRole('heading', { name: statementText, exact: true }).count(), 1);
    assert.equal(partial.statement.words.map(word => word.text).join(' '), statementText); assert.equal(partial.statement.words.length, 12);
    if (!reduced) {
      assert.ok(partial.statement.words[0].opacity > partial.statement.words.at(-1).opacity);
      assert.ok(partial.statement.words.at(-1).blur > partial.statement.words[0].blur);
      assert.equal(partial.statement.data.fullyRevealed, 'false');
      const tailTarget = partialP + .035; result.tail = await sampleTail(page, tailTarget);
      const caught = result.tail.find(sample => sample.raw > tailTarget - .001 && Math.abs(sample.p - sample.raw) < .0002);
      assert.ok(caught && caught.ms < 330, `Master scrub failed to catch up: ${JSON.stringify(result.tail)}`);
      assert.ok(result.tail.some(sample => sample.raw > tailTarget - .001 && Math.abs(sample.p - sample.raw) > .002));
      partial = await readScene(page); await wait(500); assert.deepEqual(introPose(await readScene(page)), introPose(partial));
      const back = await seek(page, partialP - .025); assert.ok(back.statement.words[5].opacity < partial.statement.words[5].opacity);
      result.checks.push('12 semantic words stagger blur→sharp; one short scrub tail catches up, stops and reverses without replaying.');
    }
    const readP = (Math.max(schedule.introduction[1], schedule.statementReveal[1]) + schedule.orbit[0]) / 2;
    const full = await seek(page, readP); for (const id of ids) await firstDraw(page, id);
    assert.equal(full.statement.data.fullyRevealed, 'true'); assert.ok(full.statement.words.every(word => word.opacity === 1 && word.blur === 0));
    almost(full.orbit, 0); almost(full.statement.opacity, 1); statementClear(full); result.samples.push(full); await capture(page, `statement-full-${viewport.width}${reduced ? '-reduced' : ''}`);
    const paused = await readScene(page); await wait(700); assert.deepEqual(introPose(await readScene(page)), introPose(paused));
    result.checks.push('Midpoint derives from second of four models; fully sharp statement has a separate readable hold before orbit.');
    for (const p of [schedule.orbit[0] + .025, (schedule.orbit[0] + schedule.orbit[1]) / 2, schedule.orbit[1]]) {
      const scene = await seek(page, p); result.samples.push(scene); statementClear(scene); almost(scene.statement.opacity, 1); assert.equal(scene.studioProgress, 0);
    }
    for (let index = 0; index < ids.length; index++) {
      const w = motion25.galleryPartWindow25(index, ids.length, 'exit'), mid = await seek(page, (w[0] + w[1]) / 2); result.samples.push(mid);
      almost(mid.statement.opacity, 1); assert.equal(mid.studioProgress, 0);
      const edge = await seek(page, w[1] - .0003), model = findModel(edge, ids[index]);
      if (!reduced) assert.ok(model.projected[0] < 0 || model.projected[0] > 1 || model.projected[1] < 0 || model.projected[1] > 1, `${model.id} disappeared before leaving viewport.`);
      const gone = await seek(page, w[1] + .0003); assert.ok(!findModel(gone, ids[index]).visible);
      await capture(page, `exit-${index + 1}-${viewport.width}${reduced ? '-reduced' : ''}`);
    }
    const fade = await seek(page, (schedule.statementFade[0] + schedule.statementFade[1]) / 2); result.samples.push(fade);
    assert.ok(fade.models.every(model => !model.visible)); assert.ok(fade.statement.opacity > 0 && fade.statement.opacity < 1); assert.equal(fade.studioProgress, 0);
    const gap = await seek(page, schedule.studio[0] - .0003); assert.ok(gap.models.every(model => !model.visible)); almost(gap.statement.opacity, 0, .001);
    const final = await seek(page, 1); assert.equal(final.identity.canvas, identity.canvas); assert.equal(final.identity.field, identity.field);
    assert.equal(final.draws.maximumCanvases, 1); assert.equal(evidence.glbs.length, requests);
    for (const model of final.models) assert.equal(model.uuid, uuids[model.id]);
    assert.equal(final.statement.ariaHidden, 'true'); assert.ok(final.callout.opacity > .99); await capture(page, `studio-${viewport.width}${reduced ? '-reduced' : ''}`); await noOverflow(page);
    result.checks.push('Shared 3D orbit, four physical sequential exits, then statement fade, then existing Studio; no extra TTX hero or new Canvas.');
    for (const prior of [...result.samples].reverse()) { const back = await seek(page, prior.progress); assert.deepEqual(introPose(back), introPose(prior)); }
    result.checks.push('Reverse from Studio and arbitrary intro/text/orbit/exit seeks restores exact settled scene and words.');
    await seek(page, readP); const idle = await readScene(page), first = join(output, `idle-before-${viewport.width}${reduced ? '-reduced' : ''}.png`), last = join(output, `idle-after-${viewport.width}${reduced ? '-reduced' : ''}.png`);
    await page.screenshot({ path: first }); await wait(reduced ? 800 : 10000); const idleAfter = await readScene(page); await page.screenshot({ path: last });
    assert.deepEqual(introPose(idleAfter), introPose(idle)); result.idleDifference = await imageDifference(first, last);
    if (reduced) { assert.equal(idleAfter.wash.pool, idle.wash.pool); assert.equal(result.idleDifference, 0); }
    else { assert.notEqual(idleAfter.wash.pool, idle.wash.pool); assert.ok(result.idleDifference > .02); }
    if (viewport.width === mobile.width && !reduced) { await touchPan(page, context, viewport); const moved = await readScene(page); assert.ok(moved.targetProgress > idle.targetProgress); await touchPan(page, context, viewport, false); assert.ok((await readScene(page)).targetProgress < moved.targetProgress); }
    if (viewport.width === desktop.width && !reduced) {
      await seek(page, partialP); await page.setViewportSize({ width: 1100, height: 760 }); await wait(400); almost((await readScene(page)).targetProgress, partialP, .001);
      await page.setViewportSize(desktop); await wait(400); await noOverflow(page);
      await seek(page, 0); await wait(400); result.recordingStart = Date.now();
      const firstHold = schedule.introductions[0].hold, secondHold = schedule.introductions[1].hold;
      const stops = [[(firstHold[0] + firstHold[1]) / 2, 2500, 900], [(secondHold[0] + secondHold[1]) / 2, 3500, 900], [partialP, 3500, 1000], [partialP - .03, 1200, 300], [readP, 3500, 1600], [schedule.exit[0], 3500, 0], [schedule.exit[1], 3500, 500], [1, 3500, 1500], [partialP, 7000, 700], [0, 5000, 0]];
      let from = 0; for (const [to, ms, pause] of stops) { await nativeTour(page, from, to, ms); await wait(pause); from = to; }
      result.recordingEnd = Date.now();
      result.checks.push('Recorded native down/paused-centres/partial-text reversal/read/orbit/exits/Studio/reverse on actual hardware.');
      const remountBefore = await seek(page, partialP), content = scene => rounded({ positions: scene.models.map(({ id, position, rotation, radius, visible }) => ({ id, position, rotation, radius, visible })), words: scene.statement.words.map(({ opacity, blur, y }) => ({ opacity, blur, y })) });
      await seek(page, partialP + .02, false);
      await page.locator('.dsp25-live-end a').first().evaluate(node => node.click()); await studio(page).waitFor({ state: 'detached' }); await wait(350);
      const stoppedDraws = await page.evaluate(() => ({ ...window.galleryMotionEvidence })); await wait(500);
      const afterLeave = await page.evaluate(() => ({ ...window.galleryMotionEvidence })); assert.equal(afterLeave.draws, stoppedDraws.draws); assert.equal(afterLeave.detachedDraws, 0);
      await page.goBack(); await studio(page).waitFor(); await page.locator('.s25-stage-canvas[data-phase="ready"]').waitFor({ timeout: 120000 });
      await page.waitForFunction(() => JSON.parse(document.querySelector('.s25-stage-canvas')?.dataset.galleryModels || '[]').filter(model => model.ready).length === 4);
      const remounted = await seek(page, partialP), beforeContent = content(remountBefore), afterContent = content(remounted);
      result.remount = { beforeProgress: remountBefore.progress, afterProgress: remounted.progress, before: beforeContent, after: afterContent, afterLeave };
      assert.deepEqual(afterContent.positions, beforeContent.positions);
      // Native CSS scroll positions quantize to pixels after route reflow. The
      // same requested progress may differ below one pixel; compare word styles
      // within subpixel bounds rather than inventing identical input samples.
      afterContent.words.forEach((word, index) => { almost(word.opacity, beforeContent.words[index].opacity, .004); almost(word.blur, beforeContent.words[index].blur, .025); almost(word.y, beforeContent.words[index].y, .04); });
      assert.equal(remounted.draws.maximumCanvases, 1);
      result.checks.push('Route leave during active scrub cleans old draws/tween; re-entry restores exact content at the same native progress with one Canvas.');
    }
    result.final = await readScene(page); assert.equal(evidence.errors.length, 0); assert.equal(evidence.unexpected.length, 0); assert.equal(evidence.writes.length, 0);
  } finally { await context.close(); if (video) result.video = await video.path(); result.evidence = evidence; await writeFile(join(output, `acceptance-${viewport.width}${reduced ? '-reduced' : ''}.json`), JSON.stringify(result, null, 2)); }
  return result;
}
async function integrationCase(browser, base) {
  const { page, context, evidence } = await fixture(browser, base); const result = { evidence };
  try {
    await ready(page, base); const state = await seek(page, .51), canvasId = state.identity.canvas, fieldId = state.identity.field;
    for (let x = 180; x < 1200; x += 120) await page.mouse.move(x, 350, { steps: 2 });
    const pointer = await readScene(page); await wait(1500); const relaxed = await readScene(page);
    assert.notEqual(pointer.wash.response, 'matrix(1, 0, 0, 1, 0, 0)'); assert.equal(relaxed.wash.pointer, 'idle'); assert.deepEqual(introPose(pointer), introPose(relaxed));
    result.pointer = { moving: pointer.wash, relaxed: relaxed.wash };
    const overview = await seek(page, 1); await firstDraw(page, 'ohlins');
    await page.locator('.dsp25-inspect').click(); await page.getByRole('button', { name: 'Rotate right', exact: true }).click();
    await page.waitForFunction(prior => JSON.parse(document.querySelector('.s25-stage-canvas canvas').dataset.spatialCamera25).position.some((value, index) => Math.abs(value - prior[index]) > .001), overview.camera.position);
    const rotated = await readScene(page); await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await page.waitForFunction(prior => JSON.parse(document.querySelector('.s25-stage-canvas canvas').dataset.spatialCamera25).position.some((value, index) => Math.abs(value - prior[index]) > .001), rotated.camera.position);
    await page.getByRole('button', { name: 'Reset', exact: true }).click();
    await page.getByRole('button', { name: 'Expand 3D view', exact: true }).click(); await page.getByRole('dialog', { name: 'Expanded 3D product inspection' }).waitFor();
    assert.equal((await readScene(page)).identity.canvas, canvasId); await page.getByRole('button', { name: 'Close expanded view', exact: true }).click(); await wait(300);
    const restored = await seek(page, .51); assert.equal(restored.identity.canvas, canvasId); assert.equal(restored.identity.field, fieldId); assert.deepEqual(introPose(restored), introPose(state));
    await seek(page, 0); await page.getByRole('link', { name: 'Skip to collection', exact: true }).focus(); await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('[data-studio="spatial25"]').dataset.galleryComplete === 'true');
    result.final = await readScene(page); assert.equal(result.final.draws.maximumCanvases, 1);
    assert.equal(evidence.errors.length, 0); assert.equal(evidence.unexpected.length, 0); assert.equal(evidence.writes.length, 0);
  } finally { await context.close(); await writeFile(join(output, 'integration-results.json'), JSON.stringify(result, null, 2)); }
}

process.env.VITE_STORE_MODE = 'api'; process.env.VITE_SHOP_API_URL = '/api/shop'; process.env.VITE_EXPERIENCE_TESTS = 'true';
const probe = portProbe(); await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port; await new Promise(resolve => probe.close(resolve));
const vite = await createServer({ ...viteConfig, root: fileURLToPath(new URL('../../frontend/', import.meta.url)), configFile: false, envFile: false,
  server: { ...viteConfig.server, host: '127.0.0.1', port, strictPort: true, hmr: false, proxy: {} } });
let browser;
try {
  await vite.listen(); const base = new URL(vite.resolvedUrls.local[0]);
  browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined,
    args: hardware ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  if (smoke) { for (const viewport of [desktop, mobile]) await smokeCase(browser, base, viewport); console.log('PASS hardware statement smoke'); }
  else if (integrationOnly) { await integrationCase(browser, base); console.log('PASS pointer, existing Studio controls, same Canvas and keyboard skip'); }
  else {
    const assets = await sourceAssets(), results = [];
    for (const [viewport, reduced] of (mobileOnly ? [[mobile, false], [mobile, true]] : [[desktop, false], [mobile, false], [mobile, true]])) results.push(await acceptance(browser, base, viewport, reduced));
    assert.deepEqual(await sourceAssets(), assets); await writeFile(join(output, 'acceptance-results.json'), JSON.stringify({ browser: await browser.version(), hardware, assets, results }, null, 2)); console.log('PASS statement intro actual GLB acceptance');
  }
} finally { try { await browser?.close(); } finally { await vite.close(); } }


