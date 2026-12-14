/** Accept a versioned backend quote; no customer-authored totals or deposit rule. */
export function verifyOrderQuote(value, partsQuote) {
  const integer = number => Number.isSafeInteger(number) && number >= 0 && number <= 20_000_000_000;
  const text = string => typeof string === 'string' && string.trim() && string.length <= 1000;
  if (value?.schemaVersion !== 2 || value.currency !== 'VND' || !/^[a-f0-9]{64}$/.test(value.quoteHash || '') ||
      value.partsFingerprint !== partsQuote?.fingerprint || value.partsSubtotal !== partsQuote.total ||
      !integer(value.partsSubtotal) || !integer(value.labor) || !integer(value.discount) || !integer(value.total) || value.total < 1 ||
      !['at-shop', 'fixed'].includes(value.laborMode) || typeof value.laborFinalized !== 'boolean' ||
      !integer(value.depositAmount) || value.depositAmount < 1 || value.depositAmount > value.total ||
      !Array.isArray(value.fees) || value.fees.length > 20 || value.fees.some(fee => !text(fee.label) || !integer(fee.amount)) ||
      value.total !== value.partsSubtotal + value.labor + value.fees.reduce((sum, fee) => sum + fee.amount, 0) - value.discount ||
      !text(value.shop?.name) || !text(value.shop.address) || !text(value.shop.hours) ||
      !['fixed', 'basis-points'].includes(value.depositRule?.kind) || !integer(value.depositRule.value) || !text(value.depositRule.ruleId) || !text(value.depositRule.disclosure)) {
    throw new Error('The installation quote could not be verified. Your bag has been kept.');
  }
  if (value.depositRule.base !== undefined && !['partsSubtotal', 'acceptedTotal'].includes(value.depositRule.base)) throw new Error('The deposit basis is invalid.');
  const basis = value.depositRule.base === 'partsSubtotal' ? value.partsSubtotal : value.total;
  const expectedDeposit = value.depositRule.kind === 'fixed' ? Math.min(value.depositRule.value, basis)
    : Number((BigInt(basis) * BigInt(value.depositRule.value) + 9999n) / 10000n);
  if (expectedDeposit !== value.depositAmount || value.depositRule.kind === 'basis-points' && value.depositRule.value > 10000) throw new Error('The deposit rule does not match the quoted amount.');
  return value;
}
