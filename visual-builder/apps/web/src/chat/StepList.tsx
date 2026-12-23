import { CheckIcon } from 'lucide-react';
import { Shimmer } from '@/components/ai-elements/shimmer';
import type { Step } from './runReducer.ts';

/** One step of the run as a short line in the chat: shimmering while it runs, a quiet check once it is done. */
export function StepLine({ step }: { step: Step }) {
  return (
    <li className="flex flex-col gap-0.5 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        {step.done ? <CheckIcon className="size-3.5" aria-hidden /> : <span className="size-3.5 shrink-0" aria-hidden />}
        {step.done ? <span>{step.label}</span> : <Shimmer as="span" duration={1.5}>{step.label}</Shimmer>}
      </span>
      {step.notes.map((n, j) => <span key={j} className="pl-5 italic">{n}</span>)}
    </li>
  );
}

/** A run of steps (and the notes before them) between two other parts of the answer. */
export function StepList({ steps, notes = [] }: { steps: Step[]; notes?: string[] }) {
  if (!steps.length && !notes.length) return null;
  return (
    <ol data-testid="step-list" aria-label="Steps" className="flex flex-col gap-1">
      {notes.map((n, i) => <li key={`n${i}`} className="text-xs text-muted-foreground italic">{n}</li>)}
      {steps.map((s, i) => <StepLine key={i} step={s} />)}
    </ol>
  );
}
