import { Loader2 } from 'lucide-react';
import { cn } from '../../utils/format';

export default function LoadingSpinner({ size = 20, className = '', label }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-navy-500', className)} role="status">
      <Loader2 size={size} className="animate-spin text-brand-600" />
      {label && <span className="text-sm">{label}</span>}
    </span>
  );
}

export function FullPageLoader() {
  return (
    <div className="grid min-h-screen place-items-center bg-hero">
      <div className="flex flex-col items-center gap-3">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />
        <p className="text-sm font-medium text-navy-500">Loading SkillBridge…</p>
      </div>
    </div>
  );
}
