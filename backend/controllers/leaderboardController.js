import { User, Session, PointTransaction, Badge, UserBadge } from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import { startOfMonth } from '../utils/helpers.js';
import { getUserStats } from '../services/gamificationService.js';

const USER_FIELDS = { name: 1, profileImage: 1, points: 1, averageRating: 1, ratingCount: 1, experienceLevel: 1, streak: 1 };

async function attachUsers(rows, valueKey) {
  const users = await User.find({ _id: { $in: rows.map((r) => r._id) }, status: 'active' }).select(USER_FIELDS).lean();
  const map = new Map(users.map((u) => [String(u._id), u]));
  return rows.filter((r) => map.has(String(r._id))).map((r) => ({ ...map.get(String(r._id)), value: r[valueKey] }));
}

// GET /api/leaderboard?type=contributors|learners|mentors|monthly&limit=
export const getLeaderboard = asyncHandler(async (req, res) => {
  const type = req.query.type || 'contributors';
  const limit = Math.min(Number(req.query.limit) || 20, 50);
  const activeUsers = { status: 'active', role: 'user' };
  let entries = [];

  if (type === 'contributors') {
    const users = await User.find({ ...activeUsers, points: { $gt: 0 } }).select(USER_FIELDS).sort({ points: -1, createdAt: 1 }).limit(limit).lean();
    entries = users.map((u) => ({ ...u, value: u.points }));
  } else if (type === 'learners') {
    const rows = await Session.aggregate([
      { $match: { status: 'completed' } },
      { $group: { _id: '$learner', sessions: { $sum: 1 } } },
      { $sort: { sessions: -1 } },
      { $limit: limit * 2 },
    ]);
    entries = (await attachUsers(rows, 'sessions')).slice(0, limit);
  } else if (type === 'mentors') {
    const users = await User.find({ ...activeUsers, ratingCount: { $gt: 0 } })
      .select(USER_FIELDS)
      .sort({ averageRating: -1, ratingCount: -1 })
      .limit(limit)
      .lean();
    entries = users.map((u) => ({ ...u, value: u.averageRating }));
  } else if (type === 'monthly') {
    const rows = await PointTransaction.aggregate([
      { $match: { createdAt: { $gte: startOfMonth() } } },
      { $group: { _id: '$user', points: { $sum: '$points' } } },
      { $sort: { points: -1 } },
      { $limit: limit * 2 },
    ]);
    entries = (await attachUsers(rows, 'points')).slice(0, limit);
  }

  const ranked = entries.map((e, i) => ({ ...e, rank: i + 1 }));
  const myRank = req.user ? ranked.find((e) => String(e._id) === String(req.user._id))?.rank || null : null;
  res.json({ success: true, type, entries: ranked, myRank });
});

// GET /api/badges — all badges with the current user's progress
export const getBadges = asyncHandler(async (req, res) => {
  const [badges, mine, stats] = await Promise.all([
    Badge.find().sort({ 'criteria.threshold': 1 }).lean(),
    UserBadge.find({ userId: req.user._id }).lean(),
    getUserStats(req.user._id),
  ]);
  const earned = new Map(mine.map((b) => [String(b.badgeId), b.earnedAt]));
  res.json({
    success: true,
    stats,
    badges: badges.map((b) => ({
      ...b,
      earned: earned.has(String(b._id)),
      earnedAt: earned.get(String(b._id)) || null,
      progress: Math.min(stats[b.criteria.metric] || 0, b.criteria.threshold),
    })),
  });
});
