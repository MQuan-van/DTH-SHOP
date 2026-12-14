import test from 'node:test';
import assert from 'node:assert/strict';
import { makeApp } from '../backend/commerce/app.mjs';
import { Order, Product, SavedBuild, Session, User, Vehicle } from '../backend/commerce/models.mjs';
import { AIAssetService } from '../backend/commerce/ai-assets/aiAssets.service.mjs';
import { createSavedBuildService } from '../backend/commerce/saved-builds/service.mjs';
import { MAX_SAVED_BUILDS } from '../backend/commerce/saved-builds/model.mjs';
import { Conversation, supportModels } from '../backend/commerce/support/models.mjs';
import { digest, hashPassword } from '../backend/commerce/security.mjs';
import { isSavedBuildId236 } from '../shared/saved-builds236.mjs';

const vehicleId = 'yamaha-nvx-v2';
const customerId = '507f191e810c19729de860ea';
const adminId = '507f191e810c19729de860eb';
const configuration = {
  schemaVersion: 1,
  vehicleId,
  revision: 7,
  selections: [{ productId: 'ohlins-ttx', category: 'suspension' }],
};
const requestBody = { idempotencyKey: 'save-build-01', name: '  NVX TTX  ', configuration };

function query(run) {
  return {
    select() { return this; },
    sort() { return this; },
    limit() { return this; },
    read(mode) { assert.equal(mode, 'primary'); return this; },
    async lean() { return structuredClone(run()); },
    then(resolve, reject) { return this.lean().then(resolve, reject); },
  };
}

function matches(row, filter) {
  return Object.entries(filter).every(([key, value]) => {
    if (value && typeof value === 'object') {
      if (Object.hasOwn(value, '$in')) return value.$in.includes(row[key]);
      if (Object.hasOwn(value, '$exists')) return Object.hasOwn(row, key) === value.$exists;
      if (Object.hasOwn(value, '$gt')) return row[key] > value.$gt;
      if (Object.hasOwn(value, '$lte')) return row[key] <= value.$lte;
      assert.fail(`Unexpected fixture operator for ${key}`);
    }
    return row[key] === value;
  });
}

function fixture() {
  const state = {
    rows: [], indexCalls: 0, catalogReads: 0,
    users: [{ _id: customerId, disabled: false }, { _id: adminId, disabled: false }],
    products: [{ id: 'ohlins-ttx', name: 'Ohlins TTX', category: 'suspension', price: 25_000_000,
      currency: 'VND', active: true, vehicleIds: [vehicleId] }],
    vehicles: [{ id: vehicleId, make: 'Yamaha', model: 'NVX V2' }],
  };
  const ownerRows = filter => {
    assert.ok([customerId, adminId].includes(filter.userId));
    return state.rows.filter(row => matches(row, filter));
  };
  const erase = rows => {
    state.rows = state.rows.filter(row => !rows.includes(row));
    return { deletedCount: rows.length };
  };
  const catalog = key => ({
    find: filter => query(() => {
      state.catalogReads++;
      return state[key].filter(row => matches(row, filter));
    }),
  });
  return {
    state,
    SavedBuild: {
      createIndexes: async () => { state.indexCalls++; },
      find: filter => query(() => ownerRows(filter)),
      findOne: filter => query(() => ownerRows(filter)[0] || null),
      exists: filter => query(() => ownerRows(filter)[0] || null),
      deleteMany: async filter => erase(ownerRows(filter)),
      deleteOne: async filter => erase(ownerRows(filter).slice(0, 1)),
      async create(values) {
        const now = new Date();
        const document = new SavedBuild({ ...values, createdAt: now, updatedAt: now });
        await document.validate();
        const row = { ...document.toObject(), userId: values.userId };
        // These are the same unique keys enforced by MongoDB in production.
        const owned = ownerRows({ userId: values.userId });
        if (owned.some(other => other.slot === row.slot || other.idempotencyKey === row.idempotencyKey)) {
          throw Object.assign(new Error('Duplicate key'), { code: 11000 });
        }
        state.beforeInsert?.();
        state.rows.push(row);
        return structuredClone(row);
      },
      findOneAndUpdate(filter, { $inc, $set, $unset }) {
        return query(() => {
          const row = ownerRows(filter)[0];
          if (!row) return null;
          Object.assign(row, $set, { updatedAt: new Date() });
          if ($inc) row.revision += $inc.revision;
          if ($unset) for (const key of Object.keys($unset)) delete row[key];
          return row;
        });
      },
    },
    User: { exists: filter => query(() => state.users.find(row => matches(row, filter)) || null) },
    Product: catalog('products'),
    Vehicle: catalog('vehicles'),
  };
}

test('Saved Builds API enforces the existing account and request protections', async t => {
  const models = fixture();
  const { state } = models;
  const password = 'fixture password for account removal';
  Object.assign(state.users[0], { role: 'customer', passwordHash: await hashPassword(password) });
  state.users[1].role = 'admin';
  const sessions = ['a'.repeat(64), 'b'.repeat(64)].map((token, i) => ({
    token, tokenHash: digest(token), userId: state.users[i]._id, csrf: `csrf-for-device-${i}`,
  }));
  for (const model of supportModels) t.mock.method(model, 'init', async () => model);
  t.mock.method(AIAssetService.prototype, 'start', async () => {});
  t.mock.method(Conversation, 'findOne', () => query(() => null));
  t.mock.method(Order, 'deleteMany', async ({ userId }) => assert.equal(userId, customerId));
  t.mock.method(Session, 'findOne', async filter => sessions.find(row => row.tokenHash === filter.tokenHash));
  t.mock.method(Session, 'deleteMany', async ({ userId }) => assert.equal(userId, customerId));
  t.mock.method(User, 'findOne', async filter => state.users.find(row => matches(row, filter)));
  t.mock.method(User, 'updateOne', async (filter, { $set }) => Object.assign(state.users.find(row => matches(row, filter)), $set));
  t.mock.method(User, 'deleteOne', async filter => { state.users = state.users.filter(row => !matches(row, filter)); });
  for (const model of [SavedBuild, User, Product, Vehicle]) {
    const key = model === SavedBuild ? 'SavedBuild' : model.modelName.replace(/^Store/, '');
    for (const [name, method] of Object.entries(models[key])) t.mock.method(model, name, method);
  }
  const app = await makeApp();
  const server = await new Promise(resolve => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(async () => {
    app.locals.supportHub.close();
    app.locals.aiAssetService?.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  });
  const base = `http://127.0.0.1:${server.address().port}/api/shop`;
  async function send(method, path, { session = sessions[0], body, headers = {} } = {}) {
    const response = await fetch(base + path, {
      method,
      headers: {
        Origin: 'http://127.0.0.1:5000', 'Content-Type': 'application/json',
        ...(session ? { Cookie: `dth_commerce_session=${session.token}`, 'X-CSRF-Token': session.csrf } : {}), ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }
  const path = '/account/builds';
  const write = body => send('POST', path, { body });
  assert.equal((await send('GET', path, { session: null })).status, 401);
  assert.equal((await send('POST', path, { session: null, body: requestBody })).status, 401);
  assert.equal((await send('POST', path, { body: requestBody, headers: { 'X-CSRF-Token': '' } })).status, 403);
  assert.equal((await send('POST', path, { body: requestBody, headers: { Origin: 'https://untrusted.example' } })).status, 403);
  assert.equal((await write({ ...requestBody, description: 'x'.repeat(33_000) })).status, 413);
  assert.deepEqual((await send('GET', path)).body, { data: [] });
  assert.equal((await write({ ...requestBody, userId: adminId })).status, 400);
  assert.equal((await write({ ...requestBody, configuration: { ...configuration, total: 1 } })).status, 400);
  assert.equal((await write({ ...requestBody, configuration: { ...configuration, schemaVersion: 2 } })).status, 400);
  assert.equal((await write({ ...requestBody, configuration: { ...configuration, vehicleId: 'different-vehicle' } })).status, 400);
  assert.equal(state.indexCalls, 0);
  const unavailable = { ...configuration, selections: [{ productId: 'missing', category: 'suspension' }] };
  assert.equal((await write({ ...requestBody, configuration: unavailable })).status, 400);

  const saved = await write(requestBody);
  assert.equal(saved.status, 201);
  assert.equal(state.indexCalls, 1);
  const record = saved.body.data;
  assert.ok(isSavedBuildId236(record.id));
  assert.deepEqual(Object.keys(record).sort(), ['configuration', 'createdAt', 'description', 'id', 'name', 'revision', 'updatedAt']);
  assert.deepEqual(record.configuration, { ...configuration, revision: 0 });
  assert.equal(record.name, 'NVX TTX');
  assert.equal(record.revision, 0);
  const detail = `${path}/${record.id}`;
  assert.deepEqual(await write(requestBody), { status: 200, body: { data: record } });
  assert.equal((await write({ ...requestBody, name: 'Different build' })).status, 409);

  const asAdmin = { session: sessions[1], body: { revision: 0 } };
  assert.deepEqual((await send('GET', path, { session: sessions[1] })).body, { data: [] });
  assert.equal((await send('GET', detail, { session: sessions[1] })).status, 404);
  assert.equal((await send('PUT', detail, { ...asAdmin, body: { revision: 0, name: 'Owned by another user' } })).status, 404);
  assert.equal((await send('DELETE', detail, asAdmin)).status, 404);
  assert.equal((await send('GET', `${path}/invalid-id`)).status, 404);
  const other = await send('POST', path, { session: sessions[1], body: requestBody });
  assert.equal(other.status, 201);
  assert.notEqual(other.body.data.id, record.id);
  const otherDetail = `${path}/${other.body.data.id}`;
  const updateIntent = { revision: 0, name: 'Admin-owned test edit', idempotencyKey: 'update-http-intent' };
  const changed = await send('PUT', otherDetail, { session: sessions[1], body: updateIntent });
  assert.equal(changed.status, 200);
  assert.equal(changed.body.data.revision, 1);
  assert.equal(Object.hasOwn(changed.body.data, 'lastUpdate'), false);
  assert.deepEqual(await send('PUT', otherDetail, { session: sessions[1], body: updateIntent }), changed);
  assert.equal((await send('PUT', otherDetail, { session: sessions[1], body: { ...updateIntent, name: 'Different update' } })).status, 409);
  assert.equal((await send('PUT', otherDetail, { body: updateIntent })).status, 404);

  state.products[0].price = 28_000_000;
  const reviewed = await send('GET', path);
  assert.deepEqual(reviewed.body.data.map(row => row.id), [record.id]);
  assert.equal(reviewed.body.data[0].catalogReview.total, 28_000_000);
  state.products[0].currency = 'USD';
  assert.equal((await send('GET', detail)).body.data.catalogReview.total, null);
  state.products[0].currency = 'VND';
  delete state.products[0].active;
  assert.equal((await send('GET', detail)).body.data.catalogReview.rows[0].status, 'inactive');
  state.products[0].active = false;
  const stale = (await send('GET', detail)).body.data;
  assert.equal(stale.catalogReview.rows[0].status, 'inactive');
  assert.equal(stale.catalogReview.total, null);
  assert.equal((await send('PUT', detail, { body: { revision: 0, configuration } })).status, 400);
  const updates = await Promise.all([
    send('PUT', detail, { body: { revision: 0, name: 'Renamed on PC' } }),
    send('PUT', detail, { body: { revision: 0, name: 'Renamed on laptop' } }),
  ]);
  assert.deepEqual(updates.map(result => result.status).sort(), [200, 409]);
  const latest = updates.find(result => result.status === 200).body.data;
  assert.equal(latest.revision, 1);
  assert.deepEqual(latest.configuration, record.configuration);
  assert.equal((await send('DELETE', detail, { body: { revision: 0 } })).status, 409);
  state.products = [];
  assert.equal((await send('GET', detail)).body.data.catalogReview.rows[0].status, 'missing');
  assert.deepEqual(await send('DELETE', detail, { body: { revision: 1 } }), { status: 200, body: { data: { id: record.id } } });
  assert.equal((await send('GET', detail)).status, 404);

  const empty = await write({ ...requestBody, configuration: { ...configuration, selections: [] } });
  assert.equal(empty.status, 201);
  assert.equal((await send('DELETE', '/auth/account', { body: { password } })).status, 200);
  assert.equal((await send('GET', path)).status, 401);
  assert.deepEqual(state.rows.map(row => row.userId), [adminId]);
  assert.deepEqual((await send('GET', path, { session: sessions[1] })).body.data.map(row => row.id), [other.body.data.id]);
});

test('Overlapping writes respect idempotency and the atomic per-owner capacity', async () => {
  const models = fixture();
  const service = createSavedBuildService(models);
  const duplicate = await Promise.all([service.create(customerId, requestBody), service.create(customerId, requestBody)]);
  assert.equal(duplicate[0].record.id, duplicate[1].record.id);
  assert.deepEqual(duplicate.map(result => result.created).sort(), [false, true]);

  const attempts = await Promise.allSettled(Array.from({ length: MAX_SAVED_BUILDS }, (_, i) =>
    service.create(customerId, { ...requestBody, idempotencyKey: `concurrent-${i}` })));
  assert.equal(attempts.filter(result => result.status === 'fulfilled').length, MAX_SAVED_BUILDS - 1);
  assert.equal(attempts.filter(result => result.status === 'rejected' && result.reason.status === 409).length, 1);
  assert.equal(new Set(models.state.rows.map(row => row.slot)).size, MAX_SAVED_BUILDS);
  assert.equal(models.state.indexCalls, 1);
  assert.equal((await service.list(customerId)).length, MAX_SAVED_BUILDS);
  assert.equal((await service.create(adminId, requestBody)).created, true);
  await service.remove(customerId, duplicate[0].record.id, { revision: 0 });
  assert.equal((await service.create(customerId, { ...requestBody, idempotencyKey: 'replace-deleted' })).created, true);
});

test('Deleting an owner before a create can publish removes its late reservation', async () => {
  const models = fixture();
  const service = createSavedBuildService(models);
  models.state.beforeInsert = () => {
    models.state.users[0].disabled = true;
    models.state.rows = [];
  };
  await assert.rejects(service.create(customerId, requestBody), { status: 401 });
  assert.deepEqual(models.state.rows, []);
  assert.deepEqual(await service.list(customerId), []);
});

test('Interrupted reservations remain private and release their slot after expiry', async () => {
  const models = fixture();
  const service = createSavedBuildService(models);
  models.SavedBuild.findOneAndUpdate = () => query(() => null);
  await assert.rejects(service.create(customerId, requestBody), { status: 409 });
  const expired = models.state.rows[0];
  assert.deepEqual(await service.list(customerId), []);
  await assert.rejects(service.get(customerId, expired.id), { status: 404 });
  expired.pendingUntil = new Date(0);

  const next = fixture();
  next.state.rows.push(expired);
  const retried = await createSavedBuildService(next).create(customerId, requestBody);
  assert.equal(retried.created, true);
  assert.notEqual(retried.record.id, expired.id);
  assert.equal(next.state.rows.length, 1);
  assert.equal(next.state.rows[0].slot, expired.slot);
});

test('An acknowledged update can replay its exact owner/record/revision intent without another write', async () => {
  const models = fixture(), service = createSavedBuildService(models);
  const created = (await service.create(customerId, requestBody)).record;
  const intent = { revision: 0, idempotencyKey: 'edit-replay-01', name: '  Daily rider  ', configuration };
  const saved = await service.update(customerId, created.id, intent);
  assert.equal(saved.revision, 1);
  assert.equal(saved.name, 'Daily rider');
  const beforeReplay = structuredClone(models.state.rows);
  const retries = await Promise.all(Array.from({ length: 3 }, () => service.update(customerId, created.id, {
    configuration: { ...configuration, revision: 99 }, name: 'Daily rider', idempotencyKey: intent.idempotencyKey, revision: 0,
  })));
  assert.ok(retries.every(record => record.id === created.id && record.revision === 1));
  assert.deepEqual(structuredClone(models.state.rows), beforeReplay, 'Replay must not touch revision or timestamps');
  assert.deepEqual(Object.keys(saved).sort(), ['configuration', 'createdAt', 'description', 'id', 'name', 'revision', 'updatedAt']);
});

test('Simultaneous identical keyed updates both acknowledge the one atomic write', async () => {
  const models = fixture(), service = createSavedBuildService(models);
  const created = (await service.create(customerId, requestBody)).record;
  const intent = { revision: 0, idempotencyKey: 'edit-concurrent-01', name: 'One edit' };
  const [first, second] = await Promise.all([
    service.update(customerId, created.id, intent),
    createSavedBuildService(models).update(customerId, created.id, intent),
  ]);
  assert.deepEqual(first, second);
  assert.equal(models.state.rows.length, 1);
  assert.equal(models.state.rows[0].revision, 1);
});

test('Current field equality alone never acknowledges another update intent', async () => {
  const models = fixture(), service = createSavedBuildService(models);
  const created = (await service.create(customerId, requestBody)).record;
  const intent = { revision: 0, idempotencyKey: 'edit-exact-01', name: 'Renamed' };
  await service.update(customerId, created.id, intent);
  for (const payload of [
    { ...intent, description: 'A different payload' },
    { ...intent, revision: 1 },
    { ...intent, idempotencyKey: 'different-intent' },
    { revision: 0, name: 'Renamed' },
    { revision: 0, idempotencyKey: intent.idempotencyKey, configuration },
  ]) await assert.rejects(service.update(customerId, created.id, payload), { status: 409 });
  await assert.rejects(service.update(adminId, created.id, intent), { status: 404 });
  assert.equal(models.state.rows[0].revision, 1);
});

test('A later keyed or legacy edit invalidates replay without overwriting newer changes', async () => {
  for (const keyed of [false, true]) {
    const models = fixture(), service = createSavedBuildService(models);
    const created = (await service.create(customerId, requestBody)).record;
    const first = { revision: 0, idempotencyKey: 'edit-history-01', name: 'First' };
    await service.update(customerId, created.id, first);
    await service.update(customerId, created.id, { revision: 1, description: 'Later changes', ...(keyed && { idempotencyKey: 'edit-history-02' }) });
    const current = structuredClone(models.state.rows);
    await assert.rejects(service.update(customerId, created.id, first), { status: 409 });
    assert.deepEqual(structuredClone(models.state.rows), current);
    assert.equal(models.state.rows[0].revision, 2);
    if (!keyed) assert.equal(Object.hasOwn(models.state.rows[0], 'lastUpdate'), false);
  }
});

test('A rejected save retains the stored configuration and can retry the same intent after repair', async () => {
  const models = fixture(), service = createSavedBuildService(models);
  const created = (await service.create(customerId, requestBody)).record;
  models.state.products[0].active = false;
  const intent = { revision: 0, idempotencyKey: 'edit-retry-01', configuration };
  const before = structuredClone(models.state.rows);
  await assert.rejects(service.update(customerId, created.id, intent), { status: 400 });
  assert.deepEqual(structuredClone(models.state.rows), before);
  assert.equal((await service.get(customerId, created.id)).catalogReview.rows[0].status, 'inactive');
  assert.deepEqual((await service.get(customerId, created.id)).configuration, created.configuration);
  models.state.products[0].active = true;
  const saved = await service.update(customerId, created.id, intent);
  models.state.products[0].active = false;
  assert.deepEqual(await service.update(customerId, created.id, intent), saved,
    'An exact committed replay does not become a fresh catalog write after the catalog changes');
  assert.equal(models.state.rows.length, 1);
});

test('Both create and update use bounded request keys and reject private receipt input', async () => {
  const models = fixture(), service = createSavedBuildService(models);
  const created = (await service.create(customerId, requestBody)).record;
  for (const key of ['', 'short', 'x'.repeat(81), 'bad/key-01', null, 123]) {
    await assert.rejects(service.create(customerId, { ...requestBody, idempotencyKey: key }), { status: 400 });
    await assert.rejects(service.update(customerId, created.id, { revision: 0, name: 'Key validation', idempotencyKey: key }), { status: 400 });
  }
  await assert.rejects(service.update(customerId, created.id, { revision: 0, name: 'Private', lastUpdate: {} }), { status: 400 });
  const ownOther = (await service.create(adminId, requestBody)).record;
  const response = await service.update(adminId, ownOther.id, { revision: 0, name: 'Independent owner', idempotencyKey: 'edit-replay-01' });
  assert.equal(response.id, ownOther.id);
  assert.equal(response.revision, 1);
});
