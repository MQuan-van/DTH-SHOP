import {isNVXId} from '../../../../shared/nvx.mjs';

/** Shopping preference is independent of the saved garage default.
 * An unbound legacy/guest preference may be adopted on first sign-in; a known
 * other owner's choice must never cross an account boundary.
 */
export function shoppingVehicleForSession({currentId, previousOwnerId, nextOwnerId, storedOwnerId, savedDefaultId}) {
  const current = isNVXId(currentId) ? currentId : '';
  const fallback = isNVXId(savedDefaultId) ? savedDefaultId : '';
  if (!nextOwnerId) return previousOwnerId || storedOwnerId ? '' : current;
  if (previousOwnerId === nextOwnerId) return current;
  if (previousOwnerId || storedOwnerId && storedOwnerId !== nextOwnerId) return fallback;
  return current || fallback;
}
