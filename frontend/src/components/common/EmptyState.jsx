import { Inbox } from 'lucide-react';
import { cn } from '../../utils/format';

export default function EmptyState({ icon: Icon = Inbox, title, description, action, className = '', compact = false }) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center', compact ? 'py-8' : 'py-14', className)}>
      <div className="relative mb-4">
        <div className="absolute inset-0 scale-150 rounded-full bg-lavender-100 blur-xl" />
        <div className="relative grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-lavender-100 to-surface text-brand-600 ring-1 ring-brand-100">
          <Icon size={26} />
        </div>
      </div>
      <h3 className="text-base font-semibold text-navy-900">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-navy-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
