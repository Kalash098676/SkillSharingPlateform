import mongoose from 'mongoose';

// Ledger of every point award. The unique (user, refKey) index makes awards idempotent,
// so the same completed session/exchange can never reward points twice.
const pointTransactionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    points: { type: Number, required: true },
    reason: {
      type: String,
      enum: ['session_learned', 'session_taught', 'exchange_completed', 'streak_bonus', 'admin_adjustment'],
      required: true,
    },
    refKey: { type: String, required: true },
  },
  { timestamps: true }
);

pointTransactionSchema.index({ user: 1, refKey: 1 }, { unique: true });
pointTransactionSchema.index({ createdAt: -1 });

export default mongoose.model('PointTransaction', pointTransactionSchema);
