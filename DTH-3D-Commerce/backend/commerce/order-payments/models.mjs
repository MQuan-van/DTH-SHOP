import mongoose from 'mongoose';
const { Schema } = mongoose;

const transaction = new Schema({
  provider: { type: String, required: true }, environment: { type: String, required: true },
  transactionId: { type: String, required: true }, payloadHash: { type: String, required: true },
  reference: { type: String, required: true }, amount: { type: Number, required: true },
  currency: { type: String, required: true }, recipient: { type: String, required: true },
  receivedAt: { type: Date, required: true }, verifiedAt: { type: Date, required: true },
  outcome: { type: String, required: true }, reason: String, orderId: String, appliedAt: Date,
  kind: { type: String, enum: ['collection', 'refund'], default: 'collection' }, method: String,
  evidenceReference: String, executionReference: String, actor: Schema.Types.Mixed,
  reviews: [{ actorId: String, actorEmail: String, at: Date, note: String, resolution: String, _id: false }],
}, { timestamps: true, collection: 'store_test_payment_transactions', autoCreate: false, autoIndex: false });
transaction.index({ provider: 1, environment: 1, transactionId: 1 }, { unique: true });
transaction.index({ reference: 1, receivedAt: 1 });
transaction.index({ outcome: 1, createdAt: -1 });

// Durable simulated provider truth is separate from the application's webhook ledger.
// Only an in-process local test operator writes it; customers cannot create transfers.
const transfer = new Schema({
  transactionId: { type: String, required: true, unique: true },
  payload: { type: Schema.Types.Mixed, required: true }, payloadHash: { type: String, required: true },
}, { timestamps: true, collection: 'store_test_provider_transfers', autoCreate: false, autoIndex: false });
transfer.index({ 'payload.reference': 1 });

export const PaymentTransaction = mongoose.models.StoreTestPaymentTransaction || mongoose.model('StoreTestPaymentTransaction', transaction);
export const SandboxTransfer = mongoose.models.StoreTestProviderTransfer || mongoose.model('StoreTestProviderTransfer', transfer);
export const paymentModels = [PaymentTransaction, SandboxTransfer];
