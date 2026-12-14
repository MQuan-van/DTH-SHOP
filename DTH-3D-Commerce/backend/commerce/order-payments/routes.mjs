import { InputError } from '../../../shared/domain.mjs';
const route = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export function installOrderPaymentRoutes(router, { service, authenticated, admin, writeLimit, orderView }) {
  router.get('/payment-capabilities', (req, res) => res.json({ data: { enabled: !!service?.depositConfig,
    provider: service ? 'dth-test' : null, environment: service ? 'test' : null, flow: service ? 'sandbox-v2' : null,
    configurationRequired: !!service && !service.depositConfig, ...(service && !service.depositConfig && { message: 'Shop information and an explicit deposit policy must be configured before this checkout.' }) } }));
  if (!service) return;
  const ownerPost = method => route(async (req, res) => {
    if (!req.body || Object.getPrototypeOf(req.body) !== Object.prototype || Object.keys(req.body).length) throw new InputError('This action does not accept payment claims or browser transaction facts.');
    const order = await service[method](req.auth.user._id, req.params.id);
    res.json({ data: orderView(order) });
  });
  router.post('/order-quote', authenticated, writeLimit, route(async (req, res) => {
    if (!req.body || Object.keys(req.body).some(key => key !== 'items') || !Object.hasOwn(req.body, 'items')) throw new InputError('Select the items for the authoritative installation quote.');
    res.json({ data: await service.quote(req.body.items) });
  }));
  router.post('/orders/:id/payment-request', authenticated, writeLimit, route(async (req, res) => {
    if (!req.body || Object.getPrototypeOf(req.body) !== Object.prototype || Object.keys(req.body).some(key => key !== 'purpose')) throw new InputError('Payment claims and browser transaction facts are not accepted.');
    const order = await service.paymentRequest(req.auth.user._id, req.params.id, req.body.purpose);
    res.json({ data: orderView(order) });
  }));
  router.post('/orders/:id/payment-recheck', authenticated, writeLimit, ownerPost('recheck'));
  router.get('/orders/:id/confirmation', authenticated, route(async (req, res) => res.json({ data: await service.confirmation(req.auth.user._id, req.params.id) })));
  router.get('/orders/:id/receipt', authenticated, route(async (req, res) => res.json({ data: await service.receipt(req.auth.user._id, req.params.id) })));
  router.get('/orders/:id/build', authenticated, route(async (req, res) => res.json({ data: await service.getOwnedReleasedBuild(req.auth.user._id, req.params.id) })));
  router.post('/orders/:id/notifications/retry', authenticated, writeLimit, route(async (req, res) => {
    if (!req.body || Object.keys(req.body).length) throw new InputError('Invalid notification retry.');
    await service.getOwnedOrder(req.auth.user._id, req.params.id);
    await service.retryNotifications(req.params.id);
    res.json({ data: orderView(await service.getOwnedOrder(req.auth.user._id, req.params.id)) });
  }));
  router.post('/orders/:id/quote-decision', authenticated, writeLimit, route(async (req, res) => {
    const order = await service.quoteDecision(req.auth.user._id, req.params.id, req.body);
    res.json({ data: orderView(order) });
  }));
  const guards = [authenticated, admin];
  for (const [path, method] of [['installation-action', 'installationAction'], ['quote-proposal', 'proposeQuote'], ['manual-payment', 'manualPayment'], ['refund', 'refund']]) {
    router.post(`/admin/studio/orders/:id/${path}`, ...guards, writeLimit, route(async (req, res) => {
      const order = await service[method](req.params.id, req.body, req.auth.user);
      await service.retryNotifications(order.id);
      res.json({ data: orderView(await service.getOrder(order.id)) });
    }));
  }
  router.get('/admin/studio/order-workflow', ...guards, route(async (req, res) => {
    const result = await service.queue(req.query.bucket || 'all', req.query.q || '');
    res.json({ data: result.orders.map(orderView), total: result.total, limit: 100, transactions: result.transactions });
  }));
  router.post('/admin/studio/orders/:id/build-action', ...guards, writeLimit, route(async (req, res) => {
    const order = await service.buildAction(req.params.id, req.body, req.auth.user);
    await service.retryNotifications(req.params.id);
    res.json({ data: orderView(await service.getOwnedOrder(order.userId, order.id)) });
  }));
  router.post('/admin/studio/orders/:id/order-approval', ...guards, writeLimit, route(async (req, res) => {
    const order = await service.orderApproval(req.params.id, req.body, req.auth.user);
    await service.retryNotifications(order.id);
    res.json({ data: orderView(await service.getOwnedOrder(order.userId, order.id)) });
  }));
  router.post('/admin/studio/orders/:id/payment-review', ...guards, writeLimit, route(async (req, res) => {
    const result = await service.reviewTransaction(req.params.id, req.body, req.auth.user);
    const order = await service.getOrder(req.params.id);
    res.json({ data: order ? orderView(order) : null, transaction: { transactionId: result.transactionId, reference: result.reference, outcome: result.outcome, reviews: result.reviews } });
  }));
}
