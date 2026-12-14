import { normalizeItems } from '../../../../shared/domain.mjs';
import { verifyCartQuoteResponse } from '../../../../shared/cartQuoteResponse.mjs';
import { isDemoOrderStatus } from '../../../../shared/order-status.mjs';

const STORAGE_KEY = 'dth.checkout.intent.v1';
const ID = /^[a-zA-Z0-9-]{8,80}$/;
const orderStatus = { api: 'demo-confirmed', flow: 'flow-demo', preview: 'local-preview' };
const keyFor = owner => owner ? `${STORAGE_KEY}.${encodeURIComponent(owner)}` : STORAGE_KEY;
const hasQuote = quote => Number.isSafeInteger(quote?.total) && quote.total >= 0 &&
  typeof quote.fingerprint === 'string' && quote.fingerprint.length > 0 && quote.fingerprint.length <= 24000;

function safeParse(raw) {
  if (typeof raw !== 'string' || raw.length > 65536) return null;
  try {
    const value = JSON.parse(raw);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch { return null; }
}

export function checkoutPayloadSignature(items, checkout, quoteFingerprint) {
  if (!Array.isArray(items) || typeof quoteFingerprint !== 'string' || !quoteFingerprint) throw new Error('Checkout requires a reviewed cart quote.');
  // A compact change detector is enough here; do not persist raw contact/address fields in sessionStorage.
  const raw = JSON.stringify({ items, checkout, quoteFingerprint });
  let first = 0x811c9dc5, second = 0x9e3779b9;
  for (let index = 0; index < raw.length; index += 1) {
    const code = raw.charCodeAt(index);
    first ^= code;
    first = Math.imul(first, 0x01000193);
    second ^= code + index;
    second = Math.imul(second, 0x85ebca6b);
  }
  return `v1-${(first >>> 0).toString(16).padStart(8, '0')}-${(second >>> 0).toString(16).padStart(8, '0')}-${raw.length.toString(36)}`;
}

export function checkoutSubmissionSignature(items, checkout, owner, commerce) {
  if (typeof owner !== 'string' || !owner) throw new Error('Checkout requires a current session.');
  return checkoutPayloadSignature(items, checkout, `submitted-order-v1:${owner}${commerce ? `:${JSON.stringify(commerce)}` : ''}`);
}

export function readSubmittedCheckoutIntent(storage, owner) {
  if (!owner) return null;
  try {
    const stored = safeParse(storage?.getItem(keyFor(owner)));
    return ID.test(stored?.id || '') && typeof stored?.signature === 'string' && hasQuote(stored?.quote) ? stored : null;
  } catch { return null; }
}

export function resolveCheckoutIntent(signature, previous, storage, {
  uuid = () => crypto.randomUUID(), reviewedQuote, owner, commerce, pricing,
} = {}) {
  if (typeof signature !== 'string' || !signature || signature.length > 32000) throw new Error('Invalid checkout signature.');
  if (reviewedQuote !== undefined && !hasQuote(reviewedQuote)) throw new Error('Checkout requires a reviewed cart quote.');
  const matches = intent => intent?.signature === signature && ID.test(intent.id || '') &&
    (reviewedQuote === undefined || hasQuote(intent.quote));
  if (matches(previous)) return previous;
  let stored = null;
  try { stored = safeParse(storage?.getItem(keyFor(owner))); } catch { /* blocked storage */ }
  if (matches(stored)) return stored;
  const raw = String(uuid()).replace(/[^a-zA-Z0-9-]/g, '').slice(0, 60);
  const id = `checkout-${raw}`.slice(0, 80);
  if (!ID.test(id)) throw new Error('Could not create a checkout request key.');
  const next = { signature, id };
  if (commerce) next.commerce = JSON.parse(JSON.stringify(commerce));
  if (pricing) {
    const { partsFingerprint, ...displayed } = pricing;
    next.pricing = JSON.parse(JSON.stringify(displayed));
  }
  if (reviewedQuote) next.quote = { total: reviewedQuote.total, fingerprint: reviewedQuote.fingerprint };
  try { storage?.setItem(keyFor(owner), JSON.stringify(next)); } catch { /* component memory remains authoritative */ }
  return next;
}
export function finishCheckoutIntent(intent, storage, owner) {
  if (!intent?.id) return;
  try {
    const key = keyFor(owner);
    const stored = safeParse(storage?.getItem(key));
    if (stored?.id === intent.id) storage.removeItem(key);
  } catch { /* best effort */ }
}

/** Rebuild the quote from the receipt before committing any change to the bag. */
export function verifyCheckoutConfirmation(order, items, reviewed, mode, requestedCommerce) {
  const commerce = order?.commerce;
  if (commerce || ['sandbox-v1', 'sandbox-v2'].includes(requestedCommerce?.paymentFlow)) {
    const payment = commerce?.payment;
    const version = requestedCommerce?.paymentFlow === 'sandbox-v2' ? 2 : 1;
    if (mode !== 'api' || !['sandbox-v1', 'sandbox-v2'].includes(requestedCommerce?.paymentFlow) || commerce?.schemaVersion !== version ||
        payment?.provider !== 'dth-test' || payment.environment !== 'test' || payment.reference !== order.id ||
        typeof payment.state !== 'string' || !/^test-[a-z-]+$/.test(order.paymentStatus || '')) throw new Error('The accepted test order could not be verified. Your bag has been kept.');
    const originalQuote = commerce.quote?.history?.[0] || commerce.quote?.accepted;
    if (version === 2 && (order.total !== requestedCommerce.acceptedQuoteTotal || originalQuote?.quoteHash !== requestedCommerce.acceptedQuoteHash || originalQuote?.total !== order.total)) {
      throw new Error('The accepted installation quote could not be verified. Your bag has been kept.');
    }
  }
  const validStatus = mode === 'api' ? isDemoOrderStatus(order?.status) : order?.status === orderStatus[mode];
  if (typeof order?.id !== 'string' || !/^[A-Z0-9-]{5,80}$/.test(order.id) ||
      !Array.isArray(order.lines) || order.demoOnly !== true || !validStatus ||
      order.total !== (commerce?.schemaVersion === 2 ? requestedCommerce?.acceptedQuoteTotal : reviewed?.total) || order.quoteFingerprint !== reviewed?.fingerprint) {
    throw new Error('The order confirmation could not be verified.');
  }
  verifyCartQuoteResponse({
    ...order, ...(commerce?.schemaVersion === 2 && { total: reviewed.total, subtotal: reviewed.total }), paymentStatus: commerce ? 'simulated' : order.paymentStatus, version: 1, source: mode, valid: true, inventoryChecked: false,
    items: normalizeItems(items), fingerprint: order.quoteFingerprint,
    lines: order.lines.map(line => ({ ...line, status: 'compatible', issue: '' })),
  }, items, mode);
  return order;
}
