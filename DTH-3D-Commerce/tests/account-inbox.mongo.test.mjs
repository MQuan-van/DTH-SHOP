/** Opt-in actual MongoDB/HTTP test. Starts only its own verified local mongod. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

test('Inbox aggregation, reply evidence, indexes and ACL on private real MongoDB', {
  skip: process.env.DTH_ACCOUNT_INBOX_MONGO_TEST !== '1', timeout: 120_000,
}, async t => {
  const executable = process.env.DTH_MONGOD_TEST_EXECUTABLE || 'C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe';
  assert.match(executable, /[\\/]mongod\.exe$/i);
  try { await access(executable); } catch { t.skip('Known installed mongod executable is unavailable; no download attempted.'); return; }
  const root = fileURLToPath(new URL('../artifacts/account-inbox-backend-20261206/', import.meta.url));
  await mkdir(root, { recursive: true });
  const parent = await realpath(root), prefix = 'private-mongo-';
  const temporary = await mkdtemp(join(parent, prefix));
  const dbPath = join(temporary, 'db'); await mkdir(dbPath);
  const host = '127.0.0.1', dbName = `dth_account_inbox_test_${randomUUID().replaceAll('-', '')}`;
  const envKeys = ['NODE_ENV', 'SHOP_ORIGINS', 'AI_ASSET_INBOX', 'AI_ASSET_OUTPUT', 'MESHY_API_KEY', 'MESHY_API_BASE'];
  const prior = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));
  const report = { kind: 'real HTTP and MongoDB; no .env or existing database used', checks: [] };
  let child, stopped, mongoAdmin, mongoose, app, server, verified = false, startupError;
  let mongoPort, base;
  const check = name => { report.checks.push(name); };
  function guard() {
    assert.ok(verified); assert.equal(mongoose.connection.name, dbName); assert.equal(mongoose.connection.host, host);
  }
  async function request(path, { method = 'GET', body, session } = {}) {
    guard();
    const response = await fetch(base + path, { method, redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: { Origin: process.env.SHOP_ORIGINS, 'Content-Type': 'application/json', ...(session && { Cookie: session.cookie, 'X-CSRF-Token': session.csrf }) },
      ...(body !== undefined && { body: JSON.stringify(body) }) });
    return { status: response.status, json: await response.json(), cookie: response.headers.getSetCookie()[0]?.split(';')[0] };
  }
  try {
    const socket = createServer(); socket.listen(0, host); await once(socket, 'listening');
    mongoPort = socket.address().port; await new Promise(resolve => socket.close(resolve));
    assert.ok(![5000, 5173, 5190, 27017].includes(mongoPort));
    child = spawn(executable, ['--bind_ip', host, '--port', String(mongoPort), '--dbpath', dbPath, '--logpath', join(temporary, 'mongod.log'), '--quiet'], { stdio: 'ignore', windowsHide: true });
    child.on('error', error => { startupError = error; }); stopped = new Promise(resolve => child.once('close', resolve));
    mongoose = (await import('mongoose')).default;
    assert.equal(mongoose.connection.readyState, 0, 'No pre-existing connection may be reused');
    const uri = `mongodb://${host}:${mongoPort}`;
    const deadline = Date.now() + 20_000; let options;
    while (Date.now() < deadline && !startupError && child.exitCode === null) {
      const probe = new mongoose.mongo.MongoClient(uri, { directConnection: true, serverSelectionTimeoutMS: 600, socketTimeoutMS: 4000 });
      try { options = await probe.db('admin').command({ getCmdLineOpts: 1 }); mongoAdmin = probe; break; }
      catch { await probe.close(); await delay(100); }
    }
    assert.ok(options && child.pid && !startupError, 'The owned local MongoDB process must start');
    assert.equal(options.parsed.net.bindIp, host); assert.equal(options.parsed.net.port, mongoPort);
    assert.equal(await realpath(options.parsed.storage.dbPath), await realpath(dbPath));
    assert.equal(Number((await mongoAdmin.db('admin').command({ serverStatus: 1 })).pid), child.pid);
    verified = true;
    await mongoose.connect(uri, { dbName, directConnection: true, serverSelectionTimeoutMS: 5000 }); guard();
    report.mongoVersion = (await mongoAdmin.db('admin').command({ buildInfo: 1 })).version;
    check('Owned process PID, loopback address, OS-assigned port, exact workspace dbPath and unique database verified');
    process.env.NODE_ENV = 'test'; process.env.SHOP_ORIGINS = 'http://127.0.0.1:5296';
    process.env.AI_ASSET_INBOX = join(temporary, 'asset-inbox'); process.env.AI_ASSET_OUTPUT = join(temporary, 'asset-output');
    process.env.MESHY_API_KEY = ''; delete process.env.MESHY_API_BASE;
    const { User, Session } = await import('../backend/commerce/models.mjs');
    const { Conversation, Message } = await import('../backend/commerce/support/models.mjs');
    const { inboxPipeline } = await import('../backend/commerce/support/inbox.mjs');
    const { makeApp } = await import('../backend/commerce/app.mjs');
    await Promise.all([User.init(), Session.init()]);
    app = await makeApp(); await app.locals.aiAssetService.ready();
    server = app.listen(0, host); await once(server, 'listening');
    assert.ok(![5000, 5173, 5190, 27017].includes(server.address().port));
    base = `http://${host}:${server.address().port}/api/shop`;
    const password = `Isolated inbox ${randomUUID()}`;
    async function register(email) {
      const r = await request('/auth/register', { method: 'POST', body: { email, password } }); assert.equal(r.status, 201);
      return { id: r.json.user.id, email, cookie: r.cookie, csrf: r.json.csrf };
    }
    const owner = await register('mongo-inbox-owner@dth.test'), other = await register('mongo-inbox-other@dth.test'), admin = await register('mongo-inbox-admin@dth.test');
    await User.updateOne({ _id: admin.id }, { $set: { role: 'admin' } });
    const passwordHash = (await User.findById(owner.id)).passwordHash;
    const users = await User.insertMany(Array.from({ length: 105 }, (_, i) => ({ email: `mongo-rider-${String(i).padStart(3, '0')}@dth.test`, passwordHash, role: 'customer', disabled: false })));
    const conversations = [], messages = [];
    for (let i = 0; i < users.length; i++) {
      const id = randomUUID(), waiting = i < 81, resolved = i >= 95, seq = waiting ? 1 : 2, createdAt = new Date(Date.now() - i * 100_000);
      conversations.push({ id, customerId: users[i]._id, status: resolved ? 'resolved' : 'open', nextSeq: seq, lastMessageSeq: seq, lastMessageAt: createdAt, lastPreview: 'Disposable existing conversation', createdAt, updatedAt: createdAt });
      messages.push({ id: randomUUID(), conversationId: id, senderId: users[i]._id, senderRole: 'customer', clientId: randomUUID(), requestHash: 'disposable-fixture', seq: 1, text: `Question ${i}`, createdAt });
      if (!waiting) messages.push({ id: randomUUID(), conversationId: id, senderId: admin.id, senderRole: 'admin', clientId: randomUUID(), requestHash: 'disposable-fixture', seq: 2, text: `Actual admin answer ${i}`, createdAt });
    }
    await Conversation.insertMany(conversations); await Message.insertMany(messages);
    const list = query => request(`/chat/conversations?${query}`, { session: admin });
    await t.test('Mongo lookup/facet counts all 105 email matches before bucket/page selection', async () => {
      const before = await Conversation.find().sort({ id: 1 }).lean();
      const first = await list('q=mongo-rider&bucket=waiting'), third = await list('q=mongo-rider&bucket=waiting&page=3');
      assert.equal(first.status, 200, JSON.stringify(first.json)); assert.equal(third.status, 200);
      assert.deepEqual(first.json.counts, { all: 105, waiting: 81, active: 14, resolved: 10 });
      assert.deepEqual(third.json.counts, first.json.counts);
      assert.equal(first.json.total, 81); assert.equal(third.json.total, 81);
      assert.equal(first.json.data.length, 30); assert.equal(third.json.data.length, 21);
      assert.ok([...first.json.data, ...third.json.data].every(c => c.replyState === 'waiting'));
      assert.equal(new Set([...first.json.data, ...third.json.data].map(c => c.id)).size, 51);
      const filtered = await list('q=mongo-rider-09&bucket=active');
      assert.deepEqual(filtered.json.counts, { all: 10, waiting: 0, active: 5, resolved: 5 }); assert.equal(filtered.json.total, 5);
      assert.equal((await list('q=mongo-rider-0.&bucket=all')).json.total, 0);
      assert.deepEqual(await Conversation.find().sort({ id: 1 }).lean(), before, 'Actual GET aggregation does not backfill or update old records');
      check('105-email actual lookup/facet search; 81 Waiting, 14 Active, 10 Resolved; 30-row paging; combined filters; literal query; no GET writes');
    });
    await t.test('Actual reply-evidence index is built and lookup execution uses it', async () => {
      const indexes = await Message.collection.indexes();
      const index = indexes.find(i => JSON.stringify(i.key) === JSON.stringify({ conversationId: 1, senderRole: 1, seq: -1 })); assert.ok(index);
      const explanation = await Conversation.aggregate(inboxPipeline({ role: 'admin', q: 'mongo-rider', bucket: 'waiting', page: 1 }, { users: User.collection.name, messages: Message.collection.name })).explain('executionStats');
      assert.ok(JSON.stringify(explanation).includes(index.name), 'Actual aggregate explain must use the reply evidence index');
      report.replyEvidenceIndex = index.name;
      check('Created compound message reply-evidence index and observed its use in aggregate executionStats');
    });
    await t.test('Persisted legacy system event does not count as an admin reply', async () => {
      await Message.collection.insertOne({ id: randomUUID(), conversationId: conversations[0].id, senderId: users[0]._id, senderRole: 'system', seq: 999, text: 'Disposable legacy system event', clientId: randomUUID(), requestHash: 'disposable-legacy-fixture', createdAt: new Date() });
      const response = await list('q=mongo-rider-000');
      assert.equal(response.json.data[0].replyState, 'waiting');
      const history = await request(`/chat/conversations/${conversations[0].id}/messages`, { session: admin });
      assert.equal(history.json.conversation.replyState, 'waiting');
      check('Non-admin/customer system Message evidence ignored by actual Mongo classification');
    });
    const created = await request('/chat/conversations', { method: 'POST', session: owner, body: {} }); assert.equal(created.status, 200);
    const id = created.json.data.id, path = `/chat/conversations/${id}/messages`;
    const current = async () => (await list(`q=${encodeURIComponent(owner.email)}`)).json;
    await t.test('Actual send/read/typing/retry/resolve/customer-reopen lifecycle uses persisted evidence', async () => {
      assert.equal(created.json.data.replyState, 'empty');
      const question = await request(path, { method: 'POST', session: owner, body: { clientId: randomUUID(), text: 'Disposable Mongo question' } });
      assert.equal(question.status, 201); assert.equal(question.json.conversation.replyState, 'waiting');
      const history = await request(path, { session: admin }); assert.equal(history.json.conversation.replyState, 'waiting');
      assert.equal((await request(`/chat/conversations/${id}/read`, { method: 'POST', session: admin, body: { seq: question.json.data.seq } })).status, 200);
      assert.equal((await request(`/chat/conversations/${id}/typing`, { method: 'POST', session: admin, body: { active: true } })).status, 200);
      assert.equal((await current()).data[0].replyState, 'waiting'); assert.equal((await current()).data[0].unread, 0);
      assert.equal((await request(path, { method: 'POST', session: admin, body: { clientId: randomUUID(), text: '' } })).status, 400);
      assert.equal((await current()).data[0].replyState, 'waiting');
      const payload = { clientId: randomUUID(), text: 'Disposable Mongo admin reply' };
      const reply = await request(path, { method: 'POST', session: admin, body: payload });
      const retry = await request(path, { method: 'POST', session: admin, body: payload });
      assert.equal(reply.status, 201); assert.equal(retry.status, 200); assert.equal(reply.json.data.id, retry.json.data.id);
      assert.equal(reply.json.conversation.replyState, 'active'); assert.equal(await Message.countDocuments({ conversationId: id, senderRole: 'admin' }), 1);
      assert.deepEqual((await current()).counts, { all: 1, waiting: 0, active: 1, resolved: 0 });
      assert.equal((await request(`/chat/conversations/${id}/status`, { method: 'PUT', session: admin, body: { status: 'resolved' } })).status, 200);
      assert.deepEqual((await current()).counts, { all: 1, waiting: 0, active: 0, resolved: 1 });
      const followup = await request(path, { method: 'POST', session: owner, body: { clientId: randomUUID(), text: 'Disposable Mongo customer followup' } });
      assert.equal(followup.status, 201); assert.equal(followup.json.conversation.status, 'open'); assert.equal(followup.json.conversation.replyState, 'waiting');
      assert.deepEqual((await current()).counts, { all: 1, waiting: 1, active: 0, resolved: 0 });
      check('Actual database lifecycle: empty / Waiting / read+typing / rejected send / one admin reply+idempotent retry / Active / Resolved / customer reopens Waiting');
    });
    await t.test('Actual session, ownership, admin and disabled-account checks protect every inbox API', async () => {
      assert.equal((await request('/chat/conversations')).status, 401);
      const own = await request('/chat/conversations?bucket=all', { session: owner }); assert.equal(own.json.total, 1); assert.equal(own.json.data[0].id, id);
      const foreignSearch = await request(`/chat/conversations?q=${encodeURIComponent(owner.email)}`, { session: other }); assert.equal(foreignSearch.json.total, 0);
      for (const [suffix, method, body] of [['/messages', 'GET'], ['/messages', 'POST', { clientId: randomUUID(), text: 'Denied fixture send' }], ['/read', 'POST', { seq: 1 }], ['/typing', 'POST', { active: true }], [`/messages/${randomUUID()}/image`, 'GET']]) {
        assert.equal((await request(`/chat/conversations/${id}${suffix}`, { session: other, method, body })).status, 404);
      }
      assert.equal((await request(`/chat/conversations/${id}/status`, { session: owner, method: 'PUT', body: { status: 'resolved' } })).status, 403);
      assert.equal((await request(`/chat/conversations/${id}/context`, { session: other })).status, 403);
      await User.updateOne({ _id: users[0]._id }, { $set: { disabled: true } });
      assert.equal((await list('q=mongo-rider-000')).json.total, 0);
      assert.equal((await request(`/chat/conversations/${conversations[0].id}/messages`, { session: admin })).status, 404);
      check('Real sessions: anonymous denial, own-only customer list, foreign search/read/send/read-state/typing/image denial, customer status/context denial, disabled customer excluded');
    });
    report.passed = true; t.diagnostic(`MongoDB ${report.mongoVersion}; actual lookup/facet/index execution and HTTP authorization passed.`);
  } finally {
    try {
      app?.locals.supportHub?.close(); await app?.locals.aiAssetService?.close();
      if (server?.listening) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
      await mongoose?.disconnect();
    } finally {
      try { if (verified && child?.exitCode === null) await mongoAdmin.db('admin').command({ shutdown: 1, timeoutSecs: 0 }).catch(() => {}); }
      finally {
        await mongoAdmin?.close();
        if (child?.pid && child.exitCode === null && child.signalCode === null) child.kill();
        if (stopped) await stopped;
        const checked = await realpath(temporary); assert.equal(dirname(checked), parent); assert.ok(basename(checked).startsWith(prefix));
        await rm(checked, { recursive: true, force: true, maxRetries: 4 });
        for (const key of envKeys) { if (prior[key] === undefined) delete process.env[key]; else process.env[key] = prior[key]; }
        report.cleanup = 'Owned Mongo process stopped; exact verified workspace temporary database/assets directory removed; environment restored';
        await writeFile(join(parent, 'mongo-verification.json'), JSON.stringify(report, null, 2));
      }
    }
  }
});
