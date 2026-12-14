import { normalizeBag, addBagLine, changeBagQuantity, removeBagLine, lineKey } from './cart.logic.mjs';
import { isNVXId } from '../../../../shared/nvx.mjs';
const snapshot = (input, previous = []) => {
  const existing = new Map(previous.map(line => [lineKey(line.productId, line.vehicleId), line]));
  return Object.freeze(normalizeBag(input).map(line => {
    const retained = existing.get(lineKey(line.productId, line.vehicleId));
    return retained?.quantity === line.quantity ? retained : Object.freeze(line);
  }));
};
const recoveryKey = mode => `dth.${mode}.session-bag.v1`;

export function rememberSessionBag(storage, mode, owner, bag, vehicleId) {
  const retained = { owner, bag: normalizeBag(bag), ...(isNVXId(vehicleId) && { vehicleId }) };
  try { storage?.setItem(recoveryKey(mode), JSON.stringify(retained)); } catch { /* retain in memory */ }
  return retained;
}

/** A retained bag is consumed after sign-in and belongs to exactly one account. */
export function takeSessionBag(storage, mode, owner, retained) {
  try {
    const raw = storage?.getItem(recoveryKey(mode));
    storage?.removeItem(recoveryKey(mode));
    if (!retained && typeof raw === 'string' && raw.length <= 6_000) retained = JSON.parse(raw);
  } catch { /* retained memory is still usable */ }
  if (!retained || typeof retained.owner !== 'string' || !Array.isArray(retained.bag)) return null;
  if (!owner || owner !== retained.owner) return { bag: [], vehicleId: null };
  return { bag: normalizeBag(retained.bag), ...(isNVXId(retained.vehicleId) && { vehicleId: retained.vehicleId }) };
}

/** Synchronous event transaction buffer: two adds before a React render see each other's result. */
export function createCartState(initial) {
  let bag = snapshot(initial);
  let revision = 0;
  const issued = new WeakSet();
  const replace = next => {
    const updated = snapshot(next, bag);
    if (JSON.stringify(updated) !== JSON.stringify(bag)) revision += 1;
    bag = updated;
    return bag;
  };
  const transact = result => { if (result.ok) replace(result.bag); return { ...result, ...(result.ok ? { bag } : {}) }; };
  return {
    read: () => bag,
    getSnapshot: () => { const value = { bag, revision }; issued.add(value); return value; },
    // Only untouched submitted line instances are consumed. Quantity changes,
    // retargeting and remove/re-add (ABA) create new instances and are retained.
    consumeSubmitted(expected) {
      if (!expected || !issued.has(expected)) return { ok: false, bag, message: 'Bag changes were kept.' };
      issued.delete(expected);
      const submitted = new Set(expected.bag), changed = expected.revision !== revision;
      const remaining = bag.filter(line => !submitted.has(line));
      const removedLines = bag.length - remaining.length;
      return { ok: true, bag: replace(remaining), removedLines, changed };
    },
    replace(next) { return replace(typeof next === 'function' ? next(bag) : next); },
    replaceIfRevision(expected, next) { return revision === expected ? replace(next) : null; },
    add: (id, vehicleId, quantity, data) => transact(addBagLine(bag, id, vehicleId, quantity, data)),
    quantity: (id, vehicleId, quantity, data) => transact(changeBagQuantity(bag, id, vehicleId, quantity, data)),
    remove: (id, vehicleId) => transact(removeBagLine(bag, id, vehicleId)),
  };
}
