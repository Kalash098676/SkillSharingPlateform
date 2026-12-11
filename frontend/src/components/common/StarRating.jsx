import { useState } from 'react';
import { Star } from 'lucide-react';

export default function StarRating({ value = 0, onChange, size = 16, showValue = false, count }) {
  const [hover, setHover] = useState(0);
  const interactive = Boolean(onChange);
  const shown = hover || value;
  return (
    <span className="inline-flex items-center gap-1">
      <span className="inline-flex" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            disabled={!interactive}
            onClick={() => onChange?.(n)}
            onMouseEnter={() => interactive && setHover(n)}
            className={interactive ? 'cursor-pointer p-0.5 transition hover:scale-110' : 'cursor-default'}
            aria-label={`${n} star${n > 1 ? 's' : ''}`}
          >
            <Star size={size} className={n <= Math.round(shown) ? 'fill-amber-400 text-amber-400' : 'fill-navy-100 stroke-navy-200'} />
          </button>
        ))}
      </span>
      {showValue && (
        <span className="text-xs font-medium text-navy-600">
          {value ? value.toFixed(1) : 'New'}
          {count !== undefined && count > 0 && <span className="text-navy-400"> ({count})</span>}
        </span>
      )}
    </span>
  );
}
