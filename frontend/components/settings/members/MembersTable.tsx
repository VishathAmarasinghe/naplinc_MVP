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
  onDeactivateRequest: (member: Member) => void;
  onRoleChange: (memberId: string, role: AssignableMemberRole) => void;
}

export function MembersTable({ members, onDeactivateRequest, onRoleChange }: MembersTableProps) {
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
    <Table className="min-w-180">
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Email</TableHead>
          <TableHead>Joined</TableHead>
          <TableHead>Role</TableHead>
          <TableHead>State</TableHead>
          <TableHead className="w-28 text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {members.map((member) => (
          <TableRow key={member.id}>
            <TableCell className="font-medium">{member.name}</TableCell>
            <TableCell className="text-muted-foreground">{member.email}</TableCell>
            <TableCell>{member.joinedAtLabel}</TableCell>
            <TableCell>{member.role}</TableCell>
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
