'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export type TemplateGradientTextareaProps = {
  sectionTitle: string;
  value: string;
  onChange: (value: string) => void;
  prompt: string;
  example?: string;
  ariaLabel: string;
  minHeight?: number;
  error?: boolean;
  helperText?: string;
};

export function TemplateGradientTextarea({
  sectionTitle,
  value,
  onChange,
  prompt,
  example,
  ariaLabel,
  minHeight = 200,
  error,
  helperText,
}: TemplateGradientTextareaProps) {
  const showHint = !value.trim();

  return (
    <div className="flex flex-col rounded-xl border bg-card p-4 text-card-foreground shadow-none sm:p-5 @min-[100rem]/page:row-span-2">
      <p className="text-xs mb-3 font-semibold uppercase text-left">{sectionTitle}</p>

      <div
        className={cn(
          'grid flex-1 rounded-lg border bg-primary/5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50',
          error ? 'border-destructive' : 'border-primary/10',
        )}
        style={{ minHeight }}
      >
        {showHint ? (
          <div className="col-start-1 row-start-1 px-4.5 py-4 pointer-events-none">
            <p className="text-muted-foreground text-base text-left">{prompt}</p>
            {example ? (
              <p className="mt-5 text-muted-foreground/75 text-sm text-left whitespace-pre-line">
                <span className="font-medium text-muted-foreground">Example:</span>
                {'\n'}
                {example}
              </p>
            ) : null}
          </div>
        ) : null}

        <textarea
          className="z-1 col-start-1 row-start-1 block size-full p-4.5 border-0 outline-none resize-y bg-transparent text-foreground text-base leading-relaxed"
          style={{ minHeight }}
          aria-invalid={error}
          value={value}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => onChange(e.target.value)}
          aria-label={ariaLabel}
          placeholder={showHint ? undefined : prompt}
        />
      </div>
      {helperText ? (
        <span
          className={cn(
            'text-xs mt-2 block text-left',
            error ? 'text-destructive' : 'text-muted-foreground',
          )}
        >
          {helperText}
        </span>
      ) : null}
    </div>
  );
}
