'use client';

import * as React from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { OptionSelect } from '@/components/ui/option-select';
import type { WorkspaceStatus } from '@/services/statusesService';
import { postCount } from './StatusRow';

/** Asks before a status is deleted, and where its posts go. Mounted anew for each status. */
export function DeleteStatusDialog({
  status,
  others,
  busy,
  problem,
  onClose,
  onDelete,
}: {
  status: WorkspaceStatus;
  /** The other statuses of its group. */
  others: WorkspaceStatus[];
  busy: boolean;
  problem: string | null;
  onClose: () => void;
  onDelete: (moveTo?: string) => void;
}) {
  const [moveTo, setMoveTo] = React.useState(others[0]?.id ?? '');
  const id = React.useId();
  return (
    <AlertDialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {status.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            {status.posts
              ? `${postCount(status.posts)} ${status.posts === 1 ? 'is' : 'are'} in this status, archived ones included. Choose where ${status.posts === 1 ? 'it goes' : 'they go'}.`
              : 'No posts are in this status.'}
            {status.group === 'REVIEW' ? ' Its default approvers are deleted too.' : ''}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {status.posts ? (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id}>Move the posts to</Label>
            <OptionSelect
              id={id}
              className="w-full"
              options={others.map((other) => ({ value: other.id, label: other.name }))}
              value={moveTo}
              onValueChange={setMoveTo}
              disabled={busy}
            />
          </div>
        ) : null}
        {problem ? (
          <p role="alert" className="text-sm text-destructive">
            {problem}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={busy || (status.posts > 0 && !moveTo)}
            onClick={() => onDelete(status.posts ? moveTo : undefined)}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
