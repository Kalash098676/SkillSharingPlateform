import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, CheckCheck, MessageSquare, Handshake, CalendarClock, Award, Star, Info, Coins, Sparkles, UserCheck, UserX, HeartHandshake, XCircle, RefreshCw, PlayCircle, ShieldAlert, Video, LogIn, LogOut, VideoOff } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { useAuth } from '../../context/AuthContext';
import { notificationTarget, notificationsPath } from '../../utils/notificationLink';
import { cn, timeAgo } from '../../utils/format';
import EmptyState from '../common/EmptyState';

export const NOTIFICATION_ICONS = {
  message: MessageSquare, exchange_request: Handshake, exchange_accepted: Handshake, exchange_rejected: Handshake,
  exchange_cancelled: Handshake, exchange_completed: Handshake, exchange_status_changed: Handshake, session_proposed: CalendarClock, session_updated: CalendarClock,
  session_reminder: CalendarClock, session_completed: CalendarClock, badge: Award, review: Star, points: Coins, system: Info,
  match_recommended: Sparkles, match_accepted: UserCheck, match_rejected: UserX, match_confirmed: HeartHandshake,
  match_cancelled: XCircle, match_status_changed: RefreshCw, session_started: PlayCircle, admin_message: ShieldAlert,
  meeting_ready: Video, meeting_joined: LogIn, meeting_left: LogOut, meeting_cancelled: VideoOff, session_auto_scheduled: CalendarClock,
};

export default function NotificationDropdown() {
  const { items, unreadCount, markRead, markAllRead, loading } = useNotifications();
  const { isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const openItem = (n) => {
    if (!n.isRead) markRead(n._id);
    setOpen(false);
    const target = notificationTarget(n.link, isAdmin);
    if (target) navigate(target);
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="relative rounded-xl p-2.5 text-navy-600 transition hover:bg-lavender-100 hover:text-brand-700" aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'} aria-expanded={open}>
        <motion.span key={unreadCount} className="block" animate={unreadCount ? { rotate: [0, -14, 12, -8, 6, 0] } : {}} transition={{ duration: 0.6 }}>
          <Bell size={20} />
        </motion.span>
        <AnimatePresence>
        {unreadCount > 0 && (
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }} className="absolute right-1 top-1 grid min-h-[18px] min-w-[18px] place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-surface">
            {unreadCount > 99 ? '99+' : unreadCount}
          </motion.span>
        )}
        </AnimatePresence>
      </button>
      <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: -6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.97 }}
          transition={{ duration: 0.15 }}
          style={{ transformOrigin: 'top right' }}
          className="absolute right-0 z-50 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-2xl border border-navy-100 bg-surface shadow-2xl">
          <div className="flex items-center justify-between border-b border-navy-50 px-4 py-3">
            <h3 className="text-sm font-semibold">Notifications {unreadCount > 0 && <span className="text-brand-600">({unreadCount})</span>}</h3>
            {unreadCount > 0 && (
              <button onClick={markAllRead} className="flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-800">
                <CheckCheck size={14} /> Mark all as read
              </button>
            )}
          </div>
          <div className="max-h-[420px] overflow-y-auto scrollbar-thin">
            {!loading && items.length === 0 ? (
              <EmptyState icon={Bell} title="You're all caught up" description="New requests, messages and session updates will appear here." compact />
            ) : (
              items.map((n, i) => {
                const Icon = NOTIFICATION_ICONS[n.type] || Info;
                return (
                  <motion.button
                    initial={{ opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Math.min(i, 8) * 0.03 }}
                    key={n._id} onClick={() => openItem(n)} className={cn('flex w-full gap-3 px-4 py-3 text-left transition hover:bg-lavender-50', !n.isRead && 'bg-brand-50/40')}>
                    <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl', n.isRead ? 'bg-navy-50 text-navy-400' : 'bg-brand-100 text-brand-700')}>
                      <Icon size={16} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-navy-900">{n.title}</span>
                      {n.message && <span className="line-clamp-2 block text-xs text-navy-500">{n.message}</span>}
                      <span className="mt-0.5 block text-[11px] text-navy-400">{timeAgo(n.createdAt)}</span>
                    </span>
                    {!n.isRead && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600" />}
                  </motion.button>
                );
              })
            )}
          </div>
          <Link to={notificationsPath(isAdmin)} onClick={() => setOpen(false)} className="block border-t border-navy-50 py-2.5 text-center text-sm font-medium text-brand-600 hover:bg-lavender-50">
            View all notifications
          </Link>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
