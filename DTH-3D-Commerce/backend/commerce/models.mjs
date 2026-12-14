import { NVX_IDS } from '../../shared/nvx.mjs';
import mongoose from 'mongoose';
const { Schema } = mongoose;
const Product = 
  mongoose.model('StoreProduct', new Schema({
  id: { type: String, required: true, unique: true }, 
  slug: { type: String, required: true }, 
  name: { type: String, required: true },
  category: { type: String, required: true }, 
  description: { type: String, required: true },
  price: { type: Number, required: true }, 
  currency: { type: String, default: 'VND' },
  description: String, 
  finish: String, 
  accent: String, 
  modelUrl: String, 
  imageUrl: String, 
  // Only the verified Admin AI Asset handoff can write this private provenance.
  aiAssetSource: { type: Schema.Types.Mixed, select: false, default: undefined },
  vehicleIds: [String],
  // DTH21.2: written only by the authenticated 3D setup endpoint.
  presentation3d: { type: Schema.Types.Mixed, default: undefined },
  specs: Schema.Types.Mixed, 
  assetLicense: String, 
  featured: Boolean, variantGroup: String, 
  availabilityStatus: String, 
  buildReleasePolicy: { type: String, enum: ['automatic', 'admin-review'], default: 'admin-review' },
  stockQty: Number, leadTimeDays: Number, 
  active: { type: Boolean, default: true }, 
  demoOnly: { type: Boolean, default: true },
}, { timestamps: true, collection: 'store_products' }));
const Vehicle = 
  mongoose.model('StoreVehicle', new Schema({
  id: { type: String, required: true, unique: true }, 
  make: String, 
  model: String, 
  year: Number, 
  demoOnly: { type: Boolean, default: true },
}, { collection: 'store_vehicles' }));
const User = 
  mongoose.model('StoreUser', new Schema({
  savedVehicleId: { type: String, default: '' },
  garageVehicleIds: { type: [{ type: String, enum: NVX_IDS }], 
  default: undefined,
    validate: { validator: ids => ids === undefined || (ids.length <= 3 && new Set(ids).size === ids.length), message: 'Choose up to three distinct NVX versions.' } },
  garageRevision: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  email: { type: String, required: true, unique: true }, 
  displayName: { type: String, default: '', maxlength: 80 },
  phone: { type: String, default: '', validate: value => value === '' || /^\+?\d{7,15}$/.test(value) },
  profileRevision: { type: Number, default: 0, min: 0, validate: Number.isSafeInteger },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['customer', 'admin'], 
    default: 'customer' }, 
    disabled: { type: Boolean, default: false },
}, { timestamps: true, collection: 'store_users' }));
const Session = 
  mongoose.model('StoreSession', new Schema({
  tokenHash: { type: String, required: true, unique: true }, 
  userId: { type: Schema.Types.ObjectId, 
    required: true },
  csrf: { type: String, required: true }, 
  expiresAt: { type: Date, required: true, expires: 0 },
}, { collection: 'store_sessions' }));
const orderSchema = new Schema({
  id: { type: String, required: true, unique: true }, 
  userId: { type: Schema.Types.ObjectId, required: true },
  idempotencyKey: { type: String, required: true }, 
  requestHash: { type: String, required: true },
  lines: [{ productId: String, vehicleId: String, name: String, vehicleLabel: String, quantity: Number, unitPrice: Number, lineTotal: Number, _id: false }],
  subtotal: Number, 
  delivery: Number, 
  total: Number, 
  currency: String, 
  paymentStatus: String,
  // Opt-in versioned test settlement. Legacy simulated/COD orders stay unchanged.
  commerce: { type: Schema.Types.Mixed, default: undefined },
  quotedAt: Date, 
  quoteFingerprint: String,
  checkout: { recipientName: String, phone: String, email: String, addressLine: String, city: String, note: String,
    fulfillment: String, paymentMethod: String, demoOnly: Boolean, _id: false },
  status: { type: String, default: 'demo-confirmed' }, demoOnly: { type: Boolean, default: true },
}, { timestamps: true, collection: 'store_orders' });
orderSchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true });
orderSchema.index({ userId: 1, createdAt: -1, _id: -1 });
const Order = mongoose.model('StoreOrder', orderSchema);
export { Product, Vehicle, User, Session, Order };
export { SavedBuild } from './saved-builds/model.mjs';
