/** Deposit-first walk-in workflow. There is deliberately no appointment/reservation model. */
import { createHash } from 'node:crypto';
import { InputError, normalizeItems } from '../../../shared/domain.mjs';
import { quoteCart } from '../../../shared/cartQuote.mjs';
import { nvxVehicleQuery } from '../../../shared/nvx.mjs';
import { depositAmount, integerVnd, quoteComponents, readTestCommerceConfig, settlementAmounts } from '../../../shared/deposit-commerce.mjs';
import { DTH_WALK_IN_COMMERCE_CONFIG } from './dth-shop.config.mjs';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const copy = value => structuredClone(value);
const exact = (value, required, optional = []) => {
  if (!value || Object.getPrototypeOf(value) !== Object.prototype || required.some(key => !Object.hasOwn(value, key)) || Object.keys(value).some(key => !required.includes(key) && !optional.includes(key))) throw new InputError('Invalid deposit workflow request.');
};
const text = (value, name, max = 500) => { if (typeof value !== 'string' || !value.trim() || value.length > max || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(value)) throw new InputError(`Enter a valid ${name}.`); return value.trim(); };
const keyOf = value => { if (typeof value !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(value)) throw new InputError('Use a stable request key.'); return value; };
const staff = (user, now) => ({ actorId: String(user._id ?? user.id), actorEmail: user.email, at: now().toISOString() });
const system = { type: 'system', id: 'DTH', name: 'DTH system' };
const wc = { w: 'majority', j: true };

export function createDepositWorkflow({ Order, Product, Vehicle, PaymentTransaction, mutate, owned, snapshot, aiAssetService,
  notice, release, retryNotifications, clock, now, requestMs, rawConfig = process.env.DTH_TEST_COMMERCE_CONFIG }) {
  const config = readTestCommerceConfig(rawConfig === undefined ? DTH_WALK_IN_COMMERCE_CONFIG : rawConfig);
  const configured = () => { if (!config) throw new InputError('Configure explicit shop address/hours, quote costs and deposit policy before walk-in checkout. No real default policy was assumed.', 503); return config; };
  const ensureV2 = order => { if (order?.commerce?.schemaVersion !== 2) throw new InputError('This order does not use the deposit-first workflow.', 409); return order; };
  const pendingQuote = c => c.quote.proposals.some(row => row.state === 'pending');
  const actorRelease = user => ({ type: 'admin', id: String(user._id ?? user.id), email: user.email, name: user.email });
  function syncAcceptedFinancials(c) {
    const totals = settlementAmounts(c.quote.accepted.total, c.payment.confirmedCollections, c.payment.refundedAmount);
    const target = depositAmount(c.quote.accepted.total, c.deposit.rule, c.quote.accepted.parts);
    c.deposit.requiredAmount = target;
    Object.assign(c.payment, totals, { receivedAmount: totals.confirmedCollections, depositReceived: totals.netReceived >= target,
      depositRemaining: Math.max(target - totals.netReceived, 0) });
    c.payment.requiresReconciliation = c.payment.transactions.some(row => !!row.reason) || totals.overpayment > 0;
    c.payment.state = c.eligibility.payment !== 'eligible' ? 'manual-review' : c.payment.requiresReconciliation ? 'reconciliation'
      : totals.remaining === 0 && c.quote.accepted.laborFinalized ? 'verified' : c.payment.depositReceived
        ? c.installation.state === 'awaiting-arrival' ? 'deposit-received' : 'balance-due'
        : totals.netReceived > 0 ? 'pending-deposit' : c.payment.requests.length ? 'pending' : 'awaiting-request';
    if (c.payment.receipt) { c.payment.receipt.financial = copy(totals); c.payment.receipt.status = c.payment.state; c.payment.receipt.updatedAt = now().toISOString(); }
    return totals;
  }

  async function quote(itemsInput) {
    const policy = configured(), items = normalizeItems(itemsInput);
    const [products, vehicles] = await Promise.all([Product.find({ id: { $in: [...new Set(items.map(row => row.productId))] } }).lean(), Vehicle.find(nvxVehicleQuery(items.map(row => row.vehicleId))).lean()]);
    const checked = quoteCart(items, products, vehicles, { source: 'api' });
    if (!checked.valid) throw new InputError(checked.lines.find(row => row.status !== 'compatible')?.issue || 'Review the selected products.', 409);
    const components = quoteComponents({ parts: checked.total, ...policy.quote });
    if (depositAmount(components.total, policy.deposit, components.parts) > components.total) throw new InputError('The disclosed deposit exceeds the discounted quote total. Review the parts/discount policy explicitly.', 409);
    const data = { schemaVersion: 2, partsSubtotal: components.parts, labor: components.labor, fees: components.fees, discount: components.discount,
      total: components.total, currency: 'VND', laborMode: policy.quote.laborMode, laborFinalized: policy.quote.laborMode !== 'at-shop',
      depositAmount: depositAmount(components.total, policy.deposit, components.parts), depositRule: copy(policy.deposit), shop: copy(policy.shop), partsFingerprint: checked.fingerprint };
    return { ...data, quoteHash: hash(data) };
  }
  async function prepare({ id, items, products, vehicles, userId, requestedBuild, acceptedQuoteHash, acceptedQuoteTotal }) {
    const current = await quote(items);
    if (acceptedQuoteHash !== current.quoteHash || acceptedQuoteTotal !== current.total) throw new InputError('The disclosed installation quote changed. Review and accept the current quote before ordering.', 409);
    const frozen = await snapshot({ items, products, vehicles, userId, requestedBuild, aiAssetService });
    const eligible = products.every(product => product.availabilityStatus === 'in_stock' && product.specs?.['Requires quotation'] !== 'yes' && product.specs?.['Manual order review'] !== 'yes');
    const capturedAt = now().toISOString(), accepted = { version: 1, ...quoteComponents({ parts: current.partsSubtotal, labor: current.labor, fees: current.fees, discount: current.discount }),
      acceptedAt: capturedAt, acceptedBy: { type: 'customer', id: String(userId) }, quoteHash: current.quoteHash,
      laborMode: current.laborMode, laborFinalized: current.laborFinalized, pricingStatus: current.laborFinalized ? 'final-accepted' : 'parts-accepted-labor-pending' };
    return { schemaVersion: 2, revision: 0, acceptedAt: capturedAt, acceptedBy: copy(system),
      confirmation: { id: `CONF-${id}`, issuedAt: capturedAt, issuer: 'DTH system', environment: 'test' },
      shop: current.shop, quote: { accepted, history: [copy(accepted)], proposals: [] }, deposit: { rule: current.depositRule, requiredAmount: current.depositAmount },
      eligibility: { payment: eligible ? 'eligible' : 'manual-review', reason: eligible ? '' : 'Availability or quotation needs an actual Admin review before collecting a deposit.' },
      payment: { state: eligible ? 'awaiting-request' : 'manual-review', provider: 'dth-test', environment: 'test', reference: id, request: null, requests: [],
        confirmedCollections: 0, refundedAmount: 0, netReceived: 0, receivedAmount: 0, remaining: accepted.total, overpayment: 0, depositReceived: false, depositRemaining: current.depositAmount,
        receipt: null, transactions: [], requiresReconciliation: false },
      installation: { state: 'awaiting-arrival', history: [] },
      build: { state: frozen.configuration && frozen.assetReady ? 'awaiting-payment' : 'unavailable', version: 1, snapshot: copy(frozen), releasePolicy: frozen.releasePolicy === 'automatic' ? 'automatic' : 'admin-review', reviewReason: frozen.reviewReason || '', approval: null },
      manualCollections: {}, refundExecutions: {},
      notifications: [{ id: 'order-accepted', type: 'order-accepted', sender: 'DTH system', text: 'DTH system received your walk-in installation order. Pay the disclosed deposit, then come to the configured shop. No appointment is reserved.', createdAt: capturedAt, delivery: 'pending', attempts: 0 }],
    };
  }
  async function paymentRequest(userId, id, purpose = 'deposit') {
    ensureV2(await owned(userId, id));
    if (!['deposit', 'balance'].includes(purpose)) throw new InputError('Choose deposit or balance.');
    const result = await mutate(id, (c, order) => {
      if (order.status === 'demo-cancelled' || c.eligibility.payment !== 'eligible') throw new InputError('This order requires review before collecting money.', 409);
      if (pendingQuote(c)) throw new InputError('Wait for a decision on the proposed quote before creating new payment instructions.', 409);
      const amount = purpose === 'deposit' ? c.payment.depositRemaining : c.payment.remaining;
      if (!amount) throw new InputError(purpose === 'deposit' ? 'The required deposit is already received.' : 'No balance is currently due.', 409);
      if (purpose === 'balance' && !c.payment.depositReceived) throw new InputError('Receive the required deposit before requesting a balance.', 409);
      if (purpose === 'balance' && !c.quote.accepted.laborFinalized) throw new InputError('Staff must assess installation labor at the shop and the customer must accept that quote before balance collection.', 409);
      const existing = c.payment.requests.find(row => row.purpose === purpose && row.quoteVersion === c.quote.accepted.version && row.amount === amount && row.status === 'active' && Date.parse(row.expiresAt) > clock());
      if (existing) { c.payment.request = existing; return; }
      for (const row of c.payment.requests) if (row.purpose === purpose && row.status === 'active') { row.status = 'superseded'; row.supersededAt = now().toISOString(); }
      const sequence = c.payment.requests.filter(row => row.purpose === purpose).length + 1;
      const reference = `${id}-${purpose === 'deposit' ? 'D' : 'B'}${sequence}`;
      const request = { id: `PAY-${reference}`, reference, purpose, quoteVersion: c.quote.accepted.version, amount, currency: 'VND', recipient: 'DTH-TEST-ACCOUNT',
        createdAt: now().toISOString(), expiresAt: new Date(clock() + requestMs).toISOString(), status: 'active' };
      c.payment.requests.push(request); c.payment.request = request;
      if (!c.payment.depositReceived) c.payment.state = 'pending';
      notice(c, `payment-request-${purpose}-${sequence}`, 'payment-request', `DTH system issued TEST ${purpose} instructions for the accepted quote. A browser claim is not confirmation of received money.`);
    });
    await retryNotifications(id); return result;
  }
  async function recompute(id) {
    let outcomes = [];
    const result = await mutate(id, async c => {
      const requests = new Map(c.payment.requests.map(row => [row.reference, row]));
      const entries = await PaymentTransaction.find({ $or: [{ orderId: id }, { reference: { $in: [...requests.keys()] } }] }).sort({ receivedAt: 1, transactionId: 1 }).lean();
      let collections = 0, refunds = 0;
      outcomes = entries.map(entry => {
        let reason = '', counts = false;
        if (entry.kind === 'refund') { refunds += entry.amount; counts = true; }
        else if (entry.provider === 'manual-test' && entry.orderId === id && entry.currency === 'VND') { collections += entry.amount; counts = true; }
        else {
          const request = requests.get(entry.reference);
          if (!request) reason = 'No exact authorized request matches this reference.';
          else if (entry.currency !== 'VND') reason = 'Currency does not match the accepted quote.';
          else if (entry.recipient !== request.recipient) reason = 'Recipient account does not match.';
          else {
            collections += entry.amount; counts = true;
            const acceptedException = entry.reviews?.some(row => row.resolution === 'accept-for-order');
            const receivedMs = new Date(entry.receivedAt).getTime();
            if (!acceptedException && receivedMs < Date.parse(request.createdAt)) reason = 'Funds arrived before the authorized request.';
            else if (!acceptedException && receivedMs > Date.parse(request.expiresAt)) reason = 'Funds arrived after this request expired.';
            else if (!acceptedException && receivedMs > clock() + 120000) reason = 'Provider time is in the future.';
            else if (!acceptedException && request.status === 'superseded' && receivedMs > Date.parse(request.supersededAt || request.createdAt)) reason = 'Funds arrived after these payment instructions were superseded.';
          }
        }
        return { transactionId: entry.transactionId, provider: entry.provider, environment: entry.environment, reference: entry.reference, amount: entry.amount, currency: entry.currency, recipient: entry.recipient,
          kind: entry.kind || 'collection', method: entry.method || 'test-provider', receivedAt: new Date(entry.receivedAt).toISOString(),
          outcome: reason ? 'reconciliation' : 'received', reason, counts, ...(entry.actor && { actor: entry.actor }), ...(entry.reviews?.length && { reviews: entry.reviews }) };
      });
      const totals = settlementAmounts(c.quote.accepted.total, collections, refunds);
      const target = depositAmount(c.quote.accepted.total, c.deposit.rule, c.quote.accepted.parts);
      Object.assign(c.deposit, { requiredAmount: target });
      Object.assign(c.payment, totals, { receivedAmount: collections, depositReceived: totals.netReceived >= target,
        depositRemaining: Math.max(target - totals.netReceived, 0), transactions: outcomes.slice(-100),
        requiresReconciliation: outcomes.some(row => !!row.reason) || totals.overpayment > 0 });
      c.payment.state = c.eligibility.payment !== 'eligible' ? 'manual-review' : c.payment.requiresReconciliation ? 'reconciliation' : totals.remaining === 0 && c.quote.accepted.laborFinalized ? 'verified'
        : c.payment.depositReceived ? c.installation.state === 'awaiting-arrival' ? 'deposit-received' : 'balance-due'
          : totals.netReceived > 0 ? 'pending-deposit' : c.payment.requests.length ? 'pending' : 'awaiting-request';
      c.payment.reconciliationReason = outcomes.find(row => row.reason)?.reason || (totals.overpayment ? 'Verified collections exceed the accepted quote; reconcile or execute the excess refund.' : '');
      if (c.payment.depositReceived) {
        c.payment.depositReceivedAt ||= now().toISOString();
        notice(c, 'deposit-received', 'deposit-received', 'Deposit received — Awaiting customer at shop. This is not full payment, a booking or physical handover.');
      }
      if (collections > 0 || refunds > 0) {
        const prior = c.payment.receipt;
        const document = { id: `RCPT-${id}`, orderId: id, kind: 'payment-receipt', schemaVersion: 2, issuer: 'DTH system', environment: 'test', testOnly: true,
          issuedAt: prior?.issuedAt || now().toISOString(), amount: collections, currency: 'VND', transactionIds: outcomes.filter(row => row.counts).map(row => `${row.provider}:${row.environment}:${row.transactionId}`),
          status: c.payment.state, targetPurpose: requests.get(outcomes.filter(row => row.counts && row.kind !== 'refund').at(-1)?.reference)?.purpose || 'manual-collection', financial: copy(totals) };
        const { updatedAt, ...facts } = prior || {};
        c.payment.receipt = { ...document, updatedAt: hash(document) === hash(facts) ? updatedAt : now().toISOString() };
      }
      if (totals.remaining === 0 && c.quote.accepted.laborFinalized && !c.payment.requiresReconciliation) {
        c.payment.verifiedAt ||= now().toISOString();
        notice(c, 'payment-verified', 'payment-verified', 'DTH system verified the full net TEST amount for the currently accepted quote. Physical installation/handover is separate.');
        if (c.build.state !== 'released' && c.build.snapshot?.configuration && c.build.snapshot.assetReady) {
          if (c.build.releasePolicy === 'automatic') release(c, system);
          else { c.build.state = c.build.state === 'preparing' ? 'preparing' : 'waiting-review'; notice(c, 'build-review', 'build-review', 'The full net amount is received. The frozen order build awaits actual Admin review.'); }
        }
      }
    });
    for (const row of outcomes) await PaymentTransaction.updateOne({ provider: row.provider, environment: row.environment, transactionId: row.transactionId }, { $set: { outcome: row.reason || result.commerce.payment.overpayment ? 'reconciliation' : 'matched', reason: row.reason || result.commerce.payment.reconciliationReason || '', orderId: id, appliedAt: now() } }, { writeConcern: wc });
    await retryNotifications(id); return result;
  }
  async function installationAction(id, body, user) {
    exact(body, ['action', 'expectedState'], ['note']);
    if (!['check-in', 'start-work', 'complete-work', 'handover'].includes(body.action)) throw new InputError('Invalid walk-in installation action.');
    const note = body.note === undefined ? '' : text(body.note, 'staff note');
    return mutate(id, (c, order) => {
      if (c.schemaVersion !== 2 || c.installation.state !== body.expectedState) throw new InputError('Installation state changed. Refresh before continuing.', 409);
      if (order.status === 'demo-cancelled') throw new InputError('A cancelled order cannot advance installation.', 409);
      syncAcceptedFinancials(c);
      if (Object.values(c.refundExecutions || {}).some(row => row.state === 'reserved')) throw new InputError('Complete or reconcile the pending refund operation before advancing installation.', 409);
      if (!c.payment.depositReceived || c.payment.requiresReconciliation) throw new InputError('A verified sufficient deposit without unresolved transaction issues is required.', 409);
      if (pendingQuote(c)) throw new InputError('The customer must decide the quote proposal before additional work or handover.', 409);
      if (body.action !== 'check-in' && !c.quote.accepted.laborFinalized) throw new InputError('Installation labor must be assessed at the shop and accepted by the customer before work starts.', 409);
      const from = c.installation.state;
      const transitions = { 'check-in': ['awaiting-arrival', 'received'], 'start-work': ['received', 'in-progress'], 'complete-work': ['in-progress', 'work-completed'], handover: ['work-completed', 'handed-over'] };
      const [expected, target] = transitions[body.action];
      if (from !== expected) throw new InputError('This installation transition is not allowed.', 409);
      if (body.action === 'handover' && (c.payment.remaining !== 0 || c.installation.completedQuoteVersion !== c.quote.accepted.version)) throw new InputError('Complete the accepted work and settle the full remaining amount before handover.', 409);
      const event = { action: body.action, from, to: target, ...staff(user, now), quoteVersion: c.quote.accepted.version, note };
      c.installation.state = target; c.installation.history.push(event);
      if (body.action === 'complete-work') c.installation.completedQuoteVersion = c.quote.accepted.version;
      if (body.action === 'handover') { c.installation.handedOverAt = event.at; c.installation.handedOverBy = { actorId: event.actorId, actorEmail: event.actorEmail }; }
      if (c.payment.remaining > 0) c.payment.state = 'balance-due';
      notice(c, `installation-${c.installation.history.length}`, 'installation', `Admin ${user.email} recorded ${target} for this walk-in order.`);
    });
  }
  async function proposeQuote(id, body, user) {
    exact(body, ['idempotencyKey', 'parts', 'labor', 'fees', 'discount', 'reason']);
    const key = keyOf(body.idempotencyKey), components = quoteComponents(body), reason = text(body.reason, 'reason for changing the quote');
    const intentHash = hash({ components, reason });
    return mutate(id, c => {
      if (c.schemaVersion !== 2 || c.installation.state === 'handed-over') throw new InputError('This order cannot propose more work.', 409);
      if (c.installation.state === 'awaiting-arrival' && c.quote.accepted.laborMode === 'at-shop' && !c.quote.accepted.laborFinalized) throw new InputError('Check in the arriving customer before assessing installation labor at the shop.', 409);
      const prior = c.quote.proposals.find(row => row.idempotencyKey === key);
      if (prior) { if (prior.requestHash !== intentHash) throw new InputError('This quote request key was already used.', 409); return false; }
      if (pendingQuote(c)) throw new InputError('Resolve the existing quote proposal first.', 409);
      if (depositAmount(components.total, c.deposit.rule, components.parts) > components.total) throw new InputError('This discount makes the quote lower than its disclosed deposit target. Review the parts/discount amounts.', 409);
      if (c.quote.proposals.length >= 20) throw new InputError('This order has reached its quote-history limit.', 409);
      c.quote.proposals.push({ id: `QUOTE-${id}-${c.quote.proposals.length + 1}`, version: c.quote.accepted.version + 1, baseVersion: c.quote.accepted.version,
        ...components, reason, laborMode: c.quote.accepted.laborMode, laborFinalized: true, state: 'pending', proposedBy: staff(user, now), proposedAt: now().toISOString(), idempotencyKey: key, requestHash: intentHash });
      notice(c, `quote-proposal-${c.quote.proposals.length}`, 'quote-proposal', `Admin ${user.email} proposed a disclosed quote change. The current accepted price and remaining amount stay unchanged until your decision.`);
    });
  }
  async function quoteDecision(userId, id, body) {
    exact(body, ['proposalId', 'decision']); if (!['accept', 'reject'].includes(body.decision)) throw new InputError('Choose accept or reject.');
    ensureV2(await owned(userId, id));
    await mutate(id, c => {
      const proposal = c.quote.proposals.find(row => row.id === body.proposalId);
      if (!proposal || proposal.baseVersion !== c.quote.accepted.version && proposal.state === 'pending') throw new InputError('This quote proposal is no longer current.', 409);
      if (proposal.state !== 'pending') { if (proposal.state === `${body.decision}ed` || body.decision === 'accept' && proposal.state === 'accepted') return false; throw new InputError('This proposal already has another decision.', 409); }
      proposal.state = body.decision === 'accept' ? 'accepted' : 'rejected'; proposal.decision = { actorId: String(userId), at: now().toISOString(), decision: body.decision };
      if (body.decision === 'accept') {
        const next = { version: proposal.version, ...quoteComponents(proposal), acceptedAt: now().toISOString(), acceptedBy: { type: 'customer', id: String(userId) }, proposalId: proposal.id, reason: proposal.reason,
          laborMode: proposal.laborMode, laborFinalized: true, pricingStatus: 'final-accepted' };
        c.quote.accepted = next; c.quote.history.push(copy(next));
        for (const request of c.payment.requests) if (request.status === 'active') { request.status = 'superseded'; request.supersededAt = now().toISOString(); }
        c.payment.request = null;
        // The accepted liability and its derived balance commit in one CAS.
        // A later ledger refresh failure cannot leave the old zero balance
        // attached to a higher newly accepted quote.
        syncAcceptedFinancials(c);
      }
      notice(c, `quote-decision-${proposal.id}`, 'quote-decision', `The customer ${body.decision === 'accept' ? 'accepted' : 'rejected'} quote proposal ${proposal.version}.`);
    });
    return recompute(id);
  }
  async function manualPayment(id, body, user) {
    exact(body, ['idempotencyKey', 'amount', 'method', 'evidenceReference', 'note', 'confirmed']);
    const key = keyOf(body.idempotencyKey), amount = integerVnd(body.amount, 'verified manual collection', true);
    if (!['cash', 'bank'].includes(body.method) || body.confirmed !== true) throw new InputError('Staff must explicitly verify the cash/bank collection.');
    const evidenceReference = text(body.evidenceReference, 'verified evidence reference', 160), note = text(body.note, 'verification note');
    const order = ensureV2(await Order.findOne({ id }).lean());
    if (order.commerce.eligibility.payment !== 'eligible' || order.status === 'demo-cancelled') throw new InputError('Approve this active order before collecting money.', 409);
    const transactionId = `MAN-${hash(`${id}:${key}`).slice(0, 48)}`, payloadHash = hash({ id, amount, method: body.method, evidenceReference, note });
    try { await PaymentTransaction.updateOne({ provider: 'manual-test', environment: 'test', transactionId }, { $setOnInsert: { provider: 'manual-test', environment: 'test', transactionId, payloadHash, reference: id, orderId: id,
      amount, currency: 'VND', recipient: 'DTH-TEST-ACCOUNT', receivedAt: now(), verifiedAt: now(), outcome: 'pending', kind: 'collection', method: body.method, evidenceReference, actor: { ...staff(user, now), note } } }, { upsert: true, runValidators: true, writeConcern: wc }); }
    catch (error) { if (error.code !== 11000) throw error; }
    if ((await PaymentTransaction.findOne({ provider: 'manual-test', environment: 'test', transactionId }).lean()).payloadHash !== payloadHash) throw new InputError('Manual collection retry key conflicts with different facts.', 409);
    return recompute(id);
  }
  async function refund(id, body, user) {
    exact(body, ['idempotencyKey', 'amount', 'reason', 'executionReference', 'executed']);
    const key = keyOf(body.idempotencyKey), amount = integerVnd(body.amount, 'executed refund', true), reason = text(body.reason, 'refund reason'), executionReference = text(body.executionReference, 'refund execution reference', 160);
    if (body.executed !== true) throw new InputError('A requested/approved refund does not change received funds. Execute the TEST refund explicitly.');
    const transactionId = `REF-${hash(`${id}:${key}`).slice(0, 48)}`, payloadHash = hash({ id, amount, reason, executionReference });
    await mutate(id, c => {
      if (c.schemaVersion !== 2) throw new InputError('This order has no deposit workflow.', 409);
      c.refundExecutions ||= {};
      const prior = c.refundExecutions[key];
      if (prior) { if (prior.payloadHash !== payloadHash) throw new InputError('Refund retry key conflicts.', 409); return false; }
      const reserved = Object.values(c.refundExecutions).filter(row => row.state === 'reserved').reduce((sum, row) => sum + row.amount, 0);
      if (amount > c.payment.netReceived - reserved || c.installation.state === 'handed-over' && amount > c.payment.overpayment) throw new InputError('The refund exceeds the available verified refundable amount.', 409);
      c.refundExecutions[key] = { transactionId, payloadHash, amount, state: 'reserved', ...staff(user, now) };
    });
    try { await PaymentTransaction.updateOne({ provider: 'manual-test', environment: 'test', transactionId }, { $setOnInsert: { provider: 'manual-test', environment: 'test', transactionId, payloadHash, reference: id, orderId: id,
      amount, currency: 'VND', recipient: 'DTH-TEST-ACCOUNT', receivedAt: now(), verifiedAt: now(), outcome: 'pending', kind: 'refund', method: 'test-refund', executionReference, actor: { ...staff(user, now), note: reason } } }, { upsert: true, runValidators: true, writeConcern: wc }); }
    catch (error) { if (error.code !== 11000) throw error; }
    const result = await recompute(id);
    await mutate(id, c => { c.refundExecutions[key].state = 'executed'; notice(c, `refund-${transactionId}`, 'refund', `Admin ${user.email} recorded an executed TEST refund. Net received funds and remaining balance were recalculated.`); });
    return result;
  }
  function document(order, kind) {
    const c = order.commerce;
    return { schemaVersion: 2, quote: copy(c.quote.accepted), deposit: copy(c.deposit), shop: copy(c.shop), installation: copy(c.installation),
      payment: { state: c.payment.state, confirmedCollections: c.payment.confirmedCollections, refundedAmount: c.payment.refundedAmount, netReceived: c.payment.netReceived,
        remaining: c.payment.remaining, overpayment: c.payment.overpayment, depositReceived: c.payment.depositReceived },
      targetPurpose: kind === 'payment-receipt' ? c.payment.receipt?.targetPurpose || 'manual-collection' : c.payment.request?.purpose || 'deposit', kind };
  }
  return { configured, config, quote, prepare, paymentRequest, recompute, installationAction, proposeQuote, quoteDecision, manualPayment, refund, document };
}
