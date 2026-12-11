import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Handshake, CalendarDays, ArrowLeftRight, Eye, PencilLine, UserRound } from 'lucide-react';
import useDebounce from '../../hooks/useDebounce';
import SearchInput from '../../components/common/SearchInput';
import RowActionsMenu from '../../components/common/RowActionsMenu';
import ExchangeDetailsModal from '../../components/admin/ExchangeDetailsModal';
import ChangeExchangeStatusModal from '../../components/admin/ChangeExchangeStatusModal';
import useFetch from '../../hooks/useFetch';
import PageHeader from '../../components/common/PageHeader';
import Tabs from '../../components/common/Tabs';
import DataTable from '../../components/common/DataTable';
import Pagination from '../../components/common/Pagination';
import Avatar from '../../components/common/Avatar';
import StatusBadge from '../../components/common/StatusBadge';
import ErrorState from '../../components/common/ErrorState';
import { formatDate, formatDateTime } from '../../utils/format';

const Person = ({ u }) => (
  <Link to={`/users/${u?._id}`} className="flex items-center gap-2 hover:text-brand-700">
    <Avatar user={u} size="xs" /><span className="truncate">{u?.name}</span>
  </Link>
);

export function AdminExchanges() {
  const navigate = useNavigate();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const q = useDebounce(search.trim(), 350);
  const url = `/admin/exchanges?status=${status}&page=${page}&q=${encodeURIComponent(q)}`;
  const { data, setData, loading, error, refetch, refresh } = useFetch(url, [url]);
  const [detailsId, setDetailsId] = useState(null);
  const [changing, setChanging] = useState(null);
  const [version, setVersion] = useState(0);
  const [returnTo, setReturnTo] = useState(null); // reopen details after a change started there

  useEffect(() => setPage(1), [q]);

  const onSaved = (updated) => {
    // Show the new status straight away, then re-sync counts and the active filter from the server.
    setData((d) => (d ? { ...d, items: d.items.map((e) => (e._id === updated._id ? { ...e, ...updated } : e)) } : d));
    setVersion((v) => v + 1);
    refresh();
  };

  const counts = data?.counts || {};
  const columns = [
    { key: 'sender', header: 'Sender', render: (e) => <Person u={e.sender} /> },
    { key: 'swap', header: 'Exchange', render: (e) => (
      <span className="flex items-center gap-1.5 text-xs"><span className="chip-teach">{e.teachingSkill?.name}</span><ArrowLeftRight size={12} className="text-navy-300" /><span className="chip-learn">{e.learningSkill?.name}</span></span>
    ) },
    { key: 'receiver', header: 'Receiver', render: (e) => <Person u={e.receiver} /> },
    { key: 'status', header: 'Status', render: (e) => <StatusBadge status={e.status} /> },
    { key: 'createdAt', header: 'Created', hideOnMobile: true, render: (e) => formatDate(e.createdAt) },
    { key: 'completedAt', header: 'Completed', hideOnMobile: true, render: (e) => (e.completedAt ? formatDate(e.completedAt) : '—') },
    { key: 'actions', header: 'Actions', className: 'sticky right-0 w-px bg-surface/95 text-right shadow-[-10px_0_12px_-12px_rgba(15,23,42,0.35)] backdrop-blur-sm md:bg-transparent md:shadow-none md:backdrop-blur-none', render: (e) => (
      <RowActionsMenu label={`Actions for exchange between ${e.sender?.name} and ${e.receiver?.name}`} items={[
        { label: 'View Details', icon: Eye, onClick: () => setDetailsId(e._id) },
        { label: 'Change Status', icon: PencilLine, onClick: () => setChanging(e) },
        { label: 'View Sender Profile', icon: UserRound, onClick: () => navigate(`/users/${e.sender?._id}`), hidden: !e.sender },
        { label: 'View Receiver Profile', icon: UserRound, onClick: () => navigate(`/users/${e.receiver?._id}`), hidden: !e.receiver },
      ]} />
    ) },
  ];
  return (
    <div>
      <PageHeader title="Exchanges" subtitle="Monitor and manage exchange requests across the platform." />
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs active={status} onChange={(v) => { setStatus(v); setPage(1); }} tabs={[
          { value: '', label: 'All', count: counts.all }, { value: 'pending', label: 'Pending', count: counts.pending },
          { value: 'accepted', label: 'Active', count: counts.accepted }, { value: 'completed', label: 'Completed', count: counts.completed },
          { value: 'rejected', label: 'Rejected', count: counts.rejected }, { value: 'cancelled', label: 'Cancelled', count: counts.cancelled },
        ]} />
        <SearchInput value={search} onChange={setSearch} placeholder="Search member or skill…" className="w-full lg:w-72" />
      </div>
      {error ? <ErrorState message={error} onRetry={refetch} /> : (
        <div className="card overflow-hidden"><DataTable columns={columns} rows={data?.items} loading={loading} emptyIcon={Handshake} emptyTitle="No exchanges" emptyDescription={q ? 'No exchanges match your search.' : undefined} /></div>
      )}
      <Pagination pagination={data?.pagination} onChange={setPage} />
      <ExchangeDetailsModal
        open={Boolean(detailsId)}
        exchangeId={detailsId}
        refreshKey={version}
        onClose={() => setDetailsId(null)}
        onChangeStatus={(ex) => { setReturnTo(ex._id); setDetailsId(null); setChanging(ex); }}
      />
      <ChangeExchangeStatusModal open={Boolean(changing)} exchange={changing} onClose={() => { setChanging(null); if (returnTo) { setDetailsId(returnTo); setReturnTo(null); } }} onSaved={onSaved} />
    </div>
  );
}

export function AdminSessions() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const url = `/admin/sessions?status=${status}&page=${page}`;
  const { data, loading, error, refetch } = useFetch(url, [url]);
  const columns = [
    { key: 'title', header: 'Session', render: (s) => <div><p className="font-medium text-navy-900">{s.title}</p><p className="text-xs text-navy-400">{s.skill?.name}</p></div> },
    { key: 'teacher', header: 'Teacher', render: (s) => <Person u={s.teacher} /> },
    { key: 'learner', header: 'Learner', render: (s) => <Person u={s.learner} /> },
    { key: 'when', header: 'Scheduled', hideOnMobile: true, render: (s) => formatDateTime(s.scheduledDate) },
    { key: 'duration', header: 'Duration', hideOnMobile: true, render: (s) => `${s.duration} min` },
    { key: 'status', header: 'Status', render: (s) => <StatusBadge status={s.status} /> },
  ];
  return (
    <div>
      <PageHeader title="Sessions" subtitle="All learning sessions scheduled on SkillBridge." />
      <Tabs className="mb-4" active={status} onChange={(v) => { setStatus(v); setPage(1); }} tabs={[
        { value: '', label: 'All' }, { value: 'proposed', label: 'Proposed' }, { value: 'scheduled', label: 'Scheduled' },
        { value: 'completed', label: 'Completed' }, { value: 'cancelled', label: 'Cancelled' }, { value: 'rejected', label: 'Rejected' },
      ]} />
      {error ? <ErrorState message={error} onRetry={refetch} /> : (
        <div className="card overflow-hidden"><DataTable columns={columns} rows={data?.items} loading={loading} emptyIcon={CalendarDays} emptyTitle="No sessions" /></div>
      )}
      <Pagination pagination={data?.pagination} onChange={setPage} />
    </div>
  );
}
