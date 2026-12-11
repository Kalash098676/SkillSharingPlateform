import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, GraduationCap, BookOpen, Layers } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import Tabs from '../../components/common/Tabs';
import UserCard from '../../components/cards/UserCard';
import StatusBadge from '../../components/common/StatusBadge';
import Pagination from '../../components/common/Pagination';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import Skeleton, { SkeletonGrid } from '../../components/common/Skeleton';
import { iconFor } from '../../utils/icons';
import { LEVELS } from '../../utils/constants';

export default function SkillDetail() {
  const { id } = useParams();
  const [type, setType] = useState('teach');
  const [level, setLevel] = useState('');
  const [page, setPage] = useState(1);
  const skill = useFetch(`/skills/${id}`, [id]);
  const peopleUrl = `/skills/${id}/users?type=${type}&level=${level}&page=${page}`;
  const people = useFetch(peopleUrl, [peopleUrl]);

  if (skill.error) return <ErrorState message={skill.error} onRetry={skill.refetch} />;
  if (skill.loading) return <Skeleton className="h-48 rounded-3xl" />;
  const { skill: s, summary, related } = skill.data;
  const Icon = iconFor(s.category?.icon);

  return (
    <div className="space-y-6">
      <Link to="/explore" className="btn-ghost btn-sm -ml-2"><ArrowLeft size={14} /> Back to explore</Link>

      <section className="card flex flex-col gap-6 p-6 md:flex-row md:items-center">
        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lift">
          <Icon size={28} />
        </span>
        <div className="flex-1">
          <Link to={`/explore?category=${s.category?.slug}`} className="text-xs font-semibold uppercase tracking-wide text-brand-600">{s.category?.name}</Link>
          <h1 className="text-3xl font-bold">{s.name}</h1>
          {s.description && <p className="mt-1 text-sm text-navy-500">{s.description}</p>}
        </div>
        <div className="grid grid-cols-2 gap-3 text-center">
          <div className="rounded-2xl bg-brand-50 px-5 py-3">
            <p className="font-display text-2xl font-bold text-brand-700">{summary.teach}</p>
            <p className="text-xs text-navy-500">can teach</p>
          </div>
          <div className="rounded-2xl bg-sky-50 px-5 py-3">
            <p className="font-display text-2xl font-bold text-sky-700">{summary.learn}</p>
            <p className="text-xs text-navy-500">want to learn</p>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap gap-2 text-xs">
        {LEVELS.map((l) => (
          <span key={l.value} className="chip-muted">
            {summary.levels[l.value]} {l.label.toLowerCase()} teacher{summary.levels[l.value] === 1 ? '' : 's'}
          </span>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          tabs={[
            { value: 'teach', label: 'People offering it', count: summary.teach },
            { value: 'learn', label: 'People wanting it', count: summary.learn },
          ]}
          active={type}
          onChange={(v) => { setType(v); setPage(1); }}
        />
        <select className="input sm:w-44" value={level} onChange={(e) => { setLevel(e.target.value); setPage(1); }} aria-label="Level">
          <option value="">All levels</option>
          {LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
        </select>
      </div>

      {people.error ? (
        <ErrorState message={people.error} onRetry={people.refetch} />
      ) : people.loading ? (
        <SkeletonGrid count={3} />
      ) : people.data.items.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={type === 'teach' ? GraduationCap : BookOpen}
            title={type === 'teach' ? 'No one offers this yet' : 'No one is looking for this yet'}
            description={type === 'teach' ? 'Know it? Add it to your teaching skills!' : 'Be the first to add it as a learning goal.'}
          />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {people.data.items.map((u) => (
              <UserCard
                key={u._id}
                user={u}
                extra={
                  <div className="mt-3 flex items-center gap-2 text-xs text-navy-500">
                    {type === 'teach' ? 'Teaches' : 'Learning'} {s.name} · <StatusBadge status={u.proficiencyLevel} />
                  </div>
                }
              />
            ))}
          </div>
          <Pagination pagination={people.data.pagination} onChange={setPage} />
        </>
      )}

      {related.length > 0 && (
        <section>
          <h2 className="mb-3 flex items-center gap-2 section-title"><Layers size={16} /> Related skills</h2>
          <div className="flex flex-wrap gap-2">
            {related.map((r) => <Link key={r._id} to={`/skills/${r._id}`} className="chip-teach hover:bg-brand-100">{r.name}</Link>)}
          </div>
        </section>
      )}
    </div>
  );
}
