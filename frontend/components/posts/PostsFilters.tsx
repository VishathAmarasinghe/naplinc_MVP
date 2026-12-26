'use client';

import * as React from 'react';
import { SearchIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { OptionSelect } from '@/components/ui/option-select';
import type { PostListQuery, PostOptions } from '@/services/postsService';

/** The filters as they stand in the address, so that Back returns to the same list. */
export const FILTERS = ['search', 'statusId', 'authorId', 'profileId', 'from', 'to', 'archived'] as const;
export type PostFilters = Partial<Record<(typeof FILTERS)[number], string>>;

const ALL = 'all';
const SEARCH_DELAY_MS = 300;

/** Midnight of this day in the reader's time zone, `addDays` days later. */
function dayStart(day: string, addDays = 0): string | undefined {
  const [year, month, date] = day.split('-').map(Number);
  const start = new Date(year, month - 1, date + addDays);
  return Number.isNaN(start.getTime()) ? undefined : start.toISOString();
}

export function toQuery({ from, to, archived, ...rest }: PostFilters): PostListQuery {
  return {
    ...rest,
    from: from ? dayStart(from) : undefined,
    // The last day counts as a whole
    to: to ? dayStart(to, 1) : undefined,
    archived: archived === 'true' || undefined,
  };
}

function SearchField({ value, onChange }: { value: string; onChange: (search: string) => void }) {
  const [text, setText] = React.useState(value);
  const [known, setKnown] = React.useState(value);
  /** What was typed here and is still on its way into the address, oldest first. */
  const [sent, setSent] = React.useState<string[]>([]);
  if (known !== value) {
    const arrived = sent.indexOf(value);
    setKnown(value);
    setSent(sent.slice(arrived + 1));
    // Back, or "Clear filters", changes the address from outside
    if (arrived < 0) {
      setText(value);
      setSent([]);
    }
  }
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return (
    <InputGroup className="w-full @xl/page:w-64">
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
      <InputGroupInput
        type="search"
        aria-label="Search posts"
        placeholder="Search text"
        maxLength={200}
        value={text}
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => {
            setSent((present) => [...present, next.trim()]);
            onChange(next.trim());
          }, SEARCH_DELAY_MS);
        }}
      />
    </InputGroup>
  );
}

export function PostsFilters({
  filters,
  options,
  onChange,
}: {
  filters: PostFilters;
  options: PostOptions | null;
  onChange: (change: PostFilters) => void;
}) {
  const select = (
    key: 'statusId' | 'authorId' | 'profileId',
    label: string,
    all: string,
    items: { id: string; name: string }[],
  ) => (
    <OptionSelect
      aria-label={label}
      className="max-w-48"
      options={[{ value: ALL, label: all }, ...items.map(({ id, name }) => ({ value: id, label: name }))]}
      value={filters[key] ?? ALL}
      onValueChange={(value) => onChange({ [key]: value === ALL ? undefined : value })}
    />
  );
  const active = FILTERS.some((key) => key !== 'archived' && filters[key]);

  return (
    <div role="search" className="flex min-w-0 flex-wrap items-center gap-2">
      <SearchField value={filters.search ?? ''} onChange={(search) => onChange({ search: search || undefined })} />
      {select('statusId', 'Status', 'All statuses', options?.statuses ?? [])}
      {options?.authors.length ? select('authorId', 'Author', 'All authors', options.authors) : null}
      {options?.profiles.length ? select('profileId', 'LinkedIn profile', 'All profiles', options.profiles) : null}
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
        Changed
        <Input
          type="date"
          aria-label="Changed from"
          className="w-38"
          value={filters.from ?? ''}
          max={filters.to}
          onChange={(e) => onChange({ from: e.target.value || undefined })}
        />
        –
        <Input
          type="date"
          aria-label="Changed until"
          className="w-38"
          value={filters.to ?? ''}
          min={filters.from}
          onChange={(e) => onChange({ to: e.target.value || undefined })}
        />
      </div>
      {active ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            onChange(Object.fromEntries(FILTERS.filter((key) => key !== 'archived').map((key) => [key, undefined])))
          }
        >
          <XIcon data-icon="inline-start" />
          Clear filters
        </Button>
      ) : null}
    </div>
  );
}
