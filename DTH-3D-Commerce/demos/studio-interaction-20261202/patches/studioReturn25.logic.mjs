/** Preview-only, tab-memory navigation continuity. No account, storage or API writes. */
const maximumEntries = 12;
let activeScope = '';
const entries = new Map();
let pending = null;

const key25 = value => typeof value === 'string' && value.length > 0 && value.length <= 1024;
const productHref25 = value => typeof value === 'string' && value.length <= 2048 && /^\/products\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);

function activate(scope) {
  if (!key25(scope)) { activeScope = ''; entries.clear(); pending = null; return false; }
  if (scope !== activeScope) { activeScope = scope; entries.clear(); pending = null; }
  return true;
}

/** Called only for an ordinary primary View product navigation. */
export function rememberStudioReturn25({ scope, entryKey, productId, autoplay, href } = {}) {
  if (!activate(scope)) return false;
  if (!key25(entryKey) || !key25(productId) || typeof autoplay !== 'boolean' || !productHref25(href)) {
    if (key25(entryKey)) entries.delete(entryKey);
    pending = null; return false;
  }
  const record = Object.freeze({ entryKey, productId, autoplay, href });
  entries.delete(entryKey); entries.set(entryKey, record); pending = record;
  while (entries.size > maximumEntries) entries.delete(entries.keys().next().value);
  return true;
}

/** POP restores only the exact captured origin entry. PUSH restores only an
 * explicit existing Back to Studio link, backed by a remembered product visit.
 * Fresh login/default Studio navigation is never converted into a return.
 */
export function resolveStudioReturn25({ scope, entryKey, navigationType, fromStudio = false, productIds = [], fromProductHref } = {}) {
  if (!activate(scope)) return null;
  // TransitionRoutes supplies a location override to <Routes>. React Router
  // exposes POP inside that override even for an explicit Back-to-Studio Link.
  // An exact entry wins; otherwise accept the existing explicit return intent
  // only when it is backed by a remembered same-scope product visit.
  const exact = navigationType === 'POP' && key25(entryKey) ? entries.get(entryKey) : null;
  const record = exact || (fromStudio === true ? pending : null);
  if (!record) return null;
  if (!Array.isArray(productIds) || !productIds.includes(record.productId)
    || fromProductHref !== undefined && fromProductHref !== record.href) {
    entries.delete(record.entryKey); if (pending === record) pending = null; return null;
  }
  // Keep the proof for Back → Forward → Back, bounded to this identity scope.
  return { productId: record.productId, autoplay: record.autoplay };
}

export function clearStudioReturn25(scope) {
  if (scope === undefined || scope === activeScope) { activeScope = ''; entries.clear(); pending = null; }
}
