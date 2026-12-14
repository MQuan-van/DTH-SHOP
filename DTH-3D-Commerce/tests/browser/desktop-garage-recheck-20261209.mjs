/** Narrow native-browser proof: clear/default persistence, owned real Mongo only. */
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { mkdir, readdir, rename, writeFile } from 'node:fs/promises';
import { connect } from 'node:net';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startDesktopTestApi } from '../../tools/run-desktop-test-api.mjs';

const origin = 'http://127.0.0.1:5173', output = fileURLToPath(new URL('../../artifacts/desktop-recheck-20261209/garage/', import.meta.url));
const require = createRequire(import.meta.url), modules = join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const { chromium } = require(existsSync(join(modules, 'playwright')) ? join(modules, 'playwright') : 'playwright');
const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const result = { date: '2026-12-09', pass: false, scope: 'Main React/Vite5173 -> native API5000 proxy/current handlers/owned real MongoDB. New synthetic account only; no Atlas, credentials or original asset mutation.',
  viewport: { width: 1366, height: 768 }, checks: [], chapters: [], errors: [], requests: [] };
const check = (name, value = true) => result.checks.push({ name, value });
let runtime, browser, context, page, video, started;
await mkdir(output, { recursive: true });
try {
  assert.equal((await fetch(origin, { signal: AbortSignal.timeout(10000) })).status, 200);
  runtime = await startDesktopTestApi({ apiPort: 5000, parentDirectory: fileURLToPath(new URL('../../artifacts/desktop-recheck-20261209/owned-runs/', import.meta.url)) });
  const email = 'garage-clear-recheck@dth.test', password = `Only-Test-${randomUUID()}!`;
  const registration = await fetch(runtime.apiURL + '/auth/register', { method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  assert.equal(registration.status, 201); const identity = (await registration.json()).user;
  browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  context = await browser.newContext({ viewport: result.viewport, reducedMotion: 'reduce', serviceWorkers: 'block', recordVideo: { dir: output, size: result.viewport } });
  await context.addInitScript(() => sessionStorage.setItem('dth.ignition.seen.v1', '1'));
  page = await context.newPage(); video = page.video(); started = Date.now(); page.setDefaultTimeout(30000);
  page.on('pageerror', error => result.errors.push(error.message));
  page.on('response', response => { const url = new URL(response.url()); if (url.origin === origin && url.pathname.startsWith('/api/')) result.requests.push({ method: response.request().method(), path: url.pathname, status: response.status() }); });
  await page.goto(origin + '/account', { waitUntil: 'domcontentloaded' });
  const form = page.getByRole('form', { name: 'Sign in', exact: true }); await form.waitFor();
  await form.getByLabel('Email', { exact: true }).fill(email); await form.getByLabel('Password', { exact: true }).fill(password);
  const signedIn = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/shop/auth/login');
  await button(form, 'Sign in').click(); assert.equal((await signedIn).status(), 200);
  await page.waitForURL(url => url.pathname !== '/account', { waitUntil: 'domcontentloaded' });
  await page.goto(origin + '/account', { waitUntil: 'domcontentloaded' });
  const account = page.locator('.account-a'), choices = account.getByRole('group', { name: 'Choose a vehicle to preview' });
  const selected = () => choices.locator('[aria-pressed=true]').innerText();
  const shopping = () => page.evaluate(() => JSON.parse(localStorage.getItem('dth.commerce.vehicle.v1') || 'null'));
  const readGarage = () => page.evaluate(async () => { const response = await fetch('/api/shop/account/garage', { credentials: 'same-origin' }); return { status: response.status, value: await response.json() }; });
  async function mutation(label) {
    const pending = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/shop/account/garage');
    await button(account, label).click(); const response = await pending; assert.equal(response.status(), 200); return response.json();
  }
  async function capture(name) {
    await pause(450); const path = join(output, name + '.png'); await page.screenshot({ path, mask: [page.locator('input[type=password]')] });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    result.chapters.push({ name, seconds: (Date.now() - started) / 1000 }); check('Screenshot ' + name, { path });
  }
  await button(choices, /NVX V2/).click(); const added = await mutation('Save to garage');
  if (added.garage.defaultVehicleId !== 'yamaha-nvx-v2') await mutation('Set as default');
  await button(account, 'Clear default').waitFor();
  check('Actual UI Save/default ACK', { garage: (await readGarage()).value.garage });
  // Establish a separate shopping vehicle through the real link, not storage injection.
  await button(choices, /NVX V3/).click(); await account.getByRole('link', { name: 'Shop for this vehicle', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/shop', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('dth.commerce.vehicle.v1') || 'null') === 'yamaha-nvx-v3');
  await page.goto(origin + '/account', { waitUntil: 'domcontentloaded' }); await button(choices, /NVX V2/).click();
  await button(account, 'Clear default').waitFor(); const before = await readGarage(); assert.equal(before.status, 200);
  assert.equal(before.value.garage.defaultVehicleId, 'yamaha-nvx-v2'); assert.equal(await shopping(), 'yamaha-nvx-v3');
  await capture('before-clear-default');
  const cleared = await mutation('Clear default');
  assert.equal(cleared.garage.defaultVehicleId, ''); assert.ok(cleared.garage.vehicleIds.includes('yamaha-nvx-v2'));
  assert.equal(cleared.garage.revision, before.value.garage.revision + 1); assert.match(await selected(), /NVX V2/); assert.equal(await shopping(), 'yamaha-nvx-v3');
  let read = await readGarage(); assert.equal(read.status, 200); assert.deepEqual(read.value.garage, cleared.garage);
  await capture('clear-default-ack');
  await page.reload({ waitUntil: 'domcontentloaded' }); await button(account, 'Set as default').waitFor();
  read = await readGarage(); assert.equal(read.value.garage.defaultVehicleId, ''); assert.ok(read.value.garage.vehicleIds.includes('yamaha-nvx-v2'));
  assert.match(await selected(), /NVX V2/); assert.equal(await shopping(), 'yamaha-nvx-v3');
  check('Native Clear default persists through real GET/hard reload without removing saved V2 or changing preview/shopping', { garage: read.value.garage, preview: await selected(), shopping: await shopping() });
  await capture('clear-default-after-reload');
  const restored = await mutation('Set as default'); assert.equal(restored.garage.defaultVehicleId, 'yamaha-nvx-v2');
  await page.reload({ waitUntil: 'domcontentloaded' }); await button(account, 'Clear default').waitFor();
  read = await readGarage(); assert.equal(read.value.garage.defaultVehicleId, 'yamaha-nvx-v2'); assert.ok(read.value.garage.vehicleIds.includes('yamaha-nvx-v2'));
  assert.equal(await shopping(), 'yamaha-nvx-v3'); check('Explicit Set as default restore persists after reload', { garage: read.value.garage });
  await capture('restored-default-after-reload');
  assert.deepEqual(result.errors, []); result.pass = true; result.testUserId = identity.id;
} catch (error) {
  result.failure = { message: error.message, stack: error.stack }; if (page && !page.isClosed()) await page.screenshot({ path: join(output, 'failure.png') }).catch(() => {});
} finally {
  try {
    await context?.close();
    if (video) { const path = join(output, 'garage-clear-default.webm'); await rename(await video.path(), path); result.video = path; }
  } finally {
    try { await browser?.close(); } finally { await runtime?.close(); }
  }
  await assert.rejects(new Promise((resolve, reject) => { const socket = connect(5000, '127.0.0.1'); socket.once('error', reject); socket.once('connect', () => { socket.destroy(); resolve(); }); }), error => error.code === 'ECONNREFUSED');
  const ownedRuns = await readdir(new URL('../../artifacts/desktop-recheck-20261209/owned-runs/', import.meta.url)); assert.deepEqual(ownedRuns, []);
  result.cleanup = { api5000Closed: true, ownedRunsEmpty: true, mainVite5173Retained: true };
  await writeFile(join(output, 'acceptance.json'), JSON.stringify(result, null, 2));
}
console.log(JSON.stringify({ pass: result.pass, checks: result.checks.length, failure: result.failure?.message, video: result.video }));
assert.equal(result.pass, true);
