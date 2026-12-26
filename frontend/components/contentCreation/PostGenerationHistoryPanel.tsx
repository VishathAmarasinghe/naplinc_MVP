'use client';

import * as React from 'react';
import type { PostGenerationRunListItemDTO } from '@/services/postGenerationTypes';
import { postGenerationService } from '@/services/postGenerationService';
import { emitToast } from '@/utils/toastEvents';
import { APIService } from '@/services/api';
import { OpenRunAsPost } from '@/components/posts/OpenRunAsPost';
import { formatGenerationHistoryStamp } from './postGenerationHistoryUtils';
import { ChevronRightIcon, HistoryIcon } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export type PostGenerationHistoryPanelProps = {
  workspaceId: string;
  /** Bump to refetch runs from the API. */
  refreshToken: number;
};

export function PostGenerationHistoryPanel({
  workspaceId,
  refreshToken,
}: PostGenerationHistoryPanelProps) {
  const [openingId, setOpeningId] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [runs, setRuns] = React.useState<PostGenerationRunListItemDTO[]>([]);

  React.useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const { runs: next } = await postGenerationService.listRuns(workspaceId, { limit: 30 });
        if (!cancelled) setRuns(next);
      } catch (e: unknown) {
        if (!cancelled) emitToast(APIService.getErrorMessage(e), 'error');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, refreshToken]);

  if (openingId) {
    return (
      <div className="flex rounded-xl border bg-card text-card-foreground">
        <OpenRunAsPost workspaceId={workspaceId} runId={openingId} />
      </div>
    );
  }

  return (
    <div className="border text-card-foreground flex flex-col overflow-hidden rounded-xl bg-card">
      <div className="px-4 py-3 flex items-center justify-start gap-2 border-b">
        <HistoryIcon className="size-4.5 opacity-55" />
        <h6 className="font-medium text-xs text-left">Generation history</h6>
      </div>

      <div className="flex-1 min-h-0 overflow-auto">
        {loading ? (
          <div className="p-4 flex flex-col gap-3.5">
            <Skeleton className="h-14.5 rounded-lg" />
            <Skeleton className="h-14.5 rounded-lg" />
            <Skeleton className="h-14.5 rounded-lg" />
          </div>
        ) : runs.length === 0 ? (
          <p className="text-sm px-5 py-8 text-muted-foreground text-left leading-relaxed">
            No saved generations yet. Each time you generate a finished post it appears here.
          </p>
        ) : (
          <ul className="divide-y">
            {runs.map((item) => {
              const subtitle =
                item.status === 'FAILED' && item.errorPreview
                  ? item.errorPreview
                  : item.headline || item.snippet;
              const disabled =
                item.status === 'RUNNING' || item.status === 'PENDING' || !item.canOpenPreview;
              const statusLabel =
                item.status === 'FAILED'
                  ? 'Failed'
                  : item.status === 'RUNNING' || item.status === 'PENDING'
                    ? 'In progress'
                    : null;

              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className="flex w-full items-start gap-2 px-4 py-2.5 text-left outline-none hover:bg-muted focus-visible:bg-muted disabled:pointer-events-none disabled:opacity-70"
                    disabled={disabled}
                    onClick={() => setOpeningId(item.id)}
                  >
                    <StackedHistoryTitle
                      title={subtitle}
                      when={formatGenerationHistoryStamp(item.updatedAt)}
                      statusLabel={statusLabel}
                    />
                    <ChevronRightIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function StackedHistoryTitle({
  title,
  when,
  statusLabel,
}: {
  title: string;
  when: string;
  statusLabel: string | null;
}) {
  return (
    <div className="min-w-0 flex-1 text-left">
      <div className="flex items-baseline gap-2 flex-wrap mb-0.5 justify-start">
        <span className="text-muted-foreground text-xs tabular-nums text-left">{when}</span>
        {statusLabel ? (
          <span
            className={cn(
              'text-xs uppercase font-medium text-left',
              statusLabel === 'Failed' ? 'text-destructive' : 'text-warning',
            )}
          >
            {statusLabel}
          </span>
        ) : null}
      </div>
      <p
        className={cn(
          'text-sm font-medium line-clamp-3 overflow-hidden text-left',
          statusLabel === 'Failed' ? 'text-muted-foreground/95' : 'text-foreground',
        )}
      >
        {title}
      </p>
    </div>
  );
}
