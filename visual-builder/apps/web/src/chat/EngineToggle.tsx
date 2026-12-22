import type { KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';
import type { Engine } from '../api.ts';

const OPTIONS: { value: Engine; label: string; title: string }[] = [
  { value: 'team', label: 'Two agents', title: 'A content agent writes the words; a designer draws, looks and improves three drafts, and they talk' },
  { value: 'classic', label: 'Classic', title: 'The earlier fixed chain of steps' },
];

/** Which system makes a new single post (plan phase 5: the two agents are the default). A two-option radio group. */
export function EngineToggle({ value, onChange, disabled }: { value: Engine; onChange: (e: Engine) => void; disabled?: boolean }) {
  const onKey = (e: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    onChange(value === 'team' ? 'classic' : 'team');
  };
  return (
    <div role="radiogroup" aria-label="Engine" className="flex rounded-md border p-0.5 text-xs" onKeyDown={onKey}>
      {OPTIONS.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} tabIndex={value === o.value ? 0 : -1} disabled={disabled}
          title={o.title} onClick={() => onChange(o.value)}
          className={cn('rounded px-2 py-0.5', value === o.value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
