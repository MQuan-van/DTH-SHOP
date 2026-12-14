/** Bounded tab-memory Studio → product → Studio continuity. No persistent or account data writes. */
const maximumEntries = 12;
let activeScope = '';
const entries = new Map();
let pending = null;
const key25 = value => typeof value === 'string' && value.length > 0 && value.length <= 1024;
const productHref25 = value => typeof value === 'string' && value.length <= 2048 && /^\/products\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);

function activate(scope) {
  if (!key25(scope)) { clearStudioReturn25(); return false; }
  if (scope !== activeScope) { clearStudioReturn25(); activeScope = scope; }
  return true;
}

/** Capture only an ordinary primary product-link visit, never modified/new-tab navigation. */
export function rememberStudioReturn25({scope,entryKey,productId,autoplay,href}={}) {
  if (!activate(scope)) return false;
  if (!key25(entryKey)||!key25(productId)||typeof autoplay!=='boolean'||!productHref25(href)) {
    if (key25(entryKey)) entries.delete(entryKey);
    pending=null; return false;
  }
  const record=Object.freeze({entryKey,productId,autoplay,href});
  entries.delete(entryKey);entries.set(entryKey,record);pending=record;
  while(entries.size>maximumEntries)entries.delete(entries.keys().next().value);
  return true;
}

/** Exact origin history entry for browser Back, or the existing explicit Back to
 * Studio intent backed by a remembered visit in the same account/vehicle scope.
 * Animated Routes can report POP for an explicit new Link; intent alone is not proof.
 */
export function resolveStudioReturn25({scope,entryKey,navigationType,fromStudio=false,productIds=[],fromProductHref}={}) {
  if(!activate(scope))return null;
  const exact=navigationType==='POP'&&key25(entryKey)?entries.get(entryKey):null;
  const record=exact||(fromStudio===true?pending:null);
  if(!record)return null;
  // An origin history entry may itself have been created by an earlier Back to
  // Studio link. Its incoming href describes that older visit, not the product
  // subsequently selected before leaving this exact entry. The captured exact
  // entry is authoritative; href proof applies only to a new explicit return.
  if(!Array.isArray(productIds)||!productIds.includes(record.productId)||!exact&&fromProductHref!==undefined&&fromProductHref!==record.href) {
    entries.delete(record.entryKey);if(pending===record)pending=null;return null;
  }
  // Keep bounded proof for Back → Forward → Back, not just a one-use flag.
  return {productId:record.productId,autoplay:record.autoplay};
}
export function clearStudioReturn25(scope) {
  if(scope===undefined||scope===activeScope){activeScope='';entries.clear();pending=null;}
}
