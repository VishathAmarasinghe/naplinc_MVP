'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export type RepurposeDeleteSessionDialogProps = {
  open: boolean;
  sessionLabel: string | null;
  sourceType: 'documents' | 'web' | 'notes';
  onClose: () => void;
  onConfirm: () => void;
  confirmLoading?: boolean;
};

export function RepurposeDeleteSessionDialog({
  open,
  sessionLabel,
  sourceType,
  onClose,
  onConfirm,
  confirmLoading = false,
}: RepurposeDeleteSessionDialogProps) {
  const sourceNoun =
    sourceType === 'web'
      ? 'web analysis'
      : sourceType === 'notes'
        ? 'notes analysis'
        : 'document analysis';

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !confirmLoading) onClose();
      }}
    >
      <DialogContent
        className="max-h-[90svh] overflow-y-auto sm:max-w-md"
        aria-labelledby="repurpose-delete-session-title"
      >
        <DialogHeader>
          <DialogTitle id="repurpose-delete-session-title">Delete {sourceNoun}?</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground mb-2">
            This permanently removes the session, analysis, and chat history. This cannot be undone.
          </p>
          {sessionLabel ? (
            <p className="text-sm truncate font-medium text-foreground" title={sessionLabel}>
              {sessionLabel}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={confirmLoading}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={confirmLoading}>
            {confirmLoading ? 'Deleting…' : 'Delete'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
