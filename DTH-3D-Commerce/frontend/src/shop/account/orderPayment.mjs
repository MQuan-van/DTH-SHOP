import { hasOrderCommerce, orderBuildStateLabel, paymentStateLabel } from '../../../../shared/order-commerce.mjs';
import { isCurrentOrderBuildEligible } from '../../../../shared/deposit-commerce.mjs';

/** Read-only order snapshot; never infer a paid state from order confirmation. */
export function orderPaymentSummary(order) {
  const payment = hasOrderCommerce(order) ? order.commerce.payment : null;
  if (payment) return {
    status: payment.provider !== 'dth-test' || payment.environment !== 'test' ? 'Payment status unavailable' : paymentStateLabel(payment.state),
    method: payment.provider === 'dth-test' && payment.environment === 'test' ? 'DTH test adapter — no real charge' : 'Payment method unavailable',
  };
  return {
    status: order?.paymentStatus === 'simulated' ? 'Simulated — no charge'
      : typeof order?.paymentStatus === 'string' && order.paymentStatus ? order.paymentStatus : 'Not provided',
    method: order?.checkout?.paymentMethod === 'demo-cod' ? 'Pay on delivery — demo only'
      : typeof order?.checkout?.paymentMethod === 'string' && order.checkout.paymentMethod ? order.checkout.paymentMethod : 'Not provided',
  };
}

export function workflowMoney(amount, currency = 'VND') {
  if (!Number.isSafeInteger(amount) || amount < 0 || !/^[A-Z]{3}$/.test(currency)) return 'Not provided';
  try { return new Intl.NumberFormat('vi-VN', { style: 'currency', currency }).format(amount); }
  catch { return `${new Intl.NumberFormat('vi-VN').format(amount)} ${currency}`; }
}

/** Legacy v1 rows came only from their explicitly recorded dth-test provider. */
export function orderTransactionProvider(commerce, transaction) {
  if (transaction?.environment !== undefined && transaction.environment !== 'test') return '';
  if (['dth-test', 'manual-test'].includes(transaction?.provider)) return transaction.provider;
  if (transaction?.provider !== undefined) return '';
  return commerce?.schemaVersion === 1 && commerce.payment?.provider === 'dth-test' && commerce.payment.environment === 'test' ? 'dth-test' : '';
}
export function orderTransactionKey(commerce, transaction) {
  const provider = orderTransactionProvider(commerce, transaction);
  return provider && typeof transaction?.transactionId === 'string' && transaction.transactionId
    ? `${provider}:test:${transaction.transactionId}` : '';
}

/** A delayed mutation acknowledgement must not replace a newer same-order read. */
export function preferOrderSnapshot(current, incoming) {
  if (!incoming || current?.id && incoming.id !== current.id) return current;
  const priorTime = new Date(current?.updatedAt).getTime(), incomingTime = new Date(incoming.updatedAt).getTime();
  if (Number.isFinite(priorTime) && (!Number.isFinite(incomingTime) || incomingTime < priorTime)) return current;
  return incoming;
}

export function orderBuildSummary(order) {
  const build = hasOrderCommerce(order) ? order.commerce.build : null;
  return build ? orderBuildStateLabel(build.state) : 'Not attached';
}

/** A retained release history is not current access after a refund/quote change. */
export function canOpenOrderedBuild(order) {
  return isCurrentOrderBuildEligible(order?.commerce);
}

export function orderTotalForDisplay(order) {
  const accepted = order?.commerce?.schemaVersion === 2 ? order.commerce.quote?.accepted?.total : undefined;
  return Number.isSafeInteger(accepted) && accepted >= 0 ? accepted : order?.total;
}

export function orderInstallationSummary(order) {
  if (order?.commerce?.schemaVersion !== 2) return 'Not attached';
  const installation = order.commerce.installation || {};
  if (installation.state === 'awaiting-arrival' && order.commerce.payment?.depositReceived !== true) return 'Awaiting deposit';
  return ({ 'awaiting-arrival': 'Awaiting customer at shop', received: 'Customer checked in', 'in-progress': 'Installation in progress', 'work-completed': 'Work complete — final balance check', 'handed-over': 'Motorcycle handed over' })[installation.state] || 'Installation state unavailable';
}
