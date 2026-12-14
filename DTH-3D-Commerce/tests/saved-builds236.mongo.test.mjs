/** Opt-in real HTTP test. Starts only its own verified MongoDB on an OS-assigned local port. */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { basename, dirname, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { NVX_VEHICLES } from '../shared/nvx.mjs';
import { createBuild235 } from '../shared/build-configuration235.mjs';
import { readSavedBuild236 } from '../shared/saved-builds236.mjs';

test('Saved Builds persist across sessions through the real HTTP and MongoDB stack', {
  skip: process.env.DTH_SAVED_BUILDS236_LOCAL_TEST !== '1', timeout: 120_000,
}, async t => {
  const executable = process.env.DTH_MONGOD_TEST_EXECUTABLE || 'C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe';
  assert.match(executable, /[\\/]mongod\.exe$/i);
  try { await access(executable); } catch { t.skip('Known installed mongod executable is unavailable; no download attempted.'); return; }
  const output = fileURLToPath(new URL('../artifacts/saved-builds-backend-20261206/', import.meta.url));
  await mkdir(output, { recursive: true });
  const parent = await realpath(output), prefix = 'private-mongo-';
  const assets = await mkdtemp(join(parent, prefix));
  const dbPath = join(assets, 'db'); await mkdir(dbPath);
  const dbName = `dth_sb236_test_${randomUUID().replaceAll('-', '')}`;
  const host = '127.0.0.1';
  const envKeys = ['NODE_ENV', 'SHOP_ORIGINS', 'AI_ASSET_INBOX', 'AI_ASSET_OUTPUT', 'MESHY_API_KEY', 'MESHY_API_BASE'];
  const previousEnv = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
  process.env.NODE_ENV = 'test';
  process.env.SHOP_ORIGINS = 'http://127.0.0.1:5173,http://127.0.0.1:5236';
  process.env.AI_ASSET_INBOX = join(assets, 'inbox');
  process.env.AI_ASSET_OUTPUT = join(assets, 'output');
  process.env.MESHY_API_KEY = ''; delete process.env.MESHY_API_BASE;
  const { default: mongoose } = await import('mongoose');
  const { makeApp } = await import('../backend/commerce/app.mjs');
  const { Product, Vehicle, User, SavedBuild } = await import('../backend/commerce/models.mjs');
  const password = 'Local test password only 236!';
  const vehicleId = NVX_VEHICLES[1].id;
  const part = { id: 'fixture-shock', slug: 'fixture-shock', name: 'Fixture Shock', category: 'suspension',
    description: 'Local integration test record.', price: 2_000_000, vehicleIds: [vehicleId], active: true };
  const configuration = { ...createBuild235(vehicleId), selections: [{ productId: part.id, category: part.category }] };
  let app, server, base, child, stopped, mongoAdmin, verified = false, startupError;
  const report = { kind: 'Real HTTP and private MongoDB; no .env, Atlas or pre-existing database used', checks: [] };
  function guard() {
    assert.ok(verified); assert.equal(mongoose.connection.name, dbName); assert.equal(mongoose.connection.host, host);
  }

  async function start() {
    app = await makeApp();
    await app.locals.aiAssetService.ready();
    server = await new Promise((resolve, reject) => {
      const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
      listener.once('error', reject);
    });
    base = `http://127.0.0.1:${server.address().port}/api/shop`;
    assert.ok(![5000, 5173, 5190, 27017].includes(server.address().port));
  }
  async function stop() {
    app?.locals.supportHub?.close();
    app?.locals.aiAssetService?.close();
    if (server) {
      server.closeAllConnections();
      await new Promise(resolve => server.close(resolve));
    }
    server = null;
  }
  async function request(path, { method = 'GET', body, session, headers = {} } = {}) {
    guard();
    const response = await fetch(`${base}${path}`, {
      method, redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: { Origin: 'http://127.0.0.1:5173', 'Content-Type': 'application/json',
        ...(session && { Cookie: session.cookie, 'X-CSRF-Token': session.csrf }), ...headers },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    return { status: response.status, json: await response.json(), cookie: response.headers.getSetCookie()[0]?.split(';')[0] };
  }
  async function authenticate(action, email) {
    const response = await request(`/auth/${action}`, { method: 'POST', body: { email, password } });
    assert.equal(response.status, action === 'register' ? 201 : 200, JSON.stringify(response.json));
    assert.ok(response.cookie);
    return { cookie: response.cookie, csrf: response.json.csrf, id: response.json.user.id };
  }
  const collection = '/account/builds';
  const body = { name: 'Daily V2', configuration, idempotencyKey: randomUUID() };
  const item = id => `${collection}/${id}`;
  const update = (id, session, payload) => request(item(id), { method: 'PUT', session, body: payload });
  const list = session => request(collection, { session });
  let pc, laptop, stranger, saved;

  try {
    assert.equal(mongoose.connection.readyState, 0, 'A pre-existing connection cannot be reused');
    const socket = createServer(); socket.listen(0, host); await once(socket, 'listening');
    const port = socket.address().port; await new Promise(resolve => socket.close(resolve));
    assert.ok(![5000, 5173, 5190, 27017].includes(port));
    child = spawn(executable, ['--bind_ip', host, '--port', String(port), '--dbpath', dbPath, '--logpath', join(assets, 'mongod.log'), '--quiet'], { stdio: 'ignore', windowsHide: true });
    child.on('error', error => { startupError = error; }); stopped = new Promise(resolve => child.once('close', resolve));
    const uri = `mongodb://${host}:${port}`;
    const deadline = Date.now() + 20_000; let options;
    while (Date.now() < deadline && !startupError && child.exitCode === null) {
      const probe = new mongoose.mongo.MongoClient(uri, { directConnection: true, serverSelectionTimeoutMS: 600, socketTimeoutMS: 4000 });
      try { options = await probe.db('admin').command({ getCmdLineOpts: 1 }); mongoAdmin = probe; break; }
      catch { await probe.close(); await delay(100); }
    }
    assert.ok(options && child.pid && !startupError, 'Owned temporary MongoDB must start');
    assert.equal(options.parsed.net.bindIp, host); assert.equal(options.parsed.net.port, port);
    assert.equal(await realpath(options.parsed.storage.dbPath), await realpath(dbPath));
    assert.equal(Number((await mongoAdmin.db('admin').command({ serverStatus: 1 })).pid), child.pid);
    verified = true;
    await mongoose.connect(uri, { dbName, directConnection: true, serverSelectionTimeoutMS: 5000 }); guard();
    report.mongoVersion = (await mongoAdmin.db('admin').command({ buildInfo: 1 })).version;
    report.checks.push('Owned process PID, loopback address, OS-assigned port, exact workspace dbPath and random database verified');
    await Promise.all([Product.init(), Vehicle.init(), User.init()]);
    await Vehicle.insertMany(NVX_VEHICLES);
    await Product.create(part);
    await start();
    assert.equal(await mongoose.connection.db.listCollections({ name: 'store_saved_builds' }).hasNext(), false,
      'The saved-build collection and indexes are initialized on explicit creation.');
    pc = await authenticate('register', 'pc@dth.test');
    laptop = await authenticate('login', 'pc@dth.test');
    stranger = await authenticate('register', 'other@dth.test');

    await t.test('Requires an authenticated session, trusted Origin, CSRF and bounded input', async () => {
      assert.equal((await list()).status, 401);
      assert.equal((await request(collection, { method: 'POST', body, session: pc, headers: { 'X-CSRF-Token': '' } })).status, 403);
      assert.equal((await request(collection, { method: 'POST', body, session: pc, headers: { Origin: 'https://example.test' } })).status, 403);
      for (const invalid of [
        { ...body, userId: stranger.id }, { ...body, name: 'x'.repeat(81) },
        { ...body, configuration: { ...configuration, schemaVersion: 2 } },
        { ...body, configuration: { ...configuration, vehicleId: 'unsupported' } },
        { ...body, configuration: { ...configuration, selections: [{ productId: 'missing', category: 'suspension' }] } },
      ]) {
        const response = await request(collection, { method: 'POST', session: pc, body: invalid });
        assert.ok([400, 409].includes(response.status), JSON.stringify(response.json));
      }
    });

    await t.test('A retried create saves exactly one build and a conflicting replay fails', async () => {
      const attempts = await Promise.all([pc, laptop].map(session => request(collection, { method: 'POST', session, body })));
      assert.ok(attempts.every(result => [200, 201].includes(result.status)), JSON.stringify(attempts.map(x => x.json)));
      saved = readSavedBuild236(attempts[0].json.data);
      assert.equal(attempts[1].json.data.id, saved.id);
      assert.equal(saved.revision, 0);
      assert.deepEqual(saved.configuration, configuration);
      assert.equal(await SavedBuild.countDocuments({ userId: pc.id }), 1);
      assert.equal((await request(collection, { method: 'POST', session: pc, body: { ...body, name: 'Different intent' } })).status, 409);
    });

    await t.test('The owner reads from both sessions and other accounts receive 404', async () => {
      const remote = await request(item(saved.id), { session: laptop });
      assert.equal(remote.status, 200);
      assert.equal(readSavedBuild236(remote.json.data, saved.id).catalogReview.total, part.price);
      assert.deepEqual((await list(stranger)).json.data, []);
      assert.equal((await request(item(saved.id), { session: stranger })).status, 404);
      assert.equal((await update(saved.id, stranger, { revision: 0, name: 'Other' })).status, 404);
      assert.equal((await request(item(saved.id), { method: 'DELETE', session: stranger, body: { revision: 0 } })).status, 404);
    });

    await t.test('One concurrent edit wins, survives API restart and returns current catalog prices', async () => {
      const attempts = await Promise.all([
        update(saved.id, pc, { revision: 0, name: 'PC revision' }),
        update(saved.id, laptop, { revision: 0, name: 'Laptop revision' }),
      ]);
      assert.deepEqual(attempts.map(result => result.status).sort(), [200, 409]);
      saved = readSavedBuild236(attempts.find(result => result.status === 200).json.data);
      await Product.updateOne({ id: part.id }, { $set: { price: 2_450_000 } });
      await stop();
      await start();
      const fresh = readSavedBuild236((await list(pc)).json.data[0]);
      assert.equal(fresh.name, saved.name);
      assert.equal(fresh.revision, 1);
      assert.equal(fresh.catalogReview.total, 2_450_000);
      assert.equal((await request(item(saved.id), { method: 'DELETE', session: laptop, body: { revision: 0 } })).status, 409);
    });

    await t.test('Exact keyed updates survive lost acknowledgement, concurrent retries and sign-in after API restart', async () => {
      const payload = { revision: saved.revision, idempotencyKey: randomUUID(), name: 'Edited stock V2', configuration: createBuild235(vehicleId) };
      const attempts = await Promise.all([update(saved.id, pc, payload), update(saved.id, laptop, payload)]);
      assert.ok(attempts.every(result => result.status === 200), JSON.stringify(attempts));
      assert.deepEqual(attempts[0].json, attempts[1].json);
      saved = readSavedBuild236(attempts[0].json.data);
      assert.equal(saved.revision, payload.revision + 1);
      assert.deepEqual(saved.configuration.selections, []);
      assert.equal(await SavedBuild.countDocuments({ userId: pc.id }), 1);
      const beforeReplay = await SavedBuild.findOne({ id: saved.id }).lean();
      await stop(); await start();
      pc = await authenticate('login', 'pc@dth.test');
      const replay = await update(saved.id, pc, payload);
      assert.equal(replay.status, 200);
      assert.equal(replay.json.data.id, saved.id);
      assert.equal(replay.json.data.revision, saved.revision);
      assert.deepEqual(await SavedBuild.findOne({ id: saved.id }).lean(), beforeReplay, 'Replay must not change persisted revision or updatedAt');
      assert.equal((await update(saved.id, stranger, payload)).status, 404);
      assert.equal((await update(saved.id, pc, { ...payload, name: 'Different intent' })).status, 409);
      const rejected = await update(saved.id, pc, { revision: saved.revision, idempotencyKey: randomUUID(), configuration: {
        ...configuration, selections: [{ productId: 'missing-part', category: 'suspension' }],
      } });
      assert.equal(rejected.status, 400);
      assert.deepEqual(await SavedBuild.findOne({ id: saved.id }).lean(), beforeReplay);
      const restored = await update(saved.id, pc, { revision: saved.revision, configuration });
      assert.equal(restored.status, 200); saved = readSavedBuild236(restored.json.data);
      assert.equal((await update(saved.id, pc, payload)).status, 409, 'An older keyed retry cannot acknowledge or overwrite a later legacy edit');
      assert.equal(await SavedBuild.countDocuments({ userId: pc.id }), 1);
      report.checks.push('Real keyed update receipt, concurrent exact replay, API restart/relogin, unchanged timestamps, rejection preservation and stale replay guards passed');
    });

    await t.test('Keeps inactive historical references, allows a rename and saves compatible edits', async () => {
      await Product.updateOne({ id: part.id }, { $set: { active: false } });
      const inactive = readSavedBuild236((await request(item(saved.id), { session: laptop })).json.data);
      assert.equal(inactive.catalogReview.rows[0].status, 'inactive');
      assert.equal(inactive.catalogReview.total, null);
      assert.deepEqual(inactive.configuration.selections, configuration.selections);
      const rename = await update(saved.id, laptop, { revision: inactive.revision, name: 'Historical V2' });
      assert.equal(rename.status, 200);
      const savedEdit = await update(saved.id, pc, { revision: rename.json.data.revision, configuration: createBuild235(vehicleId) });
      assert.equal(savedEdit.status, 200);
      saved = readSavedBuild236(savedEdit.json.data);
      assert.deepEqual(saved.configuration.selections, []);
      assert.equal((await request(item(saved.id), { method: 'DELETE', session: laptop, body: { revision: saved.revision } })).status, 200);
      assert.deepEqual((await list(pc)).json.data, []);
    });

    if (process.env.DTH_SAVED_BUILDS236_BROWSER === '1') {
      await t.test('Two isolated browsers save, reopen, edit, recover a conflict and keep the bag intact', async () => {
        await Product.updateOne({ id: part.id }, { $set: { active: true } });
        const { verifySavedBuildBrowsers236 } = await import('./browser/saved-builds236.mjs');
        await verifySavedBuildBrowsers236({ base, pcCookie: pc.cookie, laptopCookie: laptop.cookie, part, vehicleId });
      });
    }

    await t.test('Account deletion purges only the authenticated owner’s saved builds', async () => {
      for (const session of [pc, stranger]) {
        assert.equal((await request(collection, { method: 'POST', session, body: {
          idempotencyKey: randomUUID(), name: 'Stock V2', configuration: createBuild235(vehicleId),
        } })).status, 201);
      }
      assert.equal((await request('/auth/account', { method: 'DELETE', session: pc, body: { password } })).status, 200);
      assert.equal(await SavedBuild.countDocuments({ userId: pc.id }), 0);
      assert.equal((await list(laptop)).status, 401);
      assert.equal((await list(stranger)).json.data.length, 1);
    });
    report.checks.push('Actual authentication/CSRF/Origin, create replay, owner-only read/edit/delete, revision race, current prices, historical refs, rename/delete and owner purge passed');
    report.passed = true;
  } finally {
    try {
      await stop();
      await mongoose.disconnect();
    } finally {
      try { if (verified && child?.exitCode === null) await mongoAdmin.db('admin').command({ shutdown: 1, timeoutSecs: 0 }).catch(() => {}); }
      finally {
        await mongoAdmin?.close();
        if (child?.pid && child.exitCode === null && child.signalCode === null) child.kill();
        if (stopped) await stopped;
        const checked = await realpath(assets);
        assert.equal(dirname(checked), parent); assert.ok(basename(checked).startsWith(prefix));
        await rm(checked, { recursive: true, force: true, maxRetries: 4 });
        for (const key of envKeys) { if (previousEnv[key] === undefined) delete process.env[key]; else process.env[key] = previousEnv[key]; }
        report.cleanup = 'Owned MongoDB/API/SSE/AI asset resources stopped; exact verified workspace temporary directory removed; environment restored';
        await writeFile(join(parent, 'mongo-verification.json'), JSON.stringify(report, null, 2));
      }
    }
  }
});
