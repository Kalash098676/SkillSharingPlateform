import { useEffect, useRef } from 'react';
import { animate, useInView, useReducedMotion } from 'framer-motion';

/** Counts up from 0 to `value` once visible. Non-numeric values render as-is. */
export default function AnimatedNumber({ value, duration = 0.9, format = (n) => Math.round(n).toLocaleString(), className }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const numeric = typeof value === 'number' && Number.isFinite(value);

  useEffect(() => {
    const el = ref.current;
    if (!el || !numeric) return undefined;
    if (reduce || !inView) {
      el.textContent = format(reduce ? value : 0);
      if (reduce) return undefined;
      return undefined;
    }
    const controls = animate(0, value, { duration, ease: [0.22, 1, 0.36, 1], onUpdate: (v) => { el.textContent = format(v); } });
    return () => controls.stop();
  }, [value, inView, reduce, numeric, duration, format]);

  return <span ref={ref} className={className}>{numeric ? format(reduce ? value : 0) : value}</span>;
}
