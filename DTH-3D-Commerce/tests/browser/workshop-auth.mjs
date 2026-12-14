/** Exercise Workshop on the active access route with an intercepted, in-memory Shop API. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import viteConfig from '../../frontend/vite.config.mjs';
import { buildNVXDemoCatalog } from '../../shared/nvx.mjs';

const require = createRequire(import.meta.url);
const playwrightPath = require.resolve(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
const { chromium } = require(playwrightPath);
const { PNG } = createRequire(playwrightPath)(process.env.DTH_PNGJS_MODULE || 'pngjs');
const assets = process.env.DTH_WORKSHOP_SCREENSHOTS;
const catalog = buildNVXDemoCatalog(require('../../shared/catalog.json'));
const fixtureUser = {
  id: 'workshop-fixture-user', email: 'workshop@example.test', role: 'customer',
  createdAt: '2026-01-01T00:00:00.000Z', garageVehicleIds: [], garageRevision: 0, savedVehicleId: null,
};
const fixturePassword = 'workshop-fixture-pass-123';
const csrf = 'workshop-fixture-csrf';
const desktop = { width: 1440, height: 900 };
const laptop = { width: 1280, height: 720 };
const mobile = { width: 390, height: 844 };
const launch = {
  executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
};
const contextOptions = { viewport: desktop, deviceScaleFactor: 1, serviceWorkers: 'block' };
const shell = page => page.locator('.workshop-shell');
const canvas = page => shell(page).locator('canvas');
const gradient = page => shell(page).locator('.dth-welcome-gradient');
const gradientCanvas = page => shell(page).locator('canvas[data-workshop-canvas]');
const readyGradient = page => shell(page).locator('[data-workshop-field-ready="true"]');
const form = page => shell(page).locator('form').filter({ has: page.getByLabel('Email', { exact: true }) });
const email = page => form(page).getByLabel('Email', { exact: true });
const password = page => form(page).getByLabel('Password', { exact: true });
const confirm = page => form(page).getByLabel('Confirm password', { exact: true });
const submit = page => form(page).locator('[type="submit"]');
const enter = page => shell(page).getByRole('button', { name: 'Enter workshop', exact: true });
const back = page => shell(page).getByRole('button', { name: 'Back to Welcome', exact: true });
const signInMode = page => shell(page).getByRole('button', { name: /^Sign in(?: mode)?$/i }).and(shell(page).locator('[aria-pressed]'));
const registerMode = page => shell(page).getByRole('button', { name: /^Create (?:a new )?account(?: mode)?$/i }).and(shell(page).locator('[aria-pressed]'));
const headingWords = page => [page.locator('.workshop-title .workshop-word--dth'), page.locator('.workshop-title .workshop-word--name')];
const wait = duration => new Promise(resolve => setTimeout(resolve, duration));

async function fixture(context, base, config = {}) {
  const state = { session: null, holdMe: null, holdSubmit: null, authFailure: false, apiOffline: false, writes: [], unexpected: [], glbs: [], pageErrors: [], ...config };
  await context.addInitScript(() => {
    const tracking = { complete: 0, maximumCanvases: 0, wheelListeners: 0, maximumWheelListeners: 0 };
    window.workshopFixture = tracking;
    const gradient = { draws: 0, created: 0, disposed: 0, maximumPrograms: 0, detachedDraws: 0,
      effectSetups: 0, effectCleanups: 0, maximumEffects: 0, canvasListeners: 0, liveTimers: 0, maximumTimers: 0 };
    window.workshopGradientFixture = gradient;
    const nativeInterval = window.setInterval;
    const nativeClear = window.clearInterval;
    const timers = new Set();
    window.setInterval = function (handler, delay, ...args) {
      const timer = nativeInterval.call(window, handler, delay, ...args);
      if (delay === 1000 / 30 && handler?.name === 'invalidate') {
        timers.add(timer);
        gradient.liveTimers += 1;
        gradient.maximumTimers = Math.max(gradient.maximumTimers, gradient.liveTimers);
      }
      return timer;
    };
    window.clearInterval = function (timer) {
      if (timers.delete(timer)) gradient.liveTimers -= 1;
      nativeClear.call(window, timer);
    };
    const programs = new WeakSet();
    for (const name of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
      const prototype = window[name]?.prototype;
      if (!prototype) continue;
      const { createProgram, deleteProgram } = prototype;
      const isGradient = gl => gl.canvas.hasAttribute('data-workshop-canvas');
      prototype.createProgram = function () {
        const program = createProgram.call(this);
        if (program && isGradient(this) && !programs.has(program)) {
          programs.add(program);
          gradient.created += 1;
          gradient.maximumPrograms = Math.max(gradient.maximumPrograms, gradient.created - gradient.disposed);
        }
        return program;
      };
      prototype.deleteProgram = function (program) {
        if (programs.delete(program)) gradient.disposed += 1;
        return deleteProgram.call(this, program);
      };
      for (const drawMethod of ['drawArrays', 'drawElements']) {
        const draw = prototype[drawMethod];
        prototype[drawMethod] = function (...args) {
          if (isGradient(this)) {
            gradient.draws += 1;
            if (!this.canvas.isConnected) gradient.detachedDraws += 1;
          }
          return draw.apply(this, args);
        };
      }
    }
    const nativeAdd = EventTarget.prototype.addEventListener;
    const nativeRemove = EventTarget.prototype.removeEventListener;
    const wheel = new WeakMap();
    const gradientEffects = new WeakSet();
    const canvasListeners = new WeakSet();
    EventTarget.prototype.addEventListener = function (type, handler, options) {
      if (type === 'pointermove' && this instanceof Element && this.classList.contains('workshop-shell') && !gradientEffects.has(handler)) {
        gradientEffects.add(handler);
        gradient.effectSetups += 1;
        gradient.maximumEffects = Math.max(gradient.maximumEffects, gradient.effectSetups - gradient.effectCleanups);
      }
      if (type === 'webglcontextlost' && this instanceof HTMLCanvasElement && this.hasAttribute('data-workshop-canvas') && !canvasListeners.has(handler)) {
        canvasListeners.add(handler);
        gradient.canvasListeners += 1;
      }
      if (type === 'wheel' && handler && this instanceof Element && this.classList.contains('workshop-shell')) {
        const handlers = wheel.get(this) ?? new Set();
        if (!handlers.has(handler)) {
          handlers.add(handler);
          wheel.set(this, handlers);
          tracking.wheelListeners += 1;
          tracking.maximumWheelListeners = Math.max(tracking.maximumWheelListeners, tracking.wheelListeners);
        }
      }
      return nativeAdd.call(this, type, handler, options);
    };
    EventTarget.prototype.removeEventListener = function (type, handler, options) {
      if (type === 'pointermove' && gradientEffects.delete(handler)) gradient.effectCleanups += 1;
      if (type === 'webglcontextlost' && canvasListeners.delete(handler)) gradient.canvasListeners -= 1;
      if (type === 'wheel' && wheel.get(this)?.delete(handler)) tracking.wheelListeners -= 1;
      return nativeRemove.call(this, type, handler, options);
    };
    let wasComplete = false;
    const observe = () => {
      const app = document.querySelector('[data-dth-app-shell]');
      const complete = app?.dataset.dthIntroState === 'complete';
      if (complete && !wasComplete) window.workshopFixture.complete += 1;
      wasComplete = complete;
      const canvases = document.querySelectorAll('.workshop-shell canvas').length;
      window.workshopFixture.maximumCanvases = Math.max(window.workshopFixture.maximumCanvases, canvases);
    };
    new MutationObserver(observe).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-dth-intro-state'] });
  });
  await context.route('**/*', async route => {
    const request = route.request();
    const { origin, pathname } = new URL(request.url());
    if (origin !== base.origin) {
      if (origin === 'https://fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' });
      return route.abort();
    }
    if (pathname.endsWith('.glb')) {
      state.glbs.push({ pathname, workshop: Boolean(await request.frame().locator('.workshop-shell').count()) });
      return route.abort();
    }
    if (!pathname.startsWith('/api/')) return route.continue();
    if (state.apiOffline) return route.abort('connectionrefused');

    const json = data => route.fulfill({ json: data });
    const fail = (status, message) => route.fulfill({ status, json: { message } });
    if (request.method() === 'GET') {
      switch (pathname) {
        case '/api/shop/auth/me':
          await state.holdMe?.promise;
          return state.authFailure ? fail(503, 'Fixture store connection unavailable.') : json({ user: state.session, csrf: state.session ? csrf : null });
        case '/api/shop/products': return json({ data: catalog.products });
        case '/api/shop/vehicles': return json({ data: catalog.vehicles });
        case '/api/shop/account/garage': return json({ user: state.session, garage: { vehicleIds: [], defaultVehicleId: null, revision: 0 } });
        case '/api/shop/account/builds': return json({ data: [] });
        case '/api/shop/account/orders': return json({ data: [], total: 0, pageSize: 10 });
        case '/api/shop/chat/events': return route.fulfill({ status: 204 });
        case '/api/shop/chat/conversations': return json({ data: [] });
        case '/api/shop/ai-assets/models': return json({ data: {} });
      }
    }
    if (request.method() === 'POST' && ['/api/shop/auth/login', '/api/shop/auth/register'].includes(pathname)) {
      const body = request.postDataJSON();
      const correct = body.email === fixtureUser.email && body.password === fixturePassword;
      state.writes.push({ pathname, fields: Object.keys(body).sort(), correct });
      if (state.authRequestOffline) return route.abort('connectionrefused');
      await state.holdSubmit?.promise;
      if (!correct) return fail(401, 'Invalid email or password.');
      state.session = fixtureUser;
      return json({ user: fixtureUser, csrf });
    }
    state.unexpected.push(`${request.method()} ${pathname}`);
    return fail(404, 'Unexpected API fixture request.');
  });
  return state;
}

function listen(page, state) {
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => state.pageErrors.push(error.message));
}

function assertFixture(state) {
  assert.deepEqual(state.pageErrors, []);
  assert.deepEqual(state.unexpected, []);
  assert.deepEqual(state.glbs.filter(entry => entry.workshop), [], 'The access flow must not fetch product GLBs.');
}

async function open(page, base, path = '/') {
  await page.goto(new URL(path, base).href, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-dth-intro-state="complete"]').waitFor({ state: 'attached' });
}

const visiblePhase = (page, phase) => page.locator(`.workshop-shell[data-phase="${phase}"]`).waitFor();
const gradientStats = page => page.evaluate(() => window.workshopGradientFixture);
const gradientUniforms = page => gradientCanvas(page).evaluate(node => {
  const gl = node.getContext('webgl2') || node.getContext('webgl');
  const program = gl.getParameter(gl.CURRENT_PROGRAM);
  const value = name => gl.getUniform(program, gl.getUniformLocation(program, name));
  const flow = gl.getUniformLocation(program, 'uWelcomePointerFlow');
  return { time: value('uWelcomeTime'), paused: value('uWelcomePaused'), authTime: value('uTime'),
    amount: value('uPointerStrength'), pointer: Array.from(value('uPointer')),
    flow: flow === null ? null : Array.from(gl.getUniform(program, flow)) };
});
const activeMode = (page, mode) => page.waitForFunction(expected => {
  const confirmation = document.querySelector('.workshop-shell [name="confirmPassword"]');
  return Boolean(confirmation) === (expected === 'register');
}, mode);

async function settleFonts(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('.workshop-shell img')]
      .filter(image => image.getClientRects().length)
      .map(image => image.decode()));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

async function screenshot(page, name, options = {}) {
  if (!assets) return;
  await page.screenshot({ path: join(assets, `${name}.png`), ...options });
}

function pixelsBetween(before, after) {
  assert.deepEqual([before.width, before.height], [after.width, after.height]);
  let total = 0;
  let changed = 0;
  for (let index = 0; index < after.data.length; index += 4) {
    const delta = Math.abs(after.data[index] - before.data[index])
      + Math.abs(after.data[index + 1] - before.data[index + 1])
      + Math.abs(after.data[index + 2] - before.data[index + 2]);
    total += delta;
    if (delta >= 8) changed += 1;
  }
  const size = after.width * after.height;
  return { mean: Number((total / size / 3).toFixed(3)), changed: Number((changed / size).toFixed(3)) };
}

function blueField(frame) {
  let colored = 0, blue = 0;
  for (let pixel = 0; pixel < frame.data.length; pixel += 4) {
    const [red, green, cobalt] = frame.data.subarray(pixel, pixel + 3);
    if (Math.max(red, green, cobalt) < 24 || Math.max(red, green, cobalt) - Math.min(red, green, cobalt) < 12) continue;
    colored += 1;
    if (cobalt > red + 8 && cobalt > green + 6) blue += 1;
  }
  const coloredShare = colored / (frame.width * frame.height);
  const blueShare = blue / Math.max(1, colored);
  assert.ok(coloredShare > .04 && blueShare > .88,
    `The Welcome field must show navy, cobalt and Hyper Blue: ${JSON.stringify({ coloredShare, blueShare })}`);
  return { coloredShare: Number(coloredShare.toFixed(3)), blueShare: Number(blueShare.toFixed(3)) };
}

async function fieldFrame(page) {
  const { width, height } = page.viewportSize();
  const clip = { x: Math.round(width * .17), y: Math.round(height * .21), width: Math.round(width * .66), height: Math.round(height * .29) };
  return PNG.sync.read(await page.screenshot({ clip, scale: 'css' }));
}

async function measureField(page) {
  await readyGradient(page).waitFor();
  assert.equal(await canvas(page).count(), 1);
  const dimensions = await gradientCanvas(page).evaluate(node => ({
    buffer: [node.width, node.height], css: [node.clientWidth, node.clientHeight], pointerEvents: getComputedStyle(node).pointerEvents,
    activeWebGL: Boolean(node.getContext('webgl2') || node.getContext('webgl')),
  }));
  assert.ok(dimensions.activeWebGL, 'A real WebGL shader canvas must be available in the normal desktop test.');
  assert.equal(dimensions.pointerEvents, 'none');
  assert.ok(dimensions.buffer.every((dimension, axis) => dimension > 0 && dimension <= dimensions.css[axis] * 1.5));
  const readUniforms = () => gradientUniforms(page);
  await page.mouse.move(-12, -12);
  const firstUniforms = await readUniforms();
  const first = await fieldFrame(page);
  const blue = blueField(first);
  await screenshot(page, 'welcome-idle-start-1440');
  const idleStart = performance.now();
  await wait(10_300);
  const second = await fieldFrame(page);
  const idleMilliseconds = Math.round(performance.now() - idleStart);
  await screenshot(page, 'welcome-idle-10s-1440');
  const idle = pixelsBetween(first, second);
  assert.ok(idle.mean > .25 && idle.changed > .03, `No visible idle movement: ${JSON.stringify(idle)}`);
  const idleUniforms = await readUniforms();
  assert.ok(idleUniforms.time > firstUniforms.time && idleUniforms.amount < .02);
  await wait(850);
  const idleContinued = pixelsBetween(second, await fieldFrame(page));
  assert.ok(idleContinued.changed > .01, `The field must still move after 10 seconds: ${JSON.stringify(idleContinued)}`);

  await page.mouse.move(720, 480);
  const responding = await readUniforms();
  for (let step = 0; step < 8; step++) {
    await page.mouse.move(650 - step * 32, 400 - step * 13, { steps: 4 });
    await wait(45);
  }
  await wait(80);
  const hovered = await fieldFrame(page);
  const hoverUniforms = await readUniforms();
  assert.ok(hoverUniforms.time > idleUniforms.time && hoverUniforms.amount > .08, 'Pointer interaction must affect the field while idle time keeps advancing.');
  assert.ok(hoverUniforms.pointer[0] < .46, 'The pointer must ease toward its current position.');
  const pointer = pixelsBetween(second, hovered);
  // The pointer stays inside the scene. Its influence must settle without a pointerleave event.
  await wait(3000);
  const released = await fieldFrame(page);
  const stoppedUniforms = await readUniforms();
  assert.ok(stoppedUniforms.time > hoverUniforms.time && stoppedUniforms.amount > .5,
    'The supplied kit keeps its soft local curl active while the pointer stays inside Welcome.');
  assert.ok(hoverUniforms.flow && Math.hypot(...hoverUniforms.flow) > .001,
    'Pointer travel must produce the kit flow deformation.');
  assert.ok(stoppedUniforms.flow && Math.hypot(...stoppedUniforms.flow) < .003
    && Math.hypot(...stoppedUniforms.flow) < Math.hypot(...hoverUniforms.flow) * .1,
  'The directional flow must settle with the pointer stopped inside Welcome.');
  const leave = pixelsBetween(hovered, released);
  assert.ok(pointer.changed > .03 && leave.changed > .03, `Pointer movement and release must change the field: ${JSON.stringify({ pointer, leave })}`);
  await page.mouse.move(-12, -12);
  await wait(800);
  const leaveUniforms = await readUniforms();
  assert.ok(leaveUniforms.amount < .08 && leaveUniforms.time > stoppedUniforms.time,
    'Leaving Welcome must ease out the remaining pointer influence while autonomous motion continues.');
  // Headless Chrome keeps the page active. Drive the same visibility signal as a tab switch.
  const visibility = hidden => page.evaluate(value => {
    if (value) Object.defineProperty(document, 'hidden', { value, configurable: true });
    else delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
  await visibility(true);
  try {
    await wait(150);
    assert.equal((await gradientStats(page)).liveTimers, 0, 'The Workshop demand timer must stop while the tab is hidden.');
    const paused = await readUniforms();
    await wait(380);
    assert.equal((await readUniforms()).time, paused.time, 'The field must pause while hidden.');
  } finally { await visibility(false); }
  await wait(180);
  assert.ok((await readUniforms()).time > leaveUniforms.time, 'The field must resume when visible.');
  await visiblePhase(page, 'welcome');
  return { ...dimensions, blue, idleMilliseconds, idle, idleContinued, pointer, leave, pointerStoppedInside: true, visibilityPaused: true,
    uniforms: { first: firstUniforms, idle: idleUniforms, responding, hovered: hoverUniforms, stoppedInside: stoppedUniforms, released: leaveUniforms } };
}

async function layout(page, { welcome = false, narrow = false } = {}) {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1), 'Horizontal overflow in Workshop.');
  if (welcome) {
    const [dth, workshop] = headingWords(page);
    const title = await Promise.all([dth.innerText(), workshop.innerText()]);
    assert.deepEqual(title.map(word => word.toUpperCase()), ['DTH', 'WORKSHOP']);
    const [a, b] = await Promise.all([dth.boundingBox(), workshop.boundingBox()]);
    const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    const fits = rect => rect.x >= -1 && rect.y >= -1 && rect.x + rect.width <= viewport.width + 1 && rect.y + rect.height <= viewport.height + 1;
    assert.ok(fits(a) && fits(b), `Idle title must fit ${JSON.stringify({ viewport, dth: a, workshop: b })}`);
    if (viewport.width >= 1000) {
      assert.ok(a.y > viewport.height / 2 && b.y > viewport.height / 2, 'The desktop Welcome title must sit in the lower half.');
      assert.ok(a.width >= viewport.width * .22 && b.width >= viewport.width * .42 && b.x > a.x + a.width, 'Large title words must fill opposite sides without overlapping.');
    }
    const fonts = await Promise.all([dth, workshop].map(word => word.evaluate(node => {
      const style = getComputedStyle(node);
      return { family: style.fontFamily, style: style.fontStyle, size: parseFloat(style.fontSize) };
    })));
    assert.notEqual(fonts[0].family, fonts[1].family);
    assert.equal(fonts[0].style, 'normal');
    assert.equal(fonts[1].style, 'italic');
    assert.notEqual(fonts[0].size, fonts[1].size);
    return { dth: a, workshop: b, fonts };
  }
  assert.equal(await form(page).count(), 1);
  assert.equal(await page.getByRole('button', { name: /^(Support|Inbox)$/i }).count(), 0);
  const visual = shell(page).locator('.workshop-visual');
  const isRegister = (await visual.getAttribute('data-mode')) === 'register';
  const visualImage = visual.locator(`.workshop-visual-plane--${isRegister ? 'part' : 'ride'} img`);
  const artwork = await visualImage.evaluate(async node => {
    await node.decode();
    const image = node.getBoundingClientRect();
    const frame = node.closest('figure').getBoundingClientRect();
    return {
      path: new URL(node.currentSrc).pathname,
      cropFree: image.top >= frame.top - 1 && image.bottom <= frame.bottom + 1,
      fit: getComputedStyle(node).objectFit,
      naturalWidth: node.naturalWidth,
    };
  });
  assert.ok(artwork.naturalWidth > 0, 'Auth must display the actual decoded project asset.');
  if (isRegister) {
    assert.equal(artwork.path, '/previews/spatial25-stills/ohlins-ttx-0262d0bd.png');
    assert.ok(artwork.cropFree && artwork.fit === 'contain', 'The Ohlins poster must fit entirely inside its frame.');
  } else assert.match(artwork.path, /^\/discovery174\/afterhours-(640|1280)\.webp$/);
  const [upper, lower] = await Promise.all([signInMode(page).boundingBox(), registerMode(page).boundingBox()]);
  assert.ok(upper && lower && upper.y < lower.y, 'The mode controls must read as a vertical list.');
  if (!narrow) assert.ok(upper.x >= page.viewportSize().width * .45, 'Desktop mode controls belong on the right.');
  for (const control of [email(page), password(page), submit(page)]) {
    await control.scrollIntoViewIfNeeded();
    assert.ok(await control.evaluate(node => {
      const rect = node.getBoundingClientRect();
      return rect.height >= 44 && rect.width >= 44 && node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    }), 'The form control must be large enough and free of visual overlaps.');
  }
  const ids = await form(page).locator('input').evaluateAll(inputs => inputs.map(node => node.id));
  assert.ok(ids.every(Boolean));
  assert.equal(ids.length, new Set(ids).size);
}

async function backdropCoverage(page) {
  const coverage = await shell(page).evaluate(node => {
    const layers = ['.workshop-welcome', '.workshop-backdrop', 'canvas[data-workshop-canvas]'].map(selector => {
      const { left, top, right, bottom } = node.querySelector(selector).getBoundingClientRect();
      return { selector, left, top, right, bottom };
    });
    return { layers, width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, scrollY };
  });
  assert.equal(coverage.scrollY, 0, 'Welcome uses the local gesture, independent of document scroll.');
  assert.ok(coverage.scrollWidth <= coverage.width + 1, 'Splitting lettering must not introduce page overflow.');
  for (const layer of coverage.layers) {
    assert.ok(Math.abs(layer.left) <= 1 && Math.abs(layer.top) <= 1 && Math.abs(layer.right - coverage.width) <= 2
      && Math.abs(layer.bottom - coverage.height) <= 2, `Backdrop must cover the viewport during the intro: ${JSON.stringify(layer)}`);
  }
  return coverage;
}

async function backdropRowJump(page) {
  const { width, height } = page.viewportSize();
  // Sample the clear region above the raised title, crossing the old Auth photo edge.
  const frame = PNG.sync.read(await page.screenshot({ clip: {
    x: Math.round(width * .08), y: Math.round(height * .1), width: Math.round(width * .35), height: Math.round(height * .23),
  }, scale: 'css' }));
  const rowBytes = frame.width * 4;
  let maximum = 0;
  for (let position = rowBytes; position < frame.data.length; position += rowBytes) {
    let jump = 0;
    for (let pixel = position; pixel < position + rowBytes; pixel += 4) {
      for (let channel = 0; channel < 3; channel++) jump += Math.abs(frame.data[pixel + channel] - frame.data[pixel + channel - rowBytes]);
    }
    maximum = Math.max(maximum, jump / (frame.width * 3));
  }
  return Number(maximum.toFixed(3));
}

async function verifyGesture(page) {
  const [dth, workshop] = headingWords(page);
  const readWords = () => Promise.all([dth.boundingBox(), workshop.boundingBox()]);
  const xMid = rect => rect.x + rect.width / 2;
  const yMid = rects => (Math.min(...rects.map(rect => rect.y)) + Math.max(...rects.map(rect => rect.y + rect.height))) / 2;
  const auth = shell(page).locator('.workshop-auth');
  const authOpacity = () => auth.evaluate(node => Number(getComputedStyle(node).opacity));
  const pulse = async delta => {
    await page.mouse.wheel(0, delta);
    await wait(365);
    await visiblePhase(page, 'welcome');
  };
  const assertCentered = rects => assert.ok(Math.abs(yMid(rects) - page.viewportSize().height / 2) < 45,
    `Title group should be centered around the middle of the viewport: ${JSON.stringify(rects)}`);
  const start = await readWords();
  await backdropCoverage(page);
  await page.mouse.move(260, 340);
  const ignored = await shell(page).evaluate(node => [
    node.dispatchEvent(new WheelEvent('wheel', { deltaY: 190, bubbles: true, cancelable: true })),
    node.dispatchEvent(new WheelEvent('wheel', { deltaY: -190, ctrlKey: true, bubbles: true, cancelable: true })),
  ]);
  assert.deepEqual(ignored, [true, true], 'Wheel down at rest and browser zoom must stay native.');

  await pulse(-74); // About 19% of the 380 px gesture.
  const rising = await readWords();
  rising.forEach((rect, i) => {
    assert.ok(start[i].y - rect.y > 40, 'Both words must rise during the first part of the gesture.');
    assert.ok(Math.abs(xMid(rect) - xMid(start[i])) < 3, 'Horizontal separation waits until after the rise.');
  });
  assert.ok(Math.abs((start[0].y - rising[0].y) - (start[1].y - rising[1].y)) < 3);
  assert.ok(await authOpacity() < .01);
  const driftBefore = await gradientUniforms(page);
  await wait(150);
  const held = await readWords();
  assert.ok(held.every((rect, i) => Math.abs(rect.y - rising[i].y) < 1),
    'The letter positions must settle when wheel input stops.');
  assert.ok((await gradientUniforms(page)).time > driftBefore.time, 'The backdrop still drifts while the letters are held.');
  await screenshot(page, 'welcome-rising-1440');

  await pulse(-59); // Total 133 px, or 35%.
  const centered = await readWords();
  assertCentered(centered);
  assert.ok(centered.every((rect, i) => Math.abs(xMid(rect) - xMid(start[i])) < 3));
  await screenshot(page, 'welcome-centered-1440');

  await page.setViewportSize({ width: 1366, height: 768 });
  await settleFonts(page);
  await wait(250);
  const resized = await readWords();
  assertCentered(resized);
  await backdropCoverage(page);
  await page.setViewportSize(desktop);
  await settleFonts(page);
  await wait(250);

  await pulse(-100);
  const separated = await readWords();
  assertCentered(separated);
  assert.ok(xMid(centered[0]) - xMid(separated[0]) > 30 && xMid(separated[1]) - xMid(centered[1]) > 30,
    'Past the center beat, DTH and WORKSHOP must move toward opposite edges.');
  assert.ok(await authOpacity() < .01, 'The underlying Auth photo must stay hidden through the split.');
  const rowJump = await backdropRowJump(page);
  assert.ok(rowJump < 5, `The gradient must remain continuous across the old horizontal edge, jump ${rowJump}.`);
  await backdropCoverage(page);
  await screenshot(page, 'welcome-separating-1440');

  await pulse(-112);
  const handoff = await authOpacity();
  assert.ok(handoff > .12 && handoff < .99, `The Auth scene should fade in late, received opacity ${handoff}.`);
  await backdropCoverage(page);
  await screenshot(page, 'welcome-handoff-1440');

  await pulse(175);
  await pulse(65);
  const reversed = await readWords();
  assert.ok(Math.abs(xMid(reversed[0]) - xMid(start[0])) < 3 && Math.abs(xMid(reversed[1]) - xMid(start[1])) < 3);
  assert.ok(yMid(reversed) > yMid(centered), 'Wheel reversal must retract the split and lower the words.');
  await pulse(175);
  const restored = await readWords();
  assert.ok(restored.every((rect, i) => Math.abs(rect.x - start[i].x) < 3 && Math.abs(rect.y - start[i].y) < 3));

  await page.mouse.wheel(0, -160);
  await dth.evaluate((node, startY) => new Promise(resolve => {
    const startTime = performance.now();
    const poll = () => node.getBoundingClientRect().y < startY - 30 || performance.now() - startTime > 400
      ? resolve() : requestAnimationFrame(poll);
    requestAnimationFrame(poll);
  }), start[0].y);
  const midBurst = await readWords();
  assert.ok(yMid(midBurst) < yMid(start) - 35, 'The reverse burst must arrive after visible movement starts.');
  // Deliver a simulated high-speed trackpad burst and reversal in one browser task.
  await shell(page).evaluate(node => {
    [-180, -180, -100, 180, 170].forEach(deltaY => node.dispatchEvent(new WheelEvent('wheel', {
      deltaY, bubbles: true, cancelable: true,
    })));
  });
  await wait(365);
  await visiblePhase(page, 'welcome');
  const fastReversed = await readWords();
  assert.ok(fastReversed.every((rect, i) => Math.abs(xMid(rect) - xMid(start[i])) < 3 && Math.abs(rect.y - start[i].y) < 3));
  assert.ok(await authOpacity() < .01, 'Inertia must not commit a handoff that was reversed before render completion.');

  for (let count = 0; count < 3; count++) await page.mouse.wheel(0, -155);
  await visiblePhase(page, 'auth');
  await email(page).waitFor();
  await activeMode(page, 'login');
  await wait(650);
  await page.mouse.wheel(0, -420);
  await wait(500);
  await visiblePhase(page, 'auth');
  await activeMode(page, 'login');
  return { start, rising, centered, resized, separated, handoff, rowJump, reversed, restored, fastReversed };
}

async function verifyInactiveGradient(page) {
  await visiblePhase(page, 'auth');
  await readyGradient(page).waitFor();
  await page.waitForFunction(() => {
    const gl = document.querySelector('canvas[data-workshop-canvas]')?.getContext('webgl2');
    const program = gl?.getParameter(gl.CURRENT_PROGRAM);
    return program && gl.getUniform(program, gl.getUniformLocation(program, 'uWelcomePaused')) === true;
  });
  const before = await gradientUniforms(page);
  await page.mouse.move(270, 320);
  await wait(320);
  const after = await gradientUniforms(page);
  assert.equal(after.time, before.time, 'Welcome shader time must pause while Auth is visible, even on pointer input.');
  assert.ok(after.authTime > before.authTime, 'Auth keeps its existing motion.');
}

const waitForWelcomeRest = page => page.waitForFunction(() => {
  const title = document.querySelector('.workshop-title');
  if (!title) return false;
  return [title, ...title.querySelectorAll('.workshop-word--dth, .workshop-word--name')].every(node => {
    const transform = getComputedStyle(node).transform;
    return transform === 'none' || new DOMMatrixReadOnly(transform).isIdentity;
  });
});

async function mainView(browser, base) {
  const context = await browser.newContext(contextOptions);
  try {
    const state = await fixture(context, base, { holdMe: Promise.withResolvers() });
    const page = await context.newPage();
    listen(page, state);
    await page.goto(base.href, { waitUntil: 'domcontentloaded' });
    try {
      const covered = page.locator('[data-dth-intro-state]:not([data-dth-intro-state="complete"])');
      await covered.waitFor({ state: 'attached' });
      assert.ok(await covered.evaluate(node => node.inert), 'The Loader must keep underlying Welcome controls inert during its cover.');
    } finally { state.holdMe.resolve(); }
    await page.locator('[data-dth-intro-state="complete"]').waitFor({ state: 'attached' });
    await visiblePhase(page, 'welcome');
    await enter(page).waitFor();
    await settleFonts(page);
    const typography = await layout(page, { welcome: true });
    const field = await measureField(page);
    const initialGradient = await gradientStats(page);
    assert.ok(initialGradient.effectSetups >= 2, 'React development StrictMode must exercise the gradient effect twice.');
    assert.equal(initialGradient.effectSetups - initialGradient.effectCleanups, 1, 'StrictMode replay must clean up the first gradient effect.');
    assert.equal(initialGradient.maximumEffects, 1);
    assert.equal(initialGradient.maximumPrograms, 1);
    assert.equal(initialGradient.canvasListeners, 1);
    assert.equal(initialGradient.liveTimers, 1);
    assert.equal(initialGradient.maximumTimers, 1);
    await gradientCanvas(page).evaluate(node => {
      window.initialWorkshopCanvas = node;
      window.initialWorkshopGl = node.getContext('webgl2');
    });
    await screenshot(page, 'welcome-1440');
    const transition = await verifyGesture(page);
    await verifyInactiveGradient(page);
    await layout(page);
    await screenshot(page, 'sign-in-1440');

    await page.mouse.move(260, 330, { steps: 8 });
    await page.mouse.move(280, 575, { steps: 8 });
    await activeMode(page, 'login');
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, 300);
    await page.keyboard.up('Control');
    await wait(280);
    await activeMode(page, 'login');
    await email(page).focus();
    await page.mouse.wheel(0, 300);
    await wait(300);
    await activeMode(page, 'login');
    assert.ok(await email(page).evaluate(node => node === document.activeElement));
    await email(page).blur();
    await wait(380);
    // Dispatch the two parts of one burst together so a slow software renderer
    // cannot insert a false quiet period between Playwright commands.
    await shell(page).evaluate(node => {
      const target = node.querySelector('.workshop-visual') ?? node;
      [320, -320].forEach(deltaY => target.dispatchEvent(new WheelEvent('wheel', {
        deltaY, bubbles: true, cancelable: true,
      })));
    });
    await activeMode(page, 'register');
    await wait(700);
    await layout(page);
    await screenshot(page, 'register-1440');
    await page.mouse.wheel(0, -320);
    await activeMode(page, 'login');
    await wait(650);
    await shell(page).getByRole('button', { name: 'Access help', exact: true }).click();
    await shell(page).getByRole('dialog').waitFor();
    await page.mouse.move(260, 330);
    await page.mouse.wheel(0, 320);
    await wait(300);
    await activeMode(page, 'login');
    await page.keyboard.press('Escape');
    await shell(page).getByRole('dialog').waitFor({ state: 'hidden' });
    await email(page).fill(fixtureUser.email);
    await email(page).blur();
    await page.mouse.move(260, 330);
    await wait(360);
    await page.mouse.wheel(0, 400);
    await activeMode(page, 'register');
    assert.equal(await email(page).inputValue(), fixtureUser.email);
    await signInMode(page).focus();
    await page.keyboard.press('Enter');
    await activeMode(page, 'login');
    await password(page).fill(fixturePassword);
    await password(page).blur();
    await page.mouse.move(260, 330);
    await wait(360);
    await page.mouse.wheel(0, 400);
    await wait(350);
    await activeMode(page, 'login');
    assert.equal(await password(page).inputValue(), fixturePassword);
    await registerMode(page).focus();
    await page.keyboard.press('Enter');
    await activeMode(page, 'register');
    assert.equal(await email(page).inputValue(), fixtureUser.email);
    await password(page).fill(fixturePassword);
    await confirm(page).fill('different-fixture-password');
    await submit(page).click();
    await form(page).getByRole('alert').filter({ hasText: /passwords do not match/i }).waitFor();
    assert.equal(state.writes.length, 0);
    await signInMode(page).click();
    await activeMode(page, 'login');
    assert.equal(await password(page).inputValue(), '');
    assert.equal(await email(page).inputValue(), fixtureUser.email);
    await back(page).click();
    await visiblePhase(page, 'welcome');
    await waitForWelcomeRest(page);
    assert.ok(await enter(page).evaluate(node => node === document.activeElement));
    await enter(page).click();
    await visiblePhase(page, 'auth');
    await activeMode(page, 'login');
    await verifyInactiveGradient(page);
    for (let pass = 0; pass < 2; pass += 1) {
      await back(page).click();
      await visiblePhase(page, 'welcome');
      await readyGradient(page).waitFor();
      assert.ok(await gradientCanvas(page).evaluate(node => node === window.initialWorkshopCanvas), 'The same canvas must survive back to Welcome.');
      const before = await gradientUniforms(page);
      await wait(220);
      assert.ok((await gradientUniforms(page)).time > before.time, 'Welcome resumes its time after return.');
      await waitForWelcomeRest(page);
      await enter(page).click();
      await verifyInactiveGradient(page);
    }
    const observers = await page.evaluate(() => window.workshopFixture);
    assert.equal(observers.complete, 1);
    assert.equal(observers.wheelListeners, 1);
    assert.equal(observers.maximumWheelListeners, 1);
    assert.equal(observers.maximumCanvases, 1);
    assert.equal((await gradientStats(page)).created, initialGradient.created, 'Round trips must not allocate new gradient programs.');
    await credentials(page);
    await submit(page).click();
    await shell(page).waitFor({ state: 'detached' });
    try {
      await page.waitForFunction(() => {
        const tracking = window.workshopGradientFixture;
        return tracking.effectSetups === tracking.effectCleanups && tracking.liveTimers === 0 && tracking.canvasListeners === 0 && window.workshopFixture.wheelListeners === 0 &&
          (tracking.disposed === tracking.created || window.initialWorkshopGl.isContextLost());
      }, null, { timeout: 5000 });
    } catch (error) {
      const evidence = await page.evaluate(() => ({ ...window.workshopGradientFixture, wheelListeners: window.workshopFixture.wheelListeners,
        contextLost: window.initialWorkshopGl.isContextLost() }));
      throw new Error(`Workshop cleanup incomplete: ${JSON.stringify(evidence)}`, { cause: error });
    }
    const afterUnmount = await gradientStats(page);
    await wait(340);
    assert.deepEqual(await gradientStats(page), afterUnmount, 'A route unmount must fully stop the Welcome renderer.');
    assert.equal(afterUnmount.maximumPrograms, 1);
    assert.equal(afterUnmount.detachedDraws, 0);
    assertFixture(state);
    const contextLost = await page.evaluate(() => window.initialWorkshopGl.isContextLost());
    return { typography, field, transition, observers, gradientLifecycle: { initial: initialGradient, unmounted: afterUnmount, contextLost, roundTrips: 3 }, scopedWheelGuards: true, keyboardMode: true, welcomeRoundTrip: true };
  } finally { await context.close(); }
}

async function sizeView(browser, base, viewport) {
  const isMobile = viewport.width === mobile.width;
  const context = await browser.newContext({ ...contextOptions, viewport, isMobile, hasTouch: isMobile });
  try {
    const state = await fixture(context, base);
    const page = await context.newPage();
    listen(page, state);
    await open(page, base);
    await visiblePhase(page, 'welcome');
    await settleFonts(page);
    const typography = await layout(page, { welcome: true });
    await readyGradient(page).waitFor();
    assert.equal(await gradientCanvas(page).count(), 1);
    const blue = blueField(await fieldFrame(page));
    const coverage = await backdropCoverage(page);
    await screenshot(page, `welcome-${viewport.width}`);
    if (isMobile) await enter(page).tap();
    else {
      await enter(page).focus();
      await page.keyboard.press('Enter');
    }
    await visiblePhase(page, 'auth');
    await email(page).waitFor();
    await activeMode(page, 'login');
    await signInMode(page).evaluate(node => {
      if (window.matchMedia('(pointer: fine)').matches && node !== document.activeElement) throw new Error('Enter must focus the selected mode.');
    });
    await layout(page, { narrow: isMobile });
    await wait(500);
    await screenshot(page, `sign-in-${viewport.width}`, { fullPage: isMobile });
    if (isMobile) await registerMode(page).tap();
    else await registerMode(page).click();
    await activeMode(page, 'register');
    await wait(500);
    if (!isMobile) {
      await page.mouse.move(viewport.width * .81, viewport.height * .83);
      await page.mouse.wheel(0, -320);
      await wait(330);
      await activeMode(page, 'register');
    }
    await layout(page, { narrow: isMobile });
    await screenshot(page, `register-${viewport.width}`, { fullPage: isMobile });
    if (isMobile) {
      await email(page).tap();
      await email(page).fill(fixtureUser.email);
      // Simulate the shorter visible area while the software keyboard is open.
      await page.setViewportSize({ ...viewport, height: 465 });
      await confirm(page).scrollIntoViewIfNeeded();
      assert.ok(await confirm(page).isVisible());
      await submit(page).scrollIntoViewIfNeeded();
      assert.ok(await submit(page).isVisible());
      assert.ok(await submit(page).evaluate(node => node.getBoundingClientRect().bottom <= innerHeight + 1));
    } else {
      await page.mouse.move(viewport.width * .20, viewport.height * .40);
      await wait(380);
      await page.mouse.wheel(0, -320);
      await activeMode(page, 'login');
      await wait(400);
      await page.mouse.wheel(0, 320);
      await activeMode(page, 'register');
      await page.setViewportSize({ ...viewport, height: 520 });
      await page.evaluate(() => window.scrollTo(0, 0));
      const bounds = await email(page).boundingBox();
      await page.mouse.move(bounds.x + bounds.width / 2, Math.min(510, bounds.y + bounds.height / 2));
      await page.mouse.wheel(0, 350);
      await page.waitForFunction(() => scrollY > 5);
      await activeMode(page, 'register');
    }
    assert.ok(await canvas(page).count() <= 1);
    assertFixture(state);
    return { viewport, typography, blue, coverage, canvasCount: await canvas(page).count(), formReachable: true };
  } finally { await context.close(); }
}

async function credentials(page, value = fixturePassword) {
  await email(page).fill(fixtureUser.email);
  await password(page).fill(value);
}

async function checkForms(browser, base) {
  const cases = [
    { openAt: '/login?return=%2Fproducts%2Fapex-suspension', target: '/products/apex-suspension', mode: 'login' },
    { openAt: '/login?return=%2Fshop%3Fmode%3Dbuild', target: '/shop?mode=build', mode: 'register' },
    { openAt: '/login?return=%2Fcheckout', target: '/checkout', mode: 'login' },
  ];
  const results = [];
  for (const current of cases) {
    const context = await browser.newContext({ ...contextOptions, reducedMotion: 'reduce' });
    try {
      const state = await fixture(context, base);
      const page = await context.newPage();
      listen(page, state);
      await open(page, base, current.openAt);
      await visiblePhase(page, 'auth');
      await email(page).waitFor();
      assert.equal(await enter(page).count(), 0, 'Deep links must skip Welcome for a guest.');
      if (current.mode === 'register') {
        await registerMode(page).click();
        await confirm(page).waitFor();
      } else {
        await credentials(page, 'bad-workshop-fixture-password');
        await form(page).getByRole('button', { name: 'Show password', exact: true }).click();
        assert.equal(await password(page).getAttribute('type'), 'text');
        await form(page).getByRole('button', { name: 'Hide password', exact: true }).click();
        assert.equal(await password(page).getAttribute('type'), 'password');
        await submit(page).click();
        const alert = form(page).getByRole('alert').filter({ hasText: 'Invalid email or password.' });
        await alert.waitFor();
        assert.ok(await alert.evaluate(node => document.activeElement === node));
        assert.equal(await email(page).inputValue(), fixtureUser.email);
      }
      await credentials(page);
      if (current.mode === 'register') await confirm(page).fill(fixturePassword);
      state.holdSubmit = Promise.withResolvers();
      try {
        await submit(page).click();
        await page.waitForFunction(() => document.querySelector('.workshop-shell form[aria-busy="true"]'));
        assert.ok(await submit(page).isDisabled());
        await page.mouse.move(300, 320);
        await page.mouse.wheel(0, current.mode === 'register' ? -300 : 300);
        await page.keyboard.press('Enter');
        await activeMode(page, current.mode);
        assert.equal(new URL(page.url()).pathname, '/login');
      } finally { state.holdSubmit.resolve(); }
      await page.waitForURL(url => url.pathname + url.search === current.target);
      await shell(page).waitFor({ state: 'detached' });
      await page.waitForFunction(() => window.workshopFixture.wheelListeners === 0);
      assert.deepEqual(state.writes.at(-1), { pathname: `/api/shop/auth/${current.mode}`, fields: ['email', 'password'], correct: true });
      assert.equal(state.writes.length, current.mode === 'register' ? 1 : 2);
      assertFixture(state);
      results.push(current);
    } finally { await context.close(); }
  }
  const context = await browser.newContext({ ...contextOptions, reducedMotion: 'reduce' });
  try {
    const state = await fixture(context, base, { session: fixtureUser });
    const page = await context.newPage();
    listen(page, state);
    await open(page, base, '/login?return=%2Fshop%3Fmode%3Dbuild');
    await page.waitForURL(url => url.pathname + url.search === '/shop?mode=build');
    assert.equal(await shell(page).count(), 0);
    assert.equal(await page.evaluate(() => window.workshopFixture.wheelListeners), 0);
    assert.deepEqual(state.writes, []);
    assertFixture(state);
    results.push({ existingSession: true, target: '/shop?mode=build' });
  } finally { await context.close(); }
  return results;
}

async function checkValidation(browser, base) {
  const results = [];
  for (const viewport of [laptop, mobile]) {
    const narrow = viewport.width === mobile.width;
    const context = await browser.newContext({ ...contextOptions, viewport, isMobile: narrow, hasTouch: narrow, reducedMotion: 'reduce' });
    try {
      const state = await fixture(context, base);
      const page = await context.newPage();
      listen(page, state);
      await open(page, base, '/login?return=%2Fshop%3Fmode%3Dbuild');
      await visiblePhase(page, 'auth');
      await submit(page).click();
      await page.waitForFunction(() => document.querySelector('.workshop-form [name="email"]')?.getAttribute('aria-invalid') === 'true');
      assert.ok(await email(page).evaluate(node => document.activeElement === node));
      const emailDescription = await email(page).getAttribute('aria-describedby');
      assert.equal(await page.locator(`[id="${emailDescription}"]`).textContent(), 'Enter a valid email.');
      await email(page).fill('invalid-address');
      assert.equal(await email(page).getAttribute('aria-invalid'), null, 'Editing the email must clear its stale error.');
      await submit(page).click();
      assert.equal(await email(page).getAttribute('aria-invalid'), 'true');
      await email(page).fill(fixtureUser.email);
      await password(page).fill('short');
      await submit(page).click();
      await page.waitForFunction(() => document.querySelector('.workshop-form [name="password"]')?.getAttribute('aria-invalid') === 'true');
      assert.ok(await password(page).evaluate(node => document.activeElement === node));
      assert.equal(state.writes.length, 0, 'Invalid fields must not submit an auth request.');
      await screenshot(page, `validation-password-${viewport.width}`, { fullPage: narrow });

      await registerMode(page).click();
      await activeMode(page, 'register');
      assert.equal(await email(page).inputValue(), fixtureUser.email);
      assert.equal(await password(page).inputValue(), '');
      await password(page).fill(fixturePassword);
      await confirm(page).fill('different-workshop-password');
      await submit(page).click();
      const mismatch = form(page).getByRole('alert').filter({ hasText: 'Your passwords do not match.' });
      await mismatch.waitFor();
      assert.ok(await confirm(page).evaluate(node => document.activeElement === node));
      assert.equal(await confirm(page).getAttribute('aria-invalid'), 'true');
      assert.equal(state.writes.length, 0);
      await confirm(page).fill(fixturePassword);
      assert.equal(await confirm(page).getAttribute('aria-invalid'), null);
      await password(page).focus();
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Show password');
      await page.keyboard.press('Tab');
      assert.ok(await confirm(page).evaluate(node => document.activeElement === node));
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Show confirm password');
      await page.keyboard.press('Tab');
      assert.ok(await submit(page).evaluate(node => document.activeElement === node));

      if (narrow) {
        await email(page).tap();
        await page.setViewportSize({ ...viewport, height: 465 });
        await confirm(page).scrollIntoViewIfNeeded();
        await confirm(page).fill(fixturePassword);
        await submit(page).scrollIntoViewIfNeeded();
        assert.ok(await submit(page).evaluate(node => node.getBoundingClientRect().bottom <= innerHeight + 1));
      }
      state.authRequestOffline = true;
      await submit(page).click();
      const connectionError = form(page).getByRole('alert').filter({ hasText: 'Unable to reach DTH. Check your connection and try again.' });
      await connectionError.waitFor();
      assert.ok(await connectionError.evaluate(node => document.activeElement === node));
      assert.ok(await submit(page).isEnabled());
      assert.equal(await password(page).inputValue(), fixturePassword);
      assert.equal(await email(page).inputValue(), fixtureUser.email);
      assert.equal(state.session, null, 'A failed network request must not fabricate a signed-in session.');
      await screenshot(page, `validation-network-${viewport.width}`, { fullPage: narrow });
      state.authRequestOffline = false;
      state.holdSubmit = Promise.withResolvers();
      try {
        await submit(page).click();
        await page.waitForFunction(() => document.querySelector('.workshop-form[aria-busy="true"]'));
        await form(page).evaluate(node => { node.requestSubmit(); node.requestSubmit(); });
        assert.ok(await submit(page).isDisabled());
        assert.equal(state.writes.length, 2, 'Repeated submit events must share the in-flight request.');
      } finally { state.holdSubmit.resolve(); }
      await page.waitForURL(url => url.pathname + url.search === '/shop?mode=build');
      await shell(page).waitFor({ state: 'detached' });
      assertFixture(state);
      results.push({ viewport, inlineFields: true, fieldFocus: true, tabOrder: true, networkFailureRetry: true,
        duplicateSubmitGuard: true, returnPath: '/shop?mode=build', keyboardHeight: narrow ? 465 : null });
    } finally { await context.close(); }
  }
  return results;
}

async function checkFallback(browser, base) {
  const results = [];
  for (const kind of ['reduced motion', 'WebGL disabled']) {
    const context = await browser.newContext({ ...contextOptions, reducedMotion: kind === 'reduced motion' ? 'reduce' : 'no-preference' });
    try {
      if (kind === 'WebGL disabled') await context.addInitScript(() => {
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return /^webgl|experimental-webgl/.test(type) ? null : getContext.call(this, type, ...args);
        };
      });
      const state = await fixture(context, base);
      const page = await context.newPage();
      listen(page, state);
      await open(page, base);
      await visiblePhase(page, 'welcome');
      await settleFonts(page);
      const first = await fieldFrame(page);
      const blue = blueField(first);
      await page.mouse.move(480, 370, { steps: 10 });
      await wait(650);
      assert.equal(pixelsBetween(first, await fieldFrame(page)).changed, 0, `${kind} must retain a stationary fallback.`);
      const fallback = await gradient(page).evaluate(node => getComputedStyle(node).backgroundImage);
      assert.match(fallback, /gradient\(/, 'The CSS fallback must provide a real gradient.');
      assert.ok(await gradient(page).isVisible(), 'The CSS gradient must be visible with the renderer unavailable.');
      const before = await gradientStats(page);
      await wait(200);
      assert.equal((await gradientStats(page)).draws, before.draws, 'The fallback must not keep a WebGL draw loop running.');
      if (kind === 'WebGL disabled') assert.equal(before.created, 0);
      await screenshot(page, kind === 'reduced motion' ? 'reduced-motion' : 'no-webgl');
      await enter(page).focus();
      await page.keyboard.press('Enter');
      await visiblePhase(page, 'auth');
      await email(page).waitFor();
      await layout(page);
      assertFixture(state);
      results.push({ kind, blue, staticFallback: true, formReachable: true });
    } finally { await context.close(); }
  }
  return results;
}

async function checkMobileBackdrop(browser, base) {
  const results = [];
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const context = await browser.newContext({ ...contextOptions, viewport: mobile, isMobile: true, hasTouch: true, reducedMotion });
    try {
      const state = await fixture(context, base, { authRequestOffline: true });
      const page = await context.newPage();
      listen(page, state);
      await open(page, base, '/login');
      await registerMode(page).tap();
      await activeMode(page, 'register');
      await credentials(page);
      await confirm(page).fill(fixturePassword);
      await page.setViewportSize({ width: mobile.width, height: 465 });
      await submit(page).scrollIntoViewIfNeeded();
      await submit(page).tap();
      await form(page).getByRole('alert').waitFor();
      const coverage = async () => {
        const bounds = await page.evaluate(() => {
          const layers = [...document.querySelectorAll('.workshop-backdrop, .workshop-backdrop canvas')].map(node => {
            const { left, top, right, bottom } = node.getBoundingClientRect();
            return { tag: node.tagName, left, top, right, bottom };
          });
          return { layers, height: innerHeight, width: innerWidth, scrollY, scrollWidth: document.documentElement.scrollWidth };
        });
        assert.ok(bounds.scrollWidth <= bounds.width + 1);
        for (const layer of bounds.layers) assert.ok(Math.abs(layer.left) < 1 && Math.abs(layer.top) < 1 && Math.abs(layer.right - bounds.width) < 2 && Math.abs(layer.bottom - bounds.height) < 2);
        const frame = PNG.sync.read(await page.screenshot({ scale: 'css' }));
        let maximum = 0;
        for (let y = 1; y < frame.height; y++) {
          let sum = 0;
          for (let x = 2; x < 10; x++) for (let channel = 0; channel < 3; channel++) {
            sum += Math.abs(frame.data[(y * frame.width + x) * 4 + channel] - frame.data[((y - 1) * frame.width + x) * 4 + channel]);
          }
          maximum = Math.max(maximum, sum / 24);
        }
        assert.ok(maximum < 4, `The visible mobile gutter gradient must be continuous, jump ${maximum}.`);
        return { ...bounds, gutterRowJump: Number(maximum.toFixed(3)) };
      };
      const scrolled = await coverage();
      assert.ok(scrolled.scrollY > 0);
      await screenshot(page, `mobile-keyboard-${reducedMotion}-scrolled`);
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      const top = await coverage();
      await screenshot(page, `mobile-keyboard-${reducedMotion}-top`);
      assertFixture(state);
      results.push({ reducedMotion, viewport: { width: mobile.width, height: 465 }, scrolled, top });
    } finally { await context.close(); }
  }
  return results;
}

async function checkOfflineWelcome(browser, base) {
  const context = await browser.newContext(contextOptions);
  try {
    const state = await fixture(context, base, { apiOffline: true });
    const page = await context.newPage();
    listen(page, state);
    await open(page, base);
    await visiblePhase(page, 'welcome');
    await readyGradient(page).waitFor();
    await settleFonts(page);
    const [dth] = headingWords(page);
    const atRest = await dth.boundingBox();
    await page.mouse.move(250, 320);
    await page.mouse.wheel(0, -85);
    await wait(365);
    await visiblePhase(page, 'welcome');
    const raised = await dth.boundingBox();
    assert.ok(raised.y < atRest.y - 40 && Math.abs(raised.x - atRest.x) < 3);
    await enter(page).click();
    await visiblePhase(page, 'auth');
    await shell(page).getByRole('heading', { name: 'Connection unavailable' }).waitFor();
    await shell(page).getByRole('alert').waitFor();
    await screenshot(page, 'auth-network-unavailable-1440');
    assert.deepEqual(state.writes, []);

    state.apiOffline = false;
    await shell(page).getByRole('button', { name: 'Retry connection' }).click();
    await email(page).waitFor();
    await visiblePhase(page, 'auth');
    await email(page).fill(fixtureUser.email);
    assert.equal(await email(page).inputValue(), fixtureUser.email);
    assertFixture(state);
    return { startsOffline: true, wheelRise: atRest.y - raised.y, canEnter: true, authRetry: true };
  } finally { await context.close(); }
}

async function checkHistory(browser, base) {
  const context = await browser.newContext(contextOptions);
  try {
    const state = await fixture(context, base);
    const page = await context.newPage();
    listen(page, state);
    await open(page, base);
    await visiblePhase(page, 'welcome');
    await readyGradient(page).waitFor();
    await page.setViewportSize({ width: 1366, height: 768 });
    await settleFonts(page);
    await layout(page, { welcome: true });
    await open(page, base, '/account?view=security');
    await visiblePhase(page, 'auth');
    await verifyInactiveGradient(page);
    await page.goBack({ waitUntil: 'domcontentloaded' });
    await page.locator('[data-dth-intro-state="complete"]').waitFor({ state: 'attached' });
    await shell(page).waitFor();
    await readyGradient(page).waitFor();
    assert.equal(await gradientCanvas(page).count(), 1);
    await page.goForward({ waitUntil: 'domcontentloaded' });
    await visiblePhase(page, 'auth');
    await email(page).waitFor();
    await verifyInactiveGradient(page);
    const observers = await page.evaluate(() => window.workshopFixture);
    assert.equal(observers.maximumCanvases, 1);
    assertFixture(state);
    return { backForward: true, resize: true, maximumCanvases: observers.maximumCanvases };
  } finally { await context.close(); }
}

async function checkZoom(base) {
  const temporaryRoot = await realpath(tmpdir());
  const profile = await mkdtemp(join(temporaryRoot, 'dth-workshop-zoom-'));
  let context;
  try {
    const defaults = join(profile, 'Default');
    await mkdir(defaults);
    await writeFile(join(defaults, 'Preferences'), JSON.stringify({ partition: { default_zoom_level: { x: Math.log(2) / Math.log(1.2) } } }));
    context = await chromium.launchPersistentContext(profile, { ...launch, ...contextOptions, reducedMotion: 'reduce' });
    const state = await fixture(context, base);
    const page = context.pages()[0];
    listen(page, state);
    await open(page, base);
    await visiblePhase(page, 'welcome');
    await settleFonts(page);
    assert.deepEqual(await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]), [720, 450, 2]);
    await layout(page, { welcome: true });
    await enter(page).focus();
    await page.keyboard.press('Enter');
    await visiblePhase(page, 'auth');
    await email(page).waitFor();
    await registerMode(page).focus();
    await page.keyboard.press('Enter');
    await confirm(page).waitFor();
    await layout(page, { narrow: true });
    await submit(page).focus();
    assert.ok(await submit(page).evaluate(node => node === document.activeElement));
    if (assets) {
      const cdp = await context.newCDPSession(page);
      const frame = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      await writeFile(join(assets, 'register-zoom-200.png'), Buffer.from(frame.data, 'base64'));
    }
    assertFixture(state);
    return { browserZoom: '200%', cssViewport: [720, 450], formKeyboardReachable: true };
  } finally {
    await context?.close();
    const checked = await realpath(profile);
    assert.ok(checked === profile && dirname(checked) === temporaryRoot && basename(checked).startsWith('dth-workshop-zoom-'));
    await rm(checked, { recursive: true, force: true });
  }
}

async function record(browser, base) {
  const hyperblue = process.argv.includes('--hyperblue-video');
  if (!assets || !(hyperblue || process.argv.includes('--video'))) return { status: 'NOT RUN' };
  let context;
  let capture;
  const stages = [];
  const started = Date.now();
  try {
    context = await browser.newContext({ ...contextOptions, recordVideo: { dir: assets, size: { width: 1200, height: 750 } } });
    const state = await fixture(context, base);
    const page = await context.newPage();
    listen(page, state);
    capture = page.video();
    await page.goto(base.href, { waitUntil: 'domcontentloaded' });
    const loader = page.locator('[data-dth-ignition="true"]');
    await loader.waitFor();
    assert.ok(await page.locator('[data-dth-app-shell]').evaluate(node => node.inert));
    stages.push({ stage: 'Loader', atMs: Date.now() - started });
    await screenshot(page, 'entry-loader');
    await page.locator('[data-dth-intro-state="complete"]').waitFor({ state: 'attached' });
    await visiblePhase(page, 'welcome');
    await readyGradient(page).waitFor();
    stages.push({ stage: 'Welcome at rest', atMs: Date.now() - started });
    await screenshot(page, 'entry-welcome');
    if (hyperblue) {
      await page.mouse.move(-12, -12);
      const idleBefore = await gradientUniforms(page);
      const idleFrame = await fieldFrame(page);
      blueField(idleFrame);
      await wait(10_300);
      const idleAfter = await gradientUniforms(page);
      assert.ok(idleAfter.time > idleBefore.time + 8);
      assert.ok(pixelsBetween(idleFrame, await fieldFrame(page)).changed > .03);
      stages.push({ stage: 'Idle drift after 10 seconds', atMs: Date.now() - started, shaderTime: idleAfter.time });
      await screenshot(page, 'hyperblue-idle');
      for (let step = 0; step < 12; step++) {
        await page.mouse.move(360 + step * 45, 330 + Math.sin(step * .6) * 110, { steps: 5 });
        await wait(55);
      }
      const moving = await gradientUniforms(page);
      stages.push({ stage: 'Pointer response', atMs: Date.now() - started, pointerAmount: moving.amount,
        flow: moving.flow, flowMagnitude: moving.flow ? Math.hypot(...moving.flow) : null });
      assert.ok(moving.amount > .08);
      await screenshot(page, 'hyperblue-pointer');
      await wait(3000);
      const stopped = await gradientUniforms(page);
      assert.ok(stopped.amount > .5 && stopped.time > moving.time && stopped.flow && Math.hypot(...stopped.flow) < .003);
      stages.push({ stage: 'Directional flow settled inside Welcome', atMs: Date.now() - started, pointerAmount: stopped.amount,
        flow: stopped.flow, flowMagnitude: Math.hypot(...stopped.flow) });
      await screenshot(page, 'hyperblue-pointer-settled');
    } else {
      await wait(1800);
      await page.mouse.move(420, 330, { steps: 18 });
      await wait(500);
    }
    for (const distance of [45, 44, 44]) {
      await page.mouse.wheel(0, -distance);
      await wait(365);
    }
    stages.push({ stage: 'Title centered', atMs: Date.now() - started });
    await screenshot(page, 'entry-centered');
    await wait(700); // Show the central beat before the horizontal movement begins.
    for (const distance of [55, 58, 52]) {
      await page.mouse.wheel(0, -distance);
      await wait(365);
    }
    stages.push({ stage: 'Title split', atMs: Date.now() - started });
    await screenshot(page, 'entry-split');
    await wait(550); // The title is now split and Auth is still hidden.
    await page.mouse.wheel(0, -44);
    await wait(575);
    await page.mouse.wheel(0, -45);
    await visiblePhase(page, 'auth');
    await email(page).waitFor();
    stages.push({ stage: 'Login', atMs: Date.now() - started });
    await screenshot(page, 'entry-login');
    await wait(850);
    if (!hyperblue) {
      await registerMode(page).click();
      await activeMode(page, 'register');
      await wait(800);
      stages.push({ stage: 'Register', atMs: Date.now() - started });
      await screenshot(page, 'entry-register');
    }
    await wait(1400);
    assertFixture(state);
  } catch (error) {
    return { status: 'BLOCKED', reason: error.message.split('\n')[0] };
  } finally { await context?.close(); }
  const file = join(assets, hyperblue ? 'workshop-hyperblue.webm' : 'workshop-loader-welcome-auth.webm');
  await capture.saveAs(file);
  await capture.delete();
  return { status: 'PASS', file, stages, api: 'intercepted isolated UI fixture' };
}

process.env.VITE_STORE_MODE = 'api';
process.env.VITE_SHOP_API_URL = '/api/shop';
const frontend = fileURLToPath(new URL('../../frontend/', import.meta.url));
const server = await createServer({ ...viteConfig, root: frontend, configFile: false, envFile: false,
  server: { ...viteConfig.server, host: '127.0.0.1', port: 5277, strictPort: false, hmr: false, proxy: {} } });
const sections = new Set(process.argv.slice(2).filter(value => !['--video', '--hyperblue-video'].includes(value)));
const selected = name => !sections.size || sections.has(`--${name}`)
  || sections.has('--hyperblue') && ['gestures', 'viewports', 'fallback'].includes(name);
let browser;
try {
  if (assets) await mkdir(assets, { recursive: true });
  await server.listen();
  const base = new URL(server.resolvedUrls.local[0]);
  browser = await chromium.launch(launch);
  const metrics = {};
  const run = async (name, check) => {
    if (!selected(name)) return;
    metrics[name] = await check();
    console.log(`PASS ${name}`);
  };
  await run('gestures', () => mainView(browser, base));
  await run('viewports', async () => [await sizeView(browser, base, laptop), await sizeView(browser, base, mobile)]);
  await run('forms', () => checkForms(browser, base));
  await run('validation', () => checkValidation(browser, base));
  await run('mobile-backdrop', () => checkMobileBackdrop(browser, base));
  await run('fallback', () => checkFallback(browser, base));
  await run('offline', () => checkOfflineWelcome(browser, base));
  await run('history', () => checkHistory(browser, base));
  await run('zoom', () => checkZoom(base));
  metrics.video = await record(browser, base);
  if (assets) {
    const suffix = sections.size ? `-${[...sections].map(name => name.slice(2)).join('-')}` : '';
    await writeFile(join(assets, `metrics${suffix}.json`), JSON.stringify(metrics, null, 2));
  }
  console.log(JSON.stringify(metrics, null, 2));
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
