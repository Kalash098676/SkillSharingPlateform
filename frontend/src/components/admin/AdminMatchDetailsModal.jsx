import { Link } from 'react-router-dom';
import { Mail, ShieldCheck, History, PencilLine, Bell, Check, X, Clock } from 'lucide-react';
import Modal from '../common/Modal';
import Avatar from '../common/Avatar';
import StatusBadge from '../common/StatusBadge';
import CompatibilityBar from '../common/CompatibilityBar';
import { SkeletonRows } from '../common/Skeleton';
import ErrorState from '../common/ErrorState';
import useFetch from '../../hooks/useFetch';
import { cn, formatDateTime } from '../../utils/format';
import { MATCH_STATUS_LABELS, MATCH_RESPONSE_LABELS } from '../../utils/constants';

const FACTORS = [['mutual', 'Two-way'], ['coverage', 'Coverage'], ['proficiency', 'Proficiency'], ['availability', 'Availability'], ['learningStyle', 'Learning mode'], ['interests', 'Interests']];
const RESP_ICON = { accepted: Check, rejected: X, pending: Clock };

function Member({ u, skills, response, label }) {
  const Icon = RESP_ICON[response?.status || 'pending'];
  return (
    <div className="rounded-xl border border-navy-100 p-4">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-navy-500">{label}</p>
      <div className="flex items-center gap-3">
        <Avatar user={u} size="md" />
        <div className="min-w-0">
          <Link to={`/users/${u?._id}`} className="block truncate font-semibold text-navy-900 hover:text-brand-700">{u?.name}</Link>
          <p className="flex items-center gap-1 truncate text-xs text-navy-500"><Mail size={11} /> {u?.email}</p>
        </div>
      </div>
      <p className="mt-2 text-xs capitalize text-navy-500">{u?.experienceLevel} · {u?.learningMode === 'both' ? 'online & offline' : u?.learningMode}</p>
      <div className={cn('mt-3 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium', response?.status === 'accepted' ? 'bg-emerald-50 text-emerald-700' : response?.status === 'rejected' ? 'bg-rose-50 text-rose-700' : 'bg-navy-50 text-navy-600')}>
        <Icon size={13} /> {MATCH_RESPONSE_LABELS[response?.status || 'pending']}{response?.respondedAt && ` · ${formatDateTime(response.respondedAt)}`}
      </div>
      {response?.reason && <p className="mt-1 text-xs text-navy-500">“{response.reason}”</p>}
      <div className="mt-3 space-y-1.5 text-xs">
        <p><span className="font-semibold text-navy-600">Offers:</span> {skills?.teach?.map((s) => s.name).join(', ') || '—'}</p>
        <p><span className="font-semibold text-navy-600">Wants:</span> {skills?.learn?.map((s) => s.name).join(', ') || '—'}</p>
      </div>
    </div>
  );
}

export default function AdminMatchDetailsModal({ matchId, version = 0, onClose, onChangeStatus, onNotify }) {
  const { data, loading, error, refetch } = useFetch(matchId ? `/admin/matches/${matchId}?v=${version}` : null, [matchId, version], { skip: !matchId });
  const m = data?.match;
  const dates = m ? [
    ['Created', m.createdAt], ['Confirmed', m.confirmedAt], ['Session scheduled', m.session?.scheduledAt], ['Session started', m.session?.startedAt],
    ['Completed', m.session?.completedAt], ['Expires', ['pending', 'awaiting_confirmation'].includes(m.status) ? m.expiresAt : null], ['Last change', m.lastStatusUpdatedAt],
  ].filter(([, d]) => d) : [];

  return (
    <Modal
      open={Boolean(matchId)}
      onClose={onClose}
      size="xl"
      title={m ? <span className="flex flex-wrap items-center gap-2">Match details <StatusBadge status={m.status} /></span> : 'Match details'}
      description={m && <span className="font-mono text-xs">ID {m._id}</span>}
      footer={m && (
        <>
          <button className="btn-secondary" onClick={() => onNotify?.(m)}><Bell size={16} /> Notify members</button>
          <button className="btn-primary" onClick={() => onChangeStatus?.(m)} disabled={!data.allowedTransitions.length}><PencilLine size={16} /> Change status</button>
        </>
      )}
    >
      {loading ? <SkeletonRows rows={6} /> : error ? <ErrorState message={error} onRetry={refetch} /> : m && (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Member u={m.user1} skills={m.user1Skills} response={m.user1Response} label="User 1" />
            <Member u={m.user2} skills={m.user2Skills} response={m.user2Response} label="User 2" />
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <CompatibilityBar score={m.compatibilityScore} />
              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                {FACTORS.map(([k, l]) => <div key={k} className="flex justify-between"><span className="text-navy-500">{l}</span><b className="text-navy-800">{m.breakdown?.[k] ?? 0}/{data.weights[k]}</b></div>)}
              </div>
              {m.reasons?.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-4 text-xs text-navy-600">{m.reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
              <p className="mt-3 text-xs text-navy-500">
                Matched skills: <b>{m.user1?.name?.split(' ')[0]}</b> teaches {m.matchedSkills?.user1Teaches?.map((s) => s.name).join(', ') || '—'};{' '}
                <b>{m.user2?.name?.split(' ')[0]}</b> teaches {m.matchedSkills?.user2Teaches?.map((s) => s.name).join(', ') || '—'}
              </p>
            </div>
            <div>
              <dl className="space-y-1.5 text-sm">
                {dates.map(([k, d]) => <div key={k} className="flex justify-between gap-3"><dt className="text-navy-500">{k}</dt><dd className="text-right font-medium">{formatDateTime(d)}</dd></div>)}
                {m.exchangeRequest && <div className="flex justify-between gap-3"><dt className="text-navy-500">Linked exchange</dt><dd><StatusBadge status={m.exchangeRequest.status} /></dd></div>}
                <div className="flex justify-between gap-3"><dt className="text-navy-500">Sessions</dt><dd className="font-medium">{m.sessions?.length || 0} ({m.sessions?.filter((s) => s.status === 'completed').length || 0} completed)</dd></div>
              </dl>
              {m.confirmedVia === 'admin_override' && m.adminOverride && (
                <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-amber-50 p-2 text-xs text-amber-800"><ShieldCheck size={14} className="mt-0.5 shrink-0" /> Confirmed by admin override ({m.adminOverride.by?.name}): {m.adminOverride.reason}</p>
              )}
              {m.rejectionReason && <p className="mt-2 rounded-lg bg-rose-50 p-2 text-xs text-rose-800"><b>Rejected{m.rejectedBy ? ` by ${m.rejectedBy.name}` : ''}:</b> {m.rejectionReason}</p>}
              {m.cancellationReason && <p className="mt-2 rounded-lg bg-navy-50 p-2 text-xs text-navy-700"><b>Cancelled{m.cancelledBy ? ` (requested by ${m.cancelledBy.name})` : ''}:</b> {m.cancellationReason}</p>}
              {m.cancellationRequest?.by && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800"><b>Open cancellation request</b> from {m.cancellationRequest.by.name}: {m.cancellationRequest.reason}</p>}
            </div>
          </div>

          <div>
            <h3 className="section-title mb-3 flex items-center gap-2"><History size={16} /> Status history (audit log)</h3>
            <div className="overflow-x-auto scrollbar-thin">
              <table className="w-full min-w-[620px] text-sm">
                <thead className="bg-lavender-50/60"><tr><th className="table-th">When</th><th className="table-th">Change</th><th className="table-th">By</th><th className="table-th">Reason</th></tr></thead>
                <tbody className="divide-y divide-navy-100">
                  {m.statusHistory.slice().reverse().map((h, i) => (
                    <tr key={h._id || i}>
                      <td className="table-td whitespace-nowrap text-xs">{formatDateTime(h.changedAt)}</td>
                      <td className="table-td text-xs">
                        {h.metadata?.kind === 'notification' ? <span className="chip-muted">Notification sent</span> : <>{h.previousStatus ? `${MATCH_STATUS_LABELS[h.previousStatus]} → ` : ''}<b>{MATCH_STATUS_LABELS[h.newStatus]}</b></>}
                        {h.override && <span className="ml-1 rounded bg-amber-100 px-1 text-[10px] font-semibold uppercase text-amber-800">override</span>}
                      </td>
                      <td className="table-td text-xs">
                        <span className="capitalize">{h.changedByRole}</span>{h.changedBy?.name && <span className="text-navy-500"> · {h.changedBy.name}</span>}
                      </td>
                      <td className="table-td max-w-xs text-xs text-navy-600">
                        {h.reason || '—'}
                        {h.metadata?.previousResponses && <span className="block text-[11px] text-navy-500">Previous responses: {h.metadata.previousResponses.user1?.status || "pending"} / {h.metadata.previousResponses.user2?.status || "pending"}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
