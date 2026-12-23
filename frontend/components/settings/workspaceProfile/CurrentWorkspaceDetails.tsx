'use client';

import type { WorkspaceSummary } from './workspaceProfile.types';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

function DetailBlock({
  label,
  value,
  monospace,
}: {
  label: string;
  value: string;
  monospace?: boolean;
}) {
  return (
    <div>
      <span className="text-xs text-muted-foreground block mb-1 font-medium">{label}</span>
      <p
        className={cn(
          'text-sm font-medium text-foreground wrap-break-word',
          monospace && 'font-mono text-sm',
        )}
      >
        {value}
      </p>
    </div>
  );
}

export interface CurrentWorkspaceDetailsProps {
  workspace: WorkspaceSummary;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

export function CurrentWorkspaceDetails({
  workspace,
  canDelete,
  onEdit,
  onDelete,
}: CurrentWorkspaceDetailsProps) {
  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h6 className="text-base font-semibold text-foreground">Current Workspace</h6>
        <div className="flex gap-1">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Edit current workspace"
                  onClick={onEdit}
                >
                  <PencilIcon />
                </Button>
              }
            />
            <TooltipContent>Edit workspace</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={
                <span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="text-destructive"
                    aria-label="Delete current workspace"
                    onClick={onDelete}
                    disabled={!canDelete}
                  >
                    <Trash2Icon />
                  </Button>
                </span>
              }
            />
            <TooltipContent>
              {canDelete ? 'Delete workspace' : 'You need at least one workspace'}
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      <div className="flex flex-col @xl/section:flex-row gap-6 items-start">
        <Avatar className="after:rounded-lg size-20 @xl/section:size-28 rounded-xl shrink-0">
          <AvatarImage src={workspace.imageUrl ?? undefined} alt="" className="rounded-lg" />
          <AvatarFallback className="rounded-lg">
            {workspace.name.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="grid w-full min-w-0 flex-1 grid-cols-1 gap-5 @md/section:grid-cols-2 @3xl/section:grid-cols-3 @7xl/section:grid-cols-5">
          <DetailBlock label="Workspace Name" value={workspace.name} />
          <DetailBlock label="Workspace Id" value={workspace.id} monospace />
          <DetailBlock label="Owner" value={workspace.ownerDisplayName} />
          <DetailBlock label="Members" value={`${workspace.memberCount} Members`} />
          <DetailBlock label="Created" value={workspace.createdAtLabel} />
        </div>
      </div>
    </div>
  );
}
