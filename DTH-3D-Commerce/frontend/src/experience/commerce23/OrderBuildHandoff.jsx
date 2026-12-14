import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { studioRequest } from '../../shop/api';
import { useStore } from '../../shop/useStore';
import { validateSavedBuildConfiguration236 } from '../../../../shared/saved-builds236.mjs';
import { formatMoney } from '../../../../shared/domain.mjs';
import './order-build-handoff.css';

// Existing scene implementations; one is mounted at a time. No new renderer.
const VehicleStage = lazy(() => import('./VehicleStage23'));
const PartPreview = lazy(() => import('../../shop/presentation21/ProductPresentationPreview21'));
const orderIdPattern = /^DTH-[A-Z0-9-]{5,76}$/;

function checkedBuild(value, id) {
  const snapshot = value?.snapshot;
  if (value?.orderId !== id || !value.releasedAt || snapshot?.version !== 1 || snapshot.assetReady !== true || !Array.isArray(snapshot.products)) throw Error('The released order build could not be verified.');
  const config = validateSavedBuildConfiguration236(snapshot.configuration);
  if (snapshot.vehicle?.id !== config.vehicleId || !snapshot.snapshotAssets?.vehicle || snapshot.products.length !== config.selections.length) throw Error('The ordered vehicle or parts are incomplete.');
  for (const row of snapshot.products) {
    if (!config.selections.some(item => item.productId === row.id && item.category === row.category) || !/^part-[0-9]{1,2}$/.test(row.assetKey) || !/^[a-f0-9]{64}$/.test(snapshot.snapshotAssets[row.assetKey]?.sha256 || '')) throw Error('An ordered part does not match this released build.');
  }
  return value;
}

export default function OrderBuildHandoff({ orderId }) {
  const store = useStore(), epoch = store.getIdentityEpoch(), owner = store.user?.id;
  const requestKey = `${owner || ''}|${epoch}|${orderId}`;
  const [attempt, setAttempt] = useState(0), [resource, setResource] = useState(null), [selected, setSelected] = useState('vehicle');
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    let live = true; setResource(null); setSelected('vehicle');
    if (!owner || !orderIdPattern.test(orderId)) return () => { live = false; };
    studioRequest(`/orders/${encodeURIComponent(orderId)}/build`).then(result => {
      const record = checkedBuild(result.data, orderId);
      if (live && mounted.current && epoch === store.getIdentityEpoch()) setResource({ requestKey, record });
    }).catch(error => { if (live && epoch === store.getIdentityEpoch()) setResource({ requestKey, error: error.message || 'The order build could not be loaded.' }); });
    return () => { live = false; };
  }, [owner, epoch, orderId, attempt, store.getIdentityEpoch]);
  const currentResource = resource?.requestKey === requestKey ? resource : null;
  const record = currentResource?.record, snapshot = record?.snapshot;
  const row = snapshot?.products.find(item => item.assetKey === selected);
  const source = key => `/models/order-builds/${orderId}/${key}.glb`;
  const product = row && { ...row, modelUrl: source(row.assetKey), orderSnapshotBudget: snapshot.snapshotAssets[row.assetKey].budget };
  const vehicle = snapshot?.vehicle;
  const spec = vehicle && { id: vehicle.id, label: `${vehicle.make} ${vehicle.model}`, file: source('vehicle').slice(1), rotation: vehicle.rotation };
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ orderId, version: record.version, releasedAt: record.releasedAt,
      releasedBy: record.releasedBy, snapshot }, null, 2)], { type: 'application/json' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${orderId}-build.json`; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <section className="dth-order-build" data-order-build={orderId}>
    <header><div><h1>Order build</h1><p>Read-only ordered configuration. Editing Garage never changes this version.</p></div>
      <Link to={`/account?view=orders&order=${encodeURIComponent(orderId)}`}>Back to order</Link></header>
    {!owner ? <p><Link to={`/login?return=${encodeURIComponent(`/shop?mode=build&orderBuild=${orderId}`)}`}>Sign in</Link> to view your released configuration.</p>
      : !orderIdPattern.test(orderId) ? <p role="alert">This order build link is invalid.</p>
      : !currentResource ? <p role="status">Retrieving the released order snapshot…</p>
      : currentResource.error ? <div role="alert"><p>{currentResource.error}</p><button type="button" onClick={() => setAttempt(value => value + 1)}>Retry order build</button></div>
      : <><div className="dth-order-build-facts"><strong>{orderId}</strong><span>{vehicle.make} {vehicle.model}</span><span>Version {record.version}</span>
        <span>Released {new Date(record.releasedAt).toLocaleString()}</span><span>By {record.releasedBy?.type === 'system' ? 'DTH system' : record.releasedBy?.email || 'Release actor unavailable'}</span>
        <button type="button" onClick={download}>Download configuration</button></div>
      <div className="dth-order-build-layout"><div className="dth-order-build-stage">
        <Suspense fallback={<p role="status">Opening the ordered 3D model…</p>}>
          {product ? <PartPreview key={product.modelUrl} product={product} settings={row.settings || undefined} motion={false} interactive />
            : <VehicleStage key={spec.file} spec={spec} reduced onSystem={() => {}} />}
        </Suspense>
      </div><aside aria-label="Ordered build parts"><h2>{vehicle.model}</h2><button type="button" aria-pressed={selected === 'vehicle'} onClick={() => setSelected('vehicle')}>View ordered vehicle</button>
        <ul>{snapshot.products.map(item => <li key={item.id}><strong>{item.name}</strong><span>{item.finish}</span><span>{item.quantity} × {formatMoney(item.price)}</span>
          <button type="button" aria-pressed={selected === item.assetKey} onClick={() => setSelected(item.assetKey)}>Inspect {item.name}</button></li>)}</ul>
        <p>Parts are shown separately. This snapshot does not certify physical mounting or shipment.</p>
      </aside></div></>}
  </section>;
}
