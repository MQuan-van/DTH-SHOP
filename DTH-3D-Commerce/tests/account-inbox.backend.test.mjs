import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { User } from '../backend/commerce/models.mjs';
import { Conversation, Message } from '../backend/commerce/support/models.mjs';
import { conversationReplyState, inboxBucket } from '../shared/support-inbox.mjs';
import { inboxPage } from '../backend/commerce/support/inbox.mjs';
import { startAccountHarness } from '../artifacts/account-inbox-20261206/harness.mjs';

test('Reply buckets are disjoint and keep empty/open and unread independent', () => {
  for (let customer = 0; customer < 8; customer++) for (let admin = 0; admin < 8; admin++) {
    const state = conversationReplyState('open', customer, admin);
    assert.equal(state === 'waiting', customer > admin);
    assert.equal(state === 'active', admin > 0 && customer <= admin);
    assert.equal(state === 'empty', customer === 0 && admin === 0);
    assert.equal(conversationReplyState('resolved', customer, admin), 'resolved');
  }
  assert.equal(inboxBucket(undefined), 'all');
  for (const invalid of ['open', 'online', [], {}]) assert.throws(() => inboxBucket(invalid), /Invalid inbox filter/);
  assert.deepEqual(inboxPage([], 4), { data: [], total: 0, page: 4, pageSize: 30, counts: { all: 0, waiting: 0, active: 0, resolved: 0 } });
});

test('Production inbox HTTP handlers with disposable schema-validated repositories', async t => {
  assert.equal(mongoose.connection.readyState, 0);
  const h = await startAccountHarness({ inbox: true });
  const list = query => h.request(`/chat/conversations?${query}`, { session: h.admin });
  try {
    await t.test('Full search counts precede bucket pagination and remain stable across pages', async () => {
      const first = await list('q=qa-rider&bucket=waiting');
      const second = await list('q=qa-rider&bucket=waiting&page=2');
      assert.equal(first.status, 200);
      assert.deepEqual(first.json.counts, { all: 44, waiting: 36, active: 4, resolved: 4 });
      assert.deepEqual(second.json.counts, first.json.counts);
      assert.equal(first.json.total, 36); assert.equal(second.json.total, 36);
      assert.equal(first.json.data.length, 30); assert.equal(second.json.data.length, 6);
      assert.equal(new Set([...first.json.data, ...second.json.data].map(c => c.id)).size, 36);
      assert.ok([...first.json.data, ...second.json.data].every(c => c.status === 'open' && c.replyState === 'waiting'));
      for (const bucket of ['active', 'resolved']) {
        const response = await list(`q=qa-rider&bucket=${bucket}`);
        assert.equal(response.json.total, 4);
        assert.ok(response.json.data.every(c => c.replyState === bucket));
      }
      const searched = await list('q=qa-rider-37&bucket=waiting');
      assert.equal(searched.json.total, 0);
      assert.deepEqual(searched.json.counts, { all: 1, waiting: 0, active: 1, resolved: 0 });
      assert.equal((await list('q=qa-rider-0.&bucket=all')).json.total, 0, 'Email search treats punctuation literally');
      assert.equal((await list('bucket=online')).status, 400);
      assert.equal((await list('status=waiting')).status, 400);
      const legacy = await list('q=qa-rider&status=open');
      assert.equal(legacy.json.total, 40);
      assert.deepEqual(legacy.json.counts, { all: 40, waiting: 36, active: 4, resolved: 0 });
    });

    await t.test('Search has no legacy 100-customer ceiling and classifies old records without metadata or GET writes', async () => {
      const passwordHash = h.records().users[0].passwordHash;
      for (let i = 0; i < 105; i++) {
        const user = await User.create({ email: `inbox-overflow-${String(i).padStart(3, '0')}@dth.test`, passwordHash, disabled: false });
        const id = randomUUID();
        await Conversation.create({ id, customerId: user._id, nextSeq: 1, lastMessageSeq: 1 });
        await Message.create({ id: randomUUID(), conversationId: id, senderId: user._id, senderRole: 'customer', clientId: randomUUID(), requestHash: 'isolated-fixture', seq: 1, text: 'Existing customer question' });
      }
      const before = h.records();
      const response = await list('q=inbox-overflow&bucket=waiting&page=4');
      assert.equal(response.status, 200); assert.equal(response.json.total, 105);
      assert.equal(response.json.data.length, 15);
      assert.deepEqual(response.json.counts, { all: 105, waiting: 105, active: 0, resolved: 0 });
      assert.deepEqual(h.records(), before, 'List GET does not backfill metadata or mark conversations replied/read');
    });

    await t.test('Deleted or disabled customer conversations are excluded consistently with access checks', async () => {
      const fixture = h.inboxFixtures[0];
      await User.updateOne({ _id: fixture.customerId }, { $set: { disabled: true } });
      assert.equal((await list(`q=${encodeURIComponent(fixture.email)}`)).json.total, 0);
      assert.equal((await h.request(`/chat/conversations/${fixture.id}/messages`, { session: h.admin })).status, 404);
      await User.updateOne({ _id: fixture.customerId }, { $set: { disabled: false } });
    });

    const created = await h.request('/chat/conversations', { method: 'POST', session: h.owner, body: {} });
    assert.equal(created.status, 200);
    const id = created.json.data.id, path = `/chat/conversations/${id}/messages`;
    const ownList = async () => (await list(`q=${encodeURIComponent(h.owner.email)}`)).json;

    await t.test('Opening an empty conversation is truthful and customer messages become Waiting', async () => {
      assert.equal(created.json.data.replyState, 'empty');
      assert.deepEqual((await ownList()).counts, { all: 1, waiting: 0, active: 0, resolved: 0 });
      const sent = await h.request(path, { method: 'POST', session: h.owner, body: { clientId: randomUUID(), text: 'A real fixture question' } });
      assert.equal(sent.status, 201); assert.equal(sent.json.conversation.replyState, 'waiting');
      assert.equal((await ownList()).data[0].unread, 1);
    });

    await t.test('History, read receipts and typing/system events do not count as an admin reply', async () => {
      const before = h.records().messages.length;
      const history = await h.request(path, { session: h.admin });
      assert.equal(history.status, 200); assert.equal(history.json.conversation.replyState, 'waiting');
      assert.equal((await h.request(`/chat/conversations/${id}/read`, { method: 'POST', session: h.admin, body: { seq: history.json.conversation.lastMessageSeq } })).status, 200);
      assert.equal((await h.request(`/chat/conversations/${id}/typing`, { method: 'POST', session: h.admin, body: { active: true } })).status, 200);
      assert.equal(h.records().messages.length, before);
      const current = await ownList();
      assert.equal(current.data[0].replyState, 'waiting'); assert.equal(current.data[0].unread, 0);
    });

    await t.test('Rejected or failed sends do not move Waiting; acknowledged retry creates one reply and Active', async st => {
      const before = h.records().messages.length;
      const rejected = await h.request(path, { method: 'POST', session: h.admin, body: { clientId: randomUUID(), text: '' } });
      assert.equal(rejected.status, 400); assert.equal(h.records().messages.length, before);
      assert.equal((await ownList()).data[0].replyState, 'waiting');
      const originalCreate = Message.create;
      let rejectOnce = true;
      const failure = st.mock.method(Message, 'create', async (...args) => {
        if (rejectOnce) { rejectOnce = false; throw new Error('Isolated fixture storage failure'); }
        return originalCreate(...args);
      });
      try {
        const failed = await h.request(path, { method: 'POST', session: h.admin, body: { clientId: randomUUID(), text: 'Unpersisted fixture reply' } });
        assert.equal(failed.status, 500); assert.equal(h.records().messages.length, before);
        assert.equal((await ownList()).data[0].replyState, 'waiting');
      } finally { failure.mock.restore(); }
      const payload = { clientId: randomUUID(), text: 'A disposable admin answer', senderRole: 'system' };
      const reply = await h.request(path, { method: 'POST', session: h.admin, body: payload });
      assert.equal(reply.status, 201); assert.equal(reply.json.data.senderRole, 'admin');
      assert.equal(reply.json.conversation.replyState, 'active');
      const retry = await h.request(path, { method: 'POST', session: h.admin, body: payload });
      assert.equal(retry.status, 200); assert.equal(retry.json.data.id, reply.json.data.id);
      assert.equal(retry.json.conversation.replyState, 'active'); assert.equal(h.records().messages.length, before + 1);
      assert.equal((await h.request(path, { method: 'POST', session: h.admin, body: { ...payload, text: 'Changed retry' } })).status, 409);
      assert.deepEqual((await ownList()).counts, { all: 1, waiting: 0, active: 1, resolved: 0 });
    });

    await t.test('Only admin changes lifecycle; new customer message reopens Resolved to Waiting', async () => {
      const statusPath = `/chat/conversations/${id}/status`;
      assert.equal((await h.request(statusPath, { method: 'PUT', session: h.owner, body: { status: 'resolved' } })).status, 403);
      assert.equal((await h.request(statusPath, { method: 'PUT', session: h.admin, body: { status: 'resolved' } })).status, 200);
      assert.deepEqual((await ownList()).counts, { all: 1, waiting: 0, active: 0, resolved: 1 });
      const response = await h.request(path, { method: 'POST', session: h.owner, body: { clientId: randomUUID(), text: 'Customer follow up' } });
      assert.equal(response.status, 201); assert.equal(response.json.conversation.status, 'open');
      assert.equal(response.json.conversation.replyState, 'waiting');
      assert.deepEqual((await ownList()).counts, { all: 1, waiting: 1, active: 0, resolved: 0 });
    });

    await t.test('Concurrent identical retries persist one admin message and acknowledge the same Active reply', async () => {
      const before = h.records().messages.length;
      const body = { clientId: randomUUID(), text: 'Concurrent fixture retry' };
      const results = await Promise.all([1, 2].map(() => h.request(path, { method: 'POST', session: h.admin, body })));
      assert.ok(results.every(r => r.status === 200 || r.status === 201));
      assert.equal(results[0].json.data.id, results[1].json.data.id);
      assert.ok(results.every(r => r.json.conversation.replyState === 'active'));
      assert.equal(h.records().messages.length, before + 1);
      assert.deepEqual((await ownList()).counts, { all: 1, waiting: 0, active: 1, resolved: 0 });
    });

    await t.test('All list/read/send/read-state/status operations keep server authorization', async () => {
      assert.equal((await h.request('/chat/conversations')).status, 401);
      const mine = await h.request('/chat/conversations?bucket=all', { session: h.owner });
      assert.deepEqual(mine.json.data.map(c => c.id), [id]); assert.equal(mine.json.total, 1);
      assert.equal(mine.json.data[0].customer, undefined);
      assert.equal((await h.request(`/chat/conversations?q=${encodeURIComponent(h.owner.email)}`, { session: h.other })).json.total, 0);
      for (const [suffix, method, body] of [
        ['/messages', 'GET'], ['/messages', 'POST', { clientId: randomUUID(), text: 'Unauthorized' }],
        ['/read', 'POST', { seq: 1 }], ['/typing', 'POST', { active: true }],
        [`/messages/${randomUUID()}/image`, 'GET'],
      ]) assert.equal((await h.request(`/chat/conversations/${id}${suffix}`, { method, body, session: h.other })).status, 404);
      assert.equal((await h.request(`/chat/conversations/${id}/status`, { method: 'PUT', session: h.other, body: { status: 'resolved' } })).status, 403);
      assert.equal((await h.request(`/chat/conversations/${id}/context`, { session: h.other })).status, 403);
    });
  } finally {
    await h.close();
    assert.equal(mongoose.connection.readyState, 0, 'No MongoDB connection was made');
  }
});
