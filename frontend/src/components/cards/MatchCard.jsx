import { forwardRef } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Check, X, Clock, CheckCircle2, XCircle, ArrowRightLeft, PlayCircle, MapPin, Undo2, ChevronRight, ShieldCheck } from 'lucide-react';
import Avatar from '../common/Avatar';
import StatusBadge from '../common/StatusBadge';
import CompatibilityBar from '../common/CompatibilityBar';
import { staggerItem } from '../common/Stagger';
import { cn, timeAgo, formatDateTime } from '../../utils/format';
import { MATCH_RESPONSE_LABELS } from '../../utils/constants';

const MESSAGE_TONE = {
  pending: 'text-navy-500',
  awaiting_confirmation: 'text-sky-700',
  confirmed: 'text-emerald-700',
  active: 'text-emerald-700',
  completed: 'text-emerald-700',
  rejected: 'text-rose-700',
  cancelled: 'text-navy-500',
  expired: 'text-navy-500',
};
const MESSAGE_ICON = { awaiting_confirmation: Clock, confirmed: CheckCircle2, active: PlayCircle, completed: CheckCircle2, rejected: XCircle, cancelled: XCircle, expired: Clock };

export function ResponseDot({ label, status }) {
  const Icon = status === 'accepted' ? Check : status === 'rejected' ? X : Clock;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-navy-500">
      <span
        className={cn(
          'grid h-5 w-5 place-items-center rounded-full',
          status === 'accepted' ? 'bg-emerald-100 text-emerald-700' : status === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-navy-100 text-navy-500'
        )}
      >
        <Icon size={12} strokeWidth={3} />
      </span>
      <span><span className="font-medium text-navy-700">{label}:</span> {MATCH_RESPONSE_LABELS[status]}</span>
    </span>
  );
}

function SkillLine({ label, skills, tone }) {
  if (!skills?.length) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="w-[4.6rem] shrink-0 text-[11px] font-semibold uppercase tracking-wide text-navy-400">{label}</span>
      {skills.slice(0, 3).map((s) => <span key={s._id} className={tone}>{s.name}</span>)}
      {skills.length > 3 && <span className="chip-muted">+{skills.length - 3}</span>}
    </div>
  );
}

/**
 * One match from the viewer's side. `busy` is the id of the match whose action is in flight.
 * onAction(type, match) where type ∈ accept | reject | withdraw.
 */
const MatchCard = forwardRef(function MatchCard({ match: m, onAction, busy, compact = false }, ref) {
  const Icon = MESSAGE_ICON[m.status];
  const can = (a) => m.actions?.includes(a);
  const sessionLive = m.session?.status === 'in_progress' || m.status === 'active';
  const lr = m.lastResponse;

  return (
    <motion.article
      ref={ref}
      layout
      variants={staggerItem}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.18 } }}
      whileHover={{ y: -3 }}
      transition={{ type: 'spring', stiffness: 400, damping: 30 }}
      className="card group flex flex-col p-5 transition-shadow hover:shadow-lift"
    >
      <div className="flex items-start gap-3">
        <Link to={`/users/${m.other?._id}`} className="shrink-0">
          <Avatar user={m.other} size="lg" online={m.other?.online} />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <Link to={`/users/${m.other?._id}`} className="truncate font-semibold text-navy-900 hover:text-brand-700">{m.other?.name}</Link>
            <StatusBadge status={m.status} />
          </div>
          <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-navy-500">
            {m.other?.location && <><MapPin size={12} /> {m.other.location} · </>}
            <span className="capitalize">{m.other?.experienceLevel || 'member'}</span>
            {m.other?.learningMode && <> · {m.other.learningMode === 'both' ? 'online & offline' : m.other.learningMode}</>}
          </p>
        </div>
      </div>

      <CompatibilityBar score={m.compatibilityScore} className="mt-4" />

      <div className="mt-4 space-y-2">
        <SkillLine label="They teach" skills={m.theyCanTeach?.length ? m.theyCanTeach : m.otherSkills?.teach} tone="chip-teach" />
        <SkillLine label="You teach" skills={m.youCanTeach?.length ? m.youCanTeach : m.otherSkills?.learn} tone="chip-learn" />
      </div>

      {!compact && m.reasons?.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-navy-500">
          {m.reasons.slice(0, 2).map((r) => (
            <li key={r} className="flex gap-1.5"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand-400" />{r}</li>
          ))}
        </ul>
      )}

      {m.status !== 'pending' && (
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 rounded-xl bg-navy-50 px-3 py-2">
          <ResponseDot label="You" status={m.myResponse?.status} />
          <ResponseDot label={m.other?.name?.split(' ')[0] || 'Them'} status={m.theirResponse?.status} />
        </div>
      )}

      {m.status !== 'pending' && m.message && (
        <p className={cn('mt-3 flex items-center gap-1.5 text-sm font-medium', MESSAGE_TONE[m.status])}>
          {Icon && <Icon size={16} className="shrink-0" />} {m.message}
        </p>
      )}
      {m.adminConfirmed && (
        <p className="mt-1 flex items-center gap-1 text-xs text-navy-500"><ShieldCheck size={13} /> Confirmed by an administrator</p>
      )}
      {sessionLive && m.session?.startedAt && (
        <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" /></span>
          Session started {timeAgo(m.session.startedAt)}
        </p>
      )}
      {m.status === 'confirmed' && m.session?.scheduledAt && (
        <p className="mt-2 text-xs text-navy-500">Next session: {formatDateTime(m.session.scheduledAt)}</p>
      )}

      <div className="mt-auto pt-4">
        {lr && !compact && (
          <p className="mb-3 text-[11px] text-navy-400">
            Last response: {lr.who === 'you' ? 'You' : m.other?.name?.split(' ')[0]} {lr.status === 'accepted' ? 'accepted' : 'declined'} {timeAgo(lr.at)}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {can('accept') && (
            <button className="btn-primary btn-sm flex-1" disabled={busy === m._id} onClick={() => onAction?.('accept', m)}>
              <Check size={15} /> {m.status === 'awaiting_confirmation' ? 'Confirm match' : 'Accept'}
            </button>
          )}
          {can('reject') && (
            <button className="btn-secondary btn-sm" disabled={busy === m._id} onClick={() => onAction?.('reject', m)}>
              <X size={15} /> Decline
            </button>
          )}
          {can('withdraw') && (
            <button className="btn-secondary btn-sm" disabled={busy === m._id} onClick={() => onAction?.('withdraw', m)}>
              <Undo2 size={15} /> Withdraw
            </button>
          )}
          {m.status === 'confirmed' && (
            <Link to={`/matches/${m._id}`} className="btn-success btn-sm flex-1">
              <ArrowRightLeft size={15} /> Start Skill Exchange
            </Link>
          )}
          {m.status === 'active' && (
            <Link to={`/matches/${m._id}`} className="btn-success btn-sm flex-1">
              <PlayCircle size={15} /> Open active exchange
            </Link>
          )}
          <Link to={`/matches/${m._id}`} className="btn-ghost btn-sm" aria-label={`Details for match with ${m.other?.name}`}>
            Details <ChevronRight size={14} />
          </Link>
        </div>
      </div>
    </motion.article>
  );
});

export default MatchCard;
