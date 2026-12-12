import mongoose from 'mongoose';
import { Match, User, Skill, UserSkill, Session, MATCH_STATUS } from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, paginated, escapeRegex } from '../utils/helpers.js';
import { weightsFor } from '../services/matchingService.js';
import { populateMatch, adminChangeMatchStatus, adminNotifyMembers, MATCH_LABEL } from '../services/matchService.js';
import { ADMIN_MATCH_TRANSITIONS } from '../models/index.js';

const oid = (v) => new mongoose.Types.ObjectId(String(v));

/** Members who teach / want any skill whose name matches (or equals the id). */
async function usersWithSkill(value, type) {
  const skillIds = mongoose.isValidObjectId(value) ? [oid(value)] : await Skill.distinct('_id', { nameLower: new RegExp(escapeRegex(String(value).toLowerCase())) });
  return UserSkill.distinct('user', { type, skill: { $in: skillIds } });
}

async function buildFilter(q) {
  const and = [];
  if (q.status && MATCH_STATUS.includes(q.status)) and.push({ status: q.status });
  const min = Number(q.minScore);
  const max = Number(q.maxScore);
  if (q.minScore !== undefined && q.minScore !== '' && !Number.isNaN(min)) and.push({ compatibilityScore: { $gte: min } });
  if (q.maxScore !== undefined && q.maxScore !== '' && !Number.isNaN(max)) and.push({ compatibilityScore: { $lte: max } });
  if (q.from || q.to) {
    const range = {};
    if (q.from && !Number.isNaN(Date.parse(q.from))) range.$gte = new Date(q.from);
    if (q.to && !Number.isNaN(Date.parse(q.to))) range.$lte = new Date(new Date(q.to).getTime() + 86399999); // inclusive day
    if (Object.keys(range).length) and.push({ createdAt: range });
  }
  if (q.userId && mongoose.isValidObjectId(q.userId)) and.push({ $or: [{ user1: oid(q.userId) }, { user2: oid(q.userId) }] });
  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q.trim()), 'i');
    const ids = await User.distinct('_id', { $or: [{ name: rx }, { email: rx }] });
    const or = [{ user1: { $in: ids } }, { user2: { $in: ids } }];
    if (mongoose.isValidObjectId(q.q.trim())) or.push({ _id: oid(q.q.trim()) });
    and.push({ $or: or });
  }
  for (const [key, type] of [['offered', 'teach'], ['wanted', 'learn']]) {
    if (!q[key]) continue;
    const ids = await usersWithSkill(q[key], type);
    and.push({ $or: [{ user1: { $in: ids } }, { user2: { $in: ids } }] });
  }
  return and.length ? { $and: and } : {};
}

async function skillsByUser(userIds) {
  const rows = await UserSkill.find({ user: { $in: userIds } }).populate('skill', 'name').select('user skill type proficiencyLevel').lean();
  const map = new Map();
  for (const r of rows) {
    if (!r.skill) continue;
    const k = String(r.user);
    if (!map.has(k)) map.set(k, { teach: [], learn: [] });
    map.get(k)[r.type].push({ _id: r.skill._id, name: r.skill.name, proficiencyLevel: r.proficiencyLevel });
  }
  return map;
}

// GET /api/admin/matches
export const listMatchesAdmin = asyncHandler(async (req, res) => {
  const filter = await buildFilter(req.query);
  const { page, limit, skip } = getPagination(req.query, 15);
  const sort = req.query.sort === 'score' ? { compatibilityScore: -1, createdAt: -1 } : req.query.sort === 'oldest' ? { createdAt: 1 } : { createdAt: -1 };
  const [items, total, stats] = await Promise.all([
    Match.find(filter)
      .select('-statusHistory -breakdown -reasons')
      .populate('user1 user2', 'name email profileImage')
      .populate('matchedSkills.user1Teaches matchedSkills.user2Teaches', 'name')
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    Match.countDocuments(filter),
    Match.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);
  const skills = await skillsByUser(items.flatMap((m) => [m.user1?._id, m.user2?._id]).filter(Boolean));
  items.forEach((m) => {
    m.user1Skills = skills.get(String(m.user1?._id)) || { teach: [], learn: [] };
    m.user2Skills = skills.get(String(m.user2?._id)) || { teach: [], learn: [] };
  });
  const counts = Object.fromEntries(MATCH_STATUS.map((s) => [s, 0]));
  let all = 0;
  stats.forEach((s) => { counts[s._id] = s.n; all += s.n; });
  res.json({ success: true, stats: { total: all, ...counts }, ...paginated(items, total, { page, limit }) });
});

// GET /api/admin/matches/:id
export const getMatchAdmin = asyncHandler(async (req, res) => {
  const m = await populateMatch(Match.findById(req.params.id), { admin: true }).lean();
  if (!m) throw ApiError.notFound('Match not found');
  const [skills, sessions] = await Promise.all([
    skillsByUser([m.user1._id, m.user2._id]),
    m.exchangeRequest ? Session.find({ exchangeRequest: m.exchangeRequest._id }).populate('teacher learner', 'name').populate('skill', 'name').sort({ scheduledDate: 1 }).lean() : [],
  ]);
  res.json({
    success: true,
    match: { ...m, statusLabel: MATCH_LABEL[m.status], user1Skills: skills.get(String(m.user1._id)), user2Skills: skills.get(String(m.user2._id)), sessions },
    allowedTransitions: ADMIN_MATCH_TRANSITIONS[m.status] || [],
    weights: weightsFor(m.algorithm),
  });
});

// PATCH /api/admin/matches/:id/status { status, reason, override }
export const updateMatchStatusAdmin = asyncHandler(async (req, res) => {
  const match = await adminChangeMatchStatus({
    matchId: req.params.id,
    newStatus: req.body.status,
    reason: req.body.reason,
    override: req.body.override === true,
    admin: req.user, // DB-loaded by protect, role checked by adminOnly
  });
  res.json({ success: true, message: `Match changed to ${MATCH_LABEL[match.status]}`, match });
});

// POST /api/admin/matches/:id/notify { target: user1|user2|both, title, message }
export const notifyMatchMembers = asyncHandler(async (req, res) => {
  const n = await adminNotifyMembers({ matchId: req.params.id, target: req.body.target, title: req.body.title, message: req.body.message, admin: req.user });
  res.json({ success: true, message: `Notification sent to ${n === 2 ? 'both members' : '1 member'}` });
});
