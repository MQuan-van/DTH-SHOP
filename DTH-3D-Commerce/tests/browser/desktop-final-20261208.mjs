/** Main React application/current HTTP handlers + owned real MongoDB; TEST funds only. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startPaymentHarness } from '../../artifacts/async-payment-build-20261208/qa-harness.mjs';

const origin = 'http://127.0.0.1:5173', out = fileURLToPath(new URL('../../artifacts/desktop-final-20261208/browser/', import.meta.url));
const require = createRequire(import.meta.url), runtime = join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const { chromium } = require(existsSync(join(runtime, 'playwright')) ? join(runtime, 'playwright') : 'playwright');
const sharp = require(existsSync(join(runtime, 'sharp')) ? join(runtime, 'sharp') : 'sharp');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const link = (scope, name) => scope.getByRole('link', { name, exact: typeof name === 'string' });
const path = request => new URL(request.url()).pathname;
const check = (f, name, value = true) => f.result.checks.push({ name, value });
const panel = (f, id) => f.page.locator(`[data-order-payment-panel="${id}"]`);

async function fixture(browser, h, name, { width = 1366, height = 768, record = false } = {}) {
  const viewport = { width, height }, context = await browser.newContext({ viewport, serviceWorkers: 'block', reducedMotion: record ? 'no-preference' : 'reduce',
    ...(record && { recordVideo: { dir: out, size: viewport } }) });
  const result = { name, pass: false, viewport, checks: [], chapters: [], errors: [], requests: [], modelRequests: [] }; let orderIntent; const failures = new Map();
  await context.addInitScript(({ api }) => {
    sessionStorage.setItem('dth.ignition.seen.v1', '1');
    window.paymentQA = { draws: 0, detached: 0 };
    for (const type of ['WebGLRenderingContext', 'WebGL2RenderingContext']) for (const method of ['drawArrays', 'drawElements']) {
      const prototype = window[type]?.prototype; if (!prototype) continue; const original = prototype[method];
      prototype[method] = function (...args) { window.paymentQA.draws++; if (!this.canvas.isConnected) window.paymentQA.detached++; return original.apply(this, args); };
    }
    const Native = window.EventSource;
    if (new URL(api).port !== '5000') window.EventSource = class extends Native { constructor(url, options) { const value = new URL(url, location.href); super(value.pathname === '/api/shop/chat/events' ? api + '/chat/events' : url, options); } };
  }, { api: h.api });
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === new URL(h.api).origin && url.pathname === '/api/shop/chat/events') return route.continue();
    if (url.origin !== origin) return route.abort();
    if (failures.has(url.pathname) && ['POST', 'PUT'].includes(request.method())) { const message = failures.get(url.pathname); failures.delete(url.pathname); result.requests.push({ method: request.method(), path: url.pathname, status: 503, fixture: 'one isolated error; no backend mutation' }); return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message }) }); }
    if (url.pathname.endsWith('.glb')) result.modelRequests.push(url.pathname);
    if (url.pathname === '/api/shop/orders' && request.method() === 'POST') orderIntent = request.postDataJSON();
    const privateBuildAsset = url.pathname.startsWith('/models/order-builds/');
    if (h.runtime.port === 5000 && (url.pathname.startsWith('/api/') || privateBuildAsset)) {
      result.requests.push({ method: request.method(), path: url.pathname, transport: 'normal main Vite proxy to owned API5000' });
      return route.continue();
    }
    if (privateBuildAsset) {
      assert.match(await readFile(new URL('../../frontend/vite.config.mjs', import.meta.url), 'utf8'), /['"]\/models\/order-builds['"]/, 'The real Vite proxy must declare the private model route.');
      // Stream the real private endpoint directly. route.fetch/fulfill would
      // copy a 124 MiB vehicle through the automation protocol unnecessarily.
      result.requests.push({ method: request.method(), path: url.pathname, transport: 'streamed owned upstream' });
      return route.continue({ url: new URL(url.pathname + url.search, new URL(h.api).origin).href, headers: { ...request.headers(), origin } });
    }
    if (!url.pathname.startsWith('/api/') && !privateBuildAsset) return route.continue();
    const entry = { method: request.method(), path: url.pathname }; result.requests.push(entry);
    if (url.pathname === '/api/shop/orders' && request.method() === 'POST') orderIntent = request.postDataJSON();
    const response = await route.fetch({ url: new URL(url.pathname + url.search, new URL(h.api).origin).href,
      headers: { ...request.headers(), origin }, maxRedirects: 0, timeout: 60000 });
    entry.status = response.status(); return route.fulfill({ response });
  });
  const page = await context.newPage(); page.setDefaultTimeout(35000);
  page.on('response', response => { const request = response.request(), url = new URL(request.url()); if (url.origin !== origin) return; const entry = result.requests.findLast(row => row.path === url.pathname && row.method === request.method() && !row.status); if (entry) entry.status = response.status(); });
  page.on('pageerror', error => result.errors.push(error.stack || error.message)); page.on('crash', () => result.errors.push('Browser page crashed.')); page.on('dialog', dialog => dialog.accept());
  return { page, context, h, name, result, record, video: page.video(), started: Date.now(), getOrderIntent: () => orderIntent, failOnce: (path, message) => failures.set(path, message) };
}
async function chapter(f, label) { f.result.chapters.push({ label, seconds: (Date.now() - f.started) / 1000 }); if (f.record) await wait(800); }
async function shot(f, name) {
  await wait(200); const target = join(out, `${f.name}-${name}.png`);
  await f.page.screenshot({ path: target, mask: [f.page.locator('input[type=password]')], maskColor: '#071229' });
  const state = await f.page.evaluate(() => ({ url: location.pathname + location.search, overflow: document.documentElement.scrollWidth - innerWidth,
    draws: window.paymentQA.draws, detached: window.paymentQA.detached }));
  assert.ok(state.overflow <= 1); assert.equal(state.detached, 0); check(f, 'Screenshot ' + name, { path: target, ...state });
}
async function signin(f, person) {
  await f.page.goto(origin + '/account', { waitUntil: 'domcontentloaded' });
  const form = f.page.getByRole('form', { name: 'Sign in', exact: true }); await form.waitFor();
  await form.getByLabel('Email', { exact: true }).fill(person.email); await form.getByLabel('Password', { exact: true }).fill(f.h.password);
  const response = f.page.waitForResponse(value => value.request().method() === 'POST' && path(value.request()) === '/api/shop/auth/login');
  await button(form, 'Sign in').click(); const acknowledged = await response; assert.equal(acknowledged.status(), 200); const user = await acknowledged.json();
  const cookie = (await f.context.cookies(origin)).find(row => row.name === 'dth_commerce_session'); assert.ok(cookie);
  await f.page.waitForURL(url => url.pathname !== '/account');
  return { id: user.user.id, email: person.email, role: user.user.role, csrf: user.csrf, cookie: `dth_commerce_session=${cookie.value}` };
}
async function signout(f) {
  await f.page.goto(origin + '/account', { waitUntil: 'domcontentloaded' }); const account = f.page.locator('.account-a'); await account.waitFor();
  await button(account, 'Account options').click(); const options = f.page.getByRole('complementary', { name: 'Account options' }); await options.waitFor();
  const response = f.page.waitForResponse(value => value.request().method() === 'POST' && path(value.request()) === '/api/shop/auth/logout');
  await button(options, 'Sign out').click(); assert.equal((await response).status(), 200); await f.page.getByRole('form', { name: 'Sign in', exact: true }).waitFor();
}
async function rendered(f, selector, ready, label) {
  const host = f.page.locator(selector).first(); await host.scrollIntoViewIfNeeded();
  await f.page.waitForFunction(({ selector, ready }) => document.querySelector(ready) || /failed|timed out|not permitted|unsupported|exceeds/i.test(document.querySelector(selector)?.innerText || ''), { selector, ready }, { timeout: 120000 });
  assert.ok(await f.page.locator(ready).count(), `${label}: ${await host.innerText()}`);
  const canvas = host.locator('canvas').first(); await canvas.waitFor(); await wait(400);
  const pixels = await sharp(await canvas.screenshot()).resize(48, 48).removeAlpha().raw().toBuffer();
  let foreground = 0; for (let n = 0; n < pixels.length; n += 3) if (Math.abs(pixels[n] - pixels[0]) + Math.abs(pixels[n + 1] - pixels[1]) + Math.abs(pixels[n + 2] - pixels[2]) > 65) foreground++;
  assert.ok(foreground > 20, `${label}: foreground ${foreground}`); check(f, label, { foreground });
}
async function checkout(f, productId) {
  if (!f.savedBuild) {
  await f.page.goto(origin + '/shop?mode=shop&vehicle=yamaha-nvx-v2', { waitUntil: 'domcontentloaded' });
  await button(f.page, 'Catalog').waitFor(); await button(f.page, 'Catalog').click();
  const search = f.page.getByRole('combobox', { name: 'Search parts by name or finish', exact: true });
  await search.fill(productId === 'sandbox-review-shock' ? 'Sandbox reviewed shock' : 'Sandbox automatic shock');
  await button(f.page.getByRole('search', { name: 'Search product catalog' }), 'Search').click();
  await link(f.page.locator(`[data-shop-id="${productId}"]`), 'Details').click(); const product = f.page.locator('[data-product-detail]'); await product.waitFor();
  await rendered(f, '[data-product-media]', '[data-product-media] [data-ready=true]', 'Existing exact product GLB renders');
  await chapter(f, 'Customer selects a fixed-price in-stock test part'); await shot(f, 'product');
  await button(product, /^Add (?:pre-order )?to bag$/).click();
  }
  const drawer = f.page.locator('dialog[data-cart-dialog][open]'); await drawer.waitFor(); await link(drawer, 'Review bag & checkout').click();
  const bag = f.page.locator('[data-full-cart]'); await bag.waitFor(); await button(bag, 'Review order').click(); await bag.getByText('Server checked', { exact: true }).waitFor(); await bag.getByRole('checkbox').check(); await button(bag, 'Continue to checkout').click();
  const form = f.page.locator('[data-checkout]'); await form.waitFor();
  for (const [label, value] of [['Recipient name', 'Async Test Rider'], ['Phone', '0900000000'], ['Email', f.h.owner.email]]) await form.getByLabel(label, { exact: true }).fill(value);
  const testFlow = form.getByLabel(/asynchronous|backend test payment|test payment and ordered build/i); if (await testFlow.count()) { if (await testFlow.first().getAttribute('type') === 'checkbox') await testFlow.first().check(); }
  for (const checkbox of await form.getByRole('checkbox').all()) if (!await checkbox.isChecked()) await checkbox.check();
  await f.page.waitForFunction(() => document.querySelector('[data-checkout] button[type=submit]')?.disabled === false);
  await chapter(f, 'Order is stored before a test payment is requested'); await shot(f, 'checkout');
  const response = f.page.waitForResponse(value => value.request().method() === 'POST' && path(value.request()) === '/api/shop/orders');
  await form.locator('button[type=submit]').click(); const created = await response; assert.equal(created.status(), 201); const order = (await created.json()).data;
  assert.equal(order.commerce?.schemaVersion, 2, 'Actual UI must opt into the deposit-first test workflow.');
  assert.equal(order.commerce.payment.state, 'awaiting-request'); assert.equal(order.commerce.build.state, 'awaiting-payment');
  assert.equal(order.commerce.deposit.requiredAmount, 4250000); assert.equal(order.commerce.quote.accepted.total, 8500000);
  assert.equal(order.commerce.quote.accepted.laborFinalized, false); assert.equal(order.commerce.shop.name, 'DTH WORK SHOP');
  if (f.savedBuild) assert.deepEqual(order.commerce.build.snapshot.sourceBuild, { id: f.savedBuild.id, revision: f.savedBuild.revision, name: f.savedBuild.name });
  await f.page.waitForURL(/order-complete/); await link(f.page, 'View order in Account').click(); await panel(f, order.id).waitFor();
  await chapter(f, 'Order confirmation is available; payment is not verified'); await shot(f, 'accepted');
  return order;
}
async function download(f, order, label, kind) {
  const event = f.page.waitForEvent('download'); await button(panel(f, order.id), label).click(); const result = await event;
  const target = join(out, `${f.name}-${kind}-TEST.html`); await result.saveAs(target); const html = await readFile(target, 'utf8');
  assert.ok(html.includes(order.id)); assert.match(html, /test|simulat/i); check(f, 'Authenticated printable ' + kind, { path: target });
}
async function refresh(f, order) { await button(f.page.locator('.aa-receipt-scroll'), 'Refresh order').click(); await panel(f, order.id).waitFor(); }
const account = f => f.page.locator('.account-a');
const build = f => f.page.locator('[data-commerce-build]');
const part = (f, id) => build(f).locator(`[data-build-product-id="${id}"]`);
const savePanel = f => f.page.locator('[data-build-save]');
async function profileAndGarage(f, owner) {
  await f.page.goto(origin + '/account', { waitUntil: 'domcontentloaded' }); await button(account(f).getByRole('navigation', { name: 'Account sections' }), 'Profile').click();
  const scope = account(f).locator('[data-panel=profile]'); await scope.getByLabel('Display name', { exact: true }).waitFor();
  await scope.getByLabel('Display name', { exact: true }).fill('Desktop integration rider'); await scope.getByLabel(/^Phone/).fill('0901112222');
  f.failOnce('/api/shop/account/profile', 'Injected isolated profile failure; draft retained.');
  const [failed] = await Promise.all([f.page.waitForResponse(r => r.request().method() === 'PUT' && path(r.request()) === '/api/shop/account/profile'), button(scope, 'Save profile').click()]); assert.equal(failed.status(), 503);
  await scope.getByRole('alert').waitFor(); assert.equal(await scope.getByLabel('Display name', { exact: true }).inputValue(), 'Desktop integration rider');
  const [saved] = await Promise.all([f.page.waitForResponse(r => r.request().method() === 'PUT' && path(r.request()) === '/api/shop/account/profile'), button(scope, 'Save profile').click()]); assert.equal(saved.status(), 200);
  await f.page.reload({ waitUntil: 'domcontentloaded' }); await scope.getByLabel('Display name', { exact: true }).waitFor(); assert.equal(await scope.getByLabel('Display name', { exact: true }).inputValue(), 'Desktop integration rider'); assert.equal(await scope.getByLabel(/^Phone/).inputValue(), '0901112222');
  await chapter(f, 'Profile backend save survives refresh; failed request preserves the draft'); await shot(f, 'profile-saved');
  await button(account(f), 'Close profile and return to Garage').click();
  const choices = account(f).getByRole('group', { name: 'Choose a vehicle to preview' }); await button(choices, /NVX V2/).click();
  const [added] = await Promise.all([f.page.waitForResponse(r => r.request().method() === 'POST' && path(r.request()) === '/api/shop/account/garage'), button(account(f), 'Save to garage').click()]); assert.equal(added.status(), 200);
  const addedState = await added.json();
  if (addedState.garage.defaultVehicleId !== 'yamaha-nvx-v2') { const [result] = await Promise.all([f.page.waitForResponse(r => r.request().method() === 'POST' && path(r.request()) === '/api/shop/account/garage'), button(account(f), 'Set as default').click()]); assert.equal(result.status(), 200); }
  await button(account(f), 'Clear default').waitFor();
  let garage = await f.h.request('/account/garage', { session: owner }); assert.equal(garage.status, 200); assert.equal(garage.body.garage.defaultVehicleId, 'yamaha-nvx-v2');
  await button(choices, /NVX V3/).click(); assert.equal(await button(choices, /NVX V3/).getAttribute('aria-pressed'), 'true');
  garage = await f.h.request('/account/garage', { session: owner }); assert.equal(garage.body.garage.defaultVehicleId, 'yamaha-nvx-v2');
  await chapter(f, 'Garage default V2 stays unchanged while previewing V3'); await shot(f, 'garage-preview-separate');
  await link(account(f), 'Shop for this vehicle').click(); await f.page.waitForURL(url => url.pathname === '/shop' && url.searchParams.get('mode') === 'shop');
  await f.page.locator('header').getByRole('button', { name: /Yamaha NVX V3/ }).first().waitFor();
  garage = await f.h.request('/account/garage', { session: owner }); assert.equal(garage.body.garage.defaultVehicleId, 'yamaha-nvx-v2');
  await f.page.goto(origin + '/account', { waitUntil: 'domcontentloaded' }); await button(account(f).getByRole('group', { name: 'Choose a vehicle to preview' }), /NVX V2/).click();
  await link(account(f), 'Start a build').click(); await build(f).getByRole('heading', { level: 1, name: 'NVX V2', exact: true }).waitFor();
  // Discovery consumes the one-time vehicle handoff parameter. The native
  // heading plus subsequently persisted configuration prove its selected ID.
  await rendered(f, '.c23-build-stage', '[data-hotspots233][data-ready=true]', 'Native Start a build loads exact real NVX V2');
  check(f, 'Profile durable + preview/default/shopping/build identities stay distinct', { savedDefault: 'yamaha-nvx-v2', previewed: 'yamaha-nvx-v3', explicitlyShopped: 'yamaha-nvx-v3', buildVehicle: 'yamaha-nvx-v2' });
}
async function category(f) {
  const target = button(build(f).getByRole('navigation', { name: 'Vehicle systems' }), /^Suspension/);
  if (await target.getAttribute('aria-pressed') !== 'true') await target.click();
  // Await the routed state commit before another helper can toggle this button.
  await build(f).locator('.c23-panel-title').getByRole('heading', { name: 'Suspension', exact: true }).waitFor();
  await build(f).locator('.c23-parts-list').waitFor();
}
async function selectPart(f, id) {
  await category(f); await part(f, id).waitFor(); await button(part(f, id), /^(Add to build|Replace selection)$/).click();
  const modal = f.page.getByRole('dialog'); await modal.waitFor(); await button(modal, /^(Continue building|Tiếp tục chọn phụ tùng)$/).click(); await modal.waitFor({ state: 'hidden' });
  assert.equal(await part(f, id).getAttribute('data-pinned'), 'true');
}
async function saveBuild(f, name, action) {
  await button(savePanel(f), action).click(); const modal = f.page.getByRole('dialog', { name: action, exact: true }); await modal.getByLabel('Build name', { exact: true }).fill(name);
  const [response] = await Promise.all([f.page.waitForResponse(r => ['POST', 'PUT'].includes(r.request().method()) && /^\/api\/shop\/account\/builds(?:\/[^/]+)?$/.test(path(r.request()))), button(modal, action).click()]);
  assert.ok([200, 201].includes(response.status()), await response.text()); const saved = (await response.json()).data; await modal.waitFor({ state: 'hidden' }); return saved;
}
async function continueBuild(f, saved) {
  await f.page.goto(origin + '/account?view=vehicle#my-builds', { waitUntil: 'domcontentloaded' }); await f.page.locator(`[data-saved-build-id="${saved.id}"]`).waitFor();
  await f.page.reload({ waitUntil: 'domcontentloaded' }); await link(f.page.locator(`[data-saved-build-id="${saved.id}"]`), 'Continue build: ' + saved.name).click();
  await build(f).waitFor(); const open = button(f.page.locator('[data-build-load]'), 'Open saved build');
  await f.page.waitForFunction(name => document.querySelector('[data-build-save] h2')?.textContent === name || [...document.querySelectorAll('[data-build-load] button')].some(button => button.textContent === 'Open saved build'), saved.name);
  if (await open.isVisible()) await open.click();
  await savePanel(f).getByRole('heading', { name: saved.name, exact: true }).waitFor(); await category(f);
}
async function savedBuildLoop(f, owner) {
  await selectPart(f, 'sandbox-auto-shock'); const name = 'Desktop complete NVX V2';
  f.failOnce('/api/shop/account/builds', 'Injected isolated build save failure; configuration retained.');
  await button(savePanel(f), 'Save build').click(); const modal = f.page.getByRole('dialog', { name: 'Save build', exact: true }); await modal.getByLabel('Build name', { exact: true }).fill(name); await button(modal, 'Save build').click();
  await modal.getByRole('alert').waitFor(); assert.equal(await modal.getByLabel('Build name', { exact: true }).inputValue(), name); assert.equal(await part(f, 'sandbox-auto-shock').getAttribute('data-pinned'), 'true');
  const [response] = await Promise.all([f.page.waitForResponse(r => r.request().method() === 'POST' && path(r.request()) === '/api/shop/account/builds'), button(modal, 'Save build').click()]); assert.equal(response.status(), 201); const created = (await response.json()).data; await modal.waitFor({ state: 'hidden' });
  await continueBuild(f, created); assert.equal(await part(f, 'sandbox-auto-shock').getAttribute('data-pinned'), 'true');
  await selectPart(f, 'sandbox-review-shock'); const updated = await saveBuild(f, name, 'Save changes'); assert.equal(updated.id, created.id); assert.equal(updated.revision, created.revision + 1);
  await continueBuild(f, updated); assert.equal(await part(f, 'sandbox-review-shock').getAttribute('data-pinned'), 'true');
  const records = await f.h.request('/account/builds', { session: owner }); assert.equal(records.body.data.length, 1); f.savedBuild = updated;
  await chapter(f, 'Save → Account refresh → Continue → replace → update same build ID/revision'); await shot(f, 'saved-build-restored');
  await link(part(f, 'sandbox-review-shock'), 'Details').click(); await f.page.locator('[data-product-detail]').waitFor();
  await rendered(f, '[data-product-media]', '[data-product-media] [data-ready=true]', 'Product Detail uses exact selected saved-build part GLB');
  await chapter(f, 'Selected saved-build part opens its actual Product Detail'); await shot(f, 'product-detail');
  await f.page.goBack({ waitUntil: 'domcontentloaded' }); await savePanel(f).getByRole('heading', { name: updated.name, exact: true }).waitFor(); await category(f);
  await button(part(f, 'sandbox-review-shock'), /Inspect/).click(); await rendered(f, '[data-build-part-id="sandbox-review-shock"]', '[data-build-part-id="sandbox-review-shock"] [data-ready=true]', 'Saved build selected real part preview renders'); await button(build(f), 'Return to vehicle').click();
  await button(build(f), 'Review build').click(); await button(build(f), 'Add Build to Bag').click(); const transfer = f.page.getByRole('dialog', { name: 'Add Build to Bag', exact: true }); await button(transfer, 'Confirm transfer').click(); await f.page.locator('dialog[data-cart-dialog][open]').waitFor();
  check(f, 'Backend SavedBuild create/reopen/update and Build→Bag transfer', { id: updated.id, revision: updated.revision, configuration: updated.configuration });
}
async function editSavedAfterOrder(f, order, owner, snapshot) {
  await continueBuild(f, f.savedBuild); await selectPart(f, 'sandbox-auto-shock'); const edited = await saveBuild(f, f.savedBuild.name, 'Save changes');
  assert.equal(edited.id, f.savedBuild.id); assert.equal(edited.revision, f.savedBuild.revision + 1);
  const persisted = await getOwned(f, order.id, owner); assert.deepEqual(persisted.commerce.build.snapshot, snapshot);
  await chapter(f, 'Later Saved Build revision changes; ordered version remains frozen'); await shot(f, 'later-build-edit');
  check(f, 'Later Garage build edit cannot alter ordered snapshot', { buildId: edited.id, orderedRevision: f.savedBuild.revision, currentRevision: edited.revision, orderedProduct: snapshot.products[0].id, laterProduct: edited.configuration.selections[0].productId });
  await f.page.goto(origin + `/account?view=orders&order=${order.id}`, { waitUntil: 'domcontentloaded' }); await panel(f, order.id).waitFor();
}
async function sendMessage(f, text) {
  await f.page.getByLabel('Message', { exact: true }).fill(text); const [response] = await Promise.all([f.page.waitForResponse(r => r.request().method() === 'POST' && /\/chat\/conversations\/[^/]+\/messages$/.test(path(r.request()))), button(f.page.locator('.aa-messages .dth-chat-composer'), /^Send/).click()]);
  assert.equal(response.status(), 201); await f.page.getByRole('log', { name: 'Messages', exact: true }).getByText(text, { exact: true }).waitFor();
}
async function messages(f, owner, admin, other) {
  await role(f, owner, '/account?view=messages'); await f.page.getByLabel('Message', { exact: true }).waitFor(); const question = 'Desktop integrated TEST: please confirm the ordered NVX configuration.';
  const { Conversation, Message } = await import('../../backend/commerce/support/models.mjs'); await f.h.guard(); const conversation = await Conversation.findOne({ customerId: owner.id }).lean(); assert.ok(conversation);
  f.failOnce(`/api/shop/chat/conversations/${conversation.id}/messages`, 'Injected isolated send failure; message draft retained.'); await f.page.getByLabel('Message', { exact: true }).fill(question); await button(f.page.locator('.aa-messages .dth-chat-composer'), /^Send/).click();
  await button(f.page, 'Retry message').waitFor(); assert.equal(await f.page.getByLabel('Message', { exact: true }).inputValue(), question); assert.equal(await Message.countDocuments({ conversationId: conversation.id, text: question }), 0);
  const [sent] = await Promise.all([f.page.waitForResponse(r => r.request().method() === 'POST' && path(r.request()) === `/api/shop/chat/conversations/${conversation.id}/messages`), button(f.page, 'Retry message').click()]); assert.equal(sent.status(), 201);
  await f.page.getByRole('log', { name: 'Messages', exact: true }).getByText(question, { exact: true }).waitFor(); assert.equal(await Message.countDocuments({ conversationId: conversation.id, text: question }), 1);
  await chapter(f, 'Customer Messages: failed send keeps draft; Retry persists once'); await shot(f, 'customer-message');
  await role(f, admin, '/account?view=messages'); const inbox = f.page.locator('.dth-inbox'); await inbox.waitFor(); const search = inbox.getByRole('searchbox', { name: 'Search customer email' }); await search.fill(owner.email);
  const [searched] = await Promise.all([f.page.waitForResponse(r => r.request().method() === 'GET' && path(r.request()) === '/api/shop/chat/conversations' && new URL(r.url()).searchParams.get('q') === owner.email), search.press('Enter')]); assert.equal(searched.status(), 200);
  const row = inbox.locator(`[data-conversation-id="${conversation.id}"]`); await inboxBucket(f, inbox, row, 'waiting'); await row.click();
  await inbox.getByRole('log', { name: 'Messages', exact: true }).getByText(question, { exact: true }).waitFor(); const answer = 'Desktop integrated TEST reply: your exact order and installation record were checked.'; await sendMessage(f, answer); await inboxBucket(f, inbox, row, 'active');
  await chapter(f, 'Admin Account Messages: search Waiting → real reply → Active'); await shot(f, 'admin-messages');
  await role(f, owner, '/account?view=messages'); await f.page.getByRole('log', { name: 'Messages', exact: true }).getByText(answer, { exact: true }).waitFor(); await f.page.reload({ waitUntil: 'domcontentloaded' }); await f.page.getByRole('log', { name: 'Messages', exact: true }).getByText(answer, { exact: true }).waitFor();
  const deniedRead = await f.h.request(`/chat/conversations/${conversation.id}/messages`, { session: other }), deniedWrite = await f.h.request(`/chat/conversations/${conversation.id}/messages`, { method: 'POST', session: other, body: { clientId: randomUUID(), text: 'Forbidden isolated test' } });
  assert.ok([403, 404].includes(deniedRead.status)); assert.ok([403, 404].includes(deniedWrite.status));
  const ownBuilds = await f.h.request('/account/builds', { session: owner }); const saved = ownBuilds.body.data[0]; const foreignBuild = await f.h.request(`/account/builds/${saved.id}`, { session: other }); assert.equal(foreignBuild.status, 404);
  const foreignEdit = await f.h.request(`/account/builds/${saved.id}`, { method: 'PUT', session: other, body: { name: 'Forbidden isolated test', revision: saved.revision, idempotencyKey: randomUUID() } }); assert.equal(foreignEdit.status, 404);
  check(f, 'Messages persisted, exact thread, Waiting/Active and foreign ACL', { conversationId: conversation.id, messageCount: await Message.countDocuments({ conversationId: conversation.id }), foreignRead: deniedRead.status, foreignWrite: deniedWrite.status, foreignSavedBuild: foreignBuild.status, foreignSavedBuildEdit: foreignEdit.status }); await shot(f, 'customer-reply-after-reload');
}
async function inboxBucket(f, inbox, row, bucket) {
  const target = button(inbox.locator('.dth-inbox-filters'), bucket === 'waiting' ? /^Waiting/ : /^Active/);
  const [response] = await Promise.all([f.page.waitForResponse(r => r.request().method() === 'GET' && path(r.request()) === '/api/shop/chat/conversations' && new URL(r.url()).searchParams.get('bucket') === bucket), target.click()]); assert.equal(response.status(), 200);
  await f.page.waitForFunction(({ bucket }) => [...document.querySelectorAll('.dth-inbox-filters button')].some(button => button.textContent.toLowerCase().startsWith(bucket) && button.getAttribute('aria-pressed') === 'true') && document.querySelector('.dth-inbox-list')?.getAttribute('aria-busy') === 'false', { bucket });
  await row.locator(`[data-state="${bucket}"]`).waitFor();
}
async function targetedWide(f) {
  const owner = await signin(f, f.h.owner); await profileAndGarage(f, owner); await savedBuildLoop(f, owner);
  await adminRefreshProbe(f, owner);
  f.result.scope = 'Targeted current1920 Profile, Garage, real Build save/read/update/preview/transfer/Checkout and Admin background-refresh mutation. Deposit prerequisite uses actual TEST operator/service; not a second full user payment journey.';
  assert.deepEqual(f.result.errors, []);
}
async function adminRefreshProbe(f, owner) {
  const order = await checkout(f, 'sandbox-review-shock');
  const request = await f.h.service.paymentRequest(owner.id, order.id, 'deposit');
  await f.h.service.createTestTransfer({ reference: request.commerce.payment.request.reference, amount: 4250000 });
  const admin = await f.h.authenticate('login', f.h.admin.email); await role(f, admin, `/admin/orders/${order.id}`);
  await panel(f, order.id).locator('[data-order-installation=awaiting-arrival]').waitFor();
  let hold = true, release, started; const held = new Promise(resolve => { release = resolve; }); const began = new Promise(resolve => { started = resolve; });
  const filter = url => url.pathname === `/api/shop/admin/studio/orders/${order.id}`;
  await f.page.route(filter, async route => {
    if (!hold || route.request().method() !== 'GET') return route.continue(); hold = false;
    const response = await route.fetch(); assert.equal(response.status(), 200); const before = (await response.json()).data; assert.equal(before.commerce.installation.state, 'awaiting-arrival'); started();
    await held; await route.fulfill({ response });
  });
  try {
    await button(f.page.locator('.dth-admin-heading'), 'Refresh order').click(); await began;
    await button(f.page.locator('.dth-admin-heading'), 'Refreshing…').waitFor(); assert.equal(await button(panel(f, order.id), 'Check in customer at shop').isEnabled(), true);
    const [response] = await Promise.all([f.page.waitForResponse(r => r.request().method() === 'POST' && path(r.request()) === `/api/shop/admin/studio/orders/${order.id}/installation-action`), button(panel(f, order.id), 'Check in customer at shop').click()]);
    assert.equal(response.status(), 200); const ack = (await response.json()).data; assert.equal(ack.commerce.installation.state, 'received');
    assert.equal((await f.h.service.getOrder(order.id)).commerce.installation.state, 'received');
    await chapter(f, 'Genuine staff action succeeds while a stale background GET is held'); await shot(f, 'admin-action-with-background-read');
    release(); await wait(250); await panel(f, order.id).locator('[data-order-installation=received]').waitFor();
    check(f, 'Admin retained-order controls accept real POST during background read; stale GET cannot roll back ACK', { orderId: order.id, heldReadState: 'awaiting-arrival', mutationStatus: response.status(), acknowledgedState: 'received' });
    await shot(f, 'admin-late-read-preserves-ack'); f.result.orderId = order.id;
  } finally { release(); await f.page.unroute(filter); }
}
async function manualJourney(f) {
  let owner = await signin(f, f.h.owner); assert.equal(await f.h.adminOffline(), true);
  await profileAndGarage(f, owner); await savedBuildLoop(f, owner);
  const order = await checkout(f, 'sandbox-review-shock'); const frozen = structuredClone(order.commerce.build.snapshot);
  await download(f, order, 'Download order confirmation', 'confirmation');
  const replay = await f.h.request('/orders', { method: 'POST', session: owner, body: f.getOrderIntent() }); assert.equal(replay.status, 200); assert.equal(replay.body.data.id, order.id);
  await editSavedAfterOrder(f, order, owner, frozen);
  const requested = await uiPost(f, order, 'Create test deposit request', 'payment-request');
  assert.equal(requested.commerce.payment.request.purpose, 'deposit'); assert.equal(requested.commerce.payment.request.amount, 4250000);
  assert.equal(await f.h.adminOffline(), true); await chapter(f, '50% parts deposit instructions; labor is assessed after arrival'); await shot(f, 'pending-deposit');
  let attempts = 0; f.h.service.setNotifier(async () => { attempts++; throw new Error('Injected test notification failure'); });
  const received = await f.h.service.createTestTransfer({ reference: requested.commerce.payment.request.reference, amount: 4250000 });
  assert.equal(received.accepted, true); assert.equal(received.state, 'deposit-received'); assert.equal(await f.h.adminOffline(), true); assert.ok(attempts > 0);
  await refresh(f, order); await panel(f, order.id).locator('[data-order-payment-state=deposit-received]').waitFor();
  const afterDeposit = await getOwned(f, order.id, owner); assertMoney(afterDeposit, 4250000, 4250000, 'deposit-received');
  assert.equal(afterDeposit.commerce.quote.accepted.laborFinalized, false); assert.equal(afterDeposit.commerce.installation.state, 'awaiting-arrival'); assert.equal(afterDeposit.commerce.build.state, 'awaiting-payment');
  assert.equal(await link(panel(f, order.id), 'Open ordered build').count(), 0); assert.equal(afterDeposit.commerce.build.approval, null);
  await chapter(f, 'Deposit verified while Admin is offline — awaiting walk-in, not fully paid'); await shot(f, 'deposit-received-admin-offline'); await download(f, order, 'Download test receipt', 'deposit-receipt');
  let deliveries = 0; f.h.service.setNotifier(async (userId, notice) => { deliveries++; return f.h.notify(userId, notice); });
  await uiPost(f, order, 'Retry system updates', 'notifications/retry'); assert.ok(deliveries > 0);
  await duplicateWebhook(f, received.transactionId, order.id, owner, 4250000);
  check(f, 'Deposit and receipt persist despite notification failure and duplicate webhook; Admin offline', { orderId: order.id, transactionId: received.transactionId, deposit: 4250000, remaining: 4250000, attempts, deliveries, adminOffline: true });
  await signout(f); owner = await signin(f, f.h.owner);
  await f.page.goto(origin + '/account?view=security', { waitUntil: 'domcontentloaded' }); const profile = account(f).locator('[data-panel=profile]'); await profile.getByLabel('Display name', { exact: true }).waitFor(); assert.equal(await profile.getByLabel('Display name', { exact: true }).inputValue(), 'Desktop integration rider'); assert.equal(await profile.getByLabel('Phone number', { exact: true }).inputValue(), '0901112222');
  check(f, 'Profile fields persist after actual logout/login');
  await f.page.goto(origin + `/account?view=orders&order=${order.id}`, { waitUntil: 'domcontentloaded' }); await panel(f, order.id).locator('[data-order-payment-state=deposit-received]').waitFor();
  await chapter(f, 'Customer signs in again; deposit and shop instructions survive'); await shot(f, 'deposit-after-relogin');
  await signout(f); const admin = await signin(f, f.h.admin); await f.page.goto(origin + '/admin/orders', { waitUntil: 'domcontentloaded' });
  await f.page.getByLabel('Order work queue', { exact: true }).selectOption('awaiting-arrival'); await f.page.getByRole('link', { name: order.id, exact: true }).first().click(); await panel(f, order.id).waitFor();
  const checkedIn = await uiAdminPost(f, order, 'Check in customer at shop', 'installation-action'); assert.equal(checkedIn.commerce.installation.state, 'received');
  assert.equal(await button(panel(f, order.id), 'Start installation').isDisabled(), true);
  await chapter(f, 'Staff finds the walk-in order and checks in the bike'); await shot(f, 'staff-check-in');
  const quoteForm = panel(f, order.id).locator('details').filter({ has: f.page.getByText('Propose a quote adjustment', { exact: true }) }); await quoteForm.locator('summary').click();
  await quoteForm.getByLabel('Installation labor assessed at shop', { exact: true }).fill('200000'); await quoteForm.getByLabel('Reason for this proposal', { exact: true }).fill('TEST labor assessment: 200000 VND, customer consent required.');
  const proposed = await uiAdminPost(f, order, 'Send quote proposal for customer acceptance', 'quote-proposal');
  assert.equal(proposed.commerce.quote.accepted.total, 8500000); assertMoney(proposed, 4250000, 4250000, 'balance-due');
  assert.equal(proposed.commerce.quote.proposals.at(-1).total, 8700000); assert.equal(proposed.commerce.quote.proposals.at(-1).state, 'pending');
  await chapter(f, 'Unaccepted labor proposal does not increase the amount due'); await shot(f, 'labor-proposed-unaccepted');
  // The customer's real Sign out above revoked that specific session. Create a
  // fresh backend-authenticated session before actor switching; never reuse it.
  owner = await f.h.authenticate('login', f.h.owner.email);
  await role(f, owner, `/account?view=orders&order=${order.id}`); const accepted = await uiPost(f, order, 'Accept updated quote', 'quote-decision');
  assert.equal(accepted.commerce.quote.accepted.total, 8700000); assert.equal(accepted.commerce.quote.accepted.laborFinalized, true);
  assertMoney(accepted, 4250000, 4450000, 'balance-due'); assert.equal(accepted.commerce.payment.requiresReconciliation, false);
  assert.deepEqual(accepted.commerce.build.snapshot, frozen);
  await chapter(f, 'Customer accepts TEST labor: total 8.7M, remaining 4.45M'); await shot(f, 'labor-accepted');
  await role(f, admin, `/admin/orders/${order.id}`); const started = await uiAdminPost(f, order, 'Start installation', 'installation-action'); assert.equal(started.commerce.installation.state, 'in-progress');
  await chapter(f, 'Staff starts the accepted installation work'); await shot(f, 'installation-in-progress');
  const completed = await uiAdminPost(f, order, 'Mark installation work complete', 'installation-action'); assert.equal(completed.commerce.installation.state, 'work-completed');
  await role(f, owner, `/account?view=orders&order=${order.id}`); const balance = await uiPost(f, order, 'Create test balance request', 'payment-request');
  assert.equal(balance.commerce.payment.request.amount, 4450000); assert.equal(balance.commerce.payment.request.purpose, 'balance');
  await chapter(f, 'Work complete; backend requests the accepted remaining balance'); await shot(f, 'balance-request');
  const settled = await f.h.service.createTestTransfer({ reference: balance.commerce.payment.request.reference, amount: 4450000 }); assert.equal(settled.state, 'verified');
  await refresh(f, order); await panel(f, order.id).locator('[data-order-payment-state=verified]').waitFor();
  await duplicateWebhook(f, settled.transactionId, order.id, owner, 8700000); const paid = await getOwned(f, order.id, owner); assertMoney(paid, 8700000, 0, 'verified');
  await chapter(f, 'Full net TEST payment is verified independently from handover'); await shot(f, 'balance-verified'); await download(f, order, 'Download test receipt', 'final-receipt');
  await role(f, admin, `/admin/orders/${order.id}`); const handed = await uiAdminPost(f, order, 'Hand over motorcycle', 'installation-action'); assert.equal(handed.commerce.installation.state, 'handed-over');
  for (const label of ['Approve ordered build', 'Start build preparation', 'Release ordered build']) await uiAdminPost(f, order, label, 'build-action');
  await panel(f, order.id).locator('[data-order-build-state=released]').waitFor(); await chapter(f, 'Actual staff handover and reviewed digital configuration release'); await shot(f, 'admin-handover-release');
  await role(f, owner, `/account?view=orders&order=${order.id}`); await panel(f, order.id).locator('[data-order-build-state=released]').waitFor();
  const final = await getOwned(f, order.id, owner); assert.deepEqual(final.commerce.build.snapshot, frozen); assert.equal(final.commerce.build.releasedBy.type, 'admin'); assert.equal(final.commerce.build.releasedBy.id, f.h.admin.id);
  assert.equal(final.commerce.installation.handedOverBy.actorId, f.h.admin.id); assert.ok(final.commerce.notifications.every(value => value.sender === 'DTH system'));
  await chapter(f, 'Customer reads persisted bill, staff actions and DTH system updates'); await shot(f, 'customer-final');
  await link(panel(f, order.id), 'Open ordered build').click(); await f.page.locator(`[data-order-build="${order.id}"]`).waitFor();
  await rendered(f, '.dth-order-build-stage', '[data-hotspots233][data-ready=true]', 'Exact released order vehicle renders');
  assert.equal(await f.page.locator('.dth-order-build-stage canvas').count(), 1);
  await chapter(f, 'Original immutable ordered vehicle opens'); await shot(f, 'ordered-build-vehicle');
  await button(f.page, 'Inspect Sandbox reviewed shock').click();
  await f.page.waitForFunction(() => [...document.querySelectorAll('.dth-order-build aside button')].some(button => button.textContent === 'Inspect Sandbox reviewed shock' && button.getAttribute('aria-pressed') === 'true'));
  await rendered(f, '.dth-order-build-stage', '.dth-order-build-stage .dth-presentation-view21[data-ready=true]', 'Exact released order part renders separately');
  assert.equal(await f.page.locator('.dth-order-build-stage canvas').count(), 1);
  const canvasBox = await f.page.locator('.dth-order-build-stage canvas').boundingBox();
  await f.page.mouse.move(canvasBox.x + canvasBox.width * .45, canvasBox.y + canvasBox.height * .5); await f.page.mouse.down();
  await f.page.mouse.move(canvasBox.x + canvasBox.width * .58, canvasBox.y + canvasBox.height * .55, { steps: 12 }); await f.page.mouse.up();
  await chapter(f, 'Actual ordered part inspection uses one existing renderer'); await shot(f, 'ordered-build-part');
  const other = await f.h.authenticate('login', f.h.other.email); const deniedOrder = await f.h.request(`/orders/${order.id}`, { session: other }); const deniedBuild = await f.h.request(`/orders/${order.id}/build`, { session: other });
  assert.equal(deniedOrder.status, 404); assert.equal(deniedBuild.status, 404);
  const protectedFiles = [];
  for (const assetKey of ['vehicle', 'part-0']) {
    const modelURL = new URL(`/models/order-builds/${order.id}/${assetKey}.glb`, f.h.api);
    const denied = await fetch(modelURL, { headers: { Cookie: other.cookie }, signal: AbortSignal.timeout(30000) }); assert.equal(denied.status, 404); await denied.arrayBuffer();
    const served = await fetch(modelURL, { headers: { Cookie: owner.cookie }, signal: AbortSignal.timeout(60000) }); assert.equal(served.status, 200);
    const hash = createHash('sha256'); let bytes = 0; for await (const chunk of served.body) { bytes += chunk.length; hash.update(chunk); }
    const digest = hash.digest('hex'); assert.equal(digest, frozen.snapshotAssets[assetKey].sha256);
    protectedFiles.push({ assetKey, bytes, sha256: digest, foreignStatus: denied.status });
  }
  check(f, 'Protected real GLBs match exact frozen SHA-256 and deny foreign ownership', protectedFiles);
  check(f, 'Foreign order/build access denied', { order: deniedOrder.status, build: deniedBuild.status });
  await messages(f, owner, admin, other);
  check(f, 'Deposit → walk-in → accepted labor → work → balance → handover/build', { orderId: order.id, initialTotal: 8500000, deposit: 4250000, labor: 200000, finalTotal: 8700000, balance: 4450000,
    installation: final.commerce.installation, buildVersion: final.commerce.build.version, releasedBy: final.commerce.build.releasedBy });
  assert.deepEqual(f.result.errors, []); f.result.orderId = order.id; f.result.depositTransactionId = received.transactionId; f.result.balanceTransactionId = settled.transactionId;
}

async function role(f, session, destination) {
  await f.context.clearCookies(); await f.context.addCookies([{ name: 'dth_commerce_session', value: session.cookie.split('=')[1], domain: '127.0.0.1', path: '/', httpOnly: true, sameSite: 'Lax' }]);
  await f.page.goto(origin + destination, { waitUntil: 'domcontentloaded' });
}
async function getOwned(f, id, session) { const response = await f.h.request('/orders/' + id, { session }); assert.equal(response.status, 200); return response.body.data; }
function assertMoney(order, net, remaining, state) { assert.equal(order.commerce.payment.netReceived, net); assert.equal(order.commerce.payment.remaining, remaining); assert.equal(order.commerce.payment.state, state); assert.equal(order.commerce.payment.overpayment, 0); }
async function uiPost(f, order, label, suffix) {
  const [result] = await Promise.all([f.page.waitForResponse(value => value.request().method() === 'POST' && path(value.request()) === `/api/shop/orders/${order.id}/${suffix}`), button(panel(f, order.id), label).click()]);
  assert.equal(result.status(), 200); return (await result.json()).data;
}
async function uiAdminPost(f, order, label, suffix) {
  const [result] = await Promise.all([f.page.waitForResponse(value => value.request().method() === 'POST' && path(value.request()) === `/api/shop/admin/studio/orders/${order.id}/${suffix}`), button(panel(f, order.id), label).click()]);
  assert.equal(result.status(), 200); const data = (await result.json()).data;
  await panel(f, order.id).locator(`[data-order-build-state="${data.commerce.build.state}"]`).waitFor();
  await f.page.waitForFunction(() => document.querySelector('.dth-admin-heading button')?.disabled === false);
  await wait(150); return data;
}
async function duplicateWebhook(f, transactionId, orderId, session, net) {
  const { SandboxTransfer } = await import('../../backend/commerce/order-payments/models.mjs');
  await f.h.guard(); const transfer = await SandboxTransfer.findOne({ transactionId }).lean(); assert.ok(transfer?.payload);
  const envelope = f.h.service.sign(transfer.payload), webhookURL = new URL('/api/payments/test/webhook', f.h.api);
  for (let n = 0; n < 2; n++) { const duplicate = await fetch(webhookURL, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-DTH-Timestamp': envelope.timestamp, 'X-DTH-Signature': envelope.signature }, body: envelope.raw, signal: AbortSignal.timeout(30000) }); assert.equal(duplicate.status, 200); }
  const invalid = await fetch(webhookURL, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-DTH-Timestamp': envelope.timestamp, 'X-DTH-Signature': '0'.repeat(64) }, body: envelope.raw, signal: AbortSignal.timeout(30000) }); assert.equal(invalid.status, 401);
  const again = await getOwned(f, orderId, session); assert.equal(again.commerce.payment.netReceived, net);
  assert.equal(again.commerce.payment.transactions.filter(value => value.transactionId === transactionId).length, 1);
  check(f, 'Duplicate signed webhook is idempotent and invalid authentication denied', { transactionId, net, invalidSignatureStatus: invalid.status });
}

await mkdir(out, { recursive: true }); const results = []; let browser;
try {
  assert.equal((await fetch(origin, { signal: AbortSignal.timeout(10000) })).status, 200);
  browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  for (const [name, options] of [['desktop-final-laptop', { record: true }], ['desktop-final-wide', { width: 1920, height: 1080 }]]) {
    if (process.argv.includes('--laptop') && name !== 'desktop-final-laptop' || process.argv.includes('--wide') && name !== 'desktop-final-wide') continue;
    const h = await startPaymentHarness({ apiPort: 5000, parentDirectory: fileURLToPath(new URL('../../artifacts/desktop-final-20261208/owned-runs/', import.meta.url)) }); let f;
    try { f = await fixture(browser, h, name, options); if (name === 'desktop-final-wide') await targetedWide(f); else await manualJourney(f); f.result.pass = true; }
    catch (error) { if (!f) throw error; f.result.failure = { message: error.message, stack: error.stack }; await shot(f, 'failure').catch(() => {}); }
    finally {
      try { if (f) { await f.context.close(); if (f.video) { const target = join(out, name + '.webm'); await rename(await f.video.path(), target); f.result.video = target; }
        f.result.environment = { mongo: true, dbName: h.runtime.dbName, api: h.api, adminBootstrap: name === 'desktop-final-wide' ? 'Targeted refresh probe authenticates isolated admin via actual HTTP API; laptop records actual Admin UI sign-in.' : 'Registered customer promoted by explicit owned operator; actual Admin UI sign-in occurs only after deposit.' };
        await writeFile(join(out, name + '.json'), JSON.stringify(f.result, null, 2)); results.push(f.result); console.log(JSON.stringify({ name, pass: f.result.pass, failure: f.result.failure?.message })); }
      } finally { await h.close(); }
    }
  }
  await writeFile(join(out, 'acceptance.json'), JSON.stringify({ date: '2026-12-08', origin, browser: await browser.version(), scope: 'Current React/current HTTP/current real owned MongoDB; simulated private TEST payment adapter, no live funds/Atlas/providers.', results }, null, 2));
  assert.ok(results.length && results.every(result => result.pass));
} finally { await browser?.close(); }
