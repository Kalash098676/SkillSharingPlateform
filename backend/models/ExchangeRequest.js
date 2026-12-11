import mongoose from 'mongoose';
import { EXCHANGE_STATUS } from './constants.js';

const exchangeSchema = new mongoose.Schema(
  {
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    receiver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    teachingSkill: { type: mongoose.Schema.Types.ObjectId, ref: 'Skill', required: true }, // sender teaches
    learningSkill: { type: mongoose.Schema.Types.ObjectId, ref: 'Skill', required: true }, // sender learns
    message: { type: String, maxlength: 500, default: '' },
    status: { type: String, enum: EXCHANGE_STATUS, default: 'pending' },
    completionConfirmedBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    respondedAt: Date,
    completedAt: Date,
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    // Latest status change (full trail lives in ExchangeStatusHistory)
    lastStatusUpdatedAt: Date,
    lastStatusUpdatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    statusChangeReason: { type: String, maxlength: 500, default: '' },
  },
  { timestamps: true }
);

exchangeSchema.index({ sender: 1, status: 1 });
exchangeSchema.index({ receiver: 1, status: 1 });
exchangeSchema.index({ createdAt: -1 });
exchangeSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model('ExchangeRequest', exchangeSchema);
