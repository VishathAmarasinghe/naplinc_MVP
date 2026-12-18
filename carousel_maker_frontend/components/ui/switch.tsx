'use client';

import { cn } from '@/lib/utils';

interface SwitchProps {
  id?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  size?: 'default' | 'sm';
  className?: string;
  'aria-label'?: string;
}

export function Switch({
  id,
  checked,
  onCheckedChange,
  disabled,
  size = 'default',
  className,
  'aria-label': ariaLabel,
}: SwitchProps) {
  const isSm = size === 'sm';

  return (
    <button
      type="button"
      role="switch"
      id={id}
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        'inline-flex shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background',
        'disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-primary' : 'bg-input',
        isSm ? 'h-4 w-7' : 'h-5 w-9',
        className
      )}
    >
      <span
        className={cn(
          'pointer-events-none block rounded-full bg-background shadow-sm transition-transform',
          isSm ? 'size-3' : 'size-4',
          checked ? (isSm ? 'translate-x-3.5' : 'translate-x-4') : 'translate-x-0.5'
        )}
      />
    </button>
  );
}
