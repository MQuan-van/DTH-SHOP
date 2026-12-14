/** Browser acceptance over the disposable Mongo/API stack in saved-builds236.mongo.test.mjs. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

export async function verifySavedBuildBrowsers236({ base, pcCookie, laptopCookie, part, vehicleId }) {
  const require = createRequire(import.meta.url);
  const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
  const frontend = fileURLToPath(new URL('../../frontend/', import.meta.url));
  const origin = 'http://127.0.0.1:5236';
  const bagKey = 'dth.commerce.bag.v1';
  const initialBag = [{ productId: part.id, vehicleId, quantity: 2 }];
  process.env.VITE_STORE_MODE = 'api';
  process.env.VITE_SHOP_API_URL = '/api/shop';
  const vite = await createServer({
    root: frontend,
    configFile: `${frontend}/vite.config.mjs`,
    server: { port: 5236, strictPort: true, proxy: { '/api': { target: new URL(base).origin } } },
  });
  const errors = [];
  let browser;
  try {
    await vite.listen();
    browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined });

    async function open(cookie, viewport, bag) {
      const context = await browser.newContext({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' });
      const separator = cookie.indexOf('=');
      await context.addCookies([{ name: cookie.slice(0, separator), value: cookie.slice(separator + 1), url: origin, httpOnly: true }]);
      if (bag) await context.addInitScript(({ key, bag }) => {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(bag));
      }, { key: bagKey, bag });
      await context.route('**/*', route => {
        const url = new URL(route.request().url());
        // This acceptance run covers persistence, independent of GLB contents and WebGL support.
        return url.origin !== origin || url.pathname.endsWith('.glb') ? route.abort() : route.continue();
      });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on('pageerror', error => errors.push(error.message));
      page.on('dialog', dialog => dialog.accept());
      return page;
    }
    const pc = await open(pcCookie, { width: 1366, height: 850 }, initialBag);
    const laptop = await open(laptopCookie, { width: 390, height: 844 });
    const button = (scope, name) => scope.getByRole('button', { name, exact: true });
    const savePanel = page => page.locator('[data-build-save]');
    const loadPanel = page => page.locator('[data-build-load]');
    const partRow = page => page.locator('.c23-part-row').filter({ has: page.getByRole('heading', { name: part.name, exact: true }) });
    const suspension = page => page.getByRole('navigation', { name: 'Vehicle systems' }).getByRole('button', { name: /^Suspension/ });

    async function submit(page, action, name) {
      await button(savePanel(page), action).click();
      const dialog = page.getByRole('dialog', { name: action, exact: true });
      await dialog.getByLabel('Build name').fill(name);
      await button(dialog, action).click();
    }

    await pc.goto(`${origin}/shop?mode=build`);
    await button(pc.locator('.c23-version-switch'), 'V2').click();
    await suspension(pc).click();
    await button(partRow(pc), 'Add to build').click();
    await button(pc, 'Continue building').click();
    await submit(pc, 'Save build', 'Road V2');
    await savePanel(pc).getByText('Saved Road V2 to My Builds.', { exact: true }).waitFor();

    await laptop.goto(`${origin}/account?view=vehicle#my-builds`);
    const openRoad = laptop.getByRole('link', { name: 'Open in Build Studio: Road V2', exact: true });
    await openRoad.waitFor();
    assert.ok(await laptop.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await openRoad.click();
    await button(loadPanel(laptop), 'Open saved build').click();
    await suspension(laptop).click();
    await button(partRow(laptop), 'Remove from build').click();
    await submit(laptop, 'Save changes', 'Laptop V2');
    await savePanel(laptop).getByText('Saved Laptop V2 to My Builds.', { exact: true }).waitFor();

    await submit(pc, 'Save changes', 'Stale PC V2');
    const conflict = pc.getByRole('dialog', { name: 'Save changes' });
    await button(conflict, 'Load latest version').click();
    await loadPanel(pc).getByRole('heading', { name: 'Laptop V2' }).waitFor();
    await button(loadPanel(pc), 'Open saved build').click();
    await savePanel(pc).getByText('Revision 1', { exact: true }).waitFor();
    if (await suspension(pc).getAttribute('aria-pressed') !== 'true') await suspension(pc).click();
    await button(partRow(pc), 'Add to build').waitFor();

    await submit(pc, 'Save as new', 'Backup V2');
    await savePanel(pc).getByText('Saved Backup V2 to My Builds.', { exact: true }).waitFor();
    await laptop.goto(`${origin}/account?view=vehicle#my-builds`);
    for (const name of ['Laptop V2', 'Backup V2']) {
      await laptop.getByRole('link', { name: `Open in Build Studio: ${name}`, exact: true }).waitFor();
    }
    await button(laptop, 'Rename Backup V2').click();
    const rename = laptop.getByRole('dialog', { name: 'Rename build' });
    await rename.getByLabel('New build name').fill('Garage backup');
    await button(rename, 'Save name').click();
    const backup = laptop.getByRole('link', { name: 'Open in Build Studio: Garage backup', exact: true });
    await backup.waitFor();
    await button(laptop, 'Delete Garage backup').click();
    const deletion = laptop.getByRole('dialog', { name: 'Delete saved build?' });
    await button(deletion, 'Cancel').click();
    await backup.waitFor();
    await button(laptop, 'Delete Garage backup').click();
    await button(deletion, 'Delete build').click();
    await backup.waitFor({ state: 'hidden' });
    await laptop.getByRole('link', { name: 'Open in Build Studio: Laptop V2', exact: true }).waitFor();
    assert.deepEqual(await pc.evaluate(key => JSON.parse(localStorage.getItem(key)), bagKey), initialBag);
    assert.deepEqual(await laptop.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '[]'), bagKey), []);
    assert.deepEqual(errors, []);
  } finally {
    try { await browser?.close(); } finally { await vite.close(); }
  }
}
