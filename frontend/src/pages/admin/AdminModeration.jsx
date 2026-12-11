import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Flag, Gavel, Star, Trash2 } from 'lucide-react';
import useFetch from '../../hooks/useFetch';
import api, { getErrorMessage } from '../../services/api';
import PageHeader from '../../components/common/PageHeader';
import Tabs from '../../components/common/Tabs';
import DataTable from '../../components/common/DataTable';
import Pagination from '../../components/common/Pagination';
import Avatar from '../../components/common/Avatar';
import StatusBadge from '../../components/common/StatusBadge';
import StarRating from '../../components/common/StarRating';
import Modal from '../../components/common/Modal';
import FormField from '../../components/common/FormField';
import ConfirmationModal from '../../components/common/ConfirmationModal';
import EmptyState from '../../components/common/EmptyState';
import ErrorState from '../../components/common/ErrorState';
import { SkeletonGrid } from '../../components/common/Skeleton';
import { REPORT_REASONS, labelOf } from '../../utils/constants';
import { timeAgo, formatDate } from '../../utils/format';

function ResolveModal({ report, onClose, onDone }) {
  const [form, setForm] = useState({ status: 'resolved', action: 'none', adminNote: '' });
  const [busy, setBusy] = useState(false);
  const [initFor, setInitFor] = useState(null);
  if (report && initFor !== report._id) {
    setInitFor(report._id);
    setForm({ status: report.status === 'pending' ? 'investigating' : report.status, action: 'none', adminNote: report.adminNote || '' });
  }
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.patch(`/admin/reports/${report._id}`, form);
      toast.success('Report updated');
      onDone();
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={Boolean(report)} onClose={onClose} title="Investigate report" description={report && `${report.reporter?.name} → ${report.reportedUser?.name}`}
      footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" form="resolve-form" disabled={busy}>{busy ? 'Saving…' : 'Save decision'}</button></>}>
      {report && (
        <form id="resolve-form" onSubmit={submit} className="space-y-4">
          <div className="rounded-xl bg-lavender-50 p-3 text-sm">
            <p className="font-semibold">{labelOf(REPORT_REASONS, report.reason)}</p>
            <p className="mt-1 text-navy-600">{report.description || 'No details provided.'}</p>
            <Link to={`/users/${report.reportedUser?._id}`} target="_blank" className="mt-2 inline-block text-xs font-medium text-brand-600 underline">Open reported profile</Link>
          </div>
          <FormField label="Status">
            <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="investigating">Investigating</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option><option value="pending">Pending</option>
            </select>
          </FormField>
          <FormField label="Moderation action" hint={report.reportedUser?.status === 'suspended' ? 'This user is already suspended.' : undefined}>
            <select className="input" value={form.action} onChange={(e) => setForm({ ...form, action: e.target.value })}>
              <option value="none">No action</option><option value="warning">Send a warning</option><option value="suspend">Suspend account</option>
            </select>
          </FormField>
          <FormField label="Internal note"><textarea className="input" value={form.adminNote} maxLength={1000} onChange={(e) => setForm({ ...form, adminNote: e.target.value })} /></FormField>
        </form>
      )}
    </Modal>
  );
}

export function AdminReports() {
  const [status, setStatus] = useState('pending');
  const [page, setPage] = useState(1);
  const url = `/admin/reports?status=${status}&page=${page}`;
  const { data, loading, error, refetch, refresh } = useFetch(url, [url]);
  const [active, setActive] = useState(null);
  return (
    <div>
      <PageHeader title="Reports" subtitle="Review complaints and take moderation action." />
      <Tabs className="mb-4" active={status} onChange={(v) => { setStatus(v); setPage(1); }} tabs={[
        { value: 'pending', label: 'Pending' }, { value: 'investigating', label: 'Investigating' }, { value: 'resolved', label: 'Resolved' }, { value: 'dismissed', label: 'Dismissed' }, { value: '', label: 'All' },
      ]} />
      {error ? <ErrorState message={error} onRetry={refetch} /> : loading ? <SkeletonGrid count={4} className="grid gap-4 lg:grid-cols-2" /> : data.items.length === 0 ? (
        <div className="card"><EmptyState icon={Flag} title="No reports here" description="Nothing needs your attention in this queue." /></div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.items.map((r) => (
            <div key={r._id} className="card flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{labelOf(REPORT_REASONS, r.reason)}</p>
                  <p className="text-xs text-navy-400">{timeAgo(r.createdAt)}</p>
                </div>
                <StatusBadge status={r.status} />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div><p className="text-xs text-navy-400">Reporter</p><div className="mt-1 flex items-center gap-2"><Avatar user={r.reporter} size="xs" />{r.reporter?.name}</div></div>
                <div><p className="text-xs text-navy-400">Reported</p><div className="mt-1 flex items-center gap-2"><Avatar user={r.reportedUser} size="xs" />{r.reportedUser?.name}{r.reportedUser?.status === 'suspended' && <StatusBadge status="suspended" />}</div></div>
              </div>
              {r.description && <p className="mt-3 rounded-xl bg-lavender-50 p-3 text-sm text-navy-600">{r.description}</p>}
              {r.adminNote && <p className="mt-2 text-xs text-navy-500"><b>Note:</b> {r.adminNote}</p>}
              {r.actionTaken !== 'none' && <p className="mt-1 text-xs font-medium text-rose-600">Action taken: {r.actionTaken}</p>}
              {r.resolvedBy && <p className="mt-1 text-xs text-navy-400">Closed by {r.resolvedBy.name} on {formatDate(r.resolvedAt)}</p>}
              <div className="mt-auto pt-4"><button className="btn-primary btn-sm" onClick={() => setActive(r)}><Gavel size={14} /> Investigate</button></div>
            </div>
          ))}
        </div>
      )}
      <Pagination pagination={data?.pagination} onChange={setPage} />
      <ResolveModal report={active} onClose={() => setActive(null)} onDone={refresh} />
    </div>
  );
}

export function AdminReviews() {
  const [rating, setRating] = useState('');
  const [page, setPage] = useState(1);
  const url = `/admin/reviews?rating=${rating}&page=${page}`;
  const { data, loading, error, refetch, refresh } = useFetch(url, [url]);
  const [deleting, setDeleting] = useState(null);
  const remove = async () => {
    try {
      await api.delete(`/admin/reviews/${deleting._id}`);
      toast.success('Review removed and rating recalculated');
      refresh();
    } catch (err) {
      toast.error(getErrorMessage(err));
      throw err;
    }
  };
  const columns = [
    { key: 'reviewer', header: 'Reviewer', render: (r) => <span className="flex items-center gap-2"><Avatar user={r.reviewer} size="xs" />{r.reviewer?.name}</span> },
    { key: 'reviewed', header: 'Reviewed', render: (r) => <span className="flex items-center gap-2"><Avatar user={r.reviewedUser} size="xs" />{r.reviewedUser?.name}</span> },
    { key: 'rating', header: 'Rating', render: (r) => <StarRating value={r.rating} size={12} /> },
    { key: 'feedback', header: 'Feedback', className: 'max-w-xs', render: (r) => <span className="line-clamp-2">{r.feedback || '—'}</span> },
    { key: 'date', header: 'Date', hideOnMobile: true, render: (r) => formatDate(r.createdAt) },
    { key: 'a', header: '', className: 'text-right', render: (r) => <button className="btn-ghost btn-sm text-rose-600" onClick={() => setDeleting(r)} aria-label="Delete review"><Trash2 size={14} /></button> },
  ];
  return (
    <div>
      <PageHeader title="Reviews" subtitle="Monitor feedback and remove abusive reviews." />
      <Tabs className="mb-4" active={rating} onChange={(v) => { setRating(v); setPage(1); }} tabs={[{ value: '', label: 'All' }, ...[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n}★` }))]} />
      {error ? <ErrorState message={error} onRetry={refetch} /> : (
        <div className="card overflow-hidden"><DataTable columns={columns} rows={data?.items} loading={loading} emptyIcon={Star} emptyTitle="No reviews" /></div>
      )}
      <Pagination pagination={data?.pagination} onChange={setPage} />
      <ConfirmationModal open={Boolean(deleting)} onClose={() => setDeleting(null)} onConfirm={remove} danger title="Delete this review?" confirmText="Delete" message="The reviewed user's average rating will be recalculated." />
    </div>
  );
}
