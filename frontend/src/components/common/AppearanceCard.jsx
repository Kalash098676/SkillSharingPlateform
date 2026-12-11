import toast from 'react-hot-toast';
import { motion } from 'framer-motion';
import { Sun, Moon, Monitor, Palette, Check } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { getErrorMessage } from '../../services/api';
import { ACCENT_PRESETS } from '../../utils/constants';
import { cn } from '../../utils/format';

const MODES = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

/** Personal appearance: light/dark/system and an accent colour (saved to the profile). */
export default function AppearanceCard({ showAccent = true }) {
  const { mode, accent, setPreference, globalTheme } = useTheme();
  const save = (changes) => setPreference(changes).catch((err) => toast.error(getErrorMessage(err)));
  return (
    <div className="card space-y-5 p-6">
      <h2 className="section-title flex items-center gap-2"><Palette size={16} /> Appearance</h2>
      <div>
        <p className="label">Theme</p>
        <div className="grid grid-cols-3 gap-2 sm:max-w-md" role="radiogroup" aria-label="Theme">
          {MODES.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={mode === value}
              onClick={() => save({ mode: value })}
              className={cn('relative flex flex-col items-center gap-1.5 rounded-xl border px-3 py-3 text-sm font-medium transition', mode === value ? 'border-brand-500 text-brand-700' : 'border-navy-100 text-navy-600 hover:border-brand-300')}
            >
              {mode === value && <motion.span layoutId="mode-pill" className="absolute inset-0 rounded-xl bg-brand-50" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
              <Icon size={18} className="relative" />
              <span className="relative">{label}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-navy-500">System follows your device setting.</p>
      </div>
      {showAccent && (
        <div>
          <p className="label">Accent colour</p>
          <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Accent colour">
            {ACCENT_PRESETS.map((p) => {
              const on = (accent || '') === p.value;
              const swatch = p.value || globalTheme.primary;
              return (
                <button
                  key={p.label}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={p.label}
                  title={p.label}
                  onClick={() => save({ accent: p.value })}
                  className={cn('grid h-9 w-9 place-items-center rounded-full ring-offset-2 ring-offset-surface transition hover:scale-110', on ? 'ring-2 ring-navy-700' : 'ring-1 ring-navy-200')}
                  style={{ background: swatch }}
                >
                  {on && <Check size={16} className="text-white" strokeWidth={3} />}
                  {!p.value && !on && <span className="text-[9px] font-bold text-white">Auto</span>}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-navy-500">Replaces the platform’s primary colour for you only. Every option keeps text readable in light and dark mode.</p>
        </div>
      )}
    </div>
  );
}
