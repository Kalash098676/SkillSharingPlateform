import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Coins, Flame, GraduationCap, BookOpen, Lock, Star, History } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import useFetch from '../../hooks/useFetch';
import PageHeader from '../../components/common/PageHeader';
import StatisticsCard from '../../components/cards/StatisticsCard';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import Skeleton from '../../components/common/Skeleton';
import Avatar from '../../components/common/Avatar';
import ReviewModal from '../../components/modals/ReviewModal';
import { useAuth } from '../../context/AuthContext';
import { iconFor } from '../../utils/icons';
import { cn, formatDate, otherParticipant, timeAgo } from '../../utils/format';
import { useChartTheme } from '../../utils/chart';

const REASONS = {
  session_learned: 'Completed a learning session',
  session_taught: 'Taught a session',
  exchange_completed: 'Completed a skill exchange',
  streak_bonus: 'Learning streak bonus',
  admin_adjustment: 'Adjustment',
};

export default function Achievements() {
  const { AXIS, GRID, TOOLTIP, SERIES, CURSOR_FILL, RING, LEGEND } = useChartTheme();
  const { user } = useAuth();
  const progress = useFetch('/users/me/progress');
  const badges = useFetch('/badges');
  const pending = useFetch('/reviews/pending');
  const [reviewing, setReviewing] = useState(null);

  if (progress.error) return <ErrorState message={progress.error} onRetry={progress.refetch} />;
  const p = progress.data;

  return (
    <div className="space-y-6">
      <PageHeader title="Achievements & progress" subtitle="Track your points, streaks, badges and learning progress." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatisticsCard icon={Coins} label="Total points" value={p?.points} loading={progress.loading} tone="amber" />
        <StatisticsCard icon={Flame} label="Current streak" value={`${p?.streak?.current || 0} days`} hint={`Longest: ${p?.streak?.longest || 0} days`} loading={progress.loading} tone="rose" />
        <StatisticsCard icon={GraduationCap} label="Sessions taught" value={p?.stats.sessionsTaught} loading={progress.loading} tone="violet" />
        <StatisticsCard icon={BookOpen} label="Sessions learned" value={p?.stats.sessionsLearned} loading={progress.loading} tone="sky" />
      </div>

      {pending.data?.exchanges.length > 0 && (
        <section className="card border-brand-100 bg-gradient-to-r from-brand-50 to-surface p-5">
          <h2 className="section-title flex items-center gap-2"><Star size={16} className="text-amber-500" /> Reviews waiting for you</h2>
          <div className="mt-3 flex flex-wrap gap-3">
            {pending.data.exchanges.map((ex) => {
              const other = otherParticipant(ex, user._id);
              return (
                <button key={ex._id} onClick={() => setReviewing(ex)} className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2 text-sm shadow-sm ring-1 ring-navy-100 hover:ring-brand-300">
                  <Avatar user={other} size="xs" /> Review {other.name}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 section-title">Badges</h2>
        {badges.loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}</div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {badges.data?.badges.map((b) => {
              const Icon = iconFor(b.icon);
              const pct = Math.round((b.progress / b.criteria.threshold) * 100);
              return (
                <div key={b._id} className={cn('card p-5', !b.earned && 'opacity-80')}>
                  <div className="flex items-start gap-3">
                    <span className={cn('grid h-12 w-12 shrink-0 place-items-center rounded-2xl', b.earned ? 'bg-gradient-to-br from-amber-300 to-amber-500 text-white shadow-lg shadow-amber-100' : 'bg-navy-50 text-navy-300')}>
                      {b.earned ? <Icon size={22} /> : <Lock size={20} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{b.name}</p>
                      <p className="text-xs text-navy-500">{b.description}</p>
                    </div>
                  </div>
                  {b.earned ? (
                    <p className="mt-4 text-xs font-medium text-emerald-600">Earned {formatDate(b.earnedAt)}</p>
                  ) : (
                    <div className="mt-4">
                      <div className="flex justify-between text-xs text-navy-500"><span>Progress</span><span>{b.progress}/{b.criteria.threshold}</span></div>
                      <div className="mt-1 h-1.5 rounded-full bg-navy-50"><div className="h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} /></div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="section-title">Learning time by skill (minutes)</h2>
          <p className="text-xs text-navy-400">Completed sessions where you were the learner</p>
          {progress.loading ? <Skeleton className="mt-4 h-56" /> : p.perSkill.length === 0 ? (
            <EmptyState icon={BookOpen} title="No learning sessions yet" description="Complete a session as a learner to track progress here." compact action={<Link to="/sessions" className="btn-secondary btn-sm">Go to sessions</Link>} />
          ) : (
            <div className="mt-4" style={{ height: Math.max(160, p.perSkill.length * 44) }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={p.perSkill} layout="vertical" margin={{ left: 10, right: 16 }}>
                  <CartesianGrid {...GRID} horizontal={false} vertical />
                  <XAxis type="number" allowDecimals={false} {...AXIS} />
                  <YAxis type="category" dataKey="name" width={110} {...AXIS} />
                  <Tooltip {...TOOLTIP} cursor={CURSOR_FILL} formatter={(v, _n, item) => [`${v} min · ${item.payload.sessions} session(s)`, 'Learning time']} />
                  <Bar dataKey="minutes" fill={SERIES[0]} radius={[0, 4, 4, 0]} barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="card p-5">
          <h2 className="section-title flex items-center gap-2"><History size={16} /> Points history</h2>
          {progress.loading ? <Skeleton className="mt-4 h-56" /> : p.history.length === 0 ? (
            <EmptyState icon={Coins} title="No points yet" description="Complete sessions and exchanges to earn points." compact />
          ) : (
            <ul className="mt-3 divide-y divide-navy-50">
              {p.history.map((h) => (
                <li key={h._id} className="flex items-center justify-between py-2.5 text-sm">
                  <span>
                    {REASONS[h.reason] || h.reason}
                    <span className="block text-xs text-navy-400">{timeAgo(h.createdAt)}</span>
                  </span>
                  <span className="font-display font-bold text-emerald-600">+{h.points}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <ReviewModal
        open={Boolean(reviewing)}
        onClose={() => setReviewing(null)}
        exchange={reviewing}
        reviewee={reviewing && otherParticipant(reviewing, user._id)}
        onDone={() => pending.refetch()}
      />
    </div>
  );
}
