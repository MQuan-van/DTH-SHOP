/**
 * Welcome/Auth depth revision: actual browser geometry, focus and transition QA.
 * Current auth API boots only on a disposable OS port/Mongo. Browser forwarding
 * does not write to API5000, Atlas, catalog, recovery state or source assets.
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startDesktopTestApi } from '../../tools/run-desktop-test-api.mjs';

const require = createRequire(import.meta.url);
const modules = join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || (existsSync(join(modules, 'playwright')) ? join(modules, 'playwright') : 'playwright'));
const origin = process.env.DTH_WELCOME_PREVIEW_ORIGIN || 'http://127.0.0.1:5173';
const target = origin + '/welcome-auth-preview.html';
const output = fileURLToPath(new URL('../../artifacts/welcome-auth-depth-20261209/', import.meta.url));
const report = { date: '2026-12-09', target, pass: false, checks: [], failures: [], pageErrors: [], requests: [], screenshots: [], videos: [], cleanup: {},
  scope: 'Desktop design preview revision. Current authentication bootstrap uses disposable API/Mongo through test-only browser forwarding. No successful auth simulation.',
  notRun: ['Physical trackpad feel', 'OS password-manager autofill UI', 'Native browser-toolbar zoom', 'Render FPS benchmark'] };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const root = page => page.getByTestId('welcome-auth-preview');
const form = page => root(page).locator('form.workshop-form');
const mode = (page, register) => root(page).locator(`[data-workshop-mode="${register ? 'register' : 'signIn'}"]`);
const field = (page, name) => form(page).locator(`[name="${name}"]`);
const frame = page => root(page).locator('.workshop-auth-content');
const check = (name, evidence = true) => { report.checks.push({ name, evidence }); console.log('PASS ' + name); };
const publicPassword = 'PUBLIC-DEMO-DEPTH-ONLY';
let api, browser;
const contexts = new Set();

async function scenario(name, callback) {
  try { await callback(); }
  catch (error) { report.failures.push({ name, message: error.message, stack: error.stack }); console.error('FAIL ' + name + ': ' + error.message); }
}
async function setup(viewport, { reduced = false, video = false } = {}) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', reducedMotion: reduced ? 'reduce' : 'no-preference',
    ...(video ? { recordVideo: { dir: output, size: viewport } } : {}) });
  contexts.add(context);
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== origin) return route.abort('blockedbyclient');
    if (!url.pathname.startsWith('/api/shop/')) return route.continue();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
      report.failures.push({ name: 'Unexpected API mutation', message: request.method() + ' ' + url.pathname });
      return route.abort('blockedbyclient');
    }
    const entry = { method: request.method(), path: url.pathname };
    report.requests.push(entry);
    try {
      const response = await route.fetch({ url: api.apiURL.replace(/\/api\/shop$/, '') + url.pathname + url.search, timeout: 15000 });
      entry.status = response.status(); await route.fulfill({ response });
    } catch { entry.error = 'Isolated bootstrap forwarding failed'; await route.abort('failed').catch(() => {}); }
  });
  const page = await context.newPage(); page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.pageErrors.push(error.message));
  return { context, page };
}
async function close(context, page, videoName) {
  const video = page?.video(); await context.close(); contexts.delete(context);
  if (video && videoName) {
    const original = await video.path(), path = join(output, videoName + '.webm');
    await rename(original, path).catch(async () => writeFile(path, await readFile(original)));
    report.videos.push({ path });
  }
}
async function settle(page, register = false) {
  await wait(80);
  await page.waitForFunction(register => {
    const root = document.querySelector('[data-testid="welcome-auth-preview"]');
    const desired = register ? 'register' : 'signIn';
    const actual = root?.querySelector('form.workshop-form');
    return root?.dataset.waPhase === 'auth' && root.dataset.waMode === desired && root.dataset.waMoving === 'false'
      && root.dataset.waFormTransition !== 'true' && root.querySelector(`[data-workshop-mode="${desired}"]`)?.getAttribute('aria-pressed') === 'true'
      && actual?.getAttribute('aria-label') === (register ? 'Create a new account' : 'Sign in');
  }, register);
  await wait(500);
}
async function choose(page, register) { await mode(page, register).click(); await settle(page, register); }
async function enter(page) {
  await page.goto(target, { waitUntil: 'domcontentloaded' }); await root(page).waitFor();
  await form(page).waitFor({ timeout: 20000 });
  await root(page).locator('.workshop-enter').click(); await settle(page, false);
}
async function capture(page, name) {
  await page.mouse.move(16, 95); await wait(550);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 1, 'No horizontal overflow');
  const path = join(output, name + '.png'); await page.screenshot({ path, fullPage: true });
  report.screenshots.push({ path, overflow });
}
async function styles(page) {
  return mode(page, false).evaluate((_, rootSelector) => {
    const root = document.querySelector(rootSelector);
    const read = element => {
      const text = element.querySelector('span'), computed = getComputedStyle(text), matrix = new DOMMatrixReadOnly(computed.transform);
      const bounds = element.getBoundingClientRect();
      return { active: element.getAttribute('aria-pressed'), disabled: element.disabled, scale: matrix.a, translateX: matrix.e,
        color: computed.color, filter: computed.filter, rect: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height },
        accent: { width: getComputedStyle(element, '::after').width, opacity: getComputedStyle(element, '::after').opacity } };
    };
    return { signIn: read(root.querySelector('[data-workshop-mode="signIn"]')), register: read(root.querySelector('[data-workshop-mode="register"]')) };
  }, '[data-testid="welcome-auth-preview"]');
}
async function sampleTransition(page, destination) {
  await page.evaluate(() => {
    window.depthSamples = [];
    window.depthSampling = true;
    const sample = () => {
      if (!window.depthSampling) return;
      const root = document.querySelector('[data-testid="welcome-auth-preview"]');
      const frame = root?.querySelector('.workshop-auth-content');
      const ghost = root?.querySelector('[data-wa-visual-snapshot]');
      window.depthSamples.push({ t: performance.now(), height: frame?.getBoundingClientRect().height,
        mode: root?.dataset.waMode, formMode: root?.querySelector('form.workshop-form')?.getAttribute('aria-label'),
        transition: root?.dataset.waFormTransition, formCount: root?.querySelectorAll('form.workshop-form').length,
        ghostCount: root?.querySelectorAll('[data-wa-visual-snapshot]').length || 0,
        ghostOpacity: ghost ? Number(getComputedStyle(ghost).opacity) : 0,
        ghostSafe: !ghost || ghost.inert && ghost.getAttribute('aria-hidden') === 'true'
          && !ghost.querySelector('form,input,textarea,select,button,a,[id],[name],[value],[for],[tabindex]'),
        ghostPasswordExposed: !!ghost?.textContent.includes('PUBLIC-DEMO-DEPTH-ONLY') });
      requestAnimationFrame(sample);
    }; sample();
  });
  await mode(page, destination).click(); await settle(page, destination);
  return page.evaluate(() => { window.depthSampling = false; return window.depthSamples; });
}

async function desktop(viewport) {
  const label = viewport.width + 'x' + viewport.height;
  const { context, page } = await setup(viewport, { video: viewport.width === 1366 });
  try {
    await enter(page); await wait(1000);
    await frame(page).evaluate(element => { window.initialDepthFrame = element; });
    const initial = await styles(page);
    assert.ok(Math.abs(initial.signIn.scale - 1) < .005 && Math.abs(initial.signIn.translateX) < .1);
    assert.ok(initial.register.scale >= .94 && initial.register.scale <= .96 && initial.register.translateX <= -8 && initial.register.translateX >= -12);
    assert.equal(initial.register.disabled, false); assert.notEqual(initial.signIn.color, initial.register.color);
    assert.equal(initial.signIn.filter, 'none'); assert.equal(initial.register.filter, 'none');
    check(label + ' active/inactive text depth is source-aligned and both controls remain enabled', initial);
    await capture(page, label + '-signin-active');
    await mode(page, true).hover(); await wait(500);
    const hovered = await styles(page);
    assert.deepEqual(hovered.register.rect, initial.register.rect);
    assert.notEqual(hovered.register.color, initial.register.color);
    assert.equal(await form(page).getAttribute('aria-label'), 'Sign in');
    await mode(page, false).focus(); await page.keyboard.press('Tab'); await wait(450);
    assert.equal(await mode(page, true).evaluate(element => element === document.activeElement), true);
    assert.equal(await form(page).getAttribute('aria-label'), 'Sign in');
    assert.ok(await mode(page, true).evaluate(element => getComputedStyle(element).outlineStyle !== 'none'));
    check(label + ' hover/focus reveals inactive choice without moving its hit area or switching form');
    await field(page, 'email').focus(); await capture(page, label + '-signin-focus');
    const b = await field(page, 'email').boundingBox();
    await field(page, 'email').fill('draft@dth.test');
    await field(page, 'password').fill(publicPassword);
    await page.mouse.move(1000, 240, { steps: 8 }); await wait(500);
    const c = await field(page, 'email').boundingBox();
    assert.deepEqual(b, c);
    check(label + ' form fields remain stationary while typing and moving the pointer');
    const samples = await sampleTransition(page, true);
    assert.ok(await frame(page).evaluate(element => element === window.initialDepthFrame));
    assert.ok(samples.every(sample => sample.formCount === 1 && sample.ghostCount <= 1 && sample.ghostSafe && !sample.ghostPasswordExposed));
    const heights = samples.map(sample => sample.height).filter(Number.isFinite), first = heights[0], last = heights.at(-1);
    assert.ok(last > first + 50, 'Registration panel grows for its extra field');
    assert.ok(heights.some(height => height > first + 4 && height < last - 4), 'A measured intermediate frame height exists');
    assert.ok(samples.some(sample => sample.ghostCount === 1), 'Outgoing visual content fades while common frame remains');
    assert.ok(samples.some(sample => sample.ghostCount === 1 && sample.ghostOpacity > .25), 'Outgoing visual is actually visible at the start of its exit');
    check(label + ' common frame persists with intermediate heights and one sanitized inert outgoing visual', { firstHeight: first, lastHeight: last,
      sampledHeights: heights.filter((_, index) => index % 5 === 0), snapshots: samples.filter(sample => sample.ghostCount).length });
    await capture(page, label + '-register-active');
    const selected = await styles(page);
    assert.ok(Math.abs(selected.register.scale - 1) < .005 && selected.signIn.scale >= .94 && selected.signIn.scale <= .96);
    assert.equal(selected.register.active, 'true'); assert.equal(selected.signIn.active, 'false');
    assert.deepEqual(selected.signIn.rect, initial.signIn.rect); assert.deepEqual(selected.register.rect, initial.register.rect);
    await field(page, 'confirmPassword').focus(); await capture(page, label + '-register-focus');
    await field(page, 'email').fill(''); await form(page).locator('button[type="submit"]').click();
    await field(page, 'email').and(page.locator('[aria-invalid="true"]')).waitFor();
    await capture(page, label + '-register-error');
    check(label + ' form/error/active labels stay matched and focus ring is visible within the open-edge panel');
    const beforeClear = await field(page, 'email').boundingBox();
    await field(page, 'email').fill('draft@dth.test'); await wait(250);
    const afterClear = await field(page, 'email').boundingBox();
    const clearDelta = { x: afterClear.x - beforeClear.x, y: afterClear.y - beforeClear.y };
    console.log('VALIDATION_POSITION ' + label + ' ' + JSON.stringify(clearDelta));
    assert.ok(Math.abs(clearDelta.x) <= 1 && Math.abs(clearDelta.y) <= 1, 'Clearing validation while typing does not move the focused input');
    check(label + ' clearing a validation error keeps the focused input stationary', clearDelta);
    await mode(page, false).click();
    await page.waitForFunction(() => document.querySelector('[data-testid="welcome-auth-preview"]')?.dataset.waFormTransition === 'true');
    await wait(65); const interruptedHeight = (await frame(page).boundingBox()).height;
    await mode(page, true).click();
    await page.waitForFunction(() => document.querySelector('[data-testid="welcome-auth-preview"]')?.dataset.waMode === 'register');
    await wait(65); await mode(page, false).click();
    await settle(page, false); assert.equal(await form(page).count(), 1);
    assert.equal(await root(page).locator('[data-wa-visual-snapshot]').count(), 0);
    await mode(page, true).focus(); await page.keyboard.press('Enter'); await settle(page, true);
    await mode(page, false).focus(); await page.keyboard.press('Space'); await settle(page, false);
    check(label + ' consecutive interrupted content changes settle on the final mode and keyboard Enter/Space work', { interruptedHeight });
    await field(page, 'email').fill('not-an-email'); await form(page).locator('button[type="submit"]').click();
    await field(page, 'email').and(page.locator('[aria-invalid="true"]')).waitFor(); await capture(page, label + '-signin-error');
    const decorations = await frame(page).evaluate(element => ({ front: getComputedStyle(element, '::after').backgroundImage,
      backTop: getComputedStyle(element, '::before').top, backRight: getComputedStyle(element, '::before').right,
      frameBorder: getComputedStyle(element).borderWidth, frameClip: getComputedStyle(element).clipPath,
      frontPointer: getComputedStyle(element, '::after').pointerEvents, backPointer: getComputedStyle(element, '::before').pointerEvents }));
    assert.equal(decorations.frameBorder, '0px'); assert.equal(decorations.frameClip, 'none');
    assert.equal(decorations.frontPointer, 'none'); assert.equal(decorations.backPointer, 'none');
    check(label + ' layered open-edge decoration does not clip or intercept the actual form', decorations);
  } catch (error) { await capture(page, label + '-failure').catch(() => {}); throw error; }
  finally { await close(context, page, viewport.width === 1366 ? 'depth-mode-interactions' : null); }
}

async function reduced() {
  const { context, page } = await setup({ width: 1366, height: 768 }, { reduced: true });
  try {
    await enter(page); await choose(page, true); await field(page, 'email').focus();
    assert.equal(await root(page).locator('[data-wa-visual-snapshot]').count(), 0);
    const motions = await root(page).evaluate(element => element.getAnimations({ subtree: true }).filter(animation => animation.playState === 'running').length);
    assert.equal(motions, 0); await capture(page, 'reduced-motion-register');
    check('Reduced motion keeps direct mode changes and no outgoing ghost/running UI animation');
    await page.setViewportSize({ width: 1093, height: 614 }); await wait(300);
    await form(page).locator('button[type="submit"]').scrollIntoViewIfNeeded();
    const box = await form(page).locator('button[type="submit"]').boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height <= 614); await capture(page, 'short-window-register');
    check('Short laptop window retains native access to the submit action');
  } finally { await close(context, page); }
}

await mkdir(output, { recursive: true });
try {
  assert.equal((await fetch(target, { signal: AbortSignal.timeout(10000) })).status, 200);
  api = await startDesktopTestApi({ apiPort: 0 });
  report.backend = { disposable: api.disposable, port: api.port, mongoPort: api.mongoPort, providerDisabled: api.providerDisabled };
  browser = await chromium.launch({ executablePath: process.env.DTH_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  await scenario('Laptop 1366×768', () => desktop({ width: 1366, height: 768 }));
  await scenario('Desktop 1920×1080', () => desktop({ width: 1920, height: 1080 }));
  await scenario('Reduced motion and short window', reduced);
  assert.equal(report.pageErrors.length, 0); report.pass = report.failures.length === 0;
} catch (error) { report.failures.push({ name: 'Runner', message: error.message, stack: error.stack }); }
finally {
  for (const context of contexts) await context.close().catch(() => {});
  await browser?.close(); report.cleanup.browserClosed = true;
  try { await api?.close(); report.cleanup.disposableApiAndMongoClosed = true; }
  catch (error) { report.cleanup.error = error.message; report.pass = false; }
  await writeFile(join(output, 'browser-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ pass: report.pass, checks: report.checks.length, failures: report.failures, cleanup: report.cleanup, output }, null, 2));
}
if (!report.pass) process.exitCode = 1;
