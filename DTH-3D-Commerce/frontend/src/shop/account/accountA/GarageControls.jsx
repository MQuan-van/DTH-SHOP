import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { vehicleLabel } from '../../../../../shared/nvx.mjs';
import { accountVehicleHref } from '../../discovery174/accountVehicleHandoff.mjs';

/** Layout adapter; all persistent actions still belong to useGarage. */
export default function GarageControls({ vehicles, vehicle, garageState, store, saved, isDefault, writing, onPreview, onCommit, onRemove, onBuilds, status, inspect, onExplore, scene }) {
  const [feedback, setFeedback] = useState('');
  const { garage } = garageState;
  const shopping = vehicles.find(v => v.id === store.vehicleId);
  useEffect(() => {
    setFeedback(garageState.message);
    if (!garageState.message) return;
    const timer = setTimeout(() => setFeedback(''), 3200);
    return () => clearTimeout(timer);
  }, [garageState.message]);
  const guard = event => { if (writing) event.preventDefault(); };
  return <>
    <div className="aa-garage-controls">
      <div className="aa-vehicle-title"><h2>{vehicle?.model || 'Your vehicles'}</h2><div className="aa-vehicle-state"><span>{saved ? 'Saved' : 'Preview'}</span>{isDefault && <span>Default</span>}</div></div>
      <div className="aa-chooser" role="group" aria-label="Choose a vehicle to preview">{vehicles.map(v => <button key={v.id} type="button" onClick={() => onPreview(v.id)} aria-pressed={vehicle?.id === v.id}><span>{v.model}</span><small>{garage.defaultVehicleId === v.id ? 'Default' : garage.vehicleIds.includes(v.id) ? 'Saved' : 'Preview'}</small></button>)}</div>
      {vehicle && <>
        <div className="aa-primary-actions" role="group" aria-label="Build and shop actions">
          <Link className="aa-primary" to={accountVehicleHref('build', vehicle.id)} aria-disabled={writing || undefined} onClick={guard}>Start a build</Link>
          <Link className="aa-secondary" to={accountVehicleHref('shop', vehicle.id)} aria-disabled={writing || undefined} onClick={guard}>Shop for this vehicle</Link>
        </div>
        <div className="aa-vehicle-management" role="group" aria-label="Garage management">
          <button className="aa-secondary" type="button" disabled={writing} onClick={() => saved ? onRemove(vehicle) : void onCommit('add')}>{garageState.busy ? 'Saving…' : saved ? 'Remove from garage' : 'Save to garage'}</button>
          <button className="aa-secondary" type="button" disabled={writing || !saved} onClick={() => void onCommit(isDefault ? 'clear-default' : 'set-default', isDefault ? '' : vehicle.id)}>{isDefault ? 'Clear default' : 'Set as default'}</button>
        </div>
      </>}
      <div className="aa-builds"><button className="aa-text-button" type="button" onClick={onBuilds}>Saved builds</button></div>
      <div className="aa-garage-feedback">
        {shopping && shopping.id !== vehicle?.id && <p className="aa-shopping-context">Shopping: {vehicleLabel(shopping)}</p>}
        {garageState.loading && <p role="status">Loading your garage…</p>}
        {feedback && !garageState.error && <p role="status">{feedback}</p>}
        {garageState.error && <div role="alert"><p>{garageState.error}</p><button className="aa-text-button" type="button" disabled={garageState.busy} onClick={() => void garageState.refresh()}>Refresh garage</button></div>}
        {store.error && <div role="alert"><p>{store.error}</p><button className="aa-secondary" type="button" onClick={store.refresh}>Retry catalog</button></div>}
        {garage.vehicleIds.filter(id => !vehicles.some(v => v.id === id)).map(id => <div key={id}><span>{id} — unavailable</span><button className="aa-text-button" type="button" disabled={writing} onClick={() => onRemove({ id, model: id })}>Remove unavailable vehicle</button></div>)}
      </div>
    </div>
    <div className="aa-model-tools">
      {status.phase !== 'ready' && <span className="aa-model-status" role="status">{status.phase === 'loading' ? 'Loading 3D…' : status.phase === 'missing' ? '3D unavailable for this version' : status.message || '3D unavailable. Garage actions remain available.'}</span>}
      {status.phase === 'ready' ? <><button type="button" className="aa-secondary" onClick={onExplore}>{inspect ? 'Done exploring' : 'Explore 3D'}</button>{inspect && <div className="aa-inspect-controls"><button type="button" onClick={() => scene.current?.rotate(-1)}>Rotate left</button><button type="button" onClick={() => scene.current?.rotate(1)}>Rotate right</button><button type="button" onClick={() => scene.current?.zoom(1)}>Zoom in</button><button type="button" onClick={() => scene.current?.zoom(-1)}>Zoom out</button><button type="button" onClick={() => scene.current?.reset()}>Reset view</button></div>}</> : status.phase === 'error' ? <button type="button" className="aa-secondary" onClick={() => scene.current?.retry()}>Retry 3D</button> : null}
    </div>
  </>;
}
