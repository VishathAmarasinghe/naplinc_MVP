'use client';

import * as React from 'react';
import { Loader } from '@/components/ai/loader';
import { Shimmer } from '@/components/ai/shimmer';
import { GHOSTWRITER_GENERATION_STAGES } from '../ghostwriterConstants';
import { cn } from '@/lib/utils';

export type GhostwriterGeneratingStepProps = {
  active?: boolean;
};

export function GhostwriterGeneratingStep({ active = true }: GhostwriterGeneratingStepProps) {
  const [stageIndex, setStageIndex] = React.useState(0);

  React.useEffect(() => {
    if (!active) return;
    const interval = window.setInterval(() => {
      setStageIndex((i) => (i + 1) % GHOSTWRITER_GENERATION_STAGES.length);
    }, 1400);
    return () => window.clearInterval(interval);
  }, [active]);

  const stage = GHOSTWRITER_GENERATION_STAGES[stageIndex];

  return (
    <div className="flex flex-col items-center justify-center text-center py-12 sm:py-20 px-4">
      <Loader size={40} />
      <h5 className="text-xl tracking-tight mt-6 mb-2 font-medium">Writing your post</h5>
      <div className="mt-1">
        <Shimmer as="span" className="text-base font-medium">
          {stage}
        </Shimmer>
      </div>
      <div className="flex flex-col gap-1.5 mt-8 w-full max-w-80">
        {GHOSTWRITER_GENERATION_STAGES.map((label, i) => (
          <div
            className={cn(
              'flex items-center gap-3',
              i <= stageIndex ? 'opacity-100' : 'opacity-35',
            )}
            key={label}
          >
            <div
              className={cn(
                'w-2 h-2 rounded-full',
                i <= stageIndex ? 'bg-primary' : 'bg-foreground/20',
              )}
            />
            <p className="text-sm text-muted-foreground">{label.replace('…', '')}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
