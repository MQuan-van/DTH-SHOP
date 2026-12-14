import { useEffect, useId, useRef, useState } from 'react';
import { Link, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { formatMoney } from '../../../../shared/domain.mjs';
import { isDemoOrderStatus, nextOrderStatuses, orderStatusLabel } from '../../../../shared/order-status.mjs';
import { studioRequest } from '../api';
import { useStore } from '../useStore';
import { orderBuildSummary, orderInstallationSummary, orderPaymentSummary, orderTotalForDisplay, preferOrderSnapshot, workflowMoney } from '../account/orderPayment.mjs';
import OrderPaymentBuildPanel from '../orders/OrderPaymentBuildPanel.jsx';
import useAdminData from './useAdminData';
import './orders.css';

const date = value => Number.isFinite(new Date(value).getTime())
  ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not provided';

/** Keep the last loaded snapshot on refresh failure, scoped to route and session. */
function useAdminOrder(id) {
  const store = useStore(), epoch = store.getIdentityEpoch(), owner = `${store.user?.id}:${epoch}`;
  const path = `/admin/studio/orders/${encodeURIComponent(id)}`;
  const [attempt, setAttempt] = useState(0), [state, setState] = useState(null);
  useEffect(() => {
    let current = true;
    setState(previous => ({ owner, path, order: previous?.owner === owner && previous.path === path ? previous.order : null, busy: true, error: '' }));
    studioRequest(path).then(result => {
      if (!current || store.getIdentityEpoch() !== epoch) return;
      if (result?.data?.id !== id) throw new Error('This order response could not be confirmed. Reload the order.');
      setState(previous => ({ owner, path, order: preferOrderSnapshot(previous?.owner === owner && previous.path === path ? previous.order : null, result.data), busy: false, error: '' }));
    }).catch(error => {
      if (current && store.getIdentityEpoch() === epoch) setState(previous => ({ ...previous, busy: false, error: error.message || 'The order could not be loaded. Try again.' }));
    });
    return () => { current = false; };
  }, [path, owner, epoch, attempt, id, store.getIdentityEpoch]);
  const current = state?.owner === owner && state.path === path ? state : null;
  return {
    order: current?.order, error: current?.error || '', busy: !current || current.busy,
    reload: () => setAttempt(value => value + 1),
    acknowledge: record => setState(previous => previous?.owner === owner && previous.path === path && record.id === id
      ? { ...previous, order: preferOrderSnapshot(previous.order, record), error: '' } : previous),
  };
}

function StatusEditor({ order, blocked, onSaved, onReload }) {
  const store = useStore(), selectId = useId(), [next, setNext] = useState('');
  const [state, setState] = useState({ busy: false, error: '', notice: '' });
  const active = useRef(false), request = useRef(null), latest = useRef(null);
  latest.current = { id: order.id, epoch: store.getIdentityEpoch() };
  useEffect(() => { active.current = true; return () => { active.current = false; request.current = null; }; }, []);
  useEffect(() => { setNext(''); }, [order.id, order.status]);
  const allowed = order.demoOnly === true ? nextOrderStatuses(order.status) : [];
  async function submit(event) {
    event.preventDefault();
    if (request.current || blocked || !allowed.includes(next)) return;
    if (next === 'demo-cancelled' && !window.confirm('Cancel this demo order? This status cannot be reversed.')) return;
    const intent = { id: order.id, epoch: store.getIdentityEpoch(), expectedStatus: order.status, status: next };
    request.current = intent;
    const current = () => active.current && request.current === intent && latest.current.id === intent.id &&
      latest.current.epoch === intent.epoch && store.getIdentityEpoch() === intent.epoch;
    setState({ busy: true, error: '', notice: '' });
    try {
      const result = await studioRequest(`/admin/studio/orders/${encodeURIComponent(intent.id)}/status`, {
        method: 'PUT', body: JSON.stringify({ expectedStatus: intent.expectedStatus, status: intent.status }),
      });
      if (!current()) return;
      if (result?.data?.id !== intent.id || result.data.status !== intent.status) throw new Error('The status update could not be confirmed. Reload before trying again.');
      onSaved(result.data);
      setState({ busy: false, error: '', notice: `Order updated: ${orderStatusLabel(result.data.status)}. Payment is unchanged.` });
    } catch (error) {
      if (current()) setState({ busy: false, error: error.status === 409
        ? 'This order changed or the transition is no longer available. Reload the order before trying again.'
        : error.message || 'The status could not be updated. Try again.', notice: '' });
    } finally { if (request.current === intent) request.current = null; }
  }
  return <section className="dth-order-status-editor" aria-label="Demo order processing">
    <h3>Update demo order</h3>
    {allowed.length ? <form onSubmit={submit} aria-busy={state.busy}>
      <label htmlFor={selectId}>Next order status</label>
      <select id={selectId} name="orderStatus" value={next} disabled={blocked || state.busy} onChange={event => setNext(event.target.value)}>
        <option value="">Choose a status…</option>{allowed.map(status => <option key={status} value={status}>{orderStatusLabel(status)}</option>)}
      </select>
      <button type="submit" className="dth-admin-primary" disabled={blocked || state.busy || !allowed.includes(next)}>{state.busy ? 'Updating…' : 'Update demo status'}</button>
    </form> : <p>{order.demoOnly !== true ? 'Only verified demo orders can be processed here.' : isDemoOrderStatus(order.status)
      ? 'This demo order is closed. No further status changes are available.' : 'This historical status has no supported transitions.'}</p>}
    {state.error && <div className="dth-order-update-error" role="alert"><p>{state.error}</p><button type="button" className="dth-admin-secondary" onClick={onReload} disabled={state.busy || blocked}>Reload order</button></div>}
    {state.notice && <p className="dth-order-update-notice" role="status">{state.notice}</p>}
    <p className="dth-admin-help">These fulfilment states are simulated. Updating an order does not collect payment or arrange shipment.</p>
  </section>;
}

function Detail() {
  const { id } = useParams(), location = useLocation(), resource = useAdminOrder(id), order = resource.order;
  const payment = orderPaymentSummary(order);
  return <div className="dth-admin-enter dth-orders-workspace">
    <Link className="dth-admin-back" to={`/admin/orders${location.search}`}>Back to orders</Link>
    <header className="dth-admin-heading"><h1>Order detail</h1><button type="button" className="dth-admin-secondary" disabled={resource.busy} onClick={resource.reload}>{resource.busy && order ? 'Refreshing…' : 'Refresh order'}</button></header>
    {resource.error && <div className="dth-admin-error" role="alert"><p>{resource.error}</p><button type="button" onClick={resource.reload}>Retry</button></div>}
    {!order ? !resource.error && <p role="status">Loading order…</p> : <section className="dth-admin-panel" data-admin-order-id={order.id} aria-busy={resource.busy}>
      <div className="dth-admin-heading"><div><h2>{order.id}</h2><p>{order.customerEmail} · {date(order.createdAt)}</p></div><span className="dth-admin-pill" data-order-status={order.status}>{orderStatusLabel(order.status)}</span></div>
      <dl className="dth-order-facts"><div><dt>Order status</dt><dd>{orderStatusLabel(order.status)}</dd></div><div><dt>Payment status</dt><dd>{payment.status}</dd></div><div><dt>Payment method</dt><dd>{payment.method}</dd></div>{order.updatedAt && <div><dt>Updated</dt><dd>{date(order.updatedAt)}</dd></div>}</dl>
      <div className="dth-admin-table-scroll" tabIndex={0} role="region" aria-label="Order items"><table className="dth-admin-table"><thead><tr><th>Product</th><th>Vehicle</th><th>Quantity</th><th>Unit price</th><th>Total</th></tr></thead><tbody>{order.lines.map(line => <tr key={`${line.productId}:${line.vehicleId}`}><td><strong>{line.name}</strong><small className="dth-order-sku">{line.productId}</small></td><td>{line.vehicleLabel || line.vehicleId}</td><td>{line.quantity}</td><td>{formatMoney(line.unitPrice)}</td><td>{formatMoney(line.lineTotal)}</td></tr>)}</tbody></table></div>
      <dl className="dth-order-totals">{Number.isSafeInteger(order.subtotal) && <div><dt>{order.commerce?.schemaVersion === 2 ? 'Original parts snapshot' : 'Parts subtotal'}</dt><dd>{formatMoney(order.subtotal)}</dd></div>}{order.commerce?.schemaVersion !== 2 && Number.isSafeInteger(order.delivery) && <div><dt>Demo delivery</dt><dd>{formatMoney(order.delivery)}</dd></div>}<div><dt>{order.commerce?.schemaVersion === 2 ? 'Accepted quote total' : 'Demo total'}</dt><dd><strong>{formatMoney(orderTotalForDisplay(order))}</strong></dd></div></dl>
      {order.checkout && <section className="dth-order-delivery"><h3>{order.commerce?.schemaVersion === 2 ? 'Customer contact' : 'Demo delivery details'}</h3><p>{order.checkout.recipientName}{order.commerce?.schemaVersion !== 2 && <><br />{order.checkout.addressLine}<br />{order.checkout.city}</>}</p><p>{order.checkout.phone} · {order.checkout.email}</p>{order.checkout.note && <p>{order.checkout.note}</p>}</section>}
      {order.commerce?.schemaVersion !== 2 && <StatusEditor key={order.id} order={order} blocked={resource.busy || !!resource.error} onSaved={resource.acknowledge} onReload={resource.reload} />}
      <OrderPaymentBuildPanel key={`workflow:${order.id}`} order={order} admin onOrderChanged={resource.acknowledge} onRefresh={resource.reload} disabled={!!resource.error} />
      <p className="dth-admin-help">Original prices recorded at checkout. No real payment or shipment.</p>
    </section>}
  </div>;
}

function TransactionReview({ transaction, onReviewed }) {
  const store = useStore(), noteId = useId(), [note, setNote] = useState('');
  const [resolution, setResolution] = useState('note');
  const [state, setState] = useState({ busy: false, error: '', notice: '' });
  const live = useRef(false), request = useRef(null), latest = useRef(null);
  const supportedSource = ['dth-test', 'manual-test'].includes(transaction.provider) && transaction.environment === 'test';
  latest.current = { transactionId: transaction.transactionId, provider: transaction.provider, reference: transaction.reference, epoch: store.getIdentityEpoch() };
  useEffect(() => { live.current = true; return () => { live.current = false; request.current = null; }; }, []);
  async function submit(event) {
    event.preventDefault();
    if (request.current || note.trim().length < 5 || !transaction.reference || !supportedSource) return;
    if (resolution === 'accept-for-order' && !window.confirm('Allocate these backend-verified TEST funds to this order? Wrong account/currency or unverified transfers cannot be accepted.')) return;
    const intent = { ...latest.current }; request.current = intent;
    const current = () => live.current && request.current === intent && latest.current.transactionId === intent.transactionId &&
      latest.current.reference === intent.reference && latest.current.provider === intent.provider && latest.current.epoch === intent.epoch && store.getIdentityEpoch() === intent.epoch;
    setState({ busy: true, error: '', notice: '' });
    try {
      const result = await studioRequest(`/admin/studio/orders/${encodeURIComponent(intent.reference)}/payment-review`, {
        method: 'POST', body: JSON.stringify({ transactionId: intent.transactionId, provider: intent.provider, note: note.trim(), resolution }),
      });
      if (!current()) return;
      if (result?.transaction?.transactionId !== intent.transactionId || result.transaction.provider !== intent.provider) throw new Error('The reconciliation note could not be confirmed. Refresh the queue.');
      setNote(''); setState({ busy: false, error: '', notice: 'Review recorded. Only backend-verified facts determine settlement and build release.' });
      onReviewed();
    } catch (error) { if (current()) setState({ busy: false, error: error.message || 'The review could not be saved. Try again.', notice: '' }); }
    finally { if (request.current === intent) request.current = null; }
  }
  return <li className="dth-transaction-review" data-reconciliation-transaction={transaction.transactionId} data-reconciliation-provider={transaction.provider}>
    <h3 translate="no">{transaction.transactionId}</h3>
    <dl className="dth-order-facts"><div><dt>Source / environment</dt><dd>{transaction.provider || 'Not confirmed'} / {transaction.environment || 'Not confirmed'}</dd></div><div><dt>Reference</dt><dd translate="no">{transaction.reference || 'Not provided'}</dd></div><div><dt>Test amount received</dt><dd>{workflowMoney(transaction.amount, transaction.currency)}</dd></div><div><dt>Test recipient</dt><dd>{transaction.recipient}</dd></div><div><dt>Received at</dt><dd>{date(transaction.receivedAt)}</dd></div></dl>
    <p>{transaction.reason || 'This test transaction needs reconciliation.'}</p>
    <p className="dth-admin-help">This backend ledger retains the transfer even if its reference has no matching order. A note-only decision does not match funds. Allocation still requires verified backend evidence.</p>
    {Array.isArray(transaction.reviews) && transaction.reviews.map((review, index) => <p key={`${review.at}:${index}`} className="dth-admin-help">{review.actorEmail || review.actorId} · {date(review.at)}: {review.note}</p>)}
    <form onSubmit={submit} aria-busy={state.busy}><label htmlFor={noteId}>Reconciliation note</label><textarea id={noteId} name="transactionReviewNote" rows={3} maxLength={500} value={note} disabled={state.busy} onChange={event => setNote(event.target.value)} placeholder="Record the mismatch and the next step…" /><label htmlFor={`${noteId}-resolution`}>Reconciliation decision</label><select id={`${noteId}-resolution`} name="transactionReviewResolution" value={resolution} disabled={state.busy} onChange={event => setResolution(event.target.value)}><option value="note">Record note only</option><option value="accept-for-order">Allocate verified funds to this order</option><option value="refund-required">Refund required — not executed</option></select><button type="submit" className="dth-admin-secondary" disabled={state.busy || note.trim().length < 5 || !transaction.reference || !supportedSource}>{state.busy ? 'Saving decision…' : 'Save reconciliation decision'}</button></form>
    {state.error && <p role="alert" className="dth-order-update-error">{state.error}</p>}{state.notice && <p role="status" className="dth-order-update-notice">{state.notice}</p>}
  </li>;
}

function List() {
  const [params, setParams] = useSearchParams(), location = useLocation(), query = params.get('q') || '';
  const [draft, setDraft] = useState(query);
  const queue = ['orders', 'builds', 'reconciliation', 'pending-deposit', 'awaiting-arrival', 'in-progress', 'balance', 'completed'].includes(params.get('queue')) ? params.get('queue') : '';
  const page = /^[1-9][0-9]{0,4}$/.test(params.get('page') || '1') ? Number(params.get('page') || 1) : 1;
  const { data, error, reload } = useAdminData(queue
    ? `/admin/studio/order-workflow?${new URLSearchParams({ bucket: queue, ...(query && { q: query }) })}`
    : `/admin/studio/orders?${params}`);
  useEffect(() => { setDraft(query); }, [query]);
  return <div className="dth-admin-enter dth-orders-workspace">
    <header className="dth-admin-heading"><h1>Demo orders</h1></header>
    <form className="dth-admin-toolbar" onSubmit={event => { event.preventDefault(); setParams({ ...(queue && { queue }), ...(draft.trim() && { q: draft.trim() }) }); }}>
      <label><span className="dth-chat-sr">Search admin orders</span><input type="search" name="orderSearch" autoComplete="off" placeholder="Order ID or product…" value={draft} maxLength={100} onChange={event => setDraft(event.target.value)} /></label><button type="submit" className="dth-admin-secondary">Search</button>
      <label className="dth-order-queue-label">Queue<select aria-label="Order work queue" name="orderQueue" value={queue} onChange={event => setParams({ ...(event.target.value && { queue: event.target.value }), ...(query && { q: query }) })}><option value="">All orders</option><option value="pending-deposit">Awaiting deposit</option><option value="awaiting-arrival">Deposit received — Awaiting customer at shop</option><option value="in-progress">Received / installation in progress</option><option value="balance">Balance due</option><option value="completed">Handed over</option><option value="orders">Orders needing eligibility review</option><option value="builds">Digital builds needing work</option><option value="reconciliation">Payments needing reconciliation</option></select></label>
    </form>
    {error ? <div className="dth-admin-error" role="alert"><p>{error}</p><button type="button" onClick={reload}>Retry</button></div> : !data ? <p role="status">Loading orders…</p> : <>
      {queue === 'reconciliation' && <section className="dth-admin-panel dth-order-reconciliation" aria-label="Test transaction reconciliation"><h2>Test transactions needing reconciliation</h2><p className="dth-admin-help">Received test funds stay in the backend ledger. A review note does not authorize payment or physical delivery.</p>{data.transactions?.length ? <ul className="dth-transaction-reviews">{data.transactions.map(transaction => <TransactionReview key={`${transaction.provider}:${transaction.environment}:${transaction.transactionId}`} transaction={transaction} onReviewed={reload} />)}</ul> : <p>No matching transaction records.</p>}{data.limit && <p className="dth-admin-help">Showing up to {data.limit} records. Refine the search by exact transaction or order reference.</p>}</section>}
      <div className="dth-admin-table-scroll" tabIndex={0} role="region" aria-label="Orders table"><table className="dth-admin-table"><thead><tr><th>Order</th><th>Date</th><th>Items</th><th>Order status</th><th>Payment</th><th>Installation</th><th>Ordered build</th><th>Accepted / order total</th><th><span className="dth-chat-sr">View order</span></th></tr></thead><tbody>{data.data.map(order => <tr key={order.id}><td><Link to={`${encodeURIComponent(order.id)}${location.search}`}>{order.id}</Link></td><td>{date(order.createdAt)}</td><td>{order.lines.reduce((count, line) => count + line.quantity, 0)}</td><td>{orderStatusLabel(order.status)}</td><td>{orderPaymentSummary(order).status}</td><td>{orderInstallationSummary(order)}</td><td>{orderBuildSummary(order)}</td><td>{formatMoney(orderTotalForDisplay(order))}</td><td><Link className="dth-admin-secondary" to={`${encodeURIComponent(order.id)}${location.search}`}>View</Link></td></tr>)}</tbody></table>{!data.data.length && <p className="dth-chat-empty">No matching orders.</p>}</div>
      {queue ? <div className="dth-admin-pagination"><span>{data.total ?? data.data.length} matching orders</span><button type="button" onClick={reload}>Refresh queue</button></div> : <div className="dth-admin-pagination"><span>{data.total} orders</span><button type="button" disabled={page <= 1} onClick={() => setParams({ q: query, page: String(page - 1) })}>Previous</button><span>{page}</span><button type="button" disabled={page * data.pageSize >= data.total} onClick={() => setParams({ q: query, page: String(page + 1) })}>Next</button></div>}
    </>}
  </div>;
}

export default function Orders() { return <Routes><Route index element={<List />} /><Route path=":id" element={<Detail />} /></Routes>; }
