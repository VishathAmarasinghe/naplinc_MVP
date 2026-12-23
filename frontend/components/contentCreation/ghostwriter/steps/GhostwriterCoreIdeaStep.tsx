'use client';

import * as React from 'react';
import { GHOSTWRITER_CORE_IDEA_HINT, GHOSTWRITER_CORE_IDEA_PROMPT } from '../ghostwriterConstants';

export type GhostwriterCoreIdeaStepProps = {
  value: string;
  onChange: (value: string) => void;
};

export function GhostwriterCoreIdeaStep({ value, onChange }: GhostwriterCoreIdeaStepProps) {
  const showHint = !value.trim();

  return (
    <div>
      <h2 className="text-xl tracking-tight font-medium mb-2">{GHOSTWRITER_CORE_IDEA_PROMPT}</h2>
      <p className="text-sm text-muted-foreground mb-6 leading-relaxed max-w-130">
        {GHOSTWRITER_CORE_IDEA_HINT}
      </p>

      <div className="relative rounded-xl border border-primary/12 bg-primary/5 min-h-50">
        {showHint ? (
          <p className="text-sm text-muted-foreground absolute top-5 left-5 right-5 pointer-events-none leading-relaxed">
            e.g. How our team learned to ship faster by cutting scope…
          </p>
        ) : null}
        <textarea
          className="block w-full min-h-50 p-5 border-0 outline-none resize-y bg-transparent text-foreground text-base leading-relaxed relative z-1"
          value={value}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => onChange(e.target.value)}
          aria-label="Core idea"
        />
      </div>
    </div>
  );
}
