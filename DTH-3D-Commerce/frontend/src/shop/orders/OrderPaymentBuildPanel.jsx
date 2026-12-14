import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatMoney } from '../../../../shared/domain.mjs';
import { studioRequest } from '../api';
import { useStore } from '../useStore';
import { useSupport } from '../support/SupportProvider';
import { canOpenOrderedBuild, orderBuildSummary, orderPaymentSummary, orderTransactionKey, orderTransactionProvider, workflowMoney } from '../account/orderPayment.mjs';
import { orderDocumentHtml } from './orderDocument.mjs';
import { createOrderRefreshCoordinator } from './orderRefresh.mjs';
import OrderDepositInstallationPanel from './OrderDepositInstallationPanel.jsx';
import './order-workflow.css';

const date = value => Number.isFinite(new Date(value).getTime())
  ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not provided';
const actor = value => value?.type === 'system' ? 'DTH system' : value?.actorEmail || value?.email || value?.name || value?.actorId || value?.id || 'Not provided';

/** Existing authenticated transport; no browser action is evidence of payment. */
export default function OrderPaymentBuildPanel({ order, onOrderChanged, onRefresh, admin = false, disabled = false }) {
  const store = useStore(), support = useSupport(), noteId = useId(), transactionId = useId();
  const [state, setState] = useState({ busy: '', error: '', notice: '' }), [note, setNote] = useState('');
  const [reviewTransaction, setReviewTransaction] = useState('');
  const [reviewResolution, setReviewResolution] = useState('note');
  const live = useRef(false), pending = useRef(null), latest = useRef(null), downloads = useRef(new Map());
  const epoch = store.getIdentityEpoch();
  const refreshQueue = useRef(null);
  latest.current = { id: order.id, owner: store.user?.id, epoch, onRefresh };
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; pending.current = null; for (const [url, timer] of downloads.current) { clearTimeout(timer); URL.revokeObjectURL(url); } downloads.current.clear(); };
  }, []);
  useEffect(() => {
    if (!support.active || !onRefresh || ![1, 2].includes(order.commerce?.schemaVersion)) return;
    const identity = { id: order.id, owner: store.user?.id, epoch };
    const coordinator = createOrderRefreshCoordinator({
      isCurrent: () => live.current && latest.current.id === identity.id && latest.current.owner === identity.owner && latest.current.epoch === identity.epoch && store.getIdentityEpoch() === identity.epoch,
      isBusy: () => !!pending.current,
      refresh: () => latest.current.onRefresh?.(),
    });
    refreshQueue.current = coordinator;
    const unsubscribe = support.subscribe((type, data) => {
      if (type === 'ready' || type === 'order-change' && data?.orderId === identity.id) coordinator.request();
    });
    const focus = () => { if (!document.hidden) coordinator.request(); };
    window.addEventListener('focus', focus);
    document.addEventListener('visibilitychange', focus);
    return () => {
      unsubscribe(); coordinator.dispose();
      if (refreshQueue.current === coordinator) refreshQueue.current = null;
      window.removeEventListener('focus', focus);
      document.removeEventListener('visibilitychange', focus);
    };
  }, [support.active, support.subscribe, order.id, order.commerce?.schemaVersion, store.user?.id, epoch, store.getIdentityEpoch, !!onRefresh]);
  const commerce = order?.commerce;
  if (![1, 2].includes(commerce?.schemaVersion)) return null;
  const payment = commerce.payment || {}, build = commerce.build || {}, request = payment.request;
  const buildAccessible = canOpenOrderedBuild(order);
  const isAdmin = admin && store.user?.role === 'admin';
  const blocked = disabled || !!state.busy;
  const base = `/orders/${encodeURIComponent(order.id)}`;
  const current = token => live.current && pending.current === token && latest.current.id === token.id &&
    latest.current.owner === token.owner && latest.current.epoch === token.epoch && store.getIdentityEpoch() === token.epoch;

  async function run(label, path, body, documentKind) {
    if (pending.current || disabled) return false;
    const token = { ...latest.current }; pending.current = token;
    setState({ busy: label, error: '', notice: '' });
    try {
      const response = await studioRequest(path, documentKind ? {} : { method: 'POST', body: JSON.stringify(body || {}) });
      if (!current(token)) return false;
      if (documentKind) {
        const html = orderDocumentHtml(response?.data, order.id, documentKind);
        const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }));
        const link = document.createElement('a'); link.href = url; link.download = `${order.id}-${documentKind}-TEST.html`;
        document.body.appendChild(link); link.click(); link.remove();
        const timer = setTimeout(() => { URL.revokeObjectURL(url); downloads.current.delete(url); }, 1000);
        downloads.current.set(url, timer);
        setState({ busy: '', error: '', notice: 'The printable test document was downloaded.' });
        return true;
      } else {
        if (response?.data?.id !== order.id || ![1, 2].includes(response.data.commerce?.schemaVersion)) throw new Error('This update could not be confirmed. Refresh the order before trying again.');
        onOrderChanged?.(response.data);
        if (!onOrderChanged) onRefresh?.();
        setNote('');
        setState({ busy: '', error: '', notice: 'Order information refreshed from DTH. Payment and build states are shown separately.' });
        return true;
      }
    } catch (error) {
      if (current(token)) {
        if (error.status === 401) { store.setUser(null); store.setNotice('Please sign in again to view this order.'); }
        else setState({ busy: '', error: error.message || 'This request failed. Refresh the order and try again.', notice: '' });
      }
    } finally { if (pending.current === token) pending.current = null; refreshQueue.current?.settled(); }
  }
  const post = (label, suffix, body) => run(label, `${base}/${suffix}`, body);
  const adminPost = (label, suffix, body) => run(label, `/admin/studio/orders/${encodeURIComponent(order.id)}/${suffix}`, body);
  const reviewPayment = () => {
    if (reviewResolution === 'accept-for-order' && !window.confirm('Allocate these backend-verified TEST funds to this order? Wrong account/currency or unverified transfers cannot be accepted.')) return;
    const transaction = transactions.find(value => orderTransactionKey(commerce, value) === reviewTransaction);
    if (!transaction) return;
    return adminPost('review-payment', 'payment-review', { transactionId: transaction.transactionId, provider: orderTransactionProvider(commerce, transaction), note: note.trim(), resolution: reviewResolution });
  };
  const notifications = Array.isArray(commerce.notifications) ? commerce.notifications : [];
  const transactions = Array.isArray(payment.transactions) ? payment.transactions : [];
  const reviews = Array.isArray(payment.reviews) ? payment.reviews : [];
  if (payment.provider !== 'dth-test' || payment.environment !== 'test') return <section className="dth-order-workflow" aria-label="Payment and ordered build"><p role="alert">This payment record uses an unsupported provider or environment. Refresh the order before continuing.</p></section>;

  return <section className="dth-order-workflow" aria-label="Payment and ordered build" data-order-workflow={order.id} data-order-payment-panel={order.id} aria-busy={!!state.busy}>
    <h3>Payment and ordered build</h3>
    <p className="dth-workflow-help">Test environment. The system can verify a test transaction while Admin is offline. No real funds are charged.</p>
    <dl className="dth-workflow-facts">
      <div><dt>Order acknowledgement</dt><dd>Received by DTH system · {date(commerce.confirmation?.issuedAt || order.createdAt)}</dd></div>
      <div><dt>Payment</dt><dd data-order-payment-state={payment.state}>{orderPaymentSummary(order).status}</dd></div>
      <div><dt>Build</dt><dd data-order-build-state={build.state}>{orderBuildSummary(order)}</dd></div>
      <div><dt>Build version</dt><dd>{Number.isSafeInteger(build.version) ? build.version : 'Not provided'}</dd></div>
    </dl>

    {commerce.schemaVersion === 2 && <OrderDepositInstallationPanel order={order} admin={isAdmin} blocked={blocked} busyAction={state.busy} run={run} />}

    <div className="dth-workflow-actions">
      <button type="button" disabled={blocked} onClick={() => run('confirmation', `${base}/confirmation`, undefined, 'order-confirmation')}>{state.busy === 'confirmation' ? 'Preparing confirmation…' : 'Download order confirmation'}</button>
      {payment.receipt && <button type="button" disabled={blocked} onClick={() => run('receipt', `${base}/receipt`, undefined, 'payment-receipt')}>{state.busy === 'receipt' ? 'Preparing receipt…' : 'Download test receipt'}</button>}
    </div>

    {commerce.eligibility?.payment === 'manual-review' ? <p className="dth-workflow-help">Payment request is waiting for eligibility review. {commerce.eligibility.reason || 'Admin must review the quote and availability before collecting a test payment.'}</p>
      : commerce.schemaVersion === 1 && !request && payment.state === 'awaiting-request' && !isAdmin && <button type="button" className="dth-workflow-primary" disabled={blocked} onClick={() => post('payment-request', 'payment-request')}>{state.busy === 'payment-request' ? 'Creating request…' : 'Create test payment request'}</button>}
    {commerce.eligibility?.approval && <p className="dth-workflow-help">Payment eligibility reviewed by {commerce.eligibility.approval.actorEmail || commerce.eligibility.approval.actorId} · {date(commerce.eligibility.approval.at)}</p>}
    {request && <section className="dth-workflow-section" aria-label="Test payment request">
      <h4>{commerce.schemaVersion === 2 ? request.purpose === 'deposit' ? 'Test deposit request' : 'Test balance request' : 'Test payment request'}</h4>
      <dl className="dth-workflow-facts"><div><dt>Reference</dt><dd translate="no">{request.reference}</dd></div><div><dt>Test recipient</dt><dd>{typeof request.recipient === 'string' ? request.recipient : 'Not provided'}</dd></div><div><dt>Requested amount</dt><dd>{formatMoney(request.amount)}</dd></div><div><dt>Currency / environment</dt><dd>{request.currency} / test</dd></div><div><dt>Expires</dt><dd>{date(request.expiresAt)}</dd></div></dl>
      <p className="dth-workflow-help">A test provider event or backend verification confirms funds. A browser redirect, transfer image or customer claim does not confirm payment.</p>
      {Number.isFinite(new Date(request.expiresAt).getTime()) && new Date(request.expiresAt).getTime() < Date.now() && payment.state !== 'verified' && <p className="dth-workflow-warning">This request time has passed. Recheck with the backend; late transfers need reconciliation. {!isAdmin && <Link to="/account?view=messages">Contact DTH support</Link>}</p>}
    </section>}
    {commerce.schemaVersion === 1 && !!payment.receivedAmount && <p>Test funds recorded: <strong>{formatMoney(payment.receivedAmount)}</strong>{payment.state === 'reconciliation' ? '. Reconciliation is required before build release.' : '.'}</p>}
    {payment.state === 'reconciliation' && <p className="dth-workflow-warning">DTH has retained the incoming test transaction. The amount, reference or timing needs review. Do not submit another payment claim to change this status.</p>}
    {!isAdmin && request && <button type="button" disabled={blocked} onClick={() => post('recheck', 'payment-recheck')}>{state.busy === 'recheck' ? 'Checking with backend…' : 'Recheck payment with backend'}</button>}

    <section className="dth-workflow-section" aria-label="Ordered build release">
      <h4>Ordered build</h4>
      <p>{orderBuildSummary(order)}. {build.reviewReason || 'This version is stored with the order and is separate from later Garage edits.'}</p>
      {build.approval && <p className="dth-workflow-help">Admin approval: {build.approval.actorEmail || build.approval.actorId} · {date(build.approval.at)}</p>}
      {build.preparedAt && <p className="dth-workflow-help">Preparation started by {actor(build.preparedBy)} · {date(build.preparedAt)}</p>}
      {build.state === 'released' && <><p className="dth-workflow-help">Released by {actor(build.releasedBy)} · {date(build.releasedAt)}. This is configuration access, not physical delivery.</p>{!buildAccessible && <p className="dth-workflow-warning">The release history is retained. Access is paused while quote/refund review, finalized labor, full net settlement or reconciliation is outstanding.</p>}{!isAdmin && buildAccessible && <Link className="dth-workflow-primary" to={`/shop?mode=build&orderBuild=${encodeURIComponent(order.id)}`}>Open ordered build</Link>}</>}
    </section>

    {isAdmin && <section className="dth-workflow-section dth-workflow-admin" aria-label="Order workflow actions">
      <h4>Review and preparation</h4>
      <label htmlFor={noteId}>Review note</label><textarea id={noteId} name="reviewNote" rows={3} maxLength={500} value={note} disabled={blocked} onChange={event => setNote(event.target.value)} placeholder="Record the decision and next step…" />
      {payment.state === 'reconciliation' && <><label htmlFor={transactionId}>Transaction to review</label><select id={transactionId} name="reviewTransactionId" value={reviewTransaction} disabled={blocked} onChange={event => setReviewTransaction(event.target.value)}><option value="">Choose a recorded transaction…</option>{transactions.filter(transaction => orderTransactionKey(commerce, transaction)).map(transaction => <option key={orderTransactionKey(commerce, transaction)} value={orderTransactionKey(commerce, transaction)}>{orderTransactionProvider(commerce, transaction)} · {transaction.transactionId} · {workflowMoney(transaction.amount, transaction.currency)}</option>)}</select><label htmlFor={`${transactionId}-resolution`}>Reconciliation decision</label><select id={`${transactionId}-resolution`} name="paymentReviewResolution" value={reviewResolution} disabled={blocked} onChange={event => setReviewResolution(event.target.value)}><option value="note">Record note only</option><option value="accept-for-order">Allocate verified funds to this order</option><option value="refund-required">Refund required — not executed</option></select></>}
      <div className="dth-workflow-actions">
        {commerce.eligibility?.payment === 'manual-review' && <button type="button" disabled={blocked || note.trim().length < 5} onClick={() => adminPost('approve-order', 'order-approval', { action: 'approve', note: note.trim() })}>{state.busy === 'approve-order' ? 'Approving eligibility…' : 'Approve test payment eligibility'}</button>}
        {build.state === 'waiting-review' && !build.approval && <button type="button" disabled={blocked} onClick={() => adminPost('approve-build', 'build-action', { action: 'approve', expectedState: build.state })}>{state.busy === 'approve-build' ? 'Approving build…' : 'Approve ordered build'}</button>}
        {build.state === 'waiting-review' && build.approval && <button type="button" disabled={blocked} onClick={() => adminPost('prepare-build', 'build-action', { action: 'prepare', expectedState: build.state })}>{state.busy === 'prepare-build' ? 'Starting preparation…' : 'Start build preparation'}</button>}
        {build.state === 'preparing' && <button type="button" disabled={blocked || payment.state !== 'verified'} onClick={() => adminPost('release-build', 'build-action', { action: 'release', expectedState: build.state })}>{state.busy === 'release-build' ? 'Releasing build…' : 'Release ordered build'}</button>}
        {payment.state === 'reconciliation' && <button type="button" disabled={blocked || note.trim().length < 5 || !transactions.some(transaction => orderTransactionKey(commerce, transaction) === reviewTransaction)} onClick={reviewPayment}>{state.busy === 'review-payment' ? 'Saving review…' : 'Record reconciliation decision'}</button>}
      </div>
      {transactions.length > 0 && <><h4>Backend transaction records</h4><ul className="dth-workflow-records">{transactions.map(transaction => <li key={orderTransactionKey(commerce, transaction) || `unconfirmed:${transaction.transactionId}`}><strong translate="no">{transaction.transactionId}</strong><small>Source: {orderTransactionProvider(commerce, transaction) || 'Not confirmed'}</small><span>{transaction.kind === 'refund' ? 'Executed test refund' : transaction.method && transaction.method !== 'test-provider' ? 'Staff-verified test collection' : 'Test provider transfer'} · {workflowMoney(transaction.amount, transaction.currency)} · {transaction.outcome}</span><span>{transaction.reason || 'Recorded by the backend'} · {date(transaction.receivedAt)}</span>{transaction.actor && <small>{actor(transaction.actor)} · {date(transaction.actor.at)} · {transaction.actor.note}</small>}{transaction.reviews?.map((review, index) => <small key={`${review.at}:${index}`}>{review.actorEmail || review.actorId} · {date(review.at)} · {review.resolution || 'note'}: {review.note}</small>)}</li>)}</ul></>}
      {reviews.map((review, index) => <p className="dth-workflow-help" key={review.id || index}>{review.actorEmail || review.actorId} · {date(review.at)}: {review.note}</p>)}
    </section>}

    <section className="dth-workflow-section" aria-label="DTH system updates">
      <h4>DTH system updates</h4>
      {notifications.length ? <ul className="dth-workflow-records">{notifications.map(notification => <li key={notification.id}><strong>DTH system</strong><span>{notification.text}</span><small>{date(notification.createdAt)}{notification.delivery !== 'sent' ? ' · Delivery pending; payment remains recorded' : ''}</small></li>)}</ul> : <p className="dth-workflow-help">No system update is available yet. Refresh the order to check.</p>}
      {notifications.some(notification => notification.delivery !== 'sent') && !isAdmin && <button type="button" disabled={blocked} onClick={() => post('notifications', 'notifications/retry')}>{state.busy === 'notifications' ? 'Retrying updates…' : 'Retry system updates'}</button>}
    </section>
    {state.error && <div role="alert" className="dth-workflow-error"><p>{state.error}</p>{onRefresh && <button type="button" disabled={blocked} onClick={onRefresh}>Refresh order</button>}</div>}
    {state.notice && <p className="dth-workflow-notice" role="status">{state.notice}</p>}
  </section>;
}
