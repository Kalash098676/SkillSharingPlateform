import { Report, User } from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { sameId } from '../utils/helpers.js';

// POST /api/reports { reportedUserId, reason, description }
export const createReport = asyncHandler(async (req, res) => {
  const { reportedUserId, reason, description = '' } = req.body;
  if (sameId(reportedUserId, req.user._id)) throw ApiError.badRequest('You cannot report yourself');
  if (!(await User.exists({ _id: reportedUserId }))) throw ApiError.notFound('User not found');
  const open = await Report.exists({ reporter: req.user._id, reportedUser: reportedUserId, status: { $in: ['pending', 'investigating'] } });
  if (open) throw ApiError.conflict('You already have an open report about this user. Our team is reviewing it.');
  const report = await Report.create({ reporter: req.user._id, reportedUser: reportedUserId, reason, description });
  res.status(201).json({ success: true, report, message: 'Thanks — our moderation team will review this report.' });
});
