import { Session, Setting } from '../models/index.js';
import { notify } from './notificationService.js';
import { sendEmail, emailLayout } from '../utils/email.js';
import { expireMatches } from './matchService.js';
import { notifySessionProposed } from './sessionNotifyService.js';
import config from '../config/env.js';

/** Notify both participants shortly before a scheduled session starts. */
export async function sendSessionReminders() {
  const settings = await Setting.get();
  const now = new Date();
  const horizon = new Date(now.getTime() + settings.reminderLeadMinutes * 60000);

  const sessions = await Session.find({
    status: 'scheduled',
    reminderSent: false,
    scheduledDate: { $gt: now, $lte: horizon },
  })
    .populate('teacher learner', 'name email')
    .populate('skill', 'name');

  for (const s of sessions) {
    // Claim the reminder atomically so multiple server instances don't double-send.
    const claimed = await Session.updateOne({ _id: s._id, reminderSent: false }, { reminderSent: true });
    if (!claimed.modifiedCount) continue;
    const mins = Math.max(1, Math.round((s.scheduledDate - now) / 60000));
    for (const u of [s.teacher, s.learner]) {
      await notify(u._id, {
        type: 'session_reminder',
        title: `Session starts in ${mins} min`,
        message: `"${s.title}" (${s.skill?.name})`,
        link: '/sessions',
      });
      sendEmail({
        to: u.email,
        subject: `Reminder: "${s.title}" starts soon`,
        text: `Your SkillBridge session "${s.title}" starts at ${s.scheduledDate.toISOString()}.`,
        html: emailLayout('Session reminder', `<p>Hi ${u.name}, your session <b>${s.title}</b> starts in about ${mins} minutes.</p>${s.meetingLink ? `<p>Meeting link: <a href="${s.meetingLink}">${s.meetingLink}</a></p>` : ''}`),
      });
    }
  }
}

/**
 * Remind the partner, once, about a session proposal still unanswered after PROPOSAL_REMINDER_HOURS (12h)
 * whose start is still ahead. A new proposed time (reschedule) clears the flag, so it gets its own reminder.
 */
export async function sendProposalReminders(limit = 200) {
  const now = new Date();
  const cutoff = new Date(now.getTime() - config.proposalReminderHours * 3600000);
  const due = await Session.find({
    status: 'proposed',
    scheduledDate: { $gt: now },
    proposalReminderSentAt: { $exists: false },
    // Sessions proposed before proposedAt existed fall back to their creation time.
    $or: [{ proposedAt: { $lte: cutoff } }, { proposedAt: { $exists: false }, createdAt: { $lte: cutoff } }],
  })
    .select('title teacher learner skill scheduledDate duration proposedBy')
    .limit(limit);

  for (const s of due) {
    // Claim it atomically (several instances / overlapping runs), and only while it is still unanswered.
    const claimed = await Session.updateOne(
      { _id: s._id, status: 'proposed', proposedBy: s.proposedBy, proposalReminderSentAt: { $exists: false } },
      { proposalReminderSentAt: new Date() }
    );
    if (!claimed.modifiedCount) continue;
    try {
      await notifySessionProposed(s, s.proposedBy, { reminder: true });
    } catch (err) {
      console.error(`Proposal reminder for session ${s._id} failed:`, err.message);
    }
  }
}

export function startReminderScheduler(intervalMs = 60 * 1000) {
  let tick = 0;
  const run = () => {
    sendSessionReminders().catch((err) => console.error('Reminder job failed:', err.message));
    sendProposalReminders().catch((err) => console.error('Proposal reminder job failed:', err.message));
    // Every 10 minutes: expire matches nobody answered in time.
    if (tick++ % 10 === 0) expireMatches().catch((err) => console.error('Match expiry job failed:', err.message));
  };
  run();
  return setInterval(run, intervalMs);
}
