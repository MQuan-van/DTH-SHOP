import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { vehicleLabel } from '../../../../../shared/nvx.mjs';
import { formatMoney } from '../../../../../shared/domain.mjs';
import { orderUnits } from '../../../../../shared/account.mjs';
import { orderStatusLabel } from '../../../../../shared/order-status.mjs';
import { MODE, FLOW, studioRequest } from '../../api';
import useGarage from '../member/useGarage';
import SavedBuilds236 from '../member/SavedBuilds236';
import { AccountDialog22A } from '../../account22a/AccountPanels22A';
import { availableVehicles22A, modelSpec22A, previewVehicle22A, safeDate22A } from '../../account22a/account22a.logic.mjs';
import { accountVehicleHref } from '../../discovery174/accountVehicleHandoff.mjs';
import { NVX_MODELS } from '../../discovery174/nvx3d/nvx3d.config.mjs';
import { usePublishedNVXModels } from '../../discovery174/nvx3d/usePublishedNVXModels.mjs';
import { useReduced22A } from '../../account22a/useAccountUI22A';
import ChatThread from '../../support/ChatThread';
import { useSupport } from '../../support/SupportProvider';
import { orderPaymentSummary, orderTotalForDisplay } from '../orderPayment.mjs';
import VehicleScene from './VehicleScene';
import GarageControls from './GarageControls';
import ProfileEditor from './ProfileEditor';
import { useAccountMotion, useOrderMotion, usePopupMotion } from './useAccountMotion';
import './account-a.css';
import './account-motion.css';
import './account-integrated.css';

const TABS = ['Garage', 'Profile', 'Orders', 'Messages'];
const AdminInboxWorkspace = lazy(() => import('../../support/AdminInboxWorkspace'));
const VIEW = { garage: 'vehicle', profile: 'security', orders: 'orders', messages: 'messages' };
function sectionFor(view, hash) { return view === 'orders' ? 'orders' : view === 'security' ? 'profile' : view === 'messages' ? 'messages' : hash === '#my-builds' ? 'builds' : 'garage'; }
function CloseIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>; }

/** Reuses the existing chat transport/acknowledgements; no parallel messaging state. */
function AccountMessages({ store, active }) {
  const support = useSupport(), [thread, setThread] = useState(null), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  const identity = `${store.user.id}:${store.user.role}`, current = useRef(identity); current.current = identity;
  useEffect(() => {
    if (!active || thread || MODE !== 'api' || store.user.role === 'admin') return;
    let alive = true; const owner = identity; setError('');
    studioRequest('/chat/conversations', { method: 'POST', body: '{}' }).then(result => {
      if (!alive || current.current !== owner) return;
      if (!result?.data?.id) throw new Error('The conversation could not be opened. Please retry.');
      setThread(result.data.id); support.refresh();
    }).catch(e => { if (alive && current.current === owner) { if (e.status === 401) store.setUser(null); else setError(e.message || 'Messages could not be loaded.'); } });
    return () => { alive = false; };
  }, [active, identity, thread, retry, support.refresh]);
  if (store.user.role === 'admin') return <Suspense fallback={<p role="status">Loading inbox…</p>}><AdminInboxWorkspace active={active} variant="account" /></Suspense>;
  if (MODE !== 'api') return <div className="aa-empty"><h2>Messages require API mode</h2><p>Connect the application backend to use your support conversation.</p></div>;
  return <><div className="aa-chat-heading"><h2>DTH support</h2><span>Your conversation</span></div>{thread ? <ChatThread key={`${identity}:${thread}`} conversationId={thread} active={active} plainActions /> : error ? <div className="aa-empty"><p role="alert">{error}</p><button className="aa-secondary" onClick={() => setRetry(n => n + 1)}>Try again</button></div> : <p role="status" className="aa-loading">Opening your conversation…</p>}</>;
}

/** Presentation adapter only: MemberArea/useGarage/SavedBuilds/ChatThread own data. */
export default function AccountIntegrated({ member: m, orderDetail }) {
  const { store } = m, location = useLocation(), navigate = useNavigate(), garageState = useGarage(), published = usePublishedNVXModels();
  const section = sectionFor(m.view, location.hash), working = section !== 'garage', reduced = useReduced22A();
  const adminMessages = section === 'messages' && store.user.role === 'admin';
  const [preferred, setPreferred] = useState(''), [inspect, setInspect] = useState(false), [status, setStatus] = useState({ phase: 'loading' });
  const [options, setOptions] = useState(false), [dialog, setDialog] = useState(null), [typing, setTyping] = useState(false), [hidden, setHidden] = useState(document.hidden);
  const [overlayBlocked, setOverlayBlocked] = useState(false);
  const [payments, setPayments] = useState(false), [buildsSeen, setBuildsSeen] = useState(section === 'builds');
  const root = useRef(null), scene = useRef(null), pose = useRef(null), previous = useRef(section), orderOrigin = useRef(null), optionsTrigger = useRef(null), receipt = useRef(null);
  const orderQuery = useRef({}), mutationLock = useRef(false);
  const { garage } = garageState;
  const vehicles = useMemo(() => availableVehicles22A(store.data.vehicles), [store.data.vehicles]);
  const vehicle = previewVehicle22A({ vehicles, garage, preferred, shopping: store.vehicleId });
  const spec = useMemo(() => modelSpec22A(vehicle, NVX_MODELS, published), [vehicle, published]);
  const saved = !!vehicle && garage.vehicleIds.includes(vehicle.id), isDefault = !!vehicle && garage.defaultVehicleId === vehicle.id;
  const defaultVehicle = vehicles.find(v => v.id === garage.defaultVehicleId), shopping = vehicles.find(v => v.id === store.vehicleId);
  const writing = garageState.loading || garageState.busy || store.loading || !!store.error;
  if (orderDetail) receipt.current = orderDetail;
  if (section === 'orders') orderQuery.current = { ...(m.search ? { q: m.search } : {}), ...(m.page > 1 ? { page: String(m.page) } : {}), ...(m.orderId ? { order: m.orderId } : {}) };
  useLayoutEffect(() => {
    const from = previous.current; previous.current = section;
    if (from === 'garage' && working) pose.current = scene.current?.capturePose() || null;
    if (section === 'garage' && from !== 'garage') {
      if (pose.current && scene.current?.restorePose(pose.current)) setInspect(!!pose.current.inspect);
      else setInspect(false);
    }
    if (section === 'builds') setBuildsSeen(true);
    setOptions(false); setTyping(false);
  }, [section]);
  useAccountMotion(root, section, reduced, adminMessages);
  useOrderMotion(root, m.orderId, section === 'orders', reduced, orderOrigin);
  usePopupMotion(root, options, reduced, optionsTrigger);
  useEffect(() => {
    const change = () => setHidden(document.hidden); document.addEventListener('visibilitychange', change);
    return () => document.removeEventListener('visibilitychange', change);
  }, []);
  useEffect(() => { const node = document.documentElement; node.dataset.dthAccountA = 'true'; return () => { delete node.dataset.dthAccountA; }; }, []);
  useEffect(() => {
    const update = () => setOverlayBlocked(!!document.querySelector('dialog[open], .dth-support-panel'));
    const observer = new MutationObserver(update); observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] }); update();
    return () => observer.disconnect();
  }, []);
  function go(next) {
    if (next === section) return;
    if (next === 'builds') navigate('/account?view=vehicle#my-builds');
    else m.go(VIEW[next], next === 'orders' ? orderQuery.current : {});
  }
  useEffect(() => {
    const host = root.current, escape = e => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.target.closest('dialog')) return;
      if (options) { e.preventDefault(); setOptions(false); }
      else if (working) { e.preventDefault(); go('garage'); }
    };
    host.addEventListener('keydown', escape); return () => host.removeEventListener('keydown', escape);
  }, [section, options]);
  async function commit(action, id = vehicle?.id) {
    if (writing || mutationLock.current) return;
    mutationLock.current = true;
    try { if (await garageState.mutate(action, id)) setDialog(null); } finally { mutationLock.current = false; }
  }
  function pointer(e) {
    if (reduced || working || typing || hidden) return;
    const r = root.current.getBoundingClientRect(); root.current.style.setProperty('--pointer-x', `${(e.clientX - r.left - r.width / 2) * .022}px`); root.current.style.setProperty('--pointer-y', `${(e.clientY - r.top - r.height / 2) * .022}px`);
  }
  const rows = Array.isArray(m.records?.data) ? m.records.data : [];
  const previousModel = status.previousVehicleId && status.previousVehicleId !== vehicle?.id ? vehicles.find(v => v.id === status.previousVehicleId) : null;
  return <div className={`account-a account-integrated ${working ? 'is-working' : ''} ${adminMessages ? 'is-inbox' : ''} ${inspect ? 'is-inspecting' : ''}`} ref={root} data-section={section} data-reduced={reduced} data-quiet={working || typing || hidden || !!dialog || options}
    onPointerMove={pointer} onFocusCapture={e => setTyping(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))} onBlurCapture={e => { if (!/INPUT|TEXTAREA|SELECT/.test(e.relatedTarget?.tagName || '')) setTyping(false); }}>
    <div className="aa-atmosphere" aria-hidden="true"><div className="aa-field aa-field-one" /><div className="aa-field aa-field-two" /></div>
    <div className="aa-account-bar"><nav className="aa-nav" aria-label="Account sections">{TABS.map(label => <button key={label} data-nav={label.toLowerCase()} aria-current={section === label.toLowerCase() || label === 'Garage' && section === 'builds' ? 'page' : undefined} onClick={() => go(label.toLowerCase())}>{label}</button>)}</nav><button ref={optionsTrigger} className="aa-text-button aa-account-options" aria-expanded={options} onClick={() => setOptions(v => !v)}>Account options</button></div>
    <div className="aa-scene-composition" aria-hidden={working} inert={working || !!dialog || options || undefined}>
      <VehicleScene ref={scene} vehicle={vehicle} modelSpec={spec} active={!hidden && !adminMessages} blocked={!!dialog || options || overlayBlocked} workMode={working} inspect={inspect} reduced={reduced} idle={!working} parallax={!working} typing={typing} onStatus={setStatus} />
    </div>
    {working && !adminMessages && vehicle && <div className="aa-vehicle-context">{vehicle.model}<span>{isDefault ? 'Default vehicle' : saved ? 'Saved vehicle' : 'Preview only'}</span></div>}
    {!adminMessages && previousModel && <p className="aa-previous-preview" role="status">Still showing {vehicleLabel(previousModel)} while {vehicle?.model || 'the selected vehicle'} loads.{status.phase === 'error' && ' Retry 3D to try again.'}</p>}
    <div id="aa-workspace" className="aa-main">
      <div className="aa-section-heading"><h1 ref={m.heading} tabIndex={-1}>{working ? section === 'builds' ? 'Saved builds' : TABS.find(v => v.toLowerCase() === section) : 'Your garage.'}</h1>{working && <button className="aa-close" onClick={() => go('garage')} aria-label={`Close ${section} and return to Garage`}><CloseIcon /><span>Close</span></button>}</div>
      <section className="aa-garage" data-panel="garage" hidden={false} aria-label="Garage workspace">
        <GarageControls vehicles={vehicles} vehicle={vehicle} garageState={garageState} store={store} saved={saved} isDefault={isDefault} writing={writing}
          onPreview={id => { setPreferred(id); setInspect(false); pose.current = null; }} onCommit={commit} onRemove={v => setDialog({ id: v.id, label: v.model })} onBuilds={() => go('builds')}
          status={status} inspect={inspect} onExplore={() => setInspect(v => !v)} scene={scene} />
      </section>
      <section className="aa-work aa-profile" data-panel="profile" hidden={true} aria-label="Profile workspace"><div className="aa-work-intro"><p>Your details, in one place.</p></div><ProfileEditor key={store.user.id} store={store} active={section === 'profile'} /><dl className="aa-profile-facts"><div><dt>Email</dt><dd>{store.user.email}</dd></div><div><dt>Member since</dt><dd>{safeDate22A(store.user.createdAt)}</dd></div><div><dt>Saved default</dt><dd>{defaultVehicle ? vehicleLabel(defaultVehicle) : 'No default selected'}</dd></div><div><dt>Shopping vehicle</dt><dd>{shopping ? vehicleLabel(shopping) : 'Not selected'}</dd></div></dl><p className="aa-fineprint">Email and sign-in credentials stay unchanged.</p><div className="aa-profile-danger"><h2>Delete account</h2><p>Removes this account, saved vehicles, saved builds and simulated orders.</p><button className="aa-secondary" onClick={m.onDelete}>Delete account</button></div></section>
      <section className="aa-work aa-orders" data-panel="orders" hidden={true} aria-label="Orders workspace">
        <div className="aa-order-list" hidden={false}><div className="aa-order-toolbar"><div className="aa-segment" role="group" aria-label="Orders view"><button aria-pressed={!payments} onClick={() => setPayments(false)}>Orders</button><button aria-pressed={payments} onClick={() => setPayments(true)}>Payments</button></div><form className="aa-search aa-order-search" onSubmit={e => { e.preventDefault(); m.go('orders', m.draft.trim() ? { q: m.draft.trim() } : {}); }}><label className="aa-sr" htmlFor="aa-order-search">Search orders</label><input id="aa-order-search" type="search" maxLength={64} placeholder="Order number or product…" value={m.draft} onChange={e => m.setDraft(e.target.value)} /><button className="aa-secondary" type="submit">Search</button></form></div>
          <div className="aa-list-heading"><span>{payments ? 'Payment information from your orders' : 'Parts & vehicle'}</span><span>{m.records ? `${m.records.total} records` : 'Loading…'}</span></div>
          <div className="aa-order-scroll" tabIndex={0} aria-label="Order history">{m.error ? <div className="aa-empty"><p role="alert">{m.error}</p><button className="aa-secondary" onClick={m.retry}>Try again</button></div> : !m.records ? <p role="status">Loading orders…</p> : rows.length ? rows.map(o => { const payment = orderPaymentSummary(o); return <button className="aa-order-row" key={o.id} data-order-id={o.id} onClick={e => { orderOrigin.current = { element: e.currentTarget, scrollElement: e.currentTarget.closest('.aa-order-scroll'), scrollTop: e.currentTarget.closest('.aa-order-scroll').scrollTop, top: e.currentTarget.querySelector('strong')?.getBoundingClientRect().top || e.currentTarget.getBoundingClientRect().top }; m.openOrder(o.id); }} aria-label={`Open order ${o.id}`}><span className="aa-order-identity"><strong>{o.lines?.[0]?.name || o.id}</strong><small>{o.lines?.[0]?.vehicleLabel || ''} · {o.id} · {orderUnits(o)} items</small></span><span className="aa-order-date">{safeDate22A(o.createdAt)}</span><span className="aa-order-total">{formatMoney(orderTotalForDisplay(o))}<small>{payments ? payment.status : orderStatusLabel(o.status)}{payments && <span> · {payment.method}</span>}</small></span><span className="aa-row-open">View</span></button>; }) : <div className="aa-empty"><h2>{m.search || m.page > 1 ? 'No matching orders' : 'No orders yet'}</h2><p>Your orders appear here after demo checkout.</p>{m.search || m.page > 1 ? <button className="aa-secondary" onClick={() => m.go('orders')}>Clear search</button> : <Link className="aa-secondary" to="/shop">Shop parts</Link>}</div>}</div>
          {m.records?.pageSize > 0 && m.records.total > m.records.pageSize && <nav className="aa-pagination" aria-label="Order pages"><button className="aa-secondary" disabled={m.page <= 1} onClick={() => m.go('orders', { ...(m.search ? { q: m.search } : {}), page: String(m.page - 1) })}>Previous</button><span>Page {m.page} of {Math.ceil(m.records.total / m.records.pageSize)}</span><button className="aa-secondary" disabled={m.page * m.records.pageSize >= m.records.total} onClick={() => m.go('orders', { ...(m.search ? { q: m.search } : {}), page: String(m.page + 1) })}>Next</button></nav>}
          <p className="aa-fineprint">Demo checkout. No real payment or shipment.</p>
        </div><div className="aa-receipt" hidden={true}><div className="aa-receipt-scroll" tabIndex={0} aria-label="Order detail">{receipt.current}</div></div>
      </section>
      <section className="aa-work aa-messages" data-panel="messages" hidden={true} aria-label="Messages workspace"><AccountMessages store={store} active={section === 'messages'} /></section>
      <section className="aa-work aa-saved-builds" data-panel="builds" hidden={true} aria-label="Saved builds workspace">{buildsSeen && <SavedBuilds236 />}</section>
    </div>
    <p className="aa-product-scope">{FLOW ? 'Rehearsal session — garage changes are not stored in MongoDB. ' : ''}Illustrative 3D assets · Synthetic fitment · No real payment or shipment.</p>
    <aside hidden={true} className="aa-live-options" aria-label="Account options"><div><strong>{store.user.email}</strong><button className="aa-icon-button" onClick={() => setOptions(false)} aria-label="Close account options"><CloseIcon /></button></div>{store.user.role === 'admin' && <Link className="aa-text-button" to="/admin">Manage catalog</Link>}<button className="aa-secondary" disabled={m.loggingOut} onClick={m.signOut}>{m.loggingOut ? 'Signing out…' : 'Sign out'}</button>{m.exitError && <p role="alert">{m.exitError}</p>}</aside>
    {dialog && <AccountDialog22A title={`Remove ${dialog.label}?`} busy={garageState.busy} onClose={() => setDialog(null)}><p>Removing a saved default also clears that default. Your shopping selection is separate.</p>{garageState.error && <p role="alert">{garageState.error}</p>}<div className="aa22-dialog-actions"><button type="button" data-initial-focus className="aa22-action aa22-secondary" disabled={garageState.busy} onClick={() => setDialog(null)}>Cancel</button><button className="aa22-action aa22-danger" disabled={writing} onClick={() => void commit('remove', dialog.id)}>{garageState.busy ? 'Removing…' : 'Remove vehicle'}</button></div></AccountDialog22A>}
  </div>;
}
