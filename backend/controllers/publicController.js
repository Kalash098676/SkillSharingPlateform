import { User, Skill, ExchangeRequest, Session, Review, UserSkill, Setting } from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';

// GET /api/public/stats
export const getPlatformStats = asyncHandler(async (_req, res) => {
  const [users, skills, exchanges, sessions] = await Promise.all([
    User.countDocuments({ role: 'user', status: 'active' }),
    Skill.countDocuments({ isActive: true }),
    ExchangeRequest.countDocuments({ status: 'completed' }),
    Session.countDocuments({ status: 'completed' }),
  ]);
  res.json({ success: true, stats: { users, skills, exchanges, sessions } });
});

// GET /api/public/featured — top community members
export const getFeatured = asyncHandler(async (_req, res) => {
  const users = await User.find({ role: 'user', status: 'active' })
    .select('name profileImage bio location experienceLevel averageRating ratingCount points')
    .sort({ points: -1, averageRating: -1, createdAt: 1 })
    .limit(6)
    .lean();
  const skills = await UserSkill.find({ user: { $in: users.map((u) => u._id) } }).populate('skill', 'name').lean();
  const items = users.map((u) => {
    const mine = skills.filter((s) => String(s.user) === String(u._id) && s.skill);
    return {
      ...u,
      skillsOffered: mine.filter((s) => s.type === 'teach').map((s) => s.skill),
      skillsWanted: mine.filter((s) => s.type === 'learn').map((s) => s.skill),
    };
  });
  res.json({ success: true, users: items });
});

// GET /api/public/testimonials — highest-rated real reviews
export const getTestimonials = asyncHandler(async (_req, res) => {
  const reviews = await Review.find({ rating: { $gte: 4 }, feedback: { $ne: '' } })
    .populate('reviewer', 'name profileImage status')
    .populate('reviewedUser', 'name')
    .sort({ rating: -1, createdAt: -1 })
    .limit(6)
    .lean();
  res.json({ success: true, testimonials: reviews.filter((r) => r.reviewer?.status === 'active') });
});

// GET /api/public/theme — global colours chosen by admins (read before login, so public).
export const getTheme = asyncHandler(async (_req, res) => {
  const s = await Setting.get();
  res.set('Cache-Control', 'public, max-age=60');
  res.json({ success: true, theme: s.theme, updatedAt: s.updatedAt });
});
