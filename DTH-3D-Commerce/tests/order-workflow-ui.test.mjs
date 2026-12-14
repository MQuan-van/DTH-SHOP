import test from 'node:test';
import assert from 'node:assert/strict';
import { canOpenOrderedBuild, orderBuildSummary, orderInstallationSummary, orderPaymentSummary, orderTotalForDisplay, orderTransactionKey, orderTransactionProvider, preferOrderSnapshot, workflowMoney } from '../frontend/src/shop/account/orderPayment.mjs';
import { orderDocumentHtml } from '../frontend/src/shop/orders/orderDocument.mjs';
import { createOrderRefreshCoordinator } from '../frontend/src/shop/orders/orderRefresh.mjs';

const paymentOrder = state => ({ status: 'demo-completed', paymentStatus: 'simulated', commerce: {
  schemaVersion: 1, payment: { state, provider: 'dth-test', environment: 'test' }, build: { state: 'waiting-review' },
} });
const confirmation = { id: 'CONF-DTH-TEST-ORDER', orderId: 'DTH-TEST-ORDER', kind: 'order-confirmation',
  issuedAt: '2026-12-08T12:00:00.000Z', issuer: 'DTH system', environment: 'test', testOnly: true, status: 'awaiting-payment',
  currency: 'VND', subtotal: 500_000, delivery: 0, total: 500_000,
  lines: [{ productId: 'fixture-part', vehicleId: 'yamaha-nvx-v2', name: 'Fixture part', quantity: 1, unitPrice: 500_000, lineTotal: 500_000 }],
  checkout: { recipientName: 'Test rider', addressLine: 'Isolated test street', city: 'Test city', email: 'fixture@dth.test', phone: '0900000000' } };
const receipt = { id: 'RCPT-DTH-TEST-ORDER', orderId: 'DTH-TEST-ORDER', kind: 'payment-receipt', issuer: 'DTH system',
  environment: 'test', issuedAt: confirmation.issuedAt, amount: 100_000, currency: 'VND', transactionIds: ['test-tx-1'], status: 'reconciliation', testOnly: true };

test('Order fulfilment status never implies payment or build approval', () => {
  assert.equal(orderPaymentSummary(paymentOrder('pending')).status, 'Awaiting test payment');
  assert.equal(orderPaymentSummary(paymentOrder('verified')).status, 'Test payment verified');
  assert.equal(orderPaymentSummary(paymentOrder('reconciliation')).status, 'Test funds need reconciliation');
  assert.equal(orderBuildSummary(paymentOrder('verified')), 'Build awaiting Admin review');
  const wrongEnvironment = paymentOrder('verified'); wrongEnvironment.commerce.payment.environment = 'live';
  assert.equal(orderPaymentSummary(wrongEnvironment).status, 'Payment status unavailable');
  assert.equal(orderPaymentSummary({ paymentStatus: 'simulated', checkout: { paymentMethod: 'demo-cod' } }).status, 'Simulated — no charge');
});

test('Same-ID reconciliation uses the actual provider and never infers a v2 source from its ID', () => {
  const commerce = { schemaVersion: 2, payment: { provider: 'dth-test', environment: 'test' } };
  const rows = [{ transactionId: 'shared-id', provider: 'dth-test', environment: 'test' }, { transactionId: 'shared-id', provider: 'manual-test', environment: 'test' }];
  assert.deepEqual(rows.map(row => orderTransactionProvider(commerce, row)), ['dth-test', 'manual-test']);
  assert.deepEqual(rows.map(row => orderTransactionKey(commerce, row)), ['dth-test:test:shared-id', 'manual-test:test:shared-id']);
  assert.equal(new Set(rows.map(row => orderTransactionKey(commerce, row))).size, 2);
  assert.equal(orderTransactionProvider(commerce, { transactionId: 'MAN-something' }), '');
  assert.equal(orderTransactionKey(commerce, { transactionId: 'MAN-something' }), '');
  assert.equal(orderTransactionProvider(commerce, { provider: 'dth-test', environment: 'live' }), '');
  assert.equal(orderTransactionProvider({ ...commerce, schemaVersion: 1 }, { transactionId: 'legacy-id' }), 'dth-test');
  assert.equal(orderTransactionProvider({ ...commerce, schemaVersion: 1 }, { provider: 'unknown' }), '');
});

test('Backend confirmation becomes printable test document with immutable prices and escaped content', () => {
  const document = structuredClone(confirmation);
  document.lines[0].name = '<script>window.stolen=true</script>';
  document.checkout.recipientName = '<img src=x onerror=alert(1)>';
  const html = orderDocumentHtml(document, document.orderId, 'order-confirmation');
  assert.match(html, /TEST \/ SIMULATION ONLY/);
  assert.match(html, /This confirmation does not prove payment or Admin approval/);
  assert.match(html, /&lt;script&gt;/); assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(html, /<script>|<img/); assert.match(html, /500\.000/);
});

test('Wrong order/environment/document type and broken confirmation sums cannot be downloaded as a bill', () => {
  assert.throws(() => orderDocumentHtml(confirmation, 'DTH-OTHER', 'order-confirmation'), /could not be confirmed/);
  assert.throws(() => orderDocumentHtml({ ...confirmation, environment: 'live' }, confirmation.orderId, 'order-confirmation'), /could not be confirmed/);
  assert.throws(() => orderDocumentHtml(confirmation, confirmation.orderId, 'payment-receipt'), /could not be confirmed/);
  assert.throws(() => orderDocumentHtml({ ...confirmation, total: 1 }, confirmation.orderId, 'order-confirmation'), /total could not be confirmed/);
});

test('Reconciliation receipt records actual test funds without claiming full payment or release', () => {
  const html = orderDocumentHtml(receipt, receipt.orderId, 'payment-receipt');
  assert.match(html, /100\.000/); assert.match(html, /requires reconciliation/);
  assert.match(html, /does not authorize build release/);
  assert.throws(() => orderDocumentHtml({ ...receipt, transactionIds: ['test-tx-1', 'test-tx-1'] }, receipt.orderId, 'payment-receipt'), /invalid transaction/);
  assert.equal(workflowMoney(20, 'USD').includes('$'), true);
  assert.equal(workflowMoney(-1, 'VND'), 'Not provided');
});

test('Delayed same-order acknowledgement cannot replace newer reconciled payment facts', () => {
  const latest = { id: 'DTH-TEST-ORDER', updatedAt: '2026-12-08T12:01:00Z', commerce: { payment: { state: 'reconciliation' } } };
  const stale = { id: latest.id, updatedAt: '2026-12-08T12:00:00Z', commerce: { payment: { state: 'verified' } } };
  assert.equal(preferOrderSnapshot(latest, stale), latest);
  assert.equal(preferOrderSnapshot(latest, { ...latest, id: 'DTH-FOREIGN' }), latest);
  assert.equal(preferOrderSnapshot(latest, { ...stale, updatedAt: undefined }), latest);
  const fresh = { ...latest, updatedAt: '2026-12-08T12:02:00Z' };
  assert.equal(preferOrderSnapshot(latest, fresh), fresh);
});

const walkIn = () => ({ ...structuredClone(confirmation), schemaVersion: 2, status: 'deposit-received',
  quote: { version: 1, parts: 500_000, labor: 0, fees: [], discount: 0, total: 500_000, laborMode: 'at-shop', laborFinalized: false },
  deposit: { requiredAmount: 250_000, rule: { kind: 'basis-points', value: 5000, base: 'partsSubtotal', disclosure: '50% of parts; labor assessed at shop.' } },
  payment: { confirmedCollections: 250_000, refundedAmount: 0, netReceived: 250_000, remaining: 250_000, overpayment: 0, state: 'deposit-received' },
  shop: { name: 'Isolated test shop', address: 'Test address only', hours: 'Test hours only', instructions: 'Bring your bike and order code.', testOnly: true },
  installation: { state: 'awaiting-arrival' },
});

test('Verified deposit is separate from full settlement, install progress and accepted quote total', () => {
  const document = walkIn();
  const order = { ...paymentOrder('verified'), total: 100, commerce: { schemaVersion: 2,
    payment: { provider: 'dth-test', environment: 'test', state: 'deposit-received', depositReceived: true }, quote: { accepted: document.quote }, installation: document.installation } };
  assert.equal(orderPaymentSummary(order).status, 'Deposit received — Awaiting customer at shop');
  assert.equal(orderTotalForDisplay(order), 500_000);
  assert.equal(orderInstallationSummary(order), 'Awaiting customer at shop');
  order.commerce.payment.depositReceived = false;
  assert.equal(orderInstallationSummary(order), 'Awaiting deposit');
  order.commerce.installation.state = 'in-progress';
  assert.equal(orderInstallationSummary(order), 'Installation in progress');
});

test('Historical build release requires current accepted final quote and actual net funds, not a stale zero remaining', () => {
  const document = walkIn(), order = { commerce: { schemaVersion: 2, build: { state: 'released' }, quote: { accepted: { ...document.quote, laborFinalized: true } }, payment: { ...document.payment, remaining: 0 } } };
  assert.equal(canOpenOrderedBuild(order), false, 'Cached remaining zero cannot hide missing funds');
  Object.assign(order.commerce.payment, { confirmedCollections: 500_000, netReceived: 500_000 });
  assert.equal(canOpenOrderedBuild(order), true);
  order.commerce.payment.refundedAmount = 50_000;
  assert.equal(canOpenOrderedBuild(order), false, 'Retained release metadata cannot mask a later executed refund');
  order.commerce.payment.refundedAmount = 0; order.commerce.payment.requiresReconciliation = true;
  assert.equal(canOpenOrderedBuild(order), false);
  order.commerce.payment.requiresReconciliation = false; order.commerce.quote.accepted.laborFinalized = false;
  assert.equal(canOpenOrderedBuild(order), false, 'Labor zero placeholder never counts as finalized');
  order.commerce.quote.accepted.laborFinalized = true; order.commerce.quote.proposals = [{ state: 'pending' }];
  assert.equal(canOpenOrderedBuild(order), false, 'Pending quote review pauses current access while retaining release history');
  order.commerce.quote.proposals = []; order.commerce.refundExecutions = { fixture: { state: 'reserved' } };
  assert.equal(canOpenOrderedBuild(order), false, 'A reserved refund pauses access before ledger recomputation');
});

test('Walk-in confirmation/receipt show deposit, remaining and pending labor without free-service or booking claims', () => {
  const document = walkIn();
  const html = orderDocumentHtml(document, document.orderId, 'order-confirmation');
  assert.match(html, /Assessed at shop — customer approval required/);
  assert.match(html, /Not included as free service/);
  assert.match(html, /Remaining against accepted parts quote/);
  assert.match(html, /No appointment or time slot is reserved/);
  assert.match(html, /Deposit confirmation is not full payment/);
  const depositReceipt = { ...document, ...receipt, schemaVersion: 2, targetPurpose: 'deposit', status: 'deposit-received', amount: 250_000 };
  const received = orderDocumentHtml(depositReceipt, depositReceipt.orderId, 'payment-receipt');
  assert.match(received, /Test deposit receipt/);
  assert.match(received, /Deposit received — Awaiting customer at shop/);
  assert.match(received, /250\.000/);
});

test('Executed refund facts remain visible and inconsistent ledger amounts cannot become a bill', () => {
  const document = { ...walkIn(), ...receipt, schemaVersion: 2, targetPurpose: 'deposit', status: 'pending-deposit' };
  document.payment = { confirmedCollections: 250_000, refundedAmount: 50_000, netReceived: 200_000, remaining: 300_000, overpayment: 0 };
  const html = orderDocumentHtml(document, document.orderId, 'payment-receipt');
  assert.match(html, /Executed test refunds/); assert.match(html, /50\.000/); assert.match(html, /300\.000/);
  assert.throws(() => orderDocumentHtml({ ...document, payment: { ...document.payment, netReceived: 250_000 } }, document.orderId, 'payment-receipt'), /collected balance could not be confirmed/);
});

test('Documents accept the backend maximum of twenty disclosed fees with hundred-character labels', () => {
  const document = walkIn();
  document.quote.fees = Array.from({ length: 20 }, (_, index) => ({ label: `${String(index).padStart(2, '0')}${'x'.repeat(98)}`, amount: 1_000 }));
  document.quote.total += 20_000; document.payment.remaining += 20_000;
  assert.match(orderDocumentHtml(document, document.orderId, 'order-confirmation'), /520\.000/);
  document.quote.fees.push({ label: 'Too many', amount: 0 });
  assert.throws(() => orderDocumentHtml(document, document.orderId, 'order-confirmation'), /accepted quote/);
});

test('Order notifications coalesce authoritative refresh and wait for an in-flight mutation ACK', () => {
  let current = true, busy = false, refreshes = 0, callback = null, schedules = 0, cancelled = 0;
  const gate = createOrderRefreshCoordinator({ isCurrent: () => current, isBusy: () => busy, refresh: () => refreshes++,
    schedule: fn => { callback = fn; return ++schedules; }, cancel: () => cancelled++ });
  gate.request(); gate.request(); gate.request();
  assert.equal(schedules, 1); callback(); assert.equal(refreshes, 1);
  busy = true; gate.request(); callback(); assert.equal(refreshes, 1);
  assert.equal(schedules, 2, 'No polling timer spins while the mutation is pending');
  busy = false; gate.settled(); assert.equal(schedules, 3); callback(); assert.equal(refreshes, 2);
  gate.request(); current = false; callback(); assert.equal(refreshes, 2, 'Previous account notification cannot update the next account');
  current = true; gate.request(); gate.dispose(); callback();
  assert.equal(cancelled, 1); assert.equal(refreshes, 2);
  gate.request(); assert.equal(schedules, 5, 'No new callback after unmount');
});
