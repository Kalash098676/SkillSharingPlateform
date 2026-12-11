import mongoose from 'mongoose';

const conversationSchema = new mongoose.Schema(
  {
    participants: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      validate: [(v) => v.length === 2, 'A conversation has exactly two participants'],
    },
    // Sorted "idA:idB" key guarantees one conversation per pair.
    pairKey: { type: String, required: true, unique: true },
    exchangeRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'ExchangeRequest' },
    lastMessage: { type: mongoose.Schema.Types.ObjectId, ref: 'Message' },
    lastMessageAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

conversationSchema.index({ participants: 1, lastMessageAt: -1 });

export const pairKeyOf = (a, b) => [String(a), String(b)].sort().join(':');

/**
 * Open (or re-link) the chat for a member pair. One timestamp is used for createdAt, updatedAt and
 * lastMessageAt, so a new conversation never reports activity before it existed.
 */
conversationSchema.statics.openForPair = function openForPair(pairKey, participants, exchangeId, { session } = {}) {
  const at = new Date();
  return this.findOneAndUpdate(
    { pairKey },
    { $set: { exchangeRequest: exchangeId, updatedAt: at }, $setOnInsert: { participants, pairKey, lastMessageAt: at, createdAt: at } },
    { upsert: true, returnDocument: 'after', timestamps: false, ...(session ? { session } : {}) }
  );
};

export default mongoose.model('Conversation', conversationSchema);
