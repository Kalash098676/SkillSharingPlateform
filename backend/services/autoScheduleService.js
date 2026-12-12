/**
 * Automatic first-session booking.
 *
 * As soon as two members are matched (match confirmed, or exchange request accepted), the first study
 * session is booked straight into "scheduled" (Confirmed): both members already agreed to the match.
 * The time is the earliest 30-minute slot that is
 *   - at least 24 hours away,
 *   - inside BOTH members' weekly availability (weekday/weekend × mornings/afternoons/evenings),
 *     evaluated in each member's own timezone, for the whole session length, and
 *   - free of their other proposed/scheduled sessions,
 * searching up to 14 days ahead. Members without availability set are treated as flexible.
 * Either member can reschedule or cancel; the meeting room opens when the session is started.
 */
import { Session, Setting, User, Skill, ExchangeRequest } from '../models/index.js';
import { notify } from './notificationService.js';
import { emitToUser } from './socketState.js';
import config from '../config/env.js';

export const AUTO_SESSION_MINUTES = 60;
const LEAD_MS = 24 * 3600000;
const SEARCH_DAYS = 14;
const STEP_MS = 30 * 60000;

// Local-time windows behind each availability option: [startMinute, endMinute) of the day.
const WINDOWS = { mornings: [9 * 60, 12 * 60], afternoons: [13 * 60, 17 * 60], evenings: [18 * 60, 21 * 60] };
const ALL_SLOTS = ['weekday', 'weekend'].flatMap((d) => Object.keys(WINDOWS).map((w) => `${d}-${w}`));

const formatters = new Map();
function partsIn(date, timeZone) {
  const tz = timeZone || 'UTC';
  if (!formatters.has(tz)) {
    formatters.set(tz, new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }));
  }
  const p = Object.fromEntries(formatters.get(tz).formatToParts(date).map((x) => [x.type, x.value]));
  return { weekend: p.weekday === 'Sat' || p.weekday === 'Sun', minutes: Number(p.hour) * 60 + Number(p.minute) };
}

const safeTz = (tz) => {
  const fallback = config.defaultTimezone || 'UTC';
  try {
    const zone = tz || fallback;
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return zone;
  } catch {
    return 'UTC';
  }
};

/** Which availability slot (e.g. "weekday-evenings") fully contains [start, start+duration) for this member, if any. */
function slotFor(start, durationMin, member) {
  const s = partsIn(start, member.tz);
  const e = partsIn(new Date(start.getTime() + durationMin * 60000 - 60000), member.tz); // last minute of the session
  if (s.weekend !== e.weekend) return null;
  const day = s.weekend ? 'weekend' : 'weekday';
  for (const [name, [from, to]] of Object.entries(WINDOWS)) {
    const key = `${day}-${name}`;
    if (!member.slots.has(key)) continue;
    if (s.minutes >= from && e.minutes < to && e.minutes >= s.minutes) return key;
  }
  return null;
}

/**
 * Earliest common slot for two members. Returns { start, slot } or null.
 * `busy` is a list of [startMs, endMs) the members are already booked for.
 */
export function findCommonSlot(memberA, memberB, { from = new Date(Date.now() + LEAD_MS), durationMin = AUTO_SESSION_MINUTES, busy = [] } = {}) {
  // A member whose timezone isn't known yet (never logged in since the feature shipped) is assumed to
  // share the partner's timezone; DEFAULT_TIMEZONE (else UTC) if neither is known.
  const prep = (m, partner) => ({ tz: safeTz(m.timezone || partner.timezone), slots: new Set(m.availability?.length ? m.availability : ALL_SLOTS) });
  const a = prep(memberA, memberB);
  const b = prep(memberB, memberA);
  let t = Math.ceil(from.getTime() / STEP_MS) * STEP_MS;
  const end = t + SEARCH_DAYS * 86400000;
  for (; t < end; t += STEP_MS) {
    const start = new Date(t);
    const slotA = slotFor(start, durationMin, a);
    if (!slotA) continue;
    const slotB = slotFor(start, durationMin, b);
    if (!slotB) continue;
    const stop = t + durationMin * 60000;
    if (busy.some(([bs, be]) => t < be && stop > bs)) continue;
    return { start, slot: memberA.availability?.length ? slotA : slotB };
  }
  return null;
}

export const formatFor = (date, timeZone) =>
  `${new Intl.DateTimeFormat('en-US', { timeZone: safeTz(timeZone), weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(date)}`;

/**
 * Book the first session for a freshly matched exchange. Idempotent: does nothing if the exchange
 * already has a pending, scheduled or completed session, or if the admin turned the feature off.
 * Never throws (matching must not fail because of scheduling).
 */
export async function autoScheduleFirstSession(exchangeOrId, actor) {
  try {
    // Always work from the stored exchange (callers may hold a stale copy).
    const exchange = exchangeOrId && (await ExchangeRequest.findById(exchangeOrId._id ?? exchangeOrId));
    if (!exchange || exchange.status !== 'accepted') return null;
    const settings = await Setting.get();
    if (settings.autoScheduleFirstSession === false) return null;
    if (await Session.exists({ exchangeRequest: exchange._id, status: { $in: ['proposed', 'scheduled', 'completed'] } })) return null;

    const teacherId = exchange.sender?._id ?? exchange.sender;
    const learnerId = exchange.receiver?._id ?? exchange.receiver;
    const skillId = exchange.teachingSkill?._id ?? exchange.teachingSkill;
    const [teacher, learner, skill] = await Promise.all([
      User.findById(teacherId).select('name availability timezone').lean(),
      User.findById(learnerId).select('name availability timezone').lean(),
      Skill.findById(skillId).select('name').lean(),
    ]);
    if (!teacher || !learner || !skill) return null;

    const horizon = new Date(Date.now() + (SEARCH_DAYS + 2) * 86400000);
    const booked = await Session.find({
      status: { $in: ['proposed', 'scheduled'] },
      $or: [{ teacher: { $in: [teacherId, learnerId] } }, { learner: { $in: [teacherId, learnerId] } }],
      endDate: { $gt: new Date() },
      scheduledDate: { $lt: horizon },
    }).select('scheduledDate endDate').lean();
    const busy = booked.map((s) => [new Date(s.scheduledDate).getTime(), new Date(s.endDate).getTime()]);

    const found = findCommonSlot(teacher, learner, { busy });
    if (!found) {
      for (const u of [teacher, learner]) {
        await notify(u._id, {
          type: 'session_auto_scheduled',
          title: 'Pick a time for your first session',
          message: 'We couldn’t find a shared free time in the next two weeks. Schedule your first session manually, or update your availability.',
          link: '/sessions',
        });
      }
      return null;
    }

    // Re-check right before writing, in case a session was created meanwhile.
    if (await Session.exists({ exchangeRequest: exchange._id, status: { $in: ['proposed', 'scheduled', 'completed'] } })) return null;
    const slotLabel = found.slot.replace('-', ' ');
    const session = await Session.create({
      exchangeRequest: exchange._id,
      title: `${skill.name}: first session`.slice(0, 100),
      description: `Booked automatically when you matched, at a time you're both free (${slotLabel}). Reschedule if it doesn't suit you.`,
      teacher: teacherId,
      learner: learnerId,
      skill: skillId,
      scheduledDate: found.start,
      duration: AUTO_SESSION_MINUTES,
      status: 'scheduled',
      proposedBy: actor?._id ?? actor ?? teacherId,
      autoScheduled: true,
    });

    // Confirmed on creation: create its meeting now (status "scheduled", joinable once the session starts).
    try {
      const { ensureMeetingForSession } = await import('./meetingService.js');
      await ensureMeetingForSession(session);
    } catch (err) {
      console.error(`Could not create the meeting of session ${session._id}:`, err.message); // backfill retries later
    }

    const { onSessionScheduled } = await import('./matchService.js');
    await onSessionScheduled(session);

    for (const u of [teacher, learner]) {
      const partner = String(u._id) === String(teacherId) ? learner : teacher;
      const role = String(u._id) === String(teacherId) ? `You'll teach ${skill.name}` : `You'll learn ${skill.name}`;
      await notify(u._id, {
        type: 'session_auto_scheduled',
        title: `First session booked with ${partner.name} 📅`,
        message: `${formatFor(found.start, u.timezone)} · ${AUTO_SESSION_MINUTES} min. ${role}. The meeting room opens when the session starts.`.slice(0, 500),
        link: '/sessions',
      });
      emitToUser(u._id, 'session:updated', { id: session._id, status: session.status });
    }
    return session;
  } catch (err) {
    console.error('Auto-scheduling failed:', err.message);
    return null;
  }
}
