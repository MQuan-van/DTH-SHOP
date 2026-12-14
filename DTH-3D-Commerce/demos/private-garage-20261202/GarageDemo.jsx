import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import gsap from 'gsap';
import VehicleScene from './VehicleScene.jsx';
import { createTerminalMenuSession25 } from '../../frontend/src/experience/spatial25/terminalMenu25.logic.mjs';
import { initialDemoState, scenarios, vehicles } from './fixtures.mjs';
import { demoReducer } from './state.mjs';
import './garage-demo.css';

const appUrl = 'http://127.0.0.1:5173';
const labelOf = id => vehicles.find(v => v.id === id)?.label || 'None selected';
const date = value => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));
const tabs = [['garage', 'Garage'], ['builds', 'Saved builds'], ['orders', 'Orders'], ['profile', 'Profile']];

function useReduced() {
  const [reduced, set] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => { const q = matchMedia('(prefers-reduced-motion: reduce)'), sync = () => set(q.matches); q.addEventListener('change', sync); return () => q.removeEventListener('change', sync); }, []);
  return reduced;
}

function Modal({ title, children, onClose, reduced, wide = false }) {
  const dialog = useRef(null), session = useRef(null), latest = useRef(onClose), trigger = useRef(document.activeElement);
  latest.current = onClose;
  useLayoutEffect(() => {
    session.current = createTerminalMenuSession25(dialog.current, { trigger: trigger.current, onClosed: () => latest.current(),
      createMotion: () => {
        const ctx = gsap.context(() => gsap.fromTo(dialog.current, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: reduced ? 0 : .24, ease: 'power2.out' }), dialog.current);
        return { close: done => { gsap.to(dialog.current, { opacity: 0, y: 6, duration: .14, onComplete: done }); }, dispose: () => { gsap.killTweensOf(dialog.current); ctx.revert(); } };
      } });
    return () => { session.current?.dispose(true); session.current = null; };
  }, []);
  return <dialog ref={dialog} className={`gd-dialog${wide ? ' gd-dialog-wide' : ''}`} aria-label={title}>
    <header className="gd-dialog-head"><h2>{title}</h2><button type="button" data-terminal-menu-close onClick={() => session.current?.close()}>Close <span aria-hidden="true">×</span></button></header>
    <div className="gd-dialog-body">{children}</div>
  </dialog>;
}

function Atmosphere({ active, reduced }) {
  const host = useRef(null), glow = useRef(null);
  useEffect(() => {
    if (!active || reduced) return;
    const node = host.current, scene = node.closest('.gd-app');
    let x, y;
    const ctx = gsap.context(() => {
      x = gsap.quickTo(glow.current, 'x', { duration: .9, ease: 'power2.out' });
      y = gsap.quickTo(glow.current, 'y', { duration: .9, ease: 'power2.out' });
    }, node);
    const pointer = event => { const rect = scene.getBoundingClientRect(); x((event.clientX / rect.width - .5) * 48); y((event.clientY / rect.height - .5) * 28); };
    const reset = () => { x(0); y(0); };
    scene.addEventListener('pointermove', pointer, { passive: true }); scene.addEventListener('pointerleave', reset);
    return () => { scene.removeEventListener('pointermove', pointer); scene.removeEventListener('pointerleave', reset); x.tween.kill(); y.tween.kill(); ctx.revert(); };
  }, [active, reduced]);
  return <div ref={host} className="gd-atmosphere" aria-hidden="true" data-running={active && !reduced}><div ref={glow} className="gd-glow-pointer"><i/><i/></div><div className="gd-floor"/></div>;
}

export default function GarageDemo() {
  const params = useMemo(() => new URLSearchParams(location.search), []);
  const [state, dispatch] = useReducer(demoReducer, params.get('scenario') || 'standard', initialDemoState);
  const [panel, setPanel] = useState(null), [inspect, setInspect] = useState(false), [status, setStatus] = useState({ phase: 'loading' });
  const [scenarioLoading, setScenarioLoading] = useState(state.scenario === 'loading'), [signedOut, setSignedOut] = useState(false);
  const reduced = useReduced(), scene = useRef(null), root = useRef(null), heading = useRef(null), inspectTrigger = useRef(null);
  const selected = vehicles.find(v => v.id === state.previewId), sceneView = state.view === 'garage' && !signedOut;
  const saved = state.garage.vehicleIds.includes(state.previewId), isDefault = state.garage.defaultVehicleId === state.previewId, inUse = state.shoppingId === state.previewId;
  const [documentVisible, setDocumentVisible] = useState(!document.hidden);
  useEffect(() => { const sync = () => setDocumentVisible(!document.hidden); document.addEventListener('visibilitychange', sync); return () => document.removeEventListener('visibilitychange', sync); }, []);
  useEffect(() => {
    const valid = tabs.some(([key]) => key === params.get('view')); if (valid) dispatch({ type: 'view', view: params.get('view') });
    const pop = () => { const view = new URLSearchParams(location.search).get('view') || 'garage'; dispatch({ type: 'view', view }); setPanel(null); setInspect(false); };
    window.addEventListener('popstate', pop); return () => window.removeEventListener('popstate', pop);
  }, []);
  useEffect(() => {
    if (!scenarioLoading) return;
    const timer = setTimeout(() => setScenarioLoading(false), 6000); return () => clearTimeout(timer);
  }, [scenarioLoading]);
  useEffect(() => {
    if (!state.notice) return;
    const timer = setTimeout(() => dispatch({ type: 'notice', message: '' }), 3600);
    return () => clearTimeout(timer);
  }, [state.notice]);
  useLayoutEffect(() => {
    const ctx = gsap.context(() => { if (!reduced) gsap.fromTo('[data-gd-enter]', { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: .6, stagger: .05, ease: 'power2.out' }); }, root.current);
    return () => ctx.revert();
  }, [reduced]);
  useEffect(() => {
    if (!inspect) return;
    const escape = event => { if (event.key === 'Escape' && !panel) finishInspect(); };
    window.addEventListener('keydown', escape); return () => window.removeEventListener('keydown', escape);
  }, [inspect, panel]);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [state.view]);

  function go(view) {
    setPanel(null); setInspect(false); dispatch({ type: 'view', view });
    const next = new URL(location.href); if (view === 'garage') next.searchParams.delete('view'); else next.searchParams.set('view', view);
    history.pushState(null, '', next); window.scrollTo({ top: 0, behavior: 'instant' });
  }
  function finishInspect() { setInspect(false); scene.current?.reset(); inspectTrigger.current?.focus({ preventScroll: true }); }
  function preview(id) { setInspect(false); dispatch({ type: 'preview', id }); setPanel(null); }
  function mutate(action, id) {
    try { dispatch({ type: 'garage', action, id }); if (action === 'remove') setPanel(null); }
    catch (error) { dispatch({ type: 'notice', message: error.message }); }
  }
  function resetScenario(value) {
    setPanel(null); setInspect(false); setSignedOut(false); dispatch({ type: 'scenario', value }); setScenarioLoading(value === 'loading');
    const next = new URL(location.href); next.search = ''; if (value !== 'standard') next.searchParams.set('scenario', value); history.replaceState(null, '', next); window.scrollTo(0, 0);
  }
  function start() { if (!selected) { setPanel('vehicles'); return; } dispatch({ type: 'start' }); setPanel('build-intent'); }
  const publicState = { ...state, inspect, panel, status, signedOut };

  return <div ref={root} className="gd-app" data-demo-state={JSON.stringify(publicState)} data-view={state.view} data-inspect={inspect} data-reduced={reduced}>
    <a className="gd-skip" href="#garage-main">Skip to content</a>
    <header className="gd-header">
      <a href="?" className="gd-brand" aria-label="DTH Garage" onClick={event => { event.preventDefault(); go('garage'); }}><span className="gd-mark" aria-hidden="true"><i/><i/><i/></span><strong translate="no">DTH</strong></a>
      <nav aria-label="Account navigation"><button type="button" aria-haspopup="dialog" onClick={() => setPanel('account')}><span className="gd-member-dot" aria-hidden="true"/>My DTH</button><button type="button" aria-haspopup="dialog" onClick={() => setPanel('menu')}>Menu</button></nav>
    </header>
    <main id="garage-main" tabIndex={-1}>
      <section className="gd-hero" hidden={!sceneView} aria-labelledby="gd-vehicle-title">
        <Atmosphere active={sceneView && !panel && documentVisible} reduced={reduced}/>
        <div className="gd-word" aria-hidden="true" data-gd-enter>GARAGE</div>
        <div className="gd-scene-slot" data-scene-slot>
          <VehicleScene ref={scene} vehicle={scenarioLoading ? null : selected} active={sceneView && documentVisible} blocked={Boolean(panel)} inspect={inspect} reduced={reduced} forceError={state.scenario === 'error'} onStatus={setStatus}/>
        </div>
        {(!selected || scenarioLoading || status.phase !== 'ready' || status.vehicleId !== selected?.id) && <div className="gd-stage-state" role="status" aria-live="polite">
          {scenarioLoading || selected && status.phase === 'loading' ? <><span className="gd-loader" aria-hidden="true"/><p>Preparing {selected?.label || 'your garage'}…</p><small>You can still explore your account.</small></> : !selected ? <><h2>Your next ride starts here.</h2><p>Choose an NVX to preview your garage.</p></> : status.phase === 'error' ? <><h2>3D preview unavailable.</h2><p>{status.message || 'The model could not load.'}</p><button type="button" className="gd-text-link" onClick={() => state.scenario === 'error' ? resetScenario('standard') : scene.current?.retry()}>Retry 3D</button></> : status.phase === 'missing' ? <><h2>No 3D model for {selected.label} yet.</h2><p>You can still save this vehicle or start a build.</p></> : <><span className="gd-loader" aria-hidden="true"/><p>Preparing {selected.label}…</p></>}
        </div>}
        {inspect && <div className="gd-inspect-bar" role="group" aria-label="Vehicle inspection"><span>Drag to rotate</span><button type="button" onClick={() => scene.current?.rotate(-1)} aria-label="Rotate left">↶</button><button type="button" onClick={() => scene.current?.rotate(1)} aria-label="Rotate right">↷</button><button type="button" onClick={() => scene.current?.zoom(1)} aria-label="Zoom in">+</button><button type="button" onClick={() => scene.current?.zoom(-1)} aria-label="Zoom out">−</button><button type="button" onClick={finishInspect}>Done</button></div>}
        <div className="gd-hero-bottom" data-gd-enter>
          <div className="gd-vehicle-name"><p>Yamaha</p><h1 id="gd-vehicle-title">{selected?.label || 'Your garage'}</h1><div className="gd-vehicle-status">{selected ? <><span>{saved ? 'Saved in garage' : 'Preview only'}</span>{isDefault && <span>Default</span>}{inUse && <span>In use</span>}</> : <span>No saved vehicle selected</span>}</div></div>
          <div className="gd-hero-actions"><button type="button" className="gd-primary" onClick={start}>{selected ? 'Start a build' : 'Choose a vehicle'}</button><div className="gd-secondary-actions"><button type="button" onClick={() => setPanel('vehicles')}>Change vehicle</button><button type="button" disabled={!selected} onClick={() => setPanel('details')}>Details</button><button ref={inspectTrigger} type="button" disabled={status.phase !== 'ready' || status.vehicleId !== selected?.id || scenarioLoading} aria-pressed={inspect} onClick={() => inspect ? finishInspect() : setInspect(true)}>{inspect ? 'Finish inspect' : 'Inspect'}</button></div></div>
        </div>
      </section>
      {!sceneView && <section className="gd-data-view" aria-labelledby="gd-view-title">
        <div className="gd-view-head"><button type="button" className="gd-text-link" onClick={() => go('garage')}>Back to Garage</button><h1 id="gd-view-title" ref={heading} tabIndex={-1}>{signedOut ? 'Signed out of the demo.' : tabs.find(([id]) => id === state.view)?.[1]}</h1><p>{signedOut ? 'Your real DTH session has not changed.' : 'Design preview · example account data'}</p></div>
        {signedOut ? <button type="button" className="gd-primary" onClick={() => resetScenario('standard')}>Restart demo</button> : state.view === 'builds' ? <>
          {state.builds.length ? <div className="gd-records">{state.builds.map(build => <article className="gd-record" key={build.id}><div><p>{labelOf(build.vehicleId)}</p><h2>{build.name}</h2><p>{build.parts.length ? build.parts.join(', ') : 'No parts selected yet'}</p><small>Saved {date(build.updatedAt)}</small></div><button type="button" className="gd-outline" onClick={() => { dispatch({ type: 'open-build', id: build.id }); setPanel('build-intent'); }}>Open build</button></article>)}</div> : <div className="gd-empty"><h2>A place for your ideas.</h2><p>Your saved builds will appear here.</p><button type="button" className="gd-primary" onClick={() => { go('garage'); }}>Start a build</button></div>}
        </> : state.view === 'orders' ? <>
          {state.orders.length ? <div className="gd-records">{state.orders.map(order => <article className="gd-record" key={order.id}><div><p>{order.state}</p><h2>{order.id}</h2><p>{order.product} · {labelOf(order.vehicleId)}</p><small>{date(order.createdAt)}</small></div><button type="button" className="gd-outline" onClick={() => setPanel({ kind: 'order', order })}>View order</button></article>)}</div> : <div className="gd-empty"><h2>No orders here yet.</h2><p>Your demo orders will appear here.</p><a className="gd-primary" href={`${appUrl}/shop`} target="_blank" rel="noreferrer">Explore Shop</a></div>}
        </> : state.view === 'profile' && <div className="gd-profile"><dl><div><dt>Email</dt><dd>{state.user.email}</dd></div><div><dt>Account</dt><dd>{state.user.role === 'admin' ? 'Administrator' : 'DTH member'} · demo</dd></div><div><dt>Default vehicle</dt><dd>{labelOf(state.garage.defaultVehicleId)}</dd></div><div><dt>Shopping vehicle</dt><dd>{labelOf(state.shoppingId)}</dd></div></dl><p className="gd-help">Email and password editing are not available in the current account flow.</p>{state.user.role === 'admin' && <a className="gd-outline" href={`${appUrl}/admin`} target="_blank" rel="noreferrer">Admin tools</a>}<button type="button" className="gd-outline" onClick={() => { setSignedOut(true); setInspect(false); }}>Sign out of demo</button><button type="button" className="gd-danger" onClick={() => setPanel('delete')}>Delete account</button></div>}
      </section>}
    </main>
    <footer className="gd-demo-footer"><span>Interactive design preview <i aria-hidden="true"/> Changes stay in this demo.</span><label>Demo states<select value={state.scenario} onChange={event => resetScenario(event.target.value)}>{scenarios.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></footer>
    <div className="gd-notice" role="status" aria-live="polite">{state.notice}</div>

    {panel && <Modal title={panel === 'vehicles' ? 'Change vehicle' : panel === 'details' ? 'Vehicle details' : panel === 'account' ? 'My DTH' : panel === 'menu' ? 'Menu' : panel === 'build-intent' ? 'Build preview' : panel === 'shop-intent' ? 'Shop preview' : panel === 'remove' ? 'Remove vehicle?' : panel === 'delete' ? 'Account deletion' : 'Order details'} onClose={() => setPanel(null)} reduced={reduced} wide={panel === 'menu'}>
      {panel === 'vehicles' && <>
        <p className="gd-panel-intro">Preview a ride. Your shopping vehicle and default stay unchanged.</p>
        <h3>Your garage</h3>
        {state.garage.vehicleIds.length ? <div className="gd-vehicle-list">{vehicles.filter(v => state.garage.vehicleIds.includes(v.id)).map(v => <VehicleChoice key={v.id} vehicle={v} state={state} onPreview={preview}/>)}</div> : <p className="gd-empty-inline">Your garage is empty. Explore a version below; saving is optional.</p>}
        {vehicles.some(v => !state.garage.vehicleIds.includes(v.id)) && <><h3>Explore another version</h3><div className="gd-vehicle-list">{vehicles.filter(v => !state.garage.vehicleIds.includes(v.id)).map(v => <VehicleChoice key={v.id} vehicle={v} state={state} onPreview={preview}/>)}</div></>}
        <p className="gd-help">Preview first. Use Details to save a version to this demo garage.</p>
      </>}
      {panel === 'details' && selected && <>
        <div className="gd-detail-title"><p>Yamaha</p><h3>{selected.label}</h3></div>
        <dl className="gd-facts"><div><dt>Garage</dt><dd>{saved ? 'Saved' : 'Not saved'}</dd></div><div><dt>Shopping / build</dt><dd>{inUse ? 'Currently in use' : `Using ${labelOf(state.shoppingId)}`}</dd></div><div><dt>Default</dt><dd>{isDefault ? 'This vehicle' : labelOf(state.garage.defaultVehicleId)}</dd></div><div><dt>3D preview</dt><dd>{selected.spec.file ? 'Original local GLB' : 'Model not supplied'}</dd></div></dl>
        <div className="gd-detail-actions"><button type="button" className="gd-primary" onClick={() => { dispatch({ type: 'start' }); setPanel('build-intent'); }}>Start a build</button>{!saved && <button type="button" className="gd-outline" onClick={() => mutate('add', selected.id)}>Save to garage</button>}{!inUse && <button type="button" className="gd-text-link" onClick={() => dispatch({ type: 'use', id: selected.id })}>Use this vehicle</button>}{saved && !isDefault && <button type="button" className="gd-text-link" onClick={() => mutate('set-default', selected.id)}>Set as default</button>}{saved && isDefault && <button type="button" className="gd-text-link" onClick={() => mutate('clear-default', '')}>Clear default</button>}<button type="button" className="gd-text-link" onClick={() => { dispatch({ type: 'use', id: selected.id }); setPanel('shop-intent'); }}>Shop for this vehicle</button>{saved && <button type="button" className="gd-danger" onClick={() => setPanel('remove')}>Remove from garage</button>}</div>
        <p className="gd-help">These actions change the demo only. They do not certify physical fitment.</p>
      </>}
      {panel === 'account' && <nav className="gd-account-menu" aria-label="My DTH views">{tabs.map(([id, label]) => <button type="button" key={id} aria-current={state.view === id ? 'page' : undefined} onClick={() => go(id)}>{label}<span>{id === 'garage' ? 'Your vehicles' : id === 'builds' ? 'Your saved configurations' : id === 'orders' ? 'Purchases & details' : 'Account & session'}</span></button>)}</nav>}
      {panel === 'menu' && <><nav className="gd-main-menu" aria-label="Main website">{[['Studio', '/'], ['Build', '/shop?mode=build'], ['Shop', '/shop'], ['Story', '/story']].map(([label, href]) => <a key={label} href={appUrl + href} target="_blank" rel="noreferrer">{label}</a>)}</nav><p className="gd-help">The main website opens in a new tab. This design preview stays here.</p></>}
      {panel === 'build-intent' && <div className="gd-outcome" data-build-intent={JSON.stringify(state.buildIntent)}><p>Demo only</p><h3>{state.buildIntent?.savedBuildId ? state.builds.find(b => b.id === state.buildIntent.savedBuildId)?.name : 'A fresh build.'}</h3><p>{labelOf(state.buildIntent?.vehicleId)} selected{state.buildIntent?.savedBuildId ? ' with this exact saved configuration' : ' for a new configuration'}.</p><p className="gd-help">Your live Build Studio is unchanged. The approved design will use the existing Build flow.</p><button type="button" className="gd-primary" onClick={() => { setPanel(null); go('garage'); }}>Back to Garage</button></div>}
      {panel === 'shop-intent' && <div className="gd-outcome"><p>Demo only</p><h3>Parts for {selected?.label}.</h3><p>This demo selected the vehicle. Your live shopping session is unchanged.</p><button type="button" className="gd-primary" onClick={() => setPanel(null)}>Back to Garage</button></div>}
      {panel === 'remove' && <div className="gd-outcome"><h3>{selected?.label}</h3><p>Remove this version from your demo garage? {isDefault ? 'Its default selection will also be cleared.' : 'Your default will stay unchanged.'}</p><button type="button" className="gd-danger gd-outline" onClick={() => mutate('remove', selected.id)}>Remove from demo garage</button></div>}
      {panel === 'delete' && <div className="gd-outcome"><h3>Your real account is protected.</h3><p>Account deletion requires authenticated confirmation. It is unavailable in this design demo.</p></div>}
      {typeof panel === 'object' && panel.kind === 'order' && <div className="gd-outcome"><p>Example order · {panel.order.id}</p><h3>{panel.order.product}</h3><dl className="gd-facts"><div><dt>Vehicle</dt><dd>{labelOf(panel.order.vehicleId)}</dd></div><div><dt>Quantity</dt><dd>{panel.order.quantity}</dd></div><div><dt>Payment</dt><dd>{panel.order.payment}</dd></div><div><dt>Date</dt><dd>{date(panel.order.createdAt)}</dd></div></dl></div>}
    </Modal>}
  </div>;
}

function VehicleChoice({ vehicle, state, onPreview }) {
  return <button type="button" className="gd-vehicle-choice" aria-pressed={state.previewId === vehicle.id} onClick={() => onPreview(vehicle.id)}><span><strong>{vehicle.label}</strong><small>{!vehicle.spec.file ? '3D model not available' : state.previewId === vehicle.id ? 'Currently previewing' : 'Preview this version'}</small></span><span className="gd-choice-state">{state.garage.defaultVehicleId === vehicle.id && <em>Default</em>}{state.shoppingId === vehicle.id && <em>In use</em>}{state.previewId === vehicle.id && <b aria-hidden="true">✓</b>}</span></button>;
}
