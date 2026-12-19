import type { KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';

export type Format = 'single' | 'carousel';
const OPTIONS: { value: Format; label: string }[] = [{ value: 'single', label: 'Single' }, { value: 'carousel', label: 'Carousel' }];

/** Single post or carousel, sent with the next message (a new design is made in this format). A two-option radio group. */
export function FormatToggle({ value, onChange, disabled }: { value: Format; onChange: (f: Format) => void; disabled?: boolean }) {
  const onKey = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    onChange(value === 'single' ? 'carousel' : 'single');
  };
  return (
    <div role="radiogroup" aria-label="Format" className="flex rounded-md border p-0.5 text-xs" onKeyDown={onKey}>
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
