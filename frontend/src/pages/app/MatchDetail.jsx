import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  ArrowLeft, Check, X, Undo2, MessageSquare, CalendarPlus, CalendarDays, AlertTriangle, ShieldCheck, History, Sparkles,
  BookOpen, GraduationCap, Ban, Info,
} from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import useSocketEvent from '../../hooks/useSocketEvent';
import useSessionActions from '../../hooks/useSessionActions';
import api, { getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import Avatar from '../../components/common/Avatar';
import StatusBadge from '../../components/common/StatusBadge';
import CompatibilityBar from '../../components/common/CompatibilityBar';
import ErrorState from '../../components/common/ErrorState';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import Stagger from '../../components/common/Stagger';
import { SkeletonCard } from '../../components/common/Skeleton';
import SessionCard from '../../components/cards/SessionCard';
import { ResponseDot } from '../../components/cards/MatchCard';
import ScheduleSessionModal from '../../components/modals/ScheduleSessionModal';
import MatchConfirmedCelebration from '../../components/matches/MatchConfirmedCelebration';
import { cn, formatDateTime, timeAgo } from '../../utils/format';
import { MATCH_STATUS_LABELS } from '../../utils/constants';

const same = (a, b) => String(a?._id ?? a) === String(b?._id ?? b);
const FACTORS = [
  ['mutual', 'Two-way exchange'],
  ['coverage', 'Skill coverage'],
  ['proficiency', 'Proficiency fit'],
  ['availability', 'Availability overlap'],
  ['learningStyle', 'Learning mode & methods'],
  ['interests', 'Interests & categories'],
];

function Section({ title, icon: Icon, children, action, className = '' }) {
  return (
    <section className={cn('card p-5', className)}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="section-title flex items-center gap-2">{Icon && <Icon size={17} className="text-brand-600" />}{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export default function MatchDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data, loading, error, refetch, refresh } = useFetch(`/matches/${id}`, [id]);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState(null); // reject | withdraw | cancel
  const [reason, setReason] = useState('');
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [celebrate, setCelebrate] = useState(null);
  const { actionsFor, modals } = useSessionActions({ onChanged: () => refresh() });

  useSocketEvent('match:updated', (p) => { if (!p?.id || String(p.id) === id) refresh(); });
  useSocketEvent('session:updated', () => refresh());
  useSocketEvent('meeting:updated', () => refresh());

  const m = data?.match;
  const exchangeForModal = useMemo(() => {
    if (!m?.exchange || m.exchange.status !== 'accepted') return [];
    const asUser = (uid) => (same(uid, user._id) ? user : m.other);
    return [{ ...m.exchange, sender: asUser(m.exchange.sender), receiver: asUser(m.exchange.receiver) }];
  }, [m, user]);

  const post = async (path, body, success) => {
    setBusy(true);
    try {
      const { data: res } = await api.post(`/matches/${id}/${path}`, body);
      if (res.match.status === 'confirmed' && m.status !== 'confirmed') setCelebrate(res.match);
      else if (success) toast.success(success);
      refresh();
      return res;
    } catch (err) {
      toast.error(getErrorMessage(err));
      refresh();
      throw err;
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="space-y-4"><SkeletonCard lines={4} /><SkeletonCard lines={6} /></div>;
  if (error) return <ErrorState message={error} onRetry={refetch} />;

  const can = (a) => m.actions.includes(a);
  const cr = m.cancellationRequest;
  const first = m.other?.name?.split(' ')[0] || 'They';
  const total = m.weights ? Object.values(m.weights).reduce((a, b) => a + b, 0) : 100;
  const keyDates = [
    ['Matched', m.createdAt],
    ['Confirmed', m.confirmedAt],
    ['Session scheduled', m.session?.scheduledAt],
    ['Session started', m.session?.startedAt],
    ['Completed', m.session?.completedAt],
    ...(['pending', 'awaiting_confirmation'].includes(m.status) ? [['Expires', m.expiresAt]] : []),
  ].filter(([, d]) => d);
  const sessions = m.sessions || [];

  return (
    <div>
      <Link to="/matches" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-navy-500 hover:text-brand-700"><ArrowLeft size={16} /> My matches</Link>

      {/* Header */}
      <motion.div layout className="card overflow-hidden">
        <div className="bg-hero p-5 sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="flex items-center">
              <Avatar user={user} size="lg" />
              <span className="z-10 -mx-2 grid h-9 w-9 place-items-center rounded-full bg-surface text-brand-600 shadow ring-2 ring-surface"><Sparkles size={16} /></span>
              <Link to={`/users/${m.other?._id}`}><Avatar user={m.other} size="lg" online={m.other?.online} /></Link>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-navy-900 sm:text-2xl">You &amp; <Link to={`/users/${m.other?._id}`} className="hover:text-brand-700">{m.other?.name}</Link></h1>
                <StatusBadge status={m.status} />
              </div>
              <p className={cn('mt-1 text-sm font-medium', m.status === 'confirmed' || m.status === 'active' || m.status === 'completed' ? 'text-emerald-700' : m.status === 'rejected' ? 'text-rose-700' : 'text-navy-600')}>
                {m.message}
              </p>
              {m.adminConfirmed && <p className="mt-1 flex items-center gap-1 text-xs text-navy-500"><ShieldCheck size={13} /> Confirmed by an administrator</p>}
              <CompatibilityBar score={m.compatibilityScore} className="mt-3 max-w-md" />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-navy-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <ResponseDot label="You" status={m.myResponse.status} />
            <ResponseDot label={first} status={m.theirResponse.status} />
          </div>
          <div className="flex flex-wrap gap-2">
            {can('accept') && (
              <button className="btn-primary" disabled={busy} onClick={() => post('accept', {}, 'Accepted! We’ll let you know when they confirm.').catch(() => {})}>
                <Check size={16} /> {m.status === 'awaiting_confirmation' ? 'Confirm match' : 'Accept match'}
              </button>
            )}
            {can('reject') && <button className="btn-secondary" disabled={busy} onClick={() => { setReason(''); setDialog('reject'); }}><X size={16} /> Decline</button>}
            {can('withdraw') && <button className="btn-secondary" disabled={busy} onClick={() => { setReason(''); setDialog('withdraw'); }}><Undo2 size={16} /> Withdraw acceptance</button>}
            {m.conversationId && ['confirmed', 'active', 'completed'].includes(m.status) && (
              <Link to={`/chat/${m.conversationId}`} className="btn-secondary"><MessageSquare size={16} /> Chat</Link>
            )}
            {exchangeForModal.length > 0 && (
              <button className="btn-success" onClick={() => setScheduleOpen(true)}>
                <CalendarPlus size={16} /> {sessions.length ? 'Schedule session' : 'Start Skill Exchange'}
              </button>
            )}
            {can('request_cancel') && <button className="btn-ghost text-rose-600" onClick={() => { setReason(''); setDialog('cancel'); }}><Ban size={16} /> Request cancellation</button>}
          </div>
        </div>

        {cr && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="flex flex-col gap-3 border-t border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:px-6">
            <AlertTriangle size={18} className="shrink-0 text-amber-700" />
            <p className="flex-1 text-sm text-amber-800">
              {cr.byMe ? 'You asked to cancel this match.' : `${first} asked to cancel this match.`} <span className="text-amber-700">Reason: “{cr.reason}”</span>
              {cr.byMe && ' Waiting for their answer.'}
            </p>
            <div className="flex gap-2">
              {can('respond_cancel') && (
                <>
                  <button className="btn-danger btn-sm" disabled={busy} onClick={() => post('cancel-request/respond', { approve: true }, 'Match cancelled').catch(() => {})}>Agree to cancel</button>
                  <button className="btn-secondary btn-sm" disabled={busy} onClick={() => post('cancel-request/respond', { approve: false }, 'You kept the match').catch(() => {})}>Keep match</button>
                </>
              )}
              {can('withdraw_cancel') && <button className="btn-secondary btn-sm" disabled={busy} onClick={() => post('cancel-request/respond', { approve: false }, 'Cancellation request withdrawn').catch(() => {})}>Withdraw request</button>}
            </div>
          </motion.div>
        )}
      </motion.div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* Skills */}
          <Section title="What you can exchange" icon={GraduationCap}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl bg-lavender-50 p-4">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-navy-500"><BookOpen size={13} /> {first} can teach you</p>
                <div className="flex flex-wrap gap-1.5">
                  {m.theyCanTeach.length ? m.theyCanTeach.map((s) => <span key={s._id} className="chip-teach">{s.name}</span>) : <span className="text-sm text-navy-500">None of your wanted skills yet</span>}
                </div>
                {m.otherSkills?.teach?.length > m.theyCanTeach.length && (
                  <p className="mt-3 text-xs text-navy-500">Also teaches: {m.otherSkills.teach.filter((s) => !m.theyCanTeach.some((t) => same(t, s))).map((s) => s.name).join(', ')}</p>
                )}
              </div>
              <div className="rounded-xl bg-sky-50 p-4">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-navy-500"><GraduationCap size={13} /> You can teach {first}</p>
                <div className="flex flex-wrap gap-1.5">
                  {m.youCanTeach.length ? m.youCanTeach.map((s) => <span key={s._id} className="chip-learn">{s.name}</span>) : <span className="text-sm text-navy-500">Nothing they want yet</span>}
                </div>
                {m.otherSkills?.learn?.length > 0 && (
                  <p className="mt-3 text-xs text-navy-500">{first} wants to learn: {m.otherSkills.learn.map((s) => s.name).join(', ')}</p>
                )}
              </div>
            </div>
          </Section>

          {/* Sessions */}
          <Section
            title="Sessions"
            icon={CalendarDays}
            action={exchangeForModal.length > 0 && <button className="btn-secondary btn-sm" onClick={() => setScheduleOpen(true)}><CalendarPlus size={14} /> Schedule</button>}
          >
            {!m.exchange || !['accepted', 'completed'].includes(m.exchange.status) ? (
              <EmptyState compact icon={CalendarDays} title="Sessions unlock after confirmation" description="Once both of you accept, you can schedule and start sessions here." />
            ) : sessions.length === 0 ? (
              <EmptyState
                compact
                icon={CalendarPlus}
                title="No sessions yet"
                description="Propose a time for your first session. The match becomes active when a session starts."
                action={exchangeForModal.length > 0 && <button className="btn-primary" onClick={() => setScheduleOpen(true)}><CalendarPlus size={16} /> Schedule first session</button>}
              />
            ) : (
              <Stagger className="space-y-3">
                {sessions.map((s) => <SessionCard key={s._id} session={s} actions={actionsFor(s)} />)}
              </Stagger>
            )}
            {m.exchange?.status === 'accepted' && (
              <p className="mt-4 flex items-start gap-1.5 text-xs text-navy-500">
                <Info size={13} className="mt-0.5 shrink-0" /> When you’ve finished exchanging skills, both of you mark the exchange complete on the <Link to="/exchanges?tab=active" className="font-medium text-brand-700 hover:underline">Exchanges</Link> page. That completes this match.
              </p>
            )}
          </Section>

          {/* Why */}
          <Section title="Why you were matched" icon={Sparkles}>
            <p className="mb-4 text-xs text-navy-500">A transparent, rule-based score out of {total}. It is the same for both of you, and it is not a machine-learning model.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {FACTORS.map(([k, label]) => {
                const max = m.weights?.[k] || 0;
                const v = m.breakdown?.[k] ?? 0;
                return (
                  <div key={k}>
                    <div className="mb-1 flex justify-between text-xs"><span className="text-navy-600">{label}</span><span className="font-semibold text-navy-800">{v}/{max}</span></div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-lavender-100">
                      <motion.div className="h-full rounded-full bg-brand-500" initial={{ width: 0 }} whileInView={{ width: `${max ? (v / max) * 100 : 0}%` }} viewport={{ once: true }} transition={{ duration: 0.7 }} />
                    </div>
                  </div>
                );
              })}
            </div>
            {m.reasons?.length > 0 && (
              <ul className="mt-4 space-y-1.5 text-sm text-navy-600">
                {m.reasons.map((r) => <li key={r} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-emerald-600" />{r}</li>)}
              </ul>
            )}
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="Key dates" icon={CalendarDays}>
            <dl className="space-y-2.5 text-sm">
              {keyDates.map(([k, d]) => (
                <div key={k} className="flex justify-between gap-3"><dt className="text-navy-500">{k}</dt><dd className="text-right font-medium text-navy-800">{formatDateTime(d)}</dd></div>
              ))}
            </dl>
            {(m.rejectionReason || m.cancellationReason) && (
              <p className="mt-4 rounded-xl bg-navy-50 p-3 text-xs text-navy-600">
                <b>{m.status === 'rejected' ? 'Decline' : 'Cancellation'} reason:</b> {m.rejectionReason || m.cancellationReason}
              </p>
            )}
          </Section>

          <Section title="History" icon={History}>
            <ol className="relative space-y-4 border-l-2 border-navy-100 pl-5">
              {(m.history || []).slice().reverse().map((h, i) => (
                <motion.li key={h._id || i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }} className="relative">
                  <span className={cn('absolute -left-[27px] top-1 h-3 w-3 rounded-full ring-4 ring-surface', h.changedByRole === 'admin' ? 'bg-navy-700' : h.changedByRole === 'system' ? 'bg-navy-300' : 'bg-brand-500')} />
                  <p className="text-sm font-medium text-navy-800">
                    {h.metadata?.kind === 'notification' ? 'Admin sent a message' : h.previousStatus ? `${MATCH_STATUS_LABELS[h.previousStatus]} → ${MATCH_STATUS_LABELS[h.newStatus]}` : MATCH_STATUS_LABELS[h.newStatus]}
                  </p>
                  <p className="text-xs text-navy-500">
                    {h.changedByRole === 'system' ? 'Automatic' : h.changedByRole === 'admin' ? 'Administrator' : same(h.changedBy, user._id) ? 'You' : h.changedBy?.name || first} · {timeAgo(h.changedAt)}
                    {h.override && <span className="ml-1 rounded bg-navy-100 px-1 text-[10px] font-semibold uppercase">override</span>}
                  </p>
                  {h.reason && <p className="mt-0.5 text-xs text-navy-500">{h.reason}</p>}
                </motion.li>
              ))}
            </ol>
          </Section>
        </div>
      </div>

      <Modal
        open={Boolean(dialog)}
        onClose={() => setDialog(null)}
        size="sm"
        title={{ reject: `Decline match with ${m.other?.name}?`, withdraw: 'Withdraw your acceptance?', cancel: 'Request cancellation' }[dialog] || ''}
        description={{
          reject: 'They won’t be suggested to you again.',
          withdraw: 'The match will be cancelled and both of you are notified.',
          cancel: `${first} must agree before the match is cancelled. Your exchange and upcoming sessions end when it is.`,
        }[dialog]}
        footer={
          <>
            <button className="btn-secondary" onClick={() => setDialog(null)}>Back</button>
            <button
              className="btn-danger"
              disabled={busy || (dialog === 'cancel' && reason.trim().length < 3)}
              onClick={async () => {
                const d = dialog;
                const path = { reject: 'reject', withdraw: 'withdraw', cancel: 'cancel-request' }[d];
                const msg = { reject: 'Match declined', withdraw: 'Acceptance withdrawn', cancel: 'Cancellation requested' }[d];
                try { await post(path, reason.trim() ? { reason: reason.trim() } : {}, msg); setDialog(null); } catch { /* toast shown */ }
              }}
            >
              {{ reject: 'Decline', withdraw: 'Withdraw', cancel: 'Send request' }[dialog]}
            </button>
          </>
        }
      >
        <label className="label" htmlFor="match-reason">Reason {dialog === 'cancel' ? '(required)' : '(optional)'}</label>
        <textarea id="match-reason" className="input min-h-[80px]" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Modal>

      <ScheduleSessionModal open={scheduleOpen} onClose={() => setScheduleOpen(false)} exchanges={exchangeForModal} onCreated={() => refresh()} />
      <MatchConfirmedCelebration match={celebrate} onClose={() => setCelebrate(null)} />
      {modals}
    </div>
  );
}
