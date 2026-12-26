import { Info } from 'lucide-react';
import { SIMULATION_DISCLAIMER } from '@krikbuzz/shared';
import { cn } from '@/lib/utils';

export function SimulatedNote({ className, text }: { className?: string; text?: string }) {
  return (
    <p
      className={cn(
        'flex items-start gap-2 rounded-md border border-border bg-surface px-3 py-2.5 text-xs leading-relaxed text-muted-foreground',
        className,
      )}
    >
      <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>{text ?? SIMULATION_DISCLAIMER}</span>
    </p>
  );
}
