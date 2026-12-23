'use client';

import { Loader } from '@/components/ai/loader';
import { Shimmer } from '@/components/ai/shimmer';
import { cn } from '@/lib/utils';

export function ConversationGeneratingView() {
  return (
    <div className={cn('flex-1 flex items-center justify-center p-8 bg-background/50')}>
      <div className="flex flex-col gap-4 items-center max-w-90 text-center">
        <Loader size={40} />
        <Shimmer className="text-base font-semibold">Writing your LinkedIn draft…</Shimmer>
        <p className="m-0 text-center text-sm text-muted-foreground leading-relaxed">
          Turning your conversation into a polished post with hook, structure, and a clear takeaway.
        </p>
      </div>
    </div>
  );
}
