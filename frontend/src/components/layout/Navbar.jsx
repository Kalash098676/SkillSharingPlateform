import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Menu, X, LayoutDashboard } from 'lucide-react';
import Logo from '../common/Logo';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../utils/format';
import ThemeToggle from '../common/ThemeToggle';

const LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/#how-it-works', label: 'How It Works', hash: true },
  { to: '/explore', label: 'Explore Skills' },
  { to: '/about', label: 'About' },
];

export default function Navbar() {
  const { isAuthenticated, isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname, location.hash]);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const linkCls = ({ isActive }) => cn('rounded-lg px-3 py-2 text-sm font-medium transition', isActive ? 'text-brand-700' : 'text-navy-600 hover:text-navy-900');

  return (
    <header className={cn('sticky top-0 z-40 transition-all', scrolled ? 'border-b border-navy-100/70 bg-surface/80 backdrop-blur-lg' : 'bg-transparent')}>
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <div className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) =>
            l.hash ? (
              <Link key={l.label} to={l.to} className="rounded-lg px-3 py-2 text-sm font-medium text-navy-600 hover:text-navy-900">{l.label}</Link>
            ) : (
              <NavLink key={l.label} to={l.to} end={l.end} className={linkCls}>{l.label}</NavLink>
            )
          )}
        </div>
        <div className="hidden items-center gap-2 md:flex">
          <ThemeToggle />
          {isAuthenticated ? (
            <Link to={isAdmin ? '/admin' : '/dashboard'} className="btn-primary">
              <LayoutDashboard size={16} /> {isAdmin ? 'Admin panel' : 'Dashboard'}
            </Link>
          ) : (
            <>
              <Link to="/login" className="btn-ghost">Login</Link>
              <Link to="/register" className="btn-primary">Get Started</Link>
            </>
          )}
        </div>
        <ThemeToggle className="md:hidden" />
        <button className="rounded-lg p-2 text-navy-700 md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Toggle menu">
          {open ? <X size={22} /> : <Menu size={22} />}
        </button>
      </nav>
      {open && (
        <div className="animate-fade-up border-t border-navy-100 bg-surface px-4 pb-4 md:hidden">
          <div className="flex flex-col py-2">
            {LINKS.map((l) => (
              <Link key={l.label} to={l.to} className="rounded-lg px-3 py-2.5 text-sm font-medium text-navy-700 hover:bg-lavender-50">{l.label}</Link>
            ))}
          </div>
          {isAuthenticated ? (
            <Link to={isAdmin ? '/admin' : '/dashboard'} className="btn-primary w-full">Go to {isAdmin ? 'admin panel' : 'dashboard'}</Link>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Link to="/login" className="btn-secondary">Login</Link>
              <Link to="/register" className="btn-primary">Get Started</Link>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
