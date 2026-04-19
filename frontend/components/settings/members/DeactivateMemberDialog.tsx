'use client';

import CloseIcon from '@mui/icons-material/Close';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Typography,
} from '@mui/material';
import type { Member } from './members.types';

export interface DeactivateMemberDialogProps {
  open: boolean;
  member: Member | null;
  onClose: () => void;
  onConfirm: () => void;
  confirmLoading?: boolean;
}

export function DeactivateMemberDialog({
  open,
  member,
  onClose,
  onConfirm,
  confirmLoading = false,
}: DeactivateMemberDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="deactivate-member-title">
      <DialogTitle id="deactivate-member-title" sx={{ pr: 6 }}>
        Deactivate Member
        <IconButton aria-label="Close dialog" onClick={onClose} sx={{ position: 'absolute', right: 8, top: 8 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          This member will lose access to the workspace. You can send a new invite later if needed.
        </Typography>
        {member ? (
          <Typography variant="body1" fontWeight={600}>
            {member.name} · {member.email}
          </Typography>
        ) : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit" disabled={confirmLoading}>
          Cancel
        </Button>
        <Button variant="contained" color="error" onClick={onConfirm} disabled={confirmLoading}>
          Deactivate
        </Button>
      </DialogActions>
    </Dialog>
  );
}
