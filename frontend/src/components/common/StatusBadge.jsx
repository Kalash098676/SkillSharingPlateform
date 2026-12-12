import { motion } from 'framer-motion';
import { cn, capitalize } from '../../utils/format';
import { MATCH_STATUS_LABELS } from '../../utils/constants';

const STYLES = {
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  proposed: 'bg-amber-50 text-amber-700 ring-amber-200',
  investigating: 'bg-sky-50 text-sky-700 ring-sky-200',
  accepted: 'bg-brand-50 text-brand-700 ring-brand-200',
  scheduled: 'bg-brand-50 text-brand-700 ring-brand-200',
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  live: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  waiting: 'bg-amber-50 text-amber-700 ring-amber-200',
  completed: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  resolved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
  awaiting_confirmation: 'bg-sky-50 text-sky-700 ring-sky-200',
  confirmed: 'bg-brand-50 text-brand-700 ring-brand-200',
  expired: 'bg-navy-50 text-navy-500 ring-navy-200 border-dashed',
  not_started: 'bg-navy-50 text-navy-500 ring-navy-200',
  in_progress: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  cancelled: 'bg-navy-50 text-navy-500 ring-navy-200',
  dismissed: 'bg-navy-50 text-navy-500 ring-navy-200',
  suspended: 'bg-rose-50 text-rose-700 ring-rose-200',
  beginner: 'bg-sky-50 text-sky-700 ring-sky-200',
  intermediate: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  advanced: 'bg-brand-50 text-brand-700 ring-brand-200',
  admin: 'bg-navy-800 text-white ring-navy-800',
  user: 'bg-navy-50 text-navy-600 ring-navy-200',
};

/** Animates when the status changes (key=status → re-mount with a pop). */
export default function StatusBadge({ status, label, className = '' }) {
  return (
    <motion.span
      key={status}
      initial={{ scale: 0.85, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 500, damping: 28 }}
      className={cn('inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset', STYLES[status] || STYLES.cancelled, className)}
    >
      {label || MATCH_STATUS_LABELS[status] || capitalize(String(status).replace(/_/g, ' '))}
    </motion.span>
  );
}
