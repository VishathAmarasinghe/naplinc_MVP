'use client';

import type { WorkspaceSummary } from './workspaceProfile.types';
import { PencilIcon, Trash2Icon } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export interface WorkspaceCardProps {
  workspace: WorkspaceSummary;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

export function WorkspaceCard({ workspace, canDelete, onEdit, onDelete }: WorkspaceCardProps) {
  return (
    <Card className="gap-0 py-0 h-full rounded-xl hover:shadow-sm">
      <div className="p-5 last:pb-5">
        <div className="flex gap-4 items-start">
          <Avatar className="after:rounded-lg w-14 h-14 rounded-xl shrink-0">
            <AvatarImage src={workspace.imageUrl ?? undefined} alt="" className="rounded-lg" />
            <AvatarFallback className="rounded-lg">
              {workspace.name.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h6 className="text-sm truncate font-semibold" title={workspace.name}>
                  {workspace.name}
                </h6>
                <span
                  className="text-xs text-muted-foreground block mt-0.5 font-mono break-all"
                  title={workspace.id}
                >
                  Workspace Id: {workspace.id}
                </span>
              </div>
              <div className="flex gap-0.5">
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Edit ${workspace.name}`}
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
                          aria-label={`Delete ${workspace.name}`}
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
            <p className="text-sm text-muted-foreground mt-3">
              Owner: {workspace.ownerDisplayName}
            </p>
            <p className="text-sm text-muted-foreground">
              Members: {workspace.memberCount} · Created {workspace.createdAtLabel}
            </p>
          </div>
        </div>
      </div>
    </Card>
  );
}
