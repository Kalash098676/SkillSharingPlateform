import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useLocation } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from './AuthContext';
import useSocketEvent from '../hooks/useSocketEvent';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const location = useLocation();
  const [items, setItems] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { data } = await api.get('/notifications?limit=10');
      setItems(data.items);
      setUnreadCount(data.unreadCount);
    } catch { /* handled by interceptor */ } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) load();
    else { setItems([]); setUnreadCount(0); }
  }, [user, load]);

  useSocketEvent('notification:new', (n) => {
    // message notifications are collapsed server-side: replace the old unread one
    const replaced = itemsRef.current.find((x) => n.type === 'message' && x.type === 'message' && x.link === n.link && !x.isRead);
    setItems((prev) => [n, ...prev.filter((x) => !replaced || x._id !== replaced._id)].slice(0, 10));
    if (!replaced) setUnreadCount((c) => c + 1);
    // Don't toast chat messages for the conversation the user is looking at.
    if (n.type === 'message' && location.pathname === n.link) return;
    // Inside a meeting room, the room shows its own join/leave toasts.
    if (['meeting_joined', 'meeting_left'].includes(n.type) && location.pathname === n.link) return;
    const icon = n.type === 'badge' ? '🏅' : n.type === 'message' ? '💬' : n.type.startsWith('meeting_') || n.type === 'session_started' ? '🎥' : '🔔';
    toast(n.title, { icon, id: n.type.startsWith('meeting_') ? `${n.type}:${n.link}` : undefined });
  });

  const markRead = useCallback(async (id) => {
    setItems((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
    await api.patch(`/notifications/${id}/read`).catch(() => {});
  }, []);

  const markAllRead = useCallback(async () => {
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    await api.patch('/notifications/read-all').catch(() => {});
  }, []);

  const value = useMemo(() => ({ items, unreadCount, loading, reload: load, markRead, markAllRead, setUnreadCount }), [items, unreadCount, loading, load, markRead, markAllRead]);
  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export const useNotifications = () => useContext(NotificationContext);
