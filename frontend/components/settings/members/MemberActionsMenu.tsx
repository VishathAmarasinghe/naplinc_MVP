'use client';

import type { AssignableMemberRole, Member } from './members.types';
import { EllipsisIcon, LockIcon } from 'lucide-react';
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

export interface MemberActionsMenuProps {
  member: Member;
  /** Roles the person may give. */
  roles: AssignableMemberRole[];
  canManage: boolean;
  onDeactivate: () => void;
  onRoleChange: (role: AssignableMemberRole) => void;
}

export function MemberActionsMenu({
  member,
  roles,
  canManage,
  onDeactivate,
  onRoleChange,
}: MemberActionsMenuProps) {
  const manageable = canManage && (member.state === 'active' || member.state === 'invited');

  if (!manageable) {
    return <span className="pr-2 text-sm text-muted-foreground">—</span>;
  }

  if (member.role === 'Owner') {
    return (
      <span
        className="inline-flex pr-2 text-muted-foreground"
        role="img"
        aria-label="Owner, locked"
      >
        <LockIcon className="size-4" />
      </span>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${member.name}`} />}
      >
        <EllipsisIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Set role</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={member.role}
            onValueChange={(role) => onRoleChange(role as AssignableMemberRole)}
          >
            {roles.map((role) => (
              <DropdownMenuRadioItem key={role} value={role} closeOnClick>
                {role}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem variant="destructive" onClick={onDeactivate}>
            <span className="flex flex-col">
              Deactivate
              <span className="text-xs text-muted-foreground">
                Member loses access until reactivated.
              </span>
            </span>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
