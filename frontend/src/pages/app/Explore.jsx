import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Compass, Users } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import useDebounce from '../../hooks/useDebounce';
import SearchInput from '../../components/common/SearchInput';
import Tabs from '../../components/common/Tabs';
import SkillCard from '../../components/cards/SkillCard';
import UserCard from '../../components/cards/UserCard';
import Pagination from '../../components/common/Pagination';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import { SkeletonGrid } from '../../components/common/Skeleton';
import { LEVELS } from '../../utils/constants';
import { iconFor } from '../../utils/icons';
import { cn } from '../../utils/format';

const chipCls = (on) =>
  cn('chip shrink-0 px-3 py-1.5 ring-1 ring-inset', on ? 'bg-brand-600 text-white ring-brand-600' : 'bg-surface text-navy-600 ring-navy-100 hover:ring-brand-300');

export default function Explore() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'skills';
  const category = params.get('category') || '';
  const level = params.get('level') || '';
  const sort = params.get('sort') || 'popular';
  const page = Number(params.get('page')) || 1;
  const [q, setQ] = useState(params.get('q') || '');
  const debouncedQ = useDebounce(q);

  const update = (patch) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if ((params.get('q') || '') !== debouncedQ) update({ q: debouncedQ });
  }, [debouncedQ]); // eslint-disable-line react-hooks/exhaustive-deps

  const cats = useFetch('/skills/categories');
  const skillQs = new URLSearchParams({ q: debouncedQ, category, level, sort, page, limit: 12 }).toString();
  const userQs = new URLSearchParams({ q: debouncedQ, level, page, limit: 12 }).toString();
  const url = tab === 'skills' ? `/skills?${skillQs}` : `/users?${userQs}`;
  const { data, loading, error, refetch } = useFetch(url, [url]);

  return (
    <div>
      <div className="mb-6">
        <h1 className="page-title">Explore skills</h1>
        <p className="page-subtitle">Discover what the community teaches and who wants to learn it.</p>
      </div>

      <div className="card mb-5 space-y-4 p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <Tabs
            tabs={[{ value: 'skills', label: 'Skills' }, { value: 'people', label: 'People' }]}
            active={tab}
            onChange={(v) => update({ tab: v === 'skills' ? '' : v })}
          />
          <SearchInput
            className="flex-1"
            value={q}
            onChange={setQ}
            placeholder={tab === 'skills' ? 'Search skills (e.g. Python, Figma)…' : 'Search people by name, skill or location…'}
          />
          <select className="input md:w-44" value={level} onChange={(e) => update({ level: e.target.value })} aria-label="Level">
            <option value="">All levels</option>
            {LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
          </select>
          {tab === 'skills' && (
            <select className="input md:w-44" value={sort} onChange={(e) => update({ sort: e.target.value === 'popular' ? '' : e.target.value })} aria-label="Sort">
              <option value="popular">Most popular</option>
              <option value="name">A → Z</option>
              <option value="newest">Newest</option>
            </select>
          )}
        </div>
        {tab === 'skills' && (
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
            <button onClick={() => update({ category: '' })} className={chipCls(!category)}>All</button>
            {cats.data?.categories.map((c) => {
              const Icon = iconFor(c.icon);
              return (
                <button key={c._id} onClick={() => update({ category: c.slug })} className={chipCls(category === c.slug)}>
                  <Icon size={13} /> {c.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : loading ? (
        <SkeletonGrid count={6} avatar={tab === 'people'} />
      ) : data.items.length === 0 ? (
        <div className="card">
          <EmptyState icon={tab === 'skills' ? Compass : Users} title="Nothing found" description="Try a different search term or remove some filters." />
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {tab === 'skills'
              ? data.items.map((s) => <SkillCard key={s._id} skill={s} />)
              : data.items.map((u) => <UserCard key={u._id} user={u} />)}
          </div>
          <Pagination
            pagination={data.pagination}
            onChange={(p) => {
              update({ page: String(p) });
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        </>
      )}
    </div>
  );
}
