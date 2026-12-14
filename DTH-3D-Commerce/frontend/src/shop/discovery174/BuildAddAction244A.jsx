import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useBuildDraft244A } from './BuildDraft244A';
import Modal232 from '../../experience/refinement232/Modal232';
import { explainFitment, vehicleCaption } from '../catalog/fitment/fitment.logic.mjs';
import { matchingPartsHref } from '../product/productDecision.logic.mjs';

export default function BuildAddAction244A({ product, fromShop, onChooseVehicle, className = '', blocked = false,
  label = 'Add to Build', selectedLabel = 'Selected for build', describedBy }) {
  const build = useBuildDraft244A();
  const [replacement, setReplacement] = useState(null), [explanation, setExplanation] = useState(null), [error, setError] = useState(null);
  const lock = useRef(false), helpId = useId();
  const offer = build.offer(product);
  const { selectedVehicleId, catalog, catalogEpoch } = build.context;
  const match = explainFitment(product, selectedVehicleId, catalog.vehicles);
  const selected = offer.status === 'selected';
  const current = value => value?.scope === build.draft.scope && value.productId === product.id && value.catalogEpoch === catalogEpoch;
  const pending = current(replacement) ? replacement : null;
  const explanationOpen = current(explanation);
  const currentError = current(error) ? error.message : '';
  const scope = () => ({ scope: build.draft.scope, productId: product.id, catalogEpoch });
  const explanationTitle = match.reason === 'no-vehicle' ? 'Choose a motorcycle first'
    : match.status === 'unknown' ? 'Compatibility needs review'
    : match.status === 'incompatible' ? 'Not listed for this motorcycle' : 'Build selection unavailable';

  function add(candidate, previousId, trigger) {
    if (lock.current) return;
    lock.current = true;
    setReplacement(null);
    try {
      // This is a synchronous canonical draft edit, not an API request. Its
      // returned status and the provider's receipt are the acknowledgement.
      const result = build.add(candidate, previousId, { trigger, fromShop });
      if (!['added', 'replaced', 'selected'].includes(result.status)) {
        setError({ ...scope(), message: result.reason || 'Unable to update your build. Try again.' });
      } else setError(null);
    } catch (failure) {
      setError({ ...scope(), message: failure?.message || 'Unable to update your build. Try again.' });
    } finally { lock.current = false; }
  }

  function start(event) {
    if (blocked || lock.current || selected) return;
    setError(null);
    if (offer.status === 'unavailable') setExplanation({ ...scope(), trigger: event.currentTarget });
    else if (offer.status === 'replace') setReplacement({ ...scope(), offer, trigger: event.currentTarget });
    else if (offer.status === 'ready') add(offer, null, event.currentTarget);
  }

  return <>
    <button type="button" className={className} onClick={start}
      aria-disabled={selected || blocked || undefined} data-product-build-state={offer.status} aria-haspopup="dialog"
      aria-describedby={offer.status === 'unavailable' ? helpId : describedBy}>
      {selected ? selectedLabel : label}
    </button>
    {offer.status === 'unavailable' && <span id={helpId} className="s253-build-instruction">{offer.reason} Activate for options.</span>}
    {currentError && <p className="s253-build-error" role="alert">{currentError}</p>}
    {explanationOpen && <Modal232 title={explanationTitle} className="s253-build-replace"
      returnTo={explanation.trigger} onDismiss={() => setExplanation(null)}>
      <p><strong>{product.name}</strong>{product.finish ? ` · ${product.finish}` : ''}</p>
      {match.vehicle && <p>{vehicleCaption(match.vehicle)}</p>}
      <p className="s253-build-explanation">{offer.reason}</p>
      <p className="s253-build-explanation">No part has been added to your build.</p>
      <div className="r232-confirm-actions">
        <button type="button" className="r232-action r232-secondary" onClick={() => setExplanation(null)}>Keep browsing</button>
        {typeof onChooseVehicle === 'function' && <button type="button" className="r232-action"
          onClick={() => { setExplanation(null); onChooseVehicle(); }}>{match.reason === 'no-vehicle' ? 'Choose motorcycle' : 'Change motorcycle'}</button>}
        {match.canExplore && <Link className="r232-action r232-secondary" to={matchingPartsHref(fromShop)}
          onClick={() => setExplanation(null)}>Find matching parts</Link>}
      </div>
    </Modal232>}
    {pending && <Modal232 title="Replace selected part?" className="s253-build-replace"
      returnTo={pending.trigger} onDismiss={() => setReplacement(null)}>
      <p>Replace <strong>{pending.offer.previous.name}</strong> with <strong>{product.name}</strong> in this category?</p>
      {match.vehicle && <p>{vehicleCaption(match.vehicle)}</p>}
      <div className="r232-confirm-actions">
        <button type="button" className="r232-action r232-secondary" onClick={() => setReplacement(null)}>Keep current part</button>
        <button type="button" className="r232-action" onClick={() => add(pending.offer, pending.offer.previous.id, pending.trigger)}>Replace part</button>
      </div>
    </Modal232>}
  </>;
}
