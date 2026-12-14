import { useEffect, useRef, useState } from 'react';
import ProductImage from '../../shop/catalog/components/ProductImage';
import { ownerKey232, receipt232, safeMoney232 } from './refinement232.logic.mjs';
import Modal232 from './Modal232';
import './refinement232.css';
import './build-receipt241.css';

/** Show confirmation only after the parent's authoritative shortlist contains the item. */
export function useBuildFeedback232({ draft, userId, vehicleId, identityEpoch = 0, onPin }) {
  const key = JSON.stringify([ownerKey232(userId, vehicleId), identityEpoch]);
  const [pending, setPending] = useState(null), [receipt, setReceipt] = useState(null), [error, setError] = useState('');
  const lock = useRef(false);
  useEffect(() => { setPending(null); setReceipt(null); setError(''); lock.current = false; }, [key]);
  useEffect(() => {
    if (!pending) return;
    const confirmed = receipt232(pending, draft, key);
    if (confirmed) { setReceipt(confirmed); setPending(null); lock.current = false; }
  }, [pending, draft, key]);
  useEffect(() => {
    if (!pending) return;
    // This timer reports a missing acknowledgement; it NEVER manufactures success or closes the modal.
    const timeout = setTimeout(() => { setError('The shortlist did not update. Try adding the part again.'); setPending(null); lock.current = false; }, 4000);
    return () => clearTimeout(timeout);
  }, [pending]);
  function add(product, trigger) {
    if (!vehicleId || lock.current || !product?.id || draft.some(p => p.id === product.id)) return;
    lock.current = true; setError('');
    const request = { product, key, previous: draft.find(p => p.category === product.category) || null, trigger };
    setPending(request);
    try { onPin(product); }
    catch (e) { setPending(null); lock.current = false; setError(e.message || 'Unable to update the shortlist.'); }
  }
  const confirmed = receipt?.key === key ? draft.find(product => product.id === receipt.product.id && product.category === receipt.product.category) : null;
  return { add, pending: Boolean(pending && pending.key === key), receipt: confirmed ? { ...receipt, product: confirmed, count: draft.length } : null, error, close: () => setReceipt(null) };
}
export default function BuildFeedback232({ receipt, vehicle, estimate, onClose, onReview, className = '',
  continueLabel = 'Continue building', reviewLabel = 'Review build', configurationName, persistenceHint }) {
  if (!receipt) return null;
  const vehicleName = [vehicle?.make, vehicle?.model].filter(Boolean).join(' ');
  return <Modal232 title={receipt.replaced ? 'Build selection updated' : 'Added to your build'} onDismiss={onClose} returnTo={receipt.trigger} className={`r232-build-confirm b241-build-receipt ${className}`}>
    {dismiss => <>
      <div className="r232-confirm-product">
        <div className="r232-confirm-art"><ProductImage product={receipt.product}/></div>
        <div><span className="r232-success"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>Selected for this build</span>
          <h3>{receipt.product.name}</h3>{receipt.product.finish && <p>{receipt.product.finish}</p>}
          <strong>{safeMoney232(receipt.product.price)}</strong>
        </div>
      </div>
      {receipt.replaced && <p className="r232-replacement">Replaces <strong>{receipt.replaced.name}</strong> in this category.</p>}
      <dl className="b241-receipt-build">
        {vehicleName && <div><dt>Motorcycle</dt><dd>{vehicleName}</dd></div>}
        {configurationName && <div><dt>Build</dt><dd>{configurationName}</dd></div>}
        <div><dt>Selected parts</dt><dd>{receipt.count}</dd></div>
        <div><dt>Parts estimate</dt><dd>{estimate === null ? 'Unavailable' : safeMoney232(estimate)}</dd></div>
      </dl>
      <p className="r232-fine">Your build draft is updated. Your shopping bag is unchanged.</p>
      {persistenceHint && <p className="r232-fine">{persistenceHint}</p>}
      <div className="r232-confirm-actions"><button type="button" className="r232-action r232-secondary" onClick={dismiss}>{continueLabel}</button><button type="button" className="r232-action" onClick={onReview}>{reviewLabel}</button></div>
    </>}
  </Modal232>;
}
