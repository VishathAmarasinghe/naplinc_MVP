'use client';

import { BoxesIcon, ChevronsUpDownIcon, PlusIcon } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { TeamOption } from './types';

function WorkspaceMark({ team }: { team: TeamOption }) {
  return (
    <Avatar size="sm" className="rounded-md after:rounded-md">
      <AvatarImage src={team.imageUrl ?? undefined} alt="" className="rounded-md" />
      <AvatarFallback className="rounded-md bg-primary text-primary-foreground [&_svg]:size-3.5">
        {team.icon ?? <BoxesIcon />}
      </AvatarFallback>
    </Avatar>
  );
}

export function WorkspaceSwitcher({
  team,
  teams,
  onTeamChange,
  onAddWorkspace,
}: {
  team: TeamOption;
  teams: TeamOption[];
  onTeamChange?: (teamId: string) => void;
  onAddWorkspace?: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" className="min-w-0 shrink px-1.5" />}>
        <WorkspaceMark team={team} />
        <span className="truncate">{team.name}</span>
        <Badge variant="secondary" className="hidden sm:inline-flex">
          {team.plan || 'Free'}
        </Badge>
        <ChevronsUpDownIcon className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={team.id} onValueChange={(id) => onTeamChange?.(id)}>
            {teams.map((option) => (
              <DropdownMenuRadioItem key={option.id} value={option.id} closeOnClick>
                <WorkspaceMark team={option} />
                <span className="truncate">{option.name}</span>
                <span className="ml-auto text-xs text-muted-foreground">{option.plan}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        {onAddWorkspace ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem onClick={onAddWorkspace}>
                <PlusIcon />
                Add workspace
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
