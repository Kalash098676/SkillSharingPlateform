import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Sparkles, Eye, PencilLine, CheckCircle2, XCircle, Ban, RotateCcw, Flag, Bell, History, UserRound, Filter, X, Check, Clock,
  Layers, Hourglass, Handshake, PlayCircle, Timer,
} from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import useDebounce from '../../hooks/useDebounce';
import useSocketEvent from '../../hooks/useSocketEvent';
import PageHeader from '../../components/common/PageHeader';
import SearchInput from '../../components/common/SearchInput';
import DataTable from '../../components/common/DataTable';
import Pagination from '../../components/common/Pagination';
import Avatar from '../../components/common/Avatar';
import StatusBadge from '../../components/common/StatusBadge';
import ErrorState from '../../components/common/ErrorState';
import RowActionsMenu from '../../components/common/RowActionsMenu';
import AnimatedNumber from '../../components/common/AnimatedNumber';
import Stagger, { staggerItem } from '../../components/common/Stagger';
import AdminMatchDetailsModal from '../../components/admin/AdminMatchDetailsModal';
import ChangeMatchStatusModal from '../../components/admin/ChangeMatchStatusModal';
import NotifyMatchModal from '../../components/admin/NotifyMatchModal';
import { ADMIN_MATCH_TRANSITIONS, MATCH_STATUSES, MATCH_STATUS_LABELS } from '../../utils/constants';
import { cn, formatDate } from '../../utils/format';

const STAT_TILES = [
  ['', 'Total matches', Layers, 'text-brand-700 bg-brand-50'],
  ['pending', 'Pending', Clock, 'text-amber-700 bg-amber-50'],
  ['awaiting_confirmation', 'Awaiting confirmation', Hourglass, 'text-sky-700 bg-sky-50'],
  ['confirmed', 'Confirmed', Handshake, 'text-brand-700 bg-brand-50'],
  ['active', 'Active', PlayCircle, 'text-emerald-700 bg-emerald-50'],
  ['completed', 'Completed', CheckCircle2, 'text-emerald-700 bg-emerald-50'],
  ['rejected', 'Rejected', XCircle, 'text-rose-700 bg-rose-50'],
  ['cancelled', 'Cancelled', Ban, 'text-navy-600 bg-navy-50'],
  ['expired', 'Expired', Timer, 'text-navy-600 bg-navy-50'],
];
const EMPTY = { status: '', minScore: '', maxScore: '', from: '', to: '', offered: '', wanted: '', sort: 'newest' };

const Person = ({ u }) => (
  <Link to={`/users/${u?._id}`} className="flex min-w-0 items-center gap-2 hover:text-brand-700">
    <Avatar user={u} size="xs" /><span className="max-w-[9rem] truncate">{u?.name}</span>
  </Link>
);
const Resp = ({ r }) => {
  const s = r?.status || 'pending';
  const Icon = s === 'accepted' ? Check : s === 'rejected' ? X : Clock;
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium', s === 'accepted' ? 'text-emerald-700' : s === 'rejected' ? 'text-rose-700' : 'text-navy-500')}>
      <Icon size={13} /> {s === 'pending' ? 'No response' : s === 'accepted' ? 'Accepted' : 'Declined'}
    </span>
  );
};
const Skills = ({ list }) => (
  <span className="flex max-w-[11rem] flex-wrap gap-1">
    {list?.length ? list.slice(0, 2).map((s) => <span key={s._id} className="chip-muted">{s.name}</span>) : <span className="text-navy-400">—</span>}
    {list?.length > 2 && <span className="text-xs text-navy-500">+{list.length - 2}</span>}
  </span>
);

export default function AdminMatches() {
  const navigate = useNavigate();
  const [filters, setFilters] = useState(EMPTY);
  const [showFilters, setShowFilters] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = useDebounce(search.trim(), 350);
  const offered = useDebounce(filters.offered.trim(), 400);
  const wanted = useDebounce(filters.wanted.trim(), 400);
  const params = new URLSearchParams(Object.entries({ ...filters, offered, wanted, q, page }).filter(([, v]) => v !== '' && v !== undefined)).toString();
  const url = `/admin/matches?${params}`;
  const { data, setData, loading, error, refetch, refresh } = useFetch(url, [url]);

  const [detailsId, setDetailsId] = useState(null);
  const [changing, setChanging] = useState(null); // { match, preset }
  const [notifying, setNotifying] = useState(null);
  const [version, setVersion] = useState(0);
  const [returnTo, setReturnTo] = useState(null);

  useEffect(() => setPage(1), [q, offered, wanted]);
  useSocketEvent('match:updated', () => refresh());

  const set = (k) => (e) => { setPage(1); setFilters((f) => ({ ...f, [k]: e.target.value })); };
  const activeFilters = Object.entries(filters).filter(([k, v]) => v && k !== 'sort').length;
  const stats = data?.stats || {};

  const openChange = (match, preset, fromDetails = false) => {
    if (fromDetails) { setReturnTo(match._id); setDetailsId(null); }
    setChanging({ match, preset });
  };
  const onSaved = (updated) => {
    setData((d) => (d ? { ...d, items: d.items.map((m) => (m._id === updated._id ? { ...m, ...updated, user1: m.user1, user2: m.user2 } : m)) } : d));
    setVersion((v) => v + 1);
    refresh();
  };
  const closeChange = () => {
    setChanging(null);
    if (returnTo) { setDetailsId(returnTo); setReturnTo(null); }
  };

  const columns = [
    { key: 'id', header: 'Match ID', render: (m) => <button className="font-mono text-xs text-navy-500 hover:text-brand-700" title={m._id} onClick={() => setDetailsId(m._id)}>#{m._id.slice(-6)}</button> },
    { key: 'user1', header: 'User 1', render: (m) => <Person u={m.user1} /> },
    { key: 'user2', header: 'User 2', render: (m) => <Person u={m.user2} /> },
    { key: 'score', header: 'Compatibility', render: (m) => (
      <div className="w-24">
        <span className="text-sm font-semibold text-navy-800">{m.compatibilityScore}%</span>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-lavender-100"><motion.div className="h-full rounded-full bg-brand-500" initial={{ width: 0 }} animate={{ width: `${m.compatibilityScore}%` }} transition={{ duration: 0.6 }} /></div>
      </div>
    ) },
    { key: 'offered', header: 'Offered (U1 → U2)', hideOnMobile: true, render: (m) => <Skills list={m.matchedSkills?.user1Teaches?.length ? m.matchedSkills.user1Teaches : m.user1Skills?.teach} /> },
    { key: 'wanted', header: 'Wanted (U1 ← U2)', hideOnMobile: true, render: (m) => <Skills list={m.matchedSkills?.user2Teaches?.length ? m.matchedSkills.user2Teaches : m.user1Skills?.learn} /> },
    { key: 'r1', header: 'User 1 response', render: (m) => <Resp r={m.user1Response} /> },
    { key: 'r2', header: 'User 2 response', render: (m) => <Resp r={m.user2Response} /> },
    { key: 'status', header: 'Status', render: (m) => (
      <span className="flex items-center gap-1">
        <StatusBadge status={m.status} />
        {m.confirmedVia === 'admin_override' && <span title="Confirmed by admin override" className="text-amber-600"><Flag size={12} /></span>}
      </span>
    ) },
    { key: 'createdAt', header: 'Created', hideOnMobile: true, render: (m) => <span className="whitespace-nowrap">{formatDate(m.createdAt)}</span> },
    { key: 'actions', header: 'Actions', // Wide table: the actions column stays pinned and opaque at every width.
      className: 'sticky right-0 z-10 w-px bg-surface text-right shadow-[-10px_0_12px_-12px_rgba(15,23,42,0.35)]', render: (m) => {
      const allowed = ADMIN_MATCH_TRANSITIONS[m.status] || [];
      return (
        <RowActionsMenu label={`Actions for match between ${m.user1?.name} and ${m.user2?.name}`} items={[
          { label: 'View Details', icon: Eye, onClick: () => setDetailsId(m._id) },
          { label: 'View History', icon: History, onClick: () => setDetailsId(m._id) },
          { label: 'Change Status', icon: PencilLine, onClick: () => openChange(m), hidden: !allowed.length },
          { label: 'Approve (Confirm)', icon: CheckCircle2, onClick: () => openChange(m, 'confirmed'), hidden: !allowed.includes('confirmed') },
          { label: 'Mark Completed', icon: CheckCircle2, onClick: () => openChange(m, 'completed'), hidden: !allowed.includes('completed') },
          { label: 'Reactivate', icon: RotateCcw, onClick: () => openChange(m, 'pending'), hidden: !allowed.includes('pending') },
          { label: 'Reject', icon: XCircle, onClick: () => openChange(m, 'rejected'), hidden: !allowed.includes('rejected'), danger: true },
          { label: 'Cancel Match', icon: Ban, onClick: () => openChange(m, 'cancelled'), hidden: !allowed.includes('cancelled'), danger: true },
          { label: 'Notify Members', icon: Bell, onClick: () => setNotifying(m) },
          { label: 'View User 1 Profile', icon: UserRound, onClick: () => navigate(`/users/${m.user1?._id}`), hidden: !m.user1 },
          { label: 'View User 2 Profile', icon: UserRound, onClick: () => navigate(`/users/${m.user2?._id}`), hidden: !m.user2 },
        ]} />
      );
    } },
  ];

  return (
    <div>
      <PageHeader title="Match Management" subtitle="Monitor two-sided matches, review responses and step in when needed. Every change is audit-logged." />

      <Stagger className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-9">
        {STAT_TILES.map(([status, label, Icon, tone]) => {
          const on = filters.status === status;
          return (
            <motion.button
              key={label}
              variants={staggerItem}
              whileHover={{ y: -2 }}
              onClick={() => { setPage(1); setFilters((f) => ({ ...f, status })); }}
              aria-pressed={on}
              className={cn('card flex flex-col items-start gap-2 p-4 text-left transition-shadow hover:shadow-lift', on && 'ring-2 ring-brand-500')}
            >
              <span className={cn('grid h-8 w-8 place-items-center rounded-lg', tone)}><Icon size={16} /></span>
              <span className="font-display text-xl font-bold text-navy-900">{loading && !data ? '–' : <AnimatedNumber value={status ? stats[status] || 0 : stats.total || 0} />}</span>
              <span className="text-[11px] font-medium uppercase leading-tight tracking-wide text-navy-500">{label}</span>
            </motion.button>
          );
        })}
      </Stagger>

      <div className="card mb-4 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <SearchInput value={search} onChange={setSearch} placeholder="Search member name, email or match ID…" className="w-full lg:max-w-sm" />
          <select className="input lg:w-52" value={filters.status} onChange={set('status')} aria-label="Status">
            <option value="">All statuses</option>
            {MATCH_STATUSES.map((s) => <option key={s} value={s}>{MATCH_STATUS_LABELS[s]}</option>)}
          </select>
          <select className="input lg:w-44" value={filters.sort} onChange={set('sort')} aria-label="Sort">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="score">Highest compatibility</option>
          </select>
          <button className="btn-secondary" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
            <Filter size={16} /> More filters{activeFilters ? ` (${activeFilters})` : ''}
          </button>
          {(activeFilters > 0 || search) && <button className="btn-ghost" onClick={() => { setFilters(EMPTY); setSearch(''); }}>Clear all</button>}
        </div>
        <motion.div initial={false} animate={{ height: showFilters ? 'auto' : 0, opacity: showFilters ? 1 : 0 }} className="overflow-hidden">
          <div className="grid gap-3 pt-4 sm:grid-cols-2 lg:grid-cols-6">
            <label className="text-xs font-medium text-navy-600">Min compatibility<input type="number" min={0} max={100} className="input mt-1" value={filters.minScore} onChange={set('minScore')} placeholder="0" /></label>
            <label className="text-xs font-medium text-navy-600">Max compatibility<input type="number" min={0} max={100} className="input mt-1" value={filters.maxScore} onChange={set('maxScore')} placeholder="100" /></label>
            <label className="text-xs font-medium text-navy-600">Created from<input type="date" className="input mt-1" value={filters.from} onChange={set('from')} /></label>
            <label className="text-xs font-medium text-navy-600">Created to<input type="date" className="input mt-1" value={filters.to} onChange={set('to')} /></label>
            <label className="text-xs font-medium text-navy-600">Offered skill<input className="input mt-1" value={filters.offered} onChange={set('offered')} placeholder="e.g. React" /></label>
            <label className="text-xs font-medium text-navy-600">Wanted skill<input className="input mt-1" value={filters.wanted} onChange={set('wanted')} placeholder="e.g. Python" /></label>
          </div>
        </motion.div>
      </div>

      {error ? <ErrorState message={error} onRetry={refetch} /> : (
        <div className="card overflow-hidden">
          <DataTable columns={columns} rows={data?.items} loading={loading} emptyIcon={Sparkles} emptyTitle="No matches" emptyDescription={activeFilters || q ? 'No matches fit these filters.' : 'Matches appear as members discover each other.'} />
        </div>
      )}
      <Pagination pagination={data?.pagination} onChange={setPage} />

      <AdminMatchDetailsModal
        matchId={detailsId}
        version={version}
        onClose={() => setDetailsId(null)}
        onChangeStatus={(m) => openChange(m, undefined, true)}
        onNotify={(m) => { setReturnTo(m._id); setDetailsId(null); setNotifying(m); }}
      />
      <ChangeMatchStatusModal match={changing?.match} preset={changing?.preset} onClose={closeChange} onSaved={onSaved} />
      <NotifyMatchModal
        match={notifying}
        onClose={() => { setNotifying(null); if (returnTo) { setDetailsId(returnTo); setReturnTo(null); } }}
        onSent={() => setVersion((v) => v + 1)}
      />
    </div>
  );
}
