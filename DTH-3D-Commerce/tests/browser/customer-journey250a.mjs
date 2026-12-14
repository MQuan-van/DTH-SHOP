/** Chrome acceptance against the dedicated API/Mongo harness in customer-journey250a.mongo.test.mjs. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import viteConfig from '../../frontend/vite.config.mjs';
import { formatMoney } from '../../shared/domain.mjs';

const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const link = (scope, name) => scope.getByRole('link', { name, exact: typeof name === 'string' });
const bagKey = 'dth.commerce.bag.v1';
const garagePath = '/account?view=vehicle#my-builds';
const product = page => page.locator('[data-product-detail]');
const build = page => page.locator('[data-commerce-build]');
const savePanel = page => page.locator('[data-build-save]');
const loadPanel = page => page.locator('[data-build-load]');
const comparison = page => page.locator('[data-build-comparison]');
const selected = (page, id) => comparison(page).locator(`[data-build-selection="${id}"]`);
const checkout = page => page.locator('[data-checkout]');
const bag = page => page.evaluate(key => JSON.parse(localStorage.getItem(key) || '[]'), bagKey);
const pathOf = request => new URL(request.url()).pathname;
const stockNVXV2 = '/models/nvx/nvx-v2.glb';
const productCanvas = page => page.locator('[data-product-media][data-media-state="ready"] canvas');
const stockCanvas = page => build(page).locator('[data-hotspots233][data-ready="true"] canvas[data-spatial-vehicle]');
const study = page => build(page).locator('.c23-part-study');

export async function runCustomerJourney250A({
  api, origin, cacheDir, screenshots, owner, stranger, password, ttx, alternative, mirror, v1, v2, updatePrice, expireOwner,
  built = false, realJourney = false, setAvailability,
}) {
  const serverUrl = new URL(api);
  const frontendUrl = new URL(origin);
  for (const url of [serverUrl, frontendUrl]) {
    assert.equal(url.protocol, 'http:');
    assert.equal(url.hostname, '127.0.0.1');
    assert.ok(url.port && !['5000', '5173', '27017'].includes(url.port), 'Use a separate test listener.');
    assert.ok(!url.username && !url.password, 'Fixture listener URL must have no credentials.');
  }
  assert.equal(serverUrl.pathname, '/api/shop');
  assert.equal(frontendUrl.origin, origin);
  if (built) assert.equal(serverUrl.origin, origin);
  assert.ok(owner.email.endsWith('.test') && stranger.email.endsWith('.test'));
  const require = createRequire(import.meta.url);
  const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
  const vite = !built ? await createServer({
    ...viteConfig,
    root: fileURLToPath(new URL('../../frontend/', import.meta.url)),
    cacheDir, configFile: false, envFile: false,
    define: { 'import.meta.env.VITE_STORE_MODE': '"api"', 'import.meta.env.VITE_SHOP_API_URL': '"/api/shop"' },
    server: {
      ...viteConfig.server, host: frontendUrl.hostname, port: Number(frontendUrl.port), strictPort: true, hmr: false,
      proxy: { '/api': { target: serverUrl.origin } },
    },
  }) : null;

  const initialBag = [{ productId: mirror.id, vehicleId: v1, quantity: 2 }];
  const expectedBag = [...initialBag, { productId: ttx.id, vehicleId: v2, quantity: 1 }];
  const transferPrice = ttx.price + 250_000;
  const purchasePrice = ttx.price + 500_000;
  const laterCatalogPrice = ttx.price + 750_000;
  const expectedTotal = purchasePrice + 2 * mirror.price;
  const buildName = 'TTX Road V2';
  const firstUpdateName = 'TTX Road V2 · revision one';
  const finalBuildName = 'TTX Road V2 · final';
  const orderAttempts = [];
  const errors = [];
  const evidence = [];
  const loadedModels = new Map();
  const modelRequests = new Map();
  let failSave = false;
  let holdBuilds;
  let phase = 'start isolated frontend';
  let browser;
  try {
    await vite?.listen();
    if (screenshots) await mkdir(screenshots, { recursive: true });
    browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined,
      ...((built || realJourney) && { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }) });
    async function pageFor(viewport, initialLines = null) {
      const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const models = new Set(realJourney && initialLines ? [ttx.modelUrl, stockNVXV2] : []);
      if (initialLines) await context.addInitScript(({ key, lines }) => {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(lines));
      }, { key: bagKey, lines: initialLines });
      await context.route('**/*', async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin !== origin || (url.pathname.endsWith('.glb') && !models.has(url.pathname))) return route.abort();
        if (!initialLines && holdBuilds && request.method() === 'GET' && url.pathname === '/api/shop/account/builds') {
          const pending = holdBuilds;
          holdBuilds = undefined;
          try {
            const response = await route.fetch({ maxRedirects: 0 });
            pending.loaded.resolve({ status: response.status(), records: (await response.json()).data });
            await pending.release.promise;
            return route.fulfill({ response, headers: { ...response.headers(), 'x-dth-fixture-delayed-builds': '1' } });
          } catch (error) {
            pending.loaded.reject(error);
            throw error;
          }
        }
        if (!initialLines) return route.continue();
        if (failSave && request.method() === 'PUT' && url.pathname.startsWith('/api/shop/account/builds/')) {
          failSave = false;
          return route.abort('failed');
        }
        if (url.pathname !== '/api/shop/orders' || request.method() !== 'POST') return route.continue();
        const number = orderAttempts.length + 1;
        if (number === 1) await updatePrice(purchasePrice);
        if (number === 4) await expireOwner();
        const response = await route.fetch({ maxRedirects: 0 });
        const body = request.postDataJSON();
        const result = await response.json();
        orderAttempts.push({ status: response.status(), idempotencyKey: body.idempotencyKey, id: result.data?.id, total: result.data?.total });
        if (number === 2 && response.status() === 201) {
          await updatePrice(laterCatalogPrice);
          return route.abort('failed');
        }
        return route.fulfill({ response });
      });
      const page = await context.newPage();
      modelRequests.set(page, models);
      page.setDefaultTimeout(17000);
      page.on('pageerror', error => errors.push(error.name));
      if (realJourney) page.on('response', response => {
        const path = pathOf(response.request());
        if ([ttx.modelUrl, stockNVXV2].includes(path) && response.ok()) {
          loadedModels.set(path, { status: response.status(), bytes: Number(response.headers()['content-length']) });
        }
      });
      return page;
    }

    const pc = await pageFor({ width: 1440, height: 900 }, initialBag);
    const mobile = await pageFor({ width: 390, height: 844 });
    const go = (page, path) => page.goto(origin + path, { waitUntil: 'domcontentloaded' });
    async function signIn(page, user) {
      const form = page.locator('form').filter({ has: page.getByLabel('Password', { exact: true }) });
      await form.getByLabel('Email', { exact: true }).fill(user.email);
      await form.getByLabel('Password', { exact: true }).fill(password);
      const response = page.waitForResponse(response => pathOf(response.request()) === '/api/shop/auth/login' && response.request().method() === 'POST');
      await form.getByLabel('Password', { exact: true }).press('Enter');
      assert.equal((await response).status(), 200, 'Fixture sign-in failed.');
      await form.waitFor({ state: 'detached' });
    }
    async function capture(page, label, fullPage = false) {
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      assert.ok(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches));
      if (!screenshots) return;
      const filename = `${label}.png`;
      await page.screenshot({ path: join(screenshots, filename), animations: 'disabled', fullPage, maskColor: '#748694',
        mask: [page.locator('input[type=password], input[type=email], input[autocomplete=tel]'),
          page.getByText(owner.email, { exact: false }), page.getByText('123 Test Street', { exact: false })] });
      evidence.push(filename);
    }
    async function chooseV2(page, keyboard = false) {
      const choose = button(page, 'Choose shopping vehicle');
      await (keyboard ? choose.press('Enter') : choose.click());
      const picker = page.getByRole('dialog', { name: 'Choose your Yamaha NVX' });
      const option = picker.getByRole('radio', { name: 'NVX V2', exact: true });
      await (keyboard ? option.press('Space') : option.click());
      const apply = button(picker, 'Use NVX V2');
      await (keyboard ? apply.press('Enter') : apply.click());
      await picker.waitFor({ state: 'detached' });
    }
    async function fillCheckout(page, email) {
      const view = checkout(page);
      await view.getByLabel('Recipient name').fill('Fixture Rider');
      await view.getByLabel('Phone').fill('0000000000');
      await view.getByLabel('Email').fill(email);
      await view.getByLabel('Address', { exact: true }).fill('123 Test Street');
      await view.getByLabel('City').fill('Fixture City');
      await view.getByRole('checkbox', { name: /^I understand this is an FYP demonstrator/ }).check();
    }
    async function waitFor3D(canvas, label) {
      await canvas.waitFor({ timeout: 90_000 });
      assert.equal(await canvas.count(), 1, `${label} has one visible 3D canvas`);
      const { default: sharp } = await import('sharp');
      const frame = await canvas.screenshot({ timeout: 45_000 });
      const sample = await sharp(frame).resize(40, 40, { fit: 'fill' }).removeAlpha().raw().toBuffer();
      let foreground = 0;
      for (let i = 0; i < sample.length; i += 3) {
        if (Math.abs(sample[i] - sample[0]) + Math.abs(sample[i + 1] - sample[1]) + Math.abs(sample[i + 2] - sample[2]) > 72) foreground++;
      }
      assert.ok(foreground > 16, `${label} rendered visible pixels over its background`);
    }
    async function reviewBuild(page, item) {
      await button(build(page), 'Review build').click();
      await selected(page, item.id).waitFor();
      assert.equal(await selected(page, item.id).count(), 1);
      assert.equal(await comparison(page).getByText(/^Installed$/i).count(), 0);
    }
    async function save(page, action, name, status) {
      await button(savePanel(page), action).click();
      const modal = page.getByRole('dialog', { name: action, exact: true });
      await modal.getByLabel('Build name').fill(name);
      const response = status && page.waitForResponse(r => /^\/api\/shop\/account\/builds(?:\/[^/]+)?$/.test(pathOf(r.request()))
        && ['POST', 'PUT'].includes(r.request().method()));
      await button(modal, action).click();
      if (!response) return modal;
      const result = await response;
      assert.equal(result.status(), status, `${action} returned the wrong status.`);
      if (result.ok()) await savePanel(page).getByText(`Saved ${name} to My Builds.`, { exact: true }).waitFor();
      return result.ok() ? (await result.json()).data : modal;
    }
    async function replacePart(page, from, to, cancelFirst = false) {
      const suspension = button(build(page).getByRole('navigation', { name: 'Vehicle systems' }), /^Suspension/);
      if (await suspension.getAttribute('aria-pressed') !== 'true') await suspension.click();
      const row = build(page).locator('.c23-part-row').filter({ has: page.getByRole('heading', { name: to.name, exact: true }) });
      await link(row, 'Details').click();
      const add = button(product(page), 'Add to build');
      await add.click();
      const dialog = page.getByRole('dialog', { name: 'Replace selected part?' });
      await dialog.getByText(from.name, { exact: true }).waitFor();
      await dialog.getByText(to.name, { exact: true }).waitFor();
      if (cancelFirst) {
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'detached' });
        assert.ok(await add.evaluate(element => document.activeElement === element));
        assert.equal(await link(product(page), 'View build').count(), 0);
        await add.click();
      }
      await button(dialog, 'Replace part').click();
      await link(product(page), 'View build').click();
      await savePanel(page).waitFor();
    }

    phase = 'sign in, choose NVX and select TTX on Product';
    const shop = '/shop?mode=shop&view=grid&category=suspension&q=Ohlins';
    await go(pc, `/login?return=${encodeURIComponent(shop)}`);
    await signIn(pc, owner);
    await pc.waitForURL(origin + shop);
    await chooseV2(pc, true);
    await link(pc.getByRole('article', { name: ttx.name, exact: true }), ttx.name).click();
    await product(pc).getByRole('heading', { name: ttx.name, exact: true }).waitFor();
    assert.match(await product(pc).innerText(), new RegExp(ttx.finish.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    await product(pc).getByText(formatMoney(ttx.price), { exact: true }).waitFor();
    if (built) {
      phase = 'compiled Product renders real TTX, then shows poster and retries a missing GLB';
      let failModel = false;
      const real = await browser.newContext({ storageState: await pc.context().storageState(), reducedMotion: 'reduce' });
      try {
        const page = await real.newPage();
        const storyErrors = [];
        const styles = [];
        page.on('pageerror', error => storyErrors.push(error.message));
        page.on('response', response => {
          const file = new URL(response.url()).pathname;
          if (file.endsWith('.css')) styles.push([file, response.status(), response.headers()['content-type']]);
        });
        page.on('requestfailed', request => {
          const file = new URL(request.url()).pathname;
          if (file.endsWith('.css')) styles.push([file, request.failure()?.errorText]);
        });
        await real.route('**/*', route => {
          const url = new URL(route.request().url());
          if (url.origin !== origin) return route.abort();
          if (failModel && url.pathname === ttx.modelUrl) {
            return route.continue({ url: origin + '/models/missing-release-model.glb' });
          }
          return route.continue();
        });
        await go(page, '/products/' + ttx.slug);
        const media = page.locator('[data-product-media]');
        const ready = page.locator('[data-product-media][data-media-state="ready"] canvas');
        await ready.waitFor({ timeout: 65000 });
        assert.equal(await ready.count(), 1);
        await capture(page, '00-release-real-ttx');
        failModel = true;
        await page.reload({ waitUntil: 'domcontentloaded' });
        await media.getByText(/404/).waitFor();
        await media.locator('img').first().waitFor();
        failModel = false;
        await button(media, 'Retry 3D').click();
        await ready.waitFor({ timeout: 65000 });
        phase = 'compiled Build renders the real stock NVX V2';
        const stockResponse = page.waitForResponse(response =>
          new URL(response.url()).pathname === '/models/nvx/nvx-v2.glb', { timeout: 90000 });
        await go(page, '/shop?mode=build');
        const versions = build(page).locator('.c23-version-switch');
        if (await button(versions, 'V2').getAttribute('aria-pressed') !== 'true') {
          await button(versions, 'V2').click();
        }
        assert.equal((await stockResponse).status(), 200);
        await build(page).locator('[data-hotspots233][data-ready="true"] canvas[data-spatial-vehicle]').waitFor({ timeout: 90000 });
        await capture(page, '00-release-real-nvx-v2');
        phase = 'compiled Story and catalog network error';
        for (const open of [() => go(page, '/story'), () => page.reload({ waitUntil: 'domcontentloaded' })]) {
          const blockedFont = page.waitForEvent('requestfailed', { timeout: 15000, predicate: request => {
            const url = new URL(request.url());
            return url.hostname === 'fonts.googleapis.com' && url.searchParams.get('family')?.startsWith('Space Grotesk');
          } });
          assert.equal((await open()).status(), 200);
          try {
            await blockedFont;
            await page.getByRole('article', { name: 'DTH Story', exact: true }).waitFor({ timeout: 12000 });
          } catch (error) {
            const snapshot = await page.locator('h1,[role="alert"]').allTextContents();
            throw new Error('Story failed after navigation to ' + new URL(page.url()).pathname + ' · ' +
              JSON.stringify({ snapshot: snapshot.slice(0, 5), errors: storyErrors.slice(0, 5), styles: styles.slice(-12) }), { cause: error });
          }
        }
        assert.deepEqual(storyErrors, []);
        await capture(page, '00-release-story-font-blocked');
        await real.route('**/api/shop/products', route => route.abort('failed'));
        await go(page, '/products/' + ttx.slug);
        await page.getByRole('heading', { name: 'We could not load the store.' }).waitFor();
        assert.equal(await product(page).count(), 0);
      } finally {
        await real.close();
      }
      phase = 'Product-to-Build after release asset verification';
    }
    await product(pc).locator('[data-fitment-status=compatible]').getByText('Yamaha NVX V2', { exact: true }).waitFor();
    if (realJourney) {
      phase = 'desktop real Product GLB';
      await waitFor3D(productCanvas(pc), 'Product');
      assert.ok(loadedModels.get(ttx.modelUrl)?.bytes > 0, 'Exact catalog GLB was served to the Product viewer');
      await button(product(pc), 'Image').click();
      const poster = product(pc).locator(`[data-media-state="image"] img[src="${ttx.imageUrl}"]`);
      await poster.waitFor();
      assert.ok(await poster.evaluate(async img => { await img.decode(); return img.naturalWidth > 0; }),
        'The exact catalog poster decoded in Image mode');
    } else await product(pc).locator('[data-media-state=fallback] img').waitFor();
    await capture(pc, '01-product-nvx-v2-desktop');
    await button(product(pc), 'Add to build').focus();
    await pc.keyboard.press('Enter');
    await link(product(pc), 'View build').waitFor();
    assert.ok(await button(product(pc), 'Selected for build').isDisabled());
    assert.deepEqual(await bag(pc), initialBag);
    await link(product(pc), 'View build').press('Enter');
    await reviewBuild(pc, ttx);
    await comparison(pc).locator('[data-build-view=stock]').getByText('Yamaha NVX V2', { exact: true }).waitFor();
    if (realJourney) {
      phase = 'desktop real NVX V2 and selected part';
      await waitFor3D(stockCanvas(pc), 'Build NVX V2');
      assert.ok(loadedModels.get(stockNVXV2)?.bytes > 0, 'Exact stock NVX V2 GLB was served to Build');
      await comparison(pc).scrollIntoViewIfNeeded();
    }
    await capture(pc, '02-build-selection-desktop');
    await button(comparison(pc), 'Close comparison').click();
    if (realJourney) {
      phase = 'desktop standalone part next to verified stock preview';
      const suspension = button(build(pc).getByRole('navigation', { name: 'Vehicle systems' }), /^Suspension/);
      if (await suspension.getAttribute('aria-pressed') !== 'true') await suspension.click();
      await button(build(pc), `Inspect ${ttx.name} in 3D`).click();
      await waitFor3D(study(pc).locator('.dth-presentation-view21[data-ready="true"] canvas'), 'Build TTX');
      const stock = study(pc).locator('img[data-stock-preview="rendered"]');
      await stock.waitFor();
      assert.ok(await stock.evaluate(img => img.naturalWidth > 0));
      await pc.evaluate(() => window.scrollTo(0, 0));
      await capture(pc, '02-build-part-and-stock-desktop', true);
      await button(study(pc), 'Return to vehicle').click();
      await study(pc).waitFor({ state: 'detached' });
      modelRequests.get(pc).clear();
    }

    phase = 'save real build and restore it after reloading My Builds';
    const record = await save(pc, 'Save build', buildName, 201);
    assert.equal(record.revision, 0);
    assert.equal(record.configuration.vehicleId, v2);
    assert.deepEqual(record.configuration.selections, [{ productId: ttx.id, category: 'suspension' }]);
    await link(savePanel(pc), 'My Builds').click();
    const openInGarage = link(pc, `Open in Build Studio: ${buildName}`);
    await openInGarage.waitFor();
    await pc.reload({ waitUntil: 'domcontentloaded' });
    await openInGarage.click();
    await button(loadPanel(pc), 'Open saved build').click();
    await savePanel(pc).getByRole('heading', { name: buildName, exact: true }).waitFor();
    await reviewBuild(pc, ttx);
    await capture(pc, '03-saved-build-reopened-desktop');
    await button(comparison(pc), 'Close comparison').click();
    assert.deepEqual(await bag(pc), initialBag);

    phase = 'open same revision in a separate mobile session';
    const savedPath = `/shop?mode=build&savedBuild=${record.id}`;
    await go(mobile, `/login?return=${encodeURIComponent(savedPath)}`);
    await signIn(mobile, owner);
    await mobile.waitForURL(origin + savedPath);
    await button(loadPanel(mobile), 'Open saved build').click();
    await savePanel(mobile).getByText('Revision 0', { exact: true }).waitFor();

    phase = 'replace selection, simulate save transport failure and save revision one';
    await replacePart(pc, ttx, alternative, true);
    failSave = true;
    const failed = await save(pc, 'Save changes', firstUpdateName);
    await failed.getByRole('alert').waitFor();
    await pc.keyboard.press('Escape');
    await failed.waitFor({ state: 'detached' });
    await savePanel(pc).getByText(/Revision 0.*Unsaved changes/).waitFor();
    await reviewBuild(pc, alternative);
    await button(comparison(pc), 'Close comparison').click();
    const revisionOne = await save(pc, 'Save changes', firstUpdateName, 200);
    assert.equal(revisionOne.revision, 1);
    assert.deepEqual(revisionOne.configuration.selections, [{ productId: alternative.id, category: 'suspension' }]);

    phase = 'mobile stale revision receives conflict and retains dirty draft';
    await reviewBuild(mobile, ttx);
    await button(selected(mobile, ttx.id), /^Remove/).click();
    await selected(mobile, ttx.id).waitFor({ state: 'detached' });
    await button(comparison(mobile), 'Close comparison').click();
    const conflict = await save(mobile, 'Save changes', 'Stale mobile edits', 409);
    await conflict.getByText(/A newer version is available/).waitFor();
    await capture(mobile, '04-saved-build-conflict-mobile');
    await mobile.keyboard.press('Escape');
    await conflict.waitFor({ state: 'detached' });
    await savePanel(mobile).getByText(/Revision 0.*Unsaved changes/).waitFor();
    await button(savePanel(mobile), 'Refresh saved build').click();
    await loadPanel(mobile).getByRole('heading', { name: firstUpdateName, exact: true }).waitFor();
    mobile.once('dialog', dialog => dialog.dismiss());
    await button(loadPanel(mobile), 'Open saved build').click();
    await savePanel(mobile).getByText(/Revision 0.*Unsaved changes/).waitFor();
    mobile.once('dialog', dialog => dialog.accept());
    await button(loadPanel(mobile), 'Open saved build').click();
    await savePanel(mobile).getByText('Revision 1', { exact: true }).waitFor();
    await reviewBuild(mobile, alternative);
    assert.deepEqual(await bag(mobile), []);

    phase = 'reset a separate draft and explicitly switch to another build';
    await button(comparison(mobile), 'Close comparison').press('Enter');
    const copyName = 'V2 backup fixture';
    const copy = await save(mobile, 'Save as new', copyName, 201);
    assert.notEqual(copy.id, record.id);
    mobile.once('dialog', dialog => dialog.accept());
    const reset = button(build(mobile), 'Reset build');
    await reset.press('Enter');
    assert.ok(await reset.isDisabled());
    await savePanel(mobile).getByText(/Revision 0.*Unsaved changes/).waitFor();
    await link(savePanel(mobile), 'My Builds').click();
    await link(mobile, `Open in Build Studio: ${firstUpdateName}`).click();
    await loadPanel(mobile).getByRole('heading', { name: firstUpdateName, exact: true }).waitFor();
    assert.match(await savePanel(mobile).innerText(), /V2 backup fixture\s+Revision 0\s+·\s+Unsaved changes/,
      'Opening My Builds and reviewing another saved record should retain the current draft until explicit confirmation.');
    const decline = mobile.waitForEvent('dialog');
    mobile.once('dialog', dialog => dialog.dismiss());
    await button(loadPanel(mobile), 'Open saved build').click();
    assert.match((await decline).message(), /Replace the current Build draft/);
    await savePanel(mobile).getByRole('heading', { name: copyName, exact: true }).waitFor();
    await savePanel(mobile).getByText(/Revision 0.*Unsaved changes/).waitFor();
    mobile.once('dialog', dialog => dialog.accept());
    await button(loadPanel(mobile), 'Open saved build').click();
    await savePanel(mobile).getByRole('heading', { name: firstUpdateName, exact: true }).waitFor();
    await reviewBuild(mobile, alternative);

    phase = 'save TTX revision two, re-quote Build transfer and preserve existing line';
    await replacePart(pc, alternative, ttx);
    const currentRecord = await save(pc, 'Save changes', finalBuildName, 200);
    assert.equal(currentRecord.id, record.id);
    assert.equal(currentRecord.revision, 2);
    assert.deepEqual(currentRecord.configuration.selections, [{ productId: ttx.id, category: 'suspension' }]);
    await reviewBuild(pc, ttx);
    const transfer = pc.getByRole('dialog', { name: 'Add Build to Bag' });
    const openTransfer = button(comparison(pc), 'Add Build to Bag');
    await openTransfer.click();
    await button(transfer, 'Cancel').click();
    assert.deepEqual(await bag(pc), initialBag);
    await openTransfer.click();
    await transfer.getByText(`${formatMoney(ttx.price)} / item`, { exact: true }).waitFor();
    await updatePrice(transferPrice);
    const confirm = button(transfer, 'Confirm transfer');
    await confirm.click({ trial: true });
    await confirm.evaluate(node => { node.click(); node.click(); });
    await transfer.getByText(`${formatMoney(transferPrice)} / item`, { exact: true }).waitFor();
    assert.deepEqual(await bag(pc), initialBag);
    await confirm.click();
    const drawer = pc.locator('[data-cart-dialog][open]');
    await drawer.locator(`[data-cart-key="${ttx.id}:${v2}"]`).waitFor();
    await drawer.locator(`[data-cart-key="${mirror.id}:${v1}"]`).waitFor();
    assert.deepEqual(await bag(pc), expectedBag);

    phase = 'server-checked bag quote and simulated checkout';
    await link(drawer, /Review bag.*checkout/i).click();
    const fullBag = pc.locator('[data-full-cart]');
    await button(fullBag, 'Review order').click();
    await fullBag.locator('[data-quote-source=api]').waitFor();
    await fullBag.getByText(formatMoney(transferPrice + 2 * mirror.price), { exact: true }).first().waitFor();
    await capture(pc, '05-bag-server-quote-desktop', realJourney);
    await fullBag.getByRole('checkbox', { name: /^I understand this is a demonstration/ }).check();
    await button(fullBag, 'Continue to checkout').click();
    if (!realJourney) await pc.setViewportSize({ width: 390, height: 844 });
    await fillCheckout(pc, owner.email);
    const placeOrder = button(checkout(pc), 'Place demo order');
    await placeOrder.click({ trial: true });
    await placeOrder.evaluate(node => { node.click(); node.click(); });
    await checkout(pc).getByText(/Your bag has been kept/).waitFor();
    assert.equal(orderAttempts[0].status, 409);
    assert.deepEqual(await bag(pc), expectedBag);
    await checkout(pc).getByText(formatMoney(expectedTotal), { exact: true }).first().waitFor();
    await placeOrder.click();
    await button(checkout(pc), 'Retry demo order').click();
    await pc.getByRole('heading', { name: 'Your demo order is confirmed.' }).waitFor();
    assert.deepEqual(orderAttempts.map(attempt => attempt.status), [409, 201, 200]);
    assert.notEqual(orderAttempts[0].idempotencyKey, orderAttempts[1].idempotencyKey);
    assert.ok(orderAttempts[1].idempotencyKey && orderAttempts[1].idempotencyKey === orderAttempts[2].idempotencyKey);
    const orderId = orderAttempts[1].id;
    assert.ok(orderId && orderId === orderAttempts[2].id);
    assert.equal(orderAttempts[2].total, expectedTotal);
    assert.equal(new URL(pc.url()).searchParams.get('order'), orderId);
    assert.deepEqual(await bag(pc), []);
    await pc.getByText(formatMoney(expectedTotal), { exact: true }).waitFor();
    await capture(pc, realJourney ? '06-order-confirmation-desktop' : '06-order-confirmation-mobile');

    phase = 'historical price and Saved Build survive checkout';
    await link(pc, 'View my orders').click();
    await pc.getByRole('heading', { name: 'Orders', exact: true }).waitFor();
    await button(pc, new RegExp(orderId)).click();
    await pc.getByRole('heading', { name: 'Order detail', exact: true }).waitFor();
    await pc.getByText(formatMoney(expectedTotal), { exact: true }).first().waitFor();
    const orderDetail = new URL(pc.url()).pathname + new URL(pc.url()).search;
    if (realJourney) {
      const restoredOrder = pc.waitForResponse(response => pathOf(response.request()).endsWith(`/account/orders/${orderId}`));
      await pc.reload({ waitUntil: 'domcontentloaded' });
      assert.equal((await restoredOrder).status(), 200);
      await pc.getByText(formatMoney(expectedTotal), { exact: true }).first().waitFor();
      await pc.getByText(ttx.name, { exact: true }).waitFor();
    }
    await capture(pc, realJourney ? '07-order-history-desktop' : '07-order-history-mobile');
    await go(pc, garagePath);
    await link(pc, `Open in Build Studio: ${finalBuildName}`).waitFor();
    assert.deepEqual(await bag(pc), []);

    phase = 'real expired session provides a safe checkout return';
    await pc.evaluate(({ key, lines }) => localStorage.setItem(key, JSON.stringify(lines)), { key: bagKey, lines: [expectedBag[1]] });
    await go(pc, '/checkout');
    await fillCheckout(pc, owner.email);
    await button(checkout(pc), 'Place demo order').click();
    await pc.getByLabel('Password', { exact: true }).waitFor();
    assert.equal(orderAttempts.at(-1).status, 401);
    assert.equal(new URL(pc.url()).pathname, '/checkout');
    await signIn(pc, owner);
    await checkout(pc).getByText('Yamaha NVX V2', { exact: true }).waitFor();
    assert.deepEqual(await bag(pc), [expectedBag[1]]);

    phase = 'late saved-build response after logout and a new identity';
    await go(mobile, `/login?return=${encodeURIComponent(garagePath)}`);
    await signIn(mobile, owner);
    await mobile.waitForURL(origin + garagePath);
    await link(mobile, `Open in Build Studio: ${finalBuildName}`).waitFor();
    const signOut = button(mobile, 'Sign out');
    const hold = { loaded: Promise.withResolvers(), release: Promise.withResolvers() };
    holdBuilds = hold;
    try {
      await button(mobile, 'Refresh saved builds').click();
      const saved = await hold.loaded.promise;
      assert.equal(saved.status, 200);
      assert.ok(saved.records.some(build => build.id === record.id));
      if (!(await signOut.isVisible())) await mobile.locator('summary[aria-label="Account options"]').click();
      await signOut.click();
      await signIn(mobile, stranger);
      await mobile.waitForURL(origin + garagePath);
      const empty = mobile.getByRole('heading', { name: 'No saved builds yet', exact: true });
      await empty.waitFor();
      const late = mobile.waitForResponse(response => response.headers()['x-dth-fixture-delayed-builds'] === '1');
      hold.release.resolve();
      assert.equal(await (await late).finished(), null);
      await mobile.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.ok(await empty.isVisible());
    } finally {
      hold.release.resolve();
    }
    assert.equal(await link(mobile, `Open in Build Studio: ${finalBuildName}`).count(), 0);
    assert.deepEqual(await bag(mobile), []);
    let mobileOrderId;
    if (realJourney) {
      phase = 'foreign Build and order are rejected in the browser';
      for (const [publicPath, expectedPath] of [[savedPath, `/account/builds/${record.id}`],
        [orderDetail, `/account/orders/${orderId}`]]) {
        const denied = mobile.waitForResponse(response => pathOf(response.request()) === '/api/shop' + expectedPath);
        await go(mobile, publicPath);
        assert.equal((await denied).status(), 404);
        await mobile.getByText(/not found|This build is unavailable/i).first().waitFor();
      }

      phase = '390px mobile Shop, vehicle selection and product preview';
      modelRequests.get(mobile).add(ttx.modelUrl);
      await go(mobile, shop);
      await chooseV2(mobile);
      await link(mobile.getByRole('article', { name: ttx.name, exact: true }), ttx.name).click();
      const media = product(mobile).locator('[data-product-media]');
      await button(media, '3D view').click();
      await waitFor3D(productCanvas(mobile), 'Mobile Product');
      await capture(mobile, '08-product-3d-mobile');
      await button(media, 'Image').click();
      await productCanvas(mobile).waitFor({ state: 'detached' });
      await button(product(mobile), 'Add to build').click();
      await link(product(mobile), 'View build').click();
      const suspension = button(build(mobile).getByRole('navigation', { name: 'Vehicle systems' }), /^Suspension/);
      if (await suspension.getAttribute('aria-pressed') !== 'true') await suspension.click();
      await button(build(mobile), `Inspect ${ttx.name} in 3D`).click();
      await waitFor3D(study(mobile).locator('.dth-presentation-view21[data-ready="true"] canvas'), 'Mobile Build TTX');
      await button(study(mobile), 'Return to vehicle').click();
      await study(mobile).waitFor({ state: 'detached' });
      modelRequests.get(mobile).clear();
      await reviewBuild(mobile, ttx);
      await button(comparison(mobile), 'Close comparison').click();
      const mobileBuild = await save(mobile, 'Save build', 'TTX Mobile V2', 201);
      assert.deepEqual(mobileBuild.configuration.selections, [{ productId: ttx.id, category: 'suspension' }]);
      await go(mobile, garagePath);
      await mobile.reload({ waitUntil: 'domcontentloaded' });
      await link(mobile, 'Open in Build Studio: TTX Mobile V2').click();
      await button(loadPanel(mobile), 'Open saved build').click();
      await reviewBuild(mobile, ttx);
      await capture(mobile, '09-build-mobile');
      const mobileTransfer = mobile.getByRole('dialog', { name: 'Add Build to Bag' });
      await button(comparison(mobile), 'Add Build to Bag').click();
      await button(mobileTransfer, 'Confirm transfer').click();
      const mobileDrawer = mobile.locator('[data-cart-dialog][open]');
      const mobileLine = mobileDrawer.locator(`[data-cart-key="${ttx.id}:${v2}"]`);
      await mobileLine.waitFor();
      await button(mobileLine, `Increase ${ttx.name}`).click();
      assert.deepEqual(await bag(mobile), [{ ...expectedBag[1], quantity: 2 }]);
      await button(mobileLine, `Decrease ${ttx.name}`).click();
      await link(mobileDrawer, /Review bag.*checkout/i).click();
      const mobileBag = mobile.locator('[data-full-cart]');
      await button(mobileBag, 'Review order').click();
      await mobileBag.locator('[data-quote-source=api]').waitFor();
      await capture(mobile, '10-bag-mobile');
      await mobileBag.getByRole('checkbox', { name: /^I understand this is a demonstration/ }).check();
      await button(mobileBag, 'Continue to checkout').click();
      await fillCheckout(mobile, stranger.email);

      phase = 'inactive part blocks mobile checkout and the bag is preserved';
      await setAvailability(false);
      try {
        await mobile.reload({ waitUntil: 'domcontentloaded' });
        await checkout(mobile).getByText(/unavailable/i).first().waitFor();
        assert.ok(await button(checkout(mobile), 'Place demo order').isDisabled());
        assert.deepEqual(await bag(mobile), [expectedBag[1]]);
      } finally { await setAvailability(true); }
      await mobile.reload({ waitUntil: 'domcontentloaded' });
      await fillCheckout(mobile, stranger.email);
      await capture(mobile, '11-checkout-mobile');
      const mobileOrder = mobile.waitForResponse(response => pathOf(response.request()) === '/api/shop/orders' && response.request().method() === 'POST');
      await button(checkout(mobile), 'Place demo order').click();
      const mobileSuccess = await mobileOrder;
      assert.equal(mobileSuccess.status(), 201);
      mobileOrderId = (await mobileSuccess.json()).data.id;
      await mobile.getByRole('heading', { name: 'Your demo order is confirmed.' }).waitFor();
      assert.deepEqual(await bag(mobile), []);
      await capture(mobile, '12-order-mobile');
    }
    assert.deepEqual(errors, []);
    const result = { orderId, total: expectedTotal, buildId: record.id, revision: currentRecord.revision, evidence,
      serverStatuses: orderAttempts.map(attempt => attempt.status), sameOwnerIndependentContexts: true,
      priceReviewedAtTransferAndCheckout: true, savedBuildPreserved: true, identitySwitch: true,
      lateBuildResponseIgnored: true, resetAndSwitchDraft: true,
      ...(realJourney && { realDesktop3D: true, mobileOrderId, mobileViewport: 390, crossAccountDenied: true, inactiveBlocked: true,
        loadedModels: Object.fromEntries(loadedModels) }) };
    if (screenshots) await writeFile(join(screenshots, 'browser-journey.json'), JSON.stringify(result, null, 2));
    return result;
  } catch (error) {
    const safe = [password, owner.email, stranger.email].filter(Boolean).reduce((message, secret) => message.replaceAll(secret, '[fixture]'), String(error.message));
    throw new Error(`Browser stage ${phase}\n${safe}`);
  } finally {
    try { await browser?.close(); } finally { await vite?.close(); }
  }
}
