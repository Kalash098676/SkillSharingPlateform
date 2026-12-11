import mongoose from 'mongoose';
import { Review, ExchangeRequest, User } from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, paginated, isValidId, sameId } from '../utils/helpers.js';
import { notify } from '../services/notificationService.js';

export async function recalcRating(userId) {
  const [agg] = await Review.aggregate([
    { $match: { reviewedUser: new mongoose.Types.ObjectId(String(userId)) } },
    { $group: { _id: null, avg: { $avg: '$rating' }, n: { $sum: 1 } } },
  ]);
  await User.updateOne({ _id: userId }, { averageRating: agg ? Math.round(agg.avg * 10) / 10 : 0, ratingCount: agg?.n || 0 });
}

// POST /api/reviews { exchangeId, rating, feedback }
export const createReview = asyncHandler(async (req, res) => {
  const { exchangeId, rating, feedback = '' } = req.body;
  if (!isValidId(exchangeId)) throw ApiError.badRequest('Invalid exchange');
  const ex = await ExchangeRequest.findById(exchangeId);
  if (!ex) throw ApiError.notFound('Exchange not found');
  const isSender = sameId(ex.sender, req.user._id);
  if (!isSender && !sameId(ex.receiver, req.user._id)) throw ApiError.forbidden('Only participants of this exchange can review it');
  if (ex.status !== 'completed') throw ApiError.badRequest('You can review only after the exchange is completed');

  const reviewedUser = isSender ? ex.receiver : ex.sender;
  if (await Review.exists({ reviewer: req.user._id, exchangeRequest: ex._id })) throw ApiError.conflict('You already reviewed this exchange');

  const review = await Review.create({ reviewer: req.user._id, reviewedUser, exchangeRequest: ex._id, rating, feedback });
  await recalcRating(reviewedUser);
  await notify(reviewedUser, {
    type: 'review',
    title: `${req.user.name} left you a ${rating}★ review`,
    message: feedback.slice(0, 140),
    link: `/users/${reviewedUser}`,
  });
  res.status(201).json({ success: true, review });
});

// GET /api/reviews/user/:id
export const getUserReviews = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw ApiError.notFound('User not found');
  const { page, limit, skip } = getPagination(req.query, 10);
  const filter = { reviewedUser: req.params.id };
  const [items, total] = await Promise.all([
    Review.find(filter)
      .populate('reviewer', 'name profileImage')
      .populate({ path: 'exchangeRequest', select: 'teachingSkill learningSkill', populate: { path: 'teachingSkill learningSkill', select: 'name' } })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Review.countDocuments(filter),
  ]);
  res.json({ success: true, ...paginated(items, total, { page, limit }) });
});

// GET /api/reviews/pending — completed exchanges I haven't reviewed yet
export const pendingReviews = asyncHandler(async (req, res) => {
  const uid = req.user._id;
  const reviewed = await Review.distinct('exchangeRequest', { reviewer: uid });
  const exchanges = await ExchangeRequest.find({
    status: 'completed',
    _id: { $nin: reviewed },
    $or: [{ sender: uid }, { receiver: uid }],
  })
    .populate('sender receiver', 'name profileImage')
    .populate('teachingSkill learningSkill', 'name')
    .sort({ completedAt: -1 })
    .lean();
  res.json({ success: true, exchanges });
});

// GET /api/reviews/mine — reviews I wrote (to show "already reviewed" state)
export const myReviews = asyncHandler(async (req, res) => {
  const reviews = await Review.find({ reviewer: req.user._id }).select('exchangeRequest rating').lean();
  res.json({ success: true, reviews });
});
