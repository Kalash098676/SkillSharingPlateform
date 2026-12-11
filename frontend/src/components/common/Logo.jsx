import { Link } from 'react-router-dom';
import { cn } from '../../utils/format';

export default function Logo({ to = '/', light = false, className = '' }) {
  return (
    <Link to={to} className={cn('flex items-center gap-2.5 font-display text-lg font-extrabold', light ? 'text-white' : 'text-navy-900', className)}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-navy-700 shadow-lift">
        <svg viewBox="0 0 32 32" className="h-6 w-6" aria-hidden="true">
          <path d="M6 21c3-6.5 6.5-9.5 10-9.5S23 14.5 26 21" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <circle cx="6" cy="22" r="2.2" fill="#e3dbff" />
          <circle cx="26" cy="22" r="2.2" fill="#e3dbff" />
        </svg>
      </span>
      <span>
        Skill<span className={light ? 'text-brand-300' : 'text-brand-600'}>Bridge</span>
      </span>
    </Link>
  );
}
