import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeftRight, Check, X, MessageSquare, CalendarPlus, CheckCircle2, Star, Handshake, Ban, Hourglass } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import useSocketEvent from '../../hooks/useSocketEvent';
import api, { getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import PageHeader from '../../components/common/PageHeader';
import Tabs from '../../components/common/Tabs';
import Avatar from '../../components/common/Avatar';
import StatusBadge from '../../components/common/StatusBadge';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import Pagination from '../../components/common/Pagination';
import { SkeletonGrid } from '../../components/common/Skeleton';
import ConfirmationModal from '../../components/common/ConfirmationModal';
import ReviewModal from '../../components/modals/ReviewModal';
import ScheduleSessionModal from '../../components/modals/ScheduleSessionModal';
import { otherParticipant, timeAgo } from '../../utils/format';

const TABS = ['received', 'sent', 'active', 'completed', 'history'];
const EMPTY = {
  received: ['No pending requests', 'When someone wants to exchange skills with you, it will appear here.'],
  sent: ['No sent requests', 'Find a match and send your first exchange request.'],
  active: ['No active exchanges', 'Accepted requests become active exchanges.'],
  completed: ['No completed exchanges yet', 'Finish an exchange to earn 100 points and leave a review.'],
  history: ['No history', 'Rejected and cancelled exchanges are kept here.'],
};

export default function Exchanges() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : 'received';
  const [page, setPage] = useState(1);
  const url = `/exchanges?box=${tab}&page=${page}`;
  const { data, loading, error, refetch, refresh } = useFetch(url, [url]);
  const reviews = useFetch('/reviews/mine');
  const [confirm, setConfirm] = useState(null); // { action, exchange }
  const [reviewing, setReviewing] = useState(null);
  const [scheduling, setScheduling] = useState(null);
  useSocketEvent('exchange:updated', () => refresh());

  const reviewed = new Set((reviews.data?.reviews || []).map((r) => String(r.exchangeRequest)));
  const setTab = (t) => { setPage(1); setParams({ tab: t }, { replace: true }); };

  const act = async (action, ex) => {
    try {
      const { data: res } = await api.patch(`/exchanges/${ex._id}/${action}`);
      const messages = {
        accept: 'Exchange accepted! Chat is now open.',
        reject: 'Request declined',
        cancel: ex.status === 'pending' ? 'Request cancelled' : 'Exchange ended',
        complete: res.completed ? 'Exchange completed! +100 points 🎉' : 'Marked complete — waiting for your partner to confirm.',
      };
      toast.success(messages[action]);
      if (action === 'accept' && res.conversationId) navigate(`/chat/${res.conversationId}`);
      else refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const confirmText = {
    reject: ['Decline this request?', 'They will be notified that you declined.', 'Decline', true],
    cancel: ['Cancel this exchange?', 'Any upcoming sessions for this exchange will also be cancelled.', 'Yes, cancel', true],
    complete: ['Mark exchange as complete?', 'Both partners must confirm. Once both do, you each earn 100 points.', 'Mark complete', false],
  };

  const openChat = async (ex) => {
    try {
      const { data: d } = await api.get(`/exchanges/${ex._id}`);
      if (d.conversationId) navigate(`/chat/${d.conversationId}`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const counts = data?.counts || {};
  return (
    <div>
      <PageHeader title="Skill exchanges" subtitle="Manage requests, active exchanges and completed swaps." />
      <Tabs
        className="mb-6"
        active={tab}
        onChange={setTab}
        tabs={[
          { value: 'received', label: 'Received', count: counts.received },
          { value: 'sent', label: 'Sent', count: counts.sent },
          { value: 'active', label: 'Active', count: counts.active },
          { value: 'completed', label: 'Completed', count: counts.completed },
          { value: 'history', label: 'History' },
        ]}
      />

      {error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : loading ? (
        <SkeletonGrid count={4} className="grid gap-4 lg:grid-cols-2" />
      ) : data.items.length === 0 ? (
        <div className="card">
          <EmptyState icon={Handshake} title={EMPTY[tab][0]} description={EMPTY[tab][1]} action={tab !== 'history' && <Link to="/matches" className="btn-primary">Find matches</Link>} />
        </div>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            {data.items.map((ex) => {
              const other = otherParticipant(ex, user._id);
              const iSent = String(ex.sender._id) === String(user._id);
              const iTeach = iSent ? ex.teachingSkill : ex.learningSkill;
              const iLearn = iSent ? ex.learningSkill : ex.teachingSkill;
              const iConfirmed = (ex.completionConfirmedBy || []).some((u) => String(u) === String(user._id));
              const theyConfirmed = (ex.completionConfirmedBy || []).some((u) => String(u) === String(other._id));
              return (
                <div key={ex._id} className="card flex flex-col p-5">
                  <div className="flex items-start gap-3">
                    <Avatar user={other} size="md" />
                    <div className="min-w-0 flex-1">
                      <Link to={`/users/${other._id}`} className="font-semibold hover:text-brand-700">{other.name}</Link>
                      <p className="text-xs text-navy-400">{iSent ? 'You sent' : 'Sent you'} a request · {timeAgo(ex.createdAt)}</p>
                    </div>
                    <StatusBadge status={ex.status} />
                  </div>

                  <div className="mt-4 flex items-center gap-3 rounded-xl bg-lavender-50/70 p-3 text-sm">
                    <div className="flex-1">
                      <p className="text-[11px] font-semibold uppercase text-navy-400">You teach</p>
                      <p className="font-semibold text-brand-700">{iTeach?.name}</p>
                    </div>
                    <ArrowLeftRight size={18} className="text-navy-300" />
                    <div className="flex-1 text-right">
                      <p className="text-[11px] font-semibold uppercase text-navy-400">You learn</p>
                      <p className="font-semibold text-sky-700">{iLearn?.name}</p>
                    </div>
                  </div>

                  {ex.message && <p className="mt-3 rounded-xl border border-navy-50 p-3 text-sm italic text-navy-600">“{ex.message}”</p>}

                  {ex.status === 'accepted' && (iConfirmed || theyConfirmed) && (
                    <p className="mt-3 flex items-center gap-1.5 text-xs font-medium text-amber-700">
                      <Hourglass size={13} />
                      {iConfirmed ? 'You confirmed completion. Waiting for your partner.' : `${other.name} marked this complete — confirm to finish.`}
                    </p>
                  )}

                  <div className="mt-auto flex flex-wrap gap-2 pt-4">
                    {ex.status === 'pending' && !iSent && (
                      <>
                        <button className="btn-success btn-sm" onClick={() => act('accept', ex).catch(() => {})}><Check size={14} /> Accept</button>
                        <button className="btn-secondary btn-sm" onClick={() => setConfirm({ action: 'reject', exchange: ex })}><X size={14} /> Decline</button>
                      </>
                    )}
                    {ex.status === 'pending' && iSent && (
                      <button className="btn-secondary btn-sm" onClick={() => setConfirm({ action: 'cancel', exchange: ex })}><Ban size={14} /> Cancel request</button>
                    )}
                    {ex.status === 'accepted' && (
                      <>
                        <button className="btn-primary btn-sm" onClick={() => openChat(ex)}><MessageSquare size={14} /> Message</button>
                        <button className="btn-secondary btn-sm" onClick={() => setScheduling(ex)}><CalendarPlus size={14} /> Schedule</button>
                        {!iConfirmed && (
                          <button className="btn-secondary btn-sm" onClick={() => setConfirm({ action: 'complete', exchange: ex })}><CheckCircle2 size={14} /> Mark complete</button>
                        )}
                        <button className="btn-ghost btn-sm text-rose-600" onClick={() => setConfirm({ action: 'cancel', exchange: ex })}>End</button>
                      </>
                    )}
                    {ex.status === 'completed' && (
                      <>
                        {reviewed.has(String(ex._id)) ? (
                          <span className="chip bg-emerald-50 text-emerald-700"><CheckCircle2 size={13} /> Reviewed</span>
                        ) : (
                          <button className="btn-primary btn-sm" onClick={() => setReviewing(ex)}><Star size={14} /> Leave a review</button>
                        )}
                        <button className="btn-secondary btn-sm" onClick={() => openChat(ex)}><MessageSquare size={14} /> Message</button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <Pagination pagination={data.pagination} onChange={setPage} />
        </>
      )}

      {confirm && (
        <ConfirmationModal
          open
          onClose={() => setConfirm(null)}
          onConfirm={() => act(confirm.action, confirm.exchange)}
          title={confirmText[confirm.action][0]}
          message={confirmText[confirm.action][1]}
          confirmText={confirmText[confirm.action][2]}
          danger={confirmText[confirm.action][3]}
        />
      )}
      <ReviewModal
        open={Boolean(reviewing)}
        onClose={() => setReviewing(null)}
        exchange={reviewing}
        reviewee={reviewing && otherParticipant(reviewing, user._id)}
        onDone={() => reviews.refetch()}
      />
      <ScheduleSessionModal
        open={Boolean(scheduling)}
        onClose={() => setScheduling(null)}
        exchanges={scheduling ? [scheduling] : []}
        defaultExchangeId={scheduling?._id}
        onCreated={() => navigate('/sessions?tab=pending')}
      />
    </div>
  );
}
