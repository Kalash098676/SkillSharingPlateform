import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trophy, Medal, Crown, Flame } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import { useAuth } from '../../context/AuthContext';
import PageHeader from '../../components/common/PageHeader';
import Tabs from '../../components/common/Tabs';
import Avatar from '../../components/common/Avatar';
import StarRating from '../../components/common/StarRating';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import { SkeletonRows } from '../../components/common/Skeleton';
import { cn } from '../../utils/format';

const TYPES = {
  contributors: { label: 'Top contributors', unit: 'points', desc: 'All-time points from teaching, learning and completed exchanges.' },
  learners: { label: 'Most active learners', unit: 'sessions learned', desc: 'Completed sessions as a learner.' },
  mentors: { label: 'Highest-rated mentors', unit: 'avg rating', desc: 'Average rating from exchange reviews.' },
  monthly: { label: 'This month', unit: 'points this month', desc: 'Points earned since the 1st of this month.' },
};

const PODIUM = ['from-amber-300 to-amber-500', 'from-slate-300 to-slate-400', 'from-orange-300 to-orange-500'];

export default function Leaderboard() {
  const { user } = useAuth();
  const [type, setType] = useState('contributors');
  const { data, loading, error, refetch } = useFetch(`/leaderboard?type=${type}`, [type]);
  const entries = data?.entries || [];
  const top = entries.slice(0, 3);

  const value = (e) =>
    type === 'mentors' ? <StarRating value={e.value} count={e.ratingCount} showValue size={12} /> : <span className="font-display font-bold text-navy-900">{e.value}</span>;

  return (
    <div>
      <PageHeader title="Leaderboard" subtitle={TYPES[type].desc} />
      <Tabs className="mb-6" active={type} onChange={setType} tabs={Object.entries(TYPES).map(([value, t]) => ({ value, label: t.label }))} />

      {error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : loading ? (
        <div className="card"><SkeletonRows rows={8} /></div>
      ) : entries.length === 0 ? (
        <div className="card"><EmptyState icon={Trophy} title="No rankings yet" description="Complete sessions and exchanges to climb the leaderboard." /></div>
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            {top.map((e, i) => (
              <Link key={e._id} to={`/users/${e._id}`} className={cn('card-hover flex flex-col items-center p-6 text-center', i === 0 && 'sm:order-2 sm:-translate-y-2', i === 1 && 'sm:order-1', i === 2 && 'sm:order-3')}>
                <span className={cn('mb-3 grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br text-white shadow', PODIUM[i])}>
                  {i === 0 ? <Crown size={18} /> : <Medal size={18} />}
                </span>
                <Avatar user={e} size="lg" />
                <p className="mt-3 font-semibold">{e.name}</p>
                <div className="mt-1 text-sm">{value(e)}</div>
                <p className="text-xs text-navy-400">{TYPES[type].unit}</p>
              </Link>
            ))}
          </div>

          <div className="card overflow-hidden">
            <table className="w-full">
              <thead className="bg-lavender-50/60">
                <tr>
                  <th className="table-th w-16">Rank</th>
                  <th className="table-th">Member</th>
                  <th className="table-th hidden sm:table-cell">Streak</th>
                  <th className="table-th text-right">{TYPES[type].unit}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-50">
                {entries.map((e) => {
                  const me = String(e._id) === String(user._id);
                  return (
                    <tr key={e._id} className={cn(me && 'bg-brand-50/60')}>
                      <td className="table-td font-display font-bold text-navy-500">#{e.rank}</td>
                      <td className="table-td">
                        <Link to={`/users/${e._id}`} className="flex items-center gap-3 hover:text-brand-700">
                          <Avatar user={e} size="sm" />
                          <span className="font-medium">{e.name}{me && <span className="ml-1.5 text-xs text-brand-600">(you)</span>}</span>
                        </Link>
                      </td>
                      <td className="table-td hidden sm:table-cell"><span className="flex items-center gap-1 text-amber-600"><Flame size={14} />{e.streak?.current || 0}</span></td>
                      <td className="table-td text-right">{value(e)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!data.myRank && <p className="mt-4 text-center text-sm text-navy-500">You're not on this board yet — complete a session to get started!</p>}
        </>
      )}
    </div>
  );
}
