import { useState } from 'react';
import { vehicleLabel, isNVXId } from '../../../../shared/nvx.mjs';
import { useStore } from '../useStore';
import { useBuildDraft244A } from '../discovery174/BuildDraft244A';
import { BUILD_VEHICLE_CHANGE244A, leavesBuildDraft244A } from '../discovery174/buildDraft244A.logic.mjs';
import ShopDialog from '../catalog/components/ShopDialog';
import NVXSelector, { NVXMotionToggle } from './NVXSelector';
import NVXShowcase from './NVXShowcase';
import { initialNVXSelection } from './nvx.logic.mjs';
import useNVXMotion from './useNVXMotion';
import styles from './NVXGarage.module.css';

export default function NVXPicker({ onClose }) {
  const store = useStore();
  const { draft } = useBuildDraft244A();
  const [selected, setSelected] = useState(() => initialNVXSelection(store.data.vehicles, store.vehicleId));
  const movement = useNVXMotion('picker');
  const vehicle = store.data.vehicles.find(v => v.id === selected && isNVXId(v.id));
  const disabled = store.loading || !!store.error;
  function apply(event) {
    event.preventDefault();
    if (disabled || !vehicle) return;
    if (leavesBuildDraft244A(draft, vehicle.id) && !window.confirm(BUILD_VEHICLE_CHANGE244A)) return;
    store.setVehicle(vehicle.id);
    store.setNotice(`${vehicleLabel(vehicle)} selected. Bag items keep their individual vehicle.`);
    onClose();
  }
  function clear() {
    if (disabled || leavesBuildDraft244A(draft, '') && !window.confirm(BUILD_VEHICLE_CHANGE244A)) return;
    store.setVehicle('');
    onClose();
  }
  return <ShopDialog title="Choose your Yamaha NVX" onClose={onClose} motion={movement.motion} className={`${styles.dialog} p24-vehicle-picker`}>
    <div ref={movement.ref} className={styles.root} data-motion={movement.motion ? 'on' : 'off'}>
      <div className={styles.pickerHeading}><p>Three versions. One garage. Select V1, V2 or V3.</p><NVXMotionToggle {...movement} /></div>
      <div className={styles.pickerGrid}>
        <form onSubmit={apply} className={styles.pickForm}>
          <NVXSelector products={store.data.products} vehicles={store.data.vehicles} value={selected} onChange={setSelected} disabled={disabled} />
          <p className={styles.selectionLine} role="status">{vehicle ? vehicleLabel(vehicle) : 'NVX catalogue not ready yet.'}</p>
          <p className={styles.note}>No year selection. V1, V2 and V3 are separate catalogue choices.</p>
          <div className={styles.actions}><button type="submit" className={styles.primary} disabled={disabled || !vehicle}>Use {vehicle?.model || 'this NVX'}</button>
            {store.vehicleId && <button type="button" className={styles.secondary} disabled={disabled} onClick={clear}>Clear selection</button>}
          </div>
          <p className={styles.note}>Your account default changes only when you explicitly save it in My Garage. Existing cart lines are not reassigned.</p>
        </form>
        <NVXShowcase vehicleId={selected} products={store.data.products} vehicles={store.data.vehicles} compact />
      </div>
    </div>
  </ShopDialog>;
}
