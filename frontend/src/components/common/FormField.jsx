import { cn } from '../../utils/format';

export default function FormField({ label, error, hint, children, className = '', required }) {
  return (
    <div className={className}>
      {label && (
        <label className="label">
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}
      {children}
      {error ? <p className="field-error">{error}</p> : hint ? <p className="mt-1 text-xs text-navy-400">{hint}</p> : null}
    </div>
  );
}

export function ToggleChips({ options, value = [], onChange, max }) {
  const toggle = (v) => {
    if (value.includes(v)) onChange(value.filter((x) => x !== v));
    else if (!max || value.length < max) onChange([...value, v]);
  };
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button
            type="button"
            key={o.value}
            aria-pressed={on}
            onClick={() => toggle(o.value)}
            className={cn(
              'rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-inset transition',
              on ? 'bg-brand-600 text-on-brand ring-brand-600' : 'bg-surface text-navy-600 ring-navy-100 hover:ring-brand-300'
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
