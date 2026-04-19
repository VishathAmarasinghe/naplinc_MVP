'use client';

import {
  Chip,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import type { AssignableMemberRole, Member, MemberState } from './members.types';
import { MemberActionsMenu } from './MemberActionsMenu';

function stateChipColor(state: MemberState): 'success' | 'info' | 'warning' | 'default' {
  switch (state) {
    case 'active':
      return 'success';
    case 'invited':
      return 'info';
    case 'declined':
      return 'warning';
    case 'inactive':
    default:
      return 'default';
  }
}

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
  const theme = useTheme();

  if (members.length === 0) {
    return (
      <Paper variant="outlined" sx={{ p: 3, borderRadius: 2, bgcolor: 'action.hover' }}>
        <Typography variant="body2" color="text.secondary">
          No members yet. Send an invite to add people to this workspace.
        </Typography>
      </Paper>
    );
  }

  return (
    <TableContainer
      component={Paper}
      variant="elevation"
      sx={{ borderRadius: 1, borderColor: 'divider', boxShadow: 'none' }}
    >
      <Table size="small" sx={{ minWidth: 720 }}>
        <TableHead sx={{ bgcolor: theme.palette.mode === 'light' ? 'grey.100' : 'action.hover' }}>
          <TableRow>
            <TableCell sx={{ fontWeight: 700 }}>Name</TableCell>
            <TableCell sx={{ fontWeight: 700 }}>Email</TableCell>
            <TableCell sx={{ fontWeight: 700 }}>Joined</TableCell>
            <TableCell sx={{ fontWeight: 700 }}>Role</TableCell>
            <TableCell sx={{ fontWeight: 700 }}>State</TableCell>
            <TableCell align="right" sx={{ fontWeight: 700, width: 120 }}>
              Actions
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {members.map((member) => (
            <TableRow key={member.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
              <TableCell>
                <Typography variant="body2" fontWeight={600}>
                  {member.name}
                </Typography>
              </TableCell>
              <TableCell>
                <Typography variant="body2" color="text.secondary">
                  {member.email}
                </Typography>
              </TableCell>
              <TableCell>
                <Typography variant="body2" color={member.joinedAtLabel === '—' ? 'text.disabled' : 'text.primary'}>
                  {member.joinedAtLabel}
                </Typography>
              </TableCell>
              <TableCell>
                <Typography variant="body2">{member.role}</Typography>
              </TableCell>
              <TableCell>
                <Chip label={formatStateLabel(member.state)} color={stateChipColor(member.state)} size="small" variant={member.state === 'inactive' ? 'outlined' : 'filled'} />
              </TableCell>
              <TableCell align="right">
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
    </TableContainer>
  );
}
