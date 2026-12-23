'use client';

import * as React from 'react';
import { Loader } from '@/components/ai/loader';
import { Shimmer } from '@/components/ai/shimmer';
import { SparklesIcon } from 'lucide-react';

export type GhostwriterAiPromptProps = {
  children: React.ReactNode;
  /** e.g. "Question 2 of 5" */
  meta?: string;
  loading?: boolean;
};

/** AI interviewer prompt — not a chat thread; single focused question block. */
export function GhostwriterAiPrompt({ children, meta, loading }: GhostwriterAiPromptProps) {
  return (
    <div className="w-full mb-6">
      <div className="flex items-center gap-2.5 mb-3">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-primary/10 text-primary shrink-0">
          {loading ? <Loader size={22} /> : <SparklesIcon className="size-5" />}
        </div>
        <div className="min-w-0">
          <span className="text-xs block font-medium uppercase text-muted-foreground">
            AI Ghostwriter
          </span>
          {meta ? <span className="text-xs text-muted-foreground block mt-0.5">{meta}</span> : null}
        </div>
      </div>
      {loading && typeof children === 'string' ? (
        <Shimmer as="p" className="text-lg font-semibold leading-snug tracking-tight sm:text-xl">
          {children}
        </Shimmer>
      ) : (
        <p className="tracking-tight font-medium text-foreground text-lg sm:text-xl">{children}</p>
      )}
    </div>
  );
}
