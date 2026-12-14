import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatMoney } from '../../../../shared/domain.mjs';
import { MODE, requestCartQuote } from '../../shop/api';
import { planBuildTransfer237, quoteBuildTransfer237 } from '../../shop/cart/buildTransfer237.mjs';
import { lineKey } from '../../shop/cart/cart.logic.mjs';
import ProductImage from '../../shop/catalog/components/ProductImage';
import Modal232 from '../refinement232/Modal232';
import { safeProductHref23, SYSTEMS23 } from './spatial23.logic.mjs';
import './build-commerce-review237.css';

const categoryName = id => SYSTEMS23.find(system => system.id === id)?.label || id;
const price = amount => amount === null ? 'Unavailable' : formatMoney(amount);
const keyOf = line => lineKey(line.productId, line.vehicleId);
const savedIssues = {
  missing: 'Removed from the catalog',
  inactive: 'No longer active',
  incompatible: 'No current demo match for this NVX',
  'category-changed': 'Moved to another category',
};
const quoteIssues = {
  unavailable: 'Unavailable in the current catalog',
  incompatible: 'No demo match for the selected vehicle',
  unknown: 'Compatibility unavailable',
  'price-unavailable': 'Current VND price unavailable',
};

function useBuildQuote({ store, configuration, scope }) {
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState(null);
  const identityEpoch = store.getIdentityEpoch();
  const snapshot = store.getBagSnapshot();
  const request = useMemo(() => ({ configuration, scope, identityEpoch, snapshot }),
    [configuration, scope, identityEpoch, store.data, snapshot.bag, snapshot.revision, attempt]);
  const plan = useMemo(() => planBuildTransfer237(request.configuration, request.snapshot), [request]);
  const current = response?.request === request ? response : null;

  useEffect(() => {
    if (!plan.items.length) return;
    let active = true;
    const isCurrent = () => active && store.getIdentityEpoch() === request.identityEpoch;
    quoteBuildTransfer237(plan, requestCartQuote, MODE).then(review => {
      if (isCurrent()) setResponse({ request, review });
    }).catch(() => {
      if (isCurrent()) setResponse({ request, error: 'The current quote could not be checked. Try again.' });
    });
    return () => { active = false; };
  }, [plan, request, store.getIdentityEpoch]);

  return {
    plan,
    review: current?.review,
    error: current?.error,
    loading: plan.items.length > 0 && !current,
    retry: () => setAttempt(value => value + 1),
    showFresh: review => setResponse({ request, review }),
  };
}

function quoteStatus(line) {
  if (!line) return 'Awaiting quote';
  if (line.status === 'compatible') return 'Demo catalog match';
  return quoteIssues[line.status] ?? 'Unavailable';
}

function ReviewedParts({ comparison, changes, selectionQuote, fromShop, onRemove }) {
  const current = new Map(selectionQuote?.lines.map(line => [line.productId, line]));
  return <ul className="b235-selections b237-parts" aria-label="Selected parts">
    {comparison.comparison.map(({ product, category, slotId, price: estimate }) => {
      const href = safeProductHref23(product);
      const line = current.get(product.id);
      const changed = changes.some(edit => edit.change === 'changed' && edit.toProductId === product.id);
      return <li key={product.id} data-build-selection={product.id}>
        <div className="b237-part-image"><ProductImage product={product} /></div>
        <div className="b237-part-details">
          <p className="b237-part-category">{categoryName(category)}{slotId && <> / {slotId}</>}
            {changed && <span data-build-change="changed">Changed</span>}
          </p>
          <div className="b237-part-title">
            {href ? <Link to={href} state={{ fromShop }}>{product.name}</Link> : <strong>{product.name}</strong>}
            <strong className="b237-part-price">{price(line ? (line.status === 'compatible' ? line.unitPrice : null) : estimate)}</strong>
          </div>
          <div className="b237-part-actions">
            <span className="b237-part-status" data-status={line?.status || 'pending'}>{quoteStatus(line)}</span>
            <button className="b235-quiet" type="button" aria-label={`Remove ${product.name} from build`} onClick={() => onRemove(product.id)}>Remove</button>
          </div>
        </div>
      </li>;
    })}
  </ul>;
}

function UnavailableReferences({ rows, onDismiss }) {
  if (!rows.length) return null;
  return <section className="b237-unavailable" aria-label="Unavailable references">
    <h4>{rows.length} unavailable {rows.length === 1 ? 'reference' : 'references'}</h4>
    <ul>
      {rows.map(row => <li key={row.productId}>
        <div><strong>{row.name}</strong><span>{categoryName(row.category)} · {savedIssues[row.status] || 'Unavailable'}</span></div>
        {row.dismissible && <button className="b235-quiet" type="button" onClick={() => onDismiss(row.productId)} aria-label={`Remove ${row.name} unavailable reference from this draft`}>Remove from this draft</button>}
      </li>)}
    </ul>
  </section>;
}

function TransferLines({ review }) {
  if (!review?.selectionQuote) return null;
  const { plan, selectionQuote, bagQuote } = review;
  const existing = new Map(plan.existing.map(line => [keyOf(line), line.quantity]));
  const affected = new Set(selectionQuote.lines.map(keyOf));
  const projected = new Map(bagQuote?.lines.map(line => [keyOf(line), line]));
  const otherIssues = bagQuote?.lines.filter(line => line.status !== 'compatible' && !affected.has(keyOf(line))) ?? [];
  return <>
    <ul className="b237-transfer-lines" aria-label="Build lines for this transfer">
      {selectionQuote.lines.map(line => {
        const quantity = existing.get(keyOf(line));
        const combined = projected.get(keyOf(line));
        const issue = line.status !== 'compatible' ? line : combined?.status !== 'compatible' ? combined : null;
        return <li key={keyOf(line)}>
          <div><strong>{line.name}</strong><span>{line.vehicleLabel}</span></div>
          <div><strong>{issue ? quoteStatus(issue) : quantity ? `Keep ${quantity} in bag` : 'Add 1'}</strong>
            <span>{line.status === 'compatible' ? `${formatMoney(line.unitPrice)} / item` : 'Unavailable'}</span></div>
          {issue && <p>Review this line before transferring the build.</p>}
        </li>;
      })}
    </ul>
    {otherIssues.length > 0 && <section className="b237-bag-issues" aria-label="Existing bag conflicts">
      <h3>Resolve these lines in your bag</h3>
      <ul>{otherIssues.map(line => <li key={keyOf(line)}><strong>{line.name}</strong><span>{line.vehicleLabel} · {quoteStatus(line)}</span></li>)}</ul>
    </section>}
  </>;
}

export default function BuildCommerceReview237({ comparison, changes, persistence, store, fromShop, onRemove }) {
  const { configuration, scope, saved, reviewUnavailable, onDismissReviewUnavailable, onResumeSession } = persistence;
  const quote = useBuildQuote({ store, configuration, scope });
  const { plan, review } = quote;
  const selectionQuote = review?.selectionQuote;
  const epoch = store.getIdentityEpoch();
  const selectedIds = new Set(configuration.selections.map(row => row.productId));
  const unavailable = new Map((reviewUnavailable ?? []).filter(row => !selectedIds.has(row.productId))
    .map(row => [row.productId, { ...row, dismissible: Boolean(onDismissReviewUnavailable) }]));
  const references = [...unavailable.values()];
  const unavailableKey = JSON.stringify(references.map(({ productId, status }) => [productId, status]));
  const context = useMemo(() => ({ configuration, scope, epoch, unavailableKey }), [configuration, scope, epoch, unavailableKey, saved?.id, saved?.revision]);
  const activeContext = useRef(context);
  const activeDialog = useRef(null);
  const operation = useRef(null);
  const transferButton = useRef(null);
  const [dialog, setDialog] = useState(null);
  const [checking, setChecking] = useState(null);
  const [announcement, setAnnouncement] = useState(null);
  const visible = dialog?.context === context ? dialog : null;
  const busy = Boolean(visible && checking === visible.token);
  const count = configuration.selections.length;
  const ready = Boolean(review && !plan.error && selectionQuote?.valid && review.bagQuote?.valid);
  const invalidCount = selectionQuote?.lines.filter(line => line.status !== 'compatible').length ?? 0;
  const currentPrices = new Map(selectionQuote?.lines.map(line => [line.productId, line.unitPrice]));
  const pricesChanged = selectionQuote?.valid && comparison.comparison.some(row => row.price !== currentPrices.get(row.product.id));
  const allExisting = plan.items.length > 0 && !plan.additions.length;
  const canOpen = count > 0 && !store.authLoading;

  useLayoutEffect(() => {
    activeContext.current = context;
    return () => {
      activeContext.current = null;
      activeDialog.current = null;
      operation.current = null;
    };
  }, [context]);

  function openTransfer() {
    if (!canOpen || activeDialog.current?.context === context) return;
    const next = { context, token: Symbol(), acknowledged: false, message: '', failure: '' };
    activeDialog.current = next;
    setDialog(next);
    setAnnouncement(null);
  }

  function cancelTransfer() {
    activeDialog.current = null;
    operation.current = null;
  }

  function closeTransfer() {
    cancelTransfer();
    setChecking(null);
    setDialog(null);
  }

  function viewBag(added) {
    closeTransfer();
    store.openCart(transferButton.current, added);
  }

  function signInAgain() {
    if (onResumeSession()) closeTransfer();
  }

  async function confirmTransfer() {
    if (!visible || activeDialog.current?.token !== visible.token || operation.current || !ready
      || (references.length && !visible.acknowledged)) return;
    const token = visible.token;
    const pending = { token };
    operation.current = pending;
    setChecking(token);
    const isCurrent = () => activeContext.current === context && activeDialog.current?.token === token
      && operation.current === pending && store.getIdentityEpoch() === epoch;
    try {
      const result = await store.confirmBuildTransfer({ configuration, saved, review, isCurrent });
      if (!isCurrent()) return;
      if (result.ok) {
        setAnnouncement({ context, message: result.added === 1 ? '1 build part added to your bag.'
          : result.added ? `${result.added} build parts added to your bag.` : 'Your build parts are already in the bag.' });
        const addedLine = result.added === 1 && selectionQuote.lines.find(line => keyOf(line) === keyOf(plan.additions[0]));
        viewBag(addedLine ? { key: keyOf(addedLine), name: addedLine.name, quantity: addedLine.quantity } : null);
        return;
      }
      if (result.review) quote.showFresh(result.review);
      else if (result.code === 'bag-changed') quote.retry();
      setDialog(previous => previous?.token === token ? { ...previous, message: result.message, failure: result.code } : previous);
    } catch {
      if (isCurrent()) setDialog(previous => previous?.token === token
        ? { ...previous, message: 'Could not check the current quote. Your bag has been kept. Try again.', failure: 'quote-failed' } : previous);
    } finally {
      if (operation.current === pending) {
        operation.current = null;
        setChecking(null);
      }
    }
  }

  const displayTotal = selectionQuote ? selectionQuote.total : comparison.total;
  return <>
    <header className="b235-custom-head b237-review-head">
      <div><h3 id="build-custom-title">Custom configuration</h3>
        {saved && <p className="b237-build-name">{saved.name}</p>}
        <p>{count} selected {count === 1 ? 'part' : 'parts'}{invalidCount > 0 && ` · ${invalidCount} unavailable`}</p>
      </div>
      <div className="b235-custom-total">
        <span>{selectionQuote ? 'Checked build total' : 'Parts estimate'}</span>
        <strong data-build-estimate>{price(displayTotal)}</strong>
      </div>
    </header>
    {count > 0 ? <ReviewedParts comparison={comparison} changes={changes} selectionQuote={selectionQuote} fromShop={fromShop} onRemove={onRemove} />
      : <p className="b235-empty">Choose at least one part to review a build quotation.</p>}
    <UnavailableReferences rows={references} onDismiss={onDismissReviewUnavailable} />
    <div className="b237-review-actions">
      <div className="b237-review-notices">
        {quote.loading && <p role="status">Checking current prices and compatibility…</p>}
        {quote.error && <p role="alert">{quote.error}</p>}
        {invalidCount > 0 && <p role="status">Remove or replace unavailable parts to transfer this build.</p>}
        {pricesChanged && <p role="status">The checked prices reflect catalog changes since the estimate.</p>}
        {count > 0 && <button className="b235-quiet" type="button" disabled={quote.loading} onClick={quote.retry}>{quote.error ? 'Retry quote' : 'Refresh quote'}</button>}
      </div>
      <button ref={transferButton} className="b237-primary" type="button" aria-haspopup="dialog" disabled={!canOpen} onClick={openTransfer}>Add Build to Bag</button>
    </div>
    {announcement?.context === context && <p className="b237-announcement" role="status">{announcement.message}</p>}
    {visible && <Modal232 title="Add Build to Bag" className="b237-transfer" returnTo={transferButton.current} onDismiss={closeTransfer} onDismissStart={cancelTransfer}>
      {dismiss => <div className="b237-transfer-body">
        <p>Review the lines below. Existing quantities stay as shown.</p>
        {quote.loading && <p role="status">Checking the build and shopping bag…</p>}
        {quote.error && <p role="alert">{quote.error}</p>}
        {plan.error && <p role="alert">{plan.error}</p>}
        <TransferLines review={review} />
        {allExisting && <p>Every selected part is already in the bag for this vehicle.</p>}
        {review?.bagQuote?.valid && <dl className="b237-transfer-totals">
          {selectionQuote.subtotal !== review.bagQuote.subtotal && <div><dt>Build subtotal</dt><dd>{price(selectionQuote.subtotal)}</dd></div>}
          <div><dt>Bag subtotal</dt><dd>{price(review.bagQuote.subtotal)}</dd></div>
          <div><dt>Demo bag total</dt><dd>{price(review.bagQuote.total)}</dd></div>
        </dl>}
        {references.length > 0 && <label className="b237-acknowledgement">
          <input name="eligible-only" type="checkbox" checked={visible.acknowledged} onChange={event => {
            const acknowledged = event.currentTarget.checked;
            setDialog(previous => previous?.token === visible.token ? { ...previous, acknowledged } : previous);
          }} />
          <span>Transfer eligible parts only. Skip {references.length} unavailable {references.length === 1 ? 'reference' : 'references'}.</span>
        </label>}
        {visible.message && <p role="alert">{visible.message}</p>}
        {visible.failure === 'session' && MODE !== 'preview' && <p>Sign in again with the same account to return to this build.</p>}
        <div className="b237-transfer-actions">
          <button type="button" className="b237-secondary" onClick={dismiss}>Cancel</button>
          {(plan.error || (selectionQuote?.valid && review?.bagQuote && !review.bagQuote.valid)) &&
            <button type="button" className="b237-secondary" onClick={() => viewBag()}>Review shopping bag</button>}
          {quote.error && <button type="button" className="b237-secondary" onClick={quote.retry}>Retry quote</button>}
          {visible.failure === 'session' && MODE !== 'preview' && <button type="button" className="b237-secondary" onClick={signInAgain}>Sign in again</button>}
          <button type="button" className="b237-primary" disabled={!ready || busy || visible.failure === 'saved-changed' || (references.length > 0 && !visible.acknowledged)}
            onClick={confirmTransfer}>{busy ? 'Checking current quote…' : 'Confirm transfer'}</button>
        </div>
      </div>}
    </Modal232>}
  </>;
}
