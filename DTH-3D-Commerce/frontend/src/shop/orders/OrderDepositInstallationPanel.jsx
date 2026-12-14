import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MAX_FEE_LABEL_LENGTH, MAX_QUOTE_FEES, MAX_VND } from '../../../../shared/deposit-commerce.mjs';
import { workflowMoney } from '../account/orderPayment.mjs';

const date = value => Number.isFinite(new Date(value).getTime()) ? new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Not provided';
const installationLabel = state => ({ 'awaiting-arrival': 'Awaiting customer at shop', received: 'Customer checked in at shop', 'in-progress': 'Installation in progress', 'work-completed': 'Work complete — final balance check', 'handed-over': 'Motorcycle handed over' })[state] || 'Installation state unavailable';
const actor = value => typeof value === 'string' ? value : value?.actorEmail || value?.email || value?.name || value?.actorId || value?.id || 'Not provided';
const integer = value => String(value).trim() && Number.isSafeInteger(Number(value)) && Number(value) >= 0 && Number(value) <= MAX_VND ? Number(value) : NaN;
const emptyCollection = () => ({ amount: '', method: 'cash', evidenceReference: '', note: '', confirmed: false });
const emptyRefund = () => ({ amount: '', reason: '', executionReference: '', confirmed: false });
const quoteDraft = quote => ({ parts: String(quote?.parts ?? ''), labor: quote?.laborMode === 'at-shop' && quote?.laborFinalized !== true ? '' : String(quote?.labor ?? 0), discount: String(quote?.discount ?? 0), fees: (quote?.fees || []).map(fee => ({ label: fee.label, amount: String(fee.amount) })), reason: '' });

/** Visit and money facts come from the backend; there is deliberately no booking UI. */
export default function OrderDepositInstallationPanel({ order, admin, blocked, busyAction = '', run }) {
  const commerce = order.commerce, payment = commerce.payment || {}, quote = commerce.quote?.accepted || {}, deposit = commerce.deposit || {}, shop = commerce.shop || {}, installation = commerce.installation || {};
  const labelId = useId(), collectionKey = useRef(null), refundKey = useRef(null), proposalKey = useRef(null);
  const [collection, setCollection] = useState(emptyCollection), [refund, setRefund] = useState(emptyRefund), [proposal, setProposal] = useState(() => quoteDraft(quote));
  useEffect(() => { setProposal(quoteDraft(quote)); proposalKey.current = null; }, [quote.version]);
  const base = `/orders/${encodeURIComponent(order.id)}`, adminBase = `/admin/studio/orders/${encodeURIComponent(order.id)}`;
  const proposals = Array.isArray(commerce.quote?.proposals) ? commerce.quote.proposals : [], pendingQuote = proposals.some(value => value.state === 'pending');
  const money = amount => workflowMoney(amount, quote.currency || order.currency || 'VND');
  const request = payment.request;
  const isActive = order.status !== 'demo-cancelled' && installation.state !== 'handed-over';
  const depositMet = payment.depositReceived === true;
  const laborPending = quote.laborMode === 'at-shop' && quote.laborFinalized !== true;
  const hasShopDetails = [shop.name, shop.address, shop.hours].every(value => typeof value === 'string' && value.trim());
  function keyFor(ref, body) {
    const signature = JSON.stringify({ orderId: order.id, ...body });
    if (ref.current?.signature !== signature) ref.current = { signature, key: crypto.randomUUID() };
    return ref.current.key;
  }
  async function saveCollection(event) {
    event.preventDefault(); if (blocked || !collection.confirmed) return;
    const body = { amount: integer(collection.amount), method: collection.method, evidenceReference: collection.evidenceReference.trim(), note: collection.note.trim(), confirmed: true };
    if (!Number.isSafeInteger(body.amount) || body.amount <= 0) return;
    const ok = await run('manual-collection', `${adminBase}/manual-payment`, { ...body, idempotencyKey: keyFor(collectionKey, body) });
    if (ok) { setCollection(emptyCollection()); collectionKey.current = null; }
  }
  async function saveRefund(event) {
    event.preventDefault(); if (blocked || !refund.confirmed) return;
    const body = { amount: integer(refund.amount), reason: refund.reason.trim(), executionReference: refund.executionReference.trim(), executed: true };
    if (!Number.isSafeInteger(body.amount) || body.amount <= 0) return;
    const ok = await run('refund', `${adminBase}/refund`, { ...body, idempotencyKey: keyFor(refundKey, body) });
    if (ok) { setRefund(emptyRefund()); refundKey.current = null; }
  }
  async function proposeQuote(event) {
    event.preventDefault(); if (blocked) return;
    const body = { parts: integer(proposal.parts), labor: integer(proposal.labor), discount: integer(proposal.discount), fees: proposal.fees.map(fee => ({ label: fee.label.trim(), amount: integer(fee.amount) })), reason: proposal.reason.trim() };
    if (![body.parts, body.labor, body.discount, ...body.fees.map(fee => fee.amount)].every(Number.isSafeInteger)) return;
    const ok = await run('quote-proposal', `${adminBase}/quote-proposal`, { ...body, idempotencyKey: keyFor(proposalKey, body) });
    if (ok) { setProposal(quoteDraft(quote)); proposalKey.current = null; }
  }
  function inputId(name) { return `${labelId}-${name}`; }

  return <section className="dth-workflow-section dth-installation-workflow" aria-label="Deposit and shop installation" data-order-installation={installation.state}>
    <h4>Accepted quote and deposit</h4>
    <p className="dth-workflow-help">Quote version {quote.version ?? 'not available'}. Only an accepted quote changes the amount due. Verified collections and refunds remain in the ledger.{laborPending ? ' Labor is assessed after arrival and is not included as free service.' : ''}</p>
    <dl className="dth-workflow-facts">
      <div><dt>Parts</dt><dd>{money(quote.parts)}</dd></div><div><dt>Installation labor</dt><dd data-order-labor-state={laborPending ? 'pending' : 'finalized'}>{laborPending ? 'Assessed at shop — customer approval required' : money(quote.labor)}</dd></div>
      {(quote.fees || []).map((fee, index) => <div key={`${fee.label}:${index}`}><dt>{fee.label}</dt><dd>{money(fee.amount)}</dd></div>)}
      <div><dt>Discount</dt><dd>{money(quote.discount)}</dd></div><div><dt>{laborPending ? 'Accepted parts quote — labor pending' : 'Accepted final total'}</dt><dd data-order-accepted-total>{money(quote.total)}</dd></div>
      <div><dt>Required deposit</dt><dd data-order-deposit-required>{money(deposit.requiredAmount)}</dd></div>
      <div><dt>Verified collections</dt><dd>{money(payment.confirmedCollections)}</dd></div><div><dt>Executed test refunds</dt><dd>{money(payment.refundedAmount)}</dd></div>
      <div><dt>Net collected</dt><dd data-order-net-collected>{money(payment.netReceived)}</dd></div><div><dt>{laborPending ? 'Remaining against accepted parts quote' : 'Remaining balance'}</dt><dd data-order-remaining>{money(payment.remaining)}</dd></div><div><dt>Overpayment</dt><dd>{money(payment.overpayment)}</dd></div>
    </dl>
    {deposit.rule?.disclosure && <p className="dth-workflow-help">{deposit.rule.disclosure}</p>}
    {quote.acceptedAt && <p className="dth-workflow-help">Accepted by {actor(quote.acceptedBy)} · {date(quote.acceptedAt)}</p>}
    {!admin && isActive && commerce.eligibility?.payment === 'eligible' && !pendingQuote && !depositMet && (!request || request.purpose !== 'deposit') && <button type="button" className="dth-workflow-primary" disabled={blocked} onClick={() => run('deposit-request', `${base}/payment-request`, { purpose: 'deposit' })}>{busyAction === 'deposit-request' ? 'Creating deposit request…' : 'Create test deposit request'}</button>}
    {!admin && isActive && installation.state === 'work-completed' && !laborPending && payment.remaining > 0 && !pendingQuote && (!request || request.purpose !== 'balance' || request.quoteVersion !== quote.version) && <button type="button" className="dth-workflow-primary" disabled={blocked} onClick={() => run('balance-request', `${base}/payment-request`, { purpose: 'balance' })}>{busyAction === 'balance-request' ? 'Creating balance request…' : 'Create test balance request'}</button>}

    <section className="dth-workflow-section" aria-label="Self-arrival instructions">
      <h4>{installation.state === 'awaiting-arrival' ? depositMet ? 'Deposit received — Awaiting customer at shop' : 'Visit the shop after deposit confirmation' : installationLabel(installation.state)}</h4>
      <p data-order-installation-label>{installationLabel(installation.state)}</p>
      {shop.testOnly === true && <p className="dth-workflow-help">Test shop details for this isolated demonstration.</p>}
      {hasShopDetails ? <dl className="dth-workflow-facts"><div><dt>Shop</dt><dd>{shop.name}</dd></div><div><dt>Address</dt><dd>{shop.address}</dd></div><div><dt>Opening hours</dt><dd>{shop.hours}</dd></div></dl> : <p className="dth-workflow-warning">Shop address or opening hours are not configured. Contact DTH before travelling.</p>}
      <p>Bring your motorcycle and order code <strong translate="no">{order.id}</strong>. {shop.instructions || 'Staff will verify the order and deposit when you arrive.'}</p>
      <p className="dth-workflow-help">No appointment or time slot is reserved. Deposit confirmation does not promise immediate installation or reserved parts.</p>
      {!admin && <Link to="/account?view=messages">Contact DTH support</Link>}
      {Array.isArray(installation.history) && installation.history.length > 0 && <ul className="dth-workflow-records">{installation.history.map((entry, index) => <li key={`${entry.at}:${index}`}><strong>{entry.action}</strong><span>{entry.actorEmail || entry.actorId} · {date(entry.at)}</span></li>)}</ul>}
    </section>

    {proposals.length > 0 && <section className="dth-workflow-section" aria-label="Quote adjustment history"><h4>Quote adjustment history</h4><ul className="dth-workflow-records">{proposals.map(item => <li key={item.id}><strong>Quote version {item.version} · {item.state}</strong><span>Parts {money(item.parts)} · Labor {money(item.labor)} · Fees {money((item.fees || []).reduce((sum, fee) => sum + fee.amount, 0))} · Discount {money(item.discount)} · Total {money(item.total)}</span><span>{item.reason}</span><small>Proposed by {actor(item.proposedBy)} · {date(item.proposedAt)}</small>{item.decision && <small>Decision: {item.decision.actorEmail || item.decision.actorId || actor(item.decision.by)} · {date(item.decision.at)}</small>}{!admin && item.state === 'pending' && <div className="dth-workflow-actions"><button type="button" disabled={blocked} onClick={() => run('accept-quote', `${base}/quote-decision`, { proposalId: item.id, decision: 'accept' })}>{busyAction === 'accept-quote' ? 'Accepting quote…' : 'Accept updated quote'}</button><button type="button" disabled={blocked} onClick={() => run('reject-quote', `${base}/quote-decision`, { proposalId: item.id, decision: 'reject' })}>{busyAction === 'reject-quote' ? 'Rejecting quote…' : 'Reject updated quote'}</button></div>}</li>)}</ul><p className="dth-workflow-help">A proposal does not increase your liability until you accept it. Previously received funds remain recorded.</p></section>}

    {admin && <section className="dth-workflow-section dth-workflow-admin" aria-label="Shop staff actions"><h4>Shop staff actions</h4><div className="dth-workflow-actions">
      {installation.state === 'awaiting-arrival' && <button type="button" disabled={blocked || !depositMet || pendingQuote || !isActive || payment.state === 'reconciliation'} onClick={() => run('check-in', `${adminBase}/installation-action`, { action: 'check-in', expectedState: installation.state })}>{busyAction === 'check-in' ? 'Checking in customer…' : 'Check in customer at shop'}</button>}
      {installation.state === 'received' && <button type="button" disabled={blocked || !depositMet || pendingQuote || laborPending || !isActive || payment.state === 'reconciliation'} onClick={() => run('start-work', `${adminBase}/installation-action`, { action: 'start-work', expectedState: installation.state })}>{busyAction === 'start-work' ? 'Starting installation…' : 'Start installation'}</button>}
      {installation.state === 'in-progress' && <button type="button" disabled={blocked || pendingQuote || !isActive} onClick={() => run('complete-work', `${adminBase}/installation-action`, { action: 'complete-work', expectedState: installation.state })}>{busyAction === 'complete-work' ? 'Recording completed work…' : 'Mark installation work complete'}</button>}
      {installation.state === 'work-completed' && <button type="button" disabled={blocked || pendingQuote || laborPending || payment.remaining !== 0 || payment.state !== 'verified'} onClick={() => run('handover', `${adminBase}/installation-action`, { action: 'handover', expectedState: installation.state })}>{busyAction === 'handover' ? 'Recording handover…' : 'Hand over motorcycle'}</button>}
    </div><p className="dth-workflow-help">These actions record actual staff work and its actor/time. Final handover requires completed work and verified full net settlement.</p>

      <details className="dth-workflow-disclosure"><summary>Propose a quote adjustment</summary>{laborPending && <p className="dth-workflow-help">Check the customer in first, assess labor at the shop, then send the actual amount for customer acceptance. Installation cannot start while labor is unaccepted.</p>}<form onSubmit={proposeQuote}>
        <label htmlFor={inputId('parts')}>Parts amount</label><input id={inputId('parts')} name="quoteParts" type="number" min="0" max={MAX_VND} step="1" required value={proposal.parts} disabled={blocked || pendingQuote || !isActive} onChange={event => setProposal(value => ({ ...value, parts: event.target.value }))} />
        <label htmlFor={inputId('labor')}>Installation labor assessed at shop</label><input id={inputId('labor')} name="quoteLabor" type="number" min="0" max={MAX_VND} step="1" required value={proposal.labor} disabled={blocked || pendingQuote || !isActive || installation.state === 'awaiting-arrival'} onChange={event => setProposal(value => ({ ...value, labor: event.target.value }))} />
        {proposal.fees.map((fee, index) => <div className="dth-workflow-fee" key={index}><label htmlFor={inputId(`fee-label-${index}`)}>Fee label</label><input id={inputId(`fee-label-${index}`)} name={`quoteFeeLabel${index}`} maxLength={MAX_FEE_LABEL_LENGTH} required value={fee.label} disabled={blocked || pendingQuote || !isActive} onChange={event => setProposal(value => ({ ...value, fees: value.fees.map((current, i) => i === index ? { ...current, label: event.target.value } : current) }))} /><label htmlFor={inputId(`fee-amount-${index}`)}>Fee amount</label><input id={inputId(`fee-amount-${index}`)} name={`quoteFeeAmount${index}`} type="number" min="0" max={MAX_VND} step="1" required value={fee.amount} disabled={blocked || pendingQuote || !isActive} onChange={event => setProposal(value => ({ ...value, fees: value.fees.map((current, i) => i === index ? { ...current, amount: event.target.value } : current) }))} /><button type="button" disabled={blocked || pendingQuote || !isActive} onClick={() => setProposal(value => ({ ...value, fees: value.fees.filter((_, i) => i !== index) }))}>Remove fee</button></div>)}
        <button type="button" disabled={blocked || pendingQuote || !isActive || proposal.fees.length >= MAX_QUOTE_FEES} onClick={() => setProposal(value => ({ ...value, fees: [...value.fees, { label: '', amount: '0' }] }))}>Add fee</button>
        <label htmlFor={inputId('discount')}>Discount amount</label><input id={inputId('discount')} name="quoteDiscount" type="number" min="0" max={MAX_VND} step="1" required value={proposal.discount} disabled={blocked || pendingQuote || !isActive} onChange={event => setProposal(value => ({ ...value, discount: event.target.value }))} />
        <label htmlFor={inputId('quote-reason')}>Reason for this proposal</label><textarea id={inputId('quote-reason')} name="quoteReason" maxLength={500} required value={proposal.reason} disabled={blocked || pendingQuote || !isActive} onChange={event => setProposal(value => ({ ...value, reason: event.target.value }))} />
        <button type="submit" disabled={blocked || pendingQuote || !isActive || installation.state === 'awaiting-arrival' || proposal.reason.trim().length < 5}>{busyAction === 'quote-proposal' ? 'Sending quote proposal…' : 'Send quote proposal for customer acceptance'}</button>
      </form></details>

      <details className="dth-workflow-disclosure"><summary>Record a verified test collection</summary><p className="dth-workflow-help">Record only funds staff have already verified. This does not transfer money or accept a customer claim as proof.</p><form onSubmit={saveCollection}>
        <label htmlFor={inputId('collection-amount')}>Verified collection amount</label><input id={inputId('collection-amount')} name="verifiedCollectionAmount" type="number" min="1" max={MAX_VND} step="1" required value={collection.amount} disabled={blocked || !isActive} onChange={event => setCollection(value => ({ ...value, amount: event.target.value }))} />
        <label htmlFor={inputId('method')}>Verified method</label><select id={inputId('method')} name="verifiedCollectionMethod" value={collection.method} disabled={blocked || !isActive} onChange={event => setCollection(value => ({ ...value, method: event.target.value }))}><option value="cash">Cash received — test</option><option value="bank">Bank receipt verified — test</option></select>
        <label htmlFor={inputId('evidence')}>Verification evidence reference</label><input id={inputId('evidence')} name="collectionEvidenceReference" maxLength={160} required value={collection.evidenceReference} disabled={blocked || !isActive} onChange={event => setCollection(value => ({ ...value, evidenceReference: event.target.value }))} />
        <label htmlFor={inputId('collection-note')}>Verification note</label><textarea id={inputId('collection-note')} name="collectionVerificationNote" maxLength={500} required value={collection.note} disabled={blocked || !isActive} onChange={event => setCollection(value => ({ ...value, note: event.target.value }))} />
        <label className="dth-workflow-check"><input type="checkbox" required checked={collection.confirmed} disabled={blocked || !isActive} onChange={event => setCollection(value => ({ ...value, confirmed: event.target.checked }))} />I have verified this TEST collection and its evidence.</label>
        <button type="submit" disabled={blocked || !isActive || !collection.confirmed}>{busyAction === 'manual-collection' ? 'Recording verified collection…' : 'Record verified test collection'}</button>
      </form></details>

      <details className="dth-workflow-disclosure"><summary>Record an executed test refund</summary><p className="dth-workflow-help">Record a refund only after it has actually been executed in the test environment. A customer request alone does not change the ledger.</p><form onSubmit={saveRefund}>
        <label htmlFor={inputId('refund-amount')}>Executed refund amount</label><input id={inputId('refund-amount')} name="executedRefundAmount" type="number" min="1" max={MAX_VND} step="1" required value={refund.amount} disabled={blocked} onChange={event => setRefund(value => ({ ...value, amount: event.target.value }))} />
        <label htmlFor={inputId('refund-reference')}>Refund execution reference</label><input id={inputId('refund-reference')} name="refundExecutionReference" maxLength={160} required value={refund.executionReference} disabled={blocked} onChange={event => setRefund(value => ({ ...value, executionReference: event.target.value }))} />
        <label htmlFor={inputId('refund-reason')}>Refund reason</label><textarea id={inputId('refund-reason')} name="refundReason" maxLength={500} required value={refund.reason} disabled={blocked} onChange={event => setRefund(value => ({ ...value, reason: event.target.value }))} />
        <label className="dth-workflow-check"><input type="checkbox" required checked={refund.confirmed} disabled={blocked} onChange={event => setRefund(value => ({ ...value, confirmed: event.target.checked }))} />This TEST refund has been executed and has a traceable reference.</label>
        <button type="submit" disabled={blocked || !refund.confirmed}>{busyAction === 'refund' ? 'Recording executed refund…' : 'Record executed test refund'}</button>
      </form></details>
    </section>}
  </section>;
}
