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
import type { WorkspaceSummary } from './workspaceProfile.types';

export interface DeleteWorkspaceDialogProps {
  open: boolean;
  workspace: WorkspaceSummary | null;
  onClose: () => void;
  onConfirm: () => void;
  confirmLoading?: boolean;
}

export function DeleteWorkspaceDialog({
  open,
  workspace,
  onClose,
  onConfirm,
  confirmLoading = false,
}: DeleteWorkspaceDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="delete-workspace-title">
      <DialogTitle id="delete-workspace-title" sx={{ pr: 6 }}>
        Delete Workspace
        <IconButton aria-label="Close dialog" onClick={onClose} sx={{ position: 'absolute', right: 8, top: 8 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          This permanently removes the workspace from your account. Members lose access to this workspace.
        </Typography>
        {workspace ? (
          <Typography variant="body1" fontWeight={600} color="text.primary">
            {workspace.name}
          </Typography>
        ) : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit" disabled={confirmLoading}>
          Cancel
        </Button>
        <Button variant="contained" color="error" onClick={onConfirm} disabled={confirmLoading}>
          Delete Workspace
        </Button>
      </DialogActions>
    </Dialog>
  );
}
