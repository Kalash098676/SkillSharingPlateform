import { Children, cloneElement, isValidElement, useId } from 'react';
import { cn } from '../../utils/format';

export default function FormField({ label, error, hint, children, className = '', required }) {
  // Link the label to a single native field (input/select/textarea), so screen readers announce it and
  // clicking the label focuses it. Fields that already carry an id keep it.
  const autoId = useId();
  const only = Children.count(children) === 1 && isValidElement(children) && typeof children.type === 'string' ? children : null;
  const fieldId = only ? only.props.id || autoId : undefined;
  return (
    <div className={className}>
      {label && (
        <label className="label" htmlFor={fieldId}>
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}
      {only && !only.props.id ? cloneElement(only, { id: fieldId }) : children}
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
