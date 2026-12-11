import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema(
  {
    reviewer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reviewedUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    exchangeRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'ExchangeRequest', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    feedback: { type: String, maxlength: 1000, default: '' },
  },
  { timestamps: true }
);

reviewSchema.index({ reviewer: 1, exchangeRequest: 1 }, { unique: true });
reviewSchema.index({ reviewedUser: 1, createdAt: -1 });

export default mongoose.model('Review', reviewSchema);
