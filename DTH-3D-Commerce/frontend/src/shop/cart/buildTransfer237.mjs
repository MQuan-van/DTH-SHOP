import { validateBuild235 } from '../../../../shared/build-configuration235.mjs';
import { normalizeItems } from '../../../../shared/domain.mjs';
import { verifyCartQuoteResponse } from '../../../../shared/cartQuoteResponse.mjs';
import { CART_LIMITS, lineKey } from './cart.logic.mjs';

const key = row => lineKey(row.productId, row.vehicleId);
const fail = (code, message, review) => ({ ok: false, code, message, ...(review && { review }) });

/** One unit per selected reference. A line already in the bag retains its quantity. */
export function planBuildTransfer237(configuration, { bag, revision } = {}) {
  const plan = { items: [], nextBag: [], additions: [], existing: [], bagRevision: revision, error: '' };
  let current;
  try {
    validateBuild235(configuration);
    if (!Array.isArray(bag) || !Number.isSafeInteger(revision) || revision < 0) throw new TypeError('Invalid bag snapshot.');
    current = bag.length ? normalizeItems(bag) : [];
    if (current.length !== bag.length) throw new TypeError('Duplicate bag lines.');
  } catch {
    return { ...plan, error: 'Check the build and your current bag before transferring parts.' };
  }
  if (!configuration.vehicleId || !configuration.selections.length) return { ...plan, error: 'Select at least one part for your NVX.' };
  const byKey = new Map(current.map(row => [key(row), row]));
  const items = normalizeItems(configuration.selections.map(({ productId }) => ({ productId, vehicleId: configuration.vehicleId, quantity: 1 })));
  const additions = items.filter(row => !byKey.has(key(row)));
  const existing = items.filter(row => byKey.has(key(row))).map(row => byKey.get(key(row)));
  const nextBag = [...bag.map(row => ({ ...byKey.get(key(row)) })), ...additions];
  const error = nextBag.length > CART_LIMITS.lines
    ? `Your bag can hold ${CART_LIMITS.lines} part and vehicle lines. Free up ${nextBag.length - CART_LIMITS.lines} before transferring.` : '';
  return { items, additions, existing, nextBag, bagRevision: revision, error };
}

/** Both prices and aggregate SKU availability come from the same Cart Quote contract as checkout. */
export async function quoteBuildTransfer237(plan, requestQuote, source) {
  if (!plan.items.length) return { plan, selectionQuote: null, bagQuote: null };
  const selection = Promise.resolve(requestQuote(plan.items)).then(result => verifyCartQuoteResponse(result, plan.items, source));
  const identical = !plan.error && JSON.stringify(normalizeItems(plan.nextBag)) === JSON.stringify(plan.items);
  const combined = plan.error ? null : identical ? selection
    : Promise.resolve(requestQuote(plan.nextBag)).then(result => verifyCartQuoteResponse(result, plan.nextBag, source));
  const [selectionQuote, bagQuote] = await Promise.all([selection, combined]);
  return { plan, selectionQuote, bagQuote };
}

/** Recheck the exact reviewed facts; only the synchronous compare-and-replace may write. */
export async function confirmBuildTransfer237({ configuration, review, isCurrent }, {
  source, requestQuote, getSnapshot, verifySession, verifySaved = async () => true, compareAndReplace,
}) {
  const stale = () => fail('context-changed', 'The build or account changed. Review the current build again.');
  const changedBag = () => fail('bag-changed', 'Your bag changed. Review its current contents before confirming again.');
  if (!isCurrent()) return stale();
  const snapshot = getSnapshot();
  if (snapshot.revision !== review?.plan?.bagRevision) return changedBag();
  if (review.plan.error || !review.selectionQuote?.valid || !review.bagQuote?.valid) {
    return fail('unavailable', 'Resolve the unavailable parts or bag conflicts before confirming.');
  }
  const plan = planBuildTransfer237(configuration, snapshot);
  if (plan.error) return fail('unavailable', plan.error);
  try {
    const fresh = await quoteBuildTransfer237(plan, requestQuote, source);
    if (!isCurrent()) return stale();
    if (getSnapshot().revision !== snapshot.revision) return changedBag();
    if (!fresh.selectionQuote?.valid || !fresh.bagQuote?.valid
      || fresh.selectionQuote.fingerprint !== review.selectionQuote.fingerprint || fresh.bagQuote.fingerprint !== review.bagQuote.fingerprint) {
      return fail('quote-changed', 'Prices or availability changed. Check the updated quote before confirming again.', fresh);
    }
    if (!(await verifySession())) return fail('session', 'Your session ended. Sign in again before transferring the build.');
    if (!isCurrent()) return stale();
    if (!(await verifySaved())) return fail('saved-changed', 'The saved build changed or was removed. Refresh the saved build or save your draft as a new build before transferring.');
    if (!isCurrent()) return stale();
    if (!compareAndReplace(snapshot.revision, plan.nextBag)) return changedBag();
    return { ok: true, added: plan.additions.length };
  } catch (error) {
    if (!isCurrent()) return stale();
    if (error?.status === 401 || error?.status === 403) return fail('session', 'The session could not be verified. Sign in again and retry.');
    return fail('quote-failed', 'Could not check the current quote. Your bag has been kept. Try again.');
  }
}
