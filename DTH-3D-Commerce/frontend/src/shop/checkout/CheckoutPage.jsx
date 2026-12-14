import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatMoney, normalizeItems } from '../../../../shared/domain.mjs';
import { normalizeCheckoutDetails } from '../../../../shared/checkout.mjs';
import { MODE, PREVIEW, createOrder, currentUser, requestCartQuote, loadPaymentCapabilities, requestOrderQuote } from '../api';
import { verifyOrderQuote } from './orderQuote.mjs';
import { useBuildDraft244A } from '../discovery174/BuildDraft244A';
import { useStore } from '../useStore';
import Icon from '../components/StoreIcon.jsx';
import { checkoutSubmissionSignature, finishCheckoutIntent, readSubmittedCheckoutIntent, resolveCheckoutIntent, verifyCheckoutConfirmation } from './checkoutIntent.mjs';
import styles from './CheckoutPage.module.css';

const blank = email => ({
  recipientName: '', phone: '', email: email || '', addressLine: '', city: '', note: '',
  fulfillment: 'demo-delivery', paymentMethod: 'demo-cod',
});

const quoteSource = source => source === 'api' ? 'Server checked' : source === 'flow' ? 'Flow catalog checked' : 'Preview catalog checked';
const quoteIssue = quote => quote.lines.find(line => line.status !== 'compatible')?.issue || 'The current bag needs attention.';
const money = value => value == null ? '—' : formatMoney(value);

function checkoutStorage() {
  try { return window.sessionStorage; } catch { return null; }
}

export default function CheckoutPage() {
  const store = useStore();
  const identity = store.getIdentityEpoch();
  return <CheckoutForm key={identity} store={store} identity={identity} />;
}

function CheckoutForm({ store, identity }) {
  const navigate = useNavigate();
  const build = useBuildDraft244A();
  const formId = useId();
  const owner = store.user?.id ?? (PREVIEW ? 'local-preview' : '');
  const [restoredDraft] = useState(() => store.getCheckoutDraft());
  const [form, setForm] = useState(() => restoredDraft?.form || blank(store.user?.email));
  const [quote, setQuote] = useState(null), [quoteError, setQuoteError] = useState(''), [quoting, setQuoting] = useState(false);
  const [error, setError] = useState(''), [placing, setPlacing] = useState(false), [acknowledged, setAcknowledged] = useState(restoredDraft?.acknowledged === true);
  const [refresh, setRefresh] = useState(0);
  const [submitted, setSubmitted] = useState(() => readSubmittedCheckoutIntent(checkoutStorage(), owner));
  const [capability, setCapability] = useState(null), [capabilityError, setCapabilityError] = useState(''), [capabilityAttempt, setCapabilityAttempt] = useState(0);
  const [orderQuote, setOrderQuote] = useState(null);
  const quoteEpoch = useRef(0), submitting = useRef(false), mounted = useRef(false);
  const snapshot = store.getBagSnapshot();
  const bagKey = JSON.stringify(snapshot.bag);
  const items = useMemo(() => {
    try { return snapshot.bag.length ? normalizeItems(snapshot.bag) : []; }
    catch { return []; }
  }, [bagKey]);
  const commerce = useMemo(() => {
    // A pending request retains its original version, including legacy requests.
    if (submitted) return submitted.commerce || undefined;
    if (!capability?.enabled) return undefined;
    const saved = build.draft.saved, config = saved?.configuration;
    const exact = config && items.length === config.selections.length && items.every(row => row.vehicleId === config.vehicleId && config.selections.some(part => part.productId === row.productId));
    return { paymentFlow: capability.flow, ...(exact && { requestedBuild: { id: saved.id, revision: saved.revision } }),
      ...(capability.flow === 'sandbox-v2' && orderQuote && { acceptedQuoteHash: orderQuote.quoteHash, acceptedQuoteTotal: orderQuote.total }) };
  }, [submitted, capability, build.draft.saved, items, orderQuote]);
  const walkIn = commerce?.paymentFlow === 'sandbox-v2' || !submitted && capability?.flow === 'sandbox-v2';
  const displayedPricing = submitted?.pricing || orderQuote;
  useEffect(() => {
    if (walkIn) setForm(value => value.fulfillment === 'walk-in-installation' ? value : { ...value, fulfillment: 'walk-in-installation', paymentMethod: 'test-deposit' });
  }, [walkIn]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => { store.rememberCheckoutDraft(identity, { form, acknowledged }); }, [form, acknowledged, identity, store.rememberCheckoutDraft]);
  useEffect(() => {
    let live = true; setCapability(null); setCapabilityError('');
    loadPaymentCapabilities().then(value => { if (live && identity === store.getIdentityEpoch()) setCapability(value); })
      .catch(error => { if (live && identity === store.getIdentityEpoch()) setCapabilityError(error.message || 'Could not check the payment service.'); });
    return () => { live = false; };
  }, [identity, capabilityAttempt, store.getIdentityEpoch]);

  const retryIntent = useMemo(() => {
    if (!submitted || !items.length || !owner) return null;
    try {
      const details = normalizeCheckoutDetails(form);
      return submitted.signature === checkoutSubmissionSignature(items, details, owner, commerce) ? submitted : null;
    } catch { return null; }
  }, [form, items, owner, submitted, commerce]);

  useEffect(() => {
    const epoch = ++quoteEpoch.current;
    const isCurrent = () => epoch === quoteEpoch.current && identity === store.getIdentityEpoch();
    if (!items.length) { setQuote(null); setQuoteError(''); setQuoting(false); return; }
    setQuote(null); setOrderQuote(null); setQuoting(true); setQuoteError('');
    Promise.all([requestCartQuote(items), walkIn && capability?.enabled ? requestOrderQuote(items) : Promise.resolve(null)]).then(([result, installation]) => {
      if (!isCurrent()) return;
      if (installation) setOrderQuote(verifyOrderQuote(installation, result));
      setQuote(result);
      if (!result.valid) setQuoteError(quoteIssue(result));
    }).catch(error => {
      if (isCurrent()) setQuoteError(error.message || 'Could not check the current bag.');
    }).finally(() => { if (isCurrent()) setQuoting(false); });
    return () => { if (epoch === quoteEpoch.current) quoteEpoch.current += 1; };
  }, [items, refresh, identity, store.getIdentityEpoch, walkIn, capability?.enabled]);

  function update(name, value) { setForm(current => ({ ...current, [name]: value })); setError(''); }

  function refreshPrices() {
    setQuote(null);
    setQuoting(true);
    setRefresh(value => value + 1);
  }

  function startSeparateOrder() {
    if (submitting.current) return;
    finishCheckoutIntent(submitted, checkoutStorage(), owner);
    setSubmitted(null);
    setError('');
  }

  async function place(event) {
    event.preventDefault();
    if (submitting.current || quoting || !capability || capabilityError || capability.configurationRequired || walkIn && !orderQuote && !retryIntent) return;
    if (!items.length) { setError('Your bag is empty.'); return; }
    if (!acknowledged) { setError('Confirm that this checkout is a demonstrator with no real payment or shipment.'); return; }
    const current = () => mounted.current && identity === store.getIdentityEpoch();
    if (!current() || !owner || (!PREVIEW && (store.authLoading || store.authError))) return;
    const before = store.getBagSnapshot();
    const sameBag = () => {
      const now = store.getBagSnapshot();
      return now.revision === before.revision && JSON.stringify(now.bag) === JSON.stringify(before.bag);
    };
    if (before.revision !== snapshot.revision || JSON.stringify(before.bag) !== bagKey) {
      refreshPrices();
      setError('The bag changed. Review the updated quote before placing the order.');
      return;
    }
    let checkout, signature;
    try {
      checkout = normalizeCheckoutDetails(form);
      signature = checkoutSubmissionSignature(items, checkout, owner, commerce);
    } catch (error) { setError(error.message); return; }

    const storage = checkoutStorage();
    let intent = retryIntent?.signature === signature ? retryIntent : null;
    if (submitted && !intent) return;
    if (!intent && !quote?.valid) return;
    submitting.current = true;
    setPlacing(true);
    setError('');
    try {
      if (!intent) {
        const [fresh, installation] = await Promise.all([requestCartQuote(items), walkIn ? requestOrderQuote(items) : Promise.resolve(null)]);
        if (!current()) return;
        if (!sameBag()) {
          refreshPrices();
          setError('The bag changed. Review the updated quote before placing the order.');
          return;
        }
        setQuote(fresh);
        if (installation) {
          verifyOrderQuote(installation, fresh);
          setOrderQuote(installation);
          if (installation.quoteHash !== orderQuote?.quoteHash || installation.total !== orderQuote?.total) {
            setAcknowledged(false); setError('The installation quote or deposit rule changed. Review and accept the refreshed quote.'); return;
          }
        }
        setQuoteError(fresh.valid ? '' : quoteIssue(fresh));
        if (!fresh.valid) {
          setError('The bag changed before checkout. Fix the highlighted line and review it again.');
          return;
        }
        if (quote.fingerprint !== fresh.fingerprint || quote.total !== fresh.total) {
          setError('The current price or vehicle mapping changed. Review the refreshed total, then place the order again.');
          return;
        }
        intent = resolveCheckoutIntent(signature, submitted, storage, { reviewedQuote: fresh, owner, commerce, pricing: installation });
        setSubmitted(intent);
      }

      // Retry with the original reviewed facts. The server can replay an order
      // it already accepted, even when the catalog has changed in the meantime.
      const { total, fingerprint } = intent.quote;
      const order = await createOrder(items, intent.id, acknowledged, store.data, total, fingerprint, checkout, intent.commerce);
      if (!current()) return;
      verifyCheckoutConfirmation(order, items, intent.quote, MODE, intent.commerce);
      store.setLastOrder(order);
      if (order.status !== 'demo-cancelled') {
        const cleaned = store.consumeCheckoutBag(before);
        if (!cleaned.ok || cleaned.changed && cleaned.bag.length) store.setNotice('Your order is saved. Bag changes made during checkout were kept.');
      }
      store.clearCheckoutDraft(identity);
      finishCheckoutIntent(intent, storage, owner);
      setSubmitted(null);
      navigate(`/order-complete?order=${encodeURIComponent(order.id)}`, { replace: true });
    } catch (error) {
      if (!current()) return;
      if (error.status === 409) {
        if (intent) {
          finishCheckoutIntent(intent, storage, owner);
          setSubmitted(null);
        }
        setError(`${error.message || 'The checked order changed.'} Your bag has been kept. Review the refreshed quote before retrying.`);
        refreshPrices();
      } else if (error.status === 401) {
        if (store.expireCheckoutSession(identity, { vehicleId: store.vehicleId })) store.setNotice('Your session ended. Sign in again with the same account to recover your bag.');
      } else if (error.status === 403 && intent && !PREVIEW) {
        try {
          const session = await currentUser();
          if (!current()) return;
          if (!session) {
            if (store.expireCheckoutSession(identity, { vehicleId: store.vehicleId })) store.setNotice('Your session ended. Sign in again with the same account to recover your bag.');
          } else if (session.id !== owner) {
            store.setUser(session);
          } else {
            setError('Your session was refreshed. Retry the demo order with the same details.');
          }
        } catch {
          if (current()) setError('The order could not verify your session. Check your connection and retry with the same details.');
        }
      } else {
        setError(intent
          ? 'Order confirmation was interrupted. Retry with the same details or check your orders. Your bag has been kept.'
          : 'Current prices could not be checked. Check your connection and try again.');
      }
    } finally {
      submitting.current = false;
      if (current()) setPlacing(false);
    }
  }

  if (!items.length) return <section className={styles.empty}><h1>Your bag is empty.</h1><p>Add a compatible part before opening checkout.</p><Link className={styles.primary} to="/shop">Explore parts</Link></section>;

  const checkedAt = quote?.quotedAt ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(quote.quotedAt)) : '';
  const changedIntent = Boolean(submitted && !retryIntent);
  const blocked = quoting || placing || changedIntent || !capability || !!capabilityError || capability.configurationRequired || walkIn && !displayedPricing || (!quote?.valid && !retryIntent) || !acknowledged || (!PREVIEW && (!store.user || store.authLoading || !!store.authError));

  return <section className={styles.page} data-checkout aria-busy={quoting || placing}>
    <div className={styles.container}>
      <nav className={styles.breadcrumb} aria-label="Breadcrumb"><Link to="/bag"><Icon name="back"/>Back to bag</Link><span>/</span><span aria-current="page">Checkout</span></nav>
      <header className={styles.heading}>
        <div><h1>Confirm the build<span>.</span></h1><p>{walkIn ? 'Accept the installation quote, pay the configured test deposit, then bring your bike and order code to the shop.' : 'Review your details and the checked total before placing a demo order.'}</p></div>
        <ol className={styles.steps} aria-label="Checkout progress"><li><b>01</b> Bag</li><li><b>02</b> Review</li><li aria-current="step"><b>03</b> Checkout</li><li><b>04</b> Confirmation</li></ol>
      </header>
      {error && <div className={styles.error} role="alert"><Icon name="warning"/><div><strong>Checkout needs attention.</strong><p>{error}</p></div></div>}
      <div className={styles.layout}>
        <form id={formId} className={styles.form} onSubmit={place}>
          <section className={styles.card}>
            <div className={styles.cardTitle}><div><small>01</small><h2>Contact</h2></div><span>Use test details for this FYP demonstrator.</span></div>
            <div className={styles.grid}>
              <label className={styles.wide}>Recipient name<input name="recipientName" autoComplete="name" maxLength="80" value={form.recipientName} onChange={e => update('recipientName', e.target.value)} readOnly={placing} required/></label>
              <label>Phone<input name="phone" type="tel" inputMode="tel" autoComplete="tel" maxLength="24" value={form.phone} onChange={e => update('phone', e.target.value)} readOnly={placing} required/></label>
              <label>Email<input name="email" type="email" inputMode="email" spellCheck={false} autoComplete="email" maxLength="120" value={form.email} onChange={e => update('email', e.target.value)} readOnly={placing} required/></label>
            </div>
          </section>
          {walkIn ? <section className={styles.card}>
            <div className={styles.cardTitle}><div><h2>Bring your bike to the shop</h2></div><span>No appointment or time-slot reservation.</span></div>
            {displayedPricing?.shop ? <><strong>{displayedPricing.shop.name}</strong><p>{displayedPricing.shop.address}</p><p>Opening hours: {displayedPricing.shop.hours}</p>
              {displayedPricing.shop.testOnly && <p>Shop details and deposit policy are explicitly configured TEST data.</p>}</> : <p role="status">Shop details appear with the checked quote.</p>}
            <p>Bring the bike and your order code. A deposit does not reserve parts or guarantee immediate installation.</p>
            <div className={styles.grid}><label className={styles.wide}>Order note <span>(optional)</span><textarea name="note" maxLength="300" value={form.note} onChange={e => update('note', e.target.value)} readOnly={placing} rows="3"/></label></div>
          </section> : <section className={styles.card}>
            <div className={styles.cardTitle}><div><small>02</small><h2>Demo delivery</h2></div><span>No physical shipment will be created.</span></div>
            <div className={styles.grid}>
              <label className={styles.wide}>Address<input name="addressLine" autoComplete="street-address" maxLength="180" value={form.addressLine} onChange={e => update('addressLine', e.target.value)} readOnly={placing} required/></label>
              <label className={styles.wide}>City<input name="city" autoComplete="address-level2" maxLength="80" value={form.city} onChange={e => update('city', e.target.value)} readOnly={placing} required/></label>
              <label className={styles.wide}>Order note <span>(optional)</span><textarea name="note" maxLength="300" value={form.note} onChange={e => update('note', e.target.value)} readOnly={placing} rows="3"/></label>
            </div>
          </section>}
          <section className={styles.card}>
            <div className={styles.cardTitle}><div><small>03</small><h2>Payment simulation</h2></div><span>No card or payment credential is accepted.</span></div>
            {!capability && !capabilityError && <p role="status">Checking payment options…</p>}
            {capabilityError && <div role="alert"><p>{capabilityError}</p><button type="button" onClick={() => setCapabilityAttempt(value => value + 1)}>Retry payment options</button></div>}
            {capability?.configurationRequired && <p role="alert">Walk-in deposit checkout needs the shop address, opening hours, pricing and deposit rule configured by the operator. No business policy has been assumed.</p>}
            <label className={styles.option}><input type="radio" checked readOnly/><span><strong>{walkIn ? 'Deposit first — walk in for installation' : commerce ? 'Backend test payment and ordered build' : 'Pay on delivery — demo only'}</strong><small>{walkIn ? 'The backend verifies the deposit. Receiving it does not mark the whole order paid. Test money only.' : commerce ? 'Order first, then test payment instructions. The backend verifies test funds; quotation/preorder orders wait for review. No real money is charged.' : 'Recorded as a simulated method. No money is charged.'}</small></span></label>
            {walkIn && displayedPricing && <p>{displayedPricing.depositRule.disclosure}</p>}
            <label className={styles.consent}><input type="checkbox" checked={acknowledged} disabled={placing} onChange={e => { setAcknowledged(e.target.checked); setError(''); }} required/><span>{walkIn ? 'I accept this quoted total and deposit rule. I will bring my bike and order code without an appointment. This is a test transaction, not a real charge or installation promise.' : 'I understand this is an FYP demonstrator: no real payment, shipment or manufacturer fitment guarantee.'}</span></label>
          </section>
          <p className={styles.privacy}>For evaluation, use fictitious contact and address details. Do not enter card numbers or other payment credentials.</p>
        </form>

        <aside className={styles.summary} aria-label="Checked order summary">
          <div className={styles.summaryHead}><div><p className={styles.eyebrow}>CURRENT QUOTE</p><h2>Order summary</h2></div><Icon name={quote?.valid ? 'check' : 'warning'}/></div>
          {quoting ? <p className={styles.checking} role="status">Checking current catalog…</p> : quote ? <div className={styles.quote}><strong>{quoteSource(quote.source)}</strong><time dateTime={quote.quotedAt}>{checkedAt}</time></div> : null}
          {quoteError && <p className={styles.quoteError} role="alert">{quoteError}</p>}
          <ul className={styles.lines}>{(quote?.lines || []).map(line => <li key={`${line.productId}:${line.vehicleId}`}><div><strong>{line.name}</strong><span>{line.vehicleLabel || line.vehicleId}</span><small>{line.quantity} × {money(line.unitPrice)}</small>{line.issue && <small className={styles.lineIssue}>{line.issue}</small>}</div><b>{line.status === 'compatible' ? money(line.lineTotal) : 'Unavailable'}</b></li>)}</ul>
          {walkIn ? <dl className={styles.totals} data-installation-quote>
            <div><dt>Parts</dt><dd>{money(displayedPricing?.partsSubtotal)}</dd></div><div><dt>Installation labor</dt><dd>{displayedPricing?.laborFinalized === false ? 'Quoted at shop — not yet included' : money(displayedPricing?.labor)}</dd></div>
            {(displayedPricing?.fees || []).map((fee, index) => <div key={index}><dt>{fee.label}</dt><dd>{money(fee.amount)}</dd></div>)}
            <div><dt>Discount</dt><dd>− {money(displayedPricing?.discount)}</dd></div><div className={styles.total}><dt>{displayedPricing?.laborFinalized === false ? 'Accepted parts quote · labor pending' : 'Accepted quote total'}</dt><dd>{money(displayedPricing?.total)}</dd></div>
            <div><dt>Test deposit first</dt><dd>{money(displayedPricing?.depositAmount)}</dd></div><div><dt>{displayedPricing?.laborFinalized === false ? 'Parts amount left after deposit' : 'Due after deposit'}</dt><dd>{displayedPricing ? money(displayedPricing.total - displayedPricing.depositAmount) : '—'}</dd></div>
          </dl> : <dl className={styles.totals}><div><dt>Subtotal</dt><dd>{money(quote?.subtotal)}</dd></div><div><dt>Delivery</dt><dd>Demo · 0 ₫</dd></div><div className={styles.total}><dt>Demo total</dt><dd>{money(quote?.total)}</dd></div></dl>}
          {!PREVIEW && store.authError && <p className={styles.quoteError}>Session check failed. Return to your account, then reopen checkout.</p>}
          {changedIntent && <div className={styles.pendingNotice}>
            <p role="status">An earlier order may have been accepted. Restore its bag and checkout details to retry, or check your orders first.</p>
            {!PREVIEW && <Link className={styles.quoteRetry} to="/account?view=orders">View my orders</Link>}
            <button type="button" className={styles.quoteRetry} disabled={placing} onClick={startSeparateOrder}>Start a separate demo order</button>
          </div>}
          {!PREVIEW && !store.user ? <Link className={styles.primary} to="/account?return=/checkout">Sign in to continue</Link> : <button type="submit" form={formId} className={styles.primary} disabled={blocked}>{placing ? 'Confirming order…' : quoting ? 'Checking current prices…' : retryIntent ? 'Retry demo order' : 'Place demo order'}{placing && <Icon name="lock"/>}</button>}
          {retryIntent ? <p className={styles.note}>Retry checks your earlier request for {money(retryIntent.quote.total)} and returns the original confirmation if it was accepted.</p> : <p className={styles.note}>The server checks the total and vehicle mapping before confirming the demo order.</p>}
          {quoteError && !quoting && !placing && <button type="button" className={styles.quoteRetry} onClick={refreshPrices}>Check prices again</button>}
          <Link className={styles.edit} to="/bag">Edit bag</Link>
        </aside>
      </div>
    </div>
  </section>;
}
