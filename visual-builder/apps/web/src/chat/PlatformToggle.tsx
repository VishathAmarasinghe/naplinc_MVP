import type { KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';

export type Platform = 'linkedin' | 'instagram';
/** Slugs and names from workspace/platforms.json. */
const OPTIONS: { value: Platform; label: string }[] = [{ value: 'linkedin', label: 'LinkedIn' }, { value: 'instagram', label: 'Instagram' }];

/** The platform a new design is made for (word budget, type size, design notes), sent with the next message. */
export function PlatformToggle({ value, onChange, disabled }: { value: Platform; onChange: (p: Platform) => void; disabled?: boolean }) {
  const onKey = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    onChange(value === 'linkedin' ? 'instagram' : 'linkedin');
  };
  return (
    <div role="radiogroup" aria-label="Platform" className="flex rounded-md border p-0.5 text-xs" onKeyDown={onKey}>
      {OPTIONS.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} tabIndex={value === o.value ? 0 : -1} disabled={disabled}
          onClick={() => onChange(o.value)}
          className={cn('rounded px-2 py-0.5', value === o.value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
