/** Native Welcome/auth acceptance. Actual React source, isolated API, no real account writes. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer as createPortProbe } from 'node:net';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import sharp from 'sharp';
import viteConfig from '../../frontend/vite.config.mjs';
import { buildNVXDemoCatalog } from '../../shared/nvx.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
const output = process.env.DTH_NATIVE_AUTH_EVIDENCE;
assert.ok(output, 'Set DTH_NATIVE_AUTH_EVIDENCE to the evidence directory.');
await mkdir(output, { recursive: true });
const desktop = { width: 1440, height: 900 }, mobile = { width: 390, height: 844 };
const catalog = buildNVXDemoCatalog(require('../../shared/catalog.json'));
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const shell = page => page.locator('.workshop-shell');
const mode = (page, register = false) => page.locator('.workshop-mode').filter({ hasText: register ? 'Create a new account' : /^Sign in$/ });
const form = page => page.locator('.workshop-form');
const enter = page => page.getByRole('button', { name: 'Enter workshop', exact: true });
const back = page => page.getByRole('button', { name: 'Back to Welcome', exact: true });
const email = page => form(page).getByLabel('Email', { exact: true });
const password = page => form(page).getByLabel('Password', { exact: true });
const confirm = page => form(page).getByLabel('Confirm password', { exact: true });
const active = (page, register) => mode(page, register).and(page.locator('[aria-pressed="true"]'));

async function fixture(browser, base, options = {}) {
  const context = await browser.newContext({ viewport: options.viewport || desktop, deviceScaleFactor: 1,
    reducedMotion: options.reduced ? 'reduce' : 'no-preference', serviceWorkers: 'block',
    ...(options.video ? { recordVideo: { dir: output, size: desktop } } : {}) });
  const evidence = { errors: [], unexpected: [], writes: [], glbs: [], pictures: [] };
  await context.addInitScript(({ noWebGL }) => {
    sessionStorage.setItem('dth.ignition.seen.v1', '1');
    const stats = window.nativeAuthEvidence = { maximumCanvases: 0, detachedDraws: 0, draws: 0, programs: 0,
      maxPrograms: 0, textures: 0, framebuffers: 0, pointerListeners: 0, maxPointerListeners: 0,
      wheelListeners: 0, demandTimers: 0, maxDemandTimers: 0 };
    if (noWebGL) {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        return /webgl/i.test(kind) ? null : original.call(this, kind, ...args);
      };
    }
    new MutationObserver(() => { stats.maximumCanvases = Math.max(stats.maximumCanvases,
      document.querySelectorAll('.workshop-shell canvas').length); }).observe(document, { childList: true, subtree: true });
    const owned = new WeakSet();
    for (const name of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
      const p = window[name]?.prototype;
      if (!p) continue;
      for (const [create, drop, key] of [['createProgram', 'deleteProgram', 'programs'],
        ['createTexture', 'deleteTexture', 'textures'], ['createFramebuffer', 'deleteFramebuffer', 'framebuffers']]) {
        const make = p[create], remove = p[drop];
        p[create] = function (...args) {
          const item = make.apply(this, args);
          if (item && this.canvas.hasAttribute('data-workshop-canvas')) {
            owned.add(item); stats[key]++; stats.maxPrograms = Math.max(stats.maxPrograms, stats.programs);
          }
          return item;
        };
        p[drop] = function (item) { if (item && owned.delete(item)) stats[key]--; return remove.call(this, item); };
      }
      for (const method of ['drawArrays', 'drawElements']) {
        const draw = p[method];
        p[method] = function (...args) {
          if (this.canvas.hasAttribute('data-workshop-canvas')) {
            stats.draws++; if (!this.canvas.isConnected) stats.detachedDraws++;
          }
          return draw.apply(this, args);
        };
      }
    }
    const add = EventTarget.prototype.addEventListener, remove = EventTarget.prototype.removeEventListener;
    const pointers = new WeakSet(), wheels = new WeakSet();
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (this instanceof Element && this.classList.contains('workshop-shell')) {
        if (type === 'pointermove' && !pointers.has(listener)) {
          pointers.add(listener); stats.pointerListeners++; stats.maxPointerListeners = Math.max(stats.maxPointerListeners, stats.pointerListeners);
        }
        if (type === 'wheel' && !wheels.has(listener)) { wheels.add(listener); stats.wheelListeners++; }
      }
      return add.call(this, type, listener, options);
    };
    EventTarget.prototype.removeEventListener = function (type, listener, options) {
      if (type === 'pointermove' && pointers.delete(listener)) stats.pointerListeners--;
      if (type === 'wheel' && wheels.delete(listener)) stats.wheelListeners--;
      return remove.call(this, type, listener, options);
    };
    const interval = window.setInterval, clear = window.clearInterval, timers = new Set();
    window.setInterval = function (handler, delay, ...args) {
      const id = interval.call(this, handler, delay, ...args);
      if (Math.abs(delay - 1000 / 30) < .001) { timers.add(id); stats.demandTimers++; stats.maxDemandTimers = Math.max(stats.maxDemandTimers, stats.demandTimers); }
      return id;
    };
    window.clearInterval = function (id) { if (timers.delete(id)) stats.demandTimers--; return clear.call(this, id); };
  }, { noWebGL: options.noWebGL || false });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== base.origin) return route.abort();
    if (url.pathname.endsWith('.glb')) { evidence.glbs.push(url.pathname); return route.abort(); }
    if (/afterhours|ohlins-ttx-0262d0bd/.test(url.pathname)) evidence.pictures.push(url.pathname);
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (options.offline) return route.abort('connectionrefused');
    if (request.method() !== 'GET') {
      const body = request.postDataJSON();
      evidence.writes.push({ endpoint: url.pathname, fields: Object.keys(body).sort() });
      if (options.slowWrites) await wait(1000);
      return route.fulfill({ status: 401, json: { message: 'Fixture credentials were rejected.' } });
    }
    const responses = {
      '/api/shop/auth/me': { user: null, csrf: 'native-auth-isolated-csrf' },
      '/api/shop/products': { data: catalog.products }, '/api/shop/vehicles': { data: catalog.vehicles },
      '/api/shop/ai-assets/models': { data: {} },
    };
    if (responses[url.pathname]) return route.fulfill({ json: responses[url.pathname] });
    evidence.unexpected.push(url.pathname); return route.fulfill({ status: 404, json: {} });
  });
  const page = await context.newPage(); page.setDefaultTimeout(20000);
  page.on('pageerror', error => evidence.errors.push(error.message));
  return { page, context, evidence };
}

async function open(page, base) {
  await page.goto(base.href, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-dth-intro-state="complete"]').waitFor({ state: 'attached', timeout: 45000 });
  await shell(page).waitFor(); await page.evaluate(() => document.fonts.ready);
}
async function image(page, name) { await page.screenshot({ path: join(output, `${name}.png`) }); }
async function settle(page) {
  let previous = -1, quiet = 0;
  for (let i = 0; i < 32; i++) {
    const current = await page.evaluate(() => scrollY);
    if (Math.abs(current - previous) < .5) quiet++; else quiet = 0;
    if (quiet >= 3) break;
    previous = current; await wait(80);
  }
  await wait(100);
}
async function choose(page, register) {
  await mode(page, register).click(); await settle(page); await active(page, register).waitFor();
  const anchor = Number(await shell(page).getAttribute(register ? 'data-register-scroll' : 'data-signin-scroll'));
  if (anchor > 0) assert.ok(Math.abs(await y(page) - anchor) < 3, 'Mode click arrives at its native document anchor.');
}
async function y(page) { return page.evaluate(() => scrollY); }
async function jump(page, top) { await page.evaluate(value => scrollTo({ top: value, behavior: 'instant' }), top); await wait(160); }
async function wheelTo(page, top) { const current = await y(page); await page.mouse.wheel(0, top - current); await settle(page); }
async function bounds(page) { return page.locator('.workshop-title .workshop-word--dth, .workshop-title .workshop-word--name').evaluateAll(nodes => nodes.map(node => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })); }
async function noOverflow(page) { assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); }
async function pixels(page) {
  const { width, height } = page.viewportSize();
  return sharp(await page.screenshot({ clip: { x: Math.round(width * .17), y: Math.round(height * .21),
    width: Math.round(width * .66), height: Math.round(height * .29) } })).removeAlpha().raw().toBuffer();
}
function delta(a, b) { let sum = 0; for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]); return sum / a.length; }
function valid(evidence) { assert.deepEqual(evidence.errors, []); assert.deepEqual(evidence.unexpected, []); assert.deepEqual(evidence.glbs, []); assert.deepEqual(evidence.pictures, []); }

async function desktopFlow(browser, base) {
  const { page, context, evidence } = await fixture(browser, base, { video: true }); const video = page.video();
  try {
    await open(page, base); await page.locator('[data-liquid-ether-ready="true"]').waitFor({ timeout: 60000 });
    await wait(1500); await image(page, 'desktop-welcome');
    await page.evaluate(() => { window.nativeCanvasReference = document.querySelector('.workshop-shell canvas'); });
    const initial = await page.evaluate(() => ({ ...window.nativeAuthEvidence }));
    const idleA = await pixels(page); await wait(10000); const idleDelta = delta(idleA, await pixels(page));
    assert.ok(idleDelta > .05, 'The fluid continues moving during ten seconds without pointer input.');
    await page.mouse.move(430, 210); await page.mouse.move(910, 300, { steps: 16 });
    const pointerA = await pixels(page); await wait(2000); const pointerIdleDelta = delta(pointerA, await pixels(page));
    assert.ok(pointerIdleDelta > .05, 'The fluid resumes autonomous motion while the pointer remains inside.');
    await enter(page).click(); await settle(page); await active(page, false).waitFor();
    const signInY = await y(page), signInHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    assert.ok(signInY > 100, 'Enter uses native document scroll to the Sign in anchor.');
    await choose(page, true); const registerY = await y(page);
    assert.ok(registerY > signInY + 100, 'Register is below Sign in in the native document.');
    assert.ok(Math.abs(await page.evaluate(() => document.documentElement.scrollHeight) - signInHeight) < 3, 'Form mode does not change document height.');
    await back(page).click(); await settle(page); assert.ok(await y(page) < 2);
    const bottom = await bounds(page);
    await wheelTo(page, signInY * .2); const rising = await bounds(page);
    assert.ok(rising.every((b, i) => bottom[i].y - b.y > 20), 'Downward native scrolling raises both words.');
    await wheelTo(page, signInY * .35); const center = await bounds(page); await image(page, 'desktop-centered');
    assert.ok(Math.abs((Math.min(...center.map(b => b.y)) + Math.max(...center.map(b => b.y + b.height))) / 2 - desktop.height / 2) < 100);
    await wheelTo(page, signInY * .7); const split = await bounds(page); await image(page, 'desktop-split');
    assert.ok(split[0].x < center[0].x && split[1].x > center[1].x, 'Words separate horizontally after the central beat.');
    assert.ok(split[0].width > center[0].width * 1.01, 'The words grow during the split.');
    await wheelTo(page, signInY); await active(page, false).waitFor();
    assert.equal(await form(page).count(), 1); await image(page, 'desktop-sign-in');
    const desktopNav = await page.locator('.workshop-modes').boundingBox(), desktopForm = await form(page).boundingBox();
    assert.ok(desktopNav.x + desktopNav.width <= desktopForm.x, 'Desktop navigation is in the left column and the form on the right.');
    await email(page).fill('native-flow@example.test'); await password(page).fill('native-flow-fixture-pass');
    await wheelTo(page, registerY); await active(page, true).waitFor(); assert.equal(await form(page).count(), 1);
    await confirm(page).fill('native-flow-fixture-pass'); await image(page, 'desktop-register');
    await wheelTo(page, signInY); await active(page, false).waitFor();
    assert.equal(await email(page).inputValue(), 'native-flow@example.test'); assert.equal(await password(page).inputValue(), 'native-flow-fixture-pass');
    assert.equal(await confirm(page).count(), 0, 'Inactive registration fields are unmounted.');
    await wheelTo(page, 0); assert.ok(await y(page) < 2, 'Native upward scrolling returns from Sign in to Welcome.');
    const reversed = await bounds(page);
    assert.ok(reversed.every((b, i) => Math.abs(b.y - bottom[i].y) < 8), 'Welcome title reverses to the same opening position.');
    await enter(page).click(); await settle(page); await active(page, false).waitFor();
    await choose(page, true); assert.equal(await confirm(page).inputValue(), 'native-flow-fixture-pass');
    await choose(page, false); await active(page, false).focus();
    const tabTargets = [];
    for (let i = 0; i < 9; i++) {
      await page.keyboard.press('Tab');
      tabTargets.push(await page.evaluate(() => ({ name: document.activeElement?.getAttribute('name'), inert: Boolean(document.activeElement?.closest('[inert]')) })));
    }
    assert.ok(tabTargets.every(target => !target.inert && target.name !== 'confirmPassword'));
    await jump(page, (signInY + registerY) / 2); const atBoundary = await shell(page).getAttribute('data-mode');
    await wait(750); assert.equal(await shell(page).getAttribute('data-mode'), atBoundary, 'A stationary boundary never flips mode by timer/inertia.');
    const zoom = await shell(page).evaluate(node => { const e = new WheelEvent('wheel', { deltaY: 80, ctrlKey: true, cancelable: true, bubbles: true }); return { dispatched: node.dispatchEvent(e), prevented: e.defaultPrevented }; });
    assert.deepEqual(zoom, { dispatched: true, prevented: false });
    await choose(page, false); await back(page).click(); await settle(page); assert.ok(await y(page) < 2);
    await enter(page).click(); await settle(page); await active(page, false).waitFor();
    assert.equal(await email(page).inputValue(), 'native-flow@example.test');
    assert.equal(await password(page).inputValue(), 'native-flow-fixture-pass');
    const frameA = await pixels(page); await wait(1300); const blueMotion = delta(frameA, await pixels(page));
    assert.ok(blueMotion > .05, 'Shared background still animates while auth is shown.');
    assert.equal(await page.evaluate(() => document.querySelector('.workshop-shell canvas') === window.nativeCanvasReference), true, 'The same background canvas survives all sections.');
    const final = await page.evaluate(() => ({ ...window.nativeAuthEvidence }));
    assert.equal(final.maximumCanvases, 1); assert.equal(final.detachedDraws, 0); assert.equal(final.wheelListeners, 0);
    assert.ok(final.maxPointerListeners <= 1 && final.maxDemandTimers <= 1 && final.programs <= initial.programs + 1);
    await noOverflow(page); valid(evidence); assert.deepEqual(evidence.writes, []);
    return { signInY, registerY, nativeDownAndUp: true, titleSequence: true, clickAnchors: true, stableHeight: true,
      fieldsRetained: true, activeFormOnly: true, tabTargets, stationaryBoundary: true, ctrlWheelUncaptured: true,
      sameBackgroundCanvas: true, idleTenSecondsMeanDelta: idleDelta, stationaryPointerMeanDelta: pointerIdleDelta,
      authMotionMeanDelta: blueMotion, initial, final, softwareGPU: 'Chrome SwiftShader', api: 'isolated fixtures' };
  } catch (error) { await image(page, 'desktop-failure'); throw error; }
  finally { await context.close(); if (video) { await video.saveAs(join(output, 'welcome-auth-native.webm')); await video.delete(); } }
}

async function responsive(browser, base) {
  const results = [];
  for (const viewport of [mobile, { width: 390, height: 500 }, { width: 1366, height: 650 }]) {
    const keyboardProxy = viewport.width === 390 && viewport.height === 500;
    const { page, context, evidence } = await fixture(browser, base, { viewport: keyboardProxy ? mobile : viewport });
    try {
      await open(page, base); await page.locator('[data-liquid-ether-ready="true"]').waitFor({ timeout: 60000 });
      await enter(page).click(); await settle(page); await active(page, false).waitFor();
      if (keyboardProxy) {
        await email(page).focus(); await page.setViewportSize(viewport); await settle(page);
        await active(page, false).waitFor();
      }
      await image(page, `sign-in-${viewport.width}x${viewport.height}`);
      if (viewport.width < 600) {
        const nav = await page.locator('.workshop-modes').boundingBox(), fields = await form(page).boundingBox();
        assert.ok(nav.y + nav.height <= fields.y, 'Mobile mode navigation appears before the form.');
      }
      const signInSubmit = form(page).getByRole('button', { name: 'Sign in', exact: true });
      await signInSubmit.scrollIntoViewIfNeeded(); await settle(page); await active(page, false).waitFor();
      const signInRect = await signInSubmit.boundingBox();
      assert.ok(signInRect && signInRect.y >= -1 && signInRect.y + signInRect.height <= viewport.height + 2, 'Sign in submit can be reached without switching to Register.');
      await email(page).fill('responsive@example.test'); await password(page).fill('native-flow-fixture-pass');
      if (viewport.width < 600) {
        const registerAnchor = Number(await shell(page).getAttribute('data-register-scroll'));
        assert.ok(registerAnchor > 0); await jump(page, registerAnchor); await active(page, true).waitFor();
      } else await choose(page, true);
      await confirm(page).fill('native-flow-fixture-pass');
      const submit = form(page).getByRole('button', { name: 'Create account', exact: true }); await submit.scrollIntoViewIfNeeded(); await settle(page);
      await active(page, true).waitFor(); assert.equal(await submit.isVisible(), true);
      const rect = await submit.boundingBox(); assert.ok(rect && rect.y >= -1 && rect.y + rect.height <= viewport.height + 2, 'All registration fields and submit can be reached in a short viewport.');
      await image(page, `register-${viewport.width}x${viewport.height}`); await noOverflow(page);
      await choose(page, false); assert.equal(await email(page).inputValue(), 'responsive@example.test');
      await back(page).click(); await settle(page); assert.ok(await y(page) < 2); valid(evidence);
      results.push({ viewport, viewportEmulation: true, keyboardProxy, mobileScrollToEmulation: viewport.width < 600,
        enterModeSelectionAndForm: true, signInSubmitReachable: true, registerSubmitReachable: true, retained: true, noOverflow: true });
    } catch (error) { await image(page, `responsive-failure-${viewport.width}x${viewport.height}`); throw error; }
    finally { await context.close(); }
  }
  return results;
}

async function reducedAndFallback(browser, base) {
  const results = [];
  for (const options of [{ reduced: true }, { noWebGL: true }, { offline: true }]) {
    const { page, context, evidence } = await fixture(browser, base, options);
    try {
      await open(page, base); await enter(page).click(); await settle(page);
      await page.locator('.workshop-shell[data-phase="auth"]').waitFor();
      if (!options.offline) { await choose(page, true); await active(page, true).waitFor(); await choose(page, false); }
      const css = await page.locator('.workshop-backdrop').evaluate(node => getComputedStyle(node).backgroundImage);
      assert.match(css, /gradient/); await image(page, options.reduced ? 'auth-reduced' : options.noWebGL ? 'auth-fallback' : 'auth-api-offline');
      await back(page).click(); await settle(page); assert.ok(await y(page) < 2); await noOverflow(page);
      valid(evidence); results.push({ ...options, nativeNavigation: true, blueFallback: true });
    } finally { await context.close(); }
  }
  return results;
}

async function validation(browser, base) {
  const { page, context, evidence } = await fixture(browser, base, { reduced: true, slowWrites: true });
  try {
    await open(page, base); await enter(page).click(); await settle(page); await active(page, false).waitFor();
    const submit = () => form(page).getByRole('button', { name: 'Sign in', exact: true });
    await submit().click();
    assert.equal(await email(page).getAttribute('aria-invalid'), 'true'); assert.equal(evidence.writes.length, 0);
    await email(page).fill('validation@example.test'); await password(page).fill('short'); await submit().click();
    assert.equal(await password(page).getAttribute('aria-invalid'), 'true'); assert.equal(evidence.writes.length, 0);
    await password(page).fill('native-flow-fixture-pass');
    await form(page).getByRole('button', { name: 'Show password', exact: true }).click();
    assert.equal(await password(page).getAttribute('type'), 'text');
    await form(page).getByRole('button', { name: 'Hide password', exact: true }).click();
    assert.equal(await password(page).getAttribute('type'), 'password');
    await form(page).evaluate(node => { node.requestSubmit(); node.requestSubmit(); });
    await form(page).and(page.locator('[aria-busy="true"]')).waitFor();
    await page.getByRole('alert').filter({ hasText: 'Fixture credentials were rejected.' }).waitFor();
    assert.equal(evidence.writes.length, 1); assert.equal(evidence.writes[0].endpoint, '/api/shop/auth/login');
    await image(page, 'auth-rejected-fixture');
    await choose(page, true); await confirm(page).fill('different-fixture-password');
    await form(page).getByRole('button', { name: 'Create account', exact: true }).click();
    assert.equal(await confirm(page).getAttribute('aria-invalid'), 'true');
    await page.getByRole('alert').filter({ hasText: 'Your passwords do not match.' }).waitFor();
    assert.equal(evidence.writes.length, 1, 'A mismatch is blocked locally, without a register request.');
    await image(page, 'auth-registration-validation'); valid(evidence);
    return { invalidEmail: true, shortPassword: true, confirmationMismatch: true, showHidePassword: true,
      synchronousDuplicateSubmissionBlocked: true, isolatedLoginRequests: evidence.writes.length,
      rejectedFixtureCredentials: true, realAuthenticationSuccess: 'NOT RUN — isolated rejection fixture only' };
  } finally { await context.close(); }
}

async function mediaCheck(browser) {
  const context = await browser.newContext();
  try {
    const page = await context.newPage(); await page.goto(pathToFileURL(join(output, 'welcome-auth-native.webm')).href);
    await page.waitForFunction(() => { const v = document.querySelector('video'); return v?.readyState >= 2 && Number.isFinite(v.duration); });
    await page.locator('video').evaluate(async video => { video.muted = true; await video.play(); }); await wait(700);
    const media = await page.locator('video').evaluate(video => ({ duration: video.duration, width: video.videoWidth, height: video.videoHeight, time: video.currentTime, error: video.error?.message || null }));
    assert.ok(media.time > 0 && media.width === desktop.width && !media.error); return { ...media, decodedAndPlayed: true };
  } finally { await context.close(); }
}

process.env.VITE_STORE_MODE = 'api'; process.env.VITE_SHOP_API_URL = '/api/shop';
const probe = createPortProbe(); await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port; await new Promise(resolve => probe.close(resolve));
const vite = await createServer({ ...viteConfig, root: fileURLToPath(new URL('../../frontend/', import.meta.url)), configFile: false, envFile: false,
  server: { ...viteConfig.server, host: '127.0.0.1', port, strictPort: true, hmr: false, proxy: {} } });
const selected = new Set(process.argv.slice(2)); let browser;
try {
  await vite.listen(); const base = new URL(vite.resolvedUrls.local[0]);
  browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const results = selected.size ? await readFile(join(output, 'results.json'), 'utf8').then(JSON.parse).catch(() => ({})) : {};
  for (const [name, check] of Object.entries({ desktop: desktopFlow, responsive, fallback: reducedAndFallback, validation, media: mediaCheck })) {
    if (selected.size && !selected.has(`--${name}`)) continue;
    results[name] = await check(browser, base); await writeFile(join(output, 'results.json'), JSON.stringify(results, null, 2)); console.log(`PASS ${name}`);
  }
} finally { try { await browser?.close(); } finally { await vite.close(); } }
