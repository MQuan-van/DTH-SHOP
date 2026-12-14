/** Actual React/GLB acceptance; all browser API/session responses are isolated fixtures. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer as portProbe } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import viteConfig from '../../frontend/vite.config.mjs';
import { DEFAULT_EXPERIENCE } from '../../shared/experience.mjs';
// Historical model-intro acceptance; current entry is statement-only-intro25.mjs.
import * as motion25 from '../fixtures/legacy-gallery-motion25.logic.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
const output = process.env.DTH_GALLERY_RHYTHM_EVIDENCE;
assert.ok(output, 'Set DTH_GALLERY_RHYTHM_EVIDENCE.'); await mkdir(output, { recursive: true });
const checksOnly = process.argv.includes('--checks');
const recordOnly = process.argv.includes('--record');
const hardware = process.env.DTH_GALLERY_SOFTWARE !== 'true';
const desktop = { width: 1440, height: 900 }, mobile = { width: 390, height: 844 };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const user = { id: 'gallery-rhythm-isolated', email: 'gallery-statement@example.test', role: 'customer',
  garageVehicleIds: [], garageRevision: 0, savedVehicleId: null, createdAt: '2026-01-01T00:00:00.000Z' };
let snapshot;
try {
  const get = async path => { const response = await fetch(`http://127.0.0.1:5000/api/shop${path}`, { signal: AbortSignal.timeout(7000) }); assert.equal(response.status, 200); return response.json(); };
  const [products, vehicles, models] = await Promise.all([get('/products'), get('/vehicles'), get('/ai-assets/models')]);
  snapshot = { capturedAt: new Date().toISOString(), source: 'read-only local API GET', products: products.data, vehicles: vehicles.data, models: models.data };
  await writeFile(join(output, 'catalog-readonly-snapshot.json'), JSON.stringify(snapshot, null, 2));
} catch (error) {
  const snapshotPath = process.env.DTH_GALLERY_CATALOG_SNAPSHOT || join(output, 'catalog-readonly-snapshot.json');
  try { snapshot = JSON.parse(await readFile(snapshotPath, 'utf8')); }
  catch { throw new Error('The read-only catalog GET was unavailable. Supply an existing verified snapshot via DTH_GALLERY_CATALOG_SNAPSHOT or catalog-readonly-snapshot.json in the evidence directory.'); }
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
    sessionStorage.setItem('dth.story.visited.v1:api:gallery-rhythm-isolated', '1');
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
      models: parse(stage.dataset.galleryModels, []), localBounds: parse(stage.dataset.galleryLocalBounds, {}), stagePhase: stage.dataset.phase,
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

const before = process.argv.includes('--before');

async function startTrace(page) {
  await page.evaluate(() => {
    window.rhythmFrames = []; window.rhythmTracing = true;
    const frame = time => {
      const root = document.querySelector('[data-studio="spatial25"]'), stage = root?.querySelector('.s25-stage-canvas');
      if (root && stage) window.rhythmFrames.push({ time, scrollY: window.scrollY, nativeProgress: Number(root.dataset.galleryNativeProgress ?? root.dataset.galleryRawProgress), raw: Number(root.dataset.galleryRawProgress), p: Number(root.dataset.galleryProgress), phase: root.dataset.galleryPhase,
        models: JSON.parse(stage.dataset.galleryModels || '[]') });
      if (window.rhythmTracing) requestAnimationFrame(frame);
    }; requestAnimationFrame(frame);
  });
}
async function finishTrace(page) { return page.evaluate(() => { window.rhythmTracing = false; return window.rhythmFrames; }); }
async function wheelCase(browser, base, viewport, reduced = false) {
  const { page, context, evidence } = await fixture(browser, base, { viewport, reduced, video: viewport.width === desktop.width && !reduced });
  const label = `${before ? 'before' : 'after'}-${viewport.width}${reduced ? '-reduced' : ''}`, result = { viewport, reduced, wheelPixels: 240, intervalMs: 320, checkpoints: [], evidence }; let video;
  try {
    await ready(page, base); video = page.video(); const selection = motion25.gallerySequenceProducts25(snapshot.products), ids = selection.models.map(product => product.id), schedule = motion25.galleryMotionSchedule25(ids.length);
    await seek(page, (schedule.introduction[1] + schedule.orbit[0]) / 2); for (const id of ids) await firstDraw(page, id); await seek(page, 0);
    result.initial = await readScene(page); result.schedule = schedule; result.config = motion25.GALLERY_MOTION25;
    result.runway = await page.locator('.dsp25-motion-runway').evaluate(node => ({ start: Number(node.dataset.galleryStart), distance: Number(node.dataset.galleryDistance) }));
    await page.mouse.move(viewport.width / 2, viewport.height * .5); await startTrace(page); result.recordingStart = Date.now();
    const steps = Math.ceil(result.runway.distance / 240) + 1;
    for (let index = 0; index < steps; index++) {
      await page.mouse.wheel(0, 240); await wait(320); const scene = await readScene(page); result.checkpoints.push(scene);
      const last = result.checkpoints.at(-2);
      const partPhases = scene.models.slice(0, 2).map(model => model.phase).join('|'), previousPhases = last?.models.slice(0, 2).map(model => model.phase).join('|');
      if (index < 9 || scene.phase !== last?.phase || partPhases !== previousPhases) await capture(page, `${label}-wheel-${String(index + 1).padStart(2, '0')}-p${scene.progress.toFixed(3)}`);
    }
    result.recordingEnd = Date.now(); result.frames = await finishTrace(page); await capture(page, `${label}-studio`);
    assert.equal(evidence.errors.length, 0); assert.equal(evidence.unexpected.length, 0); assert.equal(evidence.writes.length, 0);
  } finally { await context.close(); if (video) result.video = await video.path(); await writeFile(join(output, `${label}-wheel-trace.json`), JSON.stringify(result, null, 2)); }
  return result;
}

const outside = box => box.right < 0 || box.left > 1 || box.bottom < 0 || box.top > 1;
const midpoint = range => (range[0] + range[1]) / 2;
async function touchPan(page, context, viewport, up = true) {
  const touch = await context.newCDPSession(page), from = viewport.height * (up ? .75 : .35), to = viewport.height * (up ? .35 : .75);
  try {
    await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: viewport.width / 2, y: from, id: 0 }] });
    for (let index = 1; index <= 12; index++) { await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: viewport.width / 2, y: from + (to - from) * index / 12, id: 0 }] }); await wait(20); }
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(400);
  } finally { await touch.detach(); }
}

async function targetedCase(browser, base, viewport, reduced = false) {
  const { page, context, evidence } = await fixture(browser, base, { viewport, reduced });
  const result = { viewport, reduced, checks: [], samples: [], evidence }, label = `${viewport.width}${reduced ? '-reduced' : ''}`;
  try {
    await ready(page, base); const schedule = motion25.galleryMotionSchedule25(4), initial = await seek(page, 0), uuids = initial.models.map(model => model.uuid);
    result.schedule = schedule; result.gpu = initial.gpu; assert.equal(initial.canvases, 1); assert.equal(motion25.GALLERY_MOTION25.scrubSeconds, .18);
    const requests = evidence.glbs.length, identities = initial.identity;
    for (let index = 0; index < 2; index++) {
      const w = schedule.introductions[index], id = initial.models[index].id, span = w.arrival[1] - w.arrival[0];
      const early = await seek(page, w.arrival[0] + span * .25), near = await seek(page, w.arrival[0] + span * .85);
      const hold = await seek(page, midpoint(w.hold)); await firstDraw(page, id); await capture(page, `target-${label}-centre-${index + 1}`);
      assert.ok(findModel(early, id).position[0] < findModel(near, id).position[0] || reduced);
      almost(findModel(hold, id).projected[0], .5, .015);
      await wait(600); assert.deepEqual(introPose(await readScene(page)), introPose(hold));
      const back = await seek(page, w.arrival[0] + span * .6); if (!reduced) assert.ok(findModel(back, id).position[0] < findModel(hold, id).position[0]);
      const returned = await seek(page, midpoint(w.hold)); assert.deepEqual(introPose(returned), introPose(hold));
      if (!reduced) {
        const clear = await seek(page, w.vacated - .0002), model = findModel(clear, id);
        assert.ok(model.bounds.left > 1, `${id} must completely cross the right edge at full size.`);
        almost(model.radius, findModel(hold, id).radius, .00001);
        const shrink = await seek(page, w.settle[0] + (w.settle[1] - w.settle[0]) * .2);
        assert.ok(outside(findModel(shrink, id).bounds), `${id} cannot shrink on screen.`);
        assert.ok(findModel(shrink, id).radius < model.radius);
        const returnScene = await seek(page, w.settle[0] + (w.settle[1] - w.settle[0]) * .8);
        result.samples.push(clear, shrink, returnScene); await capture(page, `target-${label}-peripheral-return-${index + 1}`);
      }
      result.samples.push(hold);
    }
    result.checks.push('First two real GLBs hold at centre, stop, reverse and return; full-size whole-AABB right clearance precedes offscreen shrink.');
    const noText = await seek(page, schedule.statementReveal[0] - .0003); assert.equal(noText.statement.ariaHidden, 'true');
    const partial = await seek(page, midpoint(schedule.statementReveal));
    assert.equal(partial.statement.words.map(word => word.text).join(' '), statementText); assert.equal(partial.statement.words.length, 12);
    if (!reduced) assert.ok(partial.statement.words[0].opacity > partial.statement.words.at(-1).opacity);
    const readP = midpoint([Math.max(schedule.introduction[1], schedule.statementReveal[1]), schedule.orbit[0]]), read = await seek(page, readP);
    assert.equal(read.statement.data.fullyRevealed, 'true'); assert.ok(read.statement.words.every(word => word.opacity === 1 && word.blur === 0)); almost(read.orbit, 0);
    for (const id of initial.models.map(model => model.id)) await firstDraw(page, id);
    await capture(page, `target-${label}-statement-read`); result.samples.push(read);
    const readBudget = (schedule.orbit[0] - Math.max(schedule.introduction[1], schedule.statementReveal[1])) * schedule.totalUnits;
    almost(readBudget, motion25.GALLERY_MOTION25.readHold, 1e-10);
    for (let index = 0; index < 4; index++) {
      const w = motion25.galleryPartWindow25(index, 4, 'exit'), id = initial.models[index].id;
      const edge = await seek(page, w[0] + (w[1] - w[0]) * .98), model = findModel(edge, id);
      if (!reduced) assert.ok(model.visible && outside(model.bounds), `${id} must remain visible until actual complete bounds have cleared.`);
      almost(edge.statement.opacity, 1); assert.equal(edge.studioProgress, 0);
      const gone = await seek(page, w[1] + .0003); assert.equal(findModel(gone, id).visible, false); assert.ok(outside(findModel(gone, id).bounds));
      result.samples.push(edge);
    }
    const fade = await seek(page, midpoint(schedule.statementFade)); assert.ok(fade.models.every(model => !model.visible)); assert.ok(fade.statement.opacity > 0 && fade.statement.opacity < 1); assert.equal(fade.studioProgress, 0);
    const final = await seek(page, 1); assert.equal(final.statement.ariaHidden, 'true'); assert.ok(final.callout.opacity > .99);
    assert.deepEqual(final.identity, identities); assert.deepEqual(final.models.map(model => model.uuid), uuids); assert.equal(evidence.glbs.length, requests); assert.equal(final.draws.maximumCanvases, 1);
    await capture(page, `target-${label}-studio`); await noOverflow(page);
    result.checks.push('12-word reading budget retained before orbit; four complete-bound sequential exits precede statement fade and same-Canvas Studio handoff.');
    for (const prior of [...result.samples].reverse()) {
      const restored = await seek(page, prior.progress); const stable = scene => rounded({ models: scene.models.map(({ id, uuid, position, radius, visible }) => ({ id, uuid, position, radius, visible })) });
      assert.deepEqual(stable(restored), stable(prior));
    }
    await seek(page, readP); const idle = await readScene(page); await wait(850); const idleAfter = await readScene(page); assert.deepEqual(introPose(idleAfter), introPose(idle));
    if (reduced) assert.equal(idleAfter.wash.pool, idle.wash.pool); else assert.notEqual(idleAfter.wash.pool, idle.wash.pool);
    if (viewport.width < 600 && !reduced) {
      await touchPan(page, context, viewport); const forward = await readScene(page); assert.ok(forward.targetProgress > idle.targetProgress);
      await touchPan(page, context, viewport, false); assert.ok((await readScene(page)).targetProgress < forward.targetProgress);
      result.checks.push('390px emulated mobile native touch pan advances and reverses; no horizontal overflow. Physical mobile NOT RUN.');
    }
    if (viewport.width === desktop.width && !reduced) {
      await seek(page, midpoint(schedule.statementReveal)); const prior = (await readScene(page)).targetProgress;
      await page.setViewportSize({ width: 1100, height: 760 }); await wait(400); almost((await readScene(page)).targetProgress, prior, .001);
      await page.setViewportSize(viewport); await wait(400); await noOverflow(page);
    }
    result.final = await readScene(page); assert.equal(evidence.errors.length, 0); assert.equal(evidence.unexpected.length, 0); assert.equal(evidence.writes.length, 0);
  } finally { await context.close(); await writeFile(join(output, `targeted-${label}.json`), JSON.stringify(result, null, 2)); }
  return result;
}

async function recordCase(browser, base) {
  const { page, context, evidence } = await fixture(browser, base, { video: true });
  const result = { evidence, wheelPixels: 240, intervalMs: 320, chapters: [] }; let video;
  try {
    await ready(page, base); video = page.video(); const schedule = motion25.galleryMotionSchedule25(4);
    await seek(page, midpoint([schedule.introduction[1], schedule.orbit[0]])); for (const binding of motion25.GALLERY_MODELS25) await firstDraw(page, binding.id);
    await seek(page, 0); await page.mouse.move(desktop.width / 2, desktop.height / 2); await wait(1100);
    result.initial = await readScene(page); result.recordingStart = Date.now(); await startTrace(page);
    const chapter = async name => { const scene = await readScene(page); result.chapters.push({ name, at: Date.now(), p: scene.progress }); };
    const tick = async delta => { await page.mouse.wheel(0, delta); await wait(320); return readScene(page); };
    await chapter('Empty Hyper Blue intro');
    let firstPaused = false, secondPaused = false, reversed = false, textPaused = false;
    for (let tickIndex = 0; tickIndex < 70; tickIndex++) {
      const scene = await tick(240);
      const central = schedule.introductions.slice(0, 2);
      if (!firstPaused && scene.progress >= central[0].hold[0] && scene.progress <= central[0].hold[1]) { firstPaused = true; assert.equal(scene.models[0].phase, 'hold'); await chapter('First part centre: stop'); await wait(1000); }
      if (!secondPaused && scene.progress >= central[1].hold[0] && scene.progress <= central[1].hold[1]) { secondPaused = true; assert.equal(scene.models[1].phase, 'hold'); await chapter('Second part centre: stop'); await wait(1000); }
      if (secondPaused && !reversed && scene.progress >= central[1].departure[0] + (central[1].departure[1] - central[1].departure[0]) * .35) {
        reversed = true; await chapter('Normal wheel reverse then forward'); await tick(-240); await tick(-240); await wait(650); await tick(240); await tick(240);
      }
      if (!textPaused && scene.progress >= midpoint(schedule.statementReveal)) { textPaused = true; await chapter('Partial statement: stop'); await wait(1000); }
      if (scene.progress >= 1) break;
    }
    assert.ok(firstPaused && secondPaused, 'Normal wheel recording must include both exact central holds.');
    await chapter('Existing Studio after all four exits'); await wait(1200);
    // Reverse with the same native wheel ticks through the last exit, then
    // forward again. This is recorded input, not a duration-stretched timeline.
    for (let index = 0; index < 12; index++) await tick(-240);
    await chapter('Reverse through sequential exits'); await wait(650);
    for (let index = 0; index < 12; index++) await tick(240);
    await chapter('Studio restored'); await wait(1000); result.recordingEnd = Date.now(); result.frames = await finishTrace(page); await wait(1000);
    result.final = await readScene(page); assert.equal(result.final.progress, 1); assert.deepEqual(result.final.identity, result.initial.identity);
    assert.equal(evidence.errors.length, 0); assert.equal(evidence.unexpected.length, 0); assert.equal(evidence.writes.length, 0);
  } finally { await context.close(); if (video) result.video = await video.path(); await writeFile(join(output, 'recording-final.json'), JSON.stringify(result, null, 2)); }
  return result;
}
process.env.VITE_STORE_MODE = 'api'; process.env.VITE_SHOP_API_URL = '/api/shop'; process.env.VITE_EXPERIENCE_TESTS = 'true';
const probe = portProbe(); await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port; await new Promise(resolve => probe.close(resolve));
const vite = await createServer({ ...viteConfig, root: fileURLToPath(new URL('../../frontend/', import.meta.url)), configFile: false, envFile: false,
  server: { ...viteConfig.server, host: '127.0.0.1', port, strictPort: true, hmr: false, proxy: {} } });
let browser;
try {
  await vite.listen(); const base = new URL(vite.resolvedUrls.local[0]);
  browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined, args: hardware ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  if (before) { await wheelCase(browser, base, desktop); console.log('PASS BEFORE normal 240px native wheel trace'); }
  else if (checksOnly) {
    const assets = await sourceAssets(), results = [];
    for (const [viewport, reduced] of [[desktop, false], [mobile, false], [mobile, true]]) results.push(await targetedCase(browser, base, viewport, reduced));
    assert.deepEqual(await sourceAssets(), assets); await writeFile(join(output, 'targeted-results.json'), JSON.stringify({ assets, hardware, browser: await browser.version(), results }, null, 2)); console.log('PASS targeted desktop, native mobile touch and reduced motion');
  } else if (recordOnly) { await recordCase(browser, base); console.log('PASS final hardware native-wheel recording'); }
  else { await wheelCase(browser, base, desktop); console.log('PASS AFTER normal 240px native wheel trace'); }
} finally { try { await browser?.close(); } finally { await vite.close(); } }

