/** Actual Welcome route, isolated API fixture, real WebGL pixel and lifecycle checks. */
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer as createPortProbe } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { createServer } from 'vite';
import viteConfig from '../../frontend/vite.config.mjs';
import { buildNVXDemoCatalog } from '../../shared/nvx.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
const output = process.env.DTH_LIQUIDETHER_EVIDENCE;
assert.ok(output, 'Set DTH_LIQUIDETHER_EVIDENCE to the evidence directory.');
await mkdir(output, { recursive: true });
const desktop = { width: 1440, height: 900 }, mobile = { width: 390, height: 844 };
const catalog = buildNVXDemoCatalog(require('../../shared/catalog.json'));
const shell = page => page.locator('.workshop-shell');
const backdrop = page => page.locator('.workshop-backdrop');
const ready = page => page.locator('[data-liquid-ether-ready="true"]');
const enter = page => shell(page).getByRole('button', { name: 'Enter workshop', exact: true });
const back = page => shell(page).getByRole('button', { name: 'Back to Welcome', exact: true });
const email = page => shell(page).getByLabel('Email', { exact: true });
const password = page => shell(page).getByLabel('Password', { exact: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function fixture(browser, base, options = {}) {
  const context = await browser.newContext({ viewport: options.viewport || desktop, deviceScaleFactor: 1,
    reducedMotion: options.reducedMotion || 'no-preference', serviceWorkers: 'block',
    ...(options.video ? { recordVideo: { dir: output, size: desktop } } : {}) });
  const evidence = { errors: [], unexpected: [], writes: [], glbs: [] };
  await context.addInitScript(({ noWebGL }) => {
    sessionStorage.setItem('dth.ignition.seen.v1', '1');
    const stats = { maximumCanvases: 0, detachedDraws: 0, draws: 0, createdPrograms: 0, deletedPrograms: 0,
      textures: 0, deletedTextures: 0, framebuffers: 0, deletedFramebuffers: 0, maxPrograms: 0,
      pointerListeners: 0, maxPointerListeners: 0, demandTimers: 0, maxDemandTimers: 0 };
    window.liquidEtherEvidence = stats;
    if (noWebGL) {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        return /webgl/i.test(kind) ? null : getContext.call(this, kind, ...args);
      };
    }
    const observe = () => { stats.maximumCanvases = Math.max(stats.maximumCanvases, document.querySelectorAll('.workshop-shell canvas').length); };
    new MutationObserver(observe).observe(document, { childList: true, subtree: true });
    const owned = new WeakSet();
    for (const name of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
      const p = window[name]?.prototype;
      if (!p) continue;
      for (const [create, drop, made, deleted] of [['createProgram', 'deleteProgram', 'createdPrograms', 'deletedPrograms'],
        ['createTexture', 'deleteTexture', 'textures', 'deletedTextures'], ['createFramebuffer', 'deleteFramebuffer', 'framebuffers', 'deletedFramebuffers']]) {
        const originalCreate = p[create], originalDrop = p[drop];
        p[create] = function (...args) {
          const value = originalCreate.apply(this, args);
          if (value && this.canvas.hasAttribute('data-workshop-canvas')) {
            owned.add(value); stats[made]++;
            stats.maxPrograms = Math.max(stats.maxPrograms, stats.createdPrograms - stats.deletedPrograms);
          }
          return value;
        };
        p[drop] = function (value) {
          if (value && owned.delete(value)) stats[deleted]++;
          return originalDrop.call(this, value);
        };
      }
      for (const name of ['drawArrays', 'drawElements']) {
        const original = p[name];
        p[name] = function (...args) {
          if (this.canvas.hasAttribute('data-workshop-canvas')) {
            stats.draws++;
            if (!this.canvas.isConnected) stats.detachedDraws++;
          }
          return original.apply(this, args);
        };
      }
    }
    const add = EventTarget.prototype.addEventListener, remove = EventTarget.prototype.removeEventListener;
    const pointers = new WeakSet();
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (type === 'pointermove' && this instanceof Element && this.classList.contains('workshop-shell') && !pointers.has(listener)) {
        pointers.add(listener); stats.pointerListeners++;
        stats.maxPointerListeners = Math.max(stats.maxPointerListeners, stats.pointerListeners);
      }
      return add.call(this, type, listener, options);
    };
    EventTarget.prototype.removeEventListener = function (type, listener, options) {
      if (type === 'pointermove' && pointers.delete(listener)) stats.pointerListeners--;
      return remove.call(this, type, listener, options);
    };
    const interval = window.setInterval, clear = window.clearInterval, timers = new Set();
    window.setInterval = function (handler, delay, ...args) {
      const id = interval.call(this, handler, delay, ...args);
      if (Math.abs(delay - 1000 / 30) < .001) {
        timers.add(id); stats.demandTimers++;
        stats.maxDemandTimers = Math.max(stats.maxDemandTimers, stats.demandTimers);
      }
      return id;
    };
    window.clearInterval = function (id) {
      if (timers.delete(id)) stats.demandTimers--;
      return clear.call(this, id);
    };
  }, { noWebGL: options.noWebGL || false });
  await context.route('**/*', route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== base.origin) return route.abort();
    if (url.pathname.endsWith('.glb')) { evidence.glbs.push(url.pathname); return route.abort(); }
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (options.offline) return route.abort('connectionrefused');
    if (request.method() !== 'GET') { evidence.writes.push(`${request.method()} ${url.pathname}`); return route.fulfill({ status: 403, json: { message: 'Writes disabled in Welcome QA.' } }); }
    switch (url.pathname) {
      case '/api/shop/auth/me': return route.fulfill({ json: { user: null, csrf: null } });
      case '/api/shop/products': return route.fulfill({ json: { data: catalog.products } });
      case '/api/shop/vehicles': return route.fulfill({ json: { data: catalog.vehicles } });
      case '/api/shop/ai-assets/models': return route.fulfill({ json: { data: {} } });
      default: evidence.unexpected.push(url.pathname); return route.fulfill({ status: 404, json: { message: 'Unexpected fixture endpoint.' } });
    }
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', error => evidence.errors.push(error.message));
  return { context, page, evidence };
}

async function open(page, base) {
  await page.goto(base.href, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-dth-intro-state="complete"]').waitFor({ state: 'attached', timeout: 45000 });
  await page.locator('.workshop-shell[data-phase="welcome"]').waitFor();
  await page.evaluate(() => document.fonts.ready);
}
async function image(page, name) { await page.screenshot({ path: join(output, `${name}.png`) }); }
async function frame(page) {
  const { width, height } = page.viewportSize();
  return sharp(await page.screenshot({ clip: { x: Math.round(width * .17), y: Math.round(height * .21),
    width: Math.round(width * .66), height: Math.round(height * .29) }, scale: 'css' })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
}
function difference(a, b) {
  assert.equal(a.data.length, b.data.length);
  let changed = 0, sum = 0;
  for (let i = 0; i < a.data.length; i += 3) {
    const delta = Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]);
    if (delta >= 8) changed++;
    sum += delta;
  }
  return { changed: changed / (a.data.length / 3), mean: sum / a.data.length };
}
function blue(frame) {
  let colored = 0, blue = 0;
  for (let i = 0; i < frame.data.length; i += 3) {
    const r = frame.data[i], g = frame.data[i + 1], b = frame.data[i + 2];
    if (Math.max(r, g, b) < 20 || Math.max(r, g, b) - Math.min(r, g, b) < 8) continue;
    colored++;
    if (b > r + 5 && b > g + 5) blue++;
  }
  return { coloredShare: colored / (frame.data.length / 3), blueShare: blue / Math.max(1, colored) };
}
const stats = page => page.evaluate(() => window.liquidEtherEvidence);
const live = value => ({ programs: value.createdPrograms - value.deletedPrograms, textures: value.textures - value.deletedTextures,
  framebuffers: value.framebuffers - value.deletedFramebuffers });
async function noOverflow(page) { assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); }
function valid(evidence) { assert.deepEqual(evidence.errors, []); assert.deepEqual(evidence.writes, []); assert.deepEqual(evidence.unexpected, []); assert.deepEqual(evidence.glbs, []); }

async function main(browser, base) {
  const { page, context, evidence } = await fixture(browser, base, { video: true });
  const video = page.video();
  try {
    await open(page, base); await ready(page).waitFor({ timeout: 60000 });
    assert.equal(await shell(page).locator('canvas').count(), 1);
    await page.mouse.move(-12, -12);
    const first = await frame(page), before = await stats(page), start = Date.now();
    await image(page, 'welcome-desktop-start');
    await wait(10300);
    const idleMeasuredMs = Date.now() - start;
    const idle = difference(first, await frame(page)), palette = blue(await frame(page));
    await image(page, 'welcome-desktop-idle10');
    console.log(JSON.stringify({ stage: 'idle10', idle, palette, stats: await stats(page), state: await backdrop(page).getAttribute('data-liquid-ether-state') }));
    assert.ok(idle.changed > .003 && idle.mean > .05, `Idle must keep moving for 10s: ${JSON.stringify(idle)}`);
    assert.ok(palette.coloredShare > .01 && palette.blueShare > .85, `DTH blue palette: ${JSON.stringify(palette)}`);
    const beforePointer = await frame(page);
    for (let i = 0; i < 12; i++) { await page.mouse.move(380 + i * 40, 340 + Math.sin(i * .6) * 100, { steps: 4 }); await wait(35); }
    const pointer = difference(beforePointer, await frame(page));
    assert.ok(pointer.changed > .003, `Pointer must affect real pixels: ${JSON.stringify(pointer)}`);
    await image(page, 'welcome-desktop-pointer');
    await wait(1500); // Keep cursor INSIDE, past the auto-resume delay.
    const inside = await frame(page);
    await wait(2200);
    const stationaryInside = difference(inside, await frame(page));
    assert.ok(stationaryInside.changed > .003, `Stationary inside must not suspend the flow: ${JSON.stringify(stationaryInside)}`);
    await image(page, 'welcome-desktop-stationary');
    const words = page.locator('.workshop-title .workshop-word--dth, .workshop-title .workshop-word--name');
    const bounds = () => words.evaluateAll(nodes => nodes.map(node => { const b = node.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }));
    const bottom = await bounds();
    await page.mouse.wheel(0, -74); await wait(450);
    const rising = await bounds();
    assert.ok(rising.every((b, i) => bottom[i].y - b.y > 30 && Math.abs((b.x + b.width / 2) - (bottom[i].x + bottom[i].width / 2)) < 4));
    await page.mouse.wheel(0, -59); await wait(450);
    const centered = await bounds();
    assert.ok(Math.abs((Math.min(...centered.map(b => b.y)) + Math.max(...centered.map(b => b.y + b.height))) / 2 - desktop.height / 2) < 45);
    await image(page, 'welcome-desktop-centered');
    await page.mouse.wheel(0, -100); await wait(450);
    const split = await bounds();
    assert.ok(split[0].x + split[0].width / 2 < centered[0].x + centered[0].width / 2 - 30);
    assert.ok(split[1].x + split[1].width / 2 > centered[1].x + centered[1].width / 2 + 30);
    await image(page, 'welcome-desktop-split');
    await page.mouse.wheel(0, 80); await wait(450);
    const reversed = await bounds();
    assert.ok(reversed[0].x + reversed[0].width / 2 > split[0].x + split[0].width / 2);
    await page.mouse.wheel(0, -180); await wait(400); await page.mouse.wheel(0, -55);
    await page.locator('.workshop-shell[data-phase="auth"]').waitFor();
    await email(page).fill('liquidether-qa@example.test'); await password(page).fill('isolated-input-only');
    assert.equal(await email(page).inputValue(), 'liquidether-qa@example.test');
    await image(page, 'auth-desktop'); await noOverflow(page);
    valid(evidence);
    return { viewport: desktop, api: 'isolated GET fixtures, no writes', softwareGPU: 'Chrome SwiftShader',
      idleMinimumWaitMs: 10300, idleMeasuredMs, palette, idle, pointer, stationaryInside, timelineRiseCenterSplitReverseAuth: true,
      formInput: true, canvases: 1, before, after: await stats(page), errors: evidence.errors };
  } finally {
    await context.close();
    if (video) {
      try { await video.saveAs(join(output, 'welcome-liquidether.webm')); await video.delete(); }
      catch (error) { console.error(`Recording unavailable: ${error.message}`); }
    }
  }
}

async function lifecycle(browser, base) {
  const { page, context, evidence } = await fixture(browser, base);
  try {
    await open(page, base); await ready(page).waitFor({ timeout: 60000 });
    const initial = live(await stats(page)), cycles = [];
    for (let i = 0; i < 2; i++) {
      console.log(`Lifecycle cycle ${i + 1}`);
      await enter(page).click(); await page.locator('.workshop-shell[data-phase="auth"]').waitFor(); await email(page).waitFor();
      await wait(250); const auth = live(await stats(page));
      assert.ok(auth.programs < initial.programs && auth.framebuffers < initial.framebuffers, 'Auth must release the fluid-owned programs and FBOs.');
      await back(page).click(); await page.locator('.workshop-shell[data-phase="welcome"]').waitFor(); await ready(page).waitFor({ timeout: 60000 });
      await wait(850); // Back makes Welcome visible before its existing .75s return timeline ends.
      await wait(100); const returned = live(await stats(page));
      assert.ok(returned.programs <= initial.programs + 1 && returned.framebuffers <= initial.framebuffers, 'Return must not accumulate fluid resources.');
      assert.equal(await shell(page).locator('canvas').count(), 1);
      cycles.push({ auth, returned });
    }
    const beforeHide = await stats(page);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await wait(200); const hiddenStart = await stats(page); await wait(450); const hiddenEnd = await stats(page);
    assert.equal(hiddenEnd.demandTimers, 0); assert.equal(hiddenEnd.draws, hiddenStart.draws, 'Hidden Welcome must stop drawing.');
    await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
    await wait(200); assert.ok((await stats(page)).draws > hiddenEnd.draws);
    await page.evaluate(() => { history.pushState({}, '', '/account'); window.dispatchEvent(new PopStateEvent('popstate')); });
    await page.locator('.workshop-shell[data-phase="auth"]').waitFor();
    await page.waitForFunction(() => {
      const s = window.liquidEtherEvidence;
      return s.createdPrograms - s.deletedPrograms === 1 && s.framebuffers === s.deletedFramebuffers;
    }, null, { timeout: 3000 }); // R3F defers complete Canvas disposal after unmount.
    const afterExit = await stats(page);
    assert.equal(afterExit.detachedDraws, 0); assert.equal(afterExit.maximumCanvases, 1);
    assert.deepEqual(live(afterExit), { programs: 1, textures: 0, framebuffers: 0 }, 'SPA route exit releases the previous Welcome resources.');
    assert.ok(afterExit.maxPointerListeners <= 1 && afterExit.maxDemandTimers <= 1);
    valid(evidence);
    return { strictMode: true, initial, cycles, visibilityPaused: true, beforeHide, afterExit };
  } finally { await context.close(); }
}

async function mobileCheck(browser, base) {
  const { page, context, evidence } = await fixture(browser, base, { viewport: mobile });
  try {
    await open(page, base); await ready(page).waitFor({ timeout: 60000 }); await noOverflow(page);
    const start = await frame(page); await wait(1500); const changing = difference(start, await frame(page));
    assert.ok(changing.changed > .001); await image(page, 'welcome-mobile-390');
    await enter(page).click(); await page.locator('.workshop-shell[data-phase="auth"]').waitFor();
    await email(page).fill('mobile-input@example.test'); assert.equal(await email(page).inputValue(), 'mobile-input@example.test');
    await image(page, 'auth-mobile-390'); await noOverflow(page); valid(evidence);
    return { viewport: mobile, emulated: true, changing, enterAndForm: true, noOverflow: true };
  } finally { await context.close(); }
}

async function fallbacks(browser, base) {
  const results = [];
  for (const options of [{ reducedMotion: 'reduce' }, { noWebGL: true }, { offline: true }]) {
    const { page, context, evidence } = await fixture(browser, base, options);
    try {
      await open(page, base);
      if (options.offline) await ready(page).waitFor({ timeout: 60000 });
      else { await wait(500); assert.equal(await shell(page).locator('canvas').count(), 0); }
      const style = await backdrop(page).evaluate(node => ({ color: getComputedStyle(node).backgroundColor, background: getComputedStyle(node).backgroundImage }));
      assert.match(style.background, /gradient/);
      await image(page, options.reducedMotion ? 'welcome-reduced-motion' : options.noWebGL ? 'welcome-webgl-fallback' : 'welcome-api-offline');
      await enter(page).click(); await page.locator('.workshop-shell[data-phase="auth"]').waitFor(); await noOverflow(page);
      assert.deepEqual(evidence.errors, []); assert.deepEqual(evidence.writes, []);
      results.push({ ...options, style, enterWorks: true });
    } finally { await context.close(); }
  }
  return results;
}

async function mediaCheck(browser) {
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto(pathToFileURL(join(output, 'welcome-liquidether.webm')).href, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => { const video = document.querySelector('video'); return video?.readyState >= 2 && Number.isFinite(video.duration); });
    const before = await page.locator('video').evaluate(async video => { video.muted = true; video.currentTime = 0; await video.play(); return video.currentTime; });
    await wait(700);
    const state = await page.locator('video').evaluate(video => ({ duration: video.duration, width: video.videoWidth, height: video.videoHeight,
      readyState: video.readyState, time: video.currentTime, error: video.error?.message || null }));
    assert.ok(state.time > before && state.width > 0 && state.height > 0 && !state.error);
    return { file: 'welcome-liquidether.webm', decodedAndPlayed: true, ...state };
  } finally { await context.close(); }
}

process.env.VITE_STORE_MODE = 'api'; process.env.VITE_SHOP_API_URL = '/api/shop';
const portProbe = createPortProbe();
await new Promise(resolve => portProbe.listen(0, '127.0.0.1', resolve));
const isolatedPort = portProbe.address().port;
await new Promise(resolve => portProbe.close(resolve));
const server = await createServer({ ...viteConfig, root: fileURLToPath(new URL('../../frontend/', import.meta.url)), configFile: false, envFile: false,
  server: { ...viteConfig.server, host: '127.0.0.1', port: isolatedPort, strictPort: true, hmr: false, proxy: {} } });
const selected = new Set(process.argv.slice(2));
let browser;
try {
  await server.listen(); const base = new URL(server.resolvedUrls.local[0]);
  browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const results = selected.size ? await readFile(join(output, 'results.json'), 'utf8').then(JSON.parse).catch(() => ({})) : {};
  for (const [name, check] of Object.entries({ main, lifecycle, mobile: mobileCheck, fallbacks, media: mediaCheck })) {
    if (selected.size && !selected.has(`--${name}`)) continue;
    results[name] = await check(browser, base);
    await writeFile(join(output, 'results.json'), JSON.stringify(results, null, 2));
    console.log(`PASS ${name}`);
  }
} finally { try { await browser?.close(); } finally { await server.close(); } }
