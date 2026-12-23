'use client';

import * as React from 'react';
import {
  WEB_CONTENT_EXAMPLE_HINTS,
  WEB_CONTENT_MAX_URLS,
  WEB_CONTENT_URL_GUIDANCE,
  WEB_CONTENT_URL_PLACEHOLDER,
} from './webContentConstants';
import { Link2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type WebContentUrlInputSectionProps = {
  draft: string;
  onDraftChange: (value: string) => void;
  onAddUrl: () => void;
  fieldError: string | null;
  onClearError: () => void;
  disabled?: boolean;
  atUrlLimit?: boolean;
};

export function WebContentUrlInputSection({
  draft,
  onDraftChange,
  onAddUrl,
  fieldError,
  onClearError,
  disabled = false,
  atUrlLimit = false,
}: WebContentUrlInputSectionProps) {
  const inputDisabled = disabled || atUrlLimit;
  const showPlaceholder = !draft.trim();

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onAddUrl();
    }
  };

  return (
    <div className="rounded-xl border bg-card text-card-foreground p-4 sm:p-5 shadow-none">
      <p className="text-xs mb-3 font-semibold uppercase text-left">Page URL</p>

      <p className="text-muted-foreground mb-4 text-sm text-left px-0.5">
        {WEB_CONTENT_URL_GUIDANCE}
      </p>

      <div
        className={cn(
          'flex flex-col sm:flex-row gap-3 items-stretch sm:items-start',
          fieldError ? 'mb-1.5' : 'mb-4',
        )}
      >
        <div className="flex-1 min-w-0">
          <div
            className={cn(
              'relative flex min-h-13 items-center rounded-lg border bg-primary/5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50',
              fieldError ? 'border-destructive' : 'border-primary/10',
            )}
          >
            {showPlaceholder ? (
              <p className="truncate text-muted-foreground absolute left-4 right-4 pointer-events-none text-base text-left">
                {WEB_CONTENT_URL_PLACEHOLDER}
              </p>
            ) : null}
            <input
              className="relative z-1 block w-full min-h-13 px-4 py-3 border-0 outline-none bg-transparent text-foreground text-base"
              type="url"
              value={draft}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                onDraftChange(e.target.value);
                if (fieldError) onClearError();
              }}
              onKeyDown={handleKeyDown}
              disabled={inputDisabled}
              aria-label="Page URL"
              aria-invalid={Boolean(fieldError)}
              placeholder={showPlaceholder ? undefined : WEB_CONTENT_URL_PLACEHOLDER}
            />
          </div>
          {fieldError ? (
            <span className="text-xs text-destructive mt-1.5 block text-left">{fieldError}</span>
          ) : null}
        </div>

        <Button
          variant="outline"
          className="shrink-0 self-stretch sm:self-start whitespace-nowrap"
          onClick={onAddUrl}
          disabled={inputDisabled || !draft.trim()}
        >
          <Link2Icon data-icon="inline-start" />
          Add URL
        </Button>
      </div>

      <div>
        <span className="text-xs text-muted-foreground font-medium">Examples</span>
        <div className="flex flex-wrap gap-1.5 mt-1.5">
          {WEB_CONTENT_EXAMPLE_HINTS.map((hint) => (
            <button
              className={cn(
                'text-xs border-0 bg-primary/6 text-primary px-2 py-0.5 rounded-lg',
                inputDisabled ? 'cursor-default' : 'cursor-pointer hover:bg-primary/12',
                inputDisabled ? 'opacity-50' : 'opacity-100',
              )}
              key={hint}
              type="button"
              disabled={inputDisabled}
              onClick={() => {
                if (!inputDisabled) onDraftChange(hint);
              }}
            >
              {hint.replace(/^https:\/\//, '')}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted-foreground mt-2 block">
          Up to {WEB_CONTENT_MAX_URLS} URLs per analysis
        </span>
      </div>
    </div>
  );
}
