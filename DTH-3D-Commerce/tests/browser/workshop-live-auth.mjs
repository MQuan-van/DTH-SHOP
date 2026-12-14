/** Active Workshop UI talking to the private API/Mongo harness, without mocked API replies. */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import viteConfig from '../../frontend/vite.config.mjs';

export async function runWorkshopLiveAuth({ api, origin, cacheDir, screenshots, email, password }) {
  const backend = new URL(api), frontend = new URL(origin);
  for (const url of [backend, frontend]) {
    assert.equal(url.hostname, '127.0.0.1');
    assert.equal(url.protocol, 'http:');
    assert.ok(url.port && !['5000', '5173', '27017'].includes(url.port));
  }
  assert.ok(email.endsWith('@dth.test'));
  const require = createRequire(import.meta.url);
  const bundled = join(homedir(), '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || (existsSync(bundled) ? bundled : 'playwright'));
  const vite = await createServer({
    ...viteConfig, root: fileURLToPath(new URL('../../frontend/', import.meta.url)), cacheDir, configFile: false, envFile: false,
    define: { 'import.meta.env.VITE_STORE_MODE': '"api"', 'import.meta.env.VITE_SHOP_API_URL': '"/api/shop"' },
    server: { ...viteConfig.server, host: frontend.hostname, port: Number(frontend.port), strictPort: true, hmr: false,
      proxy: { '/api': { target: backend.origin } } },
  });
  let browser;
  const requests = [], statuses = [], errors = [];
  const pathOf = value => new URL(value.url()).pathname;
  const shell = page => page.locator('.workshop-shell');
  const form = page => shell(page).locator('.workshop-form');
  const input = (page, name) => form(page).locator(`[name="${name}"]`);
  const submit = page => form(page).locator('[type="submit"]');
  const waitAuth = (page, action) => page.waitForResponse(response => pathOf(response) === `/api/shop/auth/${action}` && response.request().method() === 'POST');
  const capture = async (page, name) => { if (screenshots) await page.screenshot({ path: join(screenshots, `${name}.png`) }); };
  try {
    await vite.listen();
    if (screenshots) await mkdir(screenshots, { recursive: true });
    browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
      args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    // Only disable unrelated remote resources and vehicle viewers. Every API response comes from Express.
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.origin !== origin || url.pathname.endsWith('.glb') ? route.abort() : route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      if (request.method() === 'POST' && pathOf(request).startsWith('/api/shop/auth/')) requests.push(pathOf(request));
    });
    page.on('response', response => {
      if (response.request().method() === 'POST' && pathOf(response).startsWith('/api/shop/auth/')) statuses.push([pathOf(response), response.status()]);
    });
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.locator('[data-dth-intro-state="complete"]').waitFor({ state: 'attached' });
    await shell(page).getByRole('button', { name: 'Enter workshop' }).click();
    await input(page, 'email').waitFor({ state: 'visible' });
    await capture(page, 'live-welcome-auth');
    await page.goto(`${origin}/login?return=%2Faccount`, { waitUntil: 'domcontentloaded' });
    await input(page, 'email').waitFor({ state: 'visible' });
    await shell(page).getByRole('button', { name: 'Create a new account', exact: true }).click();
    await submit(page).click();
    await form(page).getByText('Enter a valid email.', { exact: true }).waitFor();
    assert.equal(await input(page, 'email').evaluate(node => node === document.activeElement), true);
    await input(page, 'email').fill(email);
    await input(page, 'password').fill('short');
    await submit(page).click();
    assert.equal(await input(page, 'password').getAttribute('aria-invalid'), 'true');
    await input(page, 'password').fill(password);
    await input(page, 'confirmPassword').fill(`${password}x`);
    await submit(page).click();
    await form(page).getByText('Your passwords do not match.', { exact: true }).waitFor();
    assert.equal(await input(page, 'confirmPassword').evaluate(node => node === document.activeElement), true);
    assert.deepEqual(requests, [], 'Invalid local credentials must not reach the API.');
    await capture(page, 'live-register-validation');
    await input(page, 'confirmPassword').fill(password);
    const registering = waitAuth(page, 'register');
    await form(page).evaluate(node => { node.requestSubmit(); node.requestSubmit(); });
    const registered = await registering;
    assert.equal(registered.status(), 201);
    const registeredUser = (await registered.json()).user;
    assert.equal(registeredUser.email, email);
    await page.waitForURL(url => url.pathname === '/account');
    await page.getByRole('navigation', { name: 'Account navigation' }).waitFor();
    await capture(page, 'live-account-registered');
    await page.getByLabel('Account options', { exact: true }).click();
    const loggingOut = waitAuth(page, 'logout');
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    assert.equal((await loggingOut).status(), 200);
    await page.goto(`${origin}/login?return=%2Faccount`, { waitUntil: 'domcontentloaded' });
    await input(page, 'email').fill(email);
    await input(page, 'password').fill(`${password}wrong`);
    const wrongLogin = waitAuth(page, 'login');
    await submit(page).click();
    assert.equal((await wrongLogin).status(), 401);
    await form(page).getByRole('alert').waitFor();
    await capture(page, 'live-login-401');
    await input(page, 'password').fill(password);
    const loggingIn = waitAuth(page, 'login');
    await form(page).evaluate(node => { node.requestSubmit(); node.requestSubmit(); });
    const loggedIn = await loggingIn;
    assert.equal(loggedIn.status(), 200);
    assert.equal((await loggedIn.json()).user.id, registeredUser.id);
    await page.waitForURL(url => url.pathname === '/account');
    const me = await context.request.get(`${origin}/api/shop/auth/me`);
    assert.equal(me.status(), 200);
    assert.equal((await me.json()).user.id, registeredUser.id);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('navigation', { name: 'Account navigation' }).waitFor();
    await capture(page, 'live-account-reloaded');
    assert.deepEqual(requests, ['/api/shop/auth/register', '/api/shop/auth/logout', '/api/shop/auth/login', '/api/shop/auth/login']);
    assert.deepEqual(errors, []);
    const result = { userId: registeredUser.id, statuses, registration: true, login: true, invalidLocalFields: true,
      wrongCredentials: true, repeatedSubmitSingleRequest: true, accountReturn: true, sessionSurvivesReload: true,
      apiReplies: 'real Express and isolated MongoDB', modelRendering: 'NOT RUN', javascriptErrors: errors };
    if (screenshots) await writeFile(join(screenshots, 'live-auth-metrics.json'), JSON.stringify(result, null, 2));
    return result;
  } finally {
    try { await browser?.close(); } finally { await vite.close(); }
  }
}
