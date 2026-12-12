import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import PublicLayout from '../layouts/PublicLayout';
import DashboardLayout from '../layouts/DashboardLayout';
import AdminLayout from '../layouts/AdminLayout';
import AdaptiveLayout from '../layouts/AdaptiveLayout';
import { AdminRoute, GuestRoute, ProtectedRoute, UserRoute } from './guards';
import { FullPageLoader } from '../components/common/LoadingSpinner';
import LoadingSpinner from '../components/common/LoadingSpinner';

const Landing = lazy(() => import('../pages/public/Landing'));
const About = lazy(() => import('../pages/public/About'));
const NotFound = lazy(() => import('../pages/public/NotFound'));
const Login = lazy(() => import('../pages/auth/Login'));
const Register = lazy(() => import('../pages/auth/Register'));
const ForgotPassword = lazy(() => import('../pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('../pages/auth/ResetPassword'));

const Dashboard = lazy(() => import('../pages/app/Dashboard'));
const Profile = lazy(() => import('../pages/app/Profile'));
const UserProfile = lazy(() => import('../pages/app/UserProfile'));
const Matches = lazy(() => import('../pages/app/Matches'));
const Explore = lazy(() => import('../pages/app/Explore'));
const SkillDetail = lazy(() => import('../pages/app/SkillDetail'));
const Exchanges = lazy(() => import('../pages/app/Exchanges'));
const Chat = lazy(() => import('../pages/app/Chat'));
const Sessions = lazy(() => import('../pages/app/Sessions'));
const Leaderboard = lazy(() => import('../pages/app/Leaderboard'));
const Achievements = lazy(() => import('../pages/app/Achievements'));
const Notifications = lazy(() => import('../pages/app/Notifications'));
const Settings = lazy(() => import('../pages/app/Settings'));
const Meeting = lazy(() => import('../pages/app/Meeting'));

const AdminOverview = lazy(() => import('../pages/admin/AdminOverview'));
const AdminUsers = lazy(() => import('../pages/admin/AdminUsers'));
const AdminSkills = lazy(() => import('../pages/admin/AdminSkills'));
const AdminExchanges = lazy(() => import('../pages/admin/AdminActivity').then((m) => ({ default: m.AdminExchanges })));
const AdminSessions = lazy(() => import('../pages/admin/AdminActivity').then((m) => ({ default: m.AdminSessions })));
const AdminReports = lazy(() => import('../pages/admin/AdminModeration').then((m) => ({ default: m.AdminReports })));
const AdminReviews = lazy(() => import('../pages/admin/AdminModeration').then((m) => ({ default: m.AdminReviews })));
const AdminAnalytics = lazy(() => import('../pages/admin/AdminAnalytics'));
const AdminMatches = lazy(() => import('../pages/admin/AdminMatches'));
const MatchDetail = lazy(() => import('../pages/app/MatchDetail'));
const AdminSettings = lazy(() => import('../pages/admin/AdminSettings'));
const AdminMeetings = lazy(() => import('../pages/admin/AdminMeetings'));

const InnerFallback = () => <div className="grid min-h-[40vh] place-items-center"><LoadingSpinner label="Loading…" /></div>;
const S = ({ children }) => <Suspense fallback={<InnerFallback />}>{children}</Suspense>;

export default function AppRoutes() {
  return (
    <Suspense fallback={<FullPageLoader />}>
      <Routes>
        {/* Public marketing pages */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<S><Landing /></S>} />
          <Route path="/about" element={<S><About /></S>} />
        </Route>

        {/* Auth (guests only) */}
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
        </Route>
        <Route path="/reset-password/:token" element={<ResetPassword />} />

        {/* Discovery: public, rendered inside the dashboard for members */}
        <Route element={<AdaptiveLayout />}>
          <Route path="/explore" element={<S><Explore /></S>} />
          <Route path="/skills/:id" element={<S><SkillDetail /></S>} />
          <Route path="/users/:id" element={<S><UserProfile /></S>} />
        </Route>

        {/* Member area */}
        <Route element={<ProtectedRoute />}>
          <Route element={<UserRoute />}>
            <Route element={<DashboardLayout />}>
              <Route path="/dashboard" element={<S><Dashboard /></S>} />
              <Route path="/profile" element={<S><Profile /></S>} />
              <Route path="/matches" element={<S><Matches /></S>} />
              <Route path="/matches/:id" element={<S><MatchDetail /></S>} />
              <Route path="/exchanges" element={<S><Exchanges /></S>} />
              <Route path="/chat" element={<S><Chat /></S>} />
              <Route path="/chat/:conversationId" element={<S><Chat /></S>} />
              <Route path="/sessions" element={<S><Sessions /></S>} />
              <Route path="/leaderboard" element={<S><Leaderboard /></S>} />
              <Route path="/achievements" element={<S><Achievements /></S>} />
              <Route path="/notifications" element={<S><Notifications /></S>} />
              <Route path="/settings" element={<S><Settings /></S>} />
            </Route>
            {/* Full-screen study meeting room (no dashboard chrome) */}
            <Route path="/meeting/:roomId" element={<Meeting />} />
          </Route>
        </Route>

        {/* Admin console */}
        <Route element={<AdminRoute />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<S><AdminOverview /></S>} />
            <Route path="users" element={<S><AdminUsers /></S>} />
            <Route path="skills" element={<S><AdminSkills /></S>} />
            <Route path="matches" element={<S><AdminMatches /></S>} />
            <Route path="exchanges" element={<S><AdminExchanges /></S>} />
            <Route path="sessions" element={<S><AdminSessions /></S>} />
            <Route path="meetings" element={<S><AdminMeetings /></S>} />
            <Route path="reports" element={<S><AdminReports /></S>} />
            <Route path="reviews" element={<S><AdminReviews /></S>} />
            <Route path="analytics" element={<S><AdminAnalytics /></S>} />
            <Route path="settings" element={<S><AdminSettings /></S>} />
            <Route path="notifications" element={<S><Notifications /></S>} />
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
