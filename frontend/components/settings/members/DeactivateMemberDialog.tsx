'use client';

import type { Member } from './members.types';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface DeactivateMemberDialogProps {
  open: boolean;
  member: Member | null;
  onClose: () => void;
  onConfirm: () => void;
  confirmLoading?: boolean;
}

export function DeactivateMemberDialog({
  open,
  member,
  onClose,
  onConfirm,
  confirmLoading = false,
}: DeactivateMemberDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent
        className="max-h-[90svh] overflow-y-auto sm:max-w-md"
        aria-labelledby="deactivate-member-title"
      >
        <DialogHeader>
          <DialogTitle id="deactivate-member-title">Deactivate Member</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground mb-2">
            This member will lose access to the workspace. You can send a new invite later if
            needed.
          </p>
          {member ? (
            <p className="text-sm font-medium">
              {member.name} · {member.email}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={confirmLoading}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={confirmLoading}>
            Deactivate
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
