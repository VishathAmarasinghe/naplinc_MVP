'use client';

import * as React from 'react';
import type { ContentRepurposeSessionOverviewItem } from '@/services/contentRepurposeApi';
import { RepurposeDeleteSessionDialog } from './RepurposeDeleteSessionDialog';
import { RepurposeSessionRow, sessionDisplayLine } from './repurposeSessionRow';
import { HistoryIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from '@/components/ui/empty';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';

export type RepurposeSessionHistoryDrawerProps = {
  open: boolean;
  onClose: () => void;
  sourceType: 'documents' | 'web' | 'notes';
  sessions: ContentRepurposeSessionOverviewItem[];
  onOpenSession: (sessionId: string, status: string) => void;
  onDeleteSession: (sessionId: string) => Promise<void>;
  deletingSessionId?: string | null;
};

function drawerTitle(sourceType: 'documents' | 'web' | 'notes'): string {
  if (sourceType === 'web') return 'Previous web analyses';
  if (sourceType === 'notes') return 'Previous note analyses';
  return 'Previous document analyses';
}

export function RepurposeSessionHistoryDrawer({
  open,
  onClose,
  sourceType,
  sessions,
  onOpenSession,
  onDeleteSession,
  deletingSessionId = null,
}: RepurposeSessionHistoryDrawerProps) {
  const [pendingDelete, setPendingDelete] =
    React.useState<ContentRepurposeSessionOverviewItem | null>(null);
  const [confirmLoading, setConfirmLoading] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      setPendingDelete(null);
      setConfirmLoading(false);
    }
  }, [open]);

  const handleOpen = (session: ContentRepurposeSessionOverviewItem) => {
    onOpenSession(session.id, session.status);
    onClose();
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setConfirmLoading(true);
    try {
      await onDeleteSession(pendingDelete.id);
      setPendingDelete(null);
    } finally {
      setConfirmLoading(false);
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={(next) => !next && onClose()}>
        <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
          <SheetHeader className="border-b">
            <SheetTitle className="flex items-center gap-2 pr-8">
              <HistoryIcon className="size-4 shrink-0" aria-hidden />
              <span className="truncate">{drawerTitle(sourceType)}</span>
            </SheetTitle>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {sessions.length === 0 ? (
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <HistoryIcon />
                  </EmptyMedia>
                  <EmptyDescription>No previous analyses yet.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="flex flex-col gap-0.5">
                {sessions.map((session) => (
                  <RepurposeSessionRow
                    key={session.id}
                    session={session}
                    sourceType={sourceType}
                    showDate
                    showTooltip={false}
                    showDeleteOnHover
                    deleteDisabled={confirmLoading || deletingSessionId === session.id}
                    onOpen={() => handleOpen(session)}
                    onDelete={() => setPendingDelete(session)}
                  />
                ))}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <RepurposeDeleteSessionDialog
        open={pendingDelete != null}
        sessionLabel={pendingDelete ? sessionDisplayLine(pendingDelete, sourceType) : null}
        sourceType={sourceType}
        onClose={() => {
          if (!confirmLoading) setPendingDelete(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
        confirmLoading={confirmLoading}
      />
    </>
  );
}

/** Compact control to open the history drawer from the input phase. */
export type RepurposeHistoryTriggerProps = {
  count: number;
  onClick: () => void;
  disabled?: boolean;
};

export function RepurposeHistoryTrigger({
  count,
  onClick,
  disabled,
}: RepurposeHistoryTriggerProps) {
  if (count <= 0) return null;

  return (
    <Button
      variant="outline"
      className="h-auto min-w-14 shrink-0 flex-col gap-0.5 px-2 py-1.5 text-xs"
      onClick={onClick}
      disabled={disabled}
      aria-label={`Open history, ${count} previous ${count === 1 ? 'analysis' : 'analyses'}`}
    >
      <HistoryIcon className="text-muted-foreground" />
      <span className="font-normal text-muted-foreground">History</span>
      <span>{count}</span>
    </Button>
  );
}
