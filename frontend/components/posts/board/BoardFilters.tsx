'use client';

import * as React from 'react';
import { ClipboardCheckIcon } from 'lucide-react';
import { OptionSelect } from '@/components/ui/option-select';
import { Toggle } from '@/components/ui/toggle';
import type { PostOptions } from '@/services/postsService';
import type { BoardFilterValues } from './useBoard';

const ALL = 'all';

export function BoardFilters({
  filters,
  options,
  onChange,
}: {
  filters: BoardFilterValues;
  options: PostOptions | null;
  onChange: (change: BoardFilterValues) => void;
}) {
  const select = (key: 'authorId' | 'profileId', label: string, all: string, items: { id: string; name: string }[]) =>
    items.length ? (
      <OptionSelect
        aria-label={label}
        className="max-w-48"
        options={[{ value: ALL, label: all }, ...items.map(({ id, name }) => ({ value: id, label: name }))]}
        value={filters[key] ?? ALL}
        onValueChange={(value) => onChange({ [key]: value === ALL ? undefined : value })}
      />
    ) : null;
  return (
    <div role="search" className="mb-4 flex min-w-0 shrink-0 flex-wrap items-center gap-2">
      {select('authorId', 'Author', 'All authors', options?.authors ?? [])}
      {select('profileId', 'LinkedIn profile', 'All profiles', options?.profiles ?? [])}
      <Toggle
        variant="outline"
        className="aria-pressed:border-primary aria-pressed:bg-accent aria-pressed:text-accent-foreground"
        pressed={Boolean(filters.waiting)}
        onPressedChange={(waiting) => onChange({ waiting: waiting || undefined })}
      >
        <ClipboardCheckIcon data-icon="inline-start" />
        Waiting for me
      </Toggle>
    </div>
  );
}
