import { AlertTriangle, RefreshCw } from 'lucide-react';

export default function ErrorState({ message = 'Something went wrong', onRetry }) {
  return (
    <div className="card flex flex-col items-center gap-3 p-8 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-rose-50 text-rose-600">
        <AlertTriangle size={22} />
      </div>
      <p className="text-sm text-navy-600">{message}</p>
      {onRetry && (
        <button className="btn-secondary btn-sm" onClick={() => onRetry()}>
          <RefreshCw size={14} /> Try again
        </button>
      )}
    </div>
  );
}
