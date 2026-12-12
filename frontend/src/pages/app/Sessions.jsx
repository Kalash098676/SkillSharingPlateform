import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarPlus, CalendarDays } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import useSocketEvent from '../../hooks/useSocketEvent';
import useSessionActions from '../../hooks/useSessionActions';
import PageHeader from '../../components/common/PageHeader';
import Tabs from '../../components/common/Tabs';
import SessionCard from '../../components/cards/SessionCard';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import Pagination from '../../components/common/Pagination';
import { SkeletonGrid } from '../../components/common/Skeleton';
import Stagger from '../../components/common/Stagger';
import ScheduleSessionModal from '../../components/modals/ScheduleSessionModal';

const TABS = ['upcoming', 'pending', 'past'];
const EMPTY = {
  upcoming: ['No confirmed sessions', 'Confirmed sessions with your exchange partners appear here.'],
  pending: ['No pending proposals', 'Session proposals waiting for confirmation appear here.'],
  past: ['No past sessions', 'Completed, cancelled and expired sessions appear here.'],
};

export default function Sessions() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : 'upcoming';
  const [page, setPage] = useState(1);
  const url = `/sessions?scope=${tab}&page=${page}`;
  const { data, loading, error, refetch, refresh } = useFetch(url, [url]);
  const exchanges = useFetch('/exchanges?box=active&limit=50');
  const [scheduleOpen, setScheduleOpen] = useState(false);
  useSocketEvent('session:updated', () => refresh());
  useSocketEvent('meeting:updated', () => refresh());
  const { actionsFor, modals } = useSessionActions({ onChanged: () => refresh() });

  const counts = data?.counts || {};
  return (
    <div>
      <PageHeader
        title="Learning sessions"
        subtitle="Schedule, start and complete sessions with your exchange partners. Both of you confirm completion; reminders are sent before each session."
        actions={<button className="btn-primary" onClick={() => setScheduleOpen(true)}><CalendarPlus size={16} /> Schedule session</button>}
      />
      <Tabs
        className="mb-6"
        active={tab}
        onChange={(t) => { setPage(1); setParams({ tab: t }, { replace: true }); }}
        tabs={[
          { value: 'upcoming', label: 'Upcoming', count: counts.upcoming },
          { value: 'pending', label: 'Pending', count: counts.pending },
          { value: 'past', label: 'Past' },
        ]}
      />
      {error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : loading ? (
        <SkeletonGrid count={4} className="grid gap-4 lg:grid-cols-2" avatar={false} />
      ) : data.items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={CalendarDays}
            title={EMPTY[tab][0]}
            description={EMPTY[tab][1]}
            action={tab !== 'past' && <button className="btn-primary" onClick={() => setScheduleOpen(true)}><CalendarPlus size={16} /> Schedule a session</button>}
          />
        </div>
      ) : (
        <>
          <Stagger key={tab + page} className="grid gap-4 lg:grid-cols-2">
            {data.items.map((s) => <SessionCard key={s._id} session={s} actions={actionsFor(s)} />)}
          </Stagger>
          <Pagination pagination={data.pagination} onChange={setPage} />
        </>
      )}

      <ScheduleSessionModal
        open={scheduleOpen}
        onClose={() => setScheduleOpen(false)}
        exchanges={exchanges.data?.items || []}
        onCreated={() => { setParams({ tab: 'pending' }, { replace: true }); refresh(); }}
      />
      {modals}
    </div>
  );
}
