import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import {
  LayoutDashboard, Sparkles, Compass, Handshake, MessageSquare, CalendarDays, Trophy, Award, UserCircle, Bell, Settings,
} from 'lucide-react';
import Sidebar from '../components/layout/Sidebar';
import Topbar from '../components/layout/Topbar';
import PageTransition from '../components/common/PageTransition';
import { useAuth } from '../context/AuthContext';

export default function DashboardLayout({ children }) {
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  const items = [
    { section: 'Main' },
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/matches', label: 'My Matches', icon: Sparkles },
    { to: '/explore', label: 'Explore Skills', icon: Compass },
    { section: 'Exchange' },
    { to: '/exchanges', label: 'Exchanges', icon: Handshake },
    { to: '/chat', label: 'Messages', icon: MessageSquare },
    { to: '/sessions', label: 'Sessions', icon: CalendarDays },
    { section: 'Growth' },
    { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
    { to: '/achievements', label: 'Achievements', icon: Award },
    { section: 'Account' },
    { to: '/profile', label: 'My Profile', icon: UserCircle },
    { to: '/notifications', label: 'Notifications', icon: Bell },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];
  const completion = user?.profileCompletion ?? 0;
  const footer =
    completion < 100 ? (
      <Link to="/profile" className="mx-3 mb-3 block rounded-2xl bg-white/5 p-4 transition hover:bg-white/10">
        <p className="text-xs font-semibold text-white">Profile {completion}% complete</p>
        <div className="mt-2 h-1.5 rounded-full bg-white/10">
          <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600" style={{ width: `${completion}%` }} />
        </div>
        <p className="mt-2 text-[11px] text-navy-300">Complete profiles get better matches.</p>
      </Link>
    ) : null;

  return (
    <div className="min-h-screen">
      <Sidebar items={items} open={open} onClose={() => setOpen(false)} footer={footer} />
      <div className="lg:pl-64">
        <Topbar onMenu={() => setOpen(true)} />
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
          <PageTransition>{children || <Outlet />}</PageTransition>
        </main>
      </div>
    </div>
  );
}
