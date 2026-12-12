import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Video, Eye, Ban, AlertTriangle, CheckCircle2, CircleDashed, ShieldCheck, Info } from 'lucide-react';
import api, { getErrorMessage } from '../../services/api';
import useFetch from '../../hooks/useFetch';
import useDebounce from '../../hooks/useDebounce';
import useSocketEvent from '../../hooks/useSocketEvent';
import PageHeader from '../../components/common/PageHeader';
import Tabs from '../../components/common/Tabs';
import DataTable from '../../components/common/DataTable';
import Pagination from '../../components/common/Pagination';
import SearchInput from '../../components/common/SearchInput';
import RowActionsMenu from '../../components/common/RowActionsMenu';
import Avatar from '../../components/common/Avatar';
import StatusBadge from '../../components/common/StatusBadge';
import ErrorState from '../../components/common/ErrorState';
import Modal from '../../components/common/Modal';
import { SkeletonRows } from '../../components/common/Skeleton';
import { cn, formatDate, formatDateTime } from '../../utils/format';

const LABEL = { scheduled: 'Scheduled', waiting: 'Waiting', live: 'Live', completed: 'Completed', cancelled: 'Cancelled' };
const OPEN = ['scheduled', 'waiting', 'live'];
const ISSUE_LABEL = {
  connection_failed: 'Connection failed',
  reconnecting: 'Reconnecting',
  media_denied: 'Camera/mic blocked',
  media_unavailable: 'No camera/mic',
  screen_share_failed: 'Screen share failed',
  other: 'Other',
};

const stateOf = (m, userId) => (m.participantState || []).find((p) => String(p.user?._id ?? p.user) === String(userId));

function Attendee({ m, u }) {
  const st = stateOf(m, u?._id);
  return (
    <div className="flex items-center gap-2">
      <Avatar user={u} size="xs" online={st?.inRoom} />
      <span className="truncate">{u?.name}</span>
      {st?.firstJoinedAt ? <CheckCircle2 size={13} className="shrink-0 text-emerald-600" aria-label="Joined" /> : <CircleDashed size={13} className="shrink-0 text-navy-300" aria-label="Not joined yet" />}
    </div>
  );
}

function MeetingDetailsModal({ meetingId, onClose, onCancel, refreshKey }) {
  const { data, loading, error, refetch } = useFetch(meetingId ? `/admin/meetings/${meetingId}` : null, [meetingId, refreshKey], { skip: !meetingId });
  const m = data?.meeting;
  return (
    <Modal open={Boolean(meetingId)} onClose={onClose} title="Meeting details" size="lg"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose}>Close</button>
          {m && OPEN.includes(m.status) && <button className="btn-danger" onClick={() => onCancel(m)}><Ban size={15} /> Cancel meeting</button>}
        </>
      }
    >
      {error ? <ErrorState message={error} onRetry={refetch} /> : loading || !m ? <SkeletonRows count={4} /> : (
        <div className="space-y-5 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={m.status} label={LABEL[m.status]} />
            {m.bothJoined ? <span className="chip bg-emerald-50 text-emerald-700"><CheckCircle2 size={12} /> Both participants joined</span> : <span className="chip-muted">{m.joinedCount}/2 joined</span>}
            {m.issueCount > 0 && <span className="chip bg-amber-50 text-amber-700"><AlertTriangle size={12} /> {m.issueCount} technical issue{m.issueCount > 1 ? 's' : ''}</span>}
          </div>

          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {[
              ['Meeting ID', <code key="id" className="break-all text-xs">{m._id}</code>],
              ['Session ID', <code key="sid" className="break-all text-xs">{m.session?._id}</code>],
              ['Session', `${m.session?.title || '—'}${m.session?.skill?.name ? ` · ${m.session.skill.name}` : ''}`],
              ['Session status', m.session?.status ? `${m.session.status}${m.session.startedAt && m.session.status === 'scheduled' ? ' (active)' : ''}` : '—'],
              ['Created', formatDateTime(m.createdAt)],
              ['Scheduled for', m.scheduledFor ? `${formatDateTime(m.scheduledFor)} (${m.session?.duration} min)` : '—'],
              ['First live (both in)', m.liveAt ? formatDateTime(m.liveAt) : '—'],
              ['Ended', m.endedAt ? formatDateTime(m.endedAt) : '—'],
            ].map(([k, v]) => (
              <div key={k}><dt className="text-xs font-medium text-navy-400">{k}</dt><dd className="mt-0.5 text-navy-800">{v}</dd></div>
            ))}
          </dl>
          {m.closedReason && <p className="rounded-xl bg-navy-50 px-3 py-2 text-navy-600"><span className="font-medium">Closed:</span> {m.closedReason}{m.cancelledBy ? ` (by ${m.cancelledBy.name})` : ''}</p>}

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-navy-400">Attendance</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {m.participants.map((u) => {
                const st = stateOf(m, u._id);
                return (
                  <div key={u._id} className="rounded-xl border border-navy-100 p-3">
                    <div className="flex items-center gap-2">
                      <Avatar user={u} size="sm" online={st?.inRoom} />
                      <div className="min-w-0">
                        <Link to={`/users/${u._id}`} className="block truncate font-semibold text-navy-900 hover:text-brand-700">{u.name}</Link>
                        <p className="truncate text-xs text-navy-400">{u.email}</p>
                      </div>
                    </div>
                    <ul className="mt-2 space-y-0.5 text-xs text-navy-500">
                      <li>{st?.inRoom ? <span className="font-medium text-emerald-700">In the room now</span> : 'Not in the room'}</li>
                      <li>Joins: {st?.joinCount || 0}</li>
                      <li>First joined: {st?.firstJoinedAt ? formatDateTime(st.firstJoinedAt) : '—'}</li>
                      <li>Last left: {st?.lastLeftAt ? formatDateTime(st.lastLeftAt) : '—'}</li>
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-navy-400">Technical issues</h3>
            {m.issues?.length ? (
              <ul className="space-y-1.5">
                {[...m.issues].reverse().map((i, idx) => (
                  <li key={idx} className="flex flex-wrap items-center gap-2 rounded-lg bg-amber-50/60 px-3 py-2 text-xs text-navy-700">
                    <AlertTriangle size={12} className="text-amber-600" />
                    <span className="font-medium">{ISSUE_LABEL[i.type] || i.type}</span>
                    {i.detail && <span className="text-navy-500">{i.detail}</span>}
                    <span className="ml-auto text-navy-400">{i.user?.name} · {formatDateTime(i.at)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-navy-400">No issues reported.</p>}
          </div>

          <p className="flex items-start gap-2 rounded-xl bg-lavender-50 px-3 py-2 text-xs text-navy-500">
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-brand-600" />
            For privacy, chat messages, shared notes, goals, whiteboard drawings and files are visible only to the two participants. Meetings are not recorded.
          </p>
        </div>
      )}
    </Modal>
  );
}

function CancelMeetingModal({ meeting, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setReason(''), [meeting]);
  const valid = reason.trim().length >= 5;
  const submit = async () => {
    setBusy(true);
    try {
      const { data } = await api.patch(`/admin/meetings/${meeting._id}/cancel`, { reason: reason.trim() });
      toast.success('Meeting cancelled. Both participants were notified.');
      onDone(data.meeting);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={Boolean(meeting)} onClose={busy ? undefined : onClose} title="Cancel this meeting?" size="sm"
      description="Both participants are removed from the room immediately and can't rejoin. The study session itself stays as it is."
      footer={
        <>
          <button className="btn-secondary" onClick={onClose} disabled={busy}>Keep meeting</button>
          <button className="btn-danger" onClick={submit} disabled={busy || !valid}>{busy ? 'Cancelling…' : 'Cancel meeting'}</button>
        </>
      }
    >
      <label className="label" htmlFor="cancel-reason">Reason (shared with both participants)</label>
      <textarea id="cancel-reason" className="input min-h-24" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Reported misconduct, under review" />
      <p className="mt-1 text-right text-xs text-navy-400">{reason.trim().length}/300 (min 5)</p>
    </Modal>
  );
}

export default function AdminMeetings() {
  const [status, setStatus] = useState('open');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const q = useDebounce(search.trim(), 350);
  const issues = status === 'issues';
  const url = `/admin/meetings?status=${issues ? 'open' : status === 'all' ? '' : status}&issues=${issues ? 1 : ''}&page=${page}&q=${encodeURIComponent(q)}`;
  const { data, loading, error, refetch, refresh } = useFetch(url, [url]);
  const [detailsId, setDetailsId] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  const [version, setVersion] = useState(0);

  useEffect(() => setPage(1), [q]);
  // Real-time: the API emits "admin:meeting-updated" whenever a meeting is created, joined/left, flagged or closed.
  // Bursts (both participants joining at once) are coalesced into one quiet refresh.
  const pendingRefresh = useRef(null);
  useSocketEvent('admin:meeting-updated', () => {
    clearTimeout(pendingRefresh.current);
    pendingRefresh.current = setTimeout(() => { refresh(); setVersion((v) => v + 1); }, 400);
  });
  useEffect(() => () => clearTimeout(pendingRefresh.current), []);
  // Fallback if the socket is disconnected: refresh quietly every 60 seconds.
  useEffect(() => {
    const t = setInterval(() => refresh(), 60000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  const counts = data?.counts || {};
  const columns = [
    { key: 'session', header: 'Meeting', render: (m) => (
      <div className="min-w-0">
        <p className="truncate font-medium text-navy-900">{m.session?.title || 'Session'}</p>
        <p className="truncate font-mono text-[11px] text-navy-400" title={`Meeting ${m._id} · Session ${m.session?._id}`}>#{String(m._id).slice(-8)} · session #{String(m.session?._id || '').slice(-8)}</p>
      </div>
    ) },
    { key: 'p1', header: 'Participants', render: (m) => <div className="space-y-1">{m.participants.map((u) => <Attendee key={u._id} m={m} u={u} />)}</div> },
    { key: 'status', header: 'Status', render: (m) => <StatusBadge status={m.status} label={LABEL[m.status]} /> },
    { key: 'joined', header: 'Both joined', hideOnMobile: true, render: (m) => (m.bothJoined ? <span className="font-medium text-emerald-700">Yes</span> : <span className="text-navy-400">{m.joinedCount}/2</span>) },
    { key: 'scheduled', header: 'Scheduled', hideOnMobile: true, render: (m) => (m.scheduledFor ? formatDateTime(m.scheduledFor) : '—') },
    { key: 'created', header: 'Created', hideOnMobile: true, render: (m) => formatDate(m.createdAt) },
    { key: 'issues', header: 'Issues', render: (m) => (m.issueCount ? <span className="chip bg-amber-50 text-amber-700"><AlertTriangle size={12} />{m.issueCount}</span> : <span className="text-navy-300">—</span>) },
    { key: 'actions', header: 'Actions', className: 'sticky right-0 w-px bg-surface/95 text-right md:bg-transparent', render: (m) => (
      <RowActionsMenu label={`Actions for meeting ${m._id}`} items={[
        { label: 'View Details', icon: Eye, onClick: () => setDetailsId(m._id) },
        { label: 'Cancel Meeting', icon: Ban, onClick: () => setCancelling(m), hidden: !OPEN.includes(m.status) },
      ]} />
    ) },
  ];

  return (
    <div>
      <PageHeader title="Meeting Management" subtitle="Monitor live study meetings: status, attendance and connection issues. Conversations stay private to participants." />

      {data && !data.turnConfigured && (
        <div className="mb-4 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Info size={16} className="mt-0.5 shrink-0" />
          <p>No TURN server is configured. Calls between users behind strict firewalls or mobile networks may fail to connect. Set <code>TURN_URLS</code> and <code>TURN_SECRET</code> on the API.</p>
        </div>
      )}

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs active={status} onChange={(v) => { setStatus(v); setPage(1); }} tabs={[
          { value: 'open', label: 'Open', count: counts.open },
          { value: 'live', label: 'Live', count: counts.live },
          { value: 'waiting', label: 'Waiting', count: counts.waiting },
          { value: 'scheduled', label: 'Scheduled', count: counts.scheduled },
          { value: 'issues', label: 'With issues', count: counts.openWithIssues },
          { value: 'completed', label: 'Completed', count: counts.completed },
          { value: 'cancelled', label: 'Cancelled', count: counts.cancelled },
          { value: 'all', label: 'All', count: counts.all },
        ]} />
        <SearchInput value={search} onChange={setSearch} placeholder="Member name, email or ID…" className="w-full lg:w-72" />
      </div>
      {error ? <ErrorState message={error} onRetry={refetch} /> : (
        <div className={cn('card overflow-hidden')}>
          <DataTable columns={columns} rows={data?.items} loading={loading} emptyIcon={Video} emptyTitle="No meetings" emptyDescription={q ? 'No meetings match your search.' : 'Meetings are created when a confirmed study session starts.'} />
        </div>
      )}
      <Pagination pagination={data?.pagination} onChange={setPage} />

      <MeetingDetailsModal meetingId={detailsId} refreshKey={version} onClose={() => setDetailsId(null)} onCancel={(m) => { setDetailsId(null); setCancelling(m); }} />
      <CancelMeetingModal meeting={cancelling} onClose={() => setCancelling(null)} onDone={() => { setVersion((v) => v + 1); refresh(); }} />
    </div>
  );
}
