'use client';

import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import { Box, Button, FormControl, InputLabel, MenuItem, Select, Stack, TextField, Typography } from '@mui/material';
import type { AssignableMemberRole, WorkspaceOption } from './members.types';
import { ASSIGNABLE_ROLES } from './membersConstants';

export interface InviteMembersSectionProps {
  workspaces: WorkspaceOption[];
  email: string;
  role: AssignableMemberRole;
  workspaceId: string;
  onEmailChange: (value: string) => void;
  onRoleChange: (role: AssignableMemberRole) => void;
  onWorkspaceChange: (workspaceId: string) => void;
  onSendInvite: () => void;
  /** When true, disables inputs and the send button while the invite request is in flight. */
  isSubmitting?: boolean;
}

export function InviteMembersSection({
  workspaces,
  email,
  role,
  workspaceId,
  onEmailChange,
  onRoleChange,
  onWorkspaceChange,
  onSendInvite,
  isSubmitting = false,
}: InviteMembersSectionProps) {
  return (
    <Box
      sx={{
        // p: 2.5,
        mb: 3,
        borderRadius: 2,
        // border: (theme) => `1px solid ${theme.palette.divider}`,
        bgcolor: 'background.paper',
      }}
    >
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 0.5 }}>
        Invite Workspace Members
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
        Send an email invitation with a role. Invited people have 14 days to accept the invitation.
      </Typography>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ xs: 'stretch', md: 'center' }}>
        <TextField
          label="Email Address"
          placeholder="name@company.com"
          value={email}
          size="small"
          onChange={(e) => onEmailChange(e.target.value)}
          fullWidth
          disabled={isSubmitting}
          sx={{ flex: 1.4 }}
        />
        <FormControl fullWidth sx={{ flex: 1 }} disabled={isSubmitting}>
          <InputLabel id="invite-role-label">Role</InputLabel>
          <Select
            labelId="invite-role-label"
            label="Role"
            value={role}
            size="small"
            onChange={(e) => onRoleChange(e.target.value as AssignableMemberRole)}
          >
            {ASSIGNABLE_ROLES.map((r) => (
              <MenuItem key={r} value={r}>
                {r}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl fullWidth sx={{ flex: 1.2 }} disabled={isSubmitting}>
          <InputLabel id="invite-workspace-label">Workspace</InputLabel>
          <Select
            labelId="invite-workspace-label"
            label="Workspace"
            size="small"
            value={workspaceId}
            onChange={(e) => onWorkspaceChange(e.target.value)}
          >
            {workspaces.map((ws) => (
              <MenuItem key={ws.id} value={ws.id}>
                {ws.name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <Button
          variant="contained"
          startIcon={<SendOutlinedIcon />}
          onClick={onSendInvite}
          disabled={isSubmitting || workspaces.length === 0}
        >
          Send Invite
        </Button>
      </Stack>
    </Box>
  );
}
