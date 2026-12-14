import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { vehicleLabel } from '../../../../shared/nvx.mjs';
import { FLOW } from '../../shop/api';
import SavedBuilds236 from '../../shop/account/member/SavedBuilds236';
import { accountVehicleHref } from '../../shop/discovery174/accountVehicleHandoff.mjs';
import useGarage from '../../shop/account/member/useGarage';
import { NVX_MODELS } from '../../shop/discovery174/nvx3d/nvx3d.config.mjs';
import { usePublishedNVXModels } from '../../shop/discovery174/nvx3d/usePublishedNVXModels.mjs';
import OneIcon from '../../shop/design22a/OneIcon22A';
import { accountHref22A, availableVehicles22A, matchingParts22A, modelSpec22A, previewVehicle22A, productHref22A } from '../../shop/account22a/account22a.logic.mjs';
import { useReduced22A } from '../../shop/account22a/useAccountUI22A';
import { AccountDialog22A, OrdersPanel22A, ProfilePanel22A } from '../../shop/account22a/AccountPanels22A';
import AccountVehicleStage23 from './AccountVehicleStage23';
import useGarageReflection from './useGarageReflection';
import '../../shop/design22a/tokens22a.css';
import '../../shop/account22a/account22a.css';
import '../../shop/account/private-garage-controls.css';
import './private-garage.css';

const GARAGE_HREF = accountHref22A('vehicle');
const BUILDS_HREF = `${GARAGE_HREF}#my-builds`;
const NAVIGATION = [
  { id: 'garage', label: 'Garage', href: GARAGE_HREF },
  { id: 'builds', label: 'Saved builds', href: BUILDS_HREF },
  { id: 'orders', label: 'Orders', href: accountHref22A('orders') },
  { id: 'security', label: 'Profile', href: accountHref22A('security') },
];

function closeDetailsOnEscape(event) {
  const disclosure = event.currentTarget;
  if (event.key !== 'Escape' || !disclosure.open) return;
  event.preventDefault();
  event.stopPropagation();
  disclosure.open = false;
  disclosure.querySelector('summary')?.focus();
}

function useGarageStageBlocked() {
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    function update() {
      setBlocked(Boolean(document.querySelector('dialog[open], .dth-support-panel')));
    }
    const observer = new MutationObserver(update);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
    update();
    return () => observer.disconnect();
  }, []);
  return blocked;
}

function GarageNavigation({ active, member }) {
  return (
    <div className="pg-nav">
      <Link className="pg-wordmark" to={GARAGE_HREF}>Private Garage</Link>
      <nav aria-label="Account navigation">
        {NAVIGATION.map(item => (
          <Link key={item.id} to={item.href} aria-current={active === item.id ? 'page' : undefined}>{item.label}</Link>
        ))}
      </nav>
      <details className="pg-account-options" onKeyDown={closeDetailsOnEscape}>
        <summary aria-label="Account options">
          <span className="pg-avatar" aria-hidden="true">{member.store.user.email.slice(0, 1).toUpperCase()}</span>
          <span className="pg-account-label">Account options</span>
        </summary>
        <div className="pg-account-menu">
          <p>{member.store.user.email}</p>
          {member.store.user.role === 'admin' && <Link to="/admin">Manage catalog</Link>}
          <button type="button" disabled={member.loggingOut} onClick={member.signOut}>
            <OneIcon name="signout" />{member.loggingOut ? 'Signing out…' : 'Sign out'}
          </button>
          {member.exitError && <p className="pg-error" role="alert">{member.exitError}</p>}
        </div>
      </details>
    </div>
  );
}

function SavedVehicles({ garage, selected, shopping, vehicles, loading, writing, canAdd, onAdd, onSelect, onRemove }) {
  return (
    <section className="pg-fleet" aria-label="Your saved vehicles">
      <header className="pg-section-head">
        <h2>Saved vehicles</h2>
        <button className="pg-outline" type="button" disabled={writing || !canAdd} onClick={onAdd}><OneIcon name="plus" />Add vehicle</button>
      </header>
      {garage.vehicleIds.length ? (
        <ul className="pg-vehicle-strip">
          {garage.vehicleIds.map(id => {
            const vehicle = vehicles.find(entry => entry.id === id);
            return vehicle ? (
              <li key={id}>
                <button type="button" aria-pressed={selected?.id === id} onClick={() => onSelect(id)}>
                  <span className="pg-version" aria-hidden="true">{vehicle.model.replace('NVX ', '')}</span>
                  <span>
                    <strong>{vehicle.model}</strong>
                    <small>{id === garage.defaultVehicleId ? 'Default vehicle' : 'Saved vehicle'}</small>
                  </span>
                  {shopping?.id === id && <small className="pg-shopping-mark">Shopping</small>}
                </button>
              </li>
            ) : (
              <li className="pg-unavailable-row" key={id}>
                <div><strong>{id.replace('yamaha-', '').toUpperCase()}</strong><small>Unavailable in catalog</small></div>
                <button className="pg-outline" type="button" disabled={writing} onClick={() => onRemove(id, id)}>Remove</button>
              </li>
            );
          })}
        </ul>
      ) : <p className="pg-empty" role={loading ? 'status' : undefined}>{loading ? 'Loading your garage…' : 'Save an NVX to keep it in your garage.'}</p>}
    </section>
  );
}

export default function Account23({ member, orderDetail }) {
  const { hash } = useLocation();
  const garageState = useGarage();
  const { garage, loading, busy, error, message } = garageState;
  const published = usePublishedNVXModels();
  const reduced = useReduced22A();
  const blocked = useGarageStageBlocked();
  const [preferred, setPreferred] = useState('');
  const [dialog, setDialog] = useState(null);
  const [candidate, setCandidate] = useState('');
  const mutationLock = useRef(false);
  const scenePane = useRef(null);
  const reflection = useRef(null);

  const { store } = member;
  const vehicles = useMemo(() => availableVehicles22A(store.data.vehicles), [store.data.vehicles]);
  const selected = previewVehicle22A({ vehicles, garage, preferred, shopping: store.vehicleId });
  const saved = vehicles.find(vehicle => vehicle.id === garage.defaultVehicleId);
  const shopping = vehicles.find(vehicle => vehicle.id === store.vehicleId);
  const choices = vehicles.filter(vehicle => !garage.vehicleIds.includes(vehicle.id));
  const spec = useMemo(() => modelSpec22A(selected, NVX_MODELS, published), [selected, published]);
  const parts = useMemo(() => matchingParts22A(store.data.products, selected?.id, vehicles), [store.data.products, selected?.id, vehicles]);
  const buildsView = member.view === 'vehicle' && hash === '#my-builds';
  const sceneView = (member.view === 'overview' || member.view === 'vehicle') && !buildsView;
  const active = sceneView ? 'garage' : buildsView ? 'builds' : member.view;
  const isSaved = Boolean(selected && garage.vehicleIds.includes(selected.id));
  const isDefault = Boolean(selected && garage.defaultVehicleId === selected.id);
  const catalogUnavailable = store.loading || Boolean(store.error);
  const writing = loading || busy || catalogUnavailable;
  const canSubmitVehicle = choices.some(vehicle => vehicle.id === candidate);

  useGarageReflection(scenePane, reflection, sceneView && !blocked && !reduced);

  useEffect(() => {
    const node = document.documentElement;
    const previous = node.getAttribute('data-dth-account-one');
    node.setAttribute('data-dth-account-one', 'true');
    return () => {
      if (previous === null) node.removeAttribute('data-dth-account-one');
      else node.setAttribute('data-dth-account-one', previous);
    };
  }, []);
  useEffect(() => {
    if (dialog?.kind === 'add' && !canSubmitVehicle) setCandidate(choices[0]?.id || '');
  }, [dialog?.kind, canSubmitVehicle, choices[0]?.id]);
  useEffect(() => {
    setDialog(null);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [active]);

  function addVehicle(id) {
    setCandidate(id || choices[0]?.id || '');
    setDialog({ kind: 'add' });
  }

  function removeVehicle(id, label) {
    setDialog({ kind: 'remove', id, label });
  }

  async function commit(action, id) {
    if (writing || mutationLock.current) return;
    mutationLock.current = true;
    try {
      const savedVehicle = await garageState.mutate(action, id);
      if (!savedVehicle) return;
      if (action === 'add') setPreferred(id);
      if (action === 'remove') setPreferred(previous => previous === id ? '' : previous);
      setDialog(null);
    } finally {
      mutationLock.current = false;
    }
  }

  function useVehicleForShopping(event) {
    if (catalogUnavailable) {
      event.preventDefault();
      return;
    }
    // The validated URL intent is applied once by Discovery, including new tabs.
    // It never saves a vehicle or changes the account default.
  }

  return (
    <div className="aa22 private-garage pg-account" data-account-one data-view={member.view} data-garage-view={active}>
      <div className="pg-shell">
        <GarageNavigation key={active} active={active} member={member} />
        {FLOW && <p className="aa22-feedback" role="note">Demo session. Garage changes are not saved to MongoDB.</p>}
        <section className="pg-showroom" hidden={!sceneView} aria-labelledby="pg-vehicle-title">
          <div className="pg-vehicle-info">
            <div>
              <p className="pg-vehicle-status">{isSaved ? 'In your garage' : 'Vehicle preview'}</p>
              <h1 id="pg-vehicle-title" ref={sceneView ? member.heading : undefined} tabIndex={-1}>
                {selected?.model || 'Your garage'}
              </h1>
              {selected && <p className="pg-vehicle-make">{selected.make}</p>}
            </div>
            <div className="pg-build-actions">
              <Link className="garage-primary" to={accountVehicleHref('build', selected?.id)} onClick={useVehicleForShopping} aria-disabled={catalogUnavailable || undefined}>
                <span className="garage-primary-label">Start a build</span>
              </Link>
              {selected && <Link className="pg-text-action" to={accountVehicleHref('shop', selected.id)} onClick={useVehicleForShopping} aria-disabled={catalogUnavailable || undefined}>Shop for this vehicle</Link>}
            </div>
          </div>
          <div className="pg-display" ref={scenePane}>
            <div className="pg-lamp" aria-hidden="true" ref={reflection} />
            <AccountVehicleStage23 spec={spec} view="vehicle" active={sceneView} blocked={blocked} reduced={reduced} />
          </div>
          <div className="pg-vehicle-settings">
            <dl className="pg-vehicle-summary">
              <div><dt>Saved default</dt><dd>{saved ? vehicleLabel(saved) : 'No default selected'}</dd></div>
              <div><dt>Shopping vehicle</dt><dd>{shopping ? vehicleLabel(shopping) : 'Not selected'}</dd></div>
            </dl>
            {selected && <div className="pg-vehicle-tools">
              {!isSaved && <button className="pg-outline" type="button" disabled={writing} onClick={() => addVehicle(selected.id)}>Save to garage</button>}
              {isSaved && !isDefault && <button className="pg-outline" type="button" disabled={writing} onClick={() => void commit('set-default', selected.id)}>{busy ? 'Saving…' : 'Set as default'}</button>}
              {isSaved && <details className="pg-vehicle-menu" onKeyDown={closeDetailsOnEscape}>
                <summary>Manage this vehicle</summary>
                <div>
                  {isDefault && <button type="button" disabled={writing} onClick={() => void commit('clear-default', '')}>Clear default</button>}
                  <button type="button" disabled={writing} onClick={() => removeVehicle(selected.id, selected.model)}>Remove from garage</button>
                </div>
              </details>}
            </div>}
          </div>
        </section>

        {sceneView && <>
          {(error || message) && <div className="pg-garage-status" role={error ? 'alert' : 'status'}>
            <p>{error || message}</p>
            {error && <button type="button" className="pg-outline" disabled={writing} onClick={() => void garageState.refresh()}>Refresh garage</button>}
          </div>}
          <SavedVehicles garage={garage} selected={selected} shopping={shopping} vehicles={vehicles} loading={loading}
            writing={writing} canAdd={choices.length > 0} onAdd={() => addVehicle()} onSelect={setPreferred} onRemove={removeVehicle} />
          {selected && <details className="pg-parts">
            <summary>Demo parts for {selected.model}</summary>
            {parts.length ? <ul>{parts.slice(0, 3).filter(productHref22A).map(part => <li key={part.id}><Link to={productHref22A(part)}>{part.name}</Link></li>)}</ul>
              : <p>No matching parts in this demo catalog.</p>}
          </details>}
        </>}
        {buildsView && <SavedBuilds236 standalone />}
        {member.view === 'orders' && <OrdersPanel22A member={member} detail={orderDetail} />}
        {member.view === 'security' && <ProfilePanel22A member={member} defaultVehicle={saved} shoppingVehicle={shopping} />}
        <p className="pg-disclosure">{sceneView && 'Stock vehicle preview. '}Demo prices and fitment. No real payment or shipment.</p>
      </div>

      {sceneView && dialog?.kind === 'add' && (
        <AccountDialog22A title="Add your NVX" busy={busy} onClose={() => setDialog(null)}>
          <form onSubmit={event => { event.preventDefault(); if (canSubmitVehicle) void commit('add', candidate); }}>
            <p className="aa22-dialog-note">{garage.vehicleIds.length ? 'Choose a version to save to your garage.' : 'Your first saved vehicle becomes the default.'}</p>
            <fieldset className="aa22-add-choices" disabled={writing}>
              <legend>Available versions</legend>
              {choices.map(vehicle => (
                <label key={vehicle.id} data-selected={vehicle.id === candidate}>
                  <input type="radio" name="aa22-add" value={vehicle.id} checked={candidate === vehicle.id} onChange={() => setCandidate(vehicle.id)} />
                  <strong>{vehicleLabel(vehicle)}</strong>
                </label>
              ))}
            </fieldset>
            {error && <p className="aa22-inline-error" role="alert">{error}</p>}
            <div className="aa22-dialog-actions">
              <button type="button" data-initial-focus className="aa22-action aa22-secondary" disabled={busy} onClick={() => setDialog(null)}>Cancel</button>
              <button type="submit" className="aa22-action aa22-primary" disabled={writing || !canSubmitVehicle}>{busy ? 'Saving…' : 'Add to garage'}</button>
            </div>
          </form>
        </AccountDialog22A>
      )}
      {sceneView && dialog?.kind === 'remove' && (
        <AccountDialog22A title={`Remove ${dialog.label}?`} busy={busy} onClose={() => setDialog(null)}>
          <p className="aa22-dialog-note">{garage.defaultVehicleId === dialog.id ? 'Removing this vehicle also clears your default.' : 'You can add this version again later.'}</p>
          {error && <p className="aa22-inline-error" role="alert">{error}</p>}
          <div className="aa22-dialog-actions">
            <button type="button" data-initial-focus className="aa22-action aa22-secondary" disabled={busy} onClick={() => setDialog(null)}>Cancel</button>
            <button type="button" className="aa22-action aa22-danger" disabled={writing} onClick={() => void commit('remove', dialog.id)}>{busy ? 'Removing…' : 'Remove vehicle'}</button>
          </div>
        </AccountDialog22A>
      )}
    </div>
  );
}
