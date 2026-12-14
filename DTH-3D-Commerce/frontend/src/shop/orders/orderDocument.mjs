import { paymentStateLabel } from '../../../../shared/order-commerce.mjs';
import { quoteComponents, settlementAmounts } from '../../../../shared/deposit-commerce.mjs';

const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const money = (amount, currency) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency }).format(amount);
const date = value => Number.isFinite(new Date(value).getTime()) ? new Date(value).toLocaleString('en-GB') : 'Not provided';
const amountValid = value => Number.isSafeInteger(value) && value >= 0;

function walkInDetails(document) {
  const quote = document.quote, payment = document.payment, deposit = document.deposit;
  let valid = false;
  try {
    const components = quoteComponents(quote), amounts = settlementAmounts(components.total, payment.confirmedCollections, payment.refundedAmount);
    valid = Number.isSafeInteger(quote.version) && quote.version >= 1 && quote.total === components.total && amountValid(deposit.requiredAmount) &&
      ['netReceived', 'remaining', 'overpayment'].every(key => payment[key] === amounts[key]);
  } catch { /* A document must pass the same quote and settlement rules as the backend. */ }
  if (!valid) {
    throw new Error('The accepted quote, deposit or collected balance could not be confirmed. Refresh the order.');
  }
  const pendingLabor = quote.laborMode === 'at-shop' && quote.laborFinalized !== true;
  const shop = document.shop || {}, currency = document.currency;
  return `<h2>Accepted quote version ${quote.version}</h2><dl><dt>Parts</dt><dd>${money(quote.parts, currency)}</dd><dt>Installation labor</dt><dd>${pendingLabor ? 'Assessed at shop — customer approval required. Not included as free service.' : money(quote.labor, currency)}</dd>${quote.fees.map(fee => `<dt>${escape(fee.label)}</dt><dd>${money(fee.amount, currency)}</dd>`).join('')}<dt>Discount</dt><dd>${money(quote.discount, currency)}</dd><dt>${pendingLabor ? 'Accepted parts quote — labor pending' : 'Accepted final total'}</dt><dd>${money(quote.total, currency)}</dd><dt>Required deposit</dt><dd>${money(deposit.requiredAmount, currency)}</dd><dt>Verified collections</dt><dd>${money(payment.confirmedCollections, currency)}</dd><dt>Executed test refunds</dt><dd>${money(payment.refundedAmount, currency)}</dd><dt>Net collected</dt><dd>${money(payment.netReceived, currency)}</dd><dt>${pendingLabor ? 'Remaining against accepted parts quote' : 'Remaining balance'}</dt><dd>${money(payment.remaining, currency)}</dd><dt>Overpayment</dt><dd>${money(payment.overpayment, currency)}</dd></dl>${deposit.rule?.disclosure ? `<p>${escape(deposit.rule.disclosure)}</p>` : ''}<h2>Self-arrival at the shop</h2><p><strong>${escape(shop.name || 'Shop not configured')}</strong><br>${escape(shop.address || 'Contact DTH for the address')}<br>${escape(shop.hours || 'Contact DTH for opening hours')}</p><p>Bring your motorcycle and order code <strong>${escape(document.orderId)}</strong>. ${escape(shop.instructions || 'Staff will verify the order and deposit when you arrive.')}</p><p>No appointment or time slot is reserved. Deposit confirmation is not full payment and does not promise immediate installation or reserved parts.</p>`;
}

/** Validate owner-bound document identity before making a local printable copy. */
export function orderDocumentHtml(document, orderId, kind) {
  if (!document || document.orderId !== orderId || document.kind !== kind || document.environment !== 'test' ||
      document.testOnly !== true || document.issuer !== 'DTH system' || typeof document.id !== 'string' || !document.id.trim() || document.id.length > 120 || !Number.isFinite(new Date(document.issuedAt).getTime()) ||
      document.currency !== 'VND' || !['order-confirmation', 'payment-receipt'].includes(kind)) {
    throw new Error('This document response could not be confirmed. Refresh the order and try again.');
  }
  const confirmation = kind === 'order-confirmation';
  const walkIn = document.schemaVersion === 2;
  if (confirmation && (!amountValid(document.total) || !Array.isArray(document.lines) || !document.lines.length ||
      document.lines.length > 20 || document.lines.some(line => !amountValid(line.unitPrice) || !amountValid(line.lineTotal) ||
        !Number.isSafeInteger(line.quantity) || line.quantity < 1 || line.quantity > 10 || line.quantity * line.unitPrice !== line.lineTotal))) {
    throw new Error('The order confirmation has invalid item or total data. Refresh the order.');
  }
  if (confirmation && (!amountValid(document.delivery) || !amountValid(document.subtotal) ||
      document.lines.reduce((sum, line) => sum + line.lineTotal, 0) !== document.subtotal ||
      !walkIn && document.subtotal + document.delivery !== document.total)) throw new Error('The confirmation total could not be confirmed. Refresh the order.');
  if (!confirmation && (!amountValid(document.amount) || !Array.isArray(document.transactionIds) || !document.transactionIds.length ||
      document.transactionIds.length > 100 || new Set(document.transactionIds).size !== document.transactionIds.length || document.transactionIds.some(id => typeof id !== 'string' || id.length > 160) ||
      !(walkIn ? ['verified', 'reconciliation', 'deposit-received', 'pending-deposit', 'pending', 'balance-due'] : ['verified', 'reconciliation']).includes(document.status))) {
    throw new Error('The test receipt has invalid transaction data. Refresh the order.');
  }
  const title = confirmation ? 'Test order confirmation' : walkIn && document.targetPurpose === 'deposit' ? 'Test deposit receipt' : walkIn && document.targetPurpose === 'balance' ? 'Test balance receipt' : 'Test payment receipt';
  const rows = confirmation ? `<table><thead><tr><th>Product / vehicle</th><th>Quantity</th><th>Unit price</th><th>Total</th></tr></thead><tbody>${document.lines.map(line => `<tr><td>${escape(line.name)}<small>${escape(line.productId)} · ${escape(line.vehicleLabel || line.vehicleId)}</small></td><td>${line.quantity}</td><td>${money(line.unitPrice, document.currency)}</td><td>${money(line.lineTotal, document.currency)}</td></tr>`).join('')}</tbody></table><p class="total">${walkIn ? 'Original parts snapshot total' : 'Order total'}: ${money(walkIn ? document.subtotal : document.total, document.currency)}</p>`
    : `<p class="total">Test funds recorded: ${money(document.amount, document.currency)}</p><p>Transactions: ${document.transactionIds.map(escape).join(', ')}</p>`;
  const financial = walkIn ? walkInDetails(document) : '';
  const checkout = confirmation && document.checkout ? `<h2>${walkIn ? 'Customer contact' : 'Demo delivery details'}</h2><p>${escape(document.checkout.recipientName)}${walkIn ? '' : `<br>${escape(document.checkout.addressLine)}<br>${escape(document.checkout.city)}`}<br>${escape(document.checkout.phone)} · ${escape(document.checkout.email)}</p>` : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} — ${escape(orderId)}</title><style>body{font-family:Arial,sans-serif;color:#102c3d;max-width:880px;margin:40px auto;padding:0 24px;line-height:1.5}h1{font-size:30px}h2{font-size:18px;margin-top:28px}table{border-collapse:collapse;width:100%;margin-top:30px}th,td{text-align:left;padding:12px 8px;border-bottom:1px solid #c0d1df;vertical-align:top}small{display:block}dt{font-weight:700}dd{margin:0 0 12px}.total{font-size:20px;font-weight:700}@media print{body{margin:0;max-width:none}}</style></head><body><h1>DTH · ${escape(title)}</h1><p>TEST / SIMULATION ONLY. No real money was charged. This is not a tax invoice or evidence of physical shipment.</p><dl><dt>Order reference</dt><dd>${escape(orderId)}</dd><dt>Document</dt><dd>${escape(document.id)}</dd><dt>Issued by</dt><dd>DTH system</dd><dt>Issued at</dt><dd>${escape(date(document.issuedAt))}</dd><dt>Recorded status</dt><dd>${escape(walkIn ? paymentStateLabel(document.status) : document.status)}</dd></dl>${rows}${financial}${checkout}<p>${confirmation ? 'The system has received this order. This confirmation does not prove payment or Admin approval.' : document.status === 'reconciliation' ? 'The backend recorded test funds, but this transaction requires reconciliation. It does not authorize build release.' : 'The backend recorded the referenced test transaction. Deposit, final settlement, installation and digital build release are tracked separately.'}</p></body></html>`;
}
