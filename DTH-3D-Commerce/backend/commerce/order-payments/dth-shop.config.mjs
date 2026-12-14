/** Public business details/policy explicitly supplied by the project owner, 2026-12-08.
 * This is not a payment credential or authorization to enable live payments. */
export const DTH_WALK_IN_COMMERCE_CONFIG = Object.freeze({
  shop: Object.freeze({
    name: 'DTH WORK SHOP',
    address: '1159 Phạm Văn Bạch, Gò Vấp',
    hours: '8h30–19h30',
    instructions: 'Mang xe và cung cấp mã đơn khi đến shop. Không cần đặt lịch. Việc nhận cọc không giữ khung giờ hoặc cam kết lắp ngay.',
    testOnly: false,
  }),
  deposit: Object.freeze({
    kind: 'basis-points', value: 5000, base: 'partsSubtotal', ruleId: 'dth-parts-50-percent-v1',
    disclosure: 'Đặt cọc 50% tổng tiền hàng. Công lắp được báo khi khách đến shop và chỉ cộng sau khi khách đồng ý.',
  }),
  // Zero is only the initial accepted labor charge, NOT a promise of free labor.
  // Staff must issue a quote and the customer must accept it at the shop.
  quote: Object.freeze({ labor: 0, laborMode: 'at-shop', fees: Object.freeze([]), discount: 0 }),
});
