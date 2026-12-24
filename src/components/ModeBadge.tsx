import { useAiStatus } from '../lib/aiStatus';
import { cn } from '../lib/format';

export function ModeBadge({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { status, loading } = useAiStatus();
  const live = status.mode === 'live' && status.reachable;
  const label = loading ? 'Checking…' : live ? 'Live AI' : 'Demo mode';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold',
        live ? 'border-[color:rgb(var(--ui-success)/0.3)] bg-[color:rgb(var(--ui-success)/0.1)] text-[color:rgb(var(--ui-success))]' : 'border-[color:rgb(var(--ui-warn)/0.25)] bg-[color:rgb(var(--ui-warn)/0.1)] text-[color:rgb(var(--ui-warn))]',
        className,
      )}
      title={
        live
          ? `Live TokenRouter mode${status.model ? ` · ${status.model}` : ''}. Keys stay on the server.`
          : status.reason ?? 'Offline Demo Mode: deterministic matching and locally authored explanations, no live model.'
      }
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', live ? 'bg-[color:rgb(var(--ui-success))]' : 'bg-[color:rgb(var(--ui-warn))]', loading && '')} aria-hidden="true" />
      {compact && !live ? 'Demo' : label}
    </span>
  );
}