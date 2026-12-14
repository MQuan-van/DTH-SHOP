import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import BuildFeedback232 from '../../experience/refinement232/BuildFeedback232';
import { productBuildHref } from '../product/productDecision.logic.mjs';
import './build-feedback253.css';
import { ownerKey232 } from '../../experience/refinement232/refinement232.logic.mjs';
import { buildProducts } from './discovery.logic.mjs';
import { addProductToBuild244A, bindEditorVehicle244A, createBuildDraft244A, editBuildDraft244A, editorVehicle244A, productBuildOffer244A, resumeBuildDraft244A, resumeEditorVehicle244A, reviewBuildDraft244A, unresolvedBuildRows244A } from './buildDraft244A.logic.mjs';

const BuildDraftContext = createContext(null);

/** One in-memory Build draft across storefront routes, scoped to the current user and vehicle. */
export function BuildDraftProvider244A({ store, children }) {
  const navigate = useNavigate();
  const { data: catalog, error, getCatalogEpoch, getIdentityEpoch, loading, user, vehicleId: selectedVehicleId } = store;
  const userId = user?.id;
  const identityEpoch = getIdentityEpoch(), catalogEpoch = getCatalogEpoch();
  const [editor, setEditor] = useState(null);
  const context = useMemo(() => {
    const vehicleId = editorVehicle244A(editor, { userId, identityEpoch, selectedVehicleId, catalog });
    return {
      owner: ownerKey232(userId, vehicleId), identityEpoch, catalogEpoch, catalog, catalogReady: !loading && !error,
      vehicleId, selectedVehicleId: vehicleId, shoppingVehicleId: selectedVehicleId,
      eligible: buildProducts(catalog.products, catalog.vehicles, vehicleId),
    };
  }, [editor, userId, identityEpoch, catalogEpoch, catalog, loading, error, selectedVehicleId]);
  const [state, setState] = useState(() => createBuildDraft244A(context));
  const [feedback, setFeedback] = useState(null);
  const view = useMemo(() => ({ ...reviewBuildDraft244A(state, context), context }), [state, context]);
  const latest = useRef(view);
  const pendingCreate = useRef(null);
  const pendingUpdate = useRef(null);
  const interrupted = useRef(null);

  // Reconcile the same draft that Build renders, even when Detail is the mounted route.
  // A previous identity or vehicle must never regain selections when restored later.
  if (view.draft !== state) setState(view.draft);
  useLayoutEffect(() => {
    latest.current = view;
    if (pendingCreate.current?.scope !== view.draft.scope) pendingCreate.current = null;
    if (pendingUpdate.current?.scope !== view.draft.scope) pendingUpdate.current = null;
    if (!interrupted.current || !userId || identityEpoch === interrupted.current.draft.identityEpoch) return;
    const previous = interrupted.current;
    interrupted.current = null;
    const binding = resumeEditorVehicle244A(previous, { userId, role: user.role, identityEpoch });
    const resumedContext = binding && { ...context, owner: ownerKey232(userId, binding.vehicleId), vehicleId: binding.vehicleId,
      selectedVehicleId: binding.vehicleId, eligible: buildProducts(catalog.products, catalog.vehicles, binding.vehicleId) };
    const resumed = resumedContext ? resumeBuildDraft244A(previous.draft, resumedContext) : null;
    if (resumed) {
      setEditor(binding);
      if (previous.create) pendingCreate.current = { ...previous.create, scope: resumed.scope };
      if (previous.update) pendingUpdate.current = { ...previous.update, scope: resumed.scope };
      setState(resumed);
    }
  }, [view, userId, user?.role, identityEpoch, context]);

  function current(scope, catalogRequired = true) {
    const snapshot = latest.current;
    return snapshot.draft.scope === scope && snapshot.context.identityEpoch === getIdentityEpoch() &&
      (!catalogRequired || snapshot.context.catalogReady && snapshot.context.catalogEpoch === getCatalogEpoch()) ? snapshot : null;
  }

  function publish(snapshot, next) {
    if (next === snapshot.draft) return false;
    // An accepted edit/save establishes an editor choice even when the draft
    // began through a storefront add or a direct Build URL, not Garage.
    const binding = bindEditorVehicle244A(next.configuration.vehicleId, {
      userId, identityEpoch: snapshot.context.identityEpoch, catalog: snapshot.context.catalog,
    });
    if (binding) setEditor(binding);
    latest.current = { ...snapshot, draft: next };
    setState(next);
    return true;
  }

  function update(scope, transform, catalogRequired = true) {
    const snapshot = current(scope, catalogRequired);
    return snapshot ? publish(snapshot, transform(snapshot.draft, snapshot.context)) : false;
  }

  const value = {
    ...view,
    pendingCreate,
    pendingUpdate,
    offer: product => productBuildOffer244A(view.draft, view.context, product),
    selectVehicle(scope, id) {
      const snapshot = current(scope);
      const binding = snapshot && bindEditorVehicle244A(id, { userId, identityEpoch, catalog });
      if (!binding) return false;
      setEditor(binding);
      if (id !== snapshot.context.vehicleId) publish(snapshot, createBuildDraft244A({ ...snapshot.context, owner: ownerKey232(userId, id), vehicleId: id }));
      return true;
    },
    resumeSession(scope) {
      const snapshot = current(scope, false);
      if (!snapshot || !userId) return false;
      interrupted.current = { draft: snapshot.draft, userId, role: user.role, create: pendingCreate.current, update: pendingUpdate.current };
      if (!store.expireCheckoutSession(snapshot.context.identityEpoch, { vehicleId: selectedVehicleId })) {
        interrupted.current = null;
        return false;
      }
      store.setNotice('Your session expired. Please sign in again.');
      return true;
    },
    add(offer, confirmedReplacementId = null, confirmation = null) {
      const snapshot = current(offer?.scope);
      if (!snapshot) return { status: 'stale', reason: 'Your build has changed. Review your vehicle and try again.' };
      const { draft, result } = addProductToBuild244A(snapshot.draft, snapshot.context, offer, confirmedReplacementId);
      const accepted = publish(snapshot, draft);
      if (accepted && confirmation && ['added', 'replaced'].includes(result.status)) {
        setFeedback({ scope: draft.scope, productId: offer.product.id, replaced: offer.previous,
          trigger: confirmation.trigger, fromShop: confirmation.fromShop });
      }
      return result;
    },
    edit: (scope, action) => update(scope, (draft, currentContext) => editBuildDraft244A(draft, action, currentContext)),
    acceptSaved: (scope, record) => update(scope, draft => ({ ...draft, saved: record }), false),
    dismissUnavailable: (scope, productId) => update(scope, draft => ({
      ...draft, reviewUnavailable: draft.reviewUnavailable.filter(row => row.productId !== productId),
    })),
    openSaved(scope, configuration, record, unavailableRows = []) {
      const snapshot = current(scope);
      const binding = snapshot && bindEditorVehicle244A(configuration.vehicleId, { userId, identityEpoch, catalog });
      if (!binding || record.configuration.vehicleId !== configuration.vehicleId) return false;
      setEditor(binding);
      return publish(snapshot, {
        ...createBuildDraft244A({ ...snapshot.context, owner: ownerKey232(userId, configuration.vehicleId), vehicleId: configuration.vehicleId }),
        configuration, saved: record, reviewUnavailable: unresolvedBuildRows244A(unavailableRows, record.configuration),
      });
    },
  };
  const confirmedProduct = feedback?.scope === view.draft.scope
    ? view.comparison.products.find(product => product.id === feedback.productId) : null;
  const receipt = confirmedProduct ? { ...feedback, product: confirmedProduct, count: view.comparison.products.length } : null;
  const vehicle = catalog.vehicles.find(item => item.id === context.vehicleId);
  return <BuildDraftContext.Provider value={value}>{children}
    <BuildFeedback232 receipt={receipt} vehicle={vehicle} estimate={view.comparison.total}
      configurationName={view.draft.saved?.name || 'Current draft'}
      persistenceHint={view.draft.saved ? 'Save changes in Build to keep this selection after reloading.' : 'Save in My Builds to keep this selection after reloading.'}
      className="s253-build-receipt" continueLabel="Tiếp tục chọn phụ tùng" reviewLabel="Xem bản build"
      onClose={() => setFeedback(null)} onReview={() => {
        const href = productBuildHref(feedback?.fromShop, confirmedProduct);
        setFeedback(null);
        navigate(href);
      }} />
  </BuildDraftContext.Provider>;
}

export function useBuildDraft244A() {
  const value = useContext(BuildDraftContext);
  if (!value) throw new Error('Missing Build draft provider.');
  return value;
}
