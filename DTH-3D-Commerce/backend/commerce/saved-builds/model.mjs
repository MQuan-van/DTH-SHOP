import mongoose from 'mongoose';
import { SAVED_BUILD_DESCRIPTION_MAX236, SAVED_BUILD_NAME_MAX236, isSavedBuildRequestKey236,
  validateSavedBuildConfiguration236 } from '../../../shared/saved-builds236.mjs';

const { Schema } = mongoose;
export const MAX_SAVED_BUILDS = 20;

// Only the latest acknowledged edit can replay. This is private bookkeeping,
// not configuration data or a new public response contract.
const updateReceiptSchema = new Schema({
  key: { type: String, required: true, validate: isSavedBuildRequestKey236 },
  requestHash: { type: String, required: true },
  fromRevision: { type: Number, required: true, min: 0, validate: Number.isSafeInteger },
  toRevision: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
}, { _id: false, strict: 'throw' });

const savedBuildSchema = new Schema({
  id: { type: String, required: true, unique: true, immutable: true },
  userId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  slot: { type: Number, required: true, min: 0, max: MAX_SAVED_BUILDS - 1, validate: Number.isSafeInteger, immutable: true },
  name: { type: String, required: true, maxlength: SAVED_BUILD_NAME_MAX236 },
  description: { type: String, default: '', maxlength: SAVED_BUILD_DESCRIPTION_MAX236 },
  configuration: { type: Schema.Types.Mixed, required: true, validate: {
    validator(value) { validateSavedBuildConfiguration236(value); return true; },
    message: 'Invalid saved build configuration.',
  } },
  revision: { type: Number, required: true, default: 0, min: 0, validate: Number.isSafeInteger },
  idempotencyKey: { type: String, required: true, immutable: true },
  requestHash: { type: String, required: true, immutable: true },
  lastUpdate: { type: updateReceiptSchema, default: undefined },
  pendingUntil: Date,
}, {
  timestamps: true,
  collection: 'store_saved_builds',
  autoCreate: false,
  autoIndex: false,
  strict: 'throw',
});

savedBuildSchema.index({ userId: 1, slot: 1 }, { unique: true });
savedBuildSchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true });
savedBuildSchema.index({ userId: 1, updatedAt: -1, _id: -1 });
savedBuildSchema.index({ pendingUntil: 1 }, { expireAfterSeconds: 0 });

export const SavedBuild = mongoose.model('StoreSavedBuild', savedBuildSchema);
