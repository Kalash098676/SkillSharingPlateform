import { Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import DashboardLayout from './DashboardLayout';
import PublicLayout from './PublicLayout';

/** Pages like Explore and public profiles render inside the dashboard for members, or the marketing shell for visitors. */
export default function AdaptiveLayout() {
  const { isAuthenticated, isAdmin } = useAuth();
  if (isAuthenticated && !isAdmin) return <DashboardLayout><Outlet /></DashboardLayout>;
  return (
    <PublicLayout>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <Outlet />
      </div>
    </PublicLayout>
  );
}
