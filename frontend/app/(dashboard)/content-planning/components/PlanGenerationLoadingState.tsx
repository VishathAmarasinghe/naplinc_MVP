'use client';
import { CircleCheckIcon, RefreshCwIcon } from 'lucide-react';
import { Spinner } from '@/components/ui/spinner';
import { cn } from '@/lib/utils';

interface PlanGenerationLoadingStateProps {
  activeStepIndex: number;
}

const LOADING_STEPS = [
  'Understanding your topic',
  'Structuring content ideas',
  'Generating post titles',
];

export function PlanGenerationLoadingState({ activeStepIndex }: PlanGenerationLoadingStateProps) {
  return (
    <div className="flex flex-col gap-5 py-2">
      <div className="flex flex-col gap-1">
        <h6 className="text-lg tracking-tight font-medium">Creating your content plan...</h6>
        <p className="text-sm text-muted-foreground">
          This usually takes a few seconds. Please keep this window open.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        {LOADING_STEPS.map((label, index) => {
          const isDone = index < activeStepIndex;
          const isActive = index === activeStepIndex;

          return (
            <div className="flex gap-2.5 items-center" key={label}>
              {isDone ? (
                <CircleCheckIcon className="size-4 text-success" />
              ) : isActive ? (
                <Spinner className="size-4.5" />
              ) : (
                <RefreshCwIcon className="size-4" />
              )}
              <p
                className={cn(
                  'text-sm',
                  isDone || isActive ? 'text-foreground' : 'text-muted-foreground',
                )}
              >
                {label}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
