import { cn, initials } from '../../utils/format';

const SIZES = { xs: 'h-7 w-7 text-[10px]', sm: 'h-9 w-9 text-xs', md: 'h-11 w-11 text-sm', lg: 'h-16 w-16 text-lg', xl: 'h-24 w-24 text-2xl' };
const PALETTE = ['from-brand-500 to-brand-700', 'from-sky-500 to-indigo-600', 'from-fuchsia-500 to-brand-600', 'from-emerald-500 to-teal-600', 'from-amber-500 to-orange-600', 'from-navy-500 to-navy-700'];

export default function Avatar({ user, size = 'md', online, className = '' }) {
  const name = user?.name || '';
  const url = user?.profileImage?.url;
  const color = PALETTE[(name.charCodeAt(0) || 0) % PALETTE.length];
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      {url ? (
        <img src={url} alt={name} className={cn('rounded-full object-cover ring-2 ring-surface', SIZES[size])} loading="lazy" />
      ) : (
        <span className={cn('grid place-items-center rounded-full bg-gradient-to-br font-semibold text-white ring-2 ring-surface', color, SIZES[size])}>
          {initials(name)}
        </span>
      )}
      {online !== undefined && (
        <span
          title={online ? 'Online' : 'Offline'}
          className={cn('absolute bottom-0 right-0 block rounded-full ring-2 ring-surface', size === 'xl' || size === 'lg' ? 'h-4 w-4' : 'h-2.5 w-2.5', online ? 'bg-emerald-500' : 'bg-navy-300')}
        />
      )}
    </span>
  );
}
