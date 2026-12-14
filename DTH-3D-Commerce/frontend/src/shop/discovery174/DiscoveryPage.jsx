import DiscoveryHeader23 from '../../experience/commerce23/DiscoveryHeader23';
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
// DTH-STORY214 — presentation only; existing store, API and cart retained.
import { isStoryView214, setShopView214 } from '../story214/story214.logic.mjs';
import { Link, useLocation, useOutletContext, useSearchParams } from 'react-router-dom';
import { useStore } from '../useStore';
import { useExperiencePolicy } from '../../experience/interaction/useExperiencePolicy';
import { getPriceCeiling, readShopQuery, selectShopProducts, patchShopQuery, resetShopFilters } from '../catalog/catalog.logic.mjs';
import { readDiscovery, changeMode, changeSpotlight, selectSpotlight, nvxChoices } from './discovery.logic.mjs';
import { isSavedBuildId236 } from '../../../../shared/saved-builds236.mjs';
import { useBuildDraft244A } from './BuildDraft244A';
import { ExploreRedirect23 as ExploreExperience } from '../../experience/commerce23/DiscoveryHeader23';
import { useSavedBuildLoad236 } from './useSavedBuildLoad236';
import { reviewBuildLoad236 } from './savedBuildLoad236.logic.mjs';
import { savedBuildReviewTarget236, withSavedBuildIdentity236 } from './savedBuildNavigation236.mjs';
import { consumeAccountVehicleHandoff, readAccountVehicleHandoff } from './accountVehicleHandoff.mjs';
import { BUILD_VEHICLE_CHANGE244A, leavesBuildDraft244A } from './buildDraft244A.logic.mjs';
import '../ux17/commerce17.css';
import './discovery174.css';
import './premium-shop.css';
import './shop-dark.css';
const CatalogPage = lazy(() => import('../catalog/ShopPage'));
const StoryShopPage214 = lazy(() => import('../story214/ShopStoryPage214.jsx'));
const BuildExperience = lazy(() => import('../../experience/commerce23/BuildExperience23'));
const OrderBuildHandoff = lazy(() => import('../../experience/commerce23/OrderBuildHandoff'));

/** One route, one StoreProvider, one cart. Catalog implementation remains untouched. */
export default function DiscoveryPage() {
  const [params] = useSearchParams();
  const orderBuild = params.get('orderBuild');
  return orderBuild ? <Suspense fallback={<p role="status">Opening order build…</p>}><OrderBuildHandoff orderId={orderBuild} /></Suspense> : <DiscoveryEditorPage />;
}

function DiscoveryEditorPage() {
  const store = useStore(), location = useLocation(), { chooseVehicle } = useOutletContext();
  const build = useBuildDraft244A();
  const { draft: activeBuild, comparison, pendingCreate, context: { eligible, vehicleId, identityEpoch, catalogReady } } = build;
  const [params, setParams] = useSearchParams();
  const state = readDiscovery(params), policy = useExperiencePolicy();
  const storyView214 = isStoryView214(params);
  const [paused, setPaused] = useState(false);
  const [requestedReview, setRequestedReview] = useState(null);
  const motion = !paused && !policy.reduced;
  const modeNav = useRef(null);
  const consumedVehicleIntent = useRef(null);
  const consumedSavedIntent = useRef(null);
  const ceiling = useMemo(() => getPriceCeiling(store.data.products), [store.data.products]);
  const query = useMemo(() => readShopQuery(params, ceiling), [params, ceiling]);
  const products = useMemo(() => selectShopProducts(store.data.products, store.data.vehicles, store.vehicleId, query), [store.data, store.vehicleId, query]);
  const matches = useMemo(() => selectShopProducts(eligible, store.data.vehicles, vehicleId, { ...query, fit: 'match' }), [eligible, store.data.vehicles, vehicleId, query]);
  const editorStore = { ...store, vehicleId };
  const selected = selectSpotlight(state.mode === 'build' ? matches : products, state.spotlight);
  const scope = activeBuild.scope;
  const draft = comparison.products;
  const loadTarget = savedBuildReviewTarget236(params, state.mode, activeBuild.saved?.id,
    requestedReview?.scope === scope ? requestedReview.id : null);
  const load = useSavedBuildLoad236(loadTarget, store.user?.id, identityEpoch, store.getIdentityEpoch);
  const saved = activeBuild.saved;
  const loadReview = useMemo(() => load.record && catalogReady ? reviewBuildLoad236(load.record, store.data) : null, [load.record, catalogReady, store.data]);
  const savedReview = useMemo(() => saved && catalogReady ? reviewBuildLoad236(saved, store.data) : null, [saved, catalogReady, store.data]);
  useLayoutEffect(() => {
    if (!params.has('vehicle') || !catalogReady) return;
    const intentKey = `${location.key}|${params}`;
    if (consumedVehicleIntent.current === intentKey) return;
    consumedVehicleIntent.current = intentKey;
    const intent = readAccountVehicleHandoff(params, store.data.vehicles);
    if (intent.status === 'ready' && state.mode === 'build') {
      if (!leavesBuildDraft244A(activeBuild, intent.vehicleId) || window.confirm(BUILD_VEHICLE_CHANGE244A)) build.selectVehicle(scope, intent.vehicleId);
    } else if (intent.status === 'ready' && intent.vehicleId !== store.vehicleId) {
      store.setVehicle(intent.vehicleId);
    } else if (intent.status === 'invalid') store.setNotice('This vehicle link is unavailable. Choose an NVX version.');
    // Only this transient intent is removed. Saved identity and filters survive.
    setParams(previous => consumeAccountVehicleHandoff(previous), { replace: true });
  }, [params, location.key, catalogReady, store.data.vehicles, store.vehicleId, store.setVehicle, store.setNotice, activeBuild, scope, state.mode, build.selectVehicle, setParams]);
  useLayoutEffect(() => {
    const id = location.state?.savedBuildIntent;
    if (state.mode !== 'build' || !isSavedBuildId236(id) || params.get('savedBuild') !== id || consumedSavedIntent.current === location.key) return;
    consumedSavedIntent.current = location.key;
    // Continue is an explicit request for a fresh reviewed record, including
    // when this ID is already open in the in-memory editor.
    setRequestedReview({ id, scope });
    load.retry();
  }, [location.key, location.state, state.mode, params, scope]);
  useLayoutEffect(() => {
    if (state.mode === 'build' && !params.has('vehicle') && !params.has('savedBuild') && saved?.id) {
      setParams(previous => withSavedBuildIdentity236(previous, saved.id), { replace: true });
    }
  }, [state.mode, params, saved?.id, setParams]);
  useEffect(() => { document.title = `${state.mode === 'build' ? 'Build your NVX' : state.mode === 'explore' ? 'Explore parts' : 'Shop parts'} — DTH`; }, [state.mode]);
  const fromShop = `/shop${location.search}`;
  function onMode(mode) { setParams(previous => changeMode(previous, mode)); }
  function onSelect(id) { setParams(previous => changeSpotlight(previous, id), { replace: true }); }
  function onBuild(id) { setParams(previous => changeSpotlight(changeMode(previous, 'build'), id)); }
  function onVehicle(id) {
    if (!nvxChoices(store.data.vehicles).some(vehicle => vehicle.id === id)) return;
    if (!build.selectVehicle(scope, id)) return;
    setRequestedReview(null);
    setParams(previous => {
      const next = patchShopQuery(previous, { mode: 'build', fit: 'match', spotlight: '' });
      next.delete('savedBuild');
      return next;
    });
  }
  function dismissSavedLoad() {
    setRequestedReview(null);
    setParams(previous => withSavedBuildIdentity236(previous, activeBuild.saved?.id), { replace: true });
  }
  function requestSavedLoad(id) {
    if (!isSavedBuildId236(id) || store.getIdentityEpoch() !== identityEpoch) return;
    setRequestedReview({ id, scope });
    setParams(previous => {
      const next = changeMode(previous, 'build');
      next.set('savedBuild', id);
      return next;
    }, { replace: true });
    load.retry();
  }
  function openSavedBuild() {
    if (!loadReview?.vehicleAvailable || store.getIdentityEpoch() !== identityEpoch) return;
    const { record } = load;
    const target = record.configuration.vehicleId;
    const vehicle = nvxChoices(store.data.vehicles).find(item => item.id === target);
    if (!vehicle) return;
    const changeVehicle = target !== vehicleId && Boolean(vehicleId);
    const replaceDraft = activeBuild.configuration.selections.length > 0 || Boolean(activeBuild.saved);
    if (changeVehicle || replaceDraft) {
      const consequences = [changeVehicle && `Switch the Build vehicle to ${vehicle.model}.`, replaceDraft && 'Replace the current Build draft.'].filter(Boolean);
      if (!window.confirm(`Open ${record.name}?\n\n${consequences.join('\n')}`)) return;
    }
    if (!build.openSaved(scope, loadReview.configuration, record, loadReview.rows.filter(row => row.status !== 'available'))) return;
    setRequestedReview(null);
    setParams(previous => {
      const next = patchShopQuery(previous, { mode: 'build', fit: 'match', spotlight: '' });
      return withSavedBuildIdentity236(next, record.id);
    }, { replace: true });
  }
  function acceptSavedBuild(record, requestScope) {
    if (!build.acceptSaved(requestScope, record)) return false;
    setRequestedReview(null);
    setParams(previous => withSavedBuildIdentity236(previous, record.id), { replace: true });
    return true;
  }
  function onCategory(category) { setParams(previous => patchShopQuery(previous, { mode: state.mode === 'build' ? 'build' : 'shop', category, spotlight: '' })); }
  function onReset() { setParams(previous => { const next = resetShopFilters(previous); next.delete('spotlight'); return next; }); }
  function updateBuild(action) {
    build.edit(scope, action);
  }
  function dismissReviewUnavailable(productId) {
    build.dismissUnavailable(scope, productId);
  }
  function onPin(product) { updateBuild({ type: 'add', productId: product.id }); }
  function onRemove(productId) { updateBuild({ type: 'remove', productId }); }
  function onResetBuild() { updateBuild({ type: 'reset' }); }
  return <div className="d174-root p24-discovery" data-discovery-shell data-mode={state.mode} data-layout={state.layout} data-motion={motion ? 'on' : 'off'}>
    {/* DTH-SPATIAL23:DISCOVERY */}
    <DiscoveryHeader23 mode={state.mode} story={storyView214}
      onView={view => setParams(previous => setShopView214(previous, view))} />
    {state.mode === 'shop' ? <Suspense fallback={<div className="d174-empty" role="status">Opening catalog…</div>}>{storyView214 ? <StoryShopPage214 /> : <CatalogPage />}</Suspense>
      : state.mode === 'explore' ? <ExploreExperience products={products} selected={selected} motion={motion} policy={policy} fromShop={fromShop}
        onSelect={onSelect} onMode={onMode} onCategory={onCategory} onBuild={onBuild} onChooseVehicle={chooseVehicle} />
      : <Suspense fallback={<p className="d174-empty" role="status">Opening Build Studio…</p>}><BuildExperience store={editorStore} query={query} matches={matches} eligible={eligible} selected={selected} draft={draft} comparison={comparison} changes={activeBuild.changes} motion={motion} policy={policy} fromShop={fromShop}
        persistence={{ scope, configuration: activeBuild.configuration, saved: activeBuild.saved, savedReview, catalogReady, pendingCreate, pendingUpdate: build.pendingUpdate,
          reviewUnavailable: activeBuild.reviewUnavailable, onDismissReviewUnavailable: dismissReviewUnavailable,
          onResumeSession: () => build.resumeSession(scope),
          load, loadReview, onDismissLoad: dismissSavedLoad, onOpen: openSavedBuild, onRequestLoad: requestSavedLoad, onSaved: acceptSavedBuild }}
        onSelect={id => { const pinned = draft.find(item => item.id === id); if (pinned && !matches.some(item => item.id === id)) setParams(previous => patchShopQuery(previous, { mode: 'build', category: pinned.category, q: '', max: '', spotlight: id })); else onSelect(id); }}
        onVehicle={onVehicle} onChooseVehicle={chooseVehicle} onCategory={onCategory} onReset={onReset} onResetBuild={onResetBuild} onPin={onPin} onRemove={onRemove} onMode={onMode} /></Suspense>}
  </div>;
}
