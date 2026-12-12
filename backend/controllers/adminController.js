import {
  User, Skill, Category, UserSkill, ExchangeRequest, Session, Report, Review, Setting, UserBadge,
} from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, paginated, escapeRegex, isValidId, pick, sameId } from '../utils/helpers.js';
import { socketState, emitToUser } from '../services/socketState.js';
import { notify } from '../services/notificationService.js';
import { recalcRating } from './reviewController.js';
import { getUserStats } from '../services/gamificationService.js';
import { algorithmList } from '../services/matchingService.js';
import { adminChangeExchangeStatus, getExchangeWithHistory, STATUS_LABEL } from '../services/exchangeStatusService.js';

const slugify = (s) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

// GET /api/admin/overview
export const overview = asyncHandler(async (_req, res) => {
  const weekAgo = new Date(Date.now() - 7 * 86400000);
  const [totalUsers, activeUsers, suspendedUsers, totalSkills, activeExchanges, completedExchanges, pendingExchanges, totalSessions, pendingReports, newUsers, recentUsers, recentReports] =
    await Promise.all([
      User.countDocuments({ role: 'user' }),
      User.countDocuments({ role: 'user', status: 'active', lastSeen: { $gte: weekAgo } }),
      User.countDocuments({ status: 'suspended' }),
      Skill.countDocuments({ isActive: true }),
      ExchangeRequest.countDocuments({ status: 'accepted' }),
      ExchangeRequest.countDocuments({ status: 'completed' }),
      ExchangeRequest.countDocuments({ status: 'pending' }),
      Session.countDocuments(),
      Report.countDocuments({ status: { $in: ['pending', 'investigating'] } }),
      User.countDocuments({ role: 'user', createdAt: { $gte: weekAgo } }),
      User.find({ role: 'user' }).select('name email profileImage createdAt status').sort({ createdAt: -1 }).limit(5).lean(),
      Report.find({ status: 'pending' }).populate('reporter reportedUser', 'name').sort({ createdAt: -1 }).limit(5).lean(),
    ]);
  res.json({
    success: true,
    stats: {
      totalUsers, activeUsers, suspendedUsers, totalSkills, activeExchanges, completedExchanges, pendingExchanges,
      totalSessions, pendingReports, newUsers, onlineNow: socketState.online.size,
    },
    recentUsers,
    recentReports,
  });
});

// GET /api/admin/users?q=&status=&role=&page=
export const listUsers = asyncHandler(async (req, res) => {
  const { q, status, role, sort = 'newest' } = req.query;
  const { page, limit, skip } = getPagination(req.query, 15);
  const filter = {};
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { location: rx }];
  }
  if (status) filter.status = status;
  if (role) filter.role = role;
  const sortMap = { newest: { createdAt: -1 }, oldest: { createdAt: 1 }, points: { points: -1 }, name: { name: 1 } };
  const [users, total] = await Promise.all([
    User.find(filter).sort(sortMap[sort] || sortMap.newest).skip(skip).limit(limit).lean(),
    User.countDocuments(filter),
  ]);
  const reportCounts = await Report.aggregate([
    { $match: { reportedUser: { $in: users.map((u) => u._id) } } },
    { $group: { _id: '$reportedUser', n: { $sum: 1 } } },
  ]);
  const rc = new Map(reportCounts.map((r) => [String(r._id), r.n]));
  const items = users.map(({ password, resetPasswordToken, resetPasswordExpires, ...u }) => ({ ...u, reportCount: rc.get(String(u._id)) || 0 }));
  res.json({ success: true, ...paginated(items, total, { page, limit }) });
});

// GET /api/admin/users/:id
export const getUser = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw ApiError.notFound('User not found');
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('User not found');
  const [skills, reports, stats, badges, exchanges] = await Promise.all([
    UserSkill.find({ user: user._id }).populate('skill', 'name').lean(),
    Report.find({ reportedUser: user._id }).populate('reporter', 'name').sort({ createdAt: -1 }).lean(),
    getUserStats(user._id),
    UserBadge.countDocuments({ userId: user._id }),
    ExchangeRequest.countDocuments({ $or: [{ sender: user._id }, { receiver: user._id }] }),
  ]);
  res.json({ success: true, user, skills, reports, stats: { ...stats, badges, exchanges } });
});

// PATCH /api/admin/users/:id/status { status, reason }
export const setUserStatus = asyncHandler(async (req, res) => {
  const { status, reason = '' } = req.body;
  if (!isValidId(req.params.id)) throw ApiError.notFound('User not found');
  if (sameId(req.params.id, req.user._id)) throw ApiError.badRequest('You cannot change your own account status');
  const user = await User.findById(req.params.id);
  if (!user) throw ApiError.notFound('User not found');
  if (user.role === 'admin') throw ApiError.forbidden('Admin accounts cannot be suspended from the panel');
  user.status = status;
  user.suspendedReason = status === 'suspended' ? reason : '';
  await user.save({ validateBeforeSave: false });
  if (status === 'suspended') {
    emitToUser(user._id, 'account:suspended', { reason });
    socketState.io?.in(`user:${user._id}`).disconnectSockets(true);
  }
  res.json({ success: true, user });
});

// ---- Categories ----
export const createCategory = asyncHandler(async (req, res) => {
  const { name, description = '', icon = 'Sparkles' } = req.body;
  const category = await Category.create({ name, description, icon, slug: slugify(name) });
  res.status(201).json({ success: true, category });
});

export const updateCategory = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw ApiError.notFound('Category not found');
  const updates = pick(req.body, ['name', 'description', 'icon']);
  if (updates.name) updates.slug = slugify(updates.name);
  const category = await Category.findByIdAndUpdate(req.params.id, updates, { returnDocument: 'after', runValidators: true });
  if (!category) throw ApiError.notFound('Category not found');
  res.json({ success: true, category });
});

export const deleteCategory = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw ApiError.notFound('Category not found');
  const category = await Category.findById(req.params.id);
  if (!category) throw ApiError.notFound('Category not found');
  if (category.slug === 'other') throw ApiError.badRequest('The "Other" category cannot be deleted');
  const fallback = await Category.findOne({ slug: 'other' });
  if (!fallback) throw ApiError.badRequest('Create an "Other" category first');
  await Skill.updateMany({ category: category._id }, { category: fallback._id });
  await category.deleteOne();
  res.json({ success: true, message: `Category deleted. Its skills moved to "${fallback.name}".` });
});

// ---- Skills ----
export const listSkillsAdmin = asyncHandler(async (req, res) => {
  const { q, category, status } = req.query;
  const { page, limit, skip } = getPagination(req.query, 15);
  const filter = {};
  if (q) filter.nameLower = new RegExp(escapeRegex(q.toLowerCase()));
  if (category && isValidId(category)) filter.category = category;
  if (status === 'active') filter.isActive = true;
  if (status === 'removed') filter.isActive = false;
  const [skills, total] = await Promise.all([
    Skill.find(filter).populate('category', 'name').populate('createdBy', 'name').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Skill.countDocuments(filter),
  ]);
  const usage = await UserSkill.aggregate([
    { $match: { skill: { $in: skills.map((s) => s._id) } } },
    { $group: { _id: '$skill', n: { $sum: 1 } } },
  ]);
  const um = new Map(usage.map((u) => [String(u._id), u.n]));
  res.json({ success: true, ...paginated(skills.map((s) => ({ ...s, usage: um.get(String(s._id)) || 0 })), total, { page, limit }) });
});

export const createSkillAdmin = asyncHandler(async (req, res) => {
  const { name, categoryId, description = '' } = req.body;
  if (!(await Category.exists({ _id: categoryId }))) throw ApiError.badRequest('Invalid category');
  const skill = await Skill.create({ name, category: categoryId, description, createdBy: req.user._id });
  res.status(201).json({ success: true, skill });
});

export const updateSkillAdmin = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw ApiError.notFound('Skill not found');
  const skill = await Skill.findById(req.params.id);
  if (!skill) throw ApiError.notFound('Skill not found');
  const { name, categoryId, description, isActive } = req.body;
  if (name !== undefined) skill.name = name;
  if (description !== undefined) skill.description = description;
  if (isActive !== undefined) skill.isActive = Boolean(isActive);
  if (categoryId !== undefined) {
    if (!(await Category.exists({ _id: categoryId }))) throw ApiError.badRequest('Invalid category');
    skill.category = categoryId;
  }
  await skill.save();
  res.json({ success: true, skill });
});

// DELETE /api/admin/skills/:id — removes an inappropriate skill from every profile
export const removeSkillAdmin = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw ApiError.notFound('Skill not found');
  const skill = await Skill.findByIdAndUpdate(req.params.id, { isActive: false }, { returnDocument: 'after' });
  if (!skill) throw ApiError.notFound('Skill not found');
  const affected = await UserSkill.distinct('user', { skill: skill._id });
  await UserSkill.deleteMany({ skill: skill._id });
  await Promise.all(
    affected.map((u) =>
      notify(u, { type: 'system', title: 'A skill was removed from your profile', message: `"${skill.name}" was removed by moderators.`, link: '/profile' })
    )
  );
  res.json({ success: true, message: `"${skill.name}" removed from ${affected.length} profile(s)` });
});

// ---- Exchanges & sessions monitoring ----
export const listExchangesAdmin = asyncHandler(async (req, res) => {
  const { status, q } = req.query;
  const { page, limit, skip } = getPagination(req.query, 15);
  const base = {};
  if (q) {
    // Search by sender/receiver name or email, or skill name.
    const rx = new RegExp(escapeRegex(q), 'i');
    const [userIds, skillIds] = await Promise.all([
      User.distinct('_id', { $or: [{ name: rx }, { email: rx }] }),
      Skill.distinct('_id', { nameLower: rx }),
    ]);
    base.$or = [
      { sender: { $in: userIds } },
      { receiver: { $in: userIds } },
      { teachingSkill: { $in: skillIds } },
      { learningSkill: { $in: skillIds } },
    ];
  }
  const filter = status ? { ...base, status } : base;
  const [items, total, statusCounts] = await Promise.all([
    ExchangeRequest.find(filter)
      .populate('sender receiver', 'name email profileImage')
      .populate('teachingSkill learningSkill', 'name')
      .populate('lastStatusUpdatedBy', 'name role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    ExchangeRequest.countDocuments(filter),
    ExchangeRequest.aggregate([{ $match: base }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  const counts = { all: 0, pending: 0, accepted: 0, completed: 0, rejected: 0, cancelled: 0 };
  statusCounts.forEach((c) => { counts[c._id] = c.n; counts.all += c.n; });
  res.json({ success: true, counts, ...paginated(items, total, { page, limit }) });
});

// GET /api/admin/exchanges/:id — details + full status timeline
export const getExchangeAdmin = asyncHandler(async (req, res) => {
  res.json({ success: true, ...(await getExchangeWithHistory(req.params.id)) });
});

// PATCH /api/admin/exchanges/:id/status { status, reason }
export const updateExchangeStatusAdmin = asyncHandler(async (req, res) => {
  const exchange = await adminChangeExchangeStatus({
    exchangeId: req.params.id,
    newStatus: req.body.status,
    reason: req.body.reason,
    admin: req.user, // loaded from the DB by protect; role verified by adminOnly
  });
  res.json({ success: true, message: `Status changed to ${STATUS_LABEL[exchange.status]}`, exchange });
});

export const listSessionsAdmin = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const { page, limit, skip } = getPagination(req.query, 15);
  const filter = status ? { status } : {};
  const [items, total] = await Promise.all([
    Session.find(filter).populate('teacher learner', 'name profileImage').populate('skill', 'name').populate('meeting', 'roomId status').sort({ scheduledDate: -1 }).skip(skip).limit(limit).lean(),
    Session.countDocuments(filter),
  ]);
  res.json({ success: true, ...paginated(items, total, { page, limit }) });
});

// ---- Reports ----
export const listReports = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const { page, limit, skip } = getPagination(req.query, 15);
  const filter = status ? { status } : {};
  const [items, total] = await Promise.all([
    Report.find(filter)
      .populate('reporter', 'name email profileImage')
      .populate('reportedUser', 'name email profileImage status')
      .populate('resolvedBy', 'name')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Report.countDocuments(filter),
  ]);
  res.json({ success: true, ...paginated(items, total, { page, limit }) });
});

// PATCH /api/admin/reports/:id { status, adminNote, action: none|warning|suspend }
export const updateReport = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw ApiError.notFound('Report not found');
  const report = await Report.findById(req.params.id);
  if (!report) throw ApiError.notFound('Report not found');
  const { status, adminNote, action = 'none' } = req.body;
  if (status) report.status = status;
  if (adminNote !== undefined) report.adminNote = adminNote;

  if (action === 'warning') {
    report.actionTaken = 'warning';
    await notify(report.reportedUser, {
      type: 'system',
      title: 'Community guidelines warning',
      message: 'A moderator reviewed a report about your account. Please follow the SkillBridge community guidelines.',
    });
  } else if (action === 'suspend') {
    const target = await User.findById(report.reportedUser);
    if (target && target.role !== 'admin') {
      target.status = 'suspended';
      target.suspendedReason = `Report: ${report.reason}`;
      await target.save({ validateBeforeSave: false });
      socketState.io?.in(`user:${target._id}`).disconnectSockets(true);
      report.actionTaken = 'suspended';
    }
  }
  if (['resolved', 'dismissed'].includes(report.status)) {
    report.resolvedBy = req.user._id;
    report.resolvedAt = new Date();
  }
  await report.save();
  await report.populate('reporter reportedUser resolvedBy', 'name email profileImage status');
  res.json({ success: true, report });
});

// ---- Reviews ----
export const listReviewsAdmin = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query, 15);
  const filter = req.query.rating ? { rating: Number(req.query.rating) } : {};
  const [items, total] = await Promise.all([
    Review.find(filter).populate('reviewer reviewedUser', 'name profileImage').sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Review.countDocuments(filter),
  ]);
  res.json({ success: true, ...paginated(items, total, { page, limit }) });
});

export const deleteReviewAdmin = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw ApiError.notFound('Review not found');
  const review = await Review.findByIdAndDelete(req.params.id);
  if (!review) throw ApiError.notFound('Review not found');
  await recalcRating(review.reviewedUser);
  res.json({ success: true, message: 'Review removed' });
});

// ---- Analytics ----
function monthBuckets(n = 6) {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (n - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

export const analytics = asyncHandler(async (req, res) => {
  const months = Math.min(Math.max(Number(req.query.months) || 6, 3), 24);
  const buckets = monthBuckets(months);
  const since = new Date(`${buckets[0]}-01T00:00:00Z`);
  const byMonth = (field) => [
    { $group: { _id: { $dateToString: { format: '%Y-%m', date: `$${field}` } }, n: { $sum: 1 } } },
  ];

  const [registrations, exchangesCreated, exchangesCompleted, sessions, popularSkills, categoryShare, usersBefore, statusSplit] = await Promise.all([
    User.aggregate([{ $match: { role: 'user', createdAt: { $gte: since } } }, ...byMonth('createdAt')]),
    ExchangeRequest.aggregate([{ $match: { createdAt: { $gte: since } } }, ...byMonth('createdAt')]),
    ExchangeRequest.aggregate([{ $match: { status: 'completed', completedAt: { $gte: since } } }, ...byMonth('completedAt')]),
    Session.aggregate([{ $match: { status: 'completed', completedAt: { $gte: since } } }, ...byMonth('completedAt')]),
    UserSkill.aggregate([
      { $group: { _id: '$skill', teach: { $sum: { $cond: [{ $eq: ['$type', 'teach'] }, 1, 0] } }, learn: { $sum: { $cond: [{ $eq: ['$type', 'learn'] }, 1, 0] } }, total: { $sum: 1 } } },
      { $sort: { total: -1 } },
      { $limit: 8 },
      { $lookup: { from: 'skills', localField: '_id', foreignField: '_id', as: 's' } },
      { $unwind: '$s' },
      { $project: { _id: 0, name: '$s.name', teach: 1, learn: 1, total: 1 } },
    ]),
    UserSkill.aggregate([
      { $lookup: { from: 'skills', localField: 'skill', foreignField: '_id', as: 's' } },
      { $unwind: '$s' },
      { $lookup: { from: 'categories', localField: 's.category', foreignField: '_id', as: 'c' } },
      { $unwind: '$c' },
      { $group: { _id: '$c.name', value: { $sum: 1 } } },
      { $project: { _id: 0, name: '$_id', value: 1 } },
      { $sort: { value: -1 } },
    ]),
    User.countDocuments({ role: 'user', createdAt: { $lt: since } }),
    ExchangeRequest.aggregate([{ $group: { _id: '$status', value: { $sum: 1 } } }, { $project: { _id: 0, name: '$_id', value: 1 } }]),
  ]);

  const toMap = (rows) => new Map(rows.map((r) => [r._id, r.n]));
  const reg = toMap(registrations), exC = toMap(exchangesCreated), exD = toMap(exchangesCompleted), ses = toMap(sessions);
  let cumulative = usersBefore;
  const series = buckets.map((m) => {
    const newUsers = reg.get(m) || 0;
    const prev = cumulative;
    cumulative += newUsers;
    return {
      month: m,
      registrations: newUsers,
      totalUsers: cumulative,
      growthRate: prev ? Math.round((newUsers / prev) * 1000) / 10 : newUsers ? 100 : 0,
      exchangesCreated: exC.get(m) || 0,
      exchangesCompleted: exD.get(m) || 0,
      sessionsCompleted: ses.get(m) || 0,
    };
  });
  res.json({ success: true, series, popularSkills, categoryShare, exchangeStatus: statusSplit });
});

// ---- Settings ----
export const getSettings = asyncHandler(async (_req, res) => {
  res.json({ success: true, settings: await Setting.get(), matchAlgorithms: algorithmList() });
});

export const updateSettings = asyncHandler(async (req, res) => {
  const settings = await Setting.get();
  Object.assign(settings, pick(req.body, [
    'allowRegistrations', 'announcement', 'reminderLeadMinutes', 'maxPendingRequests', 'matchExpiryDays', 'matchMinScore', 'matchAlgorithm', 'autoScheduleFirstSession',
    'autoScheduleLeadHours', 'autoScheduleSearchDays', 'autoScheduleDurationMinutes', 'autoConfirmManualSessions',
  ]));
  if (req.body.theme) {
    const theme = pick(req.body.theme, ['primary', 'secondary', 'accent', 'background', 'card', 'darkBackground', 'darkCard']);
    for (const [k, v] of Object.entries(theme)) settings.set(`theme.${k}`, String(v).toUpperCase());
  }
  await settings.save();
  res.json({ success: true, settings, matchAlgorithms: algorithmList() });
});
