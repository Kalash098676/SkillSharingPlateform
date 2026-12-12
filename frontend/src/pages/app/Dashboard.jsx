import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  GraduationCap, BookOpen, Handshake, CalendarCheck, Coins, Sparkles, ArrowRight, Compass, CalendarPlus, UserCog, Megaphone, Bell, Flame,
} from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import useFetch from '../../hooks/useFetch';
import useSocketEvent from '../../hooks/useSocketEvent';
import { useAuth } from '../../context/AuthContext';
import StatisticsCard from '../../components/cards/StatisticsCard';
import MatchCard from '../../components/cards/MatchCard';
import SessionCard from '../../components/cards/SessionCard';
import Avatar from '../../components/common/Avatar';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import Skeleton, { SkeletonGrid } from '../../components/common/Skeleton';
import MatchConfirmedCelebration from '../../components/matches/MatchConfirmedCelebration';
import Stagger from '../../components/common/Stagger';
import api, { getErrorMessage } from '../../services/api';
import toast from 'react-hot-toast';
import { NOTIFICATION_ICONS } from '../../components/layout/NotificationDropdown';
import { otherParticipant, timeAgo } from '../../utils/format';
import { useChartTheme, shortDay } from '../../utils/chart';

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

export default function Dashboard() {
  const { AXIS, GRID, TOOLTIP, SERIES, CURSOR_FILL, RING, LEGEND } = useChartTheme();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, loading, error, refetch, refresh } = useFetch('/users/me/dashboard');
  const [celebrate, setCelebrate] = useState(null);
  const [busy, setBusy] = useState(null);
  // Accept / decline straight from the dashboard; the server enforces two-sided confirmation.
  const onMatchAction = async (type, m) => {
    if (type !== 'accept' && type !== 'withdraw') { navigate(`/matches/${m._id}`); return; }
    setBusy(m._id);
    try {
      const { data: res } = await api.post(`/matches/${m._id}/${type}`);
      if (res.match.status === 'confirmed') setCelebrate(res.match);
      else toast.success(type === 'accept' ? 'Accepted! We’ll let you know when they confirm.' : 'Acceptance withdrawn');
      refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };
  useSocketEvent('exchange:updated', () => refresh());
  useSocketEvent('session:updated', () => refresh());
  useSocketEvent('meeting:updated', () => refresh());
  useSocketEvent('match:updated', () => refresh());

  if (error) return <ErrorState message={error} onRetry={refetch} />;
  const s = data?.stats;

  return (
    <div className="space-y-6">
      {data?.announcement && (
        <div className="flex items-center gap-3 rounded-2xl bg-navy-900 px-5 py-3 text-sm text-white">
          <Megaphone size={18} className="shrink-0 text-brand-300" /> {data.announcement}
        </div>
      )}

      {/* Welcome */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-navy-800 p-6 text-white shadow-lift sm:p-8">
        <div className="absolute -right-10 -top-10 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-sm text-brand-100">{greeting()},</p>
            <h1 className="text-2xl font-bold sm:text-3xl">{user?.name?.split(' ')[0]} 👋</h1>
            <p className="mt-1 text-sm text-brand-100">
              {s?.pendingRequests ? `You have ${s.pendingRequests} exchange request${s.pendingRequests > 1 ? 's' : ''} waiting for you.` : 'Ready to learn something new today?'}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link to="/matches" className="btn bg-surface text-brand-700 hover:bg-lavender-50"><Sparkles size={16} /> Find matches</Link>
              <Link to="/sessions" className="btn bg-white/10 text-white hover:bg-white/20"><CalendarPlus size={16} /> Schedule session</Link>
              <Link to="/explore" className="btn bg-white/10 text-white hover:bg-white/20"><Compass size={16} /> Explore</Link>
            </div>
          </div>
          <div className="w-full max-w-xs rounded-2xl bg-white/10 p-5 backdrop-blur">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">Profile completion</span>
              <span className="font-bold">{loading ? '…' : `${data.profileCompletion}%`}</span>
            </div>
            <div className="mt-2 h-2 rounded-full bg-white/20">
              <div className="h-full rounded-full bg-surface transition-all" style={{ width: `${data?.profileCompletion || 0}%` }} />
            </div>
            {data?.profileCompletion < 100 && (
              <Link to="/profile" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-white hover:underline">
                <UserCog size={14} /> Complete your profile for better matches
              </Link>
            )}
            <p className="mt-3 flex items-center gap-1.5 text-xs text-brand-100"><Flame size={14} className="text-amber-300" /> {s?.streak || 0}-day learning streak</p>
          </div>
        </div>
      </section>

      {/* Stats */}
      <Stagger as="section" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-5">
        <StatisticsCard icon={GraduationCap} label="Skills offered" value={s?.skillsOffered} loading={loading} tone="violet" />
        <StatisticsCard icon={BookOpen} label="Skills to learn" value={s?.skillsToLearn} loading={loading} tone="sky" />
        <StatisticsCard icon={Handshake} label="Active exchanges" value={s?.activeExchanges} loading={loading} tone="navy" />
        <StatisticsCard icon={CalendarCheck} label="Completed sessions" value={s?.completedSessions} loading={loading} tone="emerald" />
        <StatisticsCard icon={Coins} label="Learning points" value={s?.points} loading={loading} tone="amber" />
      </Stagger>

      {/* Recommended matches */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="section-title">Recommended matches</h2>
            <p className="text-xs text-navy-500">Ranked by a transparent compatibility score. Both of you must accept to confirm.</p>
          </div>
          <div className="flex items-center gap-2">
            {data?.matchesAwaitingMe > 0 && (
              <Link to="/matches?tab=awaiting" className="chip bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200">{data.matchesAwaitingMe} awaiting your confirmation</Link>
            )}
            <Link to="/matches" className="btn-ghost btn-sm">View all <ArrowRight size={14} /></Link>
          </div>
        </div>
        {loading ? (
          <SkeletonGrid count={4} className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4" />
        ) : data.needsSkills ? (
          <div className="card"><EmptyState icon={Sparkles} title="Add your skills to get matched" description="Tell us what you can teach and what you want to learn — we'll find people who complement you." action={<Link to="/profile" className="btn-primary">Add skills</Link>} /></div>
        ) : data.recommendedMatches.length === 0 ? (
          <div className="card"><EmptyState icon={Sparkles} title="No matches yet" description="Try adding more skills, or check back as new members join." action={<Link to="/explore" className="btn-secondary">Explore skills</Link>} /></div>
        ) : (
          <Stagger className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
            {data.recommendedMatches.map((m) => <MatchCard key={m._id} match={m} compact busy={busy} onAction={onMatchAction} />)}
          </Stagger>
        )}
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        {/* Activity chart */}
        <section className="card min-w-0 p-5 xl:col-span-2">
          <div className="mb-4 flex items-start justify-between">
            <div>
              <h2 className="section-title">Points earned per day, last 14 days</h2>
              <p className="text-xs text-navy-400">From sessions, exchanges and streak bonuses</p>
            </div>
            <Link to="/achievements" className="btn-ghost btn-sm">Progress <ArrowRight size={14} /></Link>
          </div>
          {loading ? <Skeleton className="h-60 w-full" /> : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.activity} margin={{ top: 5, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ptsFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={SERIES[0]} stopOpacity={0.25} />
                      <stop offset="100%" stopColor={SERIES[0]} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid {...GRID} />
                  <XAxis dataKey="date" tickFormatter={shortDay} {...AXIS} minTickGap={20} />
                  <YAxis allowDecimals={false} {...AXIS} />
                  <Tooltip {...TOOLTIP} labelFormatter={shortDay} formatter={(v, n) => [v, n === 'points' ? 'Points' : 'Sessions']} />
                  <Area type="monotone" dataKey="points" stroke={SERIES[0]} strokeWidth={2} fill="url(#ptsFill)" activeDot={{ r: 4, strokeWidth: 2, stroke: RING }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        {/* Notifications */}
        <section className="card min-w-0 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="section-title">Recent notifications</h2>
            <Link to="/notifications" className="btn-ghost btn-sm">All</Link>
          </div>
          {loading ? <div className="space-y-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div> : data.notifications.length === 0 ? (
            <EmptyState icon={Bell} title="Nothing new" description="Updates will show up here." compact />
          ) : (
            <ul className="space-y-1">
              {data.notifications.map((n) => {
                const Icon = NOTIFICATION_ICONS[n.type] || Bell;
                return (
                  <li key={n._id}>
                    <Link to={n.link || '/notifications'} className="flex gap-3 rounded-xl p-2 transition hover:bg-lavender-50">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-lavender-100 text-brand-700"><Icon size={15} /></span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{n.title}</span>
                        <span className="text-[11px] text-navy-400">{timeAgo(n.createdAt)}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Active exchanges */}
        <section className="card min-w-0 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="section-title">Active exchanges</h2>
            <Link to="/exchanges" className="btn-ghost btn-sm">Manage</Link>
          </div>
          {loading ? <div className="space-y-3">{[1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div> : data.activeExchanges.length === 0 ? (
            <EmptyState icon={Handshake} title="No active exchanges" description="Connect with a match to start exchanging skills." compact action={<Link to="/matches" className="btn-secondary btn-sm">Find a partner</Link>} />
          ) : (
            <ul className="space-y-1">
              {data.activeExchanges.map((ex) => {
                const other = otherParticipant(ex, user._id);
                const iSent = String(ex.sender._id) === String(user._id);
                return (
                  <li key={ex._id}>
                    <Link to="/exchanges?tab=active" className="flex items-center gap-3 rounded-xl p-2.5 transition hover:bg-lavender-50">
                      <Avatar user={other} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{other.name}</p>
                        <p className="truncate text-xs text-navy-400">
                          You teach <b className="text-brand-700">{iSent ? ex.teachingSkill.name : ex.learningSkill.name}</b> · learn <b className="text-sky-700">{iSent ? ex.learningSkill.name : ex.teachingSkill.name}</b>
                        </p>
                      </div>
                      <ArrowRight size={16} className="text-navy-300" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Upcoming sessions */}
        <section className="card min-w-0 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="section-title">Upcoming sessions</h2>
            <Link to="/sessions" className="btn-ghost btn-sm">Calendar</Link>
          </div>
          {loading ? <div className="space-y-3">{[1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div> : data.upcomingSessions.length === 0 ? (
            <EmptyState icon={CalendarCheck} title="No upcoming sessions" description="Schedule a session with one of your exchange partners." compact action={<Link to="/sessions" className="btn-secondary btn-sm">Schedule</Link>} />
          ) : (
            <div className="space-y-1">{data.upcomingSessions.map((ss) => <SessionCard key={ss._id} session={ss} compact />)}</div>
          )}
        </section>
      </div>

      <MatchConfirmedCelebration match={celebrate} onClose={() => setCelebrate(null)} />
    </div>
  );
}
