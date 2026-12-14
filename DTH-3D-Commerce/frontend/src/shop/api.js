import baseCatalog from '../../../shared/catalog.json';
import { normalizeCatalogCategories } from '../../../shared/categories.mjs';
import { buildNVXDemoCatalog, assertNVXCatalog } from '../../../shared/nvx.mjs';
const catalog = buildNVXDemoCatalog(baseCatalog);
import { normalizeItems, quoteOrder } from '../../../shared/domain.mjs';
import { quoteCart } from '../../../shared/cartQuote.mjs';
import { verifyCartQuoteResponse } from '../../../shared/cartQuoteResponse.mjs';
import { normalizeCheckoutDetails } from '../../../shared/checkout.mjs';
import { normalizeProfileCommand, verifyProfileUser } from '../../../shared/profile.mjs';
import { isSavedBuildId236, readSavedBuild236 } from '../../../shared/saved-builds236.mjs';
export const MODE = import.meta.env.VITE_STORE_MODE || 'preview';
if (!['preview', 'flow', 'api'].includes(MODE)) throw new Error('VITE_STORE_MODE must be preview, flow or api.');
export const PREVIEW = MODE === 'preview';
export const FLOW = MODE === 'flow';
const base = (import.meta.env.VITE_SHOP_API_URL || '/api/shop').replace(/\/$/, '');
let csrf = '';
let authGeneration = 0;
function sessionChanged() {
  const error = new Error('Your session changed while this request was running. Please try again.');
  error.status = 409; return error;
}
async function request(path, options = {}, generation = authGeneration, timeoutMs = 15000) {
  // API failures NEVER enable the rehearsal adapter.
  if (FLOW) return (await import('./flowSession.mjs')).flowRequest(path, options);
  if (PREVIEW) throw new Error('This action requires flow or API mode.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${base}${path}`, {
      ...options, credentials: 'include', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}), ...options.headers },
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { const error = new Error(result.message || `API error (${response.status}).`); error.status = response.status; throw error; }
    if (typeof result?.csrf === 'string' && result.csrf && generation === authGeneration) csrf = result.csrf;
    return result;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('The API timed out. Check that the backend is running.');
    throw error;
  } finally { clearTimeout(timer); }
}
export async function loadCatalog() {
  if (PREVIEW || FLOW) return normalizeCatalogCategories(structuredClone(catalog));
  const [products, vehicles] = await Promise.all([request('/products'), request('/vehicles')]);
  if (!Array.isArray(products.data) || !Array.isArray(vehicles.data)) throw new Error('The catalog response could not be read.');
  return normalizeCatalogCategories(assertNVXCatalog({ products: products.data, vehicles: vehicles.data }));
}
export async function requestCartQuote(items) {
  const clean = normalizeItems(items);
  const result = PREVIEW
    ? quoteCart(clean, catalog.products, catalog.vehicles, { source: 'preview' })
    : (await request('/cart/quote', { method: 'POST', body: JSON.stringify({ items: clean }) })).data;
  return verifyCartQuoteResponse(result, clean, MODE);
}
export async function currentUser() {
  if (PREVIEW) return null;
  const generation = authGeneration;
  const result = await request('/auth/me', {}, generation);
  // StoreProvider guards the user snapshot separately. A stale auth/me response
  // must also be prevented from erasing the new session's API-layer CSRF token.
  if (generation === authGeneration) csrf = result.csrf || '';
  return result.user;
}
export async function authenticate(mode, credentials) {
  if (!['login', 'register'].includes(mode)) throw new Error('Unknown authentication action.');
  const generation = ++authGeneration;
  const result = await request(`/auth/${mode}`, { method: 'POST', body: JSON.stringify(credentials) }, generation);
  if (generation !== authGeneration) throw sessionChanged();
  if (!result.user?.id || typeof result.user.email !== 'string') throw new Error('The account response could not be verified. Refresh and try again.');
  return result.user;
}
export async function loadAccountProfile(owner) {
  if (MODE !== 'api') throw new Error('Profile changes require the application backend in API mode.');
  const generation = authGeneration, result = await request('/account/profile', {}, generation);
  if (generation !== authGeneration) throw sessionChanged();
  return verifyProfileUser(result.user, owner);
}
export async function saveAccountProfile(owner, input) {
  if (MODE !== 'api') throw new Error('Profile changes require the application backend in API mode.');
  const command = normalizeProfileCommand(input), generation = authGeneration;
  const result = await request('/account/profile', { method: 'PUT', body: JSON.stringify(command) }, generation);
  if (generation !== authGeneration) throw sessionChanged();
  return verifyProfileUser(result.user, owner, command);
}
export async function logout() {
  const generation = ++authGeneration;
  if (!PREVIEW) { try { await request('/auth/logout', { method: 'POST', body: '{}' }, generation); } catch (e) { if (e.status !== 401) throw e; } }
  if (generation !== authGeneration) throw sessionChanged();
  csrf = '';
}
export async function loadPaymentCapabilities() {
  if (PREVIEW || FLOW) return { enabled: false };
  const result = await request('/payment-capabilities');
  if (typeof result.data?.enabled !== 'boolean' || result.data.enabled && (!['sandbox-v1', 'sandbox-v2'].includes(result.data.flow) || result.data.environment !== 'test' || result.data.provider !== 'dth-test')) throw new Error('Payment capability response could not be verified.');
  return result.data;
}
export async function requestOrderQuote(items) {
  const result = await request('/order-quote', { method: 'POST', body: JSON.stringify({ items: normalizeItems(items) }) });
  return result.data;
}
export async function createOrder(items, idempotencyKey, acknowledged, data, displayedTotal, expectedQuoteFingerprint, checkoutDetails, commerce) {
  if (acknowledged !== true) throw new Error('Confirm that this is a simulated order.');
  const checkout = checkoutDetails === undefined ? undefined : normalizeCheckoutDetails(checkoutDetails);
  if (expectedQuoteFingerprint !== undefined) {
    const clean = normalizeItems(items);
    if (typeof expectedQuoteFingerprint !== 'string' || !expectedQuoteFingerprint
      || expectedQuoteFingerprint.length > 24000 || !Number.isSafeInteger(displayedTotal) || displayedTotal < 0) {
      const error = new Error('Review the current cart quote before placing this order.'); error.status = 409; throw error;
    }
    if (PREVIEW) {
      const fresh = quoteCart(clean, catalog.products, catalog.vehicles, { source: 'preview' });
      if (!fresh.valid || fresh.fingerprint !== expectedQuoteFingerprint || fresh.total !== displayedTotal) {
        const error = new Error('The local catalog changed. Check the bag again before placing this simulated order.'); error.status = 409; throw error;
      }
      return { ...quoteOrder(clean, catalog.products, catalog.vehicles),
        lines: fresh.lines.map(({ status, issue, ...line }) => line),
        quotedAt: fresh.quotedAt, quoteFingerprint: fresh.fingerprint, checkout: checkout || null,
        id: `LOCAL-${idempotencyKey.slice(0, 8).toUpperCase()}`, createdAt: new Date().toISOString(), status: 'local-preview', demoOnly: true };
    }
    // The review used a fresh quote. An older browser catalog must not replace
    // those prices or reject a valid new total before the server sees it.
    const result = await request('/orders', { method: 'POST', body: JSON.stringify({
      items: clean, idempotencyKey, expectedTotal: displayedTotal, expectedQuoteFingerprint, checkout, demoAcknowledged: true,
      ...(['sandbox-v1', 'sandbox-v2'].includes(commerce?.paymentFlow) && { paymentFlow: commerce.paymentFlow, ...(commerce.requestedBuild && { requestedBuild: commerce.requestedBuild }),
        ...(commerce.paymentFlow === 'sandbox-v2' && { acceptedQuoteHash: commerce.acceptedQuoteHash, acceptedQuoteTotal: commerce.acceptedQuoteTotal }) }),
    }) });
    if (!result.data?.id || !Array.isArray(result.data.lines)) throw new Error('Confirmation could not be read. Keep this bag and retry or check your account.');
    return result.data;
  }
  // Retain compatibility for the existing inline cart and older callers.
  const quote = quoteOrder(items, data.products, data.vehicles);
  const expectedTotal = displayedTotal ?? quote.total;
  if (!Number.isSafeInteger(expectedTotal) || expectedTotal !== quote.total) { const e = new Error('The bag changed. Review the total again.'); e.status = 409; throw e; }
  if (PREVIEW) return { ...quote, checkout: checkout || null, id: `LOCAL-${idempotencyKey.slice(0, 8).toUpperCase()}`, createdAt: new Date().toISOString(), status: 'local-preview', demoOnly: true };
  const result = await request('/orders', { method: 'POST', body: JSON.stringify({ items, idempotencyKey, expectedTotal, checkout, demoAcknowledged: true }) });
  if (!result.data?.id || !Array.isArray(result.data.lines)) throw new Error('Confirmation could not be read. Keep this bag and retry or check your account.');
  return result.data;
}
export async function loadOrder(id) {
  const order = (await request(`/orders/${encodeURIComponent(id)}`)).data;
  if (order?.id !== id || !Array.isArray(order.lines)) throw new Error('The saved order response could not be read. Try again.');
  return order;
}
export async function loadOrders() { return PREVIEW ? [] : (await request('/orders')).data; }
export async function deleteAccount(password) {
  const generation = ++authGeneration;
  await request('/auth/account', { method: 'DELETE', body: JSON.stringify({ password }) }, generation);
  if (generation !== authGeneration) throw sessionChanged();
  csrf = '';
}
export async function saveProduct(product) { return (await request(`/admin/products/${encodeURIComponent(product.id)}`, { method: 'PUT', body: JSON.stringify(product) })).data; }
export async function loadAdminProducts() { return (await request('/admin/products')).data; }
export async function saveAccountVehicle(vehicleId) { return (await request('/account/vehicle', { method: 'PUT', body: JSON.stringify({ vehicleId }) })).user; }
export async function loadAccountOrders({ page = 1, search = '' } = {}) { return request(`/account/orders?${new URLSearchParams({ page: String(page), q: search })}`); }
export async function loadAccountOrder(id) { return (await request(`/account/orders/${encodeURIComponent(id)}`)).data; }
export const studioUrl = path => `${base}${path}`;
export async function studioRequest(path, options={}, timeoutMs) {
  if (MODE !== 'api') throw new Error('Admin and live support require API mode.');
  return request(path, options, undefined, timeoutMs);
}

// DTH GARAGE16 API — same session / CSRF / timeout boundary as existing account calls.
export async function loadAccountGarage() {
  const generation = authGeneration;
  const result = await request('/account/garage', {}, generation);
  if (generation !== authGeneration) throw sessionChanged();
  return result;
}
export async function updateAccountGarage(command) {
  const generation = authGeneration;
  const result = await request('/account/garage', { method: 'POST', body: JSON.stringify(command) }, generation);
  if (generation !== authGeneration) throw sessionChanged();
  return result;
}
// END DTH GARAGE16 API

function savedBuildPath(id) {
  if (!isSavedBuildId236(id)) throw new TypeError('Invalid saved build ID.');
  return `/account/builds/${id}`;
}

async function savedBuildRequest(path, options) {
  if (MODE !== 'api') throw new Error('Cloud builds require a signed-in account in API mode.');
  const generation = authGeneration;
  try {
    return (await request(path, options, generation)).data;
  } finally {
    if (generation !== authGeneration) {
      const error = sessionChanged();
      error.code = 'session_changed';
      throw error;
    }
  }
}

export async function listSavedBuilds() {
  const records = await savedBuildRequest('/account/builds');
  if (!Array.isArray(records)) throw new Error('The saved builds list could not be read. Refresh and try again.');
  const result = records.map(record => readSavedBuild236(record));
  if (new Set(result.map(record => record.id)).size !== result.length) throw new Error('The saved builds list contains duplicate records. Refresh and try again.');
  return result;
}

export async function getSavedBuild(id) {
  return readSavedBuild236(await savedBuildRequest(savedBuildPath(id)), id);
}

export async function createSavedBuild(body) {
  return readSavedBuild236(await savedBuildRequest('/account/builds', { method: 'POST', body: JSON.stringify(body) }));
}

export async function updateSavedBuild(id, body) {
  return readSavedBuild236(await savedBuildRequest(savedBuildPath(id), { method: 'PUT', body: JSON.stringify(body) }), id);
}

export async function deleteSavedBuild(id, revision) {
  const result = await savedBuildRequest(savedBuildPath(id), { method: 'DELETE', body: JSON.stringify({ revision }) });
  if (result?.id !== id) throw new Error('Deletion could not be confirmed. Refresh your saved builds.');
  return result;
}
