/**
 * What members are told when a session is booked or proposed: in-app notification + email (+ live updates).
 * One place, so the automatic first session, an accepted proposal and an auto-confirmed manual session all
 * read the same, with the time shown in each member's own timezone.
 */
import { Session, User, Skill } from '../models/index.js';
import { notify } from './notificationService.js';
import { emitToUser, emitToAdmins } from './socketState.js';
import { sendEmail, emailLayout, emailButton, escapeHtml } from '../utils/email.js';
import { formatBookedTime, safeTz } from './autoScheduleService.js';
import config from '../config/env.js';

/** Participants can start a session (and so open its room) from this many minutes before it begins. */
export const START_EARLY_MIN = 15;

const idOf = (v) => v?._id ?? v;
const appUrl = (path) => `${config.clientUrls[0].replace(/\/$/, '')}${path}`;

async function loadPeople(session) {
  const [teacher, learner, skill] = await Promise.all([
    User.findById(idOf(session.teacher)).select('name email timezone').lean(),
    User.findById(idOf(session.learner)).select('name email timezone').lean(),
    Skill.findById(idOf(session.skill)).select('name').lean(),
  ]);
  return { teacher, learner, skill };
}

/** Send without holding up the request; a failed email is logged, never thrown. */
function mail(message) {
  Promise.resolve()
    .then(() => sendEmail(message))
    .catch((err) => console.error(`Email to ${message.to} failed:`, err.message));
}

/** A member's view of the session time: "Thursday, 17 Dec, 6:30 pm (Asia/Kolkata)". */
function whenFor(date, user, partner) {
  const tz = safeTz(user?.timezone || partner?.timezone);
  return { when: formatBookedTime(date, tz), tz };
}

/**
 * Tell BOTH members a session is booked (confirmed). Sent once per booked time: a second call for the same
 * session and start (e.g. two requests confirming at once) is a no-op, while a rescheduled-and-reconfirmed
 * session is announced again.
 */
export async function notifySessionBooked(session, { auto = false } = {}) {
  const claimed = await Session.updateOne(
    { _id: session._id, bookedNoticeFor: { $ne: session.scheduledDate } },
    { $set: { bookedNoticeFor: session.scheduledDate } }
  );
  if (!claimed.modifiedCount) return false;

  const { teacher, learner, skill } = await loadPeople(session);
  if (!teacher || !learner) return false;
  const skillName = skill?.name || 'your skill';
  for (const [me, partner, teaches] of [[teacher, learner, true], [learner, teacher, false]]) {
    const { when, tz } = whenFor(session.scheduledDate, me, partner);
    const role = teaches ? `You'll teach ${skillName}` : `You'll learn ${skillName}`;
    const opens = `The meeting room opens ${START_EARLY_MIN} minutes before the start.`;
    const message = `${when} (${tz}) · ${session.duration} min · ${role}. ${opens}`;
    try {
      await notify(me._id, {
        type: auto ? 'session_auto_scheduled' : 'session_updated',
        title: `Session booked with ${partner.name} 📅`,
        message: message.slice(0, 500),
        link: '/sessions',
      });
    } catch (err) {
      console.error(`Could not notify ${me._id} of session ${session._id}:`, err.message);
    }
    if (me.email) {
      const link = appUrl('/sessions');
      mail({
        to: me.email,
        subject: `Session booked with ${partner.name}: ${when}`,
        text: `Hi ${me.name},\n\n"${session.title}" with ${partner.name} is booked.\n${message}\n\n${auto ? 'It was booked automatically at a time you are both free. ' : ''}Reschedule or cancel from your sessions page: ${link}`,
        html: emailLayout(
          'Your study session is booked 📅',
          `<p>Hi ${escapeHtml(me.name)},</p>
           <p><b>${escapeHtml(session.title)}</b> with <b>${escapeHtml(partner.name)}</b> is booked.</p>
           <p style="font-size:15px"><b>${escapeHtml(when)}</b> (${escapeHtml(tz)})<br/>${session.duration} min · ${escapeHtml(role)}</p>
           <p>${escapeHtml(opens)}${auto ? ' It was booked automatically at a time you are both free.' : ''}</p>
           ${emailButton(link, 'View my sessions')}
           <p style="color:#64748b;font-size:13px">Can't make it? Reschedule or cancel from the Sessions page.</p>`
        ),
      });
    }
    emitToUser(me._id, 'session:updated', { id: session._id, status: session.status });
  }
  emitToAdmins('admin:meeting-updated', { id: idOf(session.meeting) || null, sessionId: session._id, status: 'scheduled' });
  return true;
}

/** Tell the partner a session time was proposed (new session or a new time) and needs their answer. */
export async function notifySessionProposed(session, proposer, { rescheduled = false, reminder = false } = {}) {
  const { teacher, learner } = await loadPeople(session);
  if (!teacher || !learner) return;
  const partner = String(teacher._id) === String(idOf(proposer)) ? learner : teacher;
  const from = String(teacher._id) === String(partner._id) ? learner : teacher;
  const { when, tz } = whenFor(session.scheduledDate, partner, from);
  const timeText = `${when} (${tz}) · ${session.duration} min`;
  const title = reminder
    ? `Reminder: ${from.name} is waiting for your answer`
    : rescheduled ? `${from.name} proposed a new time` : `${from.name} proposed a session`;
  const message = reminder
    ? `"${session.title}" on ${timeText}. Accept it or suggest another time.`
    : rescheduled ? `"${session.title}" moved to ${timeText}. Please confirm.` : `"${session.title}" on ${timeText}`;
  await notify(partner._id, {
    type: reminder || rescheduled ? 'session_updated' : 'session_proposed',
    title,
    message: message.slice(0, 500),
    link: '/sessions?tab=pending',
  });
  if (!partner.email) return;
  const link = appUrl('/sessions?tab=pending');
  mail({
    to: partner.email,
    subject: reminder
      ? `Reminder: ${from.name} proposed a session — please accept or suggest another time`
      : `${from.name} proposed a session — please accept or suggest another time`,
    text: `Hi ${partner.name},\n\n${from.name} ${rescheduled ? 'proposed a new time for' : 'proposed'} "${session.title}": ${timeText}.\nAccept it or suggest another time: ${link}`,
    html: emailLayout(
      reminder ? 'A session is waiting for your answer' : `${escapeHtml(from.name)} proposed a session`,
      `<p>Hi ${escapeHtml(partner.name)},</p>
       <p><b>${escapeHtml(from.name)}</b> ${rescheduled ? 'proposed a new time for' : 'proposed'} <b>${escapeHtml(session.title)}</b>:</p>
       <p style="font-size:15px"><b>${escapeHtml(when)}</b> (${escapeHtml(tz)}) · ${session.duration} min</p>
       <p>Please accept it or suggest another time.</p>
       ${emailButton(link, 'Review the proposal')}`
    ),
  });
}
