import { CalendarDays, Clock, Video, GraduationCap, BookOpen } from 'lucide-react';
import Avatar from '../common/Avatar';
import StatusBadge from '../common/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { useAuth } from '../../context/AuthContext';

import { motion } from 'framer-motion';
import { staggerItem } from '../common/Stagger';
import MeetingCard from '../meeting/MeetingCard';

export default function SessionCard({ session, actions, compact = false }) {
  const { user } = useAuth();
  const iTeach = String(session.teacher?._id) === String(user?._id);
  const other = iTeach ? session.learner : session.teacher;
  const start = new Date(session.scheduledDate);
  return (
    <motion.div variants={staggerItem} layout="position" className={compact ? 'flex items-center gap-3 rounded-xl p-3 transition hover:bg-lavender-50' : 'card flex flex-col gap-4 p-5 transition-shadow hover:shadow-lift sm:flex-row'}>
      <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-lavender-100 to-surface text-center ring-1 ring-brand-100">
        <div>
          <p className="text-[10px] font-semibold uppercase text-brand-600">{start.toLocaleDateString(undefined, { month: 'short' })}</p>
          <p className="font-display text-xl font-bold leading-none text-navy-900">{start.getDate()}</p>
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="truncate font-semibold text-navy-900">{session.title}</h4>
          {session.status === 'scheduled' && session.startedAt ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" /></span>
              In progress
            </span>
          ) : (
            <StatusBadge status={session.status} />
          )}
          {session.autoScheduled && !compact && <span className="chip bg-sky-50 text-sky-700" title="Booked automatically at a time you are both available">Auto-booked</span>}
        </div>
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-navy-500">
          <span className="flex items-center gap-1"><CalendarDays size={12} />{formatDateTime(session.scheduledDate)}</span>
          <span className="flex items-center gap-1"><Clock size={12} />{session.duration} min</span>
          <span className="flex items-center gap-1">
            {iTeach ? <GraduationCap size={12} /> : <BookOpen size={12} />}
            {iTeach ? 'You teach' : 'You learn'} {session.skill?.name}
          </span>
        </div>
        {!compact && (
          <div className="mt-3 flex items-center gap-2 text-sm text-navy-600">
            <Avatar user={other} size="xs" /> with <span className="font-medium">{other?.name}</span>
          </div>
        )}
        {!compact && session.description && <p className="mt-2 text-sm text-navy-500">{session.description}</p>}
        {!compact && session.meetingLink && ['scheduled', 'proposed'].includes(session.status) && (
          <a href={session.meetingLink} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline">
            <Video size={14} /> External meeting link
          </a>
        )}
        {!compact && <MeetingCard session={session} userId={user?._id} />}
        {actions && <div className="mt-4 flex flex-wrap gap-2">{actions}</div>}
      </div>
      {compact && <div className="shrink-0"><MeetingCard session={session} userId={user?._id} compact /></div>}
    </motion.div>
  );
}
