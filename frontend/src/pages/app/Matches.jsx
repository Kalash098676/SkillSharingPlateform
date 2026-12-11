import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { Sparkles, SlidersHorizontal, Info, RefreshCw, Search } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import useSocketEvent from '../../hooks/useSocketEvent';
import api, { getErrorMessage } from '../../services/api';
import MatchCard from '../../components/cards/MatchCard';
import PageHeader from '../../components/common/PageHeader';
import Tabs from '../../components/common/Tabs';
import Pagination from '../../components/common/Pagination';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import { SkeletonGrid } from '../../components/common/Skeleton';
import Stagger from '../../components/common/Stagger';
import Modal from '../../components/common/Modal';
import MatchConfirmedCelebration from '../../components/matches/MatchConfirmedCelebration';
import { AVAILABILITY, LEVELS, LEARNING_MODES } from '../../utils/constants';

const TABS = [
  { value: 'discover', label: 'Discover' },
  { value: 'pending', label: 'Pending Responses' },
  { value: 'awaiting', label: 'Awaiting My Confirmation' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
  { value: 'closed', label: 'Rejected / Cancelled' },
];
const EMPTY_COPY = {
  discover: ['No new matches right now', 'Add more skills you can teach and want to learn, or check back later.'],
  pending: ['Nothing waiting on others', 'Matches you accept appear here until the other member confirms.'],
  awaiting: ['You’re all caught up', 'When someone accepts a match with you, confirm it here.'],
  confirmed: ['No confirmed matches yet', 'A match is confirmed once both of you accept it.'],
  active: ['No active exchanges', 'A confirmed match becomes active when its first session starts.'],
  completed: ['No completed exchanges yet', 'Finished skill exchanges are kept here.'],
  closed: ['Nothing here', 'Declined, cancelled and expired matches are kept here for reference.'],
};
const FILTERS = { experienceLevel: '', availability: '', learningMode: '', minScore: '' };

export default function Matches() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.value === params.get('tab')) ? params.get('tab') : 'discover';
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState(FILTERS);
  const [showHow, setShowHow] = useState(false);
  const [busy, setBusy] = useState(null);
  const [declining, setDeclining] = useState(null);
  const [reason, setReason] = useState('');
  const [celebrate, setCelebrate] = useState(null);
  const [finding, setFinding] = useState(false);

  const qs = new URLSearchParams({ tab, page, limit: 12, ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) }).toString();
  const { data, loading, error, refetch, refresh, setData } = useFetch(`/matches?${qs}`, [qs]);

  // Real-time: the other member accepted/declined, an admin changed something, a session started…
  useSocketEvent('match:updated', () => refresh());

  const switchTab = (t) => {
    setPage(1);
    setParams(t === 'discover' ? {} : { tab: t }, { replace: true });
  };
  const set = (k) => (e) => { setPage(1); setFilters((f) => ({ ...f, [k]: e.target.value })); };

  const act = async (type, m, extra = {}) => {
    setBusy(m._id);
    try {
      const { data: res } = await api.post(`/matches/${m._id}/${type}`, extra);
      const updated = res.match;
      if (updated.status === 'confirmed' && m.status !== 'confirmed') setCelebrate(updated);
      else if (type === 'accept') toast.success('Accepted! We’ll let you know when they confirm.');
      else if (type === 'reject') toast.success('Match declined');
      else if (type === 'withdraw') toast.success('Acceptance withdrawn');
      // Card leaves this tab with an exit animation; counts update from the server.
      setData((d) => ({ ...d, items: d.items.filter((x) => x._id !== m._id) }));
      refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
      refresh();
    } finally {
      setBusy(null);
    }
  };
  const onAction = (type, m) => {
    if (type === 'reject') { setReason(''); setDeclining(m); } else act(type, m);
  };

  const findMore = async () => {
    setFinding(true);
    try {
      const { data: res } = await api.post('/matches/generate');
      toast(res.message, { icon: res.created ? '✨' : 'ℹ️' });
      if (res.created) refetch();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setFinding(false);
    }
  };

  const counts = data?.counts || {};
  const weights = data?.weights;

  return (
    <div>
      <PageHeader
        title="My matches"
        subtitle="Both of you must accept before a match is confirmed."
        actions={
          <>
            <button className="btn-ghost" onClick={() => setShowHow((v) => !v)} aria-expanded={showHow}><Info size={16} /> How scoring works</button>
            <button className="btn-secondary" onClick={findMore} disabled={finding}>
              <RefreshCw size={16} className={finding ? 'animate-spin' : ''} /> Find more matches
            </button>
          </>
        }
      />

      <AnimatePresence initial={false}>
        {showHow && weights && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="card mb-6 p-5 text-sm text-navy-600">
              <p>Every match gets a <b>transparent, rule-based score out of 100</b>. It is the same for both of you, and it is not a machine-learning model.</p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                <li className="rounded-xl bg-lavender-50 p-3"><b className="text-brand-700">{weights.mutual}</b> two-way exchange: you can each teach what the other wants</li>
                <li className="rounded-xl bg-lavender-50 p-3"><b className="text-brand-700">{weights.coverage}</b> coverage: how many of your wanted skills line up</li>
                <li className="rounded-xl bg-lavender-50 p-3"><b className="text-brand-700">{weights.proficiency}</b> proficiency: each teacher is above the learner’s level</li>
                <li className="rounded-xl bg-lavender-50 p-3"><b className="text-brand-700">{weights.availability}</b> availability: overlapping time slots</li>
                <li className="rounded-xl bg-lavender-50 p-3"><b className="text-brand-700">{weights.learningStyle}</b> learning mode: online / offline and preferred methods</li>
                <li className="rounded-xl bg-lavender-50 p-3"><b className="text-brand-700">{weights.interests}</b> shared interests and preferred categories</li>
              </ul>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Tabs className="mb-5" active={tab} onChange={switchTab} tabs={TABS.map((t) => ({ ...t, count: t.value === 'awaiting' || t.value === 'discover' ? counts[t.value] : 0 }))} />

      {tab === 'discover' && (
        <div className="card mb-6 flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
          <span className="flex items-center gap-2 text-sm font-semibold text-navy-700"><SlidersHorizontal size={16} /> Filters</span>
          <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select className="input" value={filters.experienceLevel} onChange={set('experienceLevel')} aria-label="Experience level">
              <option value="">Any experience</option>
              {LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
            <select className="input" value={filters.availability} onChange={set('availability')} aria-label="Availability">
              <option value="">Any availability</option>
              {AVAILABILITY.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
            <select className="input" value={filters.learningMode} onChange={set('learningMode')} aria-label="Learning mode">
              <option value="">Online or offline</option>
              {LEARNING_MODES.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
            <select className="input" value={filters.minScore} onChange={set('minScore')} aria-label="Minimum compatibility">
              <option value="">Any compatibility</option>
              {[50, 60, 70, 80].map((n) => <option key={n} value={n}>{n}%+</option>)}
            </select>
          </div>
          {Object.values(filters).some(Boolean) && <button className="btn-ghost btn-sm" onClick={() => setFilters(FILTERS)}>Clear</button>}
        </div>
      )}

      {loading ? (
        <SkeletonGrid count={6} />
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={tab === 'discover' ? Sparkles : Search}
          title={EMPTY_COPY[tab][0]}
          description={EMPTY_COPY[tab][1]}
          action={tab === 'discover' ? <Link to="/profile" className="btn-primary">Update my skills</Link> : <button className="btn-secondary" onClick={() => switchTab('discover')}>Discover matches</button>}
        />
      ) : (
        <>
          <Stagger key={`${tab}-${page}`} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {data.items.map((m) => <MatchCard key={m._id} match={m} onAction={onAction} busy={busy} />)}
            </AnimatePresence>
          </Stagger>
          <div className="mt-6"><Pagination pagination={data.pagination} onChange={setPage} /></div>
        </>
      )}

      <Modal
        open={Boolean(declining)}
        onClose={() => setDeclining(null)}
        title={`Decline match with ${declining?.other?.name}?`}
        description="They won’t be suggested to you again. They are told the match was declined, not your reason."
        size="sm"
        footer={
          <>
            <button className="btn-secondary" onClick={() => setDeclining(null)}>Keep match</button>
            <button className="btn-danger" disabled={busy === declining?._id} onClick={async () => { const m = declining; setDeclining(null); await act('reject', m, reason.trim() ? { reason: reason.trim() } : {}); }}>
              Decline
            </button>
          </>
        }
      >
        <label className="label" htmlFor="decline-reason">Reason (optional, private)</label>
        <textarea id="decline-reason" className="input min-h-[80px]" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Looking for a different skill right now" />
      </Modal>

      <MatchConfirmedCelebration match={celebrate} onClose={() => setCelebrate(null)} />
    </div>
  );
}
