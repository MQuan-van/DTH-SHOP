/** Garage acceptance against an isolated, intercepted API and a clean browser profile. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { formatMoney } from '../../shared/domain.mjs';
import { buildNVXDemoCatalog } from '../../shared/nvx.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.DTH_PLAYWRIGHT_MODULE || 'playwright');
const frontend = fileURLToPath(new URL('../../frontend/', import.meta.url));
const catalog = buildNVXDemoCatalog(require('../../shared/catalog.json'));
const vehicleId = 'yamaha-nvx-v2';
const garage = { vehicleIds: [vehicleId], defaultVehicleId: vehicleId, revision: 1 };
const csrf = 'fixture-csrf';
const user = {
  id: 'saved-builds-garage-fixture', email: 'garage@example.test', role: 'customer',
  garageVehicleIds: [vehicleId], garageRevision: 1, savedVehicleId: vehicleId,
  createdAt: '2026-01-01T00:00:00.000Z',
};
const product = catalog.products.find(row => row.id === 'vector-suspension');
const availableId = '10000000-0000-4000-8000-000000000001';
const missingId = '10000000-0000-4000-8000-000000000002';
const records = new Map();
function record(id, name, status, price) {
  return {
    id, name, description: '', createdAt: user.createdAt, updatedAt: user.createdAt, revision: 1,
    configuration: { schemaVersion: 1, vehicleId, revision: 1, selections: [{ productId: product.id, category: 'suspension' }] },
    catalogReview: {
      vehicleAvailable: true,
      rows: [{ productId: product.id, category: 'suspension', name: product.name, status, price }],
      total: price,
    },
  };
}
records.set(availableId, record(availableId, 'Daily NVX', 'available', 2460000));
records.set(missingId, record(missingId, 'Archived NVX', 'missing', null));

process.env.VITE_STORE_MODE = 'api';
process.env.VITE_SHOP_API_URL = '/api/shop';
const server = await createServer({
  root: frontend, configFile: `${frontend}/vite.config.mjs`,
  server: { port: 5182, strictPort: false, proxy: { '/api': { target: 'http://127.0.0.1:1' } } },
});

let browser;
try {
  await server.listen();
  const base = new URL(server.resolvedUrls.local[0]);
  browser = await chromium.launch({ executablePath: process.env.DTH_CHROMIUM_EXECUTABLE || undefined });
  const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1366, height: 850 }, serviceWorkers: 'block' });
  const writes = [];
  let failList = false;
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== base.origin || url.pathname.endsWith('.glb')) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    const method = request.method();
    const root = '/api/shop/account/builds';
    if (method === 'GET') {
      switch (url.pathname) {
        case '/api/shop/auth/me': return route.fulfill({ json: { user, csrf } });
        case '/api/shop/products': return route.fulfill({ json: { data: catalog.products } });
        case '/api/shop/vehicles': return route.fulfill({ json: { data: catalog.vehicles } });
        case '/api/shop/account/garage': return route.fulfill({ json: { user, garage } });
        case '/api/shop/account/orders': return route.fulfill({ json: { data: [], total: 0, pageSize: 10 } });
        case '/api/shop/chat/events': return route.fulfill({ status: 204 });
        case '/api/shop/chat/conversations': return route.fulfill({ json: { data: [] } });
        case '/api/shop/ai-assets/models': return route.fulfill({ json: { data: {} } });
        case root: return failList
          ? route.fulfill({ status: 503, json: { message: 'Fixture outage.' } })
          : route.fulfill({ json: { data: [...records.values()] } });
      }
    }
    if (!url.pathname.startsWith(`${root}/`)) {
      if (method !== 'GET') writes.push({ method, path: url.pathname });
      return route.fulfill({ status: 404, json: { message: 'Fixture route unavailable.' } });
    }
    const id = url.pathname.slice(root.length + 1);
    const current = records.get(id);
    if (method !== 'GET') writes.push({ method, id, body: request.postDataJSON() });
    if (!current) return route.fulfill({ status: 404, json: { message: 'Saved build not found.' } });
    if (method === 'GET') return route.fulfill({ json: { data: current } });
    assert.equal(request.headers()['x-csrf-token'], csrf);
    const { name, revision } = request.postDataJSON();
    if (revision !== current.revision) return route.fulfill({ status: 409, json: { message: 'Stale revision.' } });
    if (method === 'DELETE') {
      records.delete(id);
      return route.fulfill({ json: { data: { id } } });
    }
    assert.equal(method, 'PUT');
    const { catalogReview, ...view } = current;
    const updated = { ...view, name, revision: revision + 1, updatedAt: new Date().toISOString() };
    records.set(id, { ...updated, catalogReview });
    return route.fulfill({ json: { data: updated } });
  });

  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const go = path => page.goto(new URL(path, base).href);
  const library = page.getByRole('region', { name: 'My Builds' });
  const refresh = library.getByRole('button', { name: 'Refresh saved builds' });
  const dialog = page.getByRole('dialog');
  const heading = name => library.getByRole('heading', { name, exact: true });
  const focused = locator => locator.evaluate(node => node === document.activeElement);
  await go('/account?view=vehicle#my-builds');
  await heading('Daily NVX').waitFor();
  assert.equal(await focused(heading('My Builds')), true);
  const accountNav = page.getByRole('navigation', { name: 'Account navigation' });
  await accountNav.getByRole('link', { name: 'Garage', exact: true }).click();
  await page.getByRole('region', { name: 'Your saved vehicles' }).getByText('Default vehicle', { exact: true }).waitFor();
  await accountNav.getByRole('link', { name: 'Saved builds', exact: true }).click();
  await heading('Daily NVX').waitFor();
  assert.ok((await library.innerText()).includes(formatMoney(2460000)));
  await library.getByText('Removed from the catalog').waitFor();
  assert.equal(await library.getByRole('link', { name: 'Open in Build Studio: Daily NVX' }).getAttribute('href'), `/shop?mode=build&savedBuild=${availableId}`);

  failList = true;
  await refresh.click();
  await library.getByRole('alert').waitFor();
  await heading('Daily NVX').waitFor();
  const current = records.get(availableId);
  current.catalogReview.total = 3050000;
  current.catalogReview.rows[0].price = 3050000;
  failList = false;
  await refresh.click();
  await library.locator('.sb236-price').getByText(formatMoney(3050000), { exact: true }).waitFor();

  const rename = library.getByRole('button', { name: 'Rename Daily NVX' });
  await rename.focus();
  await page.keyboard.press('Enter');
  const input = dialog.getByLabel('New build name');
  await input.waitFor();
  assert.equal(await focused(input), true);
  await input.fill('Night shift');
  current.revision++;
  current.name = 'Laptop edit';
  await dialog.getByRole('button', { name: 'Save name' }).click();
  await dialog.getByRole('alert').getByText(/changed on another device/).waitFor();
  await dialog.getByRole('button', { name: 'Refresh build' }).click();
  await dialog.getByRole('status').getByText(/Latest revision loaded/).waitFor();
  assert.equal(await input.inputValue(), 'Night shift');
  assert.equal(await focused(dialog.getByRole('button', { name: 'Cancel', exact: true })), true);
  assert.equal(writes.length, 1);
  assert.match(await dialog.innerText(), /Laptop edit/);
  await dialog.getByRole('button', { name: 'Save name' }).click();
  await dialog.waitFor({ state: 'hidden' });
  await heading('Night shift').waitFor();
  assert.equal(await focused(library.getByRole('button', { name: 'Rename Night shift' })), true);

  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await library.locator('.sb236-record').first().evaluate(node => node.scrollWidth <= node.clientWidth + 1));
  const openButton = await library.getByRole('link', { name: 'Open in Build Studio: Night shift' }).boundingBox();
  assert.ok(openButton && openButton.height >= 44 && openButton.x >= 0 && openButton.x + openButton.width <= 391);
  await library.getByRole('button', { name: 'Delete Night shift' }).click();
  const cancel = dialog.getByRole('button', { name: 'Cancel', exact: true });
  await cancel.waitFor();
  assert.equal(await focused(cancel), true);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(writes.length, 2);
  await library.getByRole('button', { name: 'Delete Night shift' }).click();
  const fromLaptop = records.get(availableId);
  fromLaptop.name = 'Updated on laptop';
  fromLaptop.revision++;
  await dialog.getByRole('button', { name: 'Delete build', exact: true }).click();
  await dialog.getByRole('alert').waitFor();
  await dialog.getByRole('button', { name: 'Refresh build' }).click();
  await dialog.getByText('Updated on laptop', { exact: true }).waitFor();
  assert.equal(writes.length, 3);
  await dialog.getByRole('button', { name: 'Delete build', exact: true }).click();
  await library.getByRole('status').getByText('Build deleted.', { exact: true }).waitFor();
  assert.equal(await focused(heading('My Builds')), true);
  assert.deepEqual(writes.map(write => [write.method, write.body.revision]), [['PUT', 1], ['PUT', 2], ['DELETE', 3], ['DELETE', 4]]);

  await go('/account?view=vehicle&account=classic');
  await page.locator('[data-garage16]').waitFor();
  assert.equal(await page.locator('[data-garage16]').getAttribute('data-garage-default'), vehicleId);
  if (!(await library.isVisible())) await go('/account?view=vehicle#my-builds');
  await heading('Archived NVX').waitFor();
  records.clear();
  await refresh.click();
  await heading('No saved builds yet').waitFor();
  assert.equal(await library.getByRole('link', { name: 'Start a build' }).getAttribute('href'), '/shop?mode=build');
  assert.deepEqual(errors, []);
  console.log('Garage saved builds passed on desktop and 390 px mobile with intercepted API: current prices, stale references, failed refresh, rename and delete revision conflicts, keyboard focus, empty state and classic Garage.');
} finally {
  try { await browser?.close(); } finally { await server.close(); }
}
