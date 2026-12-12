import { Link } from 'react-router-dom';
import { Users, UserCheck, BookOpen, Handshake, CheckCircle2, CalendarDays, Flag, UserPlus, Wifi, ArrowRight, UserX, Clock } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import PageHeader from '../../components/common/PageHeader';
import StatisticsCard from '../../components/cards/StatisticsCard';
import Avatar from '../../components/common/Avatar';
import StatusBadge from '../../components/common/StatusBadge';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import Skeleton from '../../components/common/Skeleton';
import { timeAgo } from '../../utils/format';

export default function AdminOverview() {
  const { data, loading, error, refetch } = useFetch('/admin/overview');
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  const s = data?.stats || {};
  return (
    <div className="space-y-6">
      <PageHeader title="Platform overview" subtitle="Live health of the SkillBridge community." actions={<Link to="/admin/analytics" className="btn-secondary">Analytics <ArrowRight size={16} /></Link>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatisticsCard icon={Users} label="Registered users" value={s.totalUsers} hint={`+${s.newUsers || 0} this week`} loading={loading} tone="violet" />
        <StatisticsCard icon={UserCheck} label="Active users (7d)" value={s.activeUsers} hint={`${s.onlineNow || 0} online now`} loading={loading} tone="emerald" />
        <StatisticsCard icon={BookOpen} label="Total skills" value={s.totalSkills} loading={loading} tone="sky" />
        <StatisticsCard icon={Handshake} label="Active exchanges" value={s.activeExchanges} hint={`${s.pendingExchanges || 0} pending`} loading={loading} tone="navy" />
        <StatisticsCard icon={CheckCircle2} label="Completed exchanges" value={s.completedExchanges} loading={loading} tone="emerald" />
        <StatisticsCard icon={CalendarDays} label="Total sessions" value={s.totalSessions} loading={loading} tone="amber" />
        <StatisticsCard icon={Flag} label="Pending reports" value={s.pendingReports} loading={loading} tone="rose" />
        <StatisticsCard icon={UserX} label="Suspended users" value={s.suspendedUsers} loading={loading} tone="navy" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card min-w-0 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="section-title flex items-center gap-2"><UserPlus size={16} /> Newest members</h2>
            <Link to="/admin/users" className="btn-ghost btn-sm">All users</Link>
          </div>
          {loading ? <Skeleton className="h-48" /> : data.recentUsers.length === 0 ? <EmptyState icon={Users} title="No users yet" compact /> : (
            <ul className="divide-y divide-navy-50">
              {data.recentUsers.map((u) => (
                <li key={u._id} className="flex items-center gap-3 py-2.5">
                  <Avatar user={u} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{u.name}</p>
                    <p className="truncate text-xs text-navy-400">{u.email}</p>
                  </div>
                  <span className="flex items-center gap-1 text-xs text-navy-400"><Clock size={12} />{timeAgo(u.createdAt)}</span>
                  <StatusBadge status={u.status} />
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card min-w-0 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="section-title flex items-center gap-2"><Flag size={16} /> Pending reports</h2>
            <Link to="/admin/reports" className="btn-ghost btn-sm">Review</Link>
          </div>
          {loading ? <Skeleton className="h-48" /> : data.recentReports.length === 0 ? (
            <EmptyState icon={Flag} title="No pending reports" description="The community is behaving nicely." compact />
          ) : (
            <ul className="divide-y divide-navy-50">
              {data.recentReports.map((r) => (
                <li key={r._id} className="py-2.5 text-sm">
                  <p><b>{r.reporter?.name}</b> reported <b>{r.reportedUser?.name}</b></p>
                  <p className="text-xs text-navy-400">{r.reason.replace(/-/g, ' ')} · {timeAgo(r.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <p className="flex items-center gap-1.5 text-xs text-navy-400"><Wifi size={12} /> “Online now” counts users with an open real-time connection.</p>
    </div>
  );
}
