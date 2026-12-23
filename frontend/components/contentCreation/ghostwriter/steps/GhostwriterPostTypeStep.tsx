'use client';

import * as React from 'react';
import { GHOSTWRITER_POST_TYPES } from '../ghostwriterConstants';
import type { GhostwriterPostTypeId } from '../types';
import { cn } from '@/lib/utils';

export type GhostwriterPostTypeStepProps = {
  selected: GhostwriterPostTypeId | null;
  onSelect: (id: GhostwriterPostTypeId) => void;
};

export function GhostwriterPostTypeStep({ selected, onSelect }: GhostwriterPostTypeStepProps) {
  return (
    <div>
      <h2 className="text-xl tracking-tight font-medium mb-2">
        What kind of post are you creating?
      </h2>
      <p className="text-sm text-muted-foreground mb-6 leading-relaxed max-w-130">
        This helps the AI ask the right follow-up questions — one at a time, focused on your story.
      </p>

      <div className="grid grid-cols-1 @lg/page:grid-cols-2 @7xl/page:grid-cols-3 @min-[100rem]/page:grid-cols-4 gap-3">
        {GHOSTWRITER_POST_TYPES.map((type) => {
          const isSelected = selected === type.id;
          return (
            <button
              className={cn(
                'cursor-pointer rounded-xl border bg-card p-4.5 text-left transition-colors outline-none hover:border-primary/50 focus-visible:ring-3 focus-visible:ring-ring/50',
                isSelected && 'border-primary bg-primary/5',
              )}
              aria-pressed={isSelected}
              key={type.id}
              type="button"
              onClick={() => onSelect(type.id)}
            >
              <h6 className="text-base font-medium mb-1.5">{type.title}</h6>
              <p className="text-muted-foreground text-sm">{type.description}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
