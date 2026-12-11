/**
 * Backfill for the two-sided match system. Idempotent: safe to run more than once.
 *
 *   node utils/migrateMatches.js            (npm run migrate:matches)
 *   node utils/migrateMatches.js --dry-run  report only, write nothing
 *
 * 1. Members: learningMode (from learningPreferences) and preferredCategories (from their skills) when unset.
 * 2. Sessions: completed sessions created before two-sided completion get startedAt and both confirmations.
 * 3. Matches: one match per member pair that already has exchange history, derived from the pair's open
 *    (else latest) exchange (pending → awaiting_confirmation, accepted → confirmed/active, completed, rejected, cancelled),
 *    scored with the current rule-based engine. Pairs that already have a match are left alone.
 * 4. Discover: fresh pending recommendations for active members (--discover=N members, default 80).
 */
import { pathToFileURL } from 'node:url';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { User, UserSkill, ExchangeRequest, Session, Match, Setting, pairKeyOf } from '../models/index.js';
import { buildProfile, getScorer, skillPopulate, CANDIDATE_FIELDS } from '../services/matchingService.js';
import { generateMatchesFor, expireMatches } from '../services/matchService.js';
import { ensureBaseData } from './seedData.js';

const DAY = 86400000;
const sid = (v) => String(v?._id ?? v);

function modeFrom(prefs = []) {
  const inPerson = prefs.includes('in-person');
  const remote = prefs.some((p) => ['video-call', 'text-chat', 'screen-sharing'].includes(p));
  return inPerson && remote ? 'both' : inPerson ? 'offline' : 'online';
}

const entry = (previousStatus, newStatus, { by, role = 'user', reason = '', at, metadata }) => ({
  _id: new mongoose.Types.ObjectId(),
  previousStatus,
  newStatus,
  ...(by ? { changedBy: by } : {}),
  changedByRole: role,
  reason,
  override: false,
  ...(metadata ? { metadata } : {}),
  changedAt: at,
});

async function backfillUsers(dry) {
  const users = await User.find({ role: 'user', $or: [{ learningMode: { $exists: false } }, { preferredCategories: { $size: 0 } }, { preferredCategories: { $exists: false } }] })
    .select('learningPreferences learningMode preferredCategories')
    .lean();
  if (!users.length) return 0;
  const skills = await UserSkill.find({ user: { $in: users.map((u) => u._id) } }).populate({ path: 'skill', select: 'category' }).select('user skill').lean();
  const cats = new Map();
  for (const s of skills) {
    if (!s.skill?.category) continue;
    const m = cats.get(sid(s.user)) || new Map();
    m.set(sid(s.skill.category), (m.get(sid(s.skill.category)) || 0) + 1);
    cats.set(sid(s.user), m);
  }
  const ops = users.map((u) => {
    const set = {};
    if (!u.learningMode) set.learningMode = modeFrom(u.learningPreferences);
    if (!u.preferredCategories?.length) {
      const top = [...(cats.get(sid(u._id)) || new Map()).entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c]) => new mongoose.Types.ObjectId(c));
      if (top.length) set.preferredCategories = top;
    }
    return Object.keys(set).length ? { updateOne: { filter: { _id: u._id }, update: { $set: set } } } : null;
  }).filter(Boolean);
  if (!dry && ops.length) await User.bulkWrite(ops);
  return ops.length;
}

async function backfillSessions(dry) {
  const filter = { status: 'completed', startedAt: { $exists: false } };
  const n = await Session.countDocuments(filter);
  if (!dry && n) {
    await Session.collection.updateMany(filter, [
      { $set: { startedAt: '$scheduledDate', startedBy: '$proposedBy', completionConfirmedBy: ['$teacher', '$learner'] } },
    ]);
  }
  return n;
}

async function backfillMatches(dry) {
  const settings = await Setting.get();
  const exchanges = await ExchangeRequest.find().sort({ createdAt: -1 }).lean();
  const latest = new Map();
  // One match per pair: its open exchange if it has one, otherwise its most recent exchange.
  const isOpen = (e) => ['pending', 'accepted'].includes(e.status);
  for (const ex of exchanges) {
    const key = pairKeyOf(ex.sender, ex.receiver);
    const cur = latest.get(key);
    if (!cur || (isOpen(ex) && !isOpen(cur))) latest.set(key, ex);
  }
  const existing = new Set(await Match.distinct('pairKey', { pairKey: { $in: [...latest.keys()] } }));
  const todo = [...latest.entries()].filter(([k]) => !existing.has(k));
  if (!todo.length || dry) return { created: 0, candidates: todo.length };

  // Profiles loaded once per member.
  const ids = [...new Set(todo.flatMap(([, ex]) => [sid(ex.sender), sid(ex.receiver)]))];
  const [users, skills] = await Promise.all([
    User.find({ _id: { $in: ids } }).select(CANDIDATE_FIELDS).lean(),
    UserSkill.find({ user: { $in: ids } }).populate(skillPopulate).lean(),
  ]);
  const skillsBy = new Map();
  for (const s of skills) skillsBy.set(sid(s.user), [...(skillsBy.get(sid(s.user)) || []), s]);
  const profile = new Map(users.map((u) => [sid(u._id), buildProfile(u, skillsBy.get(sid(u._id)) || [])]));

  const exIds = todo.map(([, ex]) => ex._id);
  const sessions = await Session.find({ exchangeRequest: { $in: exIds } }).select('exchangeRequest status scheduledDate startedAt completedAt').sort({ scheduledDate: 1 }).lean();
  const sessionsBy = new Map();
  for (const s of sessions) sessionsBy.set(sid(s.exchangeRequest), [...(sessionsBy.get(sid(s.exchangeRequest)) || []), s]);

  const scorer = getScorer();
  const docs = [];
  for (const [pairKey, ex] of todo) {
    const a = profile.get(sid(ex.sender));
    const b = profile.get(sid(ex.receiver));
    if (!a || !b) continue;
    const r = scorer.score(a, b);
    const created = ex.createdAt;
    const responded = ex.respondedAt || ex.updatedAt || created;
    const ss = sessionsBy.get(sid(ex._id)) || [];
    const started = ss.find((s) => s.startedAt || s.status === 'completed');
    const upcoming = ss.find((s) => ['scheduled', 'proposed'].includes(s.status) && s.scheduledDate > new Date());
    const doc = {
      _id: new mongoose.Types.ObjectId(),
      user1: ex.sender,
      user2: ex.receiver,
      pairKey,
      compatibilityScore: r.score,
      breakdown: r.breakdown,
      reasons: [...r.reasons, ...r.warnings.map((w) => `Note: ${w}`)],
      algorithm: 'rule-based-v2',
      matchedSkills: { user1Teaches: r.youCanTeach.map((s) => s._id), user2Teaches: r.theyCanTeach.map((s) => s._id) },
      user1Response: { status: 'accepted', respondedAt: created, reason: 'Sent an exchange request' },
      user2Response: { status: 'pending' },
      exchangeRequest: ex._id,
      session: { status: 'not_started' },
      statusHistory: [entry(null, 'pending', { by: ex.sender, reason: 'Exchange request sent', at: created }), entry('pending', 'awaiting_confirmation', { by: ex.sender, reason: 'Accepted via exchange request', at: created })],
      createdAt: created,
    };
    let status = 'awaiting_confirmation';
    let last = created;
    if (ex.status === 'pending') {
      doc.openPairKey = pairKey;
      doc.expiresAt = new Date(Math.max(Date.now(), created.getTime()) + settings.matchExpiryDays * DAY);
    } else if (ex.status === 'rejected') {
      status = 'rejected';
      last = responded;
      Object.assign(doc, { user2Response: { status: 'rejected', respondedAt: responded, reason: 'Declined the exchange request' }, rejectedBy: ex.receiver, rejectionReason: 'Exchange request declined' });
      doc.statusHistory.push(entry('awaiting_confirmation', 'rejected', { by: ex.receiver, reason: 'Exchange request declined', at: responded }));
    } else {
      // accepted / completed / cancelled-after-acceptance all passed through confirmation
      const wasAccepted = ex.status !== 'cancelled' || Boolean(ex.respondedAt);
      if (wasAccepted) {
        Object.assign(doc, { user2Response: { status: 'accepted', respondedAt: responded, reason: 'Accepted the exchange request' }, confirmedAt: responded, confirmedVia: 'exchange_request' });
        doc.statusHistory.push(entry('awaiting_confirmation', 'confirmed', { by: ex.receiver, reason: 'Exchange request accepted by both members', at: responded }));
        status = 'confirmed';
        last = responded;
        if (upcoming) doc.session = { status: 'scheduled', scheduledAt: upcoming.scheduledDate };
        if (started) {
          const at = started.startedAt || started.scheduledDate;
          doc.session = { ...doc.session, status: 'in_progress', startedAt: at };
          doc.statusHistory.push(entry('confirmed', 'active', { role: 'system', reason: 'First session started', at }));
          status = 'active';
          last = at;
        }
      }
      if (ex.status === 'completed') {
        const at = ex.completedAt || ex.updatedAt;
        doc.session = { ...doc.session, status: 'completed', completedAt: at };
        doc.statusHistory.push(entry(status, 'completed', { role: 'system', reason: 'Both members completed the exchange', at }));
        status = 'completed';
        last = at;
      } else if (ex.status === 'cancelled') {
        const at = ex.updatedAt;
        Object.assign(doc, { cancelledBy: ex.sender, cancellationReason: wasAccepted ? 'Exchange ended by a participant' : 'Exchange request withdrawn' });
        doc.statusHistory.push(entry(status, 'cancelled', { by: ex.sender, reason: doc.cancellationReason, at }));
        status = 'cancelled';
        last = at;
      } else if (ex.status === 'accepted') {
        doc.openPairKey = pairKey;
      }
    }
    doc.status = status;
    doc.lastStatusUpdatedAt = last;
    doc.updatedAt = last;
    docs.push(doc);
  }
  for (let i = 0; i < docs.length; i += 500) {
    await Match.insertMany(docs.slice(i, i + 500), { ordered: false, timestamps: false }).catch((err) => {
      if (err.code !== 11000 && !err.writeErrors) throw err; // concurrent run created some pairs
    });
  }
  return { created: docs.length, candidates: todo.length };
}

async function generateDiscover(limit) {
  const members = await User.find({ role: 'user', status: 'active' }).select('_id').sort({ lastSeen: -1 }).limit(limit).lean();
  let created = 0;
  for (const m of members) created += await generateMatchesFor(m._id, { force: true, max: 6 });
  return created;
}

export async function migrateMatches({ dry = false, discover = 80, log = console.log } = {}) {
  const users = await backfillUsers(dry);
  log(`  members backfilled (learning mode / categories): ${users}`);
  const sessions = await backfillSessions(dry);
  log(`  completed sessions given start + both confirmations: ${sessions}`);
  const m = await backfillMatches(dry);
  log(`  matches derived from exchange history: ${dry ? `${m.candidates} pairs would be created` : m.created}`);
  if (!dry && discover > 0) {
    const n = await generateDiscover(discover);
    log(`  new pending recommendations generated: ${n}`);
    const expired = await expireMatches();
    if (expired) log(`  matches past their expiry date marked expired: ${expired}`);
  }
}

// CLI
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dry = process.argv.includes('--dry-run');
  const arg = process.argv.find((a) => a.startsWith('--discover='));
  try {
    await connectDB();
    if (!dry) await ensureBaseData(); // also removes the legacy match cache and its old unique index
    console.log(dry ? 'Match migration (dry run):' : 'Match migration:');
    await migrateMatches({ dry, discover: arg ? Number(arg.split('=')[1]) : 80 });
    const byStatus = await Match.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }, { $sort: { _id: 1 } }]);
    console.log('Matches by status:', Object.fromEntries(byStatus.map((s) => [s._id, s.n])));
  } catch (err) {
    console.error('Migration failed:', err);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}
