import { User, PointTransaction, Badge, UserBadge, Session, ExchangeRequest } from '../models/index.js';
import { notify } from './notificationService.js';
import { dayKey } from '../utils/helpers.js';

export const POINTS = {
  SESSION_LEARNED: 50,
  SESSION_TAUGHT: 50,
  EXCHANGE_COMPLETED: 100,
  STREAK_BONUS: 25, // awarded every 3 consecutive active days
};

/**
 * Award points exactly once per (user, refKey). Returns true if awarded.
 * The unique index on PointTransaction makes this safe against double-clicks and races.
 */
export async function awardPoints(userId, points, reason, refKey) {
  try {
    await PointTransaction.create({ user: userId, points, reason, refKey });
  } catch (err) {
    if (err.code === 11000) return false;
    throw err;
  }
  await User.updateOne({ _id: userId }, { $inc: { points } });
  return true;
}

/** Track consecutive days of learning activity and grant streak bonuses. */
export async function recordActivity(userId, date = new Date()) {
  const user = await User.findById(userId).select('streak');
  if (!user) return;
  const today = dayKey(date);
  const last = user.streak?.lastActiveDate;
  if (last === today) return;

  const yesterday = dayKey(new Date(new Date(date).getTime() - 86400000));
  const current = last === yesterday ? (user.streak.current || 0) + 1 : 1;
  user.streak = { current, longest: Math.max(current, user.streak?.longest || 0), lastActiveDate: today };
  await user.save();

  if (current >= 3 && current % 3 === 0) {
    const awarded = await awardPoints(userId, POINTS.STREAK_BONUS, 'streak_bonus', `streak:${today}`);
    if (awarded) {
      await notify(userId, {
        type: 'points',
        title: `🔥 ${current}-day learning streak!`,
        message: `You earned ${POINTS.STREAK_BONUS} bonus points for staying consistent.`,
        link: '/achievements',
      });
    }
  }
}

export async function getUserStats(userId) {
  const [sessionsTaught, sessionsLearned, exchangesCompleted, user] = await Promise.all([
    Session.countDocuments({ teacher: userId, status: 'completed' }),
    Session.countDocuments({ learner: userId, status: 'completed' }),
    ExchangeRequest.countDocuments({ status: 'completed', $or: [{ sender: userId }, { receiver: userId }] }),
    User.findById(userId).select('points').lean(),
  ]);
  return {
    sessionsTaught,
    sessionsLearned,
    sessionsCompleted: sessionsTaught + sessionsLearned,
    exchangesCompleted,
    points: user?.points || 0,
  };
}

/** Grant any badges whose criteria are now met. Returns newly earned badges. */
export async function evaluateBadges(userId) {
  const [badges, owned, stats] = await Promise.all([
    Badge.find().lean(),
    UserBadge.distinct('badgeId', { userId }),
    getUserStats(userId),
  ]);
  const ownedSet = new Set(owned.map(String));
  const earned = [];

  for (const badge of badges) {
    if (ownedSet.has(String(badge._id))) continue;
    if ((stats[badge.criteria.metric] || 0) < badge.criteria.threshold) continue;
    try {
      await UserBadge.create({ userId, badgeId: badge._id });
      earned.push(badge);
      await notify(userId, {
        type: 'badge',
        title: `🏅 Badge earned: ${badge.name}`,
        message: badge.description,
        link: '/achievements',
      });
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
  }
  return earned;
}
