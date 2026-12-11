import { motion } from 'framer-motion';
import { cn } from '../../utils/format';
import AnimatedNumber from './AnimatedNumber';

export const scoreTone = (s) => (s >= 75 ? 'Excellent' : s >= 60 ? 'Strong' : s >= 45 ? 'Good' : 'Fair');

/** Compatibility bar that fills from 0 to the score; the number counts up alongside. */
export default function CompatibilityBar({ score = 0, className = '', showLabel = true, size = 'md' }) {
  return (
    <div className={cn('w-full', className)}>
      {showLabel && (
        <div className="mb-1 flex items-baseline justify-between text-xs">
          <span className="font-medium text-navy-500">Compatibility · {scoreTone(score)}</span>
          <span className="font-display text-sm font-bold text-brand-700"><AnimatedNumber value={score} />%</span>
        </div>
      )}
      <div
        className={cn('overflow-hidden rounded-full bg-lavender-100', size === 'sm' ? 'h-1.5' : 'h-2')}
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={score}
        aria-label={`Compatibility ${score}%`}
      >
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-brand-500 to-accent-500"
          initial={{ width: 0 }}
          whileInView={{ width: `${score}%` }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        />
      </div>
    </div>
  );
}
