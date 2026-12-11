import mongoose from 'mongoose';
import { REPORT_REASONS } from './constants.js';

const reportSchema = new mongoose.Schema(
  {
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reportedUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, enum: REPORT_REASONS, required: true },
    description: { type: String, maxlength: 1000, default: '' },
    status: { type: String, enum: ['pending', 'investigating', 'resolved', 'dismissed'], default: 'pending' },
    adminNote: { type: String, maxlength: 1000, default: '' },
    actionTaken: { type: String, enum: ['none', 'warning', 'suspended'], default: 'none' },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    resolvedAt: Date,
  },
  { timestamps: true }
);

reportSchema.index({ status: 1, createdAt: -1 });
reportSchema.index({ reportedUser: 1 });

export default mongoose.model('Report', reportSchema);
