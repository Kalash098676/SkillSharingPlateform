import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { MotionConfig } from 'framer-motion';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { NotificationProvider } from './context/NotificationContext';
import AppRoutes from './routes/AppRoutes';
import { FullPageLoader } from './components/common/LoadingSpinner';

function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) {
        setTimeout(() => el.scrollIntoView({ behavior: 'smooth' }), 50);
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

function Shell() {
  const { loading } = useAuth();
  if (loading) return <FullPageLoader />;
  return (
    <SocketProvider>
      <NotificationProvider>
        <ScrollManager />
        <AppRoutes />
      </NotificationProvider>
    </SocketProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ThemeProvider>
        {/* reducedMotion=user: animations are replaced by instant changes when the OS asks for less motion */}
        <MotionConfig reducedMotion="user">
          <Shell />
        </MotionConfig>
      </ThemeProvider>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3500,
          style: { borderRadius: '14px', background: 'rgb(var(--c-navy-900))', color: '#fff', fontSize: '14px', padding: '10px 14px', border: '1px solid rgb(255 255 255 / .08)' },
          success: { iconTheme: { primary: 'rgb(var(--c-success-400))', secondary: 'rgb(var(--c-navy-900))' } },
        }}
      />
    </AuthProvider>
  );
}
