/** Versioned TEST settlement, independently from physical order fulfilment. */
export const ORDER_COMMERCE_VERSION = 1;
export const PAYMENT_STATES = Object.freeze({
  'awaiting-request': 'Awaiting test payment request', pending: 'Awaiting test payment',
  verified: 'Test payment verified', reconciliation: 'Test funds need reconciliation',
  'manual-review': 'Order review required before test payment',
  'deposit-received': 'Deposit received — Awaiting customer at shop', 'balance-due': 'Balance due before handover',
  'pending-deposit': 'Deposit partially received — Awaiting remaining deposit',
});
export const BUILD_STATES = Object.freeze({
  'awaiting-payment': 'Awaiting verified test payment', 'waiting-review': 'Build awaiting Admin review',
  preparing: 'Build being prepared', released: 'Order build released', unavailable: 'Build snapshot unavailable',
});
export const paymentStateLabel = value => PAYMENT_STATES[value] || 'Payment state unavailable';
export const orderBuildStateLabel = value => BUILD_STATES[value] || 'Build state unavailable';
export const hasOrderCommerce = order => [1, 2].includes(order?.commerce?.schemaVersion);
export const orderBuildHref = id => `/shop?mode=build&orderBuild=${encodeURIComponent(id)}`;
