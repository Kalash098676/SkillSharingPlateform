import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Eye, UserX, UserCheck, Users, Flag } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import useDebounce from '../../hooks/useDebounce';
import api, { getErrorMessage } from '../../services/api';
import PageHeader from '../../components/common/PageHeader';
import SearchInput from '../../components/common/SearchInput';
import DataTable from '../../components/common/DataTable';
import Pagination from '../../components/common/Pagination';
import Avatar from '../../components/common/Avatar';
import StatusBadge from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import ConfirmationModal from '../../components/common/ConfirmationModal';
import ErrorState from '../../components/common/ErrorState';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { formatDate, timeAgo } from '../../utils/format';

function UserDetailModal({ userId, onClose, onToggle }) {
  const { data, loading } = useFetch(userId ? `/admin/users/${userId}` : null, [userId], { skip: !userId });
  return (
    <Modal open={Boolean(userId)} onClose={onClose} title="User details" size="lg">
      {loading || !data ? <div className="py-10 text-center"><LoadingSpinner /></div> : (
        <div className="space-y-5">
          <div className="flex items-center gap-4">
            <Avatar user={data.user} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="text-lg font-semibold">{data.user.name}</p>
              <p className="text-sm text-navy-500">{data.user.email}</p>
              <div className="mt-1 flex gap-2"><StatusBadge status={data.user.role} /><StatusBadge status={data.user.status} /></div>
            </div>
            {data.user.role !== 'admin' && (
              <button className={data.user.status === 'active' ? 'btn-danger btn-sm' : 'btn-success btn-sm'} onClick={() => onToggle(data.user)}>
                {data.user.status === 'active' ? 'Suspend' : 'Reactivate'}
              </button>
            )}
          </div>
          {data.user.suspendedReason && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">Suspension reason: {data.user.suspendedReason}</p>}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[['Points', data.user.points], ['Exchanges', data.stats.exchanges], ['Sessions', data.stats.sessionsCompleted], ['Badges', data.stats.badges]].map(([l, v]) => (
              <div key={l} className="rounded-xl bg-lavender-50 p-3"><p className="font-display text-xl font-bold">{v}</p><p className="text-xs text-navy-500">{l}</p></div>
            ))}
          </div>
          <div className="text-sm">
            <p><span className="text-navy-400">Joined:</span> {formatDate(data.user.createdAt)} · <span className="text-navy-400">Last seen:</span> {timeAgo(data.user.lastSeen)}</p>
            {data.user.location && <p><span className="text-navy-400">Location:</span> {data.user.location}</p>}
            {data.user.bio && <p className="mt-2 text-navy-600">{data.user.bio}</p>}
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase text-navy-400">Skills</p>
            <div className="flex flex-wrap gap-1.5">
              {data.skills.length === 0 ? <span className="text-sm text-navy-400">None</span> : data.skills.map((s) => (
                <span key={s._id} className={s.type === 'teach' ? 'chip-teach' : 'chip-learn'}>{s.skill?.name}</span>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 flex items-center gap-1 text-xs font-semibold uppercase text-navy-400"><Flag size={12} /> Reports against this user ({data.reports.length})</p>
            {data.reports.length === 0 ? <p className="text-sm text-navy-400">No reports.</p> : (
              <ul className="space-y-2">
                {data.reports.map((r) => (
                  <li key={r._id} className="rounded-xl border border-navy-50 p-3 text-sm">
                    <div className="flex justify-between"><b className="capitalize">{r.reason.replace(/-/g, ' ')}</b><StatusBadge status={r.status} /></div>
                    <p className="text-xs text-navy-400">by {r.reporter?.name} · {timeAgo(r.createdAt)}</p>
                    {r.description && <p className="mt-1 text-navy-600">{r.description}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {data.user.role !== 'admin' && <Link to={`/users/${data.user._id}`} className="btn-secondary btn-sm" target="_blank">Open public profile</Link>}
        </div>
      )}
    </Modal>
  );
}

export default function AdminUsers() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [role, setRole] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const dq = useDebounce(q);
  const url = `/admin/users?${new URLSearchParams({ q: dq, status, role, sort, page })}`;
  const { data, loading, error, refetch, refresh } = useFetch(url, [url]);
  const [viewing, setViewing] = useState(null);
  const [toggling, setToggling] = useState(null);
  const [reason, setReason] = useState('');

  const toggle = async () => {
    const next = toggling.status === 'active' ? 'suspended' : 'active';
    try {
      await api.patch(`/admin/users/${toggling._id}/status`, { status: next, reason });
      toast.success(next === 'suspended' ? `${toggling.name} suspended` : `${toggling.name} reactivated`);
      setViewing(null);
      refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };

  const columns = [
    { key: 'user', header: 'User', render: (u) => (
      <div className="flex items-center gap-3"><Avatar user={u} size="sm" /><div className="min-w-0"><p className="truncate font-medium text-navy-900">{u.name}</p><p className="truncate text-xs text-navy-400">{u.email}</p></div></div>
    ) },
    { key: 'role', header: 'Role', render: (u) => <StatusBadge status={u.role} /> },
    { key: 'status', header: 'Status', render: (u) => <StatusBadge status={u.status} /> },
    { key: 'points', header: 'Points', hideOnMobile: true },
    { key: 'reports', header: 'Reports', hideOnMobile: true, render: (u) => (u.reportCount ? <span className="font-semibold text-rose-600">{u.reportCount}</span> : '—') },
    { key: 'joined', header: 'Joined', hideOnMobile: true, render: (u) => formatDate(u.createdAt) },
    { key: 'actions', header: '', className: 'text-right', render: (u) => (
      <div className="flex justify-end gap-1">
        <button className="btn-ghost btn-sm" onClick={() => setViewing(u._id)} aria-label={`View ${u.name}`}><Eye size={15} /></button>
        {u.role !== 'admin' && (
          <button className={u.status === 'active' ? 'btn-ghost btn-sm text-rose-600' : 'btn-ghost btn-sm text-emerald-600'} onClick={() => { setReason(''); setToggling(u); }} aria-label={u.status === 'active' ? 'Suspend' : 'Reactivate'}>
            {u.status === 'active' ? <UserX size={15} /> : <UserCheck size={15} />}
          </button>
        )}
      </div>
    ) },
  ];

  return (
    <div>
      <PageHeader title="Users" subtitle="Search, inspect and moderate member accounts." />
      <div className="card mb-4 flex flex-col gap-3 p-4 md:flex-row">
        <SearchInput className="flex-1" value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search by name, email or location" />
        <select className="input md:w-40" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Status"><option value="">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option></select>
        <select className="input md:w-36" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} aria-label="Role"><option value="">All roles</option><option value="user">Users</option><option value="admin">Admins</option></select>
        <select className="input md:w-40" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="points">Most points</option><option value="name">Name</option></select>
      </div>
      {error ? <ErrorState message={error} onRetry={refetch} /> : (
        <div className="card overflow-hidden">
          <DataTable columns={columns} rows={data?.items} loading={loading} emptyIcon={Users} emptyTitle="No users found" />
        </div>
      )}
      <Pagination pagination={data?.pagination} onChange={setPage} />

      <UserDetailModal userId={viewing} onClose={() => setViewing(null)} onToggle={(u) => { setReason(''); setToggling(u); }} />
      {toggling && (
        <ConfirmationModal
          open
          onClose={() => setToggling(null)}
          onConfirm={toggle}
          danger={toggling.status === 'active'}
          title={toggling.status === 'active' ? `Suspend ${toggling.name}?` : `Reactivate ${toggling.name}?`}
          confirmText={toggling.status === 'active' ? 'Suspend' : 'Reactivate'}
          message={toggling.status === 'active' ? 'They will be logged out immediately and cannot log in until reactivated.' : 'They will regain full access to SkillBridge.'}
        >
          {toggling.status === 'active' && (
            <input className="input mt-3" placeholder="Reason (shown to the user)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
          )}
        </ConfirmationModal>
      )}
    </div>
  );
}
