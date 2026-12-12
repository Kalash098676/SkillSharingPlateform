import mongoose from 'mongoose';
import {
  User, UserSkill, Skill, Category, ExchangeRequest, Session, Notification, UserBadge, Review, PointTransaction, Setting,
} from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { pick, profileCompletion, getPagination, paginated, escapeRegex, isValidId, dayKey } from '../utils/helpers.js';
import { uploadAvatar, deleteAvatar } from '../services/uploadService.js';
import { generateMatchesFor, populateMatch } from '../services/matchService.js';
import { viewFor } from './matchController.js';
import { Match } from '../models/index.js';

/** Top discoverable matches + how many wait on this member. */
async function matchSummary(uid) {
  await generateMatchesFor(uid);
  const mine = { $or: [{ user1: uid }, { user2: uid }] };
  const [top, awaitingMe, total] = await Promise.all([
    populateMatch(Match.find({ ...mine, status: 'pending' }).select('-statusHistory').sort({ compatibilityScore: -1 }).limit(4)).lean(),
    Match.countDocuments({ status: 'awaiting_confirmation', $or: [{ user1: uid, 'user1Response.status': 'pending' }, { user2: uid, 'user2Response.status': 'pending' }] }),
    Match.countDocuments(mine),
  ]);
  return { matches: top.map((m) => viewFor(m, uid)), awaitingMe, total };
}
import { getUserStats } from '../services/gamificationService.js';
import { isOnline } from '../services/socketState.js';

const PUBLIC_FIELDS =
  'name profileImage bio location interests availability experienceLevel languages learningPreferences socialLinks points streak averageRating ratingCount createdAt lastSeen role status';

const skillPopulate = { path: 'skill', select: 'name category isActive', populate: { path: 'category', select: 'name slug icon' } };

async function skillsOf(userId) {
  const list = await UserSkill.find({ user: userId }).populate(skillPopulate).sort({ createdAt: 1 }).lean();
  const active = list.filter((s) => s.skill && s.skill.isActive !== false);
  return { teach: active.filter((s) => s.type === 'teach'), learn: active.filter((s) => s.type === 'learn') };
}

// GET /api/users  — search people (explore page)
export const searchUsers = asyncHandler(async (req, res) => {
  const { q, skill, level, availability } = req.query;
  const { page, limit, skip } = getPagination(req.query, 12);
  const filter = { status: 'active', role: 'user' };
  if (req.user) filter._id = { $ne: req.user._id };
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    const skillIds = await Skill.find({ nameLower: rx }).distinct('_id');
    const usersWithSkill = await UserSkill.distinct('user', { skill: { $in: skillIds } });
    filter.$or = [{ name: rx }, { bio: rx }, { location: rx }, { interests: rx }, { _id: { $in: usersWithSkill } }];
  }
  if (skill && isValidId(skill)) {
    const ids = await UserSkill.distinct('user', { skill });
    filter._id = { ...(filter._id || {}), $in: ids };
  }
  if (level) filter.experienceLevel = level;
  if (availability) filter.availability = availability;

  const [users, total] = await Promise.all([
    User.find(filter).select(PUBLIC_FIELDS).sort({ points: -1, createdAt: -1 }).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  const skills = await UserSkill.find({ user: { $in: users.map((u) => u._id) } }).populate(skillPopulate).lean();
  const items = users.map((u) => {
    const mine = skills.filter((s) => String(s.user) === String(u._id) && s.skill);
    return {
      ...u,
      online: isOnline(u._id),
      skillsOffered: mine.filter((s) => s.type === 'teach').map((s) => ({ ...s.skill, proficiencyLevel: s.proficiencyLevel })),
      skillsWanted: mine.filter((s) => s.type === 'learn').map((s) => ({ ...s.skill, proficiencyLevel: s.proficiencyLevel })),
    };
  });
  res.json({ success: true, ...paginated(items, total, { page, limit }) });
});

// GET /api/users/:id — public profile
export const getUserProfile = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw ApiError.notFound('User not found');
  const user = await User.findById(req.params.id).select(PUBLIC_FIELDS).lean();
  if (!user || (user.status === 'suspended' && req.user?.role !== 'admin')) throw ApiError.notFound('User not found');

  const [skills, badges, reviews, stats] = await Promise.all([
    skillsOf(user._id),
    UserBadge.find({ userId: user._id }).populate('badgeId').sort({ earnedAt: -1 }).lean(),
    Review.find({ reviewedUser: user._id }).populate('reviewer', 'name profileImage').sort({ createdAt: -1 }).limit(10).lean(),
    getUserStats(user._id),
  ]);

  // Relationship with the viewer (for Connect / Message buttons).
  let relationship = null;
  if (req.user && String(req.user._id) !== String(user._id)) {
    const ex = await ExchangeRequest.findOne({
      status: { $in: ['pending', 'accepted', 'completed'] },
      $or: [
        { sender: req.user._id, receiver: user._id },
        { sender: user._id, receiver: req.user._id },
      ],
    })
      .sort({ createdAt: -1 })
      .lean();
    if (ex) relationship = { exchangeId: ex._id, status: ex.status, direction: String(ex.sender) === String(req.user._id) ? 'sent' : 'received' };
  }

  res.json({
    success: true,
    user: { ...user, online: isOnline(user._id) },
    skills,
    badges: badges.filter((b) => b.badgeId).map((b) => ({ ...b.badgeId, earnedAt: b.earnedAt })),
    reviews,
    stats,
    relationship,
  });
});

// PUT /api/users/me — update own profile (whitelisted fields only)
export const updateMe = asyncHandler(async (req, res) => {
  const updates = pick(req.body, [
    'name', 'bio', 'location', 'interests', 'availability', 'experienceLevel', 'languages', 'learningPreferences', 'socialLinks',
    'learningMode', 'preferredCategories',
  ]);
  if (req.body.preferences?.theme) {
    const t = pick(req.body.preferences.theme, ['mode', 'accent']);
    for (const [k, v] of Object.entries(t)) updates[`preferences.theme.${k}`] = v === '' ? null : v;
  }
  // Profile changes can change who fits: allow the matching engine to run again right away.
  updates.matchesGeneratedAt = null;
  if (updates.socialLinks) updates.socialLinks = pick(updates.socialLinks, ['github', 'linkedin', 'twitter', 'website']);
  const user = await User.findByIdAndUpdate(req.user._id, updates, { returnDocument: 'after', runValidators: true });
  res.json({ success: true, user });
});

export const isValidTimezone = (tz) => {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

// PATCH /api/users/me/timezone { timezone } — synced silently from the browser
export const updateTimezone = asyncHandler(async (req, res) => {
  const { timezone } = req.body;
  if (!isValidTimezone(timezone)) throw ApiError.badRequest('Invalid timezone');
  await User.updateOne({ _id: req.user._id }, { timezone });
  res.json({ success: true, timezone });
});

// PUT /api/users/me/avatar
export const updateAvatar = asyncHandler(async (req, res) => {
  if (!req.file) throw ApiError.badRequest('Please choose an image to upload');
  const image = await uploadAvatar(req.file);
  const old = req.user.profileImage?.publicId;
  req.user.profileImage = image;
  await req.user.save({ validateBeforeSave: false });
  await deleteAvatar(old);
  res.json({ success: true, user: req.user });
});

// DELETE /api/users/me/avatar
export const removeAvatar = asyncHandler(async (req, res) => {
  await deleteAvatar(req.user.profileImage?.publicId);
  req.user.profileImage = { url: '', publicId: '' };
  await req.user.save({ validateBeforeSave: false });
  res.json({ success: true, user: req.user });
});

// GET /api/users/me/skills
export const getMySkills = asyncHandler(async (req, res) => {
  res.json({ success: true, ...(await skillsOf(req.user._id)) });
});

// POST /api/users/me/skills  { skillId | name+categoryId, type, proficiencyLevel, notes }
export const addMySkill = asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { matchesGeneratedAt: null }); // skills changed: re-run matching on next visit
  const { skillId, name, categoryId, type, proficiencyLevel = 'beginner', notes = '' } = req.body;
  let skill;
  if (skillId) {
    skill = await Skill.findOne({ _id: skillId, isActive: true });
    if (!skill) throw ApiError.notFound('Skill not found');
  } else {
    const clean = String(name || '').trim();
    if (clean.length < 2) throw ApiError.badRequest('Skill name is required');
    skill = await Skill.findOne({ nameLower: clean.toLowerCase() });
    if (skill && !skill.isActive) throw ApiError.badRequest('This skill is not available on SkillBridge');
    if (!skill) {
      const category = isValidId(categoryId) ? await Category.findById(categoryId) : await Category.findOne({ slug: 'other' });
      if (!category) throw ApiError.badRequest('Please choose a valid category');
      skill = await Skill.create({ name: clean, category: category._id, createdBy: req.user._id });
    }
  }
  const count = await UserSkill.countDocuments({ user: req.user._id, type });
  if (count >= 15) throw ApiError.badRequest(`You can list at most 15 skills to ${type}`);
  if (await UserSkill.exists({ user: req.user._id, skill: skill._id, type })) {
    throw ApiError.conflict(`${skill.name} is already in your "${type === 'teach' ? 'can teach' : 'want to learn'}" list`);
  }
  const us = await UserSkill.create({ user: req.user._id, skill: skill._id, type, proficiencyLevel, notes });
  await us.populate(skillPopulate);
  res.status(201).json({ success: true, userSkill: us });
});

// PUT /api/users/me/skills/:id
export const updateMySkill = asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { matchesGeneratedAt: null }); // skills changed: re-run matching on next visit
  const us = await UserSkill.findOne({ _id: req.params.id, user: req.user._id });
  if (!us) throw ApiError.notFound('Skill entry not found');
  Object.assign(us, pick(req.body, ['proficiencyLevel', 'notes']));
  await us.save();
  await us.populate(skillPopulate);
  res.json({ success: true, userSkill: us });
});

// DELETE /api/users/me/skills/:id
export const removeMySkill = asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { matchesGeneratedAt: null }); // skills changed: re-run matching on next visit
  const us = await UserSkill.findOneAndDelete({ _id: req.params.id, user: req.user._id });
  if (!us) throw ApiError.notFound('Skill entry not found');
  res.json({ success: true, message: 'Skill removed' });
});

/** Points earned & sessions completed per day over the last N days. */
async function activitySeries(userId, days = 14) {
  const since = new Date(Date.now() - (days - 1) * 86400000);
  since.setUTCHours(0, 0, 0, 0);
  const uid = new mongoose.Types.ObjectId(String(userId));
  const [points, sessions] = await Promise.all([
    PointTransaction.aggregate([
      { $match: { user: uid, createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, points: { $sum: '$points' } } },
    ]),
    Session.aggregate([
      { $match: { status: 'completed', completedAt: { $gte: since }, $or: [{ teacher: uid }, { learner: uid }] } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$completedAt' } }, sessions: { $sum: 1 } } },
    ]),
  ]);
  const p = new Map(points.map((x) => [x._id, x.points]));
  const s = new Map(sessions.map((x) => [x._id, x.sessions]));
  return Array.from({ length: days }, (_, i) => {
    const key = dayKey(new Date(since.getTime() + i * 86400000));
    return { date: key, points: p.get(key) || 0, sessions: s.get(key) || 0 };
  });
}

// GET /api/users/me/dashboard
export const getDashboard = asyncHandler(async (req, res) => {
  const uid = req.user._id;
  const now = new Date();
  const participant = { $or: [{ sender: uid }, { receiver: uid }] };

  const [skills, activeExchanges, activeCount, upcomingSessions, notifications, stats, activity, badges, rec, settings, pendingReceived] =
    await Promise.all([
      skillsOf(uid),
      ExchangeRequest.find({ ...participant, status: 'accepted' })
        .populate('sender receiver', 'name profileImage')
        .populate('teachingSkill learningSkill', 'name')
        .sort({ updatedAt: -1 })
        .limit(5)
        .lean(),
      ExchangeRequest.countDocuments({ ...participant, status: 'accepted' }),
      Session.find({
        $and: [
          { $or: [{ teacher: uid }, { learner: uid }] },
          { status: { $in: ['scheduled', 'proposed'] } },
          // Active (started) sessions stay on the dashboard until completed, so the Join Meeting button is always reachable.
          { $or: [{ endDate: { $gte: now } }, { status: 'scheduled', startedAt: { $exists: true } }] },
        ],
      })
        .populate('teacher learner', 'name profileImage')
        .populate('meeting', 'roomId status')
        .populate('skill', 'name')
        .sort({ scheduledDate: 1 })
        .limit(5)
        .lean(),
      Notification.find({ recipient: uid }).sort({ createdAt: -1 }).limit(5).lean(),
      getUserStats(uid),
      activitySeries(uid),
      UserBadge.find({ userId: uid }).populate('badgeId').lean(),
      matchSummary(uid),
      Setting.get(),
      ExchangeRequest.countDocuments({ receiver: uid, status: 'pending' }),
    ]);

  res.json({
    success: true,
    user: req.user,
    profileCompletion: profileCompletion(req.user, skills.teach.length, skills.learn.length),
    announcement: settings.announcement,
    stats: {
      skillsOffered: skills.teach.length,
      skillsToLearn: skills.learn.length,
      activeExchanges: activeCount,
      completedSessions: stats.sessionsCompleted,
      points: req.user.points,
      streak: req.user.streak?.current || 0,
      pendingRequests: pendingReceived,
    },
    recommendedMatches: rec.matches,
    matchesAwaitingMe: rec.awaitingMe,
    needsSkills: skills.teach.length + skills.learn.length === 0,
    activeExchanges,
    upcomingSessions,
    notifications,
    activity,
    badges: badges.filter((b) => b.badgeId).map((b) => ({ ...b.badgeId, earnedAt: b.earnedAt })),
  });
});

// GET /api/users/me/progress — learning progress & history
export const getProgress = asyncHandler(async (req, res) => {
  const uid = req.user._id;
  const [stats, activity, history, perSkill] = await Promise.all([
    getUserStats(uid),
    activitySeries(uid, 30),
    PointTransaction.find({ user: uid }).sort({ createdAt: -1 }).limit(20).lean(),
    Session.aggregate([
      { $match: { status: 'completed', learner: new mongoose.Types.ObjectId(String(uid)) } },
      { $group: { _id: '$skill', sessions: { $sum: 1 }, minutes: { $sum: '$duration' } } },
      { $lookup: { from: 'skills', localField: '_id', foreignField: '_id', as: 'skill' } },
      { $unwind: '$skill' },
      { $project: { _id: 0, skillId: '$_id', name: '$skill.name', sessions: 1, minutes: 1 } },
      { $sort: { minutes: -1 } },
    ]),
  ]);
  res.json({ success: true, stats, streak: req.user.streak, points: req.user.points, activity, history, perSkill });
});
