import { isNVXId } from '../../../../shared/nvx.mjs';

export function accountVehicleHref(mode, vehicleId) {
  if (!['shop', 'build'].includes(mode)) throw new TypeError('Unknown vehicle destination.');
  const params = new URLSearchParams({ mode });
  if (mode === 'shop') params.set('fit', 'match');
  if (isNVXId(vehicleId)) params.set('vehicle', vehicleId);
  return `/shop?${params}`;
}

export function readAccountVehicleHandoff(params, vehicles) {
  const ids = params.getAll('vehicle');
  if (!ids.length) return { status: 'none' };
  // A cloud record must be reviewed against its own authoritative vehicle.
  if (params.has('savedBuild')) return { status: 'saved-build' };
  const modes = params.getAll('mode');
  if (ids.length !== 1 || modes.length !== 1 || !['shop', 'build'].includes(modes[0]) ||
      !isNVXId(ids[0]) || !vehicles.some(vehicle => vehicle?.id === ids[0])) return { status: 'invalid' };
  return { status: 'ready', vehicleId: ids[0] };
}

export function consumeAccountVehicleHandoff(params) {
  const next = new URLSearchParams(params);
  next.delete('vehicle');
  return next;
}
