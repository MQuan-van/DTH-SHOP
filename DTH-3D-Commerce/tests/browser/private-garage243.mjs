/** Browser acceptance for the actual routes, with isolated synthetic accounts and original local GLBs. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import viteConfig from '../../frontend/vite.config.mjs';
import { buildNVXDemoCatalog } from '../../shared/nvx.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
const screenshots = process.env.DTH_GARAGE243_SCREENSHOTS;
assert.ok(screenshots, 'Set DTH_GARAGE243_SCREENSHOTS to a writable local directory.');
const phase = process.argv.includes('--before') ? 'before' : process.argv.includes('--review') ? 'review' : 'after';
const checks = new Set(process.argv.filter(arg => ['--views', '--account', '--draft', '--zoom'].includes(arg)));
const runs = check => !checks.size || checks.has(check);
const frontend = fileURLToPath(new URL('../../frontend/', import.meta.url));
const catalog = buildNVXDemoCatalog(require('../../shared/catalog.json'));
const vehicle2 = 'yamaha-nvx-v2';
const vehicle3 = 'yamaha-nvx-v3';
const buildId = '10000000-0000-4000-8000-000000000001';
const otherBuildId = '10000000-0000-4000-8000-000000000002';
const date = '2026-01-01T00:00:00.000Z';
const csrf = 'fixture-243-csrf';
const fixtureUsers = {
  first: { id: 'garage-243-a', email: 'garage-a@example.test', role: 'customer', createdAt: date,
    garageVehicleIds: [vehicle3, vehicle2], garageRevision: 1, savedVehicleId: vehicle3 },
  second: { id: 'garage-243-b', email: 'garage-b@example.test', role: 'customer', createdAt: date,
    garageVehicleIds: [], garageRevision: 0, savedVehicleId: null },
};

function buildRecord(id, name, productId, price) {
  const product = catalog.products.find(row => row.id === productId);
  return {
    id, name, description: '', createdAt: date, updatedAt: date, revision: 1,
    configuration: { schemaVersion: 1, vehicleId: vehicle3, revision: 1, selections: [{ productId, category: 'suspension' }] },
    catalogReview: { vehicleAvailable: true, total: price,
      rows: [{ productId, category: 'suspension', name: product.name, status: 'available', price }] },
  };
}
const firstBuilds = [
  buildRecord(buildId, 'Daily NVX', 'vector-suspension', 2460000),
  buildRecord(otherBuildId, 'Weekend NVX', 'apex-suspension', 2800000),
];
const compatibleBuilds = [
  buildRecord(buildId, 'Daily NVX', 'touring-suspension', 3300000),
  buildRecord(otherBuildId, 'Weekend NVX', 'studio-suspension', 3550000),
];
const endpoints = {
  me: '/api/shop/auth/me', login: '/api/shop/auth/login', logout: '/api/shop/auth/logout',
  garage: '/api/shop/account/garage', builds: '/api/shop/account/builds',
};

function fixture(options = {}) {
  return { account: 'first', builds: firstBuilds, badModel: false, authFailure: false, buildsFailure: false, delayBuilds: null, delayAuth: null,
    statuses: [], unexpected: [], writes: [], ...options };
}

function installFixture(context, base, state) {
  return context.route('**/*', async route => {
    const request = route.request();
    const { origin, pathname } = new URL(request.url());
    if (origin !== base.origin) {
      if (origin === 'https://fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' });
      return route.abort();
    }
    if (pathname.endsWith('.glb') && state.badModel) return route.fulfill({ status: 503, body: 'Fixture model unavailable.' });
    if (!pathname.startsWith('/api/')) return route.continue();
    const method = request.method();
    const user = fixtureUsers[state.account] ?? null;
    const builds = state.account === 'first' ? state.builds : [];
    if (method === 'GET') {
      switch (pathname) {
        case endpoints.me:
          await state.delayAuth?.promise;
          return state.authFailure
            ? route.fulfill({ status: 503, json: { message: 'Fixture connection unavailable.' } })
            : route.fulfill({ json: { user, csrf: user ? csrf : null } });
        case endpoints.garage: return user
          ? route.fulfill({ json: { user, garage: { vehicleIds: user.garageVehicleIds, defaultVehicleId: user.savedVehicleId, revision: user.garageRevision } } })
          : route.fulfill({ status: 401, json: { message: 'Your session has ended.' } });
        case endpoints.builds:
          await state.delayBuilds?.promise;
          return state.buildsFailure
            ? route.fulfill({ status: 503, json: { message: 'Fixture saved builds unavailable.' } })
            : user ? route.fulfill({ json: { data: builds } })
            : route.fulfill({ status: 401, json: { message: 'Your session has ended.' } });
        case '/api/shop/products': return route.fulfill({ json: { data: catalog.products } });
        case '/api/shop/vehicles': return route.fulfill({ json: { data: catalog.vehicles } });
        case '/api/shop/account/orders': return route.fulfill({ json: { data: [], total: 0, pageSize: 10 } });
        case '/api/shop/chat/events': return route.fulfill({ status: 204 });
        case '/api/shop/chat/conversations': return route.fulfill({ json: { data: [] } });
        case '/api/shop/ai-assets/models': return route.fulfill({ json: { data: {} } });
      }
      if (pathname.startsWith(`${endpoints.builds}/`)) {
        const record = builds.find(build => build.id === pathname.split('/').at(-1));
        return record ? route.fulfill({ json: { data: record } }) : route.fulfill({ status: 404, json: { message: 'Saved build not found.' } });
      }
    }
    if (method === 'POST' && pathname === endpoints.login) {
      const { email, password } = request.postDataJSON();
      state.writes.push({ method, pathname, fields: Object.keys(request.postDataJSON()) });
      const identity = Object.keys(fixtureUsers).find(key => fixtureUsers[key].email === email);
      if (!identity || password !== 'fixture-pass-123') return route.fulfill({ status: 401, json: { message: 'Invalid email or password.' } });
      state.account = identity;
      return route.fulfill({ json: { user: fixtureUsers[identity], csrf } });
    }
    if (method === 'POST' && pathname === endpoints.logout) {
      state.writes.push({ method, pathname, csrf: request.headers()['x-csrf-token'] === csrf });
      state.account = null;
      return route.fulfill({ json: { ok: true } });
    }
    state.unexpected.push(`${method} ${pathname}`);
    return route.fulfill({ status: 404, json: { message: 'Fixture route unavailable.' } });
  });
}

const launch = {
  executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
};
const contextOptions = { deviceScaleFactor: 1, serviceWorkers: 'block' };
const defaultViewport = { width: 1440, height: 900 };
const buildsRoute = '/account?view=vehicle#my-builds';
const signInRoute = '/login?return=%2Faccount%3Fview%3Dvehicle';
const bagKey = 'dth.commerce.bag.v1';
const shoppingKey = 'dth.commerce.vehicle.v1';
const fixtureBag = [{ productId: 'touring-suspension', vehicleId: vehicle3, quantity: 2 }];
const statePage = page => page.locator('[data-account-one]');
const canvas = page => page.locator('[data-account-vehicle] canvas');
const loginButton = page => page.getByRole('button', { name: 'Sign in', exact: true });
const go = (page, base, pathname) => page.goto(new URL(pathname, base).href, { waitUntil: 'domcontentloaded' });
const btn = (scope, name) => scope.getByRole('button', { name, exact: true });
const loadPanel = page => page.locator('[data-build-load]');
const library = page => page.getByRole('region', { name: 'My Builds', exact: true });
const nav = page => page.getByRole('navigation', { name: 'Account navigation' });
const isFocused = locator => locator.evaluate(node => node === document.activeElement);

async function seedShopping(context) {
  await context.addInitScript(({ bagKey, shoppingKey, fixtureBag, vehicle3 }) => {
    if (localStorage.getItem(bagKey) === null) localStorage.setItem(bagKey, JSON.stringify(fixtureBag));
    if (localStorage.getItem(shoppingKey) === null) localStorage.setItem(shoppingKey, JSON.stringify(vehicle3));
  }, { bagKey, shoppingKey, fixtureBag, vehicle3 });
}

function monitorDraws(context) {
  return context.addInitScript(() => {
    window.garageFixtureDraws = 0;
    for (const interfaceType of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      for (const method of ['drawElements', 'drawArrays', 'drawArraysInstanced', 'drawElementsInstanced']) {
        const original = interfaceType?.prototype[method];
        if (typeof original !== 'function') continue;
        interfaceType.prototype[method] = function (...args) {
          window.garageFixtureDraws += 1;
          return original.apply(this, args);
        };
      }
    }
  });
}

async function readShopping(page) {
  return page.evaluate(({ bagKey, shoppingKey }) => ({
    bag: JSON.parse(localStorage.getItem(bagKey)),
    vehicle: JSON.parse(localStorage.getItem(shoppingKey)),
  }), { bagKey, shoppingKey });
}

async function ready(page, locator) {
  await locator.waitFor();
  await page.locator('[data-dth-intro-state="complete"]').waitFor({ state: 'attached' });
}

async function capture(page, label) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.screenshot({ path: join(screenshots, `garage243-${phase}-${label}.png`) });
}

async function noOverflow(page) {
  return page.evaluate(() => {
    const { scrollWidth } = document.documentElement;
    const width = window.innerWidth;
    return { width, height: window.innerHeight, overflow: scrollWidth - width };
  });
}

async function checkViews(browser, base) {
  const views = [];
  for (const [width, height] of [[1440, 900], [390, 844], [2560, 1440]]) {
    const state = fixture();
    const context = await browser.newContext({ ...contextOptions, viewport: { width, height } });
    try {
      await monitorDraws(context);
      await installFixture(context, base, state);
      const page = await context.newPage();
      page.setDefaultTimeout(45000);
      const errors = [];
      const consoleErrors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
      page.on('response', response => {
        if (new URL(response.url()).pathname.endsWith('.glb')) state.statuses.push(response.status());
      });
      await go(page, base, '/account');
      await ready(page, statePage(page));
      await page.locator('[data-account-vehicle][data-state="ready"]').waitFor();
      await page.waitForFunction(() => document.querySelector('[data-account-vehicle] canvas')?.width > 1);
      const vehicleCanvas = await canvas(page).elementHandle();
      await capture(page, `garage-${width}`);
      const garage = await noOverflow(page);
      const canvasBox = await canvas(page).boundingBox();
      const draws = await page.evaluate(async () => {
        const frame = () => new Promise(requestAnimationFrame);
        for (let count = 0; count < 8; count += 1) await frame();
        const start = window.garageFixtureDraws;
        for (let count = 0; count < 24; count += 1) await frame();
        return { start, additionalAfter24Frames: window.garageFixtureDraws - start };
      });
      const action = page.getByRole('link', { name: 'Start a build', exact: true });
      const primaryTop = await action.count() ? (await action.boundingBox()).y : null;
      if (phase !== 'before' && width === 1440) {
        const display = page.locator('.pg-display');
        const lamp = page.locator('.pg-lamp');
        const initialTransform = await lamp.evaluate(element => getComputedStyle(element).transform);
        const { x, y, width: stageWidth, height: stageHeight } = await display.boundingBox();
        await page.mouse.move(x + stageWidth * .8, y + stageHeight * .7);
        await page.waitForFunction(before => getComputedStyle(document.querySelector('.pg-lamp')).transform !== before, initialTransform);
        await page.mouse.move(8, 8);
      }
      await go(page, base, buildsRoute);
      await ready(page, page.getByRole('heading', { name: 'Daily NVX', exact: true }));
      await page.getByRole('heading', { name: 'Daily NVX', exact: true }).scrollIntoViewIfNeeded();
      await capture(page, `builds-${width}`);
      const builds = await noOverflow(page);
      const buildActionColor = await page.getByRole('link', { name: 'Open in Build Studio: Daily NVX', exact: true })
        .evaluate(node => getComputedStyle(node.querySelector('span') ?? node).color);
      state.account = null;
      const glbBeforeSignIn = state.statuses.length;
      await go(page, base, signInRoute);
      await ready(page, loginButton(page));
      await capture(page, `login-${width}`);
      const login = await noOverflow(page);
      const loginCanvas = await page.locator('canvas').count();
      views.push({ width, height, garage, builds, login, loginCanvas, vehicleRendered: !!vehicleCanvas, canvasBox, primaryTop, draws, glb: state.statuses,
        pageErrors: errors, consoleErrors, writes: state.writes, unexpected: state.unexpected });
      assert.deepEqual(errors, []);
      assert.deepEqual(state.writes, []);
      assert.deepEqual(state.unexpected, []);
      assert.ok(state.statuses.includes(200));
      if (phase !== 'before') {
        for (const screen of [garage, builds, login]) assert.equal(screen.overflow, 0);
        assert.equal(buildActionColor, 'rgb(255, 255, 255)', 'Continue build label retains high contrast on blue.');
        assert.equal(loginCanvas, 0);
        assert.equal(state.statuses.length, glbBeforeSignIn, 'Sign in must not request GLB assets.');
        assert.ok(primaryTop < height, 'Garage starts with an actionable first viewport.');
        assert.equal(draws.additionalAfter24Frames, 0, 'Garage 3D stays parked once the visible scene settles.');
        assert.deepEqual(consoleErrors, []);
      }
      console.log(`${phase} photos and GLB captured at ${width}×${height}`);
    } finally {
      await context.close();
    }
  }
  return views;
}

async function signIn(page, account, password = 'fixture-pass-123') {
  await page.getByLabel('Email', { exact: true }).fill(fixtureUsers[account].email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await loginButton(page).click();
}

async function checkAccount(browser, base) {
  const state = fixture({ account: null, badModel: true, delayAuth: Promise.withResolvers() });
  const context = await browser.newContext({ ...contextOptions, viewport: defaultViewport, reducedMotion: 'reduce' });
  let page;
  try {
    await seedShopping(context);
    await installFixture(context, base, state);
    page = await context.newPage();
    page.setDefaultTimeout(35000);
    const errors = [];
    const vehicleResponses = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => {
      const path = new URL(response.url()).pathname;
      if (path.startsWith('/models/nvx/') && path.endsWith('.glb')) vehicleResponses.push([path.split('/').at(-1), response.status()]);
    });
    await go(page, base, signInRoute);
    await page.getByRole('status').filter({ hasText: 'Checking your session' }).waitFor();
    state.delayAuth.resolve();
    state.delayAuth = null;
    await ready(page, loginButton(page));
    assert.equal(await page.locator('canvas').count(), 0);
    assert.equal(await page.getByLabel('Email', { exact: true }).getAttribute('autocomplete'), 'email');
    assert.equal(await page.getByLabel('Password', { exact: true }).getAttribute('autocomplete'), 'current-password');
    await page.getByLabel('Password', { exact: true }).fill('different-fixture-password');
    await btn(page, 'Show password').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.getByLabel('Password', { exact: true }).getAttribute('type'), 'text');
    await page.keyboard.press('Enter');
    assert.equal(await page.getByLabel('Password', { exact: true }).getAttribute('type'), 'password');
    const helpTrigger = btn(page, 'Access help');
    await helpTrigger.focus();
    await page.keyboard.press('Enter');
    const help = page.getByRole('dialog', { name: 'Access help', exact: true });
    await help.waitFor();
    await page.keyboard.press('Escape');
    await help.waitFor({ state: 'hidden' });
    assert.ok(await isFocused(helpTrigger));
    await btn(page, 'Create account mode').focus();
    await page.keyboard.press('Enter');
    await page.getByLabel('Confirm password', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Password', { exact: true }).getAttribute('autocomplete'), 'new-password');
    await btn(page, 'Sign in mode').click();
    await ready(page, loginButton(page));
    await signIn(page, 'first', 'valid-length-wrong-password');
    const invalid = page.getByRole('alert').filter({ hasText: 'Invalid email or password.' });
    await invalid.waitFor();
    assert.ok(await isFocused(invalid));
    await capture(page, 'login-invalid');
    await signIn(page, 'first');
    await page.waitForURL(url => url.pathname === '/account' && url.searchParams.get('view') === 'vehicle');
    await ready(page, statePage(page));
    const failed = page.getByText('Vehicle preview unavailable', { exact: true });
    await failed.waitFor();
    const fallbackCanvas = await canvas(page).elementHandle();
    assert.ok(await page.getByRole('link', { name: /start a build/i }).first().isVisible());
    await capture(page, 'garage-model-fallback');

    state.badModel = false;
    await btn(page, 'Retry 3D').click();
    await page.locator('[data-account-vehicle][data-state="ready"]').waitFor();
    const canvasNode = await canvas(page).elementHandle();
    assert.ok(canvasNode);
    assert.ok(await fallbackCanvas.evaluate(element => element === document.querySelector('[data-account-vehicle] canvas')));
    assert.equal(await canvas(page).count(), 1);
    const staticLamp = page.locator('.pg-lamp');
    const lampTransform = await staticLamp.evaluate(element => getComputedStyle(element).transform);
    const display = await page.locator('.pg-display').boundingBox();
    await page.mouse.move(display.x + display.width * .8, display.y + display.height * .7);
    await page.evaluate(async () => {
      for (let index = 0; index < 10; index += 1) await new Promise(requestAnimationFrame);
    });
    assert.equal(await staticLamp.evaluate(element => getComputedStyle(element).transform), lampTransform);
    const inspect = page.locator('[data-inspect-toggle]');
    await inspect.focus();
    await page.keyboard.press('Enter');
    await page.locator('[data-account-vehicle][data-inspecting="true"]').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('[data-account-vehicle][data-inspecting="false"]').waitFor();
    assert.ok(await isFocused(inspect));
    const accountOptions = page.locator('.pg-account-options summary');
    await accountOptions.focus();
    await page.keyboard.press('Enter');
    const signOut = btn(page, 'Sign out');
    await signOut.focus();
    await page.keyboard.press('Escape');
    await signOut.waitFor({ state: 'hidden' });
    assert.ok(await isFocused(accountOptions));
    const savedVehicles = page.getByRole('region', { name: 'Your saved vehicles' });
    const v2 = savedVehicles.getByRole('button', { name: /^NVX V2/ });
    await v2.click();
    await page.getByRole('heading', { name: 'NVX V2', exact: true }).waitFor();
    assert.equal(await v2.getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await readShopping(page), { bag: fixtureBag, vehicle: vehicle3 });
    await page.getByRole('img', { name: 'NVX V2: interactive vehicle preview' }).waitFor();
    await page.locator('[data-account-vehicle][data-state="ready"]').waitFor({ timeout: 65000 });
    assert.ok(await canvasNode.evaluate(element => element === document.querySelector('[data-account-vehicle] canvas')));
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await capture(page, 'garage-v2');
    await savedVehicles.getByRole('button', { name: /^NVX V3/ }).click();
    await page.getByRole('heading', { name: 'NVX V3', exact: true }).waitFor();
    await page.locator('[data-account-vehicle][data-state="ready"]').waitFor();
    assert.deepEqual(vehicleResponses, [['nvx-v3.glb', 503], ['nvx-v3.glb', 200], ['nvx-v2.glb', 200], ['nvx-v3.glb', 200]]);
    const requestsBeforeTabSwitch = vehicleResponses.length;
    const navBuilds = nav(page).getByRole('link', { name: 'Saved builds', exact: true });
    await navBuilds.focus();
    await page.keyboard.press('Enter');
    await library(page).getByRole('heading', { name: 'Daily NVX', exact: true }).waitFor();
    await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'My Builds');
    await nav(page).getByRole('link', { name: 'Garage', exact: true }).click();
    await canvas(page).waitFor({ state: 'visible' });
    assert.ok(await canvasNode.evaluate(element => element === document.querySelector('[data-account-vehicle] canvas')));
    assert.equal(vehicleResponses.length, requestsBeforeTabSwitch);
    assert.deepEqual(await readShopping(page), { bag: fixtureBag, vehicle: vehicle3 });

    state.delayBuilds = Promise.withResolvers();
    await navBuilds.click();
    await library(page).getByRole('status').filter({ hasText: 'Loading saved builds' }).waitFor();
    state.delayBuilds.resolve();
    state.delayBuilds = null;
    await library(page).getByRole('heading', { name: 'Daily NVX', exact: true }).waitFor();
    const rename = btn(library(page), 'Rename Daily NVX');
    await rename.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Rename build' });
    await dialog.getByLabel('New build name').waitFor();
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    assert.ok(await isFocused(rename));
    state.buildsFailure = true;
    const refresh = btn(library(page), 'Refresh saved builds');
    await refresh.click();
    await library(page).getByRole('alert').filter({ hasText: /could not be loaded/i }).waitFor();
    await library(page).getByRole('heading', { name: 'Daily NVX', exact: true }).waitFor();
    state.buildsFailure = false;
    await refresh.click();
    await library(page).getByRole('alert').waitFor({ state: 'hidden' });
    await library(page).getByRole('status').filter({ hasText: 'Refreshing saved builds' }).waitFor({ state: 'hidden' });
    state.account = null;
    await refresh.click();
    await ready(page, loginButton(page));
    await page.getByRole('status').filter({ hasText: /sign in again/i }).waitFor();
    assert.equal(await library(page).count(), 0);
    assert.equal(await page.getByText('Daily NVX', { exact: true }).count(), 0);
    await signIn(page, 'second');
    await ready(page, statePage(page));
    if (new URL(page.url()).hash !== '#my-builds') await navBuilds.click();
    await page.waitForURL(url => url.pathname === '/account' && url.hash === '#my-builds');
    await library(page).getByRole('heading', { name: 'No saved builds yet', exact: true }).waitFor();
    assert.equal(await page.getByText('Daily NVX', { exact: true }).count(), 0);
    assert.equal(await page.getByText('Weekend NVX', { exact: true }).count(), 0);
    assert.equal(await page.getByText(fixtureUsers.first.email, { exact: true }).count(), 0);
    await capture(page, 'builds-empty');

    // A disconnected auth read can recover from the access page itself.
    state.authFailure = true;
    await go(page, base, signInRoute);
    await page.getByRole('alert').filter({ hasText: 'Fixture connection unavailable.' }).waitFor();
    state.authFailure = false;
    await btn(page, 'Retry connection').click();
    await page.waitForURL(url => url.pathname === '/account' && url.searchParams.get('view') === 'vehicle');
    await ready(page, statePage(page));
    assert.deepEqual(state.writes.map(write => [write.method, write.pathname, write.fields]), [
      ['POST', endpoints.login, ['email', 'password']],
      ['POST', endpoints.login, ['email', 'password']],
      ['POST', endpoints.login, ['email', 'password']],
    ]);
    assert.deepEqual(state.unexpected, []);
    assert.deepEqual(errors, []);
    console.log('Account and access flow passed with isolated APIs (session, canvas retry/reuse, keyboard, builds and identity).');
    return { invalidThenSuccessfulLogin: true, registrationMode: true, passwordToggle: true, autofocusError: true,
      modelRetry: true, originalV2AndV3: true, rendererReused: true, keyboardEscape: true, reducedMotionReflectionStatic: true,
      preservedBagAndVehicle: true, staleOwnerDataAbsent: true,
      loadingEmptyNetworkErrorAndSessionExpiry: true, authRetry: true, vehicleResponses, pageErrors: errors, unexpected: state.unexpected };
  } catch (error) {
    await capture(page, 'account-check-failed').catch(() => {});
    console.error('Account fixture check failed on', page?.url(), 'fixture account:', state.account, 'unexpected:', state.unexpected);
    throw error;
  } finally {
    await context.close();
  }
}

async function checkDraft(browser, base) {
  const state = fixture({ builds: compatibleBuilds, badModel: true });
  const context = await browser.newContext({ ...contextOptions, viewport: defaultViewport, reducedMotion: 'reduce' });
  try {
    await seedShopping(context);
    await installFixture(context, base, state);
    const page = await context.newPage();
    page.setDefaultTimeout(35000);
    await go(page, base, buildsRoute);
    const open = library(page).getByRole('link', { name: 'Open in Build Studio: Daily NVX', exact: true });
    assert.equal(await open.getAttribute('href'), `/shop?mode=build&savedBuild=${buildId}`);
    await open.click();
    const loader = loadPanel(page);
    await loader.getByRole('heading', { name: 'Daily NVX', exact: true }).waitFor();
    await btn(loader, 'Open saved build').click();
    await page.getByText('Revision 1', { exact: true }).waitFor();
    const suspension = page.getByRole('navigation', { name: 'Vehicle systems' }).getByRole('button', { name: /^Suspension/ });
    await suspension.click();
    const selected = page.locator('.c23-part-row').filter({ has: page.getByRole('heading', { name: 'Touring Coilover', exact: true }) });
    await btn(selected, 'Remove from build').click();
    await btn(selected, 'Add to build').waitFor();
    // Use an in-route history entry to test opening another deep link without unmounting the live draft.
    await page.evaluate(id => {
      history.pushState({ ...history.state }, '', `/shop?mode=build&savedBuild=${id}`);
      dispatchEvent(new PopStateEvent('popstate', { state: history.state }));
    }, otherBuildId);
    await loader.getByRole('heading', { name: 'Weekend NVX', exact: true }).waitFor();
    const confirm = page.waitForEvent('dialog');
    const choice = btn(loader, 'Open saved build').click();
    const prompt = await confirm;
    assert.match(prompt.message(), /Replace the current Build draft/);
    await prompt.dismiss();
    await choice;
    await btn(loader, 'Open saved build').waitFor();
    if (await suspension.getAttribute('aria-pressed') !== 'true') await suspension.click();
    await btn(selected, 'Add to build').waitFor();
    assert.deepEqual(await readShopping(page), { bag: fixtureBag, vehicle: vehicle3 });
    assert.deepEqual(state.writes, []);
    assert.deepEqual(state.unexpected, []);
    console.log('Saved build deep link passed with a different dirty draft and the confirmation cancelled.');
    return { dirtyDraftPreserved: true, bagUnchanged: true, confirmationMessage: prompt.message() };
  } finally {
    await context.close();
  }
}

async function checkZoom(base) {
  const temporaryRoot = resolve(tmpdir());
  const profile = await mkdtemp(join(temporaryRoot, 'dth-garage243-'));
  let context;
  try {
    const defaults = join(profile, 'Default');
    await mkdir(defaults);
    await writeFile(join(defaults, 'Preferences'), JSON.stringify({
      partition: { default_zoom_level: { x: Math.log(2) / Math.log(1.2) } },
    }));
    context = await chromium.launchPersistentContext(profile, { ...launch, ...contextOptions, viewport: defaultViewport,
      deviceScaleFactor: 1.5, reducedMotion: 'reduce' });
    const state = fixture();
    await installFixture(context, base, state);
    const page = context.pages()[0];
    page.setDefaultTimeout(35000);
    const protocol = await context.newCDPSession(page);
    const snap = async name => {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const frame = await protocol.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
      await writeFile(join(screenshots, `garage243-${phase}-zoom200-${name}.png`), Buffer.from(frame.data, 'base64'));
    };
    await go(page, base, '/account');
    await ready(page, statePage(page));
    await page.locator('[data-account-vehicle][data-state="ready"]').waitFor();
    const garage = await noOverflow(page);
    await snap('garage');
    assert.deepEqual(garage, { width: 720, height: 450, overflow: 0 });
    await canvas(page).scrollIntoViewIfNeeded();
    await snap('vehicle');
    await nav(page).getByRole('link', { name: 'Saved builds', exact: true }).click();
    await library(page).getByRole('heading', { name: 'Daily NVX', exact: true }).waitFor();
    assert.equal((await noOverflow(page)).overflow, 0);
    await snap('builds');
    state.account = null;
    await go(page, base, signInRoute);
    await ready(page, loginButton(page));
    assert.equal((await noOverflow(page)).overflow, 0);
    await snap('login');
    const settings = await page.evaluate(() => ({ dpr: devicePixelRatio, pinchScale: visualViewport.scale }));
    assert.deepEqual(settings, { dpr: 3, pinchScale: 1 });
    console.log('True Chrome 200% zoom passed for Garage, Saved Builds and login.');
    return { ...garage, ...settings };
  } finally {
    await context?.close();
    if (dirname(profile) === temporaryRoot && basename(profile).startsWith('dth-garage243-')) await rm(profile, { recursive: true, force: true });
  }
}

process.env.VITE_STORE_MODE = 'api';
process.env.VITE_SHOP_API_URL = '/api/shop';
const server = await createServer({ ...viteConfig, root: frontend, configFile: false, envFile: false,
  server: { ...viteConfig.server, port: 5243, strictPort: false, hmr: false, proxy: {} } });
let browser;
try {
  await mkdir(screenshots, { recursive: true });
  await server.listen();
  const base = new URL(server.resolvedUrls.local[0]);
  browser = await chromium.launch(launch);
  const views = runs('--views') ? await checkViews(browser, base) : null;
  const account = phase === 'after' && runs('--account') ? await checkAccount(browser, base) : null;
  const draft = phase === 'after' && runs('--draft') ? await checkDraft(browser, base) : null;
  const zoom = phase === 'after' && runs('--zoom') ? await checkZoom(base) : null;
  const metrics = { phase, views, account, draft, zoom };
  const suffix = checks.size ? `-${[...checks].map(value => value.slice(2)).join('-')}` : '';
  await writeFile(join(screenshots, `garage243-${phase}-metrics${suffix}.json`), JSON.stringify(metrics, null, 2));
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
