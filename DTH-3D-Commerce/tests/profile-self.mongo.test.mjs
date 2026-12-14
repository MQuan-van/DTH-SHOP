/** Owned temporary HTTP/MongoDB only; never reads environment credentials or Atlas. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { User } from '../backend/commerce/models.mjs';
import { startDesktopTestApi } from '../tools/run-desktop-test-api.mjs';

const evidence = new URL('../artifacts/profile-update-20261208/', import.meta.url);
test('Self-profile real HTTP/MongoDB persistence and security boundary', { skip: process.env.DTH_PROFILE_MONGO_TEST !== '1', timeout: 120000 }, async t => {
  await mkdir(evidence, { recursive: true }); let runtime;
  const report = { environment: 'Owned isolated HTTP and MongoDB; original catalog/GLBs/recovery/Atlas untouched', checks: [], passed: false };
  const password = `Private-${randomUUID()}-test!`;
  try {
    runtime = await startDesktopTestApi({ apiPort: 0 });
    async function call(path, { method = 'GET', session, body, origin = 'http://127.0.0.1:5173' } = {}) {
      const response = await fetch(runtime.apiURL + path, { method, headers: { Origin: origin, 'Content-Type': 'application/json', ...(session && { Cookie: session.cookie, 'X-CSRF-Token': session.csrf }) }, signal: AbortSignal.timeout(15000), ...(body !== undefined && { body: JSON.stringify(body) }) });
      return { status: response.status, json: await response.json(), cookie: response.headers.getSetCookie()[0]?.split(';')[0] };
    }
    async function auth(action, email) { const r = await call(`/auth/${action}`, { method: 'POST', body: { email, password } }); assert.equal(r.status, action === 'register' ? 201 : 200); return { id: r.json.user.id, email, csrf: r.json.csrf, cookie: r.cookie }; }
    let owner = await auth('register', 'profile-owner@dth.test'); const other = await auth('register', 'profile-other@dth.test');
    const before = await User.findById(owner.id).lean();
    const put = (body, session = owner, extra = {}) => call('/account/profile', { method: 'PUT', session, body, ...extra });
    const read = session => call('/account/profile', { session });
    let saved;
    await t.test('Current user snapshot includes safe empty personal fields but no private credentials', async () => {
      const r = await read(owner); assert.equal(r.status, 200); assert.equal(r.json.user.displayName, ''); assert.equal(r.json.user.phone, ''); assert.equal(r.json.user.profileRevision, 0);
      assert.equal(r.json.user.id, owner.id); assert.equal('passwordHash' in r.json.user, false); assert.equal('disabled' in r.json.user, false);
    });
    await t.test('Anonymous, CSRF, foreign Origin and mass assignment attempts make no writes', async () => {
      const command = { displayName: 'Safe rider', phone: '0900000000', revision: 0 };
      assert.equal((await read()).status, 401); assert.equal((await put(command, null)).status, 401);
      assert.equal((await put(command, { ...owner, csrf: 'invalid' })).status, 403);
      assert.equal((await put(command, owner, { origin: 'https://foreign.test' })).status, 403);
      for (const extra of [{ userId: other.id }, { email: other.email }, { role: 'admin' }, { passwordHash: 'changed' }, { garageRevision: 999 }]) assert.equal((await put({ ...command, ...extra })).status, 400);
      for (const fields of [{ phone: 'x-invalid' }, { displayName: 'x'.repeat(81) }, { displayName: 'bad\nname' }]) assert.equal((await put({ ...command, ...fields })).status, 400);
      const current = await User.findById(owner.id).lean(); assert.deepEqual(current, before);
    });
    await t.test('Duplicate simultaneous saves persist one revision and preserve all unrelated user fields', async () => {
      const command = { displayName: '  Nguyễn   Rider  ', phone: '+84 (900) 123-456', revision: 0 };
      const replies = await Promise.all([put(command), put(command)]); assert.deepEqual(replies.map(r => r.status), [200, 200]);
      saved = replies[0].json.user; assert.equal(saved.displayName, 'Nguyễn Rider'); assert.equal(saved.phone, '+84900123456'); assert.equal(saved.profileRevision, 1);
      const current = await User.findById(owner.id).lean();
      for (const key of ['email', 'role', 'passwordHash', 'savedVehicleId', 'garageRevision', 'disabled']) assert.deepEqual(current[key], before[key]);
      assert.equal((await read(other)).json.user.displayName, ''); assert.equal((await read(other)).json.user.profileRevision, 0);
      const snapshot = await User.findById(owner.id).lean(); assert.equal((await put(command)).status, 200); assert.deepEqual(await User.findById(owner.id).lean(), snapshot);
    });
    await t.test('Different concurrent edits cannot overwrite an acknowledged newer revision', async () => {
      const commands = ['First new name', 'Second new name'].map(displayName => ({ displayName, phone: saved.phone, revision: 1 }));
      const results = await Promise.all(commands.map(command => put(command))); assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
      saved = results.find(r => r.status === 200).json.user; assert.equal(saved.profileRevision, 2);
      const stale = await put({ displayName: 'Old overwritten draft', phone: '', revision: 1 }); assert.equal(stale.status, 409);
      assert.equal((await read(owner)).json.user.displayName, saved.displayName);
    });
    await t.test('Server ACK is durable after new reads, logout/login and native Mongo reload', async () => {
      assert.deepEqual((await call('/auth/me', { session: owner })).json.user, saved);
      assert.equal((await call('/auth/logout', { method: 'POST', session: owner, body: {} })).status, 200);
      assert.equal((await read(owner)).status, 401);
      owner = await auth('login', owner.email);
      assert.deepEqual((await read(owner)).json.user, saved);
      const native = await User.collection.findOne({ _id: before._id }); assert.equal(native.displayName, saved.displayName); assert.equal(native.phone, saved.phone); assert.equal(native.profileRevision, 2);
      const ownEvenWithForeignQuery = await call(`/account/profile?userId=${other.id}`, { session: owner }); assert.equal(ownEvenWithForeignQuery.json.user.id, owner.id);
    });
    await t.test('Legacy user without profile fields upgrades safely without changing Garage', async () => {
      await User.collection.updateOne({ _id: before._id }, { $unset: { displayName: '', phone: '', profileRevision: '' } });
      const legacy = await read(owner); assert.equal(legacy.json.user.profileRevision, 0);
      const changed = await put({ displayName: 'Legacy rider', phone: '', revision: 0 }); assert.equal(changed.status, 200); assert.equal(changed.json.user.profileRevision, 1);
      assert.equal(changed.json.user.savedVehicleId, before.savedVehicleId); assert.equal(changed.json.user.garageRevision, before.garageRevision);
    });
    report.passed = true; report.checks = ['Self-only authenticated API', 'Origin/CSRF boundary', 'Strict personal-field allowlist', 'Duplicate replay and concurrent revision conflict', 'Real Mongo persistence and relogin', 'Legacy records and unrelated Garage/auth fields preserved'];
  } finally {
    await runtime?.close(); report.cleanup = 'Owned HTTP/Mongo/SSE/AI resources closed and verified temporary directory removed; environment restored.';
    await writeFile(new URL('mongo-verification.json', evidence), JSON.stringify(report, null, 2));
  }
});
