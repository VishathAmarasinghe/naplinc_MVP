'use client';

import type { WorkspaceSummary } from './workspaceProfile.types';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface DeleteWorkspaceDialogProps {
  open: boolean;
  workspace: WorkspaceSummary | null;
  onClose: () => void;
  onConfirm: () => void;
  confirmLoading?: boolean;
}

export function DeleteWorkspaceDialog({
  open,
  workspace,
  onClose,
  onConfirm,
  confirmLoading = false,
}: DeleteWorkspaceDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent
        className="max-h-[90svh] overflow-y-auto sm:max-w-md"
        aria-labelledby="delete-workspace-title"
      >
        <DialogHeader>
          <DialogTitle id="delete-workspace-title">Delete Workspace</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground mb-2">
            This permanently removes the workspace from your account. Members lose access to this
            workspace.
          </p>
          {workspace ? (
            <p className="text-sm font-medium text-foreground">{workspace.name}</p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={confirmLoading}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={confirmLoading}>
            Delete Workspace
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
