import { NavLink } from 'react-router-dom';
import { LogOut, X } from 'lucide-react';
import Logo from '../common/Logo';
import { cn } from '../../utils/format';
import { useAuth } from '../../context/AuthContext';

/** Shared sidebar used by both the user dashboard and admin panel. */
export default function Sidebar({ items, open, onClose, footer, homeTo = '/dashboard', badge }) {
  const { logout } = useAuth();
  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-navy-950/40 backdrop-blur-sm lg:hidden" onClick={onClose} />}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-navy-950 text-navy-200 transition-transform duration-200 lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex h-16 items-center justify-between px-5">
          <Logo light to={homeTo} />
          <button className="rounded-lg p-1.5 text-navy-300 hover:bg-white/10 lg:hidden" onClick={onClose} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>
        {badge && <div className="px-5 pb-2">{badge}</div>}
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3 scrollbar-thin">
          {items.map((item) =>
            item.section ? (
              <p key={item.section} className="px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-navy-400">{item.section}</p>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onClose}
                className={({ isActive }) =>
                  cn(
                    'group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                    isActive ? 'bg-gradient-to-r from-brand-600 to-brand-700 text-white shadow-lg shadow-brand-900/30' : 'text-navy-300 hover:bg-white/5 hover:text-white'
                  )
                }
              >
                <item.icon size={18} className="shrink-0" />
                <span className="flex-1">{item.label}</span>
                {item.count > 0 && <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">{item.count}</span>}
              </NavLink>
            )
          )}
        </nav>
        {footer}
        <div className="border-t border-white/10 p-3">
          <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-navy-300 transition hover:bg-rose-500/10 hover:text-rose-300">
            <LogOut size={18} /> Logout
          </button>
        </div>
      </aside>
    </>
  );
}
