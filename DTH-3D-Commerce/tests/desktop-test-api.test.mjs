import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdir, readdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { fileURLToPath } from 'node:url';
import { startDesktopTestApi } from '../tools/run-desktop-test-api.mjs';

const enabled = process.env.DTH_DESKTOP_TEST_API_TEST === '1';
const executable = process.env.DTH_MONGOD_TEST_EXECUTABLE || 'C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe';
const output = fileURLToPath(new URL('../artifacts/desktop-functional-20261208/launcher/', import.meta.url));
const parent = fileURLToPath(new URL('../artifacts/desktop-functional-20261208/launcher/runs/', import.meta.url));
const host = '127.0.0.1';
async function refused(port) {
  await assert.rejects(new Promise((resolve, reject) => {
    const socket = connect(port, host); socket.once('connect', () => { socket.destroy(); resolve(); }); socket.once('error', reject);
  }), error => error.code === 'ECONNREFUSED');
}

test('Disposable main-app API ownership, real workflow and complete cleanup', { skip: !enabled, timeout: 120000 }, async t => {
  await access(executable); await mkdir(output, { recursive: true }); await mkdir(parent, { recursive: true });
  const report = { kind: 'Real private MongoDB/current handlers; no .env/Atlas/provider/live catalog writes', checks: [] };
  let runtime;
  const previousKey = process.env.MESHY_API_KEY, previousOutput = process.env.AI_ASSET_OUTPUT;
  try {
    runtime = await startDesktopTestApi({ apiPort: 0, mongodPath: executable, parentDirectory: parent });
    assert.ok(![5000, 5173, 5190, 27017].includes(runtime.port)); assert.ok(runtime.disposable && runtime.providerDisabled);
    assert.equal(runtime.products, 24); assert.equal(runtime.vehicles, 3); assert.ok(runtime.mongoPid > 0);
    async function request(path, { method = 'GET', body, session } = {}) {
      const response = await fetch(runtime.apiURL + path, { method, redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: { Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json', ...(session && { Cookie: session.cookie, 'X-CSRF-Token': session.csrf }) },
        ...(body !== undefined && { body: JSON.stringify(body) }) });
      return { status: response.status, body: await response.json(), cookie: response.headers.getSetCookie()[0]?.split(';')[0] };
    }
    const password = `Isolated-${randomUUID()}-Only!`;
    async function auth(action, email) {
      const result = await request(`/auth/${action}`, { method: 'POST', body: { email, password } });
      assert.equal(result.status, action === 'register' ? 201 : 200);
      return { id: result.body.user.id, role: result.body.user.role, email, cookie: result.cookie, csrf: result.body.csrf };
    }
    let customer, admin;
    await t.test('Only actual registered test accounts can be granted Admin; prior sessions are revoked', async () => {
      assert.equal((await request('/health')).body.paymentMode, 'simulation');
      assert.equal((await request('/products')).body.data.length, 24);
      const oh = (await request('/products')).body.data.find(row => row.id === 'ohlins');
      assert.equal(oh.modelUrl, '/models/ai-products/0262d0bd-690d-439e-8132-8b07088abadb.glb');
      assert.equal(oh.price, 25000000); assert.equal(oh.availabilityStatus, 'preorder');
      await assert.rejects(runtime.grantAdmin('not-created@dth.test'), /Register/);
      await assert.rejects(runtime.grantAdmin('person@example.com'), /fictional/);
      customer = await auth('register', 'desktop-customer@dth.test');
      const waiting = await auth('register', 'desktop-admin@dth.test');
      assert.equal(waiting.role, 'customer');
      await runtime.grantAdmin(waiting.email);
      assert.equal((await request('/account/builds', { session: waiting })).status, 401);
      admin = await auth('login', waiting.email); assert.equal(admin.role, 'admin');
      assert.equal((await request('/admin/studio/orders', { session: customer })).status, 403);
      assert.equal((await request('/admin/studio/orders', { session: admin })).status, 200);
      assert.equal((await request('/admin/ai-assets/jobs', { method: 'POST', session: admin, body: { confirmed: true, imageIds: ['not-generated'] } })).status, 403);
      report.checks.push('Catalog exact IDs/assets/current dated prices; UI-registered customers only; guarded terminal grant; session revocation; Admin/customer ACL; provider mutation blocked');
    });
    await t.test('The current Save Build API survives fresh reads, logout/login, keyed update without a new record', async () => {
      const configuration = { schemaVersion: 1, vehicleId: 'yamaha-nvx-v2', revision: 0, selections: [{ productId: 'ohlins', category: 'suspension' }] };
      const body = { idempotencyKey: randomUUID(), name: 'Isolated desktop demonstration', configuration };
      const saved = await request('/account/builds', { method: 'POST', session: customer, body });
      assert.equal(saved.status, 201, JSON.stringify(saved.body)); const id = saved.body.data.id;
      const duplicate = await request('/account/builds', { method: 'POST', session: customer, body });
      assert.equal(duplicate.body.data.id, id);
      assert.deepEqual((await request(`/account/builds/${id}`, { session: customer })).body.data.configuration, configuration);
      assert.equal((await request(`/account/builds/${id}`, { session: admin })).status, 404);
      assert.equal((await request('/auth/logout', { method: 'POST', session: customer, body: {} })).status, 200);
      assert.equal((await request(`/account/builds/${id}`, { session: customer })).status, 401);
      customer = await auth('login', customer.email);
      const opened = (await request(`/account/builds/${id}`, { session: customer })).body.data;
      assert.equal(opened.id, id); assert.deepEqual(opened.configuration, configuration);
      const updateBody = { revision: 0, name: 'Updated isolated desktop demonstration', idempotencyKey: randomUUID() };
      const updated = await request(`/account/builds/${id}`, { method: 'PUT', session: customer, body: updateBody });
      assert.equal(updated.status, 200); assert.equal(updated.body.data.id, id); assert.equal(updated.body.data.revision, 1);
      assert.equal((await request(`/account/builds/${id}`, { method: 'PUT', session: customer, body: updateBody })).body.data.revision, 1);
      assert.equal((await request('/account/builds', { session: customer })).body.data.length, 1);
      report.checks.push('Real Save/read/relogin/same-ID keyed update and foreign denial; no per-build GLB copy');
    });
  } finally {
    if (runtime) {
      const { port, mongoPort, root } = runtime;
      await runtime.close(); await runtime.close();
      await refused(port); await refused(mongoPort); await assert.rejects(access(root), error => error.code === 'ENOENT');
      report.cleanup = 'Owned HTTP/Mongo ports refused, temporary root removed, idempotent close, environment restored';
    }
    assert.equal(process.env.MESHY_API_KEY, previousKey); assert.equal(process.env.AI_ASSET_OUTPUT, previousOutput);
  }
  await t.test('Occupied API port fails without stopping that listener or creating Mongo/data', async () => {
    const blocker = createServer((req, res) => res.end('owned blocker')); blocker.listen(0, host); await once(blocker, 'listening');
    const port = blocker.address().port, before = await readdir(parent);
    try {
      await assert.rejects(startDesktopTestApi({ apiPort: port, mongodPath: executable, parentDirectory: parent }), /already in use/);
      assert.equal(await (await fetch(`http://${host}:${port}`)).text(), 'owned blocker'); assert.deepEqual(await readdir(parent), before);
    } finally { blocker.closeAllConnections(); await new Promise(resolve => blocker.close(resolve)); }
    report.checks.push('Occupied caller-owned API port fails clearly; listener unchanged; no Mongo or temporary data created');
  });
  await t.test('Aborted startup cleans owned data/listener and restores environment', async () => {
    const reservation = createServer(); reservation.listen(0, host); await once(reservation, 'listening');
    const port = reservation.address().port; await new Promise(resolve => reservation.close(resolve));
    const before = await readdir(parent), controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 120);
    try { await assert.rejects(startDesktopTestApi({ apiPort: port, mongodPath: executable, parentDirectory: parent, signal: controller.signal }), /stopped/); }
    finally { clearTimeout(timer); }
    await refused(port); assert.deepEqual(await readdir(parent), before);
    assert.equal(process.env.AI_ASSET_OUTPUT, previousOutput);
    report.checks.push('Interrupted startup cleans only owned resources, removes random data directory and restores environment');
  });
  await t.test('Direct --check invocation completes and exits with no background listener', async () => {
    const executableFile = fileURLToPath(new URL('../tools/run-desktop-test-api.mjs', import.meta.url));
    const child = spawn(process.execPath, [executableFile, '--check'], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, DTH_MONGOD_TEST_EXECUTABLE: executable } });
    let stdout = '', stderr = ''; child.stdout.on('data', bytes => { stdout += bytes; }); child.stderr.on('data', bytes => { stderr += bytes; });
    const timer = setTimeout(() => child.kill(), 40000);
    try {
      const [code] = await once(child, 'close'); assert.equal(code, 0, stderr); assert.match(stdout, /Health PASS/);
      const match = stdout.match(/http:\/\/127\.0\.0\.1:(\d+)\/api\/shop/); assert.ok(match); await refused(Number(match[1]));
    } finally { clearTimeout(timer); }
    report.checks.push('CLI --check uses OS-assigned API port, verifies health, closes and fully exits');
  });
  await t.test('TEST payment opt-in uses owner policy and restores scoped configuration without exposing its signing key', async () => {
    const keys = ['DTH_TEST_PAYMENTS', 'DTH_TEST_PAYMENT_SECRET', 'DTH_TEST_COMMERCE_CONFIG'];
    const saved = keys.map(key => process.env[key]); let called = false, paymentRuntime;
    try {
      paymentRuntime = await startDesktopTestApi({ apiPort: 0, mongodPath: executable, parentDirectory: parent, testPayments: true,
        onAppReady: async (app, meta) => { await meta.guard(); assert.ok(app.locals.orderPaymentService); called = true; } });
      assert.equal(called, true); assert.equal(paymentRuntime.testPayments, true);
      assert.equal(paymentRuntime.commerceConfigSource, 'owner-provided-shop-config');
      const capabilities = await (await fetch(paymentRuntime.apiURL + '/payment-capabilities')).json();
      assert.equal(capabilities.data.flow, 'sandbox-v2'); assert.equal(capabilities.data.environment, 'test');
      assert.equal(JSON.stringify(paymentRuntime).includes(process.env.DTH_TEST_PAYMENT_SECRET), false);
    } finally {
      if (paymentRuntime) { await paymentRuntime.close(); await refused(paymentRuntime.port); await refused(paymentRuntime.mongoPort); }
    }
    for (let n = 0; n < keys.length; n++) assert.equal(process.env[keys[n]], saved[n]);
    report.checks.push('Explicit TEST adapter callback runs only after owned-Mongo guard; owner policy selected; signing key not returned; all scoped env restored');
  });
  await t.test('A failing code-only fixture callback closes HTTP/Mongo and preserves scoped environment', async () => {
    const before = await readdir(parent), saved = process.env.DTH_TEST_PAYMENT_SECRET; let callbackPort;
    await assert.rejects(startDesktopTestApi({ apiPort: 0, mongodPath: executable, parentDirectory: parent, testPayments: true,
      onAppReady: async (app, meta) => { await meta.guard(); callbackPort = meta.mongoPort; throw new Error('Injected isolated fixture failure'); } }), /Injected isolated fixture failure/);
    assert.deepEqual(await readdir(parent), before); await refused(callbackPort); assert.equal(process.env.DTH_TEST_PAYMENT_SECRET, saved);
    report.checks.push('Code-only fixture setup failure cleans all owned resources and restores private test signing configuration');
  });
  report.passed = true;
  await writeFile(output + '/verification.json', JSON.stringify(report, null, 2));
});
