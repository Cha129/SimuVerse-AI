import { useAiStatus } from '../lib/aiStatus';
import { cn } from '../lib/format';

export function ModeBadge({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { status, loading } = useAiStatus();
  const live = status.mode === 'live' && status.reachable;
  const label = loading ? 'Checking…' : live ? 'Live AI' : 'Demo mode';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold',
        live ? 'border-success/30 bg-success/10 text-success' : 'border-warning/25 bg-warning/10 text-amber-300',
        className,
      )}
      title={
        live
          ? `Live Gemini mode${status.model ? ` · ${status.model}` : ''}. Keys stay on the server.`
          : status.reason ?? 'Offline Demo Mode: deterministic matching and locally authored explanations, no live model.'
      }
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', live ? 'bg-success' : 'bg-warning', loading && 'animate-pulse-soft')} aria-hidden="true" />
      {compact && !live ? 'Demo' : label}
    </span>
  );
}
