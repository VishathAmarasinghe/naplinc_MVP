'use client';

import { CheckCircleIcon, ChevronDownIcon, ClockIcon, WrenchIcon, XCircleIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';

/**
 * AI Elements Tool (elements.ai-sdk.dev/components/tool): one tool call, folded, with its parameters and its result.
 * Adapted: our own states instead of the AI SDK's tool parts, and plain text blocks instead of Shiki code blocks.
 */
export type ToolState = 'running' | 'completed' | 'error';

const statusLabels: Record<ToolState, string> = { running: 'Running', completed: 'Completed', error: 'Refused' };
const statusIcons: Record<ToolState, ReactNode> = {
  running: <ClockIcon className="size-3.5 animate-pulse" aria-hidden />,
  completed: <CheckCircleIcon className="size-3.5 text-green-600" aria-hidden />,
  error: <XCircleIcon className="size-3.5 text-red-600" aria-hidden />,
};

export const getStatusBadge = (status: ToolState) => (
  <Badge className="gap-1 rounded-full text-xs" variant="secondary">{statusIcons[status]}{statusLabels[status]}</Badge>
);

export type ToolProps = Omit<ComponentProps<typeof Collapsible>, 'onOpenChange'>;

export const Tool = ({ className, defaultOpen = false, ...props }: ToolProps) => {
  const [open, setOpen] = useState(Boolean(defaultOpen));
  return <Collapsible className={cn('group not-prose w-full rounded-md border bg-background', className)} open={open} onOpenChange={(o) => setOpen(o)} {...props} />;
};

export type ToolHeaderProps = ComponentProps<typeof CollapsibleTrigger> & { title: string; state: ToolState };

export const ToolHeader = ({ className, title, state, ...props }: ToolHeaderProps) => (
  <CollapsibleTrigger className={cn('group/tool flex w-full items-center justify-between gap-2 px-2 py-1.5', className)} {...props}>
    <div className="flex min-w-0 items-center gap-2">
      <WrenchIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="truncate font-mono text-xs">{title}</span>
      {getStatusBadge(state)}
    </div>
    <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[panel-open]/tool:rotate-180" aria-hidden />
  </CollapsibleTrigger>
);

export type ToolContentProps = ComponentProps<typeof CollapsibleContent>;

export const ToolContent = ({ className, ...props }: ToolContentProps) => (
  <CollapsibleContent className={cn('space-y-3 border-t p-2 outline-none data-[open]:animate-in data-[open]:fade-in-0', className)} {...props} />
);

export type ToolInputProps = ComponentProps<'div'> & { input: Record<string, string> };

/** The parameters, one per line: name, then the (shortened) value. */
export const ToolInput = ({ className, input, ...props }: ToolInputProps) => {
  const entries = Object.entries(input);
  if (!entries.length) return null;
  return (
    <div className={cn('space-y-1 overflow-hidden', className)} {...props}>
      <h4 className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">Parameters</h4>
      <dl className="flex flex-col gap-1 rounded-md bg-muted/50 p-2 text-xs">
        {entries.map(([k, v]) => (
          <div key={k} className="flex flex-col">
            <dt className="font-mono text-[11px] text-muted-foreground">{k}</dt>
            <dd className="whitespace-pre-wrap break-words">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};

export type ToolOutputProps = ComponentProps<'div'> & { output: string | null; errorText?: string | null };

export const ToolOutput = ({ className, output, errorText, ...props }: ToolOutputProps) => {
  if (!(output || errorText)) return null;
  return (
    <div className={cn('space-y-1', className)} {...props}>
      <h4 className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">{errorText ? 'Refused' : 'Result'}</h4>
      <pre className={cn('overflow-x-auto rounded-md p-2 text-xs whitespace-pre-wrap break-words font-sans', errorText ? 'bg-destructive/10 text-destructive' : 'bg-muted/50 text-foreground')}>{errorText ?? output}</pre>
    </div>
  );
};
