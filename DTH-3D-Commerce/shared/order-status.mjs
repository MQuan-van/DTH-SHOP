import { InputError } from './domain.mjs';

/** Fulfilment simulation only. These states neither collect payment nor claim
 * real dispatch/delivery. Legacy/unknown orders stay read-only in this module. */
export const ORDER_STATUS_LABELS = Object.freeze({
  'demo-confirmed': 'Demo confirmed',
  'demo-processing': 'Demo processing',
  'demo-ready': 'Demo ready',
  'demo-completed': 'Demo completed',
  'demo-cancelled': 'Demo cancelled',
});
export const ORDER_STATUSES = Object.freeze(Object.keys(ORDER_STATUS_LABELS));
const transitions = Object.freeze({
  'demo-confirmed': Object.freeze(['demo-processing', 'demo-cancelled']),
  'demo-processing': Object.freeze(['demo-ready', 'demo-cancelled']),
  'demo-ready': Object.freeze(['demo-completed']),
  'demo-completed': Object.freeze([]),
  'demo-cancelled': Object.freeze([]),
});
export const isDemoOrderStatus = value => typeof value === 'string' && Object.hasOwn(ORDER_STATUS_LABELS, value);
export const orderStatusLabel = value => isDemoOrderStatus(value) ? ORDER_STATUS_LABELS[value] : 'Status unavailable';
export const nextOrderStatuses = value => isDemoOrderStatus(value) ? transitions[value] : [];

export function validateDemoOrderTransition(body) {
  if (!body || Object.getPrototypeOf(body) !== Object.prototype || Object.keys(body).length !== 2 ||
      !Object.hasOwn(body, 'expectedStatus') || !Object.hasOwn(body, 'status') ||
      !isDemoOrderStatus(body.expectedStatus) || !isDemoOrderStatus(body.status)) {
    throw new InputError('Choose a valid demo order status.');
  }
  if (!nextOrderStatuses(body.expectedStatus).includes(body.status)) {
    throw new InputError('This demo order transition is not allowed.', 409);
  }
  return { expectedStatus: body.expectedStatus, status: body.status };
}
