'use client';

/**
 * Tool — adapted from `shadcn Ai components.txt` / AI SDK elements pattern.
 * Uses local stream states (no `ai` package) so we only depend on registry UI patterns.
 */

import {
  CheckCircleIcon,
  ChevronDownIcon,
  CircleIcon,
  ClockIcon,
  WrenchIcon,
  XCircleIcon,
} from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';

/** Subset of AI SDK tool states — enough for live run display. */
export type ToolStreamState = 'input-streaming' | 'input-available' | 'output-available' | 'output-error';

const getStatusBadge = (status: ToolStreamState) => {
  const labels: Record<ToolStreamState, string> = {
    'input-streaming': 'Pending',
    'input-available': 'Running',
    'output-available': 'Completed',
    'output-error': 'Error',
  };

  const icons: Record<ToolStreamState, ReactNode> = {
    'input-streaming': <CircleIcon className="size-4" />,
    'input-available': <ClockIcon className="size-4 animate-pulse" />,
    'output-available': <CheckCircleIcon className="size-4 text-green-600" />,
    'output-error': <XCircleIcon className="size-4 text-red-600" />,
  };

  return (
    <Badge className="gap-1.5 rounded-full text-xs" variant="secondary">
      {icons[status]}
      {labels[status]}
    </Badge>
  );
};

export type ToolProps = ComponentProps<typeof Collapsible>;

export const Tool = ({ className, ...props }: ToolProps) => (
  <Collapsible
    className={cn('not-prose w-full rounded-lg border border-border bg-card text-card-foreground', className)}
    {...props}
  />
);

export type ToolHeaderProps = ComponentProps<typeof CollapsibleTrigger> & {
  title?: string;
  state: ToolStreamState;
};

export const ToolHeader = ({ className, title, state, ...props }: ToolHeaderProps) => (
  <CollapsibleTrigger
    className={cn(
      'group flex w-full items-center justify-between gap-4 p-3 text-left text-foreground hover:bg-muted/60',
      className
    )}
    {...props}
  >
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <WrenchIcon className="size-4 shrink-0 text-primary" />
      <span className="min-w-0 flex-1 truncate font-medium text-foreground text-sm">{title ?? 'Tool'}</span>
      <span className="shrink-0">{getStatusBadge(state)}</span>
    </div>
    <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform data-[state=open]:rotate-180" />
  </CollapsibleTrigger>
);

export type ToolContentProps = ComponentProps<typeof CollapsibleContent>;

export const ToolContent = ({ className, ...props }: ToolContentProps) => (
  <CollapsibleContent
    className={cn(
      'text-foreground outline-none',
      'data-[state=closed]:fade-out-0 data-[state=closed]:slide-out-to-top-2 data-[state=open]:slide-in-from-top-2',
      'data-[state=closed]:animate-out data-[state=open]:animate-in',
      className
    )}
    {...props}
  />
);
