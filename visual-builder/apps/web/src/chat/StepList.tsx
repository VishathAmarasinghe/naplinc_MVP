import { Check, Loader2 } from 'lucide-react';
import type { AssistantTurn } from './runReducer.ts';

/** The agent's steps for one answer: a spinner while a step runs, a check when it is done; notes in muted text. */
export function StepList({ turn }: { turn: AssistantTurn }) {
  if (!turn.steps.length && !turn.notes.length) return null;
  return (
    <ol data-testid="step-list" aria-label="Steps" className="flex flex-col gap-1 rounded-md border bg-muted/40 px-3 py-2 text-xs">
      {turn.notes.map((n, i) => <li key={`n${i}`} className="text-muted-foreground italic">{n}</li>)}
      {turn.steps.map((s, i) => (
        <li key={i} className="flex flex-col gap-0.5">
          <span className="flex items-center gap-1.5">
            {s.done ? <Check className="size-3.5 text-muted-foreground" aria-hidden /> : <Loader2 className="size-3.5 animate-spin" aria-hidden />}
            <span className={s.done ? 'text-muted-foreground' : ''}>{s.label}</span>
          </span>
          {s.notes.map((n, j) => <span key={j} className="pl-5 text-muted-foreground italic">{n}</span>)}
        </li>
      ))}
    </ol>
  );
}
