import { Match, UserSkill, Session, Conversation, pairKeyOf } from '../models/index.js';
import asyncHandler from '../utils/asyncHandler.js';
import ApiError from '../utils/ApiError.js';
import { sameId, isValidId } from '../utils/helpers.js';
import { isOnline } from '../services/socketState.js';
import { weightsFor, getActiveScorer } from '../services/matchingService.js';
import {
  generateMatchesFor, respondToMatch, withdrawMatch, requestCancellation, respondToCancellation,
  populateMatch, sideOf, MATCH_LABEL,
} from '../services/matchService.js';

const TABS = {
  discover: (uid) => ({ status: 'pending', $or: [{ user1: uid }, { user2: uid }] }),
  awaiting: (uid) => ({ status: 'awaiting_confirmation', $or: [{ user1: uid, 'user1Response.status': 'pending' }, { user2: uid, 'user2Response.status': 'pending' }] }),
  pending: (uid) => ({ status: 'awaiting_confirmation', $or: [{ user1: uid, 'user1Response.status': 'accepted' }, { user2: uid, 'user2Response.status': 'accepted' }] }),
  confirmed: (uid) => ({ status: 'confirmed', $or: [{ user1: uid }, { user2: uid }] }),
  active: (uid) => ({ status: 'active', $or: [{ user1: uid }, { user2: uid }] }),
  completed: (uid) => ({ status: 'completed', $or: [{ user1: uid }, { user2: uid }] }),
  closed: (uid) => ({ status: { $in: ['rejected', 'cancelled', 'expired'] }, $or: [{ user1: uid }, { user2: uid }] }),
};

function messageFor(m, mine, theirs, otherName) {
  switch (m.status) {
    case 'pending': return 'New match. Accept to let them know you’re interested.';
    case 'awaiting_confirmation': return mine === 'accepted' ? 'Waiting for the other user to confirm.' : `${otherName} accepted. Confirm to start exchanging skills.`;
    case 'confirmed': return 'Match Confirmed!';
    case 'active': return 'Skill exchange in progress.';
    case 'completed': return 'Exchange completed.';
    case 'rejected': return theirs === 'rejected' ? 'This match was declined.' : mine === 'rejected' ? 'You declined this match.' : 'This match was declined.';
    case 'cancelled': return 'This match was cancelled.';
    case 'expired': return 'This match expired without a response.';
    default: return '';
  }
}

/** Shape a match from the viewer's side: their response, the other member, who teaches what, allowed actions. */
export function viewFor(m, uid, extra = {}) {
  const side = sideOf(m, uid);
  const other = side === 'user1' ? 'user2' : 'user1';
  const mine = m[`${side}Response`]?.status || 'pending';
  const theirs = m[`${other}Response`]?.status || 'pending';
  const otherUser = m[other];
  const cr = m.cancellationRequest?.by ? { byMe: sameId(m.cancellationRequest.by, uid), by: m.cancellationRequest.by, reason: m.cancellationRequest.reason, at: m.cancellationRequest.at } : null;

  const actions = [];
  if (['pending', 'awaiting_confirmation'].includes(m.status) && mine === 'pending') actions.push('accept', 'reject');
  if (m.status === 'awaiting_confirmation' && mine === 'accepted') actions.push('withdraw');
  if (['confirmed', 'active'].includes(m.status)) {
    actions.push('open_exchange');
    if (!cr) actions.push('request_cancel');
    else if (cr.byMe) actions.push('withdraw_cancel');
    else actions.push('respond_cancel');
  }

  // Last response shown on cards: whichever member responded most recently.
  const responses = [
    { who: 'you', status: mine, at: m[`${side}Response`]?.respondedAt },
    { who: 'them', status: theirs, at: m[`${other}Response`]?.respondedAt },
  ].filter((r) => r.at).sort((a, b) => new Date(b.at) - new Date(a.at));

  return {
    _id: m._id,
    status: m.status,
    statusLabel: MATCH_LABEL[m.status],
    compatibilityScore: m.compatibilityScore,
    algorithm: m.algorithm || 'rule-based-v2',
    breakdown: m.breakdown,
    reasons: m.reasons,
    createdAt: m.createdAt,
    expiresAt: m.expiresAt,
    confirmedAt: m.confirmedAt,
    confirmedVia: m.confirmedVia,
    adminConfirmed: m.confirmedVia === 'admin_override',
    myResponse: { status: mine, respondedAt: m[`${side}Response`]?.respondedAt },
    theirResponse: { status: theirs, respondedAt: m[`${other}Response`]?.respondedAt },
    lastResponse: responses[0] || null,
    other: otherUser && { ...otherUser, online: isOnline(otherUser._id) },
    youCanTeach: m.matchedSkills?.[`${side}Teaches`] || [],
    theyCanTeach: m.matchedSkills?.[`${other}Teaches`] || [],
    exchange: m.exchangeRequest || null,
    session: m.session,
    cancellationRequest: cr,
    rejectionReason: m.rejectionReason,
    cancellationReason: m.cancellationReason,
    message: messageFor(m, mine, theirs, otherUser?.name || 'They'),
    actions,
    ...extra,
  };
}

async function attachSkills(views) {
  const ids = views.map((v) => v.other?._id).filter(Boolean);
  const skills = await UserSkill.find({ user: { $in: ids } }).populate('skill', 'name').select('user skill type proficiencyLevel').lean();
  const by = new Map();
  for (const s of skills) {
    if (!s.skill) continue;
    const k = String(s.user);
    if (!by.has(k)) by.set(k, { teach: [], learn: [] });
    by.get(k)[s.type].push({ _id: s.skill._id, name: s.skill.name, proficiencyLevel: s.proficiencyLevel });
  }
  views.forEach((v) => {
    const s = by.get(String(v.other?._id)) || { teach: [], learn: [] };
    v.otherSkills = s;
  });
  return views;
}

// GET /api/matches?tab=discover|awaiting|pending|confirmed|active|completed|closed&...
export const listMatches = asyncHandler(async (req, res) => {
  const uid = req.user._id;
  const tab = TABS[req.query.tab] ? req.query.tab : 'discover';
  if (tab === 'discover') await generateMatchesFor(uid, { force: req.query.refresh === '1' });

  const [docs, counts] = await Promise.all([
    populateMatch(Match.find(TABS[tab](uid)).select('-statusHistory').sort(tab === 'discover' ? { compatibilityScore: -1, createdAt: -1 } : { lastStatusUpdatedAt: -1, updatedAt: -1 }).limit(200)).lean(),
    Promise.all(Object.entries(TABS).map(async ([k, f]) => [k, await Match.countDocuments(f(uid))])),
  ]);
  let views = docs.map((m) => viewFor(m, uid));

  // Discover filters (applied to the other member / matched skills)
  const { category, experienceLevel, availability, learningMode, minScore } = req.query;
  if (category) views = views.filter((v) => [...v.youCanTeach, ...v.theyCanTeach].some((s) => s.category?.slug === category || String(s.category?._id) === category));
  if (experienceLevel) views = views.filter((v) => v.other?.experienceLevel === experienceLevel);
  if (availability) views = views.filter((v) => v.other?.availability?.includes(availability));
  if (learningMode) views = views.filter((v) => [learningMode, 'both'].includes(v.other?.learningMode) || learningMode === 'both');
  if (Number(minScore)) views = views.filter((v) => v.compatibilityScore >= Number(minScore));

  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 12, 1), 50);
  const total = views.length;
  const items = await attachSkills(views.slice((page - 1) * limit, page * limit));
  res.json({ success: true, tab, counts: Object.fromEntries(counts), weights: (await getActiveScorer()).weights, items, pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } });
});

// POST /api/matches/generate — "Find more matches"
export const generateMore = asyncHandler(async (req, res) => {
  const pending = await Match.countDocuments(TABS.discover(req.user._id));
  const created = await generateMatchesFor(req.user._id, { force: true, max: Math.min(pending + 6, 40) });
  res.json({ success: true, created, message: created ? `${created} new match${created > 1 ? 'es' : ''} found` : 'No new matches right now. Add more skills or check back later.' });
});

// GET /api/matches/:id
export const getMatch = asyncHandler(async (req, res) => {
  if (!isValidId(req.params.id)) throw ApiError.notFound('Match not found');
  const m = await populateMatch(Match.findById(req.params.id)).lean();
  if (!m || !sideOf(m, req.user._id)) throw ApiError.notFound('Match not found');
  const [sessions, conversation] = await Promise.all([
    m.exchangeRequest
      ? Session.find({ exchangeRequest: m.exchangeRequest._id })
        .populate([{ path: 'teacher learner proposedBy startedBy', select: 'name profileImage' }, { path: 'skill', select: 'name' }, { path: 'notes.author feedback.user', select: 'name profileImage' }, { path: 'meeting', select: 'roomId status participantState.user participantState.inRoom' }])
        .sort({ scheduledDate: 1 })
        .lean()
      : [],
    Conversation.findOne({ pairKey: pairKeyOf(m.user1._id, m.user2._id) }).select('_id').lean(),
  ]);
  const [view] = await attachSkills([viewFor(m, req.user._id, { history: m.statusHistory, sessions, conversationId: conversation?._id || null, weights: weightsFor(m.algorithm) })]);
  res.json({ success: true, match: view });
});

const respond = (fn) =>
  asyncHandler(async (req, res) => {
    const m = await fn(req);
    res.json({ success: true, match: viewFor(m.toObject ? m.toObject() : m, req.user._id) });
  });

export const acceptMatch = respond((req) => respondToMatch(req.params.id, req.user, 'accept'));
export const rejectMatch = respond((req) => respondToMatch(req.params.id, req.user, 'reject', req.body.reason || ''));
export const withdraw = respond((req) => withdrawMatch(req.params.id, req.user, req.body.reason || ''));
export const cancelRequest = respond((req) => requestCancellation(req.params.id, req.user, req.body.reason));
export const answerCancelRequest = respond((req) => respondToCancellation(req.params.id, req.user, req.body.approve === true));
