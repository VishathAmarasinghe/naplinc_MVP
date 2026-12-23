'use client';

import type { ConversationExtractedContext } from './types';
import { ChevronLeftIcon, ChevronRightIcon, SparklesIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';

export type ConversationContextPanelProps = {
  context: ConversationExtractedContext;
  readinessScore: number;
  collapsed: boolean;
  onToggleCollapsed: () => void;
};

function ContextField({
  label,
  value,
  emptyHint,
}: {
  label: string;
  value: string | null;
  emptyHint: string;
}) {
  const hasValue = Boolean(value?.trim());

  return (
    <div>
      <span className="text-xs font-medium uppercase text-muted-foreground block mb-1">
        {label}
      </span>
      <p
        className={cn(
          'text-sm leading-relaxed',
          hasValue ? 'text-foreground' : 'text-muted-foreground/70',
          hasValue ? 'not-italic' : 'italic',
        )}
      >
        {hasValue ? value : emptyHint}
      </p>
    </div>
  );
}

export function ConversationContextPanel({
  context,
  readinessScore,
  collapsed,
  onToggleCollapsed,
}: ConversationContextPanelProps) {
  const isMobile = useIsMobile();

  const panelBody = (
    <div className="flex flex-col gap-5 p-4">
      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="flex gap-1.5 items-center">
            <SparklesIcon className="size-4.5 text-primary" />
            <h6 className="text-sm font-medium">Live context</h6>
          </div>
          <span className="text-xs text-muted-foreground">{Math.round(readinessScore * 100)}%</span>
        </div>
        <Progress value={readinessScore * 100} />
      </div>

      <ContextField label="Topic" value={context.topic} emptyHint="Emerges as you talk…" />
      <ContextField label="Audience" value={context.audience} emptyHint="Who should care?" />
      <ContextField
        label="Main insight"
        value={context.mainInsight}
        emptyHint="Your core lesson…"
      />
      <ContextField label="Tone" value={context.tone} emptyHint="How it should sound…" />

      <div>
        <span className="text-xs font-medium uppercase text-muted-foreground block mb-1.5">
          Hook ideas
        </span>
        {context.hookIdeas.length ? (
          <div className="flex flex-col gap-1.5">
            {context.hookIdeas.map((hook) => (
              <div
                className="border text-card-foreground px-2.5 py-2 rounded-xl bg-primary/3 border-primary/12"
                key={hook}
              >
                <p className="text-sm">{hook}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground/70 italic">
            Strong openers will appear here…
          </p>
        )}
      </div>
    </div>
  );

  if (isMobile) {
    return (
      <div className="border-t bg-card/60">
        <div className="flex items-center justify-between px-4 py-2">
          <h6 className="text-sm font-medium">Live context</h6>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onToggleCollapsed}
            aria-label="Toggle context panel"
          >
            {collapsed ? <ChevronRightIcon /> : <ChevronLeftIcon />}
          </Button>
        </div>
        {!collapsed ? <div>{panelBody}</div> : null}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'border bg-card text-card-foreground shrink-0 flex flex-col rounded-none border-t-0 border-b-0 border-r-0 overflow-hidden',
        collapsed ? 'w-12' : 'w-75',
      )}
    >
      <div
        className={cn(
          'flex items-center p-1',
          collapsed ? 'justify-center' : 'justify-end border-b',
        )}
      >
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onToggleCollapsed}
          aria-label="Toggle context panel"
        >
          {collapsed ? <ChevronLeftIcon /> : <ChevronRightIcon />}
        </Button>
      </div>
      {!collapsed ? (
        <div className="flex-1 overflow-auto">{panelBody}</div>
      ) : (
        <div className="flex-1 text-center py-4 text-muted-foreground text-xs uppercase [writing-mode:vertical-rl]">
          Context
        </div>
      )}
    </div>
  );
}
