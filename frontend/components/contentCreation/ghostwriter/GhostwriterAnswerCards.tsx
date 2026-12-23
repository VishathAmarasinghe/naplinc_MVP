'use client';

import * as React from 'react';
import type { GhostwriterSelectOption } from './types';
import { CheckIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

export type AnswerCardItem = {
  id: string;
  label: string;
  description?: string;
};

function toCardItems(
  options?: GhostwriterSelectOption[],
  suggestions?: string[],
): AnswerCardItem[] {
  if (options?.length) {
    return options.map((o) => ({
      id: o.id,
      label: o.label,
      description: o.description,
    }));
  }
  if (suggestions?.length) {
    return suggestions.map((s, i) => ({
      id: `suggestion_${i}`,
      label: s,
    }));
  }
  return [];
}

export type GhostwriterAnswerCardsProps = {
  options?: GhostwriterSelectOption[];
  suggestions?: string[];
  selectedIds: string[];
  selectedLabels: string[];
  onToggle: (item: AnswerCardItem) => void;
  disabled?: boolean;
};

/**
 * Selectable answer cards for suggestions and structured choices.
 * Uses label matching for suggestion strings (ids are synthetic).
 */
export function GhostwriterAnswerCards({
  options,
  suggestions,
  selectedIds,
  selectedLabels,
  onToggle,
  disabled = false,
}: GhostwriterAnswerCardsProps) {
  const items = toCardItems(options, suggestions);

  if (items.length === 0) return null;

  const isSelected = (item: AnswerCardItem) => {
    if (options?.length) {
      return selectedIds.includes(item.id);
    }
    return selectedLabels.includes(item.label);
  };

  return (
    <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
      {items.map((item) => {
        const selected = isSelected(item);
        return (
          <button
            className={cn(
              'relative rounded-xl border bg-card p-4 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              selected && 'border-primary bg-primary/5',
              disabled ? 'cursor-not-allowed opacity-60' : 'hover:border-primary/50',
            )}
            aria-pressed={selected}
            key={item.id}
            type="button"
            disabled={disabled}
            onClick={() => onToggle(item)}
          >
            {selected ? (
              <div className="absolute top-2.5 right-2.5 w-5.5 h-5.5 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                <CheckIcon className="size-3.5" />
              </div>
            ) : null}
            <h6 className={cn('text-sm font-medium text-foreground', selected ? 'pr-6' : 'pr-0')}>
              {item.label}
            </h6>
            {item.description ? (
              <p className="text-muted-foreground mt-1.5 text-sm">{item.description}</p>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
