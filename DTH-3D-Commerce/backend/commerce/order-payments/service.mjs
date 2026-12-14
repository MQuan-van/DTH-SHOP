import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { InputError } from '../../../shared/domain.mjs';
import { PaymentTransaction, SandboxTransfer, paymentModels } from './models.mjs';
import { createDepositWorkflow } from './deposit.mjs';
import { isCurrentOrderBuildEligible, isCurrentOrderFinanciallySettled } from '../../../shared/deposit-commerce.mjs';

const wc = { w: 'majority', j: true };
const clone = value => structuredClone(value);
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const missing = () => new InputError('Order not found.', 404);
const actor = user => ({ type: 'admin', id: String(user._id ?? user.id), email: user.email, name: user.email });
const system = Object.freeze({ type: 'system', id: 'DTH', name: 'DTH system' });
const at = value => new Date(value).toISOString();
const money = value => Number.isSafeInteger(value) && value > 0 && value <= 20_000_000_000;
const cleanNote = value => {
  if (typeof value !== 'string' || !value.trim() || value.length > 500 || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(value)) throw new InputError('Enter a review note of at most 500 characters.');
  return value.trim();
};
const exact = (body, required, optional = []) => {
  if (!body || Object.getPrototypeOf(body) !== Object.prototype || required.some(key => !Object.hasOwn(body, key)) || Object.keys(body).some(key => !required.includes(key) && !optional.includes(key))) throw new InputError('Invalid workflow request.');
};

export function paymentFeatureEnabled(env = process.env) {
  return env.DTH_TEST_PAYMENTS === '1' && env.NODE_ENV !== 'production';
}

export function normalizePaymentSelection(body) {
  if (body.paymentFlow === undefined) {
    if (body.requestedBuild !== undefined) throw new InputError('A build snapshot requires the versioned test checkout.');
    return null;
  }
  if (!['sandbox-v1', 'sandbox-v2'].includes(body.paymentFlow)) throw new InputError('Unknown test payment flow.');
  let requestedBuild;
  if (body.requestedBuild !== undefined) {
    exact(body.requestedBuild, ['id', 'revision']);
    if (!/^[a-f0-9-]{36}$/.test(body.requestedBuild.id) || !Number.isSafeInteger(body.requestedBuild.revision) || body.requestedBuild.revision < 0) throw new InputError('Invalid saved build reference.');
    requestedBuild = { id: body.requestedBuild.id, revision: body.requestedBuild.revision };
  }
  if (body.paymentFlow === 'sandbox-v2' && (typeof body.acceptedQuoteHash !== 'string' || !/^[a-f0-9]{64}$/.test(body.acceptedQuoteHash) || !money(body.acceptedQuoteTotal))) throw new InputError('Review and accept the current disclosed installation quote.');
  return { paymentFlow: body.paymentFlow, ...(requestedBuild && { requestedBuild }), ...(body.paymentFlow === 'sandbox-v2' && { acceptedQuoteHash: body.acceptedQuoteHash, acceptedQuoteTotal: body.acceptedQuoteTotal }) };
}

export function commerceView(order) {
  if (![1, 2].includes(order?.commerce?.schemaVersion)) return undefined;
  const c = clone(order.commerce);
  delete c.revision;
  for (const item of c.notifications || []) { delete item.leaseToken; delete item.leaseUntil; }
  // Absolute server paths never form part of a customer snapshot response.
  const scrub = value => {
    if (!value || typeof value !== 'object') return;
    for (const key of Object.keys(value)) {
      if (['absolutePath', 'filePath', 'root', 'privatePath'].includes(key)) delete value[key];
      else scrub(value[key]);
    }
  };
  scrub(c.build?.snapshot);
  return c;
}

export function createOrderPaymentService({ Order, Product, Vehicle, User, snapshot, aiAssetService, supportHub,
  secret = process.env.DTH_TEST_PAYMENT_SECRET, clock = () => Date.now(), requestMs = 30 * 60_000 } = {}) {
  if (typeof secret !== 'string' || secret.length < 32) throw new Error('Test payments require a private backend signing secret of at least 32 characters.');
  let closed = false, notifier = (userId, notice) => supportHub?.publish(userId, 'order-change', { orderId: notice.orderId, notificationId: notice.id });
  let indexes;
  const indexed = () => indexes ||= Promise.all(paymentModels.map(model => model.createIndexes()));
  const now = () => new Date(clock());
  function notice(c, id, type, text) {
    c.notifications ||= [];
    if (!c.notifications.some(value => value.id === id)) c.notifications.push({ id, type, text, sender: 'DTH system', createdAt: at(now()), delivery: 'pending', attempts: 0 });
  }
  async function owned(userId, id) {
    if (typeof id !== 'string' || !/^[A-Z0-9-]{5,80}$/.test(id)) throw missing();
    const record = await Order.findOne({ id, userId }).lean();
    if (!record) throw missing();
    return record;
  }
  const versioned = order => {
    if (!order) throw missing();
    if (![1, 2].includes(order?.commerce?.schemaVersion) || order.demoOnly !== true) throw new InputError('This historical order has no test-payment workflow.', 409);
    return order;
  };
  async function mutate(id, update) {
    for (let attempt = 0; attempt < 16; attempt++) {
      if (closed) throw new Error('Order payment service is closed.');
      const order = versioned(await Order.findOne({ id }).lean());
      const c = clone(order.commerce), result = await update(c, order);
      if (result === false || hash(c) === hash(order.commerce)) return order;
      c.revision = order.commerce.revision + 1;
      const saved = await Order.findOneAndUpdate({ id, 'commerce.revision': order.commerce.revision },
        { $set: { commerce: c, paymentStatus: c.payment.state === 'verified' ? 'test-verified' : c.payment.state === 'reconciliation' ? 'test-reconciliation' : c.payment.state === 'deposit-received' || c.payment.state === 'balance-due' ? 'test-deposit-received' : 'test-pending' } },
        { new: true, runValidators: true, writeConcern: wc }).lean();
      if (saved) return saved;
    }
    throw new InputError('This order changed concurrently. Refresh and retry.', 409);
  }
  function release(c, who) {
    if (c.build.state === 'released') return;
    if (!c.build.snapshot?.configuration || c.build.snapshot.assetReady !== true) throw new InputError('The frozen build has no verified available asset/configuration to release.', 409);
    c.build.state = 'released'; c.build.releasedAt = at(now()); c.build.releasedBy = clone(who);
    notice(c, 'build-released-v1', 'build-released', `Order build version ${c.build.version} is available. This releases a 3D configuration, not physical delivery.`);
  }
  const deposit = createDepositWorkflow({ Order, Product, Vehicle, PaymentTransaction, mutate, owned, snapshot, aiAssetService,
    notice, release, retryNotifications, clock, now, requestMs });
  async function prepare(input) {
    await indexed();
    if (input.paymentFlow === 'sandbox-v2') return deposit.prepare(input);
    const { id, items, products, vehicles, userId, requestedBuild } = input;
    const frozen = await snapshot({ items, products, vehicles, userId, requestedBuild, aiAssetService });
    const eligible = products.every(product => product.availabilityStatus === 'in_stock' && Number.isSafeInteger(product.price) && product.price > 0 &&
      product.specs?.['Requires quotation'] !== 'yes' && product.specs?.['Manual order review'] !== 'yes');
    const createdAt = at(now());
    return { schemaVersion: 1, revision: 0, acceptedAt: createdAt, acceptedBy: clone(system),
      confirmation: { id: `CONF-${id}`, issuedAt: createdAt, issuer: 'DTH system', environment: 'test' },
      eligibility: { payment: eligible ? 'eligible' : 'manual-review', reason: eligible ? '' : 'Availability, preorder or quotation requires an actual Admin review before payment.' },
      payment: { state: eligible ? 'awaiting-request' : 'manual-review', provider: 'dth-test', environment: 'test', reference: id, request: null, receivedAmount: 0, receipt: null, transactions: [] },
      build: { state: frozen.configuration && frozen.assetReady === true ? 'awaiting-payment' : 'unavailable', version: 1, snapshot: clone(frozen),
        releasePolicy: frozen.releasePolicy === 'automatic' ? 'automatic' : 'admin-review', reviewReason: frozen.reviewReason || '', approval: null },
      notifications: [{ id: 'order-accepted', type: 'order-accepted', text: 'DTH system received your test order. Payment and build release have separate statuses.', sender: 'DTH system', createdAt, delivery: 'pending', attempts: 0 }],
    };
  }
  async function paymentRequest(userId, id, purpose) {
    const current = versioned(await owned(userId, id));
    if (current.commerce.schemaVersion === 2) return deposit.paymentRequest(userId, id, purpose);
    const result = await mutate(id, (c, order) => {
      if (order.status === 'demo-cancelled') throw new InputError('A cancelled order cannot request payment.', 409);
      if (c.eligibility.payment !== 'eligible') throw new InputError('This order requires an actual Admin review before requesting test payment.', 409);
      if (c.payment.request) return false; // Never replace a reference/expiry behind a late transfer.
      const createdAt = now();
      c.payment.request = { id: `PAY-${id}`, reference: id, amount: order.total, currency: order.currency, recipient: 'DTH-TEST-ACCOUNT', createdAt: at(createdAt), expiresAt: at(createdAt.getTime() + requestMs) };
      c.payment.state = 'pending';
      notice(c, 'payment-request', 'payment-request', 'Test payment instructions are ready. A browser redirect or payment claim is not proof of received funds.');
    });
    await retryNotifications(id);
    return result;
  }
  function normalizeTransfer(input) {
    exact(input, ['provider', 'environment', 'transactionId', 'reference', 'amount', 'currency', 'recipient', 'receivedAt', 'status']);
    if (input.provider !== 'dth-test' || input.environment !== 'test') throw new InputError('The payment provider/environment does not match this test adapter.', 400);
    if (typeof input.transactionId !== 'string' || !/^[a-zA-Z0-9-]{8,100}$/.test(input.transactionId) ||
        typeof input.reference !== 'string' || !/^[A-Z0-9-]{5,80}$/.test(input.reference) || !money(input.amount) ||
        typeof input.currency !== 'string' || !/^[A-Z]{3}$/.test(input.currency) || typeof input.recipient !== 'string' || !/^[A-Z0-9-]{5,80}$/.test(input.recipient) ||
        typeof input.receivedAt !== 'string' || !Number.isFinite(Date.parse(input.receivedAt)) || input.status !== 'received') throw new InputError('Invalid test provider transaction.');
    return { ...input, receivedAt: at(input.receivedAt) };
  }
  async function recompute(id) {
    const existing = await Order.findOne({ $or: [{ id }, { 'commerce.payment.requests.reference': id }] }).lean();
    if (existing?.commerce?.schemaVersion === 2) return deposit.recompute(existing.id);
    if (!existing?.commerce || existing.commerce.schemaVersion !== 1) {
      await PaymentTransaction.updateMany({ reference: id }, { $set: { outcome: 'reconciliation', reason: 'Unknown or historical order reference.' } }, { writeConcern: wc }); return null;
    }
    let outcomes;
    const result = await mutate(id, async (c, order) => {
      // Refresh inside each CAS attempt. Concurrent transfer handlers must not
      // retry a stale partial ledger over a newer complete payment snapshot.
      const entries = await PaymentTransaction.find({ provider: 'dth-test', environment: 'test', reference: id }).sort({ receivedAt: 1, transactionId: 1 }).lean();
      const request = c.payment.request;
      let received = 0, onTime = 0, issue = false;
      outcomes = entries.map(entry => {
        let reason = '';
        if (!request) reason = 'No payment request exists for this reference.';
        else if (entry.recipient !== request.recipient) reason = 'Recipient account does not match.';
        else if (entry.currency !== request.currency) reason = 'Currency does not match.';
        else {
          received += entry.amount;
          if (new Date(entry.receivedAt).getTime() < new Date(request.createdAt).getTime()) reason = 'Funds arrived before the authorized payment request.';
          else if (new Date(entry.receivedAt).getTime() > new Date(request.expiresAt).getTime()) reason = 'Funds arrived after the request expired.';
          else if (new Date(entry.receivedAt).getTime() > clock() + 120_000) reason = 'Provider received time is in the future.';
          else onTime += entry.amount;
        }
        if (reason) issue = true;
        return { transactionId: entry.transactionId, amount: entry.amount, currency: entry.currency, recipient: entry.recipient, reference: entry.reference, receivedAt: at(entry.receivedAt), outcome: reason ? 'reconciliation' : 'received', reason, ...(entry.reviews?.length && { reviews: entry.reviews }) };
      });
      if (!Number.isSafeInteger(received) || !Number.isSafeInteger(onTime)) throw new InputError('Received funds require manual reconciliation.', 409);
      const complete = request && !issue && onTime === order.total && received === order.total && c.eligibility.payment === 'eligible' && order.status !== 'demo-cancelled';
      const reason = issue ? 'A transaction has an account, currency, reference or timing mismatch.' : received < order.total ? 'Received amount is below the order total.' : received > order.total ? 'Received amount exceeds the order total.' : order.status === 'demo-cancelled' ? 'Funds belong to a cancelled order.' : c.eligibility.payment !== 'eligible' ? 'Order approval is still required.' : '';
      c.payment.receivedAmount = received; c.payment.transactions = outcomes.slice(-100); c.payment.reconciliationReason = complete ? '' : reason;
      c.payment.state = complete ? 'verified' : entries.length ? 'reconciliation' : request ? 'pending' : c.eligibility.payment === 'eligible' ? 'awaiting-request' : 'manual-review';
      if (received > 0) {
        const prior = c.payment.receipt;
        const receipt = { id: `RCPT-${id}`, orderId: id, kind: 'payment-receipt', issuer: 'DTH system', environment: 'test', testOnly: true,
          issuedAt: prior?.issuedAt || at(now()), amount: received, currency: order.currency,
          transactionIds: outcomes.filter(row => row.currency === request?.currency && row.recipient === request?.recipient).map(row => row.transactionId), status: complete ? 'verified' : 'reconciliation' };
        const { updatedAt: priorUpdate, ...priorFacts } = prior || {};
        receipt.updatedAt = hash(receipt) === hash(priorFacts) ? priorUpdate : at(now());
        c.payment.receipt = receipt;
      }
      if (complete) {
        c.payment.verifiedAt ||= at(now());
        notice(c, 'payment-verified', 'payment-verified', 'DTH system verified the exact test payment. No real money was collected.');
        if (c.build.state !== 'released' && c.build.snapshot?.configuration && c.build.snapshot.assetReady === true) {
          if (c.build.releasePolicy === 'automatic') release(c, system);
          else { c.build.state = c.build.state === 'preparing' ? 'preparing' : 'waiting-review'; notice(c, 'build-review', 'build-review', 'Your frozen order build is awaiting an actual Admin review.'); }
        }
      } else if (entries.length) notice(c, 'payment-reconciliation', 'payment-reconciliation', 'DTH system recorded a test transaction that needs reconciliation. Received funds remain recorded; the build is not automatically released.');
    });
    for (const row of outcomes || []) await PaymentTransaction.updateOne({ provider: 'dth-test', environment: 'test', transactionId: row.transactionId },
      { $set: { outcome: result.commerce.payment.state === 'verified' && !row.reason ? 'matched' : 'reconciliation', reason: row.reason || result.commerce.payment.reconciliationReason || '', orderId: id, appliedAt: now() } }, { writeConcern: wc });
    await retryNotifications(id);
    return result;
  }
  async function accept(payload) {
    await indexed();
    const event = normalizeTransfer(payload), payloadHash = hash(event), query = { provider: event.provider, environment: event.environment, transactionId: event.transactionId };
    const target = await Order.findOne({ $or: [{ id: event.reference, 'commerce.schemaVersion': 1 }, { 'commerce.payment.requests.reference': event.reference, 'commerce.schemaVersion': 2 }] }).select('id').lean();
    try {
      await PaymentTransaction.updateOne(query, { $setOnInsert: { ...event, ...(target && { orderId: target.id }), receivedAt: new Date(event.receivedAt), payloadHash, verifiedAt: now(), outcome: 'pending' } }, { upsert: true, runValidators: true, writeConcern: wc });
    } catch (error) { if (error.code !== 11000) throw error; }
    const persisted = await PaymentTransaction.findOne(query).lean();
    if (!persisted || persisted.payloadHash !== payloadHash) throw new InputError('The provider transaction ID was reused with different facts.', 409);
    if (!target) {
      await PaymentTransaction.updateOne(query, { $set: { outcome: 'reconciliation', reason: 'No exact authorized order/payment request matches this reference.' } }, { writeConcern: wc });
      return { accepted: true, transactionId: event.transactionId, orderId: null, state: 'reconciliation' };
    }
    const order = await recompute(event.reference);
    return { accepted: true, transactionId: event.transactionId, orderId: order?.id || null, state: order?.commerce?.payment?.state || 'reconciliation' };
  }
  function sign(payload, timestamp = String(Math.floor(clock() / 1000))) {
    const raw = typeof payload === 'string' ? payload : JSON.stringify(payload);
    return { raw, timestamp, signature: createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest('hex') };
  }
  async function webhook(raw, timestamp, signature) {
    if (!Buffer.isBuffer(raw) || raw.length > 32 * 1024 || typeof timestamp !== 'string' || !/^\d{10}$/.test(timestamp) || Math.abs(clock() - Number(timestamp) * 1000) > 300_000 || typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature)) throw new InputError('Invalid test provider authentication.', 401);
    const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(raw).digest();
    if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) throw new InputError('Invalid test provider authentication.', 401);
    let payload; try { payload = JSON.parse(raw.toString('utf8')); } catch { throw new InputError('Invalid provider JSON.'); }
    return accept(payload);
  }
  async function createTestTransfer(input, { webhook: deliver = true } = {}) {
    await indexed();
    const payload = normalizeTransfer({ provider: 'dth-test', environment: 'test', transactionId: randomUUID(), currency: 'VND', recipient: 'DTH-TEST-ACCOUNT', receivedAt: at(now()), status: 'received', ...input });
    const payloadHash = hash(payload);
    try { await SandboxTransfer.updateOne({ transactionId: payload.transactionId }, { $setOnInsert: { transactionId: payload.transactionId, payload, payloadHash } }, { upsert: true, runValidators: true, writeConcern: wc }); }
    catch (error) { if (error.code !== 11000) throw error; }
    const previous = await SandboxTransfer.findOne({ transactionId: payload.transactionId }).lean();
    if (previous?.payloadHash !== payloadHash) throw new InputError('Test provider transfer ID conflicts.', 409);
    if (!deliver) return { transactionId: payload.transactionId, webhookDelivered: false };
    const envelope = sign(payload);
    return { ...(await webhook(Buffer.from(envelope.raw), envelope.timestamp, envelope.signature)), webhookDelivered: true };
  }
  async function recheck(userId, id) {
    versioned(await owned(userId, id));
    const current = await owned(userId, id);
    const references = current.commerce.schemaVersion === 2 ? current.commerce.payment.requests.map(row => row.reference) : [id];
    const transfers = await SandboxTransfer.find({ 'payload.reference': { $in: references } }).sort({ createdAt: 1 }).lean();
    for (const transfer of transfers) await accept(transfer.payload);
    if (!transfers.length) await recompute(id);
    await retryNotifications(id); return owned(userId, id);
  }
  async function retryNotifications(id) {
    const order = await Order.findOne({ id }).lean();
    if (!order?.commerce || closed) return;
    for (const pending of order.commerce.notifications.filter(value => value.delivery !== 'sent')) {
      const token = randomUUID();
      const claimed = await mutate(id, c => {
        const item = c.notifications.find(value => value.id === pending.id);
        if (!item || item.delivery === 'sent' || item.leaseUntil && Date.parse(item.leaseUntil) > clock()) return false;
        item.leaseToken = token; item.leaseUntil = at(clock() + 30_000); item.attempts++;
      });
      if (claimed.commerce.notifications.find(value => value.id === pending.id)?.leaseToken !== token) continue;
      try {
        await notifier(String(order.userId), { ...pending, orderId: id });
        await mutate(id, c => { const item = c.notifications.find(value => value.id === pending.id); if (!item || item.leaseToken !== token) return false; item.delivery = 'sent'; item.sentAt = at(now()); delete item.lastError; delete item.leaseToken; delete item.leaseUntil; });
      } catch {
        await mutate(id, c => { const item = c.notifications.find(value => value.id === pending.id); if (!item || item.leaseToken !== token) return false; item.lastError = 'The in-app update could not be published. Retry is available; stored payment and build results are safe.'; delete item.leaseToken; delete item.leaseUntil; });
      }
    }
  }
  async function orderApproval(id, body, user) {
    exact(body, ['action', 'note']); if (body.action !== 'approve') throw new InputError('Invalid order review action.'); const note = cleanNote(body.note);
    const order = versioned(await Order.findOne({ id }).lean());
    const products = await Product.find({ id: { $in: order.lines.map(line => line.productId) } }).lean();
    if (order.lines.some(line => !products.some(product => product.id === line.productId && product.active === true && product.price === line.unitPrice && product.currency === order.currency && product.vehicleIds?.includes(line.vehicleId)))) throw new InputError('The catalog changed. A new reviewed order is required; the old snapshot was kept.', 409);
    return mutate(id, c => {
      if (c.eligibility.payment === 'eligible') return false;
      c.eligibility.payment = 'eligible'; c.eligibility.approval = { actorId: String(user._id ?? user.id), actorEmail: user.email, at: at(now()), note };
      c.payment.state = c.payment.request ? c.payment.state : 'awaiting-request';
      notice(c, 'order-approved', 'order-approved', `Admin ${user.email} reviewed this test order for payment.`);
    });
  }
  async function buildAction(id, body, user) {
    exact(body, ['action', 'expectedState'], ['note']);
    if (!['approve', 'prepare', 'release'].includes(body.action)) throw new InputError('Invalid build action.');
    const note = body.note === undefined ? '' : cleanNote(body.note);
    return mutate(id, (c, order) => {
      if (order.status === 'demo-cancelled' || c.payment.state !== 'verified') throw new InputError('Exact verified payment on an active order is required before build release.', 409);
      if (c.schemaVersion === 2 && !isCurrentOrderFinanciallySettled(c)) throw new InputError('Settle the current accepted quote and finish pending financial reviews before releasing this build.', 409);
      if (c.build.state !== body.expectedState) throw new InputError('The build state changed. Refresh before continuing.', 409);
      if (body.action === 'approve') {
        if (c.build.state !== 'waiting-review' || !c.build.snapshot?.configuration) throw new InputError('This build is not awaiting review.', 409);
        if (c.build.approval) return false;
        c.build.approval = { actorId: String(user._id ?? user.id), actorEmail: user.email, at: at(now()), note };
        notice(c, 'build-approved-v1', 'build-approved', `Admin ${user.email} approved order build version ${c.build.version}.`);
      } else if (body.action === 'prepare') {
        if (c.build.state !== 'waiting-review' || !c.build.approval) throw new InputError('An actual Admin approval is required before preparation.', 409);
        c.build.state = 'preparing'; c.build.preparedBy = actor(user); c.build.preparedAt = at(now());
      } else {
        if (c.build.state !== 'preparing' || !c.build.approval) throw new InputError('Complete the reviewed preparation step before release.', 409);
        release(c, actor(user));
      }
    });
  }
  async function reviewTransaction(id, body, user) {
    exact(body, ['transactionId', 'note'], ['resolution', 'provider']);
    if (typeof body.transactionId !== 'string') throw new InputError('Choose a transaction.');
    const resolution = body.resolution || 'note';
    if (!['note', 'accept-for-order', 'refund-required'].includes(resolution)) throw new InputError('Invalid reconciliation decision.');
    if (body.provider !== undefined && !['dth-test', 'manual-test'].includes(body.provider)) throw new InputError('Choose the verified payment source.');
    const note = cleanNote(body.note), query = { environment: 'test', transactionId: body.transactionId, ...(body.provider && { provider: body.provider }), $or: [{ reference: id }, { orderId: id }] };
    const matches = await PaymentTransaction.find(query).limit(2).lean();
    if (matches.length > 1) throw new InputError('Choose the exact provider for this transaction ID before reviewing it.', 409);
    const before = matches[0];
    if (!before) throw new InputError('Transaction not found.', 404);
    if (resolution === 'accept-for-order' && (!before.orderId || before.recipient !== 'DTH-TEST-ACCOUNT' || before.currency !== 'VND' || before.kind === 'refund')) throw new InputError('Only verified received VND funds in the correct account can be allocated by staff.', 409);
    const result = await PaymentTransaction.findOneAndUpdate({ ...query, provider: before.provider }, { $push: { reviews: { actorId: String(user._id ?? user.id), actorEmail: user.email, at: now(), note, resolution } } }, { new: true, writeConcern: wc }).lean();
    if (!result) throw new InputError('Transaction not found.', 404);
    const order = await Order.findOne({ id }).lean();
    if ([1, 2].includes(order?.commerce?.schemaVersion)) {
      await mutate(id, c => {
        const row = c.payment.transactions.find(value => value.transactionId === body.transactionId && (!value.provider || value.provider === before.provider));
        if (row) row.reviews = result.reviews;
      });
      if (order.commerce.schemaVersion === 2) await deposit.recompute(id);
    }
    return result;
  }
  async function confirmation(userId, id) {
    const order = versioned(await owned(userId, id));
    return { ...order.commerce.confirmation, orderId: id, kind: 'order-confirmation', testOnly: true, status: order.commerce.payment.state,
      lines: order.lines, subtotal: order.subtotal, delivery: order.delivery, total: order.total, currency: order.currency, checkout: order.checkout, buildVersion: order.commerce.build.version,
      ...(order.commerce.schemaVersion === 2 && deposit.document(order, 'order-confirmation')) };
  }
  async function receipt(userId, id) {
    const order = versioned(await owned(userId, id));
    if (!order.commerce.payment.receipt) throw new InputError('No verified received test funds have a receipt yet.', 409);
    return { ...clone(order.commerce.payment.receipt), ...(order.commerce.schemaVersion === 2 && deposit.document(order, 'payment-receipt')) };
  }
  async function releasedBuild(userId, id) {
    const order = versioned(await owned(userId, id));
    if (order.commerce.build.state !== 'released') throw new InputError('This order build has not been released.', 403);
    if (order.commerce.schemaVersion === 2 && !isCurrentOrderBuildEligible(order.commerce)) {
      throw new InputError('This build release is recorded, but the current accepted balance or transaction reconciliation must be settled before opening it.', 403);
    }
    const b = commerceView(order).build;
    return { orderId: id, version: b.version, snapshot: b.snapshot, releasedAt: b.releasedAt, releasedBy: b.releasedBy };
  }
  async function queue(bucket, search = '') {
    if (!['all', 'orders', 'builds', 'reconciliation', 'pending-deposit', 'awaiting-arrival', 'in-progress', 'balance', 'completed'].includes(bucket)) throw new InputError('Invalid workflow queue.');
    if (typeof search !== 'string' || search.length > 100) throw new InputError('Search must be at most 100 characters.');
    const literal = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const query = { 'commerce.schemaVersion': { $in: [1, 2] } };
    if (literal) query.$or = [{ id: { $regex: literal, $options: 'i' } }, { 'lines.name': { $regex: literal, $options: 'i' } }];
    if (bucket === 'orders') query['commerce.eligibility.payment'] = 'manual-review';
    if (bucket === 'builds') query['commerce.build.state'] = { $in: ['waiting-review', 'preparing', 'unavailable'] };
    if (bucket === 'reconciliation') query['commerce.payment.state'] = 'reconciliation';
    if (bucket === 'pending-deposit') { query['commerce.schemaVersion'] = 2; query['commerce.payment.depositReceived'] = false; }
    if (bucket === 'awaiting-arrival') { query['commerce.schemaVersion'] = 2; query['commerce.payment.depositReceived'] = true; query['commerce.installation.state'] = 'awaiting-arrival'; }
    if (bucket === 'in-progress') { query['commerce.schemaVersion'] = 2; query['commerce.installation.state'] = { $in: ['received', 'in-progress'] }; }
    if (bucket === 'balance') { query['commerce.schemaVersion'] = 2; query['commerce.payment.remaining'] = { $gt: 0 }; query['commerce.payment.depositReceived'] = true; }
    if (bucket === 'completed') { query['commerce.schemaVersion'] = 2; query['commerce.installation.state'] = 'handed-over'; }
    const transactionQuery = { outcome: 'reconciliation', ...(literal && { $or: [{ reference: { $regex: literal, $options: 'i' } }, { transactionId: { $regex: literal, $options: 'i' } }] }) };
    const [orders, total, transactions] = await Promise.all([Order.find(query).sort({ updatedAt: -1 }).limit(100).lean(), Order.countDocuments(query), PaymentTransaction.find(transactionQuery).sort({ createdAt: -1 }).limit(100).lean()]);
    return { orders, total, transactions: transactions.map(({ transactionId, provider, environment, reference, amount, currency, recipient, receivedAt, reason, reviews }) => ({ transactionId, provider, environment, reference, amount, currency, recipient, receivedAt, reason, reviews })) };
  }
  return { prepare, paymentRequest, accept, webhook, sign, createTestTransfer, recheck, confirmation, receipt,
    quote: deposit.quote, depositConfig: deposit.config, installationAction: deposit.installationAction, proposeQuote: deposit.proposeQuote,
    quoteDecision: deposit.quoteDecision, manualPayment: deposit.manualPayment, refund: deposit.refund,
    buildAction, orderApproval, reviewTransaction, queue, retryNotifications, getOrder: id => Order.findOne({ id }).lean(), getOwnedOrder: owned, getOwnedReleasedBuild: releasedBuild,
    ready: indexed, setNotifier(value) { if (typeof value !== 'function') throw new TypeError('A notifier function is required.'); notifier = value; }, close() { closed = true; } };
}
