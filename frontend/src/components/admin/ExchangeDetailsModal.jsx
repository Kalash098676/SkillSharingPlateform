import { Link } from 'react-router-dom';
import { ArrowLeftRight, ArrowRight, ExternalLink, PencilLine, Send, ShieldCheck, User as UserIcon } from 'lucide-react';
import Modal from '../common/Modal';
import Avatar from '../common/Avatar';
import StatusBadge from '../common/StatusBadge';
import ErrorState from '../common/ErrorState';
import { SkeletonRows } from '../common/Skeleton';
import useFetch from '../../hooks/useFetch';
import { EXCHANGE_STATUS_LABELS } from '../../utils/constants';
import { formatDateTime, timeAgo } from '../../utils/format';

function PersonCard({ role, user }) {
  return (
    <div className="rounded-2xl border border-navy-50 p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-navy-400">{role}</p>
      <div className="mt-2 flex items-center gap-3">
        <Avatar user={user} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-navy-900">{user?.name}</p>
          <p className="truncate text-xs text-navy-500">{user?.email}</p>
        </div>
        <Link to={`/users/${user?._id}`} className="rounded-lg p-1.5 text-navy-400 hover:bg-lavender-100 hover:text-brand-700" aria-label={`View ${user?.name}'s profile`}>
          <ExternalLink size={16} />
        </Link>
      </div>
    </div>
  );
}

function Timeline({ exchange, history }) {
  const events = [
    { key: 'created', icon: Send, title: 'Request sent', who: exchange.sender?.name, role: 'user', at: exchange.createdAt, note: exchange.message },
    ...history.map((h) => ({
      key: h._id,
      icon: h.changedByRole === 'admin' ? ShieldCheck : UserIcon,
      from: h.previousStatus,
      to: h.newStatus,
      who: h.changedBy?.name || 'Deleted user',
      role: h.changedByRole,
      at: h.changedAt,
      note: h.reason,
      cleared: h.metadata?.previousCompletedAt,
    })),
  ];
  return (
    <ol className="relative space-y-5 before:absolute before:bottom-2 before:left-[15px] before:top-2 before:w-px before:bg-navy-100">
      {events.map((e) => (
        <li key={e.key} className="relative flex gap-3">
          <span className={`relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full ring-4 ring-surface ${e.role === 'admin' ? 'bg-brand-600 text-white' : 'bg-lavender-100 text-brand-700'}`}>
            <e.icon size={15} />
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            {e.to ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusBadge status={e.from} label={EXCHANGE_STATUS_LABELS[e.from]} />
                <ArrowRight size={13} className="text-navy-300" />
                <StatusBadge status={e.to} label={EXCHANGE_STATUS_LABELS[e.to]} />
              </div>
            ) : (
              <p className="text-sm font-semibold text-navy-900">{e.title}</p>
            )}
            <p className="mt-1 text-xs text-navy-500">
              by <span className="font-medium text-navy-700">{e.who}</span>
              {e.role === 'admin' && <span className="ml-1 rounded bg-navy-800 px-1.5 py-px text-[10px] font-semibold uppercase text-white">Admin</span>}
              {' · '}
              <time dateTime={e.at} title={formatDateTime(e.at)}>{formatDateTime(e.at)}</time>
            </p>
            {e.note && <p className="mt-1.5 rounded-xl bg-lavender-50/70 px-3 py-2 text-sm text-navy-600">{e.note}</p>}
            {e.cleared && <p className="mt-1 text-xs text-navy-400">Previous completion date: {formatDateTime(e.cleared)}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Admin view of one exchange with its full status timeline. `refreshKey` reloads after a change. */
export default function ExchangeDetailsModal({ exchangeId, open, onClose, onChangeStatus, refreshKey = 0 }) {
  const { data, loading, error, refetch } = useFetch(`/admin/exchanges/${exchangeId}`, [exchangeId, refreshKey], { skip: !open || !exchangeId });
  const ex = data?.exchange;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Exchange details"
      description={exchangeId ? <span className="font-mono text-xs">{exchangeId}</span> : null}
      footer={
        ex && (
          <>
            <button className="btn-secondary" onClick={onClose}>Close</button>
            <button className="btn-primary" onClick={() => onChangeStatus(ex)}>
              <PencilLine size={16} /> Change Status
            </button>
          </>
        )
      }
    >
      {error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : loading || !ex ? (
        <SkeletonRows rows={5} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2">
            <PersonCard role="Sender" user={ex.sender} />
            <PersonCard role="Receiver" user={ex.receiver} />
          </div>

          <dl className="grid grid-cols-1 gap-4 rounded-2xl bg-lavender-50/70 p-4 text-sm sm:grid-cols-2">
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-navy-400">Skills</dt>
              <dd className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-navy-500">Sender teaches</span><span className="chip-teach">{ex.teachingSkill?.name}</span>
                <ArrowLeftRight size={13} className="text-navy-300" />
                <span className="text-navy-500">Sender learns</span><span className="chip-learn">{ex.learningSkill?.name}</span>
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-navy-400">Current status</dt>
              <dd className="mt-1"><StatusBadge status={ex.status} label={EXCHANGE_STATUS_LABELS[ex.status]} /></dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-navy-400">Request created</dt>
              <dd className="mt-1 text-navy-800">{formatDateTime(ex.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-navy-400">Last status update</dt>
              <dd className="mt-1 text-navy-800">
                {ex.lastStatusUpdatedAt ? (
                  <>
                    {timeAgo(ex.lastStatusUpdatedAt)}
                    {ex.lastStatusUpdatedBy && <span className="text-navy-500"> by {ex.lastStatusUpdatedBy.name}{ex.lastStatusUpdatedBy.role === 'admin' ? ' (admin)' : ''}</span>}
                  </>
                ) : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-navy-400">Completed</dt>
              <dd className="mt-1 text-navy-800">{ex.completedAt ? formatDateTime(ex.completedAt) : '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-navy-400">Sessions</dt>
              <dd className="mt-1 text-navy-800">{data.sessionCount}</dd>
            </div>
          </dl>

          <section>
            <h3 className="mb-3 text-sm font-bold text-navy-900">Status history</h3>
            <Timeline exchange={ex} history={data.history} />
          </section>
        </div>
      )}
    </Modal>
  );
}
