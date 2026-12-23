'use client';

import * as React from 'react';
import {
  AlertCircle,
  CheckCircle2,
  GitBranch,
  Lightbulb,
  Sparkles,
  TextIcon,
  Wrench,
} from 'lucide-react';

import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
  ChainOfThoughtStep,
} from '@/components/ai/chain-of-thought';
import { Loader } from '@/components/ai/loader';
import { Shimmer } from '@/components/ai/shimmer';
import { Tool, ToolContent, ToolHeader, type ToolStreamState } from '@/components/ai/tool';
import { cn } from '@/lib/utils';

import type { TimelineRow } from '../planAgent2Timeline';

export type Agent2PanelPhase = 'running' | 'success' | 'error';

export type PlanAgent2StreamPanelProps = {
  phase: Agent2PanelPhase;
  rows: TimelineRow[];
  errorText?: string | null;
  topicHint?: string;
};

function toStepStatus(row: TimelineRow): 'complete' | 'active' | 'pending' {
  if (row.status === 'active') return 'active';
  if (row.status === 'done' || row.status === 'error') return 'complete';
  return 'pending';
}

function toToolStreamState(row: TimelineRow): ToolStreamState {
  if (row.status === 'active') return 'input-available';
  if (row.status === 'error') return 'output-error';
  return 'output-available';
}

function rowIconComponent(kind: TimelineRow['kind']) {
  switch (kind) {
    case 'tool':
      return Wrench;
    case 'route':
      return GitBranch;
    case 'reasoning':
      return Lightbulb;
    default:
      return TextIcon;
  }
}

export function PlanAgent2StreamPanel({
  phase,
  rows,
  errorText,
  topicHint,
}: PlanAgent2StreamPanelProps) {
  const scrollRef = React.useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [rows]);

  const headerSubtitle =
    phase === 'success'
      ? 'Review your posts on the next screen.'
      : phase === 'error'
        ? 'You can close this dialog and try again.'
        : topicHint
          ? `Planning around “${topicHint.slice(0, 72)}${topicHint.length > 72 ? '…' : ''}”`
          : 'Analyzing your brief and knowledge sources';

  return (
    <div className={'text-foreground'}>
      {/* Status strip — brand-forward */}
      <div
        className={cn(
          'relative overflow-hidden rounded-xl border border-primary/20 bg-linear-to-br from-primary/12 via-background to-background p-5 shadow-sm',
        )}
      >
        <div className="flex items-start gap-4">
          <div
            className={cn(
              'flex size-12 shrink-0 items-center justify-center rounded-xl',
              'bg-primary/15 text-primary ring-1 ring-primary/25',
            )}
            aria-hidden
          >
            {phase === 'running' ? <Loader size={28} /> : null}
            {phase === 'success' ? (
              <CheckCircle2 className="size-9 text-success transition-all duration-300 ease-out motion-safe:scale-100 motion-reduce:scale-100" />
            ) : null}
            {phase === 'error' ? <AlertCircle className="size-9 text-destructive" /> : null}
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-semibold tracking-tight text-foreground">
              {phase === 'success'
                ? 'Your series plan is ready'
                : phase === 'error'
                  ? 'Something went wrong'
                  : 'Building your series'}
            </p>
            <div className="text-muted-foreground text-sm">
              {phase === 'running' ? (
                <Shimmer duration={2} spread={2}>
                  {headerSubtitle}
                </Shimmer>
              ) : (
                headerSubtitle
              )}
            </div>
          </div>

          <Sparkles className="mt-1 size-7 shrink-0 text-primary/45" aria-hidden />
        </div>
      </div>

      {phase === 'error' && errorText ? (
        <div
          className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-destructive text-sm"
          role="alert"
        >
          {errorText}
        </div>
      ) : null}

      {/* Chain of Thought — primary layout per `shadcn Ai components.txt` */}
      <div className="mt-5">
        <ChainOfThought defaultOpen className="max-w-none">
          <ChainOfThoughtHeader>Live planning trace</ChainOfThoughtHeader>
          <ChainOfThoughtContent>
            <div ref={scrollRef} className="max-h-[min(440px,70vh)] overflow-y-auto pr-1">
              {rows.length === 0 ? (
                <p className="py-6 text-center text-muted-foreground text-sm">
                  Connecting to the planner…
                </p>
              ) : (
                <div className="space-y-4">
                  {rows.map((row) => {
                    if (row.kind === 'tool') {
                      return (
                        <Tool key={row.id} defaultOpen={false}>
                          <ToolHeader title={row.title} state={toToolStreamState(row)} />
                          <ToolContent>
                            <p className="border-border border-t px-3 py-2 text-muted-foreground text-xs leading-relaxed">
                              {row.subtitle ?? 'Executing…'}
                            </p>
                          </ToolContent>
                        </Tool>
                      );
                    }

                    const Icon = rowIconComponent(row.kind);
                    const stepStatus = toStepStatus(row);
                    const active = row.status === 'active';

                    return (
                      <ChainOfThoughtStep
                        key={row.id}
                        className={cn(
                          row.status === 'error' && 'border-destructive/30 bg-destructive/5',
                        )}
                        description={
                          row.subtitle ? (
                            <span
                              className={row.status === 'error' ? 'text-destructive' : undefined}
                            >
                              {row.subtitle}
                            </span>
                          ) : undefined
                        }
                        icon={Icon}
                        label={
                          active && row.kind !== 'reasoning' ? (
                            <Shimmer duration={1.8} spread={2}>
                              {row.title}
                            </Shimmer>
                          ) : (
                            <span
                              className={row.status === 'error' ? 'text-destructive' : undefined}
                            >
                              {row.title}
                            </span>
                          )
                        }
                        status={stepStatus}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </ChainOfThoughtContent>
        </ChainOfThought>
      </div>
    </div>
  );
}
