/** Real-browser acceptance for the isolated Account workspace preview.
 * Starts no backend; all application API/network writes are rejected by the harness.
 * Uses original local NVX GLBs and installed Chrome, never a placeholder scene.
 * DTH_ACCOUNT_DEMO_URL=http://127.0.0.1:5188/ node demos/account-workspace-20261202/browser-check.mjs
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const bundled = join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || (existsSync(bundled) ? bundled : 'playwright'));
const base = new URL(process.env.DTH_ACCOUNT_DEMO_URL || 'http://127.0.0.1:5188/');
const output = process.env.DTH_ACCOUNT_DEMO_EVIDENCE || join(homedir(), '.codex/visualizations/2026/11/02/01a19b1e-66bb-7781-84fe-640555a0a791/account-workspace-20261202');
await mkdir(output, { recursive: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const shot = (page, name) => page.screenshot({ path: join(output, `${name}.png`) });
const button = (page, name) => page.getByRole('button', { name, exact: true });
const parse = value => { try { return JSON.parse(value); } catch { return null; } };

async function assetHashes() {
  return Promise.all(['v2', 'v3'].map(async version => {
    const path = fileURLToPath(new URL(`../../frontend/public/models/nvx/nvx-${version}.glb`, import.meta.url));
    const data = await readFile(path);
    assert.equal(data.readUInt32LE(0), 0x46546c67); assert.equal(data.readUInt32LE(4), 2); assert.equal(data.readUInt32LE(8), data.length);
    return { version, bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') };
  }));
}

async function fixture(browser, viewport, { reduced = false, video = false, failGLB = false, delayGLB = 0, noWebGL = false } = {}) {
  const evidence = { errors: [], consoleErrors: [], apiRequests: [], external: [], writes: [], glbs: [], failed: [] };
  const faults = { failGLB, delayGLB };
  const context = await browser.newContext({ viewport, hasTouch: viewport.width < 600, isMobile: viewport.width < 600,
    serviceWorkers: 'block', reducedMotion: reduced ? 'reduce' : 'no-preference',
    ...(video ? { recordVideo: { dir: output, size: viewport } } : {}) });
  await context.addInitScript(({ noWebGL }) => {
    window.accountQA = { draws: 0, detachedDraws: 0, maxCanvases: 0, nextId: 1, ids: new WeakMap() };
    const originalContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (noWebGL && /webgl/i.test(type)) return null;
      return originalContext.call(this, type, ...args);
    };
    new MutationObserver(() => { window.accountQA.maxCanvases = Math.max(window.accountQA.maxCanvases, document.querySelectorAll('canvas').length); })
      .observe(document, { childList: true, subtree: true });
    for (const name of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
      const proto = window[name]?.prototype; if (!proto) continue;
      for (const method of ['drawArrays', 'drawElements']) {
        const original = proto[method];
        proto[method] = function (...args) {
          window.accountQA.draws++;
          if (!this.canvas.isConnected) window.accountQA.detachedDraws++;
          return original.apply(this, args);
        };
      }
    }
  }, { noWebGL });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin !== base.origin) { evidence.external.push(url.origin); return route.abort(); }
    if (url.pathname.startsWith('/api/')) { evidence.apiRequests.push(`${request.method()} ${url.pathname}`); return route.fulfill({ status: 405, body: 'Isolated demo: API disabled.' }); }
    if (request.method() !== 'GET') { evidence.writes.push(`${request.method()} ${url.pathname}`); return route.fulfill({ status: 405, body: 'Read-only network test.' }); }
    if (url.pathname.endsWith('.glb')) {
      evidence.glbs.push(url.pathname);
      if (faults.failGLB) { evidence.failed.push(url.pathname); return route.fulfill({ status: 404, body: 'Isolated model unavailable.' }); }
      if (faults.delayGLB) await wait(faults.delayGLB);
    }
    return route.continue();
  });
  const page = await context.newPage(); page.setDefaultTimeout(25000);
  page.on('pageerror', error => evidence.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') evidence.consoleErrors.push(message.text()); });
  return { context, page, evidence, faults };
}

async function read(page) {
  return page.evaluate(() => {
    const parse = value => { try { return JSON.parse(value); } catch { return null; } };
    const rect = node => { const r = node?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom } : null; };
    const root = document.querySelector('[data-demo-state]'), scene = document.querySelector('[data-vehicle-scene]'), canvas = document.querySelector('canvas'), qa = window.accountQA;
    if (canvas && !qa.ids.has(canvas)) qa.ids.set(canvas, qa.nextId++);
    const gl = canvas?.getContext('webgl2'), debug = gl?.getExtension('WEBGL_debug_renderer_info');
    return {
      viewport: { width: innerWidth, height: innerHeight }, visualViewport: { width: visualViewport?.width, height: visualViewport?.height, scale: visualViewport?.scale }, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      scrollY, pageHeight: document.documentElement.scrollHeight, overflow: document.documentElement.scrollWidth - innerWidth,
      root: root ? { ...root.dataset } : null, state: parse(root?.dataset.demoState), scene: scene ? { ...scene.dataset } : null,
      sceneRect: rect(scene), canvasRect: rect(canvas), fittedBounds: parse(scene?.dataset.fittedBounds), cameraPosition: scene?.dataset.cameraPosition?.split(',').map(Number),
      canvases: document.querySelectorAll('canvas').length, canvasId: canvas ? qa.ids.get(canvas) : null,
      qa: { draws: qa.draws, detachedDraws: qa.detachedDraws, maxCanvases: qa.maxCanvases },
      gpu: debug ? { vendor: gl.getParameter(debug.UNMASKED_VENDOR_WEBGL), renderer: gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) } : null,
      panels: [...document.querySelectorAll('[data-workspace-panel]')].map(node => ({ ...node.dataset, label: node.getAttribute('aria-label'), role: node.getAttribute('role'), rect: rect(node), inert: node.inert, hidden: node.hidden })),
      dialogs: [...document.querySelectorAll('dialog[open]')].map(node => ({ label: node.getAttribute('aria-label'), rect: rect(node) })),
      focused: { tag: document.activeElement?.tagName, text: document.activeElement?.textContent?.trim(), label: document.activeElement?.getAttribute('aria-label') },
      buttons: [...document.querySelectorAll('button')].filter(node => node.getClientRects().length).map(node => ({ text: node.textContent.trim(), label: node.getAttribute('aria-label'), disabled: node.disabled, rect: rect(node) })),
    };
  });
}

async function open(page, options = {}) {
  const url = new URL(base); for (const [key, value] of Object.entries(options)) url.searchParams.set(key, value);
  await page.goto(url.href, { waitUntil: 'domcontentloaded' }); await page.locator('[data-demo-state]').waitFor();
}
async function ready(page, id = 'yamaha-nvx-v3') {
  await page.waitForFunction(id => { const scene = document.querySelector('[data-vehicle-scene]');
    return scene?.dataset.state === 'ready' && scene.dataset.visibleVehicle === id && scene.dataset.drawnVehicle === id && Number(scene.dataset.renderCount) > 0;
  }, id, { timeout: 120000 }); await wait(450); return read(page);
}
function inside(rect, viewport, label) {
  assert.ok(rect && rect.width > 0 && rect.height > 0, `${label} is visible.`);
  assert.ok(rect.x >= -1 && rect.right <= viewport.width + 1 && rect.y >= -1 && rect.bottom <= viewport.height + 1,
    `${label} stays inside viewport: ${JSON.stringify(rect)}`);
}
function layout(snapshot, { rendered = true } = {}) {
  assert.ok(snapshot.overflow <= 1, 'No horizontal document overflow.');
  assert.ok(snapshot.canvases <= 1 && snapshot.qa.maxCanvases <= 1, 'One Canvas maximum across panel changes.');
  assert.equal(snapshot.qa.detachedDraws, 0, 'No renderer work after Canvas detaches.');
  if (rendered) {
    assert.equal(snapshot.canvases, 1); assert.ok(snapshot.qa.draws > 0, 'Real WebGL draw calls.'); inside(snapshot.canvasRect, snapshot.viewport, 'Canvas');
    const b = snapshot.fittedBounds; assert.ok(b && [...b.min, ...b.max].every(Number.isFinite));
    assert.ok(b.min[0] >= -1 && b.max[0] <= 1 && b.min[1] >= -1 && b.max[1] <= 1, `Whole original model framed: ${JSON.stringify(b)}`);
  }
  assert.ok(snapshot.panels.length <= 1, 'Only one main content panel exists.');
}
function clean(evidence) {
  assert.deepEqual(evidence.errors, [], 'No uncaught JavaScript errors.');
  assert.deepEqual(evidence.apiRequests, [], 'No live API access.');
  assert.deepEqual(evidence.writes, [], 'No network write.');
}
const identities = state => ({ shoppingId: state.shoppingId, garage: state.garage });

async function probe(browser) {
  const { context, page, evidence } = await fixture(browser, { width: 1440, height: 900 }); const result = { evidence };
  try { await open(page); result.ready = await ready(page); layout(result.ready); await shot(page, 'probe-desktop'); clean(evidence); }
  catch (error) { result.failure = { message: error.message, stack: error.stack }; result.failed = await read(page).catch(() => null); await shot(page, 'failure-probe').catch(() => {}); throw error; }
  finally { await context.close(); await writeFile(join(output, 'probe.json'), JSON.stringify(result, null, 2)); }
  return result;
}

const panel = page => page.locator('[data-workspace-panel]');
const sectionLabels = { garage: 'Garage', profile: 'Profile', orders: 'Orders', payments: 'Payments', messages: 'Messages', builds: 'Saved builds' };
async function section(page, key) {
  const nav = page.locator(`[data-nav="${key}"]`);
  if (await nav.isVisible()) await nav.click();
  else { await button(page, 'Account').click(); await page.getByRole('dialog', { name: 'Account', exact: true }).getByRole('button', { name: sectionLabels[key], exact: true }).click(); }
  await panel(page).waitFor({ state: 'visible' });
  await page.waitForFunction(key => document.querySelector('[data-demo-state]')?.dataset.activePanel === key, key);
  await wait(430);
  assert.equal(await panel(page).count(), 1);
  return panel(page);
}
async function closePanel(page, { trigger } = {}) {
  await page.keyboard.press('Escape'); await panel(page).waitFor({ state: 'hidden' }); await wait(400);
  if (trigger) assert.ok(await button(page, trigger).evaluate(node => node === document.activeElement), 'Escape returns focus to opener.');
}
async function openSection(page, key) { return section(page, key); }
async function chooseVehicle(page, version) {
  await button(page, 'Change vehicle').click(); await panel(page).waitFor({ state: 'visible' });
  await page.getByRole('button', { name: `Preview NVX ${version}`, exact: true }).click();
  await wait(100);
}
async function keyboardPanel(page) {
  const p = panel(page); assert.ok(await p.evaluate(node => node.contains(document.activeElement)), 'Panel opens with focus inside.');
  await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab');
  assert.ok(await p.evaluate(node => node.contains(document.activeElement)), 'Panel heading and controls accept keyboard focus.');
}
async function withCase(browser, name, viewport, options, action) {
  const test = await fixture(browser, viewport, options), result = { name, viewport, options, evidence: test.evidence };
  try { await action(test, result); clean(test.evidence); result.pass = true; }
  catch (error) { result.pass = false; result.failure = { message: error.message, stack: error.stack }; result.failed = await read(test.page).catch(() => null); await shot(test.page, `failure-${name}`).catch(() => {}); }
  finally { await test.context.close(); await writeFile(join(output, `${name}.json`), JSON.stringify(result, null, 2)); }
  console.log(`${result.pass ? 'PASS' : 'FAIL'} ${name}${result.failure ? ': ' + result.failure.message : ''}`);
  return result;
}

async function acceptance(browser, viewport, { reduced = false, thorough = false } = {}) {
  const label = `${viewport.width}x${viewport.height}${reduced ? '-reduced' : ''}`;
  return withCase(browser, `acceptance-${label}`, viewport, { reduced }, async ({ page, evidence }, result) => {
    await open(page); const initial = await ready(page); result.initial = initial; layout(initial); await shot(page, `hero-${label}`);
    assert.ok(initial.pageHeight <= initial.viewport.height + 1, 'Default Account is one viewport.');
    const canvasId = initial.canvasId, glbs = evidence.glbs.length;
    await openSection(page, 'profile'); const opened = await read(page); result.opened = opened; layout(opened); await shot(page, `profile-${label}`);
    assert.equal(opened.canvasId, canvasId, 'Opening profile keeps the same renderer.');
    if (viewport.width >= 900) assert.ok(opened.canvasRect.width < initial.canvasRect.width, 'Model shares space with right content panel.');
    await keyboardPanel(page);
    await button(page, 'Edit profile').click(); await page.getByLabel('Display name', { exact: true }).fill('DTH preview rider');
    await openSection(page, 'orders'); await openSection(page, 'profile');
    assert.equal(await page.getByLabel('Display name', { exact: true }).inputValue(), 'DTH preview rider', 'Unsaved profile draft survives panel switches.');
    await button(page, 'Cancel').click(); assert.equal((await read(page)).state.profile.displayName, initial.state.profile.displayName);
    await button(page, 'Edit profile').click(); await page.getByLabel('Display name', { exact: true }).fill('');
    await button(page, 'Save changes').click();
    assert.equal(await page.getByLabel('Display name', { exact: true }).getAttribute('aria-invalid'), 'true', 'Profile validation is field-specific.');
    await page.getByLabel('Display name', { exact: true }).fill('DTH workspace rider');
    await page.getByLabel(/^Phone/).fill('0901234567');
    await button(page, 'Save changes').click(); await button(page, 'Saving…').waitFor({ state: 'visible' });
    assert.equal(await button(page, 'Saving…').isDisabled(), true); await button(page, 'Edit profile').waitFor({ state: 'visible' });
    assert.equal((await read(page)).state.profile.displayName, 'DTH workspace rider');
    await shot(page, `profile-saved-${label}`);
    await closePanel(page); await ready(page);
    assert.equal((await read(page)).canvasId, canvasId); assert.equal(evidence.glbs.length, glbs, 'Panel switch does not reload the same GLB.');

    await openSection(page, 'orders');
    const orderState = (await read(page)).state, orderId = orderState.orders[0].id;
    await panel(page).getByRole('button', { name: new RegExp(orderId) }).click();
    assert.equal((await read(page)).state.orderId, orderId); await shot(page, `order-detail-${label}`);
    await button(page, 'View demo payment').click(); await wait(430);
    assert.equal((await read(page)).state.paymentOrderId, orderId); await page.getByText('Demo payment detail', { exact: true }).waitFor();
    assert.equal(await panel(page).getByRole('button', { name: /delete|refund|edit payment|cancel order|reorder/i }).count(), 0, 'Read-only order/payment controls match actual contract.');
    await shot(page, `payment-detail-${label}`); await button(page, 'View related order').click(); await wait(430);
    assert.equal((await read(page)).state.orderId, orderId);

    await openSection(page, 'messages'); const draft = `Demo-only question ${label}`;
    await page.getByLabel('Your message', { exact: true }).fill(draft); await openSection(page, 'garage'); await openSection(page, 'messages');
    assert.equal(await page.getByLabel('Your message', { exact: true }).inputValue(), draft, 'Message draft survives panel switches.');
    const beforeMessages = (await read(page)).state.chat.messages.length;
    await button(page, 'Send message').click(); await button(page, 'Sending…').waitFor({ state: 'visible' });
    assert.equal(await button(page, 'Sending…').isDisabled(), true); await button(page, 'Send message').waitFor({ state: 'visible' });
    const after = (await read(page)).state.chat;
    assert.equal(after.messages.length, beforeMessages + 1); assert.equal(after.messages.at(-1).status, 'sent'); assert.equal(after.draft, '');
    assert.equal(after.messages.at(-1).body, draft); await shot(page, `messages-${label}`);

    if (thorough) {
      for (const key of ['orders', 'messages', 'payments', 'profile', 'garage']) {
        await openSection(page, key); assert.equal(await panel(page).count(), 1);
      }
      const before = identities((await read(page)).state);
      await page.getByRole('button', { name: 'Preview NVX V2', exact: true }).click(); await ready(page, 'yamaha-nvx-v2');
      const previewed = await read(page); assert.deepEqual(identities(previewed.state), before, 'Preview does not alter saved/default/shopping identities.');
      await shot(page, `garage-v2-${label}`);
      const row = page.locator('.gd2-vehicle-row').filter({ has: page.getByRole('heading', { name: 'NVX V2', exact: true }) });
      if (await row.getByRole('button', { name: 'Use for build', exact: true }).count()) await row.getByRole('button', { name: 'Use for build', exact: true }).click();
      assert.equal((await read(page)).state.shoppingId, 'yamaha-nvx-v2');
      const defaultButton = row.getByRole('button', { name: 'Set default', exact: true });
      if (await defaultButton.count()) await defaultButton.click();
      assert.equal((await read(page)).state.garage.defaultVehicleId, 'yamaha-nvx-v2');
      await row.getByRole('button', { name: 'Remove NVX V2 from garage', exact: true }).click();
      await button(page, 'Confirm remove').click();
      const removed = (await read(page)).state; assert.ok(!removed.garage.vehicleIds.includes('yamaha-nvx-v2')); assert.notEqual(removed.garage.defaultVehicleId, 'yamaha-nvx-v2');
      assert.equal(removed.shoppingId, 'yamaha-nvx-v2', 'Removing a saved association does not delete shopping selection or catalog.');
      await row.getByRole('button', { name: 'Save vehicle', exact: true }).click();
      assert.equal((await read(page)).state.garage.vehicleIds.filter(id => id === 'yamaha-nvx-v2').length, 1); assert.equal(await row.getByRole('button', { name: 'Save vehicle', exact: true }).count(), 0);
      await page.getByRole('button', { name: /^Saved builds/ }).click(); await wait(430);
      await panel(page).getByRole('button', { name: 'Rename', exact: true }).first().click(); await page.getByLabel('Build name', { exact: true }).fill('Preview road setup'); await button(page, 'Save name').click();
      assert.ok((await read(page)).state.builds.some(item => item.name === 'Preview road setup'));
      await panel(page).getByRole('button', { name: 'Open build', exact: true }).first().click(); await wait(350);
      assert.ok((await read(page)).state.handoff?.buildId, 'Saved build opens by stable example ID.');
      if (await panel(page).isVisible()) await closePanel(page);
      await ready(page, 'yamaha-nvx-v2');
    } else await closePanel(page);

    await button(page, 'Inspect').click(); await button(page, 'Rotate right').waitFor(); const camera = (await read(page)).cameraPosition;
    await button(page, 'Rotate right').click(); await wait(250); assert.notDeepEqual((await read(page)).cameraPosition, camera);
    await button(page, 'Zoom in').click(); await wait(250); await shot(page, `inspect-${label}`); await button(page, 'Reset view').click(); await wait(400);
    await page.keyboard.press('Escape'); await wait(400); result.final = await read(page); layout(result.final); assert.equal(result.final.canvasId, canvasId);
    if (reduced) {
      assert.equal(result.final.reduced, true); const count = result.final.qa.draws; await wait(500); assert.equal((await read(page)).qa.draws, count, 'Reduced motion parks autonomous model work.');
    }
  });
}

async function scenario(browser, name) {
  return withCase(browser, `scenario-${name}`, { width: 390, height: 844 }, {}, async ({ page }, result) => {
    await open(page, { scenario: name });
    if (name === 'model-error') {
      await page.waitForFunction(() => document.querySelector('[data-vehicle-scene]')?.dataset.state === 'error');
      assert.ok(await button(page, 'Retry 3D').isVisible()); assert.equal(await button(page, 'Inspect').isDisabled(), true);
      await shot(page, 'model-error'); await button(page, 'Retry 3D').click(); result.recovered = await ready(page);
    } else {
      if (name === 'loading') {
        await openSection(page, 'orders'); await panel(page).getByText(/Loading orders/).waitFor(); await shot(page, 'loading-orders');
        await page.waitForFunction(() => JSON.parse(document.querySelector('[data-demo-state]').dataset.demoState).loadStatus.orders === 'ready');
        result.loading = await read(page); return;
      }
      await ready(page);
      for (const key of ['orders', 'payments', 'messages']) {
        await openSection(page, key);
        if (name === 'empty') {
          assert.ok(await panel(page).getByRole('heading', { name: /starts here|No payment|Start a conversation/ }).count());
        } else if (name === 'loading') {
          assert.ok(await panel(page).getByText(new RegExp(`Loading ${key}`)).isVisible());
        } else if (name === 'error') {
          await panel(page).getByRole('alert').waitFor(); await button(page, 'Try again').click();
          await page.waitForFunction(key => JSON.parse(document.querySelector('[data-demo-state]').dataset.demoState).loadStatus[key] === 'ready', key);
        }
        await shot(page, `${name}-${key}`);
      }
      if (name === 'empty') {
        await openSection(page, 'garage'); const s = (await read(page)).state; assert.equal(s.garage.vehicleIds.length, 0);
        const row = page.locator('.gd2-vehicle-row').filter({ has: page.getByRole('heading', { name: 'NVX V1', exact: true }) });
        await row.getByRole('button', { name: 'Preview NVX V1', exact: true }).click();
        await page.waitForFunction(() => document.querySelector('[data-vehicle-scene]')?.dataset.state === 'missing');
        assert.equal((await read(page)).state.shoppingId, s.shoppingId);
        await row.getByRole('button', { name: 'Save vehicle', exact: true }).click(); const saved = (await read(page)).state;
        assert.deepEqual(saved.garage.vehicleIds, ['yamaha-nvx-v1']); assert.equal(saved.shoppingId, s.shoppingId);
        await shot(page, 'missing-v1-empty-garage');
      }
      result.final = await read(page); layout(result.final, { rendered: name !== 'empty' });
    }
  });
}

async function failure(browser, noWebGL = false) {
  return withCase(browser, noWebGL ? 'webgl-unavailable' : 'model-404-retry', { width: 1440, height: 900 }, { noWebGL, failGLB: !noWebGL }, async ({ page, faults, evidence }, result) => {
    await open(page);
    await page.waitForFunction(() => document.querySelector('[data-vehicle-scene]')?.dataset.state === 'error', null, { timeout: 30000 });
    assert.equal(await button(page, 'Inspect').isDisabled(), true); await shot(page, noWebGL ? 'webgl-unavailable' : 'actual-model-404');
    await openSection(page, 'profile'); await button(page, 'Edit profile').click(); await page.getByLabel('Display name', { exact: true }).fill('Fallback still interactive');
    await button(page, 'Cancel').click(); await closePanel(page); result.error = await read(page); layout(result.error, { rendered: false });
    if (!noWebGL) { assert.ok(evidence.failed.length > 0); faults.failGLB = false; await button(page, 'Retry 3D').click(); result.recovered = await ready(page); layout(result.recovered); }
  });
}

async function shortViewport(browser) {
  return withCase(browser, 'mobile-short-viewport', { width: 390, height: 844 }, {}, async ({ page }, result) => {
    await open(page); await ready(page); await openSection(page, 'profile'); await button(page, 'Edit profile').click();
    await page.getByLabel('Display name', { exact: true }).focus();
    await page.setViewportSize({ width: 390, height: 480 }); await wait(700);
    result.short = await read(page); assert.ok(result.short.overflow <= 1);
    await page.getByLabel('Display name', { exact: true }).fill('Short viewport rider');
    await button(page, 'Save changes').click(); await button(page, 'Edit profile').waitFor();
    assert.equal((await read(page)).state.profile.displayName, 'Short viewport rider'); await shot(page, 'profile-mobile-height480');
    await openSection(page, 'orders'); const p = panel(page); const port = p.locator('.gd2-panel-body');
    const scroll = await port.evaluate(node => { const r = node.getBoundingClientRect(); return { height: node.clientHeight, scrollHeight: node.scrollHeight, top: node.scrollTop, rect: { y: r.y, bottom: r.bottom } }; });
    await port.hover(); await page.mouse.wheel(0, 600); await wait(250); result.orderScroll = { before: scroll, after: await port.evaluate(node => node.scrollTop) };
    assert.ok(result.orderScroll.after > scroll.top, 'Long Orders content scrolls inside short viewport panel.');
    await shot(page, 'orders-mobile-height480-scroll'); await closePanel(page);
    await page.setViewportSize({ width: 390, height: 844 }); await wait(700); layout(await read(page));
    result.limit = 'Viewport resized to 480 CSS pixels as keyboard-height reflow simulation; no physical soft keyboard was opened.';
  });
}

async function rapidAndIdle(browser) {
  return withCase(browser, 'idle-pointer-rapid-switch', { width: 1440, height: 900 }, {}, async ({ page, evidence, faults }, result) => {
    await open(page); const before = await ready(page), identity = identities(before.state), canvas = before.canvasId;
    const glow = () => page.locator('.gd2-backdrop i').evaluate(node => ({ transform: getComputedStyle(node, '::before').transform, playState: getComputedStyle(node, '::before').animationPlayState, pointer: getComputedStyle(node).transform }));
    result.glowBefore = await glow(); result.idleBefore = before; await wait(1100); result.idleAfter = await read(page); result.glowAfter = await glow();
    assert.notEqual(result.glowAfter.transform, result.glowBefore.transform, 'Decorative Hyper Blue gradient moves without pointer input.');
    assert.ok(result.idleAfter.qa.draws > before.qa.draws, 'Visible overview has real autonomous render activity.');
    await page.mouse.move(1210, 440, { steps: 8 }); await wait(350); result.pointer = await read(page); result.glowPointer = await glow();
    assert.notEqual(result.glowPointer.pointer, result.glowAfter.pointer, 'Gradient responds softly to pointer.');
    const names = ['Profile', 'Orders', 'Payments', 'Messages', 'Garage', 'Profile'];
    for (const name of names) { await page.locator(`[data-nav="${name.toLowerCase()}"]`).click(); await wait(35); }
    await wait(700); const finalPanel = await read(page); layout(finalPanel); assert.equal(finalPanel.root.activePanel, 'profile');
    await page.keyboard.press('Escape'); await wait(35); await page.locator('[data-nav="orders"]').click(); await page.locator('[data-nav="profile"]').click(); await wait(600);
    result.reopened = await panel(page).evaluate(node => ({ opacity: getComputedStyle(node).opacity, transform: getComputedStyle(node).transform }));
    assert.equal(result.reopened.opacity, '1'); assert.ok(['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(result.reopened.transform), 'Rapid close/reopen settles visible at zero offset.');
    await button(page, 'Edit profile').click(); await page.getByLabel('Display name', { exact: true }).focus(); await wait(800);
    const typing = await read(page); await wait(450); result.typing = await read(page);
    assert.equal(result.typing.qa.draws, typing.qa.draws, 'Typing parks unnecessary idle render work.');
    result.typingGlow = await glow(); assert.equal(result.typingGlow.playState, 'paused');
    await closePanel(page); const count = evidence.glbs.length;
    faults.delayGLB = 1500;
    await chooseVehicle(page, 'V2'); await wait(80);
    const loading = await read(page); result.loading = loading;
    assert.equal(loading.scene.drawnVehicle, 'yamaha-nvx-v3', 'Old model remains drawn while new bytes load.');
    const v3 = page.getByRole('button', { name: 'Preview NVX V3', exact: true });
    if (await v3.isVisible()) await v3.click(); else { await button(page, 'Change vehicle').click(); await v3.click(); }
    await ready(page); await wait(1800); result.afterRapidVehicle = await read(page);
    assert.equal(result.afterRapidVehicle.scene.drawnVehicle, 'yamaha-nvx-v3'); assert.equal(result.afterRapidVehicle.scene.selectedVehicle, 'yamaha-nvx-v3');
    assert.equal(result.afterRapidVehicle.canvasId, canvas); assert.deepEqual(identities(result.afterRapidVehicle.state), identity);
    assert.ok(evidence.glbs.length <= count + 1, 'Rapid switch uses the existing model cache.');
    await shot(page, 'rapid-return-v3');
  });
}

async function detailScroll(browser) {
  return withCase(browser, 'detail-scroll-reset', { width: 390, height: 844 }, {}, async ({ page }, result) => {
    await open(page); await ready(page); await openSection(page, 'orders');
    await panel(page).getByRole('button', { name: /^View order / }).last().click(); await wait(150);
    result.orderTop = await panel(page).locator('.gd2-panel-body').evaluate(node => node.scrollTop); assert.equal(result.orderTop, 0);
    assert.ok(await button(page, 'Back to orders').isVisible()); await button(page, 'Back to orders').click(); await wait(100);
    await openSection(page, 'payments'); await panel(page).getByRole('button', { name: /^View demo payment for order / }).last().click(); await wait(150);
    result.paymentTop = await panel(page).locator('.gd2-panel-body').evaluate(node => node.scrollTop); assert.equal(result.paymentTop, 0);
    assert.ok(await button(page, 'Back to payments').isVisible()); await shot(page, 'payment-detail-scroll-reset-mobile');
  });
}

async function mockedFailures(browser) {
  return withCase(browser, 'mock-save-send-failure-retry', { width: 1440, height: 900 }, {}, async ({ page }, result) => {
    await open(page, { scenario: 'error' }); await ready(page); await openSection(page, 'profile');
    const original = (await read(page)).state.profile;
    await button(page, 'Edit profile').click(); await page.getByLabel('Display name', { exact: true }).fill('Recovered preview draft');
    await page.getByLabel(/^Phone/).fill('not-a-phone'); await button(page, 'Save changes').click();
    assert.equal(await page.getByLabel(/^Phone/).getAttribute('aria-invalid'), 'true');
    await page.getByLabel(/^Phone/).fill('0901234567'); await button(page, 'Save changes').click();
    await page.getByText(/Simulated connection failure. Your draft is safe/).waitFor();
    assert.equal((await read(page)).state.profile.displayName, original.displayName);
    assert.equal(await page.getByLabel('Display name', { exact: true }).inputValue(), 'Recovered preview draft'); await shot(page, 'profile-save-error');
    await button(page, 'Save changes').click(); await button(page, 'Edit profile').waitFor(); assert.equal((await read(page)).state.profile.displayName, 'Recovered preview draft');
    await openSection(page, 'messages'); await button(page, 'Try again').click(); await page.getByLabel('Your message', { exact: true }).waitFor();
    const history = (await read(page)).state.chat.messages, adminCount = history.filter(m => m.senderRole === 'admin').length;
    await page.getByLabel('Your message', { exact: true }).fill('This message must retry with the same ID.'); await button(page, 'Send message').click();
    await button(page, 'Retry same message').waitFor(); const failed = (await read(page)).state.chat;
    assert.equal(failed.messages.length, history.length + 1); const clientId = failed.failedClientId; assert.ok(clientId);
    await page.getByLabel('Your message', { exact: true }).fill('A separate unsent draft must survive.'); await shot(page, 'message-send-error');
    await button(page, 'Retry same message').click(); await button(page, 'Send message').waitFor();
    const retried = (await read(page)).state.chat; assert.equal(retried.draft, 'A separate unsent draft must survive.');
    assert.equal(retried.messages.filter(m => m.clientId === clientId).length, 1); assert.equal(retried.messages.find(m => m.clientId === clientId).status, 'sent');
    assert.equal(retried.messages.filter(m => m.senderRole === 'admin').length, adminCount, 'No fake automatic admin response.');
    await openSection(page, 'orders'); await openSection(page, 'messages'); assert.equal(await page.getByLabel('Your message', { exact: true }).inputValue(), retried.draft);
    await button(page, 'Send message').click(); await button(page, 'Send message').waitFor({ state: 'visible' });
    const sent = (await read(page)).state.chat; assert.equal(sent.messages.length, history.length + 2); assert.equal(sent.messages.at(-1).status, 'sent');
    result.failed = failed; result.retried = retried; result.sent = sent; await shot(page, 'message-retried');
    await page.reload({ waitUntil: 'domcontentloaded' }); await ready(page); await openSection(page, 'messages');
    await button(page, 'Try again').click(); await page.getByLabel('Your message', { exact: true }).waitFor();
    await page.getByLabel('Your message', { exact: true }).fill('Older failed example'); await button(page, 'Send message').click(); await button(page, 'Retry same message').waitFor();
    const olderId = (await read(page)).state.chat.failedClientId;
    await page.getByLabel('Your message', { exact: true }).fill('A newer message'); await button(page, 'Send message').click(); await button(page, 'Send message').waitFor();
    assert.equal((await read(page)).state.chat.failedClientId, null);
    await page.getByRole('button', { name: /^Retry failed message #/ }).click(); await button(page, 'Send message').waitFor();
    result.olderRetry = (await read(page)).state.chat;
    assert.equal(result.olderRetry.messages.find(m => m.clientId === olderId).status, 'sent'); assert.equal(result.olderRetry.messages.filter(m => m.clientId === olderId).length, 1);
    assert.equal(result.olderRetry.messages.filter(m => m.senderRole === 'customer').length, 3, 'Retrying older row after new send adds no duplicate.');
  });
}

async function zoomAndMenus(browser) {
  return withCase(browser, 'zoom-reflow-and-menu-focus', { width: 1440, height: 900 }, {}, async ({ page }, result) => {
    await open(page); await ready(page); await button(page, 'Menu').click(); const menu = page.getByRole('dialog', { name: 'Explore DTH', exact: true });
    await menu.waitFor(); for (let i = 0; i < 8; i++) { await page.keyboard.press('Tab'); assert.ok(await menu.evaluate(node => node.contains(document.activeElement)), 'Native menu contains Tab focus.'); }
    await page.keyboard.press('Escape'); await menu.waitFor({ state: 'hidden' }); assert.ok(await button(page, 'Menu').evaluate(node => node === document.activeElement));
    await page.setViewportSize({ width: 720, height: 450 }); await wait(800); await openSection(page, 'profile'); await button(page, 'Edit profile').click();
    await page.getByLabel('Display name', { exact: true }).fill('Reflow check'); await button(page, 'Save changes').click(); await button(page, 'Edit profile').waitFor();
    result.reflow = await read(page); assert.ok(result.reflow.overflow <= 1); inside(result.reflow.buttons.find(item => item.label === 'Close Your profile')?.rect, result.reflow.viewport, 'Close profile');
    await shot(page, 'zoom-equivalent-720x450'); await closePanel(page); assert.ok(await button(page, 'Account').evaluate(node => node === document.activeElement), 'Mobile panel focus returns to Account.');
    result.limit = '720×450 CSS viewport provides the reflow area of 200% zoom on 1440×900; native browser zoom controls were not driven.';
  });
}

async function recording(browser) {
  const { context, page, evidence } = await fixture(browser, { width: 1440, height: 900 }, { video: true });
  const result = { name: 'recording', evidence, chapters: [], started: Date.now() }, video = page.video();
  const chapter = async label => result.chapters.push({ label, elapsed: (Date.now() - result.started) / 1000, state: await read(page) });
  try {
    await open(page); await ready(page); await chapter('Hero original NVX V3'); await wait(1800);
    await openSection(page, 'profile'); await chapter('Right profile panel and model reflow'); await wait(1200);
    await button(page, 'Edit profile').click(); await page.getByLabel('Display name', { exact: true }).fill('DTH rider'); await wait(600);
    await button(page, 'Save changes').click(); await button(page, 'Edit profile').waitFor(); await chapter('Profile saved only in preview'); await wait(1400);
    await openSection(page, 'orders'); await panel(page).getByRole('button', { name: /^View order / }).first().click(); await chapter('Order detail'); await wait(1600);
    await button(page, 'View demo payment').click(); await wait(430); await chapter('Read-only demo payment'); await wait(1500);
    await openSection(page, 'messages'); await page.getByLabel('Your message', { exact: true }).fill('Can I keep a separate setup for each NVX version?'); await wait(1000);
    await button(page, 'Send message').click(); await button(page, 'Send message').waitFor(); await chapter('Simulated send acknowledged'); await wait(1700);
    await openSection(page, 'garage'); await page.getByRole('button', { name: 'Preview NVX V2', exact: true }).click(); await ready(page, 'yamaha-nvx-v2'); await chapter('Original NVX V2 loaded'); await wait(1400);
    await closePanel(page); await ready(page, 'yamaha-nvx-v2'); await chapter('Panel closed model expands'); await wait(1500);
    await button(page, 'Inspect').click(); await button(page, 'Rotate right').click(); await wait(1000); await button(page, 'Zoom in').click(); await wait(1100);
    await chapter('Inspect actual 3D camera'); await button(page, 'Reset view').click(); await wait(1300); await page.keyboard.press('Escape'); await wait(1600);
    await chapter('Back to hero'); clean(evidence); result.pass = true;
  } catch (error) { result.pass = false; result.failure = { message: error.message, stack: error.stack }; }
  finally { await context.close(); result.video = await video.path(); result.finished = Date.now(); await writeFile(join(output, 'recording.json'), JSON.stringify(result, null, 2)); }
  console.log(`${result.pass ? 'PASS' : 'FAIL'} recording`); return result;
}

async function run() {
  const original = await assetHashes(), results = []; let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
    const flags = process.argv.slice(2), all = !flags.length;
    if (flags.includes('--probe')) results.push(await probe(browser));
    if (all || flags.includes('--desktop')) results.push(await acceptance(browser, { width: 1440, height: 900 }, { thorough: true }));
    if (all || flags.includes('--responsive')) for (const viewport of [{ width: 1366, height: 768 }, { width: 390, height: 844 }]) results.push(await acceptance(browser, viewport));
    if (all || flags.includes('--reduced')) results.push(await acceptance(browser, { width: 390, height: 844 }, { reduced: true }));
    if (all || flags.includes('--scenarios')) for (const key of ['empty', 'loading', 'error', 'model-error']) results.push(await scenario(browser, key));
    if (all || flags.includes('--failure')) { results.push(await failure(browser)); results.push(await failure(browser, true)); }
    if (all || flags.includes('--short')) results.push(await shortViewport(browser));
    if (all || flags.includes('--rapid')) results.push(await rapidAndIdle(browser));
    if (all || flags.includes('--mock-failures')) results.push(await mockedFailures(browser));
    if (all || flags.includes('--zoom')) results.push(await zoomAndMenus(browser));
    if (all || flags.includes('--detail-scroll')) results.push(await detailScroll(browser));
    if (flags.includes('--record')) results.push(await recording(browser));
    assert.deepEqual(await assetHashes(), original, 'Original NVX model hashes unchanged.');
    await writeFile(join(output, `suite${flags.length ? flags.join('-') : ''}.json`), JSON.stringify({ browser: await browser.version(), base: base.origin, assets: original, results,
      limitations: ['Isolated in-memory fixtures; no real account API/persistence verification.', 'Mobile checks are viewport/touch emulation, not physical device or actual keyboard.', 'No FPS benchmark.'] }, null, 2));
    assert.ok(results.every(test => test.pass !== false), 'One or more browser cases failed; inspect the individual evidence JSON.');
    console.log(`PASS ${results.length} Account workspace browser cases.`);
  } finally { await browser?.close(); }
}
await run();

export { assetHashes, fixture, read, ready, shot, button, inside, layout, clean, identities, wait, output, base };
