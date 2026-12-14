import { InputError } from './domain.mjs';

export const MAX_VND = 20_000_000_000;
export const MAX_QUOTE_FEES = 20;
export const MAX_FEE_LABEL_LENGTH = 100;
export function integerVnd(value, label = 'amount', positive = false) {
  if (!Number.isSafeInteger(value) || value < (positive ? 1 : 0) || value > MAX_VND) throw new InputError(`Use a valid integer VND ${label}.`);
  return value;
}
export function quoteComponents(input) {
  if (!input || !Array.isArray(input.fees) || input.fees.length > MAX_QUOTE_FEES) throw new InputError('Review the disclosed quote fees.');
  const parts = integerVnd(input.parts, 'parts total'), labor = integerVnd(input.labor, 'labor total'), discount = integerVnd(input.discount, 'discount');
  const fees = input.fees.map(row => {
    if (!row || typeof row.label !== 'string' || !row.label.trim() || row.label.length > MAX_FEE_LABEL_LENGTH || Object.keys(row).some(key => !['label', 'amount'].includes(key))) throw new InputError('Each fee needs a disclosed label and integer amount.');
    return { label: row.label.trim(), amount: integerVnd(row.amount, 'fee') };
  });
  const beforeDiscount = parts + labor + fees.reduce((sum, row) => sum + row.amount, 0);
  if (!Number.isSafeInteger(beforeDiscount) || beforeDiscount > MAX_VND || discount >= beforeDiscount) throw new InputError('The accepted quote total must be positive and within the VND limit.');
  return { parts, labor, fees, discount, total: beforeDiscount - discount, currency: 'VND' };
}
export function depositAmount(total, rule, partsSubtotal = total) {
  integerVnd(total, 'quote total', true);
  if (!rule || !['fixed', 'basis-points'].includes(rule.kind) || typeof rule.ruleId !== 'string' || !/^[a-zA-Z0-9-]{3,80}$/.test(rule.ruleId) ||
      typeof rule.disclosure !== 'string' || !rule.disclosure.trim() || rule.disclosure.length > 500) throw new InputError('Configure an explicit deposit rule and disclosure.');
  const value = integerVnd(rule.value, 'deposit policy value', true);
  if (rule.kind === 'basis-points' && value > 10000) throw new InputError('Deposit basis points must be from 1 to 10000.');
  if (rule.base !== undefined && !['partsSubtotal', 'acceptedTotal'].includes(rule.base)) throw new InputError('Configure a valid deposit calculation base.');
  const base = rule.base === 'partsSubtotal' ? integerVnd(partsSubtotal, 'parts deposit base', true) : total;
  const amount = rule.kind === 'fixed' ? Math.min(value, base) : Number((BigInt(base) * BigInt(value) + 9999n) / 10000n);
  return integerVnd(amount, 'deposit target', true);
}
export function settlementAmounts(total, collections, refunds) {
  integerVnd(total, 'accepted total', true); integerVnd(collections, 'verified collections'); integerVnd(refunds, 'executed refunds');
  if (refunds > collections) throw new InputError('Executed refunds cannot exceed verified collections.', 409);
  const netReceived = collections - refunds;
  return { confirmedCollections: collections, refundedAmount: refunds, netReceived, remaining: Math.max(total - netReceived, 0), overpayment: Math.max(netReceived - total, 0) };
}
export function readTestCommerceConfig(raw) {
  if (!raw) return null;
  let value;
  try { value = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; }
  try {
    if (!value || Object.keys(value).some(key => !['shop', 'deposit', 'quote'].includes(key))) return null;
    for (const [field, max] of [['name', 120], ['address', 300], ['hours', 300]]) {
      if (typeof value.shop?.[field] !== 'string' || !value.shop[field].trim() || value.shop[field].length > max) return null;
    }
    if (Object.keys(value.shop).some(key => !['name', 'address', 'hours', 'instructions', 'testOnly'].includes(key))) return null;
    if (value.shop.instructions !== undefined && (typeof value.shop.instructions !== 'string' || value.shop.instructions.length > 500)) return null;
    if (!value.quote || Object.keys(value.quote).some(key => !['labor', 'fees', 'discount', 'laborMode'].includes(key))) return null;
    if (value.quote.laborMode !== undefined && !['at-shop', 'fixed'].includes(value.quote.laborMode)) return null;
    const pricing = quoteComponents({ parts: MAX_VND / 2, ...value.quote });
    depositAmount(pricing.total, value.deposit);
    return { shop: { name: value.shop.name.trim(), address: value.shop.address.trim(), hours: value.shop.hours.trim(), instructions: value.shop.instructions?.trim() || '', testOnly: value.shop.testOnly !== false },
      deposit: { kind: value.deposit.kind, value: value.deposit.value, ruleId: value.deposit.ruleId, disclosure: value.deposit.disclosure.trim(), ...(value.deposit.base && { base: value.deposit.base }) },
      quote: { labor: pricing.labor, fees: pricing.fees, discount: pricing.discount, laborMode: value.quote.laborMode || 'fixed' } };
  } catch { return null; }
}
export const INSTALLATION_STATES = Object.freeze({ 'awaiting-arrival': 'Awaiting customer at shop', received: 'Customer/vehicle received at shop', 'in-progress': 'Installation in progress', 'work-completed': 'Work completed — Balance/handover review', 'handed-over': 'Vehicle handed over' });
export const installationStateLabel = value => INSTALLATION_STATES[value] || 'Installation state unavailable';

/** Derive settlement from the current accepted liability, not a cached label. */
export function isCurrentOrderFinanciallySettled(c) {
  if (!c) return false;
  if (c.schemaVersion === 1) return c.payment?.state === 'verified';
  if (c.schemaVersion !== 2 || c.quote?.accepted?.laborFinalized !== true || c.payment?.requiresReconciliation ||
      c.quote?.proposals?.some(row => row.state === 'pending') || Object.values(c.refundExecutions || {}).some(row => row.state === 'reserved')) return false;
  try {
    const totals = settlementAmounts(c.quote.accepted.total, c.payment.confirmedCollections, c.payment.refundedAmount);
    return totals.remaining === 0 && totals.overpayment === 0 && c.payment.netReceived === totals.netReceived && c.payment.remaining === 0;
  } catch { return false; }
}

/** A historical release alone is not proof of the current accepted settlement. */
export function isCurrentOrderBuildEligible(c) {
  if (!c || c.build?.state !== 'released') return false;
  return c.schemaVersion === 1 || isCurrentOrderFinanciallySettled(c);
}
