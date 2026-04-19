'use client';

import CheckIcon from '@mui/icons-material/Check';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import {
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Menu,
  MenuItem,
  Typography,
} from '@mui/material';
import { useState } from 'react';
import { ASSIGNABLE_ROLES } from './membersConstants';
import type { AssignableMemberRole, Member, MemberRole } from './members.types';

export interface MemberActionsMenuProps {
  member: Member;
  onDeactivate: () => void;
  onRoleChange: (role: AssignableMemberRole) => void;
}

function isAssignable(role: MemberRole): role is AssignableMemberRole {
  return role !== 'Owner';
}

export function MemberActionsMenu({ member, onDeactivate, onRoleChange }: MemberActionsMenuProps) {
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const open = Boolean(anchorEl);

  const manageable = member.state === 'active' || member.state === 'invited';

  const handleClose = () => setAnchorEl(null);

  if (!manageable) {
    return (
      <Typography variant="body2" color="text.disabled" sx={{ pr: 1 }}>
        —
      </Typography>
    );
  }

  if (member.role === 'Owner') {
    return (
      <Typography variant="caption" color="text.secondary" sx={{ pr: 1, fontWeight: 500 }}>
        <LockOutlinedIcon fontSize="small" />
      </Typography>
    );
  }

  return (
    <>
      <IconButton
        aria-label={`Actions for ${member.name}`}
        size="small"
        onClick={(e) => setAnchorEl(e.currentTarget)}
        disabled={!manageable}
      >
        <MoreHorizIcon fontSize="small" />
      </IconButton>
      <Menu anchorEl={anchorEl} open={open} onClose={handleClose} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <MenuItem
          onClick={() => {
            onDeactivate();
            handleClose();
          }}
        >
          <ListItemText primary="Deactivate" secondary="Member loses access until reactivated." />
        </MenuItem>
        <Divider />
        <ListSubheader disableSticky sx={{ typography: 'caption', fontWeight: 700, color: 'text.secondary' }}>
          Set Role
        </ListSubheader>
        {ASSIGNABLE_ROLES.map((role) => {
          const selected = isAssignable(member.role) && member.role === role;
          return (
            <MenuItem
              key={role}
              dense
              selected={selected}
              onClick={() => {
                onRoleChange(role);
                handleClose();
              }}
            >
              {selected ? (
                <ListItemIcon sx={{ minWidth: 32 }}>
                  <CheckIcon fontSize="small" />
                </ListItemIcon>
              ) : (
                <ListItemIcon sx={{ minWidth: 32 }} />
              )}
              <ListItemText primary={role} />
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
}
