import { motion } from 'framer-motion';
import { cn } from '../../utils/format';
import AnimatedNumber from '../common/AnimatedNumber';

const TONES = {
  violet: 'from-brand-500 to-brand-700 shadow-brand-200',
  navy: 'from-navy-500 to-navy-700 shadow-navy-200',
  sky: 'from-sky-500 to-indigo-600 shadow-sky-200',
  emerald: 'from-emerald-500 to-teal-600 shadow-emerald-200',
  amber: 'from-amber-400 to-orange-500 shadow-amber-200',
  rose: 'from-rose-500 to-pink-600 shadow-rose-200',
};

/** Children of <StaggerGrid> pick this up for a staggered entrance. */
export const statItem = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.22, 1, 0.36, 1] } } };

export default function StatisticsCard({ icon: Icon, label, value, hint, tone = 'violet', loading }) {
  return (
    <motion.div variants={statItem} className="card-hover flex items-center gap-4 p-5">
      <span className={cn('grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg', TONES[tone])}>
        <Icon size={22} />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase leading-tight tracking-wide text-navy-400">{label}</p>
        {loading ? <div className="skeleton mt-1.5 h-6 w-12" /> : <p className="font-display text-2xl font-bold text-navy-900"><AnimatedNumber value={value} /></p>}
        {hint && <p className="truncate text-xs text-navy-400">{hint}</p>}
      </div>
    </motion.div>
  );
}
