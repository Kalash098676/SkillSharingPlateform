/**
 * SkillBridge matching engine.
 *
 * TRANSPARENT, RULE-BASED compatibility scores (not a machine-learning model). Every point is
 * explainable and returned as `breakdown` + plain-English `reasons`. Scores are symmetric:
 * both members of a pair see the same number.
 *
 * Six factors, each measured as a fraction 0..1 and multiplied by the algorithm's weight (weights sum to 100):
 *   mutual ......... both can teach each other (1), one direction only (≈0.43)
 *   coverage ....... how many offered/wanted skills line up, and how much of each wish list is covered
 *   proficiency .... teacher at or above the learner's level
 *   learningStyle .. online/offline mode compatibility + shared learning methods
 *   availability ... overlapping weekly time slots
 *   interests ...... shared interests + preferred collaboration categories
 *
 * Algorithm types (admin picks one in Settings; each match stores the algorithm that scored it):
 *   rule-based-v2 ... Balanced: the original weights
 *   skill-first ..... Prioritises skill fit and teacher level
 *   schedule-first .. Prioritises shared availability; pairs with known but non-overlapping schedules are not matched
 *   related-skills .. Balanced weights, and also matches related skills in the same category
 *                     (e.g. wants React, partner teaches JavaScript) at partial credit
 *
 * Extension point: add an entry to ALGORITHMS (or a scorer with the same `score(a, b)` signature, e.g. one
 * that calls an AI API for semantic skill similarity).
 */
import { User, UserSkill, Skill, Setting } from '../models/index.js';

const BALANCED = { mutual: 35, coverage: 15, proficiency: 15, learningStyle: 10, availability: 15, interests: 10 };

export const ALGORITHMS = {
  'rule-based-v2': {
    label: 'Balanced',
    description: 'All factors weighted evenly: two-way exchange, skill coverage, teacher level, learning style, availability and interests.',
    weights: BALANCED,
  },
  'skill-first': {
    label: 'Skill-first',
    description: 'Prioritises exact skill fit and teachers above the learner’s level. Best when learning quality matters most.',
    weights: { mutual: 40, coverage: 25, proficiency: 20, learningStyle: 5, availability: 5, interests: 5 },
  },
  'schedule-first': {
    label: 'Schedule-first',
    description: 'Prioritises shared weekly availability, so auto-scheduled sessions land at times both can attend. Pairs whose known schedules never overlap are not matched.',
    weights: { mutual: 30, coverage: 10, proficiency: 10, learningStyle: 15, availability: 30, interests: 5 },
    requireSharedAvailability: true,
  },
  'related-skills': {
    label: 'Related skills',
    description: 'Balanced weights, and also matches related skills in the same category (e.g. React ↔ JavaScript) at partial credit. Finds more matches in small communities.',
    weights: BALANCED,
    related: true,
  },
};
export const DEFAULT_ALGORITHM = 'rule-based-v2';

/** Weights of the default algorithm (kept for backwards compatibility). */
export const WEIGHTS = BALANCED;
export const weightsFor = (algorithm) => (ALGORITHMS[algorithm] || ALGORITHMS[DEFAULT_ALGORITHM]).weights;
export const algorithmList = () => Object.entries(ALGORITHMS).map(([id, a]) => ({ id, label: a.label, description: a.description, weights: a.weights }));

const LEVEL_RANK = { beginner: 1, intermediate: 2, advanced: 3 };
const RELATED_CREDIT = 0.5; // a related-skill pair counts half as much as an exact one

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

/**
 * What `teacher` can teach `learner`: exact skill matches, plus (if `related`) a same-category skill the
 * teacher offers for each wish the teacher can't cover exactly. `skill` is always the teacher's skill.
 */
function teachable(learner, teacher, related) {
  const exact = learner.learn
    .filter((l) => teacher.teach.has(sid(l.skill)))
    .map((l) => ({ skill: l.skill, teacherLevel: teacher.teach.get(sid(l.skill)).proficiencyLevel, learnerLevel: l.proficiencyLevel, weight: 1 }));
  if (!related) return exact;
  const used = new Set(exact.map((p) => sid(p.skill)));
  const extra = [];
  for (const l of learner.learn) {
    if (teacher.teach.has(sid(l.skill)) || !l.skill.category) continue;
    const cat = sid(l.skill.category);
    const alt = [...teacher.teach.values()].find((t) => t.skill.category && sid(t.skill.category) === cat && !used.has(sid(t.skill)));
    if (!alt) continue;
    used.add(sid(alt.skill));
    extra.push({ skill: alt.skill, wanted: l.skill, teacherLevel: alt.proficiencyLevel, learnerLevel: l.proficiencyLevel, weight: RELATED_CREDIT, related: true });
  }
  return [...exact, ...extra];
}

export function createScorer(name) {
  const algo = ALGORITHMS[name] || ALGORITHMS[DEFAULT_ALGORITHM];
  const W = algo.weights;
  return {
    name: ALGORITHMS[name] ? name : DEFAULT_ALGORITHM,
    label: algo.label,
    weights: W,
    related: Boolean(algo.related),

    /** a, b: profiles from buildProfile(). Returns a symmetric score plus a's view of the skills. */
    score(a, b) {
      const reasons = [];
      const warnings = [];
      const bTeachesA = teachable(a, b, algo.related);
      const aTeachesB = teachable(b, a, algo.related);
      const credit = (list) => list.reduce((s, p) => s + p.weight, 0);
      const exactOnly = (list) => list.filter((p) => !p.related);

      // 1. Mutual exchange (a direction covered only by related skills earns 70% of its share)
      const dir = (list) => (exactOnly(list).length ? 1 : list.length ? 0.7 : 0);
      const dA = dir(bTeachesA);
      const dB = dir(aTeachesB);
      const mutualF = dA && dB ? (dA + dB) / 2 : (Math.max(dA, dB) * 15) / 35;
      if (dA && dB) reasons.push(`Two-way exchange: ${names(bTeachesA)} ⇄ ${names(aTeachesB)}`);
      else if (dA || dB) reasons.push(dA ? `One-way: they can teach ${names(bTeachesA)}` : `One-way: they want to learn ${names(aTeachesB)}`);
      for (const p of [...bTeachesA, ...aTeachesB].filter((x) => x.related).slice(0, 2)) {
        reasons.push(`Related skills: ${p.skill.name} for ${p.wanted.name}`);
      }

      // 2. Skill coverage: matched pairs (up to 4) and how much of each wish list is covered
      const pairs = [...bTeachesA, ...aTeachesB];
      const pairCredit = credit(pairs);
      const aCovered = a.learn.length ? Math.min(1, credit(bTeachesA) / a.learn.length) : 0;
      const bCovered = b.learn.length ? Math.min(1, credit(aTeachesB) / b.learn.length) : 0;
      const coverageF = ((Math.min(pairCredit, 4) / 4) * 7 + ((aCovered + bCovered) / 2) * 8) / 15;
      if (pairs.length >= 3) reasons.push(`${pairs.length} skills line up between you`);

      // 3. Proficiency fit
      let proficiencyF = 0;
      if (pairs.length) {
        proficiencyF = pairs.reduce((sum, p) => {
          const diff = LEVEL_RANK[p.teacherLevel] - LEVEL_RANK[p.learnerLevel];
          return sum + (diff >= 1 ? 1 : diff === 0 ? 0.6 : 0.25);
        }, 0) / pairs.length;
        if (proficiencyF >= 0.8) reasons.push('Each teacher is above the learner’s level');
        else if (proficiencyF < 0.5) warnings.push('Some teachers are below the learner’s current level');
      }

      // 4. Learning preferences: mode (online/offline/both) + shared methods
      const mode = modeFit(a.user.learningMode, b.user.learningMode);
      const methods = overlap(a.user.learningPreferences, b.user.learningPreferences);
      const styleF = (mode.points + Math.min(1, methods.ratio || 0) * 4) / 10;
      if (mode.label) reasons.push(`Both can meet ${mode.label}`);
      else warnings.push('One prefers online and the other in-person sessions');
      if (methods.shared.length) reasons.push(`Both like ${methods.shared.slice(0, 2).map(humanize).join(' & ')}`);

      // 5. Availability
      const avail = overlap(a.user.availability, b.user.availability);
      let availF = 1 / 3; // unknown: small neutral credit
      if (avail.ratio !== null) {
        availF = Math.min(1, avail.ratio);
        if (avail.shared.length) reasons.push(`Both free ${avail.shared.slice(0, 2).map(humanize).join(' & ')}`);
        else warnings.push('No overlapping availability yet');
      }

      // 6. Interests & preferred categories
      const interests = overlap(a.user.interests, b.user.interests);
      const matchedCats = new Set(pairs.map((p) => sid(p.skill.category)));
      const prefCats = [...(a.user.preferredCategories || []), ...(b.user.preferredCategories || [])].map(sid);
      const catHits = prefCats.filter((c) => matchedCats.has(c)).length;
      const interestsF = (Math.min(1, interests.ratio || 0) * 5 + Math.min(5, catHits * 3)) / 10;
      if (interests.shared.length) reasons.push(`Shared interests: ${interests.shared.slice(0, 3).join(', ')}`);
      if (catHits) reasons.push('In a category you both want to collaborate in');

      const breakdown = {
        mutual: Math.round(mutualF * W.mutual),
        coverage: Math.round(coverageF * W.coverage),
        proficiency: Math.round(proficiencyF * W.proficiency),
        learningStyle: Math.round(styleF * W.learningStyle),
        availability: Math.round(availF * W.availability),
        interests: Math.round(interestsF * W.interests),
      };
      const score = Math.min(100, Object.values(breakdown).reduce((s, n) => s + n, 0));

      // Schedule-first: never pair people whose known weekly schedules don't overlap.
      const excluded = Boolean(algo.requireSharedAvailability && avail.ratio !== null && !avail.shared.length);

      return {
        score,
        breakdown,
        reasons,
        warnings,
        excluded,
        algorithm: this.name,
        isMutual: bTeachesA.length > 0 && aTeachesB.length > 0,
        theyCanTeach: bTeachesA.map((p) => p.skill),
        youCanTeach: aTeachesB.map((p) => p.skill),
        sharedAvailability: avail.shared,
      };
    },
  };
}

/** Kept for backwards compatibility: the default (balanced) scorer. */
export const ruleBasedScorer = createScorer(DEFAULT_ALGORITHM);

/** Scorer for a given algorithm id (sync), defaulting to the balanced one. */
export function getScorer(name = DEFAULT_ALGORITHM) {
  return createScorer(name);
}

/** The algorithm the admin selected in Settings. */
export async function getActiveScorer() {
  const s = await Setting.get();
  return createScorer(s.matchAlgorithm || DEFAULT_ALGORITHM);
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
export async function scorePair(aId, bId, scorer) {
  const [a, b] = await Promise.all([loadProfile(aId), loadProfile(bId)]);
  if (!a || !b) return null;
  return (scorer || (await getActiveScorer())).score(a, b);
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

  const scorer = filters.scorer || (await getActiveScorer());
  // Candidates must overlap in at least one direction (by skill, or by category for the related-skills algorithm).
  let teachMatch = learnIds;
  let learnMatch = teachIds;
  if (scorer.related) {
    const catsOf = (list) => [...new Set(list.map((us) => us.skill?.category && sid(us.skill.category)).filter(Boolean))];
    const [relatedToLearn, relatedToTeach] = await Promise.all([
      Skill.distinct('_id', { category: { $in: catsOf(me.learn) } }),
      Skill.distinct('_id', { category: { $in: catsOf([...me.teach.values()]) } }),
    ]);
    teachMatch = [...learnIds, ...relatedToLearn.map(String)];
    learnMatch = [...teachIds, ...relatedToTeach.map(String)];
  }
  const candidateIds = await UserSkill.distinct('user', {
    user: { $ne: me.user._id },
    $or: [
      { type: 'teach', skill: { $in: teachMatch } },
      { type: 'learn', skill: { $in: learnMatch } },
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
  results = results.filter((r) => !r.excluded && (r.theyCanTeach.length || r.youCanTeach.length));

  if (filters.category) {
    const c = String(filters.category);
    results = results.filter((r) =>
      [...r.theyCanTeach, ...r.youCanTeach].some((s) => s.category && (s.category.slug === c || sid(s.category) === c))
    );
  }
  const minScore = Number(filters.minScore) || 0;
  if (minScore) results = results.filter((r) => r.score >= minScore);

  results.sort((x, y) => y.score - x.score || (y.user.averageRating || 0) - (x.user.averageRating || 0));
  return { me, matches: results.slice(0, Math.min(Number(filters.limit) || 50, 200)), algorithm: scorer.name, weights: scorer.weights };
}
