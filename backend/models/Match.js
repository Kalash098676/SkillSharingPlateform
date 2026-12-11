import mongoose from 'mongoose';
import { MATCH_STATUS, MATCH_RESPONSE } from './constants.js';

const { ObjectId } = mongoose.Schema.Types;

const responseSchema = new mongoose.Schema(
  {
    status: { type: String, enum: MATCH_RESPONSE, default: 'pending' },
    respondedAt: Date,
    reason: { type: String, maxlength: 500, default: '' },
  },
  { _id: false }
);

// Append-only audit entry. Written with $push only; never edited.
const historySchema = new mongoose.Schema(
  {
    previousStatus: { type: String, enum: [...MATCH_STATUS, null], default: null },
    newStatus: { type: String, enum: MATCH_STATUS, required: true },
    changedBy: { type: ObjectId, ref: 'User' }, // empty for system events (e.g. expiry)
    changedByRole: { type: String, enum: ['user', 'admin', 'system'], required: true },
    reason: { type: String, maxlength: 500, default: '' },
    override: { type: Boolean, default: false }, // admin confirmed without both acceptances
    metadata: { type: mongoose.Schema.Types.Mixed },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

/**
 * A recommended pairing between two members and its two-sided confirmation lifecycle:
 * pending → awaiting_confirmation → confirmed → active → completed, or rejected / cancelled / expired.
 * Each member's response is stored separately; the match is only "confirmed" once both accepted
 * (or an admin override is explicitly recorded).
 */
const matchSchema = new mongoose.Schema(
  {
    user1: { type: ObjectId, ref: 'User', required: true }, // member the match was generated for
    user2: { type: ObjectId, ref: 'User', required: true },
    pairKey: { type: String, required: true }, // sorted "idA:idB"
    // Set only while the match is open, so a pair can never have two open matches (unique sparse index).
    openPairKey: { type: String },

    compatibilityScore: { type: Number, min: 0, max: 100, required: true },
    breakdown: { type: mongoose.Schema.Types.Mixed, default: {} },
    reasons: [String],
    algorithm: { type: String, default: 'rule-based-v2' },
    matchedSkills: {
      user1Teaches: [{ type: ObjectId, ref: 'Skill' }], // user1 can teach user2
      user2Teaches: [{ type: ObjectId, ref: 'Skill' }], // user2 can teach user1
    },

    user1Response: { type: responseSchema, default: () => ({}) },
    user2Response: { type: responseSchema, default: () => ({}) },

    status: { type: String, enum: MATCH_STATUS, default: 'pending' },
    confirmedAt: Date,
    confirmedVia: { type: String, enum: ['mutual', 'exchange_request', 'admin_override'] },
    adminOverride: {
      by: { type: ObjectId, ref: 'User' },
      reason: String,
      at: Date,
    },
    expiresAt: Date,

    exchangeRequest: { type: ObjectId, ref: 'ExchangeRequest' },
    session: {
      status: { type: String, enum: ['not_started', 'scheduled', 'in_progress', 'completed'], default: 'not_started' },
      scheduledAt: Date,
      startedAt: Date,
      completedAt: Date,
    },

    rejectionReason: { type: String, maxlength: 500, default: '' },
    rejectedBy: { type: ObjectId, ref: 'User' },
    cancellationReason: { type: String, maxlength: 500, default: '' },
    cancelledBy: { type: ObjectId, ref: 'User' },
    cancellationRequest: {
      by: { type: ObjectId, ref: 'User' },
      reason: String,
      at: Date,
    },

    statusHistory: [historySchema],
    lastStatusUpdatedAt: Date,
  },
  { timestamps: true }
);

matchSchema.index({ openPairKey: 1 }, { unique: true, sparse: true });
matchSchema.index({ pairKey: 1, createdAt: -1 });
matchSchema.index({ user1: 1, status: 1, compatibilityScore: -1 });
matchSchema.index({ user2: 1, status: 1, compatibilityScore: -1 });
matchSchema.index({ status: 1, createdAt: -1 });
matchSchema.index({ status: 1, expiresAt: 1 });
matchSchema.index({ exchangeRequest: 1 });

export default mongoose.model('Match', matchSchema);
