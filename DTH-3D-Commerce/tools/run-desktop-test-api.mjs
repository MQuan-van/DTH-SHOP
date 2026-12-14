/** Opt-in disposable API for the main frontend. Never imports config/.env. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { access, lstat, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { createServer as createHttpServer } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const project = fileURLToPath(new URL('../', import.meta.url));
const artifactRoot = resolve(project, 'artifacts');
const defaultCatalog = resolve(artifactRoot, 'demo-order-loop-20261206/catalog.json');
const defaultParent = resolve(artifactRoot, 'desktop-test-api');
const defaultMongod = 'C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe';
const host = '127.0.0.1', prefix = 'run-';
const envKeys = ['NODE_ENV', 'SHOP_ORIGINS', 'AI_ASSET_INBOX', 'AI_ASSET_OUTPUT', 'MESHY_API_KEY', 'MESHY_API_BASE', 'DTH_TEST_PAYMENTS', 'DTH_TEST_PAYMENT_SECRET', 'DTH_TEST_COMMERCE_CONFIG'];
let running = false;

// Explicit opt-in fixture only. These are not DTH's real address, hours or policy.
export const DESKTOP_TEST_COMMERCE_CONFIG = Object.freeze({
  shop: { name: 'DTH ISOLATED TEST SHOP', address: 'TEST DATA — isolated local demonstration, not a real shop address',
    hours: 'TEST DATA — simulated opening hours 09:00–17:00',
    instructions: 'Bring the bike and order code. Test scenario; no appointment or immediate installation guarantee.', testOnly: true },
  deposit: { kind: 'fixed', value: 1000000, ruleId: 'fixture-fixed-1m-v1',
    disclosure: 'TEST ONLY: fixed 1,000,000 VND deposit, not a real business policy' },
  quote: { labor: 0, fees: [], discount: 0 },
});

const inside = (parent, child) => { const path = relative(parent, child); return !!path && !path.startsWith(`..${sep}`) && path !== '..' && !isAbsolute(path); };
const abortCheck = signal => { if (signal?.aborted) throw new Error('Disposable API startup stopped.'); };
async function bounded(promise, milliseconds) {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Owned process did not stop in time.')), milliseconds); })]); }
  finally { clearTimeout(timer); }
}
async function listen(server, port) {
  const ready = once(server, 'listening'); server.listen(port, host); await ready;
  return server.address().port;
}
async function closeHttp(server) {
  if (!server?.listening) return;
  const stopped = new Promise((resolveClose, reject) => server.close(error => error ? reject(error) : resolveClose()));
  server.closeAllConnections(); await bounded(stopped, 5000);
}

/** The process must have no existing mongoose connection. Tests use apiPort:0. */
export async function startDesktopTestApi({ apiPort = 5000, mongodPath = process.env.DTH_MONGOD_TEST_EXECUTABLE || defaultMongod,
  catalogFile = defaultCatalog, parentDirectory = defaultParent, signal, testPayments = false, testCommerceConfig, onAppReady } = {}) {
  if (running) throw new Error('Only one disposable API can own this process.');
  if (typeof testPayments !== 'boolean' || onAppReady !== undefined && typeof onAppReady !== 'function') throw new Error('Use explicit test payment and programmatic fixture setup options.');
  if (testCommerceConfig !== undefined && (!testPayments || !testCommerceConfig || Object.getPrototypeOf(testCommerceConfig) !== Object.prototype || JSON.stringify(testCommerceConfig).length > 8192)) throw new Error('Explicit test commerce configuration requires the simulated payment adapter.');
  if (!Number.isInteger(apiPort) || apiPort < 0 || apiPort > 65535 || [5173, 5190, 27017].includes(apiPort)) throw new Error('Choose a valid API port; the frontend and shared Mongo ports are forbidden.');
  running = true;
  const savedEnv = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
  const token = randomUUID(), dbName = `dth_desktop_test_${randomUUID().replaceAll('-', '')}`;
  let server, app, mongoose, models, child, childClosed, adminClient, root, parent, mongoPort, verified = false, ownedConnection = false, closing;
  const closed = async () => {
    if (closing) return closing;
    closing = (async () => {
      const failures = [];
      app?.locals.supportHub?.close(); app?.locals.aiAssetService?.close();
      try { await app?.locals.orderPaymentService?.close?.(); } catch (error) { failures.push(error); }
      try { await closeHttp(server); } catch (error) { failures.push(error); }
      if (ownedConnection) { try { await mongoose.disconnect(); } catch (error) { failures.push(error); } }
      if (adminClient && verified && child?.exitCode === null) {
        try { await bounded(adminClient.db('admin').command({ shutdown: 1, force: true }), 5000); } catch { /* normal shutdown closes its own socket */ }
      }
      if (adminClient) { try { await adminClient.close(); } catch (error) { failures.push(error); } }
      if (child && child.exitCode === null) {
        try { await bounded(childClosed, 5000); } catch { child.kill(); }
      }
      if (child) { try { await bounded(childClosed, 5000); } catch (error) { failures.push(error); } }
      const childStopped = !child || child.exitCode !== null || child.signalCode !== null;
      if (root && childStopped) {
        try {
          const actual = await realpath(root), info = await lstat(root);
          const marker = JSON.parse(await readFile(join(actual, 'owner.json'), 'utf8'));
          assert.equal(actual, root); assert.equal(resolve(actual, '..'), parent);
          assert.ok(inside(await realpath(artifactRoot), actual) && basename(actual).startsWith(prefix));
          assert.ok(info.isDirectory() && !info.isSymbolicLink()); assert.equal(marker.token, token); assert.equal(marker.dbName, dbName);
          await rm(actual, { recursive: true, force: true });
        } catch (error) { failures.push(error); }
      }
      if (!childStopped) failures.push(new Error('Owned Mongo is still running; its data directory was preserved.'));
      for (const key of envKeys) { if (savedEnv[key] === undefined) delete process.env[key]; else process.env[key] = savedEnv[key]; }
      running = false;
      if (failures.length) throw new AggregateError(failures, 'Disposable API cleanup requires attention; no unrelated process was stopped.');
    })();
    return closing;
  };
  const guard = async () => {
    assert.ok(verified && ownedConnection && !closing, 'Owned database is not available.');
    assert.equal(mongoose.connection.name, dbName); assert.equal(mongoose.connection.host, host); assert.equal(mongoose.connection.port, mongoPort);
    assert.ok(child?.pid && child.exitCode === null);
    assert.equal(Number((await adminClient.db('admin').command({ serverStatus: 1 })).pid), child.pid);
  };
  try {
    abortCheck(signal);
    // Reserve the requested API port first: a conflict never spawns Mongo or changes data.
    server = createHttpServer((req, res) => {
      let pathname;
      try { pathname = new URL(req.url, `http://${host}`).pathname; } catch { res.writeHead(400).end(); return; }
      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && /^\/api\/shop\/admin\/ai-assets(?:\/|$)/.test(pathname)) {
        res.writeHead(403, { 'Content-Type': 'application/json' }).end(JSON.stringify({ message: 'AI generation, preparation and publication are disabled in this disposable functional API.' })); return;
      }
      if (!app) { res.writeHead(503, { 'Content-Type': 'application/json' }).end(JSON.stringify({ message: 'Disposable API is starting.' })); return; }
      app(req, res);
    });
    const port = await listen(server, apiPort);
    assert.ok(isAbsolute(mongodPath) && /^mongod(?:\.exe)?$/i.test(basename(mongodPath)), 'Use an explicit installed mongod executable.');
    await access(mongodPath);
    await mkdir(artifactRoot, { recursive: true });
    const realArtifacts = await realpath(artifactRoot);
    const requestedParent = resolve(parentDirectory);
    assert.ok(inside(realArtifacts, requestedParent), 'Disposable files must stay under this workspace artifacts directory.');
    await mkdir(requestedParent, { recursive: true }); parent = await realpath(requestedParent);
    assert.ok(inside(realArtifacts, parent), 'A linked artifact parent escaped the workspace.');
    const catalogPath = await realpath(catalogFile);
    assert.ok(inside(realArtifacts, catalogPath), 'Use an explicit read-only catalog snapshot under workspace artifacts.');
    const catalogBytes = await readFile(catalogPath), catalog = JSON.parse(catalogBytes);
    assert.ok(Array.isArray(catalog.products) && catalog.products.length > 0 && Array.isArray(catalog.vehicles) && catalog.vehicles.length > 0, 'The dated catalog snapshot is missing products/vehicles.');
    root = await mkdtemp(join(parent, prefix)); root = await realpath(root);
    await writeFile(join(root, 'owner.json'), JSON.stringify({ token, dbName, kind: 'disposable-desktop-api' }), { flag: 'wx' });
    const dbPath = join(root, 'db'); await mkdir(dbPath);
    Object.assign(process.env, { NODE_ENV: 'test', SHOP_ORIGINS: 'http://127.0.0.1:5173,http://localhost:5173',
      AI_ASSET_INBOX: join(root, 'ai-inbox'), AI_ASSET_OUTPUT: join(root, 'ai-output'), MESHY_API_KEY: '',
      DTH_TEST_PAYMENTS: testPayments ? '1' : '0', DTH_TEST_PAYMENT_SECRET: testPayments ? randomBytes(32).toString('hex') : '',
      DTH_TEST_COMMERCE_CONFIG: testCommerceConfig === undefined ? '' : JSON.stringify(testCommerceConfig) });
    // Undefined means use the shop/policy explicitly supplied by the owner in
    // the backend module. An empty-string override would disable that config.
    if (testCommerceConfig === undefined) delete process.env.DTH_TEST_COMMERCE_CONFIG;
    delete process.env.MESHY_API_BASE;
    ({ default: mongoose } = await import('mongoose'));
    assert.equal(mongoose.connection.readyState, 0, 'Refusing to reuse an existing database connection.');
    const socket = createNetServer();
    try { mongoPort = await listen(socket, 0); } finally { if (socket.listening) await new Promise(resolveClose => socket.close(resolveClose)); }
    assert.ok(![5000, 5173, 5190, 27017].includes(mongoPort));
    child = spawn(mongodPath, ['--bind_ip', host, '--port', String(mongoPort), '--dbpath', dbPath, '--logpath', join(root, 'mongod.log'), '--quiet'], { stdio: 'ignore', windowsHide: true });
    let startupError; child.on('error', error => { startupError = error; }); childClosed = new Promise(resolveClose => child.once('close', resolveClose));
    const mongoUri = `mongodb://${host}:${mongoPort}`, deadline = Date.now() + 20000; let options;
    while (Date.now() < deadline && !startupError && child.exitCode === null) {
      abortCheck(signal);
      const probe = new mongoose.mongo.MongoClient(mongoUri, { directConnection: true, serverSelectionTimeoutMS: 600, socketTimeoutMS: 4000 });
      try { options = await probe.db('admin').command({ getCmdLineOpts: 1 }); adminClient = probe; break; }
      catch { await probe.close(); await delay(100); }
    }
    assert.ok(options && child.pid && !startupError, 'The owned temporary MongoDB could not start.');
    assert.equal(options.parsed.net.bindIp, host); assert.equal(options.parsed.net.port, mongoPort);
    assert.equal(await realpath(options.parsed.storage.dbPath), await realpath(dbPath));
    assert.equal(Number((await adminClient.db('admin').command({ serverStatus: 1 })).pid), child.pid);
    verified = true; abortCheck(signal);
    ownedConnection = true;
    await mongoose.connect(mongoUri, { dbName, directConnection: true, serverSelectionTimeoutMS: 5000 });
    await guard();
    models = await import('../backend/commerce/models.mjs');
    await Promise.all(Object.values(models).filter(model => typeof model?.init === 'function').map(model => model.init()));
    await guard(); await models.Vehicle.insertMany(catalog.vehicles); await models.Product.insertMany(catalog.products);
    const { makeApp } = await import('../backend/commerce/app.mjs');
    app = await makeApp();
    app.locals.aiAssetService.fetch = async () => { throw new Error('External providers are disabled in the disposable desktop API.'); };
    await app.locals.aiAssetService.ready(); abortCheck(signal);
    // Fixture setup is code-only and runs after verified database ownership.
    // Nothing exposes this callback or its app/service handles over HTTP.
    if (onAppReady) { await guard(); await onAppReady(app, { guard, dbName, mongoPort, root }); abortCheck(signal); }
    const info = { apiURL: `http://${host}:${port}/api/shop`, port, root, dbName, mongoPort, mongoPid: child.pid,
      products: catalog.products.length, vehicles: catalog.vehicles.length, catalogFile: relative(project, catalogPath),
      catalogSha256: createHash('sha256').update(catalogBytes).digest('hex'), disposable: true, providerDisabled: true, testPayments,
      testShopConfigured: testPayments, commerceConfigSource: !testPayments ? 'disabled' : testCommerceConfig === undefined ? 'owner-provided-shop-config' : 'explicit-test-configuration' };
    await writeFile(join(root, 'runtime.json'), JSON.stringify(info, null, 2), { flag: 'wx' });
    abortCheck(signal);
    return { ...info, close: closed, async testTransfer(reference, amount, { webhook = true } = {}) {
      if (!testPayments || !app.locals.orderPaymentService?.createTestTransfer) throw new Error('Start the disposable API with --payments for simulated provider transfers.');
      if (typeof reference !== 'string' || reference.length > 100 || !Number.isSafeInteger(amount) || amount <= 0 || typeof webhook !== 'boolean') throw new Error('Use a valid test payment reference and a positive integer VND amount.');
      await guard();
      return app.locals.orderPaymentService.createTestTransfer({ reference, amount, currency: 'VND', recipient: 'DTH-TEST-ACCOUNT' }, { webhook });
    }, async grantAdmin(email) {
      const normalized = String(email || '').trim().toLowerCase();
      if (!/^[^\s@]+@dth\.test$/.test(normalized) || normalized.length > 254) throw new Error('Register a fictional @dth.test account on the main website first.');
      await guard();
      const user = await models.User.findOne({ email: normalized, disabled: false });
      if (!user) throw new Error('Register this test account on the website first. No account was created.');
      if (user.role !== 'admin') {
        user.role = 'admin'; await user.save(); await models.Session.deleteMany({ userId: user._id });
        app.locals.supportHub.disconnectUser(String(user._id));
      }
      return { email: normalized, role: 'admin', signInAgain: true };
    } };
  } catch (error) {
    try { await closed(); } catch (cleanupError) { throw new AggregateError([error, cleanupError], 'Startup failed and cleanup needs attention.'); }
    if (error.code === 'EADDRINUSE') throw new Error(`API port ${apiPort} is already in use. Reuse the correct running backend or stop only its identified task; no process was killed.`, { cause: error });
    throw error;
  }
}

async function runCli() {
  const args = process.argv.slice(2), check = args.includes('--check'), testPayments = args.includes('--payments'), testShop = args.includes('--test-shop');
  if (args.some(value => !['--check', '--payments', '--test-shop'].includes(value)) || testShop && !testPayments) throw new Error('Usage: node tools/run-desktop-test-api.mjs [--check] [--payments [--test-shop]]');
  const controller = new AbortController(); let runtime, lines, stopPromise;
  const stop = () => {
    controller.abort(); lines?.close();
    return stopPromise ||= (async () => { if (runtime) await runtime.close(); })();
  };
  const onSignal = () => { void stop().catch(error => { console.error(error.message); process.exitCode = 1; }); };
  process.once('SIGINT', onSignal); process.once('SIGTERM', onSignal);
  try {
    runtime = await startDesktopTestApi({ signal: controller.signal, apiPort: check ? 0 : 5000, testPayments,
      ...(testShop && { testCommerceConfig: structuredClone(DESKTOP_TEST_COMMERCE_CONFIG) }) });
    abortCheck(controller.signal);
    console.log(`Disposable DTH API ready: ${runtime.apiURL}`);
    console.log(`Main frontend: http://127.0.0.1:5173 — dated snapshot ${runtime.catalogFile} (${runtime.products} products / ${runtime.vehicles} vehicles).`);
    console.log('No accounts were created. Register fictional @dth.test users through the main website. Data is removed when this tool stops.');
    if (check) {
      const response = await fetch(`${runtime.apiURL}/health`, { signal: AbortSignal.timeout(5000) });
      if (!response.ok || (await response.json()).paymentMode !== 'simulation') throw new Error('Disposable API health check failed.');
      console.log('Health PASS; closing owned API, database and temporary files.'); return;
    }
    const commands = 'Commands: grant-admin email@dth.test | status | stop' + (testPayments ? ' | test-transfer REFERENCE VND_AMOUNT | test-transfer-no-webhook REFERENCE VND_AMOUNT' : '') + '. No password should be entered here.';
    console.log(commands);
    if (testPayments) console.log('TEST payment adapter enabled. Transfers are simulated and generated only by this local operator terminal; no real money is moved.');
    if (testShop) console.log('FICTIONAL test shop and fixed test deposit rule enabled. These are not a real business address, opening hours or deposit policy.');
    lines = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
    lines.on('SIGINT', onSignal);
    for await (const input of lines) {
      const command = input.trim();
      if (command === 'stop') break;
      if (command === 'status') console.log(`Disposable API ${runtime.apiURL}; only test database ${runtime.dbName}; test payments ${testPayments ? 'enabled' : 'disabled'}.`);
      else if (command.startsWith('grant-admin ')) {
        try { await runtime.grantAdmin(command.slice('grant-admin '.length)); console.log('Existing test account granted Admin. Sign out and sign in again.'); }
        catch (error) { console.error(error.message); }
      } else if (/^test-transfer(?:-no-webhook)? /.test(command)) {
        const [action, reference, rawAmount, ...extra] = command.split(/\s+/);
        try {
          if (extra.length || !/^[1-9][0-9]{0,12}$/.test(rawAmount || '')) throw new Error('Use test-transfer REFERENCE VND_AMOUNT; transfers are test-only.');
          await runtime.testTransfer(reference, Number(rawAmount), { webhook: action === 'test-transfer' });
          console.log('Simulated provider transfer recorded. Read the backend order/payment status; this command does not claim a real payment.');
        } catch (error) { console.error(error.message); }
      } else if (command) console.log(commands);
    }
  } finally {
    // A signal during startup is observed by startDesktopTestApi, whose catch closes its resources.
    if (runtime) await runtime.close();
    lines?.close(); process.removeListener('SIGINT', onSignal); process.removeListener('SIGTERM', onSignal);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  runCli().catch(error => { console.error(error.message); process.exitCode = 1; });
}
