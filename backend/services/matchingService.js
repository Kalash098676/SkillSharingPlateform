/**
 * SkillBridge matching engine.
 *
 * A TRANSPARENT, RULE-BASED compatibility score (not a machine-learning model). Every point is
 * explainable and returned as `breakdown` + plain-English `reasons`. The score is symmetric:
 * both members of a pair see the same number.
 *
 * Scoring (max 100):
 *   1. Mutual exchange .............. 35  (both can teach each other: 35, one direction only: 15)
 *   2. Skill coverage ............... 15  (how many offered/wanted skills line up, and how much of each wish list is covered)
 *   3. Proficiency fit .............. 15  (teacher at or above the learner's level)
 *   4. Learning preferences ......... 10  (online/offline mode compatibility 6 + shared methods 4)
 *   5. Availability overlap ......... 15
 *   6. Interests & categories ....... 10  (shared interests 5 + preferred collaboration categories 5)
 *
 * Extension point: implement another scorer with the same `score(a, b)` signature (e.g. one that calls
 * an external AI API for semantic skill similarity) and return it from getScorer().
 */
import { User, UserSkill } from '../models/index.js';

export const WEIGHTS = { mutual: 35, coverage: 15, proficiency: 15, learningStyle: 10, availability: 15, interests: 10 };
const LEVEL_RANK = { beginner: 1, intermediate: 2, advanced: 3 };

const sid = (s) => String(s?._id ?? s);
const names = (list) => list.map((p) => p.skill.name).join(', ');
const humanize = (s) => String(s).replace(/-/g, ' ');

function overlap(a = [], b = []) {
  if (!a.length || !b.length) return { ratio: null, shared: [] };
  const setB = new Set(b.map((x) => String(x).toLowerCase()));
  const shared = [...new Set(a.map((x) => String(x).toLowerCase()))].filter((x) => setB.has(x));
  return { ratio: shared.length / Math.min(a.length, b.length), shared };
}

function modeFit(a = 'online', b = 'online') {
  if (a === b) return { points: 6, label: a === 'both' ? 'online or in person' : a === 'offline' ? 'in person' : 'online' };
  if (a === 'both' || b === 'both') return { points: 5, label: a === 'both' ? (b === 'offline' ? 'in person' : 'online') : a === 'offline' ? 'in person' : 'online' };
  return { points: 0, label: null }; // online-only vs offline-only
}

export const ruleBasedScorer = {
  name: 'rule-based-v2',

  /** a, b: profiles from buildProfile(). Returns a symmetric score plus a's view of the skills. */
  score(a, b) {
    const reasons = [];
    const warnings = [];

    const bTeachesA = a.learn
      .filter((l) => b.teach.has(sid(l.skill)))
      .map((l) => ({ skill: l.skill, teacherLevel: b.teach.get(sid(l.skill)).proficiencyLevel, learnerLevel: l.proficiencyLevel }));
    const aTeachesB = b.learn
      .filter((l) => a.teach.has(sid(l.skill)))
      .map((l) => ({ skill: l.skill, teacherLevel: a.teach.get(sid(l.skill)).proficiencyLevel, learnerLevel: l.proficiencyLevel }));

    // 1. Mutual exchange
    let mutual = 0;
    if (bTeachesA.length && aTeachesB.length) {
      mutual = WEIGHTS.mutual;
      reasons.push(`Two-way exchange: ${names(bTeachesA)} ⇄ ${names(aTeachesB)}`);
    } else if (bTeachesA.length || aTeachesB.length) {
      mutual = 15;
      reasons.push(bTeachesA.length ? `One-way: they can teach ${names(bTeachesA)}` : `One-way: they want to learn ${names(aTeachesB)}`);
    }

    // 2. Skill coverage: matched pairs (up to 4) and how much of each wish list is covered
    const pairs = [...bTeachesA, ...aTeachesB];
    const aCovered = a.learn.length ? bTeachesA.length / a.learn.length : 0;
    const bCovered = b.learn.length ? aTeachesB.length / b.learn.length : 0;
    const coverage = Math.round(Math.min(pairs.length, 4) / 4 * 7 + ((aCovered + bCovered) / 2) * 8);
    if (pairs.length >= 3) reasons.push(`${pairs.length} skills line up between you`);

    // 3. Proficiency fit
    let proficiency = 0;
    if (pairs.length) {
      const fit = pairs.reduce((sum, p) => {
        const diff = LEVEL_RANK[p.teacherLevel] - LEVEL_RANK[p.learnerLevel];
        return sum + (diff >= 1 ? 1 : diff === 0 ? 0.6 : 0.25);
      }, 0) / pairs.length;
      proficiency = Math.round(fit * WEIGHTS.proficiency);
      if (fit >= 0.8) reasons.push('Each teacher is above the learner’s level');
      else if (fit < 0.5) warnings.push('Some teachers are below the learner’s current level');
    }

    // 4. Learning preferences: mode (online/offline/both) + shared methods
    const mode = modeFit(a.user.learningMode, b.user.learningMode);
    const methods = overlap(a.user.learningPreferences, b.user.learningPreferences);
    const learningStyle = mode.points + Math.round(Math.min(1, methods.ratio || 0) * 4);
    if (mode.label) reasons.push(`Both can meet ${mode.label}`);
    else warnings.push('One prefers online and the other in-person sessions');
    if (methods.shared.length) reasons.push(`Both like ${methods.shared.slice(0, 2).map(humanize).join(' & ')}`);

    // 5. Availability
    const avail = overlap(a.user.availability, b.user.availability);
    let availability = 5; // unknown: small neutral credit
    if (avail.ratio !== null) {
      availability = Math.round(Math.min(1, avail.ratio) * WEIGHTS.availability);
      if (avail.shared.length) reasons.push(`Both free ${avail.shared.slice(0, 2).map(humanize).join(' & ')}`);
      else warnings.push('No overlapping availability yet');
    }

    // 6. Interests & preferred categories
    const interests = overlap(a.user.interests, b.user.interests);
    const matchedCats = new Set(pairs.map((p) => sid(p.skill.category)));
    const prefCats = [...(a.user.preferredCategories || []), ...(b.user.preferredCategories || [])].map(sid);
    const catHits = prefCats.filter((c) => matchedCats.has(c)).length;
    const interestScore = Math.round(Math.min(1, interests.ratio || 0) * 5) + Math.min(5, catHits * 3);
    if (interests.shared.length) reasons.push(`Shared interests: ${interests.shared.slice(0, 3).join(', ')}`);
    if (catHits) reasons.push('In a category you both want to collaborate in');

    const breakdown = { mutual, coverage, proficiency, learningStyle, availability, interests: interestScore };
    const score = Math.min(100, Object.values(breakdown).reduce((s, n) => s + n, 0));

    return {
      score,
      breakdown,
      reasons,
      warnings,
      isMutual: bTeachesA.length > 0 && aTeachesB.length > 0,
      theyCanTeach: bTeachesA.map((p) => p.skill),
      youCanTeach: aTeachesB.map((p) => p.skill),
      sharedAvailability: avail.shared,
    };
  },
};

export function getScorer() {
  // Future: if (process.env.MATCH_PROVIDER === 'ai') return aiScorer;
  return ruleBasedScorer;
}

export const skillPopulate = { path: 'skill', select: 'name category isActive', populate: { path: 'category', select: 'name slug' } };
export const CANDIDATE_FIELDS =
  'name profileImage bio location interests availability experienceLevel learningPreferences learningMode preferredCategories languages averageRating ratingCount points status role';

export function buildProfile(user, userSkills) {
  const teach = new Map();
  const learn = [];
  for (const us of userSkills) {
    if (!us.skill || us.skill.isActive === false) continue;
    if (us.type === 'teach') teach.set(sid(us.skill), us);
    else learn.push(us);
  }
  return { user, teach, learn };
}

export async function loadProfile(userId) {
  const [user, skills] = await Promise.all([
    User.findById(userId).select(CANDIDATE_FIELDS).lean(),
    UserSkill.find({ user: userId }).populate(skillPopulate).lean(),
  ]);
  return user ? buildProfile(user, skills) : null;
}

/** Score two members (symmetric). Returns null if either is missing. */
export async function scorePair(aId, bId) {
  const [a, b] = await Promise.all([loadProfile(aId), loadProfile(bId)]);
  if (!a || !b) return null;
  return getScorer().score(a, b);
}

/**
 * Ranked candidates for a member, highest compatibility first.
 * filters: { category (slug or id), experienceLevel, availability, learningMode, minScore, limit, excludeIds }
 */
export async function getRecommendations(userId, filters = {}) {
  const me = await loadProfile(userId);
  if (!me) return { matches: [], needsSkills: true };
  const teachIds = [...me.teach.keys()];
  const learnIds = me.learn.map((l) => sid(l.skill));
  if (!teachIds.length && !learnIds.length) return { matches: [], needsSkills: true };

  // Candidates must overlap in at least one direction.
  const candidateIds = await UserSkill.distinct('user', {
    user: { $ne: me.user._id },
    $or: [
      { type: 'teach', skill: { $in: learnIds } },
      { type: 'learn', skill: { $in: teachIds } },
    ],
  });
  const exclude = new Set((filters.excludeIds || []).map(String));
  const userQuery = { _id: { $in: candidateIds.filter((id) => !exclude.has(String(id))) }, status: 'active', role: 'user' };
  if (filters.experienceLevel) userQuery.experienceLevel = filters.experienceLevel;
  if (filters.availability) userQuery.availability = filters.availability;
  if (filters.learningMode) userQuery.learningMode = filters.learningMode === 'both' ? 'both' : { $in: [filters.learningMode, 'both'] };

  const candidates = await User.find(userQuery).select(CANDIDATE_FIELDS).lean();
  const theirSkills = await UserSkill.find({ user: { $in: candidates.map((c) => c._id) } }).populate(skillPopulate).lean();
  const byUser = new Map();
  for (const us of theirSkills) {
    const k = String(us.user);
    if (!byUser.has(k)) byUser.set(k, []);
    byUser.get(k).push(us);
  }

  const scorer = getScorer();
  let results = candidates.map((candidate) => {
    const profile = buildProfile(candidate, byUser.get(String(candidate._id)) || []);
    return {
      user: candidate,
      profile,
      skillsOffered: [...profile.teach.values()].map((us) => ({ ...us.skill, proficiencyLevel: us.proficiencyLevel })),
      skillsWanted: profile.learn.map((us) => ({ ...us.skill, proficiencyLevel: us.proficiencyLevel })),
      ...scorer.score(me, profile),
    };
  });
  results = results.filter((r) => r.theyCanTeach.length || r.youCanTeach.length);

  if (filters.category) {
    const c = String(filters.category);
    results = results.filter((r) =>
      [...r.theyCanTeach, ...r.youCanTeach].some((s) => s.category && (s.category.slug === c || sid(s.category) === c))
    );
  }
  const minScore = Number(filters.minScore) || 0;
  if (minScore) results = results.filter((r) => r.score >= minScore);

  results.sort((x, y) => y.score - x.score || (y.user.averageRating || 0) - (x.user.averageRating || 0));
  return { me, matches: results.slice(0, Math.min(Number(filters.limit) || 50, 200)), algorithm: scorer.name, weights: WEIGHTS };
}
