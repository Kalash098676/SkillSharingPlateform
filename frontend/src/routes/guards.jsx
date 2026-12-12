import { useRef } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FullPageLoader } from '../components/common/LoadingSpinner';

export function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoader />;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  return children || <Outlet />;
}

/** UI guard only — the API enforces admin authorization independently on every request. */
export function AdminRoute({ children }) {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoader />;
  if (!isAuthenticated) return <Navigate to="/login" replace state={{ from: location }} />;
  if (!isAdmin) return <Navigate to="/dashboard" replace />;
  return children || <Outlet />;
}

/** Members-only area for regular users; admins are sent to their console. */
export function UserRoute({ children }) {
  const { isAdmin } = useAuth();
  if (isAdmin) return <Navigate to="/admin" replace />;
  return children || <Outlet />;
}

/**
 * Login/register pages. People who arrive already signed in are sent to their home. Someone who signs in
 * on one of these pages is not: the page itself navigates (new members to onboarding, others back to the
 * page that sent them to log in). Redirecting here too raced that navigation and always won.
 */
export function GuestRoute({ children }) {
  const { isAuthenticated, isAdmin, loading } = useAuth();
  const arrivedSignedIn = useRef(null);
  if (loading) return <FullPageLoader />;
  if (arrivedSignedIn.current === null) arrivedSignedIn.current = isAuthenticated;
  if (isAuthenticated) return arrivedSignedIn.current ? <Navigate to={isAdmin ? '/admin' : '/dashboard'} replace /> : <FullPageLoader />;
  return children || <Outlet />;
}
