/** Exercise the active auth gate in Chrome without connecting to the store API. */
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
const screenshots = process.env.DTH_AUTH_APPROVED_SCREENSHOTS;
assert.ok(screenshots, 'Set DTH_AUTH_APPROVED_SCREENSHOTS to a writable directory.');
const phase = process.argv.includes('--before') ? 'before' : process.argv.includes('--review') ? 'review' : 'after';
const checks = new Set(process.argv.filter(arg => ['--views', '--flows', '--zoom'].includes(arg)));
const runs = name => !checks.size || checks.has(name);
const frontend = fileURLToPath(new URL('../../frontend/', import.meta.url));
const catalog = buildNVXDemoCatalog(require('../../shared/catalog.json'));
const fixtureUser = {
  id: 'auth-approved-user', email: 'auth-approved@example.test', role: 'customer',
  createdAt: '2026-01-01T00:00:00.000Z', garageVehicleIds: [], garageRevision: 0, savedVehicleId: null,
};
const fixturePassword = 'auth-fixture-pass-123';
const launch = { executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined };
const desktop = { width: 1440, height: 900 };
const path = '/login?return=%2Faccount%3Fview%3Dsecurity';
const access = page => page.locator('[data-access181]');
const form = page => access(page).locator('form').filter({ has: page.getByLabel('Email', { exact: true }) });
const field = (page, name) => form(page).getByLabel(name, { exact: true });
const authButton = (page, name) => form(page).getByRole('button', { name, exact: true });
const modeButton = (page, name) => access(page).getByRole('button', { name: `${name} mode`, exact: true });
const button = (page, name) => access(page).getByRole('button', { name, exact: true });

async function setup(context, base, options = {}) {
  const state = { session: null, authFailure: false, authDelay: null, submitDelay: null, submitFailure: false,
    logoutDelay: null, logoutStarted: null, failImages: false, expireOrders: false,
    unexpected: [], writes: [], imageStatus: [], glb: [], errors: [], consoleErrors: [], ...options };
  await context.route('**/*', async route => {
    const request = route.request();
    const { origin, pathname } = new URL(request.url());
    if (origin !== base.origin) {
      if (origin === 'https://fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' });
      return route.abort();
    }
    if (pathname.endsWith('.glb')) {
      state.glb.push(pathname);
      return route.abort();
    }
    if (state.failImages && request.resourceType() === 'image' && !pathname.startsWith('/branding/')) {
      state.imageStatus.push(503);
      return route.fulfill({ status: 503, body: 'Fixture artwork unavailable.' });
    }
    if (!pathname.startsWith('/api/')) return route.continue();

    const method = request.method();
    const json = data => route.fulfill({ json: data });
    const fail = (status, message) => route.fulfill({ status, json: { message } });
    if (method === 'GET') {
      switch (pathname) {
        case '/api/shop/auth/me':
          await state.authDelay?.promise;
          return state.authFailure ? fail(503, 'Fixture connection is unavailable.') : json({ user: state.session, csrf: state.session ? 'fixture-auth-csrf' : null });
        case '/api/shop/products': return json({ data: catalog.products });
        case '/api/shop/vehicles': return json({ data: catalog.vehicles });
        case '/api/shop/account/garage': return json({ user: state.session, garage: { vehicleIds: [], defaultVehicleId: null, revision: 0 } });
        case '/api/shop/account/orders':
          if (state.expireOrders) {
            state.session = null;
            return fail(401, 'Session has ended.');
          }
          return json({ data: [], total: 0, pageSize: 10 });
        case '/api/shop/chat/events': return route.fulfill({ status: 204 });
        case '/api/shop/chat/conversations': return json({ data: [] });
        case '/api/shop/ai-assets/models': return json({ data: {} });
      }
    }
    if (method === 'POST' && ['/api/shop/auth/login', '/api/shop/auth/register'].includes(pathname)) {
      const data = request.postDataJSON();
      state.writes.push({ pathname, fields: Object.keys(data).sort(), emailMatches: data.email === fixtureUser.email,
        validPassword: data.password === fixturePassword });
      await state.submitDelay?.promise;
      if (state.submitFailure) return fail(503, 'Fixture sign-in is unavailable. Retry.');
      if (data.email !== fixtureUser.email || data.password !== fixturePassword) return fail(401, 'Invalid email or password.');
      state.session = fixtureUser;
      return json({ user: fixtureUser, csrf: 'fixture-auth-csrf' });
    }
    if (method === 'POST' && pathname === '/api/shop/auth/logout') {
      state.writes.push({ pathname, csrfMatches: request.headers()['x-csrf-token'] === 'fixture-auth-csrf' });
      state.logoutStarted?.resolve();
      await state.logoutDelay?.promise;
      state.session = null;
      return json({ ok: true });
    }
    state.unexpected.push(`${method} ${pathname}`);
    return fail(404, 'Unexpected fixture request.');
  });
  return state;
}

function collect(page, state) {
  page.on('pageerror', error => state.errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') state.consoleErrors.push(message.text());
  });
  page.setDefaultTimeout(13000);
}

async function open(page, base, destination = path) {
  await page.goto(new URL(destination, base).href, { waitUntil: 'domcontentloaded' });
  await access(page).waitFor();
  await page.locator('[data-dth-intro-state="complete"]').waitFor({ state: 'attached' });
}

async function screenshot(page, name) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const image = document.querySelector('[data-access181] picture img, [data-access181] figure img');
    if (image) await image.decode().catch(() => {});
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.screenshot({ path: join(screenshots, `auth-approved-${phase}-${name}.png`), animations: 'disabled' });
}

async function geometry(page) {
  return page.evaluate(() => {
    const root = document.querySelector('[data-access181]');
    const read = node => {
      if (!node) return null;
      const { x, y, width, height } = node.getBoundingClientRect();
      return { x, y, width, height };
    };
    const image = root.querySelector('picture img, figure img');
    const form = root.querySelector('input[name="email"]')?.form;
    const submit = form?.querySelector('button[type="submit"]');
    const heading = root.querySelector('#garage-access-title');
    const panel = root.querySelector('.garage-access-panel');
    const email = root.querySelector('input[name="email"]');
    const password = root.querySelector('input[name="password"]');
    const font = node => node ? parseFloat(getComputedStyle(node).fontSize) : null;
    const shell = getComputedStyle(root);
    const transforms = [root, panel, form].map(node => {
      if (!node) return null;
      const style = getComputedStyle(node);
      return { zoom: style.zoom, transform: style.transform, scale: style.scale };
    });
    return { width: innerWidth, height: innerHeight, dpr: devicePixelRatio, pinchScale: visualViewport.scale,
      overflow: document.documentElement.scrollWidth - innerWidth,
      heading: read(heading), panel: read(panel), form: read(form), submit: read(submit),
      email: read(email), password: read(password), image: read(image),
      help: read(root.querySelector('.garage-access-help-button')), visibilityToggle: read(root.querySelector('.garage-access-password button')),
      fontSizes: { heading: font(heading), body: font(root.querySelector('.garage-access-intro-copy:not([aria-hidden]) .garage-access-lead')),
        label: font(form?.querySelector('label')), email: font(email), submit: font(submit), disclosure: font(root.querySelector('.garage-access-disclosure')) },
      shell: { color: shell.color, background: shell.backgroundColor, transforms },
      mode: read(root.querySelector('.garage-access-modes')),
      naturalSize: image ? [image.naturalWidth, image.naturalHeight] : null,
      imageSrc: image ? new URL(image.currentSrc || image.src).pathname : null,
      imageFit: image ? getComputedStyle(image).objectFit : null,
      canvas: root.querySelectorAll('canvas').length };
  });
}

async function checkFormHitTargets(page) {
  for (const target of [field(page, 'Email'), form(page).locator('button[type="submit"]')]) {
    await target.scrollIntoViewIfNeeded();
    assert.ok(await target.evaluate(node => {
      const rect = node.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      return node.contains(hit);
    }), 'The artwork and its overlays may not cover the form.');
  }
}

async function checkButtonMotion(page) {
  const submit = authButton(page, 'Sign in');
  const before = await submit.boundingBox();
  const surface = () => submit.evaluate(node => getComputedStyle(node, '::before').transform);
  await submit.hover();
  await page.waitForFunction(() => {
    const button = document.querySelector('.garage-access-submit');
    return getComputedStyle(button, '::before').transform !== 'none';
  });
  assert.deepEqual(await submit.boundingBox(), before);
  await page.mouse.down();
  await page.waitForFunction(() => {
    const button = document.querySelector('.garage-access-submit');
    const translate = getComputedStyle(button, '::before').transform;
    return translate.startsWith('matrix(') && new DOMMatrix(translate).m42 > 1;
  });
  const pressed = await surface();
  assert.deepEqual(await submit.boundingBox(), before);
  await page.mouse.move(5, 5);
  await page.mouse.up();
  return { stableHitArea: true, pressed };
}

async function checkViews(browser, base) {
  const views = [];
  const viewports = [
    { width: 1366, height: 768 },
    desktop,
    { width: 1920, height: 1080 },
    { width: 2560, height: 800 },
    { width: 390, height: 844 },
  ];
  viewports.push({ width: 880, height: 700 }, { width: 930, height: 700 }, { width: 966, height: 700 }, { width: 1000, height: 700 });
  for (const viewport of viewports) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, serviceWorkers: 'block' });
    try {
      const state = await setup(context, base);
      const page = await context.newPage();
      collect(page, state);
      await open(page, base);
      await field(page, 'Email').waitFor();
      const activeHeading = access(page).getByRole('heading', { level: 1 });
      assert.equal(await activeHeading.count(), 1);
      assert.equal(await activeHeading.getAttribute('id'), 'garage-access-title');
      assert.match(await activeHeading.innerText(), /My DTH/i);
      assert.equal(await field(page, 'Email').inputValue(), '');
      assert.equal(await field(page, 'Password').inputValue(), '');
      assert.equal(await access(page).getByRole('checkbox', { name: /keep me signed in/i }).count(), 0);
      await screenshot(page, `sign-in-${viewport.width}`);
      const signIn = await geometry(page);
      const buttonMotion = phase !== 'before' && viewport.width === desktop.width ? await checkButtonMotion(page) : null;
      if (phase !== 'before') await checkFormHitTargets(page);
      await modeButton(page, 'Create account').click();
      await field(page, 'Confirm password').waitFor();
      assert.equal(await activeHeading.count(), 1);
      assert.equal(await activeHeading.getAttribute('id'), 'garage-access-title');
      assert.match(await activeHeading.innerText(), /Create account/i);
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      await screenshot(page, `register-${viewport.width}`);
      const register = await geometry(page);
      if (phase !== 'before') await checkFormHitTargets(page);
      if (viewport.width === 390 || viewport.height === 600) {
        await authButton(page, 'Create account').scrollIntoViewIfNeeded();
        await screenshot(page, `register-submit-${viewport.width}`);
      }
      if (viewport.width === 390) {
        await modeButton(page, 'Sign in').click();
        await authButton(page, 'Sign in').scrollIntoViewIfNeeded();
        await screenshot(page, `sign-in-submit-${viewport.width}`);
      }
      const modeSwitch = { modeOffsetY: register.mode.y - signIn.mode.y, emailOffsetY: register.email.y - signIn.email.y };
      views.push({ ...viewport, signIn, register, modeSwitch, buttonMotion, glb: state.glb, errors: state.errors, consoleErrors: state.consoleErrors });
      assert.deepEqual(state.writes, []);
      assert.deepEqual(state.unexpected, []);
      assert.deepEqual(state.errors, []);
      if (phase !== 'before') {
        assert.equal(signIn.overflow, 0);
        assert.equal(register.overflow, 0);
        assert.equal(signIn.canvas, 0);
        assert.equal(register.canvas, 0);
        for (const variant of [signIn, register]) {
          assert.deepEqual([variant.width, variant.height, variant.dpr, variant.pinchScale], [viewport.width, viewport.height, 1, 1]);
          assert.ok(variant.shell.transforms.every(({ zoom, transform, scale }) => zoom === '1' && transform === 'none' && scale === 'none'));
          assert.ok([variant.submit, variant.email, variant.password, variant.help, variant.visibilityToggle].every(rect => rect.height >= 44 && rect.width >= 44),
            'Form controls must meet the 44px working target.');
          assert.ok(variant.naturalSize.every(size => size > 0), 'The review captures the actual artwork.');
        }
        assert.ok(Math.abs(modeSwitch.modeOffsetY) <= 2 && Math.abs(modeSwitch.emailOffsetY) <= 2,
          `Mode switching should keep the tabs and Email field in place at ${viewport.width}px. Actual offsets: ${JSON.stringify(modeSwitch)}.`);
        if (viewport.width === 390) {
          for (const variant of [signIn, register]) {
            assert.ok(variant.image.y < variant.form.y, 'Mobile artwork begins above the form.');
            assert.ok(Math.abs(variant.submit.width - variant.email.width) < 1, 'The mobile primary button fills the form row.');
          }
        } else if (viewport.width >= 1366) {
          for (const variant of [signIn, register]) {
            const artCenter = variant.image.x + variant.image.width / 2;
            assert.ok(artCenter > viewport.width / 2, 'Desktop artwork stays centered to the right.');
          }
        }
        assert.deepEqual(state.glb, []);
        assert.deepEqual(state.consoleErrors, []);
      }
      console.log(`${phase} Sign in + Create account captured at ${viewport.width}×${viewport.height}.`);
    } finally {
      await context.close();
    }
  }
  return views;
}

async function fillCredentials(page, password = fixturePassword) {
  await field(page, 'Email').fill(fixtureUser.email);
  await field(page, 'Password').fill(password);
}

async function expectError(page, text) {
  const error = access(page).getByRole('alert').filter({ hasText: text });
  await error.waitFor();
  return error;
}

async function expectFocus(locator) {
  assert.ok(await locator.evaluate(node => document.activeElement === node));
}

const rgbPattern = /rgba?\([^\)]+\)/g;
function contrast(first, second) {
  const luminance = color => {
    const rgb = color.match(/[\d.]+/g).slice(0, 3).map(value => Number(value) / 255);
    return rgb.map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
      .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
  };
  const [dark, light] = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return Number(((light + 0.05) / (dark + 0.05)).toFixed(2));
}

async function inputPaint(locator) {
  return locator.evaluate(node => {
    const style = getComputedStyle(node);
    return { color: style.color, fill: style.backgroundColor, textFill: style.webkitTextFillColor, border: style.borderColor,
      caret: style.caretColor, shadow: style.boxShadow, placeholder: getComputedStyle(node, '::placeholder').color,
      outline: style.outlineStyle, outlineWidth: parseFloat(style.outlineWidth), focusVisible: node.matches(':focus-visible'),
      invalid: node.matches(':user-invalid'), autofill: node.matches(':autofill'), disabled: node.disabled };
  });
}

async function submitPaint(locator) {
  const paint = await locator.evaluate(node => {
    const style = getComputedStyle(node);
    const surface = getComputedStyle(node, '::before');
    return { color: style.color, cursor: style.cursor, opacity: Number(style.opacity), disabled: node.disabled,
      outline: style.outlineStyle, outlineWidth: parseFloat(style.outlineWidth), clip: style.clipPath,
      stops: surface.backgroundImage };
  });
  const stops = paint.stops.match(rgbPattern);
  paint.contrast = stops ? Math.min(...stops.map(stop => contrast(paint.color, stop))) : null;
  return paint;
}

async function checkControls(browser, base) {
  const context = await browser.newContext({ viewport: desktop, reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    const state = await setup(context, base);
    const page = await context.newPage();
    collect(page, state);
    await open(page, base);
    const email = field(page, 'Email');
    const password = field(page, 'Password');
    const submit = authButton(page, 'Sign in');
    const normal = await inputPaint(email);
    const cta = await submitPaint(submit);
    await email.hover();
    const hover = await inputPaint(email);
    assert.notEqual(hover.border, normal.border);
    await modeButton(page, 'Create account').focus();
    await page.keyboard.press('Tab');
    await expectFocus(email);
    const focus = await inputPaint(email);
    assert.ok(focus.focusVisible && focus.outlineWidth >= 2 && focus.outline !== 'none');
    assert.notEqual(focus.border, hover.border);
    await screenshot(page, 'focus-email');
    await email.fill('bad-email');
    await password.fill(fixturePassword);
    await submit.click();
    assert.equal(await email.evaluate(node => node.validity.typeMismatch), true);
    await password.focus();
    const invalid = await inputPaint(email);
    assert.ok(invalid.invalid && invalid.border !== normal.border);
    await screenshot(page, 'invalid-email-style');

    await fillCredentials(page);
    await form(page).getByRole('button', { name: 'Show password', exact: true }).focus();
    await page.keyboard.press('Tab');
    await expectFocus(submit);
    const ctaFocus = await submitPaint(submit);
    assert.ok(ctaFocus.outlineWidth >= 2 && ctaFocus.outline !== 'none' && ctaFocus.clip === 'none');
    await screenshot(page, 'focus-submit');
    await submit.hover();
    const ctaHover = await submitPaint(submit);
    assert.notEqual(ctaHover.stops, cta.stops);
    await page.mouse.move(5, 5);
    await submit.blur();
    const cdp = await context.newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument');
    for (const selector of ['[data-access181] input[name="email"]', '[data-access181] input[name="password"]']) {
      const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
      assert.ok(nodeId);
      await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['autofill'] });
    }
    const autofill = await inputPaint(email);
    const autofillPassword = await inputPaint(password);
    assert.ok(autofill.autofill && autofillPassword.autofill && autofill.shadow.includes('inset') && autofill.shadow !== normal.shadow);
    const autofillBackground = autofill.shadow.match(rgbPattern)[0];
    const colorRatios = { inputText: contrast(normal.color, normal.fill), placeholder: contrast(normal.placeholder, normal.fill),
      inputBorder: contrast(normal.border, normal.fill), autofillText: contrast(autofill.textFill, autofillBackground),
      autofillBorder: contrast(autofill.border, autofillBackground), invalidBorder: contrast(invalid.border, invalid.fill),
      primary: cta.contrast, primaryHover: ctaHover.contrast };
    assert.ok(colorRatios.inputText >= 4.5 && colorRatios.placeholder >= 4.5 && colorRatios.autofillText >= 4.5 &&
      colorRatios.primary >= 4.5 && colorRatios.primaryHover >= 4.5, `Inadequate text contrast: ${JSON.stringify(colorRatios)}`);
    assert.ok(colorRatios.inputBorder >= 3 && colorRatios.invalidBorder >= 3 && colorRatios.autofillBorder >= 3,
      `Inadequate input boundary contrast: ${JSON.stringify(colorRatios)}`);
    await screenshot(page, 'autofill');
    assert.deepEqual(state.writes, []);
    assert.deepEqual(state.errors, []);
    assert.deepEqual(state.unexpected, []);
    return { normal, hover, focus, invalid, autofill, autofillPassword, autofillMethod: 'Chrome native :autofill via CDP', cta, ctaFocus, ctaHover, colorRatios };
  } finally {
    await context.close();
  }
}

const recoveryStatus = page => access(page).getByRole('status').filter({ hasText: /session (?:has )?(?:ended|expired)|sign in again/i });

async function checkSessionNotices(browser, base) {
  const context = await browser.newContext({ viewport: desktop, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const logoutDelay = Promise.withResolvers();
  const logoutStarted = Promise.withResolvers();
  try {
    const state = await setup(context, base, { logoutDelay, logoutStarted });
    await context.addInitScript(() => {
      const NativeEventSource = window.EventSource;
      const streams = [];
      class ChatStream extends EventTarget {
        closed = false;
        close() { this.closed = true; }
      }
      window.EventSource = function (url, options) {
        if (new URL(url, location.href).pathname !== '/api/shop/chat/events') return new NativeEventSource(url, options);
        const stream = new ChatStream();
        streams.push(stream);
        return stream;
      };
      const activeStream = () => streams.findLast(stream => !stream.closed);
      window.fixtureStreamReady = () => Boolean(activeStream());
      window.fixtureEndSession = () => activeStream()?.dispatchEvent(new Event('session-ended')) ?? false;
    });
    const page = await context.newPage();
    collect(page, state);
    const account = '/account?view=security';
    await open(page, base, account);
    await field(page, 'Email').waitFor();
    assert.equal(await recoveryStatus(page).count(), 0);
    await screenshot(page, 'anonymous-account');

    async function openFixtureAccount() {
      state.session = fixtureUser;
      await page.goto(new URL(account, base).href, { waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: 'Profile', exact: true }).waitFor();
      await page.waitForFunction(() => window.fixtureStreamReady());
    }
    await openFixtureAccount();
    await page.locator('summary[aria-label="Account options"]').click();
    const posting = page.waitForRequest(request => request.method() === 'POST' && new URL(request.url()).pathname === '/api/shop/auth/logout');
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await posting;
    await logoutStarted.promise;
    assert.equal(await page.evaluate(() => window.fixtureEndSession()), true);
    await field(page, 'Email').waitFor();
    assert.equal(await recoveryStatus(page).count(), 0);
    const finished = page.waitForResponse(response => new URL(response.url()).pathname === '/api/shop/auth/logout');
    logoutDelay.resolve();
    assert.equal((await finished).status(), 200);
    await screenshot(page, 'sign-out');
    assert.equal(await recoveryStatus(page).count(), 0);

    await openFixtureAccount();
    state.session = null;
    assert.equal(await page.evaluate(() => window.fixtureEndSession()), true);
    await recoveryStatus(page).filter({ hasText: 'Your session ended. Please sign in to continue.' }).waitFor();
    await field(page, 'Email').waitFor();
    await screenshot(page, 'expired-unprompted');
    assert.deepEqual(state.writes, [{ pathname: '/api/shop/auth/logout', csrfMatches: true }]);
    assert.deepEqual(state.unexpected, []);
    assert.deepEqual(state.errors, []);
    return { initialAnonymousNoNotice: true, signOutSseBeforeResponseNoNotice: true,
      intentionalSignOutNoNotice: true, unpromptedSessionEndNotice: true };
  } finally {
    logoutDelay.resolve();
    await context.close();
  }
}

async function checkFlows(browser, base) {
  const context = await browser.newContext({ viewport: desktop, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const state = await setup(context, base, { authDelay: Promise.withResolvers() });
  const page = await context.newPage();
  collect(page, state);
  let delayedSubmit;
  try {
    await page.goto(new URL(path, base).href, { waitUntil: 'domcontentloaded' });
    await access(page).getByText('Checking your session…').waitFor();
    assert.equal(await form(page).count(), 0);
    state.authDelay.resolve();
    await field(page, 'Email').waitFor();
    await page.locator('[data-dth-intro-state="complete"]').waitFor({ state: 'attached' });

    await page.keyboard.press('Tab');
    const skip = access(page).getByRole('link', { name: 'Skip to account access' });
    await expectFocus(skip);
    await page.keyboard.press('Enter');
    await expectFocus(access(page).getByRole('heading', { level: 1 }));
    const help = button(page, 'Access help');
    await help.focus();
    await page.keyboard.press('Enter');
    const helpPanel = access(page).getByRole('dialog');
    await helpPanel.waitFor();
    const close = helpPanel.getByRole('button', { name: 'Close help', exact: true });
    await expectFocus(close);
    await screenshot(page, 'access-help');
    await page.keyboard.press('Escape');
    await helpPanel.waitFor({ state: 'hidden' });
    await expectFocus(help);

    const email = field(page, 'Email');
    const password = field(page, 'Password');
    assert.equal(await email.getAttribute('type'), 'email');
    assert.ok(['email', 'username'].includes(await email.getAttribute('autocomplete')));
    assert.equal(await password.getAttribute('autocomplete'), 'current-password');
    assert.equal(await password.getAttribute('minlength'), '12');
    assert.equal(await password.getAttribute('maxlength'), '128');
    await email.fill('bad-email');
    const pasteAllowed = await password.evaluate((node, value) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', value);
      return node.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    }, fixturePassword);
    assert.equal(pasteAllowed, true);
    await password.fill(fixturePassword);
    await authButton(page, 'Sign in').click();
    assert.equal(await email.evaluate(node => node.validity.typeMismatch), true);
    assert.deepEqual(state.writes, []);
    await screenshot(page, 'invalid-field');

    await fillCredentials(page, 'bad-fixture-password');
    await form(page).getByRole('button', { name: 'Show password', exact: true }).click();
    assert.equal(await password.getAttribute('type'), 'text');
    await form(page).getByRole('button', { name: 'Hide password', exact: true }).click();
    assert.equal(await password.getAttribute('type'), 'password');
    await authButton(page, 'Sign in').click();
    const error = await expectError(page, 'Invalid email or password.');
    await expectFocus(error);
    await screenshot(page, 'invalid-login');
    assert.equal(new URL(page.url()).pathname, '/login');

    await fillCredentials(page);
    delayedSubmit = Promise.withResolvers();
    state.submitDelay = delayedSubmit;
    await authButton(page, 'Sign in').click();
    const busy = authButton(page, 'Signing in…');
    await busy.waitFor();
    assert.ok(await busy.isDisabled());
    assert.equal(await form(page).getAttribute('aria-busy'), 'true');
    const pending = phase !== 'before' ? { input: await inputPaint(email), submit: await submitPaint(busy) } : null;
    if (pending) {
      assert.ok(await password.isDisabled());
      assert.ok(pending.input.disabled && pending.submit.disabled && pending.submit.cursor === 'progress' && pending.submit.contrast >= 4.5);
    }
    await screenshot(page, 'submitting-sign-in');
    await form(page).dispatchEvent('submit', { bubbles: true, cancelable: true });
    await form(page).dispatchEvent('submit', { bubbles: true, cancelable: true });
    assert.equal(state.writes.length, 2);
    assert.equal(new URL(page.url()).pathname, '/login');
    state.submitDelay = null;
    delayedSubmit.resolve();
    await page.waitForURL('**/account?view=security');
    await page.getByRole('heading', { name: 'Profile', exact: true }).waitFor();
    assert.deepEqual(state.writes[1], { pathname: '/api/shop/auth/login', fields: ['email', 'password'], emailMatches: true, validPassword: true });

    state.expireOrders = true;
    await page.getByRole('navigation', { name: 'Account navigation' }).getByRole('link', { name: 'Orders', exact: true }).click();
    await access(page).getByRole('status').filter({ hasText: /session expired|sign in again/i }).waitFor();
    await email.waitFor();
    await screenshot(page, 'expired-session');
    assert.equal(await email.inputValue(), '');
    assert.equal(await password.inputValue(), '');

    await email.fill(fixtureUser.email);
    await password.fill(fixturePassword);
    const register = modeButton(page, 'Create account');
    await register.focus();
    await page.keyboard.press('Enter');
    await expectFocus(register);
    assert.equal(await email.inputValue(), fixtureUser.email);
    assert.equal(await password.inputValue(), '');
    assert.equal(await password.getAttribute('autocomplete'), 'new-password');
    const confirm = field(page, 'Confirm password');
    assert.equal(await confirm.getAttribute('autocomplete'), 'new-password');
    assert.equal(await confirm.getAttribute('maxlength'), '128');
    await password.fill(fixturePassword);
    await confirm.fill('nonmatching-fixture-password');
    await authButton(page, 'Create account').click();
    await expectError(page, 'Your passwords do not match.');
    assert.equal(await confirm.getAttribute('aria-invalid'), 'true');
    await screenshot(page, 'invalid-confirm-password');
    assert.equal(state.writes.length, 2);
    state.expireOrders = false;
    await confirm.fill(fixturePassword);
    delayedSubmit = Promise.withResolvers();
    state.submitDelay = delayedSubmit;
    await authButton(page, 'Create account').click();
    const creating = authButton(page, 'Creating account…');
    await creating.waitFor();
    assert.ok(await creating.isDisabled());
    assert.equal(await form(page).getAttribute('aria-busy'), 'true');
    await screenshot(page, 'submitting-register');
    await form(page).dispatchEvent('submit', { bubbles: true, cancelable: true });
    assert.equal(state.writes.length, 3);
    state.submitDelay = null;
    delayedSubmit.resolve();
    await page.waitForURL('**/account?view=orders');
    await page.getByRole('heading', { name: 'Orders', exact: true }).waitFor();
    assert.deepEqual(state.writes[2], { pathname: '/api/shop/auth/register', fields: ['email', 'password'], emailMatches: true, validPassword: true });
    assert.deepEqual(state.writes.map(entry => entry.pathname), ['/api/shop/auth/login', '/api/shop/auth/login', '/api/shop/auth/register']);
    assert.deepEqual(state.errors, []);
    assert.deepEqual(state.unexpected, []);
    return { nativeEmailValidation: true, autofillAttributes: true, pasteNotCancelled: true, keyboardSkipHelp: true, showHidePassword: true,
      invalidLoginErrorFocus: true, loadingSubmitLock: true, loginReturn: true, sessionExpiry: true, pending,
      registerModeFocus: true, registerMismatch: true, registerReturn: true, requestContracts: true };
  } finally {
    state.authDelay.resolve();
    delayedSubmit?.resolve();
    await context.close();
  }
}

async function checkNetwork(browser, base) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  try {
    const state = await setup(context, base, { authFailure: true, failImages: true });
    const page = await context.newPage();
    collect(page, state);
    await open(page, base);
    await expectError(page, 'Fixture connection is unavailable.');
    assert.equal(await recoveryStatus(page).count(), 0);
    await screenshot(page, 'connection-failure');
    state.authFailure = false;
    await button(page, 'Retry connection').click();
    await field(page, 'Email').waitFor();
    assert.equal(await recoveryStatus(page).count(), 0);
    await page.waitForFunction(() => {
      const image = document.querySelector('[data-access181] .garage-access-photo img:not([src^="/branding/"])');
      return !image || image.complete && !image.naturalWidth;
    });
    assert.ok(state.imageStatus.length >= 1);
    await screenshot(page, 'image-failure');
    await fillCredentials(page);
    state.submitFailure = true;
    await authButton(page, 'Sign in').click();
    await expectError(page, 'Fixture sign-in is unavailable. Retry.');
    assert.equal(await field(page, 'Email').inputValue(), fixtureUser.email);
    state.submitFailure = false;
    await authButton(page, 'Sign in').click();
    await page.waitForURL('**/account?view=security');
    assert.deepEqual(state.glb, []);
    assert.deepEqual(state.errors, []);
    assert.deepEqual(state.unexpected, []);
    assert.equal(state.writes.length, 2);
    return { recoverSessionCheck: true, backgroundFailure: true, recoverSubmit: true };
  } finally {
    await context.close();
  }
}

async function checkZoom(base) {
  const temporaryRoot = resolve(tmpdir());
  const profile = await mkdtemp(join(temporaryRoot, 'dth-auth-approved-'));
  let context;
  try {
    const defaults = join(profile, 'Default');
    await mkdir(defaults);
    await writeFile(join(defaults, 'Preferences'), JSON.stringify({
      partition: { default_zoom_level: { x: Math.log(2) / Math.log(1.2) } },
    }));
    context = await chromium.launchPersistentContext(profile, { ...launch, viewport: desktop, deviceScaleFactor: 1,
      reducedMotion: 'reduce', serviceWorkers: 'block' });
    const state = await setup(context, base);
    const page = context.pages()[0];
    collect(page, state);
    await open(page, base);
    const cdp = await context.newCDPSession(page);
    async function saveZoom(label) {
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const frame = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
      await writeFile(join(screenshots, `auth-approved-${phase}-zoom200-${label}.png`), Buffer.from(frame.data, 'base64'));
    }
    const signIn = await geometry(page);
    assert.deepEqual([signIn.width, signIn.height, signIn.overflow], [720, 450, 0]);
    await field(page, 'Email').scrollIntoViewIfNeeded();
    await saveZoom('sign-in');
    const register = modeButton(page, 'Create account');
    await register.focus();
    await page.keyboard.press('Enter');
    await expectFocus(register);
    await field(page, 'Confirm password').waitFor();
    const registration = await geometry(page);
    assert.equal(registration.overflow, 0);
    const submit = authButton(page, 'Create account');
    await submit.focus();
    await expectFocus(submit);
    const focusedButton = await submit.evaluate(node => {
      const style = getComputedStyle(node);
      const surface = getComputedStyle(node, '::before');
      return { outline: style.outlineStyle, width: parseFloat(style.outlineWidth), clip: style.clipPath, surfaceTransition: surface.transitionDuration };
    });
    assert.ok(focusedButton.outline !== 'none' && focusedButton.width >= 2 && focusedButton.clip === 'none' && focusedButton.surfaceTransition === '0s');
    await saveZoom('register');
    const settings = await page.evaluate(() => ({ dpr: devicePixelRatio, pinchScale: visualViewport.scale,
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches }));
    assert.deepEqual(settings, { dpr: 2, pinchScale: 1, reducedMotion: true });
    assert.deepEqual(state.glb, []);
    assert.deepEqual(state.errors, []);
    assert.deepEqual(state.unexpected, []);
    return { signIn, registration, ...settings };
  } finally {
    await context?.close();
    if (dirname(profile) === temporaryRoot && basename(profile).startsWith('dth-auth-approved-')) {
      await rm(profile, { recursive: true, force: true });
    }
  }
}

process.env.VITE_STORE_MODE = 'api';
process.env.VITE_SHOP_API_URL = '/api/shop';
const server = await createServer({ ...viteConfig, root: frontend, configFile: false, envFile: false,
  server: { ...viteConfig.server, port: 5264, strictPort: false, hmr: false, proxy: {} } });
let browser;
try {
  await mkdir(screenshots, { recursive: true });
  await server.listen();
  const base = new URL(server.resolvedUrls.local[0]);
  browser = await chromium.launch(launch);
  const views = runs('--views') ? await checkViews(browser, base) : null;
  const flows = runs('--flows') ? await checkFlows(browser, base) : null;
  if (flows) console.log('Fixture Sign in, account creation, submit guard, keyboard and session expiry passed.');
  const network = runs('--flows') ? await checkNetwork(browser, base) : null;
  if (network) console.log('Fixture connection, background and submit failure recoveries passed.');
  const controls = phase !== 'before' && runs('--flows') ? await checkControls(browser, base) : null;
  if (controls) console.log(`Chrome controls and native autofill styling passed. Contrast: ${JSON.stringify(controls.colorRatios)}`);
  const notices = phase !== 'before' && runs('--flows') ? await checkSessionNotices(browser, base) : null;
  if (notices) console.log('Fixture anonymous, intentional sign-out race and unprompted session notices passed.');
  const zoom = phase !== 'before' && runs('--zoom') ? await checkZoom(base) : null;
  if (zoom) console.log('True Chrome 200% zoom and reduced motion passed.');
  const suffix = checks.size ? `-${[...checks].map(name => name.slice(2)).join('-')}` : '';
  await writeFile(join(screenshots, `auth-approved-${phase}-metrics${suffix}.json`), JSON.stringify({ phase, views, flows, network, controls, notices, zoom }, null, 2));
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}

