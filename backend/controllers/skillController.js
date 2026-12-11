import mongoose from 'mongoose';
import { Skill, Category, UserSkill, User } from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { getPagination, paginated, escapeRegex, isValidId } from '../utils/helpers.js';

// GET /api/skills/categories — categories with active skill counts
export const getCategories = asyncHandler(async (_req, res) => {
  const categories = await Category.aggregate([
    {
      $lookup: {
        from: 'skills',
        let: { cid: '$_id' },
        pipeline: [{ $match: { $expr: { $eq: ['$category', '$$cid'] }, isActive: true } }, { $count: 'n' }],
        as: 'cnt',
      },
    },
    { $addFields: { skillCount: { $ifNull: [{ $arrayElemAt: ['$cnt.n', 0] }, 0] } } },
    { $project: { cnt: 0, __v: 0 } },
    { $sort: { name: 1 } },
  ]);
  res.json({ success: true, categories });
});

// GET /api/skills?q=&category=&level=&sort=popular|name|newest&page=&limit=
export const listSkills = asyncHandler(async (req, res) => {
  const { q, category, level, sort = 'popular' } = req.query;
  const { page, limit, skip } = getPagination(req.query, 12);
  const match = { isActive: true };
  if (q) match.nameLower = new RegExp(escapeRegex(q.toLowerCase()), 'i');
  if (category) {
    const cat = isValidId(category) ? await Category.findById(category) : await Category.findOne({ slug: category });
    if (!cat) return res.json({ success: true, ...paginated([], 0, { page, limit }) });
    match.category = cat._id;
  }
  const usMatch = { $expr: { $eq: ['$skill', '$$sid'] } };
  if (level) usMatch.proficiencyLevel = level;

  const sortStage = sort === 'name' ? { name: 1 } : sort === 'newest' ? { createdAt: -1 } : { popularity: -1, name: 1 };
  const pipeline = [
    { $match: match },
    {
      $lookup: {
        from: 'userskills',
        let: { sid: '$_id' },
        pipeline: [{ $match: usMatch }, { $group: { _id: '$type', n: { $sum: 1 } } }],
        as: 'counts',
      },
    },
    {
      $addFields: {
        teachCount: { $sum: { $map: { input: { $filter: { input: '$counts', cond: { $eq: ['$$this._id', 'teach'] } } }, in: '$$this.n' } } },
        learnCount: { $sum: { $map: { input: { $filter: { input: '$counts', cond: { $eq: ['$$this._id', 'learn'] } } }, in: '$$this.n' } } },
      },
    },
    { $addFields: { popularity: { $add: ['$teachCount', '$learnCount'] } } },
    ...(level ? [{ $match: { popularity: { $gt: 0 } } }] : []),
    { $sort: sortStage },
    {
      $facet: {
        items: [
          { $skip: skip },
          { $limit: limit },
          { $lookup: { from: 'categories', localField: 'category', foreignField: '_id', as: 'category' } },
          { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
          { $project: { counts: 0, nameLower: 0, __v: 0, 'category.__v': 0 } },
        ],
        total: [{ $count: 'n' }],
      },
    },
  ];
  const [result] = await Skill.aggregate(pipeline);
  res.json({ success: true, ...paginated(result.items, result.total[0]?.n || 0, { page, limit }) });
});

// GET /api/skills/:id
export const getSkill = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw ApiError.notFound('Skill not found');
  const skill = await Skill.findOne({ _id: req.params.id, isActive: true }).populate('category', 'name slug icon').lean();
  if (!skill) throw ApiError.notFound('Skill not found');
  const counts = await UserSkill.aggregate([
    { $match: { skill: skill._id } },
    { $group: { _id: { type: '$type', level: '$proficiencyLevel' }, n: { $sum: 1 } } },
  ]);
  const summary = { teach: 0, learn: 0, levels: { beginner: 0, intermediate: 0, advanced: 0 } };
  counts.forEach((c) => {
    summary[c._id.type] += c.n;
    if (c._id.type === 'teach') summary.levels[c._id.level] += c.n;
  });
  const related = await Skill.find({ category: skill.category?._id, _id: { $ne: skill._id }, isActive: true }).select('name').limit(8).lean();
  res.json({ success: true, skill, summary, related });
});

// GET /api/skills/:id/users?type=teach|learn&level=&page=
export const getSkillUsers = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw ApiError.notFound('Skill not found');
  const type = req.query.type === 'learn' ? 'learn' : 'teach';
  const { page, limit, skip } = getPagination(req.query, 9);
  const activeUsers = await User.distinct('_id', { status: 'active', role: 'user' });
  const filter = { skill: new mongoose.Types.ObjectId(req.params.id), type, user: { $in: activeUsers } };
  if (req.query.level) filter.proficiencyLevel = req.query.level;

  const [entries, total] = await Promise.all([
    UserSkill.find(filter)
      .populate('user', 'name profileImage bio location experienceLevel averageRating ratingCount points')
      .sort({ proficiencyLevel: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    UserSkill.countDocuments(filter),
  ]);
  const items = entries.filter((e) => e.user).map((e) => ({ ...e.user, proficiencyLevel: e.proficiencyLevel, notes: e.notes }));
  res.json({ success: true, ...paginated(items, total, { page, limit }) });
});

// GET /api/skills/suggest?q= — lightweight autocomplete
export const suggestSkills = asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const filter = { isActive: true };
  if (q) filter.nameLower = new RegExp(`^${escapeRegex(q.toLowerCase())}`);
  const skills = await Skill.find(filter).populate('category', 'name slug').sort({ name: 1 }).limit(10).lean();
  res.json({ success: true, skills });
});
