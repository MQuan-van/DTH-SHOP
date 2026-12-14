/** Active customer UI over the isolated API and Mongo fixture from build-commerce237.mongo.test.mjs. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import viteConfig from '../../frontend/vite.config.mjs';
import { formatMoney } from '../../shared/domain.mjs';

const bagKey = 'dth.commerce.bag.v1';

export async function verifyBuildCommerce237({
  api, origin, cacheDir, owner, password, ttx, mirror, ttxLine, mirrorLine, updatePrice, expireOwner,
}) {
  const require = createRequire(import.meta.url);
  const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
  const root = fileURLToPath(new URL('../../frontend/', import.meta.url));
  const originUrl = new URL(origin);
  process.env.VITE_STORE_MODE = 'api';
  process.env.VITE_SHOP_API_URL = '/api/shop';
  const vite = await createServer({
    ...viteConfig, root, cacheDir, configFile: false, envFile: false,
    server: {
      ...viteConfig.server, host: originUrl.hostname, port: Number(originUrl.port), strictPort: true,
      proxy: { '/api': { target: new URL(api).origin } },
    },
  });
  const priceAtTransfer = 2_300_000;
  const priceAtOrder = 2_500_000;
  const finalCatalogPrice = 2_750_000;
  const ttxQuantity = ttxLine.quantity + 1;
  const checkedTotal = priceAtOrder * ttxQuantity + mirror.price * mirrorLine.quantity;
  const orderAttempts = [];
  const errors = [];
  let browser;

  try {
    await vite.listen();
    browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined });
    const context = await browser.newContext({ viewport: { width: 1366, height: 850 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const separator = owner.cookie.indexOf('=');
    await context.addCookies([{ name: owner.cookie.slice(0, separator), value: owner.cookie.slice(separator + 1), url: origin, httpOnly: true }]);
    await context.addInitScript(({ key, initialBag }) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(initialBag));
    }, { key: bagKey, initialBag: [mirrorLine] });
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== origin || url.pathname.endsWith('.glb')) return route.abort();
      if (url.pathname !== '/api/shop/orders' || request.method() !== 'POST') return route.continue();

      const attempt = { body: request.postDataJSON() };
      orderAttempts.push(attempt);
      const number = orderAttempts.length;
      if (number === 1) await updatePrice(priceAtOrder);
      if (number === 4) await expireOwner();
      const response = await route.fetch({ maxRedirects: 0 });
      attempt.status = response.status();
      attempt.result = await response.json();
      if (number === 2 && response.ok()) {
        // The order is committed. Simulate losing its response, then change the catalog before the retry.
        await updatePrice(finalCatalogPrice);
        return route.abort('failed');
      }
      return route.fulfill({ response });
    });

    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => errors.push(error.message));
    const button = (scope, name) => scope.getByRole('button', { name, exact: true });
    const partRow = page.locator('.c23-part-row').filter({ has: page.getByRole('heading', { name: ttx.name, exact: true }) });
    const bag = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), bagKey);
    const expectedBag = [mirrorLine, { ...ttxLine, quantity: ttxQuantity }];
    const assertExpectedBag = async () => assert.deepEqual(await bag(), expectedBag);
    const checkout = page.locator('[data-checkout]');

    async function enterCheckoutDetails() {
      await checkout.getByLabel('Recipient name').fill('Fixture Rider');
      await checkout.getByLabel('Phone').fill('0000000000');
      await checkout.getByLabel('Email').fill(owner.email);
      await checkout.getByLabel('Address', { exact: true }).fill('123 Test Street');
      await checkout.getByLabel('City').fill('Fixture City');
      await checkout.getByRole('checkbox', { name: /^I understand this is an FYP demonstrator/ }).check();
    }

    await page.goto(`${origin}/shop?mode=build`);
    await button(page.locator('.c23-version-switch'), 'V2').click();
    await page.getByRole('navigation', { name: 'Vehicle systems' }).getByRole('button', { name: /^Suspension/ }).click();
    await button(partRow, 'Add to build').click();
    await button(page, 'Continue building').click();
    assert.deepEqual(await bag(), [mirrorLine]);

    await button(page.locator('[data-build-save]'), 'Save build').click();
    const save = page.getByRole('dialog', { name: 'Save build' });
    await save.getByLabel('Build name').fill('Road V2');
    await button(save, 'Save build').click();
    await page.getByText('Saved Road V2 to My Builds.', { exact: true }).waitFor();
    await page.goto(`${origin}/account?view=vehicle#my-builds`);
    await page.getByRole('link', { name: 'Open in Build Studio: Road V2', exact: true }).click();
    await button(page.locator('[data-build-load]'), 'Open saved build').click();
    await button(page, 'Review build').click();
    const comparison = page.locator('[data-build-comparison]');
    await comparison.getByRole('heading', { name: 'Build comparison' }).waitFor();
    await comparison.getByText('Road V2', { exact: true }).first().waitFor();

    const transfer = page.getByRole('dialog', { name: 'Add Build to Bag' });
    await button(comparison, 'Add Build to Bag').click();
    await button(transfer, 'Cancel').click();
    assert.deepEqual(await bag(), [mirrorLine]);

    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await button(comparison, 'Add Build to Bag').click();
    await transfer.getByText(`${formatMoney(ttx.price)} / item`, { exact: true }).waitFor();
    await updatePrice(priceAtTransfer);
    await button(transfer, 'Confirm transfer').click({ trial: true });
    await button(transfer, 'Confirm transfer').evaluate(node => { node.click(); node.click(); });
    await transfer.getByText(`${formatMoney(priceAtTransfer)} / item`, { exact: true }).waitFor();
    assert.deepEqual(await bag(), [mirrorLine]);
    await button(transfer, 'Confirm transfer').click();
    const drawer = page.locator('[data-cart-dialog][open]');
    const ttxRow = drawer.locator(`[data-cart-key="${ttx.id}:${ttxLine.vehicleId}"]`);
    const mirrorRow = drawer.locator(`[data-cart-key="${mirror.id}:${mirrorLine.vehicleId}"]`);
    await ttxRow.getByText('Yamaha NVX V2', { exact: true }).waitFor();
    await mirrorRow.getByText('Yamaha NVX V3', { exact: true }).waitFor();
    assert.deepEqual(await bag(), [mirrorLine, ttxLine]);

    await button(ttxRow, `Increase ${ttx.name}`).click();
    await button(drawer, 'Close bag').click();
    await button(comparison, 'Add Build to Bag').click();
    await transfer.getByText(`Keep ${ttxQuantity} in bag`, { exact: true }).waitFor();
    await button(transfer, 'Confirm transfer').click();
    await ttxRow.getByText('Yamaha NVX V2', { exact: true }).waitFor();
    await assertExpectedBag();

    await drawer.getByRole('link', { name: /Review bag.*checkout/i }).click();
    const fullBag = page.locator('[data-full-cart]');
    await button(fullBag, 'Review order').click();
    await fullBag.getByRole('checkbox', { name: /^I understand this is a demonstration/ }).check();
    await button(fullBag, 'Continue to checkout').click();
    await enterCheckoutDetails();
    await checkout.getByText('Yamaha NVX V2', { exact: true }).waitFor();
    await checkout.getByText('Yamaha NVX V3', { exact: true }).waitFor();

    await button(checkout, 'Place demo order').click({ trial: true });
    await button(checkout, 'Place demo order').evaluate(node => { node.click(); node.click(); });
    await checkout.getByText(/Your bag has been kept/).waitFor();
    assert.equal(orderAttempts[0].status, 409);
    await assertExpectedBag();
    await checkout.getByText(formatMoney(checkedTotal), { exact: true }).first().waitFor();
    await button(checkout, 'Place demo order').click();
    await button(checkout, 'Retry demo order').click();
    await page.getByRole('heading', { name: 'Your demo order is confirmed.' }).waitFor();
    assert.deepEqual(orderAttempts.map(attempt => attempt.status), [409, 201, 200]);
    assert.notEqual(orderAttempts[0].body.idempotencyKey, orderAttempts[1].body.idempotencyKey);
    assert.deepEqual(orderAttempts[1].body, orderAttempts[2].body);
    const orderId = orderAttempts[1].result.data.id;
    assert.equal(orderAttempts[2].result.data.id, orderId);
    assert.equal(new URL(page.url()).searchParams.get('order'), orderId);
    assert.deepEqual(await bag(), []);
    await page.getByText(orderId, { exact: true }).waitFor();
    await page.getByText(formatMoney(checkedTotal), { exact: true }).waitFor();
    const orderedParts = page.getByRole('list', { name: 'Ordered parts' });
    await orderedParts.getByText('Yamaha NVX V2', { exact: true }).waitFor();
    await orderedParts.getByText('Yamaha NVX V3', { exact: true }).waitFor();

    await page.getByRole('link', { name: 'View my orders', exact: true }).click();
    await page.getByRole('heading', { name: 'Orders', exact: true }).waitFor();
    await page.getByRole('button', { name: new RegExp(orderId) }).click();
    await page.getByRole('heading', { name: 'Order detail', exact: true }).waitFor();
    await page.getByText(formatMoney(checkedTotal), { exact: true }).first().waitFor();

    // Exercise the existing sign-in gate after a real checkout 401 in the same tab.
    await page.evaluate(({ key, lines }) => localStorage.setItem(key, JSON.stringify(lines)), { key: bagKey, lines: [ttxLine] });
    await page.goto(`${origin}/checkout`);
    await enterCheckoutDetails();
    await button(checkout, 'Place demo order').click();
    const login = page.locator('form').filter({ has: page.getByLabel('Password', { exact: true }) });
    await login.getByLabel('Password', { exact: true }).waitFor();
    assert.equal(orderAttempts.at(-1).status, 401);
    assert.equal(new URL(page.url()).pathname, '/checkout');
    assert.deepEqual(await bag(), []);
    await login.getByLabel('Email', { exact: true }).fill(owner.email);
    await login.getByLabel('Password', { exact: true }).fill(password);
    await button(login, 'Sign in').click();
    await checkout.getByText('Yamaha NVX V2', { exact: true }).waitFor();
    assert.deepEqual(await bag(), [ttxLine]);
    const renewed = await context.request.get(`${origin}/api/shop/auth/me`);
    assert.equal(renewed.status(), 200);
    const { csrf, user } = await renewed.json();
    assert.equal(user.id, owner.id);
    const authCookie = (await context.cookies(origin)).find(cookie => cookie.name === owner.cookie.slice(0, separator));
    assert.ok(authCookie);
    const renewedSession = { id: user.id, csrf, cookie: `${authCookie.name}=${authCookie.value}` };
    assert.deepEqual(errors, []);
    return { orderId, total: checkedTotal, ttxQuantity, renewedSession };
  } finally {
    try { await browser?.close(); } finally { await vite.close(); }
  }
}
