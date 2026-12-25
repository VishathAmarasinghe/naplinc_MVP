'use client';

import { CircleCheckIcon, ChevronDownIcon, CircleXIcon, LoaderCircleIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { memo } from 'react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';

/**
 * AI Elements Subagent (ui.shadcn.com/docs/ai-elements/base/subagent): one run of a helper agent as a single line in the
 * chat (a status icon, what it did, how long or how much) that opens into its own trace: its task, its steps and its
 * result. Built like shadcn's Trace on Base UI's collapsible, without its card: it reads as part of the conversation.
 */
export type SubagentStatus = 'running' | 'done' | 'error';

export type SubagentProps = ComponentProps<typeof Collapsible>;

export const Subagent = memo(({ className, ...props }: SubagentProps) => (
  <Collapsible data-slot="subagent" className={cn('group/subagent not-prose w-full', className)} {...props} />
));

const STATUS_ICON: Record<SubagentStatus, ReactNode> = {
  running: <LoaderCircleIcon className="size-3.5 animate-spin text-muted-foreground" aria-hidden />,
  done: <CircleCheckIcon className="size-3.5 text-muted-foreground" aria-hidden />,
  error: <CircleXIcon className="size-3.5 text-destructive" aria-hidden />,
};

export type SubagentTriggerProps = ComponentProps<typeof CollapsibleTrigger> & {
  status: SubagentStatus;
  /** What the subagent does or did, e.g. "Draft 1 · Two citation bars". */
  title: ReactNode;
  /** After the title, quieter: a live status line while running, counts or duration when done. */
  description?: ReactNode;
};

export const SubagentTrigger = memo(({ className, status, title, description, children, ...props }: SubagentTriggerProps) => (
  <CollapsibleTrigger
    className={cn('group/sub-trigger flex w-full min-w-0 items-center gap-2 py-0.5 text-left text-xs text-muted-foreground transition-colors hover:text-foreground', className)}
    {...props}>
    {children ?? (
      <>
        <span className="shrink-0">{STATUS_ICON[status]}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-foreground/90">{title}</span>
          {description && <span className="block truncate">{description}</span>}
        </span>
        <ChevronDownIcon className="size-3.5 shrink-0 transition-transform group-data-[panel-open]/sub-trigger:rotate-180" aria-hidden />
      </>
    )}
  </CollapsibleTrigger>
));

export type SubagentContentProps = ComponentProps<typeof CollapsibleContent>;

/** The subagent's trace, indented under its line with a thin rule, as a nested part of the conversation. */
export const SubagentContent = memo(({ className, ...props }: SubagentContentProps) => (
  <CollapsibleContent
    className={cn('mt-1.5 ml-[7px] flex flex-col gap-2 border-l pl-3.5 outline-none data-[open]:animate-in data-[open]:fade-in-0', className)}
    {...props} />
));

export type SubagentTaskProps = ComponentProps<'p'>;

/** What the subagent was asked to do, at the top of its trace. */
export const SubagentTask = memo(({ className, ...props }: SubagentTaskProps) => (
  <p className={cn('text-xs text-foreground/80', className)} {...props} />
));

Subagent.displayName = 'Subagent';
SubagentTrigger.displayName = 'SubagentTrigger';
SubagentContent.displayName = 'SubagentContent';
SubagentTask.displayName = 'SubagentTask';
