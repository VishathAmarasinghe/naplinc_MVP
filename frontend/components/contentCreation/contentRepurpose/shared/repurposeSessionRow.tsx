'use client';

import * as React from 'react';
import type { ContentRepurposeSessionOverviewItem } from '@/services/contentRepurposeApi';
import { Loader } from '@/components/ai';
import { CircleCheckIcon, Trash2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export function stepLabel(step: string | null): string {
  if (!step) return 'Starting…';
  const labels: Record<string, string> = {
    processing: 'Processing',
    chunking: 'Chunking',
    themes: 'Themes',
    insights: 'Insights',
    knowledge: 'Knowledge',
  };
  return labels[step] ?? step;
}

export function sessionDisplayLine(
  session: ContentRepurposeSessionOverviewItem,
  sourceType: 'documents' | 'web' | 'notes',
): string {
  const primary = session.previewLabel ?? session.label;
  if ((sourceType === 'web' || sourceType === 'notes') && session.fileCount > 1) {
    return `${primary} · +${session.fileCount - 1} more`;
  }
  return primary;
}

export function sessionStatusText(session: ContentRepurposeSessionOverviewItem): string {
  if (session.status === 'ANALYZING') {
    return stepLabel(session.analysisStep);
  }
  if (session.status === 'READY') {
    return 'Analysis complete';
  }
  return session.status;
}

function formatSessionDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

function handleRowKeyDown(e: React.KeyboardEvent, onOpen: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    onOpen();
  }
}

function SessionStatusIcon({ session }: { session: ContentRepurposeSessionOverviewItem }) {
  if (session.status === 'ANALYZING') {
    return <Loader size={16} className="animate-spin text-primary" />;
  }
  if (session.status === 'READY') {
    return <CircleCheckIcon className="size-5 text-primary" aria-hidden />;
  }
  return null;
}

export type RepurposeSessionRowProps = {
  session: ContentRepurposeSessionOverviewItem;
  sourceType: 'documents' | 'web' | 'notes';
  onOpen: () => void;
  bordered?: boolean;
  showDate?: boolean;
  /** Hover tooltip on the row (off in history drawer). */
  showTooltip?: boolean;
  /** Show delete control on row hover (history drawer). */
  showDeleteOnHover?: boolean;
  onDelete?: () => void;
  deleteDisabled?: boolean;
};

export function RepurposeSessionRow({
  session,
  sourceType,
  onOpen,
  bordered,
  showDate,
  showTooltip = true,
  showDeleteOnHover = false,
  onDelete,
  deleteDisabled = false,
}: RepurposeSessionRowProps) {
  const isRunning = session.status === 'ANALYZING';
  const actionLabel = isRunning ? 'View live pipeline' : 'Open intelligence';
  const dateLabel = showDate ? formatSessionDate(session.updatedAt) : null;
  const displayLine = sessionDisplayLine(session, sourceType);
  const statusLine = sessionStatusText(session);

  const rowBody = (
    <div className="group/row relative flex w-full min-w-0 items-center">
      <div
        className={cn(
          'flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg border text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
          bordered
            ? 'bg-card px-3 py-3.5 hover:border-primary'
            : 'border-transparent px-2.5 py-2.5',
          showDeleteOnHover && 'pr-10',
        )}
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => handleRowKeyDown(e, onOpen)}
        aria-label={
          showTooltip
            ? `${displayLine}. ${statusLine}. ${actionLabel}`
            : `${displayLine}. ${statusLine}`
        }
      >
        <div className="shrink-0 flex items-center justify-center w-5.5">
          <SessionStatusIcon session={session} />
        </div>

        <div className="flex-1 min-w-0">
          <p
            className="text-sm truncate font-medium"
            title={session.previewUrl ?? session.previewLabel ?? session.label}
          >
            {displayLine}
          </p>
          <span className="text-xs text-muted-foreground leading-tight">
            {statusLine}
            {dateLabel ? ` · ${dateLabel}` : ''}
          </span>
        </div>
      </div>

      {showDeleteOnHover && onDelete ? (
        <Button
          variant="ghost"
          size="icon-sm"
          className="absolute top-1/2 right-1.5 -translate-y-1/2 opacity-0 group-focus-within/row:opacity-100 group-hover/row:opacity-100 active:not-aria-[haspopup]:-translate-y-1/2 pointer-coarse:opacity-100"
          aria-label={`Delete ${displayLine}`}
          disabled={deleteDisabled}
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
        >
          <Trash2Icon />
        </Button>
      ) : null}
    </div>
  );

  if (!showTooltip) {
    return <div className="block w-full min-w-0">{rowBody}</div>;
  }

  return (
    <Tooltip disabled={!actionLabel}>
      <TooltipTrigger render={<span className="block w-full min-w-0">{rowBody}</span>} />
      <TooltipContent>{actionLabel}</TooltipContent>
    </Tooltip>
  );
}
