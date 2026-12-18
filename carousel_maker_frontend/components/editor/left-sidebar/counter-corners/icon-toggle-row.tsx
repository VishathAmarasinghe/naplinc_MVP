'use client';

import { Button } from '@/components/ui/button';
import { editorToolClass } from '@/lib/theme/editor-controls';
import { cn } from '@/lib/utils';
import type { LucideIcon } from 'lucide-react';

export interface IconToggleOption<T extends string> {
  value: T;
  label: string;
  icon: LucideIcon;
}

interface IconToggleRowProps<T extends string> {
  options: IconToggleOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  /** Show label text under each icon. */
  showLabel?: boolean;
  /** Option values that cannot be selected. */
  disabledValues?: readonly T[];
}

export function IconToggleRow<T extends string>({
  options,
  value,
  onChange,
  className,
  showLabel = false,
  disabledValues,
}: IconToggleRowProps<T>) {
  return (
    <div className={cn('flex gap-1', className)}>
      {options.map(({ value: optionValue, label, icon: Icon }) => {
        const active = value === optionValue;
        const disabled = disabledValues?.includes(optionValue) ?? false;
        return (
          <Button
            key={optionValue}
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            className={cn(
              'flex-1 shadow-none',
              showLabel && 'h-auto flex-col gap-1 py-2',
              editorToolClass(active),
              disabled && 'pointer-events-none opacity-40'
            )}
            aria-label={label}
            aria-pressed={active}
            aria-disabled={disabled}
            onClick={() => {
              if (!disabled) onChange(optionValue);
            }}
          >
            <Icon className="size-4 shrink-0" />
            {showLabel ? (
              <span className="text-[10px] font-medium leading-none">{label}</span>
            ) : null}
          </Button>
        );
      })}
    </div>
  );
}
