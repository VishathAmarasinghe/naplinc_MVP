'use client';

import type { AssignableMemberRole, Member, MemberState } from './members.types';
import { MemberActionsMenu } from './MemberActionsMenu';
import { Badge } from '@/components/ui/badge';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const STATE_BADGE_CLASS: Record<MemberState, string> = {
  active: 'bg-success/10 text-success',
  invited: 'bg-info/10 text-info',
  declined: 'bg-warning/10 text-warning',
  inactive: '',
};

function formatStateLabel(state: MemberState): string {
  switch (state) {
    case 'active':
      return 'Active';
    case 'invited':
      return 'Invited';
    case 'declined':
      return 'Declined';
    case 'inactive':
      return 'Inactive';
    default:
      return state;
  }
}

export interface MembersTableProps {
  members: Member[];
  roles: AssignableMemberRole[];
  canManage: boolean;
  onDeactivateRequest: (member: Member) => void;
  onRoleChange: (memberId: string, role: AssignableMemberRole) => void;
}

export function MembersTable({
  members,
  roles,
  canManage,
  onDeactivateRequest,
  onRoleChange,
}: MembersTableProps) {
  if (members.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>No members yet</EmptyTitle>
          <EmptyDescription>Send an invite to add people to this workspace.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead className="hidden @3xl/section:table-cell">Email</TableHead>
          <TableHead className="hidden @4xl/section:table-cell">Joined</TableHead>
          <TableHead className="hidden @xl/section:table-cell">Role</TableHead>
          <TableHead>State</TableHead>
          <TableHead className="text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {members.map((member) => (
          <TableRow key={member.id}>
            <TableCell className="font-medium whitespace-normal">
              {member.name}
              {/* Columns that do not fit move under the name. */}
              <span className="block text-xs font-normal break-all text-muted-foreground @3xl/section:hidden">
                {member.email}
              </span>
              <span className="block text-xs font-normal text-muted-foreground @xl/section:hidden">
                {member.role}
              </span>
            </TableCell>
            <TableCell className="hidden text-muted-foreground @3xl/section:table-cell">
              {member.email}
            </TableCell>
            <TableCell className="hidden @4xl/section:table-cell">{member.joinedAtLabel}</TableCell>
            <TableCell className="hidden @xl/section:table-cell">{member.role}</TableCell>
            <TableCell>
              <Badge
                variant={member.state === 'inactive' ? 'outline' : 'secondary'}
                className={STATE_BADGE_CLASS[member.state]}
              >
                {formatStateLabel(member.state)}
              </Badge>
            </TableCell>
            <TableCell className="text-right">
              <MemberActionsMenu
                member={member}
                roles={roles}
                canManage={canManage}
                onDeactivate={() => onDeactivateRequest(member)}
                onRoleChange={(role) => onRoleChange(member.id, role)}
              />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
