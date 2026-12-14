/**
 * Isolated Welcome/Auth design preview acceptance.
 * Real current auth handlers talk to a disposable DTH API/Mongo on OS ports.
 * Browser-only forwarding never writes to the user's API5000 or Atlas.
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
const origin = process.env.DTH_WELCOME_PREVIEW_ORIGIN || 'http://127.0.0.1:5173';
const target = origin + '/welcome-auth-preview.html';
const output = process.env.DTH_WELCOME_PREVIEW_OUTPUT || fileURLToPath(new URL('../../artifacts/welcome-auth-preview-20261209/', import.meta.url));
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
const root = page => page.getByTestId('welcome-auth-preview');
const scroller = page => page.getByTestId('welcome-auth-preview-scroll');
const form = page => root(page).locator('form.workshop-form');
const mode = (page, register = false) => root(page).locator(`[data-workshop-mode="${register ? 'register' : 'signIn'}"]`);
const input = (page, name) => form(page).locator(`[name="${name}"]`);
const submit = page => form(page).locator('button[type="submit"]');
const report = { date: '2026-12-09', pass: false, target, checks: [], failures: [], pageErrors: [], requests: [], screenshots: [], videos: [],
  scope: 'Desktop/laptop isolated preview, actual auth API and disposable Mongo. API forwarding is test-only; normal API5000 untouched.',
  notRun: ['Physical trackpad inertia/feel', 'OS password-manager autofill UI', 'Native browser UI zoom; short-window resilience is tested separately'], cleanup: {} };
const check = (name, evidence = true) => { report.checks.push({ name, evidence }); console.log('PASS ' + name); };
let browser, api;
const contexts = new Set();
const testEmail = `welcome-${randomBytes(6).toString('hex')}@dth.test`;
const testPassword = randomBytes(18).toString('base64url') + '!';

async function scenario(name, callback) {
  try { await callback(); }
  catch (error) { report.failures.push({ name, message: error.message, stack: error.stack }); console.error('FAIL ' + name + ': ' + error.message); }
}

async function setup(viewport, options = {}) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block', reducedMotion: options.reduced ? 'reduce' : 'no-preference',
    ...(options.video ? { recordVideo: { dir: output, size: viewport } } : {}) });
  contexts.add(context);
  const state = { slow: false, failAuth: false, failBootstrap: false, requests: [], held: 0 };
  await context.addInitScript(() => {
    window.welcomePreviewQA = { wheelPrevented: 0, maximumCanvases: 0 };
    const original = Event.prototype.preventDefault;
    Event.prototype.preventDefault = function (...args) {
      if (this.type === 'wheel') window.welcomePreviewQA.wheelPrevented++;
      return original.apply(this, args);
    };
    new MutationObserver(() => {
      window.welcomePreviewQA.maximumCanvases = Math.max(window.welcomePreviewQA.maximumCanvases, document.querySelectorAll('[data-testid="welcome-auth-preview"] canvas').length);
    }).observe(document, { childList: true, subtree: true });
  });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== origin) return route.abort('blockedbyclient');
    if (!url.pathname.startsWith('/api/shop/')) return route.continue();
    const path = url.pathname + url.search;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method()) && !/^\/api\/shop\/auth\/(login|register|logout)$/.test(url.pathname)) {
      report.failures.push({ name: 'Unexpected mutation', message: `${request.method()} ${url.pathname}` });
      return route.abort('blockedbyclient');
    }
    if (state.failBootstrap && url.pathname === '/api/shop/auth/me' || state.failAuth && /\/auth\/(login|register)$/.test(url.pathname)) return route.abort('connectionrefused');
    // No request body or credentials are retained in evidence.
    const entry = { case: options.label || `${viewport.width}x${viewport.height}`, path: url.pathname, method: request.method() };
    state.requests.push(entry); report.requests.push(entry);
    if (state.slow && /\/auth\/(login|register)$/.test(url.pathname)) { state.held++; await wait(850); }
    try {
      const response = await route.fetch({ url: api.apiURL.replace(/\/api\/shop$/, '') + path, timeout: 20000 });
      entry.status = response.status();
      await route.fulfill({ response });
    } catch (error) { entry.error = 'Isolated API forwarding failed'; await route.abort('failed').catch(() => {}); }
  });
  const page = await context.newPage(); page.setDefaultTimeout(15000);
  page.on('pageerror', error => report.pageErrors.push({ case: options.label || `${viewport.width}x${viewport.height}`, message: error.message }));
  return { context, page, state };
}

async function closeContext(context, page, videoName) {
  const video = page?.video();
  await context.close(); contexts.delete(context);
  if (video && videoName) {
    const temporary = await video.path(), file = join(output, `${videoName}.webm`);
    await rename(temporary, file).catch(async () => { const bytes = await readFile(temporary); await writeFile(file, bytes); });
    report.videos.push({ file });
  }
}

async function open(page, search = '') {
  await page.goto(target + search, { waitUntil: 'domcontentloaded' });
  await root(page).waitFor();
  // Bootstrap is independent of Welcome, but submissions wait for CSRF.
  await page.waitForFunction(() => !document.querySelector('[data-testid="welcome-auth-preview"]')?.hasAttribute('data-bootstrap-pending'), null, { timeout: 25000 });
  await wait(200);
}
async function settle(page) {
  // Native keyboard/wheel actions publish scroll asynchronously. Do not mistake
  // the previous frame's "not moving" flag for the new movement's completion.
  await wait(80);
  await page.waitForFunction(() => {
    const root = document.querySelector('[data-testid="welcome-auth-preview"]');
    const scroll = document.querySelector('[data-testid="welcome-auth-preview-scroll"]');
    return root?.dataset.waMoving === 'false' && Math.abs(Number(root.dataset.waOffset) - Number(root.dataset.waTarget)) <= 3
      && Math.abs(scroll.scrollTop - Number(root.dataset.waTarget)) <= 3;
  }, null, { timeout: 8000 });
  await wait(100);
}
async function active(page, register = false) {
  await page.waitForFunction(register => {
    const root = document.querySelector('[data-testid="welcome-auth-preview"]');
    const desired = register ? 'register' : 'signIn';
    const button = root?.querySelector(`[data-workshop-mode="${desired}"]`);
    const form = root?.querySelector('form.workshop-form');
    return root?.dataset.waPhase === 'auth' && root.dataset.waMode === desired && root.dataset.waMoving === 'false'
      && button?.getAttribute('aria-pressed') === 'true' && form?.getAttribute('aria-label') === (register ? 'Create a new account' : 'Sign in');
  }, register, { timeout: 10000 });
  await wait(400);
  assert.equal(await form(page).count(), 1, 'Only one form is mounted');
  assert.equal(await form(page).getAttribute('aria-label'), register ? 'Create a new account' : 'Sign in');
}
async function choose(page, register = false) { await mode(page, register).click(); await active(page, register); }
async function enter(page) { await root(page).locator('button.workshop-enter').click(); await active(page, false); }
async function stateOf(page) {
  return root(page).evaluate(element => ({ phase: element.dataset.waPhase, mode: element.dataset.waMode,
    moving: element.dataset.waMoving, progress: Number(element.dataset.waProgress || 0), intro: Number(element.dataset.waIntroProgress || 0),
    auth: Number(element.dataset.waAuthProgress || 0), offset: Number(element.dataset.waOffset || 0), target: Number(element.dataset.waTarget || 0),
    signIn: Number(element.dataset.waSigninScroll || 0), register: Number(element.dataset.waRegisterScroll || 0) }));
}
async function capture(page, name) {
  await wait(150);
  if (/(?:-error|network-error-fixture)$/.test(name)) {
    await page.mouse.move(20, 100);
    await wait(850);
  }
  const bounds = await root(page).count() ? await root(page).evaluate(element => ({ horizontal: element.scrollWidth - element.clientWidth,
    viewportHorizontal: document.documentElement.scrollWidth - innerWidth, formCount: element.querySelectorAll('form.workshop-form').length }))
    : await page.evaluate(() => ({ horizontal: 0, viewportHorizontal: document.documentElement.scrollWidth - innerWidth, formCount: 0 }));
  assert.ok(bounds.horizontal <= 1 && bounds.viewportHorizontal <= 1, 'No horizontal overflow');
  const file = join(output, `${name}.png`); await page.screenshot({ path: file, fullPage: true });
  report.screenshots.push({ file, ...bounds });
}
async function fill(page, email, password, register = false) {
  await input(page, 'email').fill(email); await input(page, 'password').fill(password);
  if (register) await input(page, 'confirmPassword').fill(password);
}

async function desktop(viewport) {
  const label = `${viewport.width}x${viewport.height}`;
  const { context, page, state } = await setup(viewport, { video: viewport.width === 1366 });
  try {
    await open(page); await wait(2200); await capture(page, `${label}-welcome`);
    assert.equal((await stateOf(page)).phase, 'welcome');
    const canvas = root(page).locator('canvas').first();
    if (await canvas.count()) {
      const firstBackground = await canvas.screenshot(); await wait(1200); const secondBackground = await canvas.screenshot();
      assert.notEqual(createHash('sha256').update(firstBackground).digest('hex'), createHash('sha256').update(secondBackground).digest('hex'), 'Existing gradient keeps changing while pointer is idle');
      check(label + ' existing Hyper Blue gradient remains animated while idle');
    }
    const scrollBox = await scroller(page).boundingBox(); assert.ok(scrollBox);
    await page.mouse.move(scrollBox.x + scrollBox.width * .28, scrollBox.y + scrollBox.height * .5);
    const before = await stateOf(page);
    await page.mouse.wheel(0, 180); await wait(60);
    const immediate = await stateOf(page);
    assert.ok(immediate.offset > before.offset, 'Wheel produces an immediate small response');
    await wait(850); const stopped = await stateOf(page);
    assert.ok(Math.abs(stopped.target - stopped.offset) <= 2, 'Visual scroll catches its stable target within a short tail');
    check(label + ' native scroll responds and settles without a queued animation', { before, immediate, stopped });
    // A fast inertia-like burst cannot skip the Sign in stop.
    for (let index = 0; index < 9; index++) { await page.mouse.wheel(0, 400); await wait(35); }
    await active(page, false);
    check(label + ' one forward wheel burst lands on Sign in, not Register', await stateOf(page));
    await capture(page, `${label}-signin`);
    await input(page, 'email').focus(); await capture(page, `${label}-signin-focus`);
    await page.keyboard.press('Tab');
    assert.ok(await input(page, 'password').evaluate(node => document.activeElement === node), 'Tab reaches active password field');
    await page.keyboard.press('Tab');
    assert.equal(await root(page).getByRole('button', { name: 'Show password', exact: true }).evaluate(node => document.activeElement === node), true);
    await page.keyboard.press('Shift+Tab');
    assert.equal(await input(page, 'email').getAttribute('autocomplete'), 'email');
    assert.equal(await input(page, 'password').getAttribute('autocomplete'), 'current-password');
    await input(page, 'email').fill('draft@dth.test');
    await input(page, 'password').fill(testPassword);
    await page.mouse.move(scrollBox.x + scrollBox.width * .28, scrollBox.y + scrollBox.height * .5);
    await page.mouse.wheel(0, 2400); await wait(900);
    assert.equal((await stateOf(page)).mode, 'signIn', 'Typing/focus protects form from residual wheel');
    assert.ok(await input(page, 'password').evaluate(node => document.activeElement === node));
    const fieldBounds = await input(page, 'password').boundingBox();
    // Visibility proof uses an unmistakably public dummy string; never reveal the
    // disposable account's real test secret in a recording or screenshot.
    await input(page, 'password').fill('PUBLIC-DEMO-VISIBILITY');
    await root(page).getByRole('button', { name: 'Show password', exact: true }).click();
    assert.equal(await input(page, 'password').getAttribute('type'), 'text');
    await root(page).getByRole('button', { name: 'Hide password', exact: true }).click();
    await input(page, 'password').fill(testPassword);
    const afterBounds = await input(page, 'password').boundingBox();
    assert.deepEqual(afterBounds, fieldBounds, 'Password visibility does not move the field');
    check(label + ' input focus resists inertia; autofill attributes and password visibility work');

    // Explicit choice must win immediately while another destination is moving.
    await mode(page, true).click(); await wait(75); await mode(page, false).click(); await active(page, false);
    assert.equal(await input(page, 'email').inputValue(), 'draft@dth.test');
    await choose(page, true); assert.equal(await input(page, 'email').inputValue(), 'draft@dth.test');
    assert.equal(await input(page, 'password').getAttribute('autocomplete'), 'new-password');
    assert.equal(await input(page, 'confirmPassword').getAttribute('autocomplete'), 'new-password');
    await capture(page, `${label}-register`); await input(page, 'confirmPassword').focus(); await capture(page, `${label}-register-focus`);
    check(label + ' explicit mode changes interrupt in flight and retain in-memory draft');

    // Validation remains the actual shared form handler; no endpoint is called.
    const postsBefore = state.requests.filter(item => item.method === 'POST').length;
    await input(page, 'email').fill(''); await submit(page).click();
    assert.equal(await input(page, 'email').getAttribute('aria-invalid'), 'true');
    await capture(page, `${label}-register-error`);
    await input(page, 'email').fill('draft@dth.test'); await input(page, 'password').fill('short'); await submit(page).click();
    assert.equal(await input(page, 'password').getAttribute('aria-invalid'), 'true');
    await input(page, 'password').fill(testPassword); await input(page, 'confirmPassword').fill('different-test-password'); await submit(page).click();
    assert.equal(await input(page, 'confirmPassword').getAttribute('aria-invalid'), 'true');
    assert.equal(state.requests.filter(item => item.method === 'POST').length, postsBefore);
    check(label + ' actual field validation rejects email, password length and mismatched confirmation without API calls');

    await choose(page, false); await fill(page, `unknown-${randomBytes(5).toString('hex')}@dth.test`, testPassword);
    state.slow = true;
    const count = state.requests.filter(item => item.method === 'POST').length;
    await input(page, 'password').press('Enter'); await form(page).and(page.locator('[aria-busy="true"]')).waitFor();
    assert.equal(await submit(page).isDisabled(), true);
    await form(page).evaluate(element => { element.requestSubmit(); element.requestSubmit(); });
    await page.keyboard.press('Enter'); await wait(150); await capture(page, `${label}-signin-loading`);
    assert.equal(state.requests.filter(item => item.method === 'POST').length, count + 1);
    await form(page).getByRole('alert').waitFor(); await capture(page, `${label}-signin-error`);
    assert.ok(await input(page, 'password').inputValue() === testPassword, 'Failed login preserves password draft');
    check(label + ' Enter submits one actual rejected login; loading/disabled prevents duplicate requests', { status: state.requests.at(-1).status });
    state.slow = false;

    // Leaving the field permits deliberate section reversal; no animation queue.
    await root(page).getByRole('button', { name: 'Back to Welcome', exact: true }).click(); await settle(page);
    assert.equal((await stateOf(page)).phase, 'welcome');
    await enter(page); await mode(page, true).click(); await wait(80);
    await root(page).getByRole('button', { name: 'Back to Welcome', exact: true }).click(); await settle(page);
    assert.equal((await stateOf(page)).phase, 'welcome');
    await enter(page); await choose(page, true);
    await root(page).locator('.workshop-auth-header').click();
    await page.mouse.move(scrollBox.x + scrollBox.width * .28, scrollBox.y + scrollBox.height * .5);
    await wait(350); await page.mouse.wheel(0, -5000); await active(page, false);
    await wait(350); await page.mouse.wheel(0, -5000); await settle(page);
    assert.equal((await stateOf(page)).phase, 'welcome');
    check(label + ' Back interrupts form motion and natural reverse scroll returns Register → Sign in → Welcome');
    // Explicit native keyboard intent must release the immediately preceding
    // wheel guard without prevention or an artificial quiet-time wait.
    await page.mouse.wheel(0, 40); await scroller(page).focus(); await page.keyboard.press('End');
    await active(page, true);
    const ended = await stateOf(page); assert.ok(Math.abs(ended.target - ended.register) <= 2);
    await scroller(page).focus(); await page.keyboard.press('Home'); await settle(page);
    assert.equal((await stateOf(page)).phase, 'welcome');
    await page.mouse.wheel(0, 40); await scroller(page).focus(); await page.keyboard.press('PageDown'); await wait(80); await page.keyboard.press('PageDown'); await settle(page);
    assert.ok((await stateOf(page)).target > viewport.height, 'PageDown uses native scroll after a wheel burst');
    check(label + ' native End/Home/PageDown release the wheel latch and keep keyboard scrolling usable');
    await scroller(page).focus(); await page.keyboard.press('Home'); await settle(page);
    await enter(page); await mode(page, true).click(); await wait(75);
    const helpTrigger = root(page).getByRole('button', { name: 'Access help', exact: true });
    await helpTrigger.click(); const dialog = root(page).locator('dialog[open]'); await dialog.waitFor(); await wait(100);
    const paused = await stateOf(page), dialogBounds = await dialog.boundingBox();
    await page.mouse.move(dialogBounds.x + dialogBounds.width * .5, dialogBounds.y + dialogBounds.height * .5); await page.mouse.wheel(0, 1600); await wait(700);
    const held = await stateOf(page);
    assert.ok(Math.abs(held.offset - paused.offset) <= .1 && Math.abs(held.target - paused.target) <= .1, 'Modal freezes both display and target');
    assert.equal(held.mode, paused.mode);
    await page.keyboard.press('Escape'); await dialog.waitFor({ state: 'hidden' });
    assert.equal(await helpTrigger.evaluate(node => document.activeElement === node), true);
    await helpTrigger.click(); await root(page).getByRole('button', { name: 'Close help', exact: true }).click();
    assert.equal(await helpTrigger.evaluate(node => document.activeElement === node), true);
    check(label + ' Access help interrupts motion, blocks background wheel and restores focus on Escape/Close');
    assert.ok(await page.evaluate(() => window.welcomePreviewQA.maximumCanvases <= 1), 'No second backdrop renderer');
    const secretStored = await page.evaluate(secret => [...Object.values(localStorage), ...Object.values(sessionStorage)].some(value => value.includes(secret)), testPassword);
    assert.equal(secretStored, false);
    check(label + ' at most one background canvas and no password in browser storage');
  } catch (error) { await capture(page, `${label}-failure`).catch(() => {}); throw error; }
  finally { await closeContext(context, page, viewport.width === 1366 ? 'welcome-auth-interactions' : null); }
}

async function realAuthentication() {
  let registeredId;
  for (const register of [true, false]) {
    const { context, page, state } = await setup({ width: 1366, height: 768 }, { label: register ? 'real-register' : 'real-login' });
    try {
      await open(page, '?return=%2Faccount%3Fview%3Dorders'); await enter(page); if (register) await choose(page, true);
      await fill(page, testEmail, testPassword, register); state.slow = true;
      await input(page, register ? 'confirmPassword' : 'password').press('Enter');
      await form(page).and(page.locator('[aria-busy="true"]')).waitFor();
      assert.equal(await submit(page).isDisabled(), true);
      await capture(page, register ? 'real-register-loading' : 'real-login-loading');
      await form(page).evaluate(element => { element.requestSubmit(); element.requestSubmit(); });
      await page.waitForURL(url => url.pathname === '/account' && url.searchParams.get('view') === 'orders', { timeout: 25000 });
      const verified = await page.evaluate(async () => { const response = await fetch('/api/shop/auth/me', { credentials: 'include' }); return { status: response.status, data: await response.json() }; });
      assert.equal(verified.status, 200); assert.equal(verified.data.user?.email, testEmail);
      if (register) registeredId = verified.data.user.id; else assert.equal(verified.data.user.id, registeredId);
      const posts = state.requests.filter(item => item.method === 'POST');
      assert.equal(posts.length, 1); assert.equal(posts[0].path, `/api/shop/auth/${register ? 'register' : 'login'}`); assert.ok([200, 201].includes(posts[0].status));
      await capture(page, register ? 'real-registration-main-account' : 'real-login-main-account');
      check(register ? 'Real registration persists in disposable Mongo and returns to the real Account route' : 'Real login from fresh browser context reopens same account and honors validated returnTo',
        { backend: 'Current DTH makeApp + disposable local Mongo', response: posts[0].status, sessionVerified: true, duplicateRequests: false });
    } finally { await closeContext(context, page); }
  }
}

async function failuresAndReduced() {
  const { context, page, state } = await setup({ width: 1366, height: 768 }, { label: 'network-error-fixture', reduced: true });
  try {
    await open(page); await enter(page); state.failAuth = true;
    await fill(page, testEmail, testPassword); await submit(page).click();
    await form(page).getByRole('alert').waitFor();
    assert.match(await form(page).getByRole('alert').innerText(), /connection|reach|network/i);
    assert.equal(await input(page, 'email').inputValue(), testEmail); assert.ok(await input(page, 'password').inputValue() === testPassword, 'Password draft is preserved');
    await capture(page, 'signin-network-error-fixture');
    check('Browser-only network failure is clear and preserves the typed draft; no simulated authentication success');
    await choose(page, true); const animations = await root(page).evaluate(element => element.getAnimations({ subtree: true }).filter(animation => animation.playState === 'running').length);
    assert.equal(animations, 0); await capture(page, 'register-reduced-motion');
    check('Reduced motion keeps form switching and keyboard-accessible submit without running UI animations');
    await page.setViewportSize({ width: 1093, height: 614 }); await wait(300);
    await input(page, 'confirmPassword').focus(); await submit(page).scrollIntoViewIfNeeded();
    const buttonBounds = await submit(page).boundingBox(); assert.ok(buttonBounds.y >= 0 && buttonBounds.y + buttonBounds.height <= 614);
    await capture(page, 'short-window-register-submit');
    check('Reduced available laptop space (1093×614) retains scrollable access to registration submit', { scope: 'Short-window resilience, not native OS/browser-zoom certification' });
  } finally { await closeContext(context, page); }
}

async function bootstrapOffline() {
  const { context, page, state } = await setup({ width: 1366, height: 768 }, { label: 'initial-offline-fixture' });
  try {
    state.failBootstrap = true; await open(page); await enter(page); await choose(page, true);
    await page.getByRole('button', { name: 'Retry connection', exact: true }).waitFor();
    await capture(page, 'bootstrap-offline-register-fixture');
    assert.match(await page.locator('.wa-api-note').innerText(), /unavailable/i);
    state.failBootstrap = false; await page.getByRole('button', { name: 'Retry connection', exact: true }).click();
    await page.locator('.wa-api-note').getByRole('status').filter({ hasText: 'Connected to the configured authentication API.' }).waitFor();
    await active(page, true);
    check('Initial API failure does not block Welcome/modes; Retry restores actual CSRF bootstrap without losing the chosen form');
  } finally { await closeContext(context, page); }
}

await mkdir(output, { recursive: true });
try {
  assert.equal((await fetch(target, { signal: AbortSignal.timeout(10000) })).status, 200, 'Existing workspace Vite serves preview');
  api = await startDesktopTestApi({ apiPort: 0 });
  report.backend = { disposable: api.disposable, port: api.port, mongoPort: api.mongoPort, providerDisabled: api.providerDisabled, testPayments: api.testPayments };
  browser = await chromium.launch({ executablePath: process.env.DTH_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  await scenario('Laptop 1366×768', () => desktop({ width: 1366, height: 768 }));
  await scenario('Desktop 1920×1080', () => desktop({ width: 1920, height: 1080 }));
  await scenario('Real isolated registration/login', realAuthentication);
  await scenario('Network errors/reduced motion/short-window', failuresAndReduced);
  await scenario('Initial API failure/retry', bootstrapOffline);
  assert.equal(report.pageErrors.length, 0, 'No uncaught JavaScript exceptions');
  report.pass = report.failures.length === 0;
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
