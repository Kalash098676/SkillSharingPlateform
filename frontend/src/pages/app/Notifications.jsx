import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Bell, CheckCheck, Trash2, Info } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import useSocketEvent from '../../hooks/useSocketEvent';
import api, { getErrorMessage } from '../../services/api';
import { useNotifications } from '../../context/NotificationContext';
import { useAuth } from '../../context/AuthContext';
import { notificationTarget } from '../../utils/notificationLink';
import PageHeader from '../../components/common/PageHeader';
import Tabs from '../../components/common/Tabs';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import Pagination from '../../components/common/Pagination';
import { SkeletonRows } from '../../components/common/Skeleton';
import { NOTIFICATION_ICONS } from '../../components/layout/NotificationDropdown';
import { cn, timeAgo } from '../../utils/format';

export default function Notifications() {
  const navigate = useNavigate();
  const ctx = useNotifications();
  const { isAdmin } = useAuth();
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const url = `/notifications?page=${page}&limit=15${filter === 'unread' ? '&unread=true' : ''}`;
  const { data, loading, error, refetch, refresh, setData } = useFetch(url, [url]);
  useSocketEvent('notification:new', () => refresh());

  const open = async (n) => {
    if (!n.isRead) {
      await ctx.markRead(n._id);
      setData((d) => ({ ...d, items: d.items.map((x) => (x._id === n._id ? { ...x, isRead: true } : x)) }));
    }
    const target = notificationTarget(n.link, isAdmin);
    if (target) navigate(target);
  };

  const remove = async (n) => {
    try {
      await api.delete(`/notifications/${n._id}`);
      if (data.items.length === 1 && page > 1) setPage((p) => p - 1);
      else refresh();
      ctx.reload();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const markAll = async () => {
    await ctx.markAllRead();
    refresh();
    toast.success('All notifications marked as read');
  };

  return (
    <div>
      <PageHeader
        title="Notifications"
        subtitle="Requests, messages, sessions, reviews and achievements."
        actions={ctx.unreadCount > 0 && <button className="btn-secondary" onClick={markAll}><CheckCheck size={16} /> Mark all as read</button>}
      />
      <Tabs
        className="mb-4"
        active={filter}
        onChange={(v) => { setFilter(v); setPage(1); }}
        tabs={[{ value: 'all', label: 'All' }, { value: 'unread', label: 'Unread', count: ctx.unreadCount }]}
      />
      {error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : (
        <div className="card overflow-hidden">
          {loading ? <SkeletonRows rows={6} /> : data.items.length === 0 ? (
            <EmptyState icon={Bell} title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'} description="You're all caught up." />
          ) : (
            <ul className="divide-y divide-navy-50">
              {data.items.map((n) => {
                const Icon = NOTIFICATION_ICONS[n.type] || Info;
                return (
                  <li key={n._id} className={cn('group flex items-start gap-3 px-5 py-4 transition hover:bg-lavender-50', !n.isRead && 'bg-brand-50/40')}>
                    <span className={cn('grid h-10 w-10 shrink-0 place-items-center rounded-xl', n.isRead ? 'bg-navy-50 text-navy-400' : 'bg-brand-100 text-brand-700')}><Icon size={18} /></span>
                    <button className="min-w-0 flex-1 text-left" onClick={() => open(n)}>
                      <p className="text-sm font-medium text-navy-900">{n.title}</p>
                      {n.message && <p className="text-sm text-navy-500">{n.message}</p>}
                      <p className="mt-0.5 text-xs text-navy-400">{timeAgo(n.createdAt)}</p>
                    </button>
                    {!n.isRead && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-brand-600" aria-label="Unread" />}
                    <button onClick={() => remove(n)} className="rounded-lg p-2 text-navy-300 opacity-100 transition hover:bg-rose-50 hover:text-rose-600 sm:opacity-0 sm:group-hover:opacity-100" aria-label="Delete notification">
                      <Trash2 size={15} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      {data && <Pagination pagination={data.pagination} onChange={setPage} />}
    </div>
  );
}
