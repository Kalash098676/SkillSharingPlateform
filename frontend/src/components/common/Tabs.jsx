import { useId } from 'react';
import { motion } from 'framer-motion';
import { cn } from '../../utils/format';

/** Segmented tabs with a sliding active pill. */
export default function Tabs({ tabs, active, onChange, className = '' }) {
  const groupId = useId();
  return (
    <div role="tablist" className={cn('inline-flex max-w-full gap-1 overflow-x-auto rounded-xl bg-lavender-100/70 p-1 scrollbar-thin', className)}>
      {tabs.map((t) => {
        const on = active === t.value;
        return (
          <button key={t.value} role="tab" aria-selected={on} onClick={() => onChange(t.value)} className={cn('tab', on && 'text-brand-700 hover:text-brand-700')}>
            {on && (
              <motion.span
                layoutId={`tab-pill-${groupId}`}
                className="absolute inset-0 rounded-lg bg-surface shadow-sm"
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative z-10 inline-flex items-center">
              {t.label}
              {t.count > 0 && (
                <span className={cn('ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold', on ? 'bg-brand-100 text-brand-700' : 'bg-surface text-navy-500')}>
                  {t.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
