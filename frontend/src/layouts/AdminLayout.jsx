import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { LayoutDashboard, Users, BookOpen, Handshake, CalendarDays, Flag, Star, BarChart3, Settings, ShieldCheck, Sparkles, Video } from 'lucide-react';
import Sidebar from '../components/layout/Sidebar';
import Topbar from '../components/layout/Topbar';
import PageTransition from '../components/common/PageTransition';

const ITEMS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/skills', label: 'Skills', icon: BookOpen },
  { to: '/admin/matches', label: 'Match Management', icon: Sparkles },
  { to: '/admin/exchanges', label: 'Exchanges', icon: Handshake },
  { to: '/admin/sessions', label: 'Sessions', icon: CalendarDays },
  { to: '/admin/meetings', label: 'Meeting Management', icon: Video },
  { to: '/admin/reports', label: 'Reports', icon: Flag },
  { to: '/admin/reviews', label: 'Reviews', icon: Star },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

export default function AdminLayout() {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-screen">
      <Sidebar
        items={ITEMS}
        open={open}
        onClose={() => setOpen(false)}
        homeTo="/admin"
        badge={<span className="chip bg-brand-500/20 text-brand-200"><ShieldCheck size={12} /> Admin console</span>}
      />
      <div className="lg:pl-64">
        <Topbar onMenu={() => setOpen(true)} showStats={false} title="Administration" />
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
          <PageTransition><Outlet /></PageTransition>
        </main>
      </div>
    </div>
  );
}
