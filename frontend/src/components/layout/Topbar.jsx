import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, ChevronDown, User, Settings, LogOut, Flame, Coins } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import Avatar from '../common/Avatar';
import ThemeToggle from '../common/ThemeToggle';
import NotificationDropdown from './NotificationDropdown';
import { useAuth } from '../../context/AuthContext';
import { useSocket } from '../../context/SocketContext';

export default function Topbar({ onMenu, showStats = true, title }) {
  const { user, logout } = useAuth();
  const { connected } = useSocket();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-navy-100/70 bg-surface/80 px-4 backdrop-blur-lg sm:px-6">
      <button className="rounded-lg p-2 text-navy-600 hover:bg-lavender-100 lg:hidden" onClick={onMenu} aria-label="Open menu">
        <Menu size={20} />
      </button>
      {title && <span className="hidden text-sm font-semibold text-navy-500 sm:block">{title}</span>}
      <div className="flex-1" />
      {showStats && user && (
        <div className="hidden items-center gap-2 sm:flex">
          <span className="chip bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-100" title="Learning streak">
            <Flame size={14} /> {user.streak?.current || 0} day streak
          </span>
          <span className="chip bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100" title="Points">
            <Coins size={14} /> {user.points} pts
          </span>
        </div>
      )}
      <span className={`hidden h-2 w-2 rounded-full sm:block ${connected ? 'bg-emerald-500' : 'bg-navy-200'}`} title={connected ? 'Real-time connected' : 'Connecting…'} />
      <ThemeToggle />
      <NotificationDropdown />
      <div className="relative" ref={ref}>
        <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-xl p-1 pr-2 transition hover:bg-lavender-100">
          <Avatar user={user} size="sm" />
          <span className="hidden max-w-[120px] truncate text-sm font-medium text-navy-800 md:block">{user?.name}</span>
          <ChevronDown size={16} className="text-navy-400" />
        </button>
        <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            style={{ transformOrigin: 'top right' }}
            className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-navy-100 bg-surface py-1.5 shadow-2xl">
            <div className="border-b border-navy-50 px-4 py-2.5">
              <p className="truncate text-sm font-semibold">{user?.name}</p>
              <p className="truncate text-xs text-navy-400">{user?.email}</p>
            </div>
            {user?.role !== 'admin' && (
              <Link to={`/users/${user?._id}`} onClick={() => setOpen(false)} className="flex items-center gap-2.5 px-4 py-2 text-sm text-navy-700 hover:bg-lavender-50">
                <User size={16} /> View public profile
              </Link>
            )}
            <Link to={user?.role === 'admin' ? '/admin/settings' : '/settings'} onClick={() => setOpen(false)} className="flex items-center gap-2.5 px-4 py-2 text-sm text-navy-700 hover:bg-lavender-50">
              <Settings size={16} /> Account settings
            </Link>
            <button onClick={logout} className="flex w-full items-center gap-2.5 px-4 py-2 text-sm text-rose-600 hover:bg-rose-50">
              <LogOut size={16} /> Logout
            </button>
          </motion.div>
        )}
        </AnimatePresence>
      </div>
    </header>
  );
}
