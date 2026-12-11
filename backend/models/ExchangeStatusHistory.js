import mongoose from 'mongoose';
import { EXCHANGE_STATUS } from './constants.js';

// Append-only audit trail of exchange status changes. Records are never updated or deleted.
const exchangeStatusHistorySchema = new mongoose.Schema({
  exchangeId: { type: mongoose.Schema.Types.ObjectId, ref: 'ExchangeRequest', required: true },
  previousStatus: { type: String, enum: EXCHANGE_STATUS, required: true },
  newStatus: { type: String, enum: EXCHANGE_STATUS, required: true },
  changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  changedByRole: { type: String, enum: ['admin', 'user'], required: true },
  reason: { type: String, maxlength: 500, default: '' },
  // Snapshot of data cleared by the change (e.g. completedAt when an exchange is reopened).
  metadata: {
    previousCompletedAt: Date,
    previousCompletionConfirmedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  changedAt: { type: Date, default: Date.now },
});

exchangeStatusHistorySchema.index({ exchangeId: 1, changedAt: 1 });

const immutable = () => {
  throw new Error('Exchange status history is append-only');
};
for (const op of ['updateOne', 'updateMany', 'findOneAndUpdate', 'deleteOne', 'deleteMany', 'findOneAndDelete', 'replaceOne']) {
  exchangeStatusHistorySchema.pre(op, immutable);
}

export default mongoose.model('ExchangeStatusHistory', exchangeStatusHistorySchema);
