// DTH21.2 product presentation integration
import { installProductPresentation21 } from './presentation21/routes.mjs';
import { installGarage } from './garage/routes.mjs';
import { installSavedBuilds } from './saved-builds/routes.mjs';
import { installProfile } from './profile/routes.mjs';
import { publicGarageUser } from '../../shared/garage.mjs';
import { nvxVehicleQuery } from '../../shared/nvx.mjs';
import express from 'express';
import { vehiclePreference, orderQuery, literalSearch } from '../../shared/account.mjs';
import cors from 'cors';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { InputError, normalizeItems, validateProduct, validateRegistration } from '../../shared/domain.mjs';
import { quoteCart } from '../../shared/cartQuote.mjs';
import { normalizeCheckoutDetails } from '../../shared/checkout.mjs';
import { Product, Vehicle, User, Session, Order, SavedBuild } from './models.mjs';
import { cookieToken, digest, hashPassword, randomToken, rateLimiter, verifyPassword } from './security.mjs';
import { installSupport, isChatMessageRequest } from './support/routes.mjs';
import { supportModels, purgeCustomerSupport } from './support/models.mjs';
import { installAdmin, protectAiProductEdit } from './admin/routes.mjs';
import { installAiAssets } from './ai-assets/aiAssets.routes.mjs';
import { installAiProductFiles } from './ai-assets/aiProducts.export.mjs';
import { installExperience } from './experience/routes.mjs';
import { installCart } from './cart/routes.mjs';
import { commerceView, createOrderPaymentService, normalizePaymentSelection, paymentFeatureEnabled } from './order-payments/service.mjs';
import { installOrderPaymentRoutes } from './order-payments/routes.mjs';
import { captureOrderBuildSnapshot, installOrderBuildAssets } from './order-build-snapshot.mjs';
const asyncRoute = handler => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
const userView = publicGarageUser;
const orderView = order => ({ id: order.id, lines: order.lines, total: order.total, subtotal: order.subtotal, delivery: order.delivery, currency: order.currency, paymentStatus: order.paymentStatus, status: order.status, demoOnly: order.demoOnly === true, createdAt: order.createdAt, updatedAt: order.updatedAt, quotedAt: order.quotedAt, quoteFingerprint: order.quoteFingerprint, checkout: order.checkout || null, ...(order.commerce && { commerce: commerceView(order) }) });
export async function makeApp() {
  await Promise.all(supportModels.map(model => model.init()));
  const app = express();
  const production = process.env.NODE_ENV === 'production';
  const configuredOrigins = process.env.SHOP_ORIGINS || '';
  if (production && !configuredOrigins) throw new Error('Production requires explicit SHOP_ORIGINS.');
  const origins = new Set((configuredOrigins || 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173,http://localhost:5000,http://127.0.0.1:5000').split(',').map(x => x.trim()).filter(Boolean));
  if (production && process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((req, res, next) => { res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('X-Frame-Options', 'DENY'); res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin'); next(); });
  app.use(cors({ origin: (origin, cb) => cb(null, !origin || origins.has(origin)), credentials: true, methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'], allowedHeaders: ['Content-Type', 'X-CSRF-Token'] }));
  app.use('/api/shop', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      if (!origins.has(req.headers.origin)) return res.status(403).json({ message: 'Untrusted or missing Origin header.' });
      if (!req.is('application/json')) return res.status(415).json({ message: 'State changes require application/json.' });
    }
    next();
  });
  const smallJson = express.json({ limit: '32kb' });
  // Provider authentication uses the exact raw bytes, outside browser Origin/CSRF
  // handling. This endpoint exists only for the explicitly enabled TEST adapter.
  app.post('/api/payments/test/webhook', express.raw({ type: 'application/json', limit: '32kb' }), asyncRoute(async (req, res) => {
    const service = app.locals.orderPaymentService;
    if (!service) throw new InputError('Test payment adapter is unavailable.', 404);
    const result = await service.webhook(req.body, req.headers['x-dth-timestamp'], req.headers['x-dth-signature']);
    res.json({ success: true, ...result });
  }));
  // Larger image bodies are parsed only by the authenticated, rate-limited chat route.
  app.use((req, res, next) => isChatMessageRequest(req) ? next() : smallJson(req, res, next));
  const router = express.Router();
  const cookieOptions = { httpOnly: true, secure: production, sameSite: 'lax', path: '/', maxAge: 7 * 24 * 60 * 60 * 1000 };
  const dummyHash = await hashPassword(randomToken());
  async function sessionFor(req) {
    const token = cookieToken(req.headers.cookie);
    if (!token) return null;
    const session = await Session.findOne({ tokenHash: digest(token), expiresAt: { $gt: new Date() } });
    if (!session) return null;
    const user = await User.findOne({ _id: session.userId, disabled: false });
    return user ? { user, session } : null;
  }
  async function createSession(req, res, user) {
    const old = cookieToken(req.headers.cookie);
    if (old) await Session.deleteOne({ tokenHash: digest(old) });
    const token = randomToken(), csrf = randomToken();
    await Session.create({ tokenHash: digest(token), csrf, userId: user._id, expiresAt: new Date(Date.now() + cookieOptions.maxAge) });
    res.cookie('dth_commerce_session', token, cookieOptions);
    return { user: userView(user), csrf };
  }
  const authenticated = asyncRoute(async (req, res, next) => {
    const result = await sessionFor(req);
    if (!result) return res.status(401).json({ message: 'Please sign in again.' });
    req.auth = result;
    if (!['GET', 'HEAD'].includes(req.method) && req.headers['x-csrf-token'] !== result.session.csrf) return res.status(403).json({ message: 'Invalid CSRF token. Refresh the page and try again.' });
    next();
  });
  const admin = (req, res, next) => req.auth.user.role === 'admin' ? next() : res.status(403).json({ message: 'Administrator access required.' });
  const authLimit = rateLimiter({ max: 12, windowMs: 15 * 60 * 1000, prefix: 'auth' });
  const writeLimit = rateLimiter({ max: 40, windowMs: 60 * 1000, prefix: 'write' });
  const supportHub = installSupport(router, { authenticated, admin, sessionFor, origins });
  app.locals.supportHub = supportHub;
  app.locals.aiAssetService = installAiAssets(router, { authenticated, admin, writeLimit, Product });
  const orderPaymentService = paymentFeatureEnabled() ? createOrderPaymentService({ Order, Product, Vehicle, User,
    snapshot: captureOrderBuildSnapshot, aiAssetService: app.locals.aiAssetService, supportHub }) : null;
  if (orderPaymentService) { await orderPaymentService.ready(); app.locals.orderPaymentService = orderPaymentService; }
  installOrderPaymentRoutes(router, { service: orderPaymentService, authenticated, admin, writeLimit, orderView });
  if (orderPaymentService) installOrderBuildAssets(app, { authenticated, service: orderPaymentService, aiAssetService: app.locals.aiAssetService });
  installAdmin(router, { authenticated, admin, writeLimit, aiAssetService: app.locals.aiAssetService });
  installProductPresentation21(router, { Product, authenticated, admin, writeLimit });
  installExperience(router, { authenticated, admin, writeLimit });
  installCart(router, { Product, Vehicle, vehicleQuery: nvxVehicleQuery });
  installGarage(router, { User, Vehicle, authenticated, writeLimit });
  installSavedBuilds(router, { SavedBuild, User, Product, Vehicle, authenticated, writeLimit });
  installProfile(router, { User, authenticated, writeLimit });
  router.get('/health', (req, res) => res.json({ success: true, demoOnly: true, paymentMode: 'simulation' }));
  router.get('/products', asyncRoute(async (req, res) => res.json({ data: await Product.find({ active: true }).select('-_id -__v').sort({ name: 1 }).lean() })));
  router.get('/vehicles', asyncRoute(async (req, res) => res.json({ data: await Vehicle.find(nvxVehicleQuery()).select('-_id -__v -year').sort({ make: 1, model: 1 }).lean() })));
  router.get('/auth/me', asyncRoute(async (req, res) => { const result = await sessionFor(req); res.json(result ? { user: userView(result.user), csrf: result.session.csrf } : { user: null, csrf: '' }); }));
  router.post('/auth/register', authLimit, asyncRoute(async (req, res) => {
    const { email, password } = validateRegistration(req.body);
    if (await User.exists({ email })) throw new InputError('Account cannot be created with these details.', 409);
    const user = await User.create({ email, passwordHash: await hashPassword(password), role: 'customer', disabled: false });
    res.status(201).json(await createSession(req, res, user));
  }));
  router.post('/auth/login', authLimit, asyncRoute(async (req, res) => {
    const { email, password } = validateRegistration(req.body);
    const user = await User.findOne({ email, disabled: false });
    const valid = await verifyPassword(password, user?.passwordHash || dummyHash);
    if (!user || !valid) throw new InputError('Email or password is incorrect.', 401);
    res.json(await createSession(req, res, user));
  }));
  router.post('/auth/logout', authenticated, asyncRoute(async (req, res) => {
    await Session.deleteOne({ _id: req.auth.session._id });
    supportHub.disconnectSession(req.auth.session._id);
    const { maxAge, ...clearOptions } = cookieOptions;
    res.clearCookie('dth_commerce_session', clearOptions).json({ success: true });
  }));
  router.delete('/auth/account', authenticated, authLimit, asyncRoute(async (req, res) => {
    if (!(await verifyPassword(req.body?.password, req.auth.user.passwordHash))) throw new InputError('Password is incorrect.', 401);
    await User.updateOne({ _id: req.auth.user._id }, { $set: { disabled: true } });
    supportHub.disconnectUser(req.auth.user._id);
    await purgeCustomerSupport(req.auth.user._id);
    await Session.deleteMany({ userId: req.auth.user._id });
    await Order.deleteMany({ userId: req.auth.user._id });
    await SavedBuild.deleteMany({ userId: req.auth.user._id });
    await User.deleteOne({ _id: req.auth.user._id });
    const { maxAge, ...clearOptions } = cookieOptions;
    res.clearCookie('dth_commerce_session', clearOptions).json({ success: true });
  }));
  router.get('/orders/:id', authenticated, asyncRoute(async (req, res) => {
    if (!/^[A-Z0-9-]{5,80}$/.test(req.params.id)) throw new InputError('Order not found.', 404);
    const order = await Order.findOne({ id: req.params.id, userId: req.auth.user._id }).lean();
    if (!order) throw new InputError('Order not found.', 404);
    res.json({ data: orderView(order) });
  }));
  // Step16: /account/vehicle is registered by installGarage (one atomic garage writer).
  router.get('/account/orders', authenticated, asyncRoute(async (req, res) => {
    const { page, pageSize, search } = orderQuery(req.query);
    const query = { userId: req.auth.user._id };
    if (search) query.$or = [{ id: { $regex: literalSearch(search), $options: 'i' } }, { 'lines.name': { $regex: literalSearch(search), $options: 'i' } }];
    const [total, orders] = await Promise.all([Order.countDocuments(query), Order.find(query).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean()]);
    res.json({ data: orders.map(orderView), total, page, pageSize });
  }));
  router.get('/account/orders/:id', authenticated, asyncRoute(async (req, res) => {
    if (!/^[A-Z0-9-]{5,80}$/.test(req.params.id)) throw new InputError('Order not found.', 404);
    const order = await Order.findOne({ id: req.params.id, userId: req.auth.user._id }).lean();
    if (!order) throw new InputError('Order not found.', 404);
    res.json({ data: orderView(order) });
  }));
  router.get('/orders', authenticated, asyncRoute(async (req, res) => { const orders = await Order.find({ userId: req.auth.user._id }).sort({ createdAt: -1 }).limit(100).lean(); res.json({ data: orders.map(orderView) }); }));
  router.post('/orders', authenticated, writeLimit, asyncRoute(async (req, res) => {
    if (req.body?.demoAcknowledged !== true) throw new InputError('Confirm the simulated nature of this order.');
    const idempotencyKey = req.body?.idempotencyKey;
    if (typeof idempotencyKey !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(idempotencyKey)) throw new InputError('Invalid idempotency key.');
    const items = normalizeItems(req.body.items);
    const checkout = req.body.checkout === undefined ? null : normalizeCheckoutDetails(req.body.checkout);
    const paymentSelection = normalizePaymentSelection(req.body);
    if (paymentSelection && !orderPaymentService) throw new InputError('The test-payment adapter must be explicitly enabled on the backend.', 503);
    if (paymentSelection?.paymentFlow === 'sandbox-v2' && checkout?.fulfillment !== 'walk-in-installation' || checkout?.fulfillment === 'walk-in-installation' && paymentSelection?.paymentFlow !== 'sandbox-v2') throw new InputError('Walk-in deposit checkout requires the versioned deposit workflow.');
    const requestHash = digest(JSON.stringify(paymentSelection ? { items, checkout, ...paymentSelection } : checkout ? { items, checkout } : items));
    const query = { userId: req.auth.user._id, idempotencyKey };
    const previous = await Order.findOne(query).lean();
    if (previous) {
      if (previous.requestHash !== requestHash) throw new InputError('This order key has already been used for a different bag.', 409);
      return res.json({ data: orderView(previous) });
    }
    const [products, vehicles] = await Promise.all([
      Product.find({ id: { $in: [...new Set(items.map(i => i.productId))] } }).lean(),
      Vehicle.find(nvxVehicleQuery(items.map(i => i.vehicleId))).select('id make model -_id').lean(),
    ]);
    const checked = quoteCart(items, products, vehicles, { source: 'api' });
    if (!checked.valid) throw new InputError(checked.lines.find(line => line.status !== 'compatible').issue, 409);
    const quote = {
      lines: checked.lines.map(({ status, issue, ...line }) => line),
      subtotal: checked.subtotal,
      total: checked.total,
      currency: checked.currency,
      delivery: checked.delivery,
      paymentStatus: checked.paymentStatus,
      quotedAt: checked.quotedAt,
      quoteFingerprint: checked.fingerprint,
    };
    if (!Number.isSafeInteger(req.body.expectedTotal) || req.body.expectedTotal < 0) throw new InputError('Review the current total before confirming this demo order.');
    if (req.body.expectedTotal !== quote.total) throw new InputError('The catalog price changed. Refresh your bag and review the total again.', 409);
    // Older clients can still submit expectedTotal alone. A reviewed quote also
    // binds each line's price, name and vehicle, even if aggregate totals match.
    if (req.body.expectedQuoteFingerprint !== undefined) {
      if (typeof req.body.expectedQuoteFingerprint !== 'string') throw new InputError('Invalid reviewed quote. Review your bag again.');
      if (req.body.expectedQuoteFingerprint !== checked.fingerprint) throw new InputError('The reviewed parts or prices changed. Check your bag and review the latest quote again.', 409);
    }
    try {
      const id = `DTH-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${randomUUID().slice(0, 8).toUpperCase()}`;
      const commerce = paymentSelection ? await orderPaymentService.prepare({ id, items, products, vehicles, userId: req.auth.user._id, ...paymentSelection }) : undefined;
      const record = { ...quote, ...query, requestHash, checkout, id, demoOnly: true, status: 'demo-confirmed', ...(commerce && { commerce, paymentStatus: 'test-pending', ...(commerce.schemaVersion === 2 && { total: commerce.quote.accepted.total }) }) };
      const order = commerce ? (await Order.create([record], { writeConcern: { w: 'majority', j: true } }))[0] : await Order.create(record);
      res.status(201).json({ data: orderView(order) });
    } catch (error) {
      if (error.code !== 11000) throw error;
      const concurrent = await Order.findOne(query).lean();
      if (!concurrent || concurrent.requestHash !== requestHash) throw new InputError('Order conflict. Refresh and try again.', 409);
      res.json({ data: orderView(concurrent) });
    }
  }));
  // Retained for backwards compatibility with the legacy JSON editor.
  router.get('/admin/products', authenticated, admin, asyncRoute(async (req, res) => res.json({ data: await Product.find().select('-_id -__v').sort({ name: 1 }).lean() })));
  router.put('/admin/products/:id', authenticated, admin, writeLimit, asyncRoute(async (req, res) => {
    const vehicles = await Vehicle.find(nvxVehicleQuery()).lean();
    const record = validateProduct(req.body, vehicles);
    if (record.id !== req.params.id) throw new InputError('Path and product ID must match.');
    const previous = await Product.findOne({ id: record.id }).select('+aiAssetSource').lean();
    protectAiProductEdit(req.body, record, previous);
    const query = previous ? { id: record.id, updatedAt: previous.updatedAt } : { id: record.id, aiAssetSource: { $exists: false } };
    const result = await Product.findOneAndUpdate(query, { $set: record }, { upsert: !previous, new: true, runValidators: true }).select('-_id -__v').lean();
    if (!result) throw new InputError('This product changed elsewhere. Reload it before saving.', 409);
    res.json({ data: result });
  }));
  app.use('/api/shop', router);
  app.use('/api', (req, res) => res.status(404).json({ message: 'API route not found.' }));
  const dist = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));
  const index = join(dist, 'index.html');
  if (existsSync(index)) {
    app.use(express.static(dist, {
      index: false,
      redirect: false,
      setHeaders(res, file) {
        if (extname(file).toLowerCase() === '.glb') res.type('model/gltf-binary');
      },
    }));
    installAiProductFiles(app, fileURLToPath(new URL('../../frontend/public/', import.meta.url)));
    app.get('*', (req, res) => {
      let pathname;
      try { pathname = decodeURIComponent(req.path); }
      catch { return res.status(400).type('text/plain').send('Invalid request path.'); }
      const assetPath = /^\/(?:assets|models|previews|decoders|branding|discovery174)(?:\/|$)|^\/story\/.+/i;
      if (assetPath.test(pathname) || extname(pathname) || pathname.includes('\\') || !req.accepts('html')) {
        return res.status(404).type('text/plain').send('Asset not found.');
      }
      return res.set('Cache-Control', 'no-cache').sendFile(index);
    });
  } else app.get('/', (req, res) => res.json({ message: 'DTH demo API. Open the Vite frontend on port 5173.' }));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof InputError) return res.status(error.status).json({ message: error.message });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ message: 'Malformed JSON.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ message: 'Request is too large.' });
    if (error.code === 11000) return res.status(409).json({ message: 'A record with these details already exists.' });
    console.error('Store API error:', error.name);
    res.status(500).json({ message: 'Server error. Please try again later.' });
  });
  return app;
}
