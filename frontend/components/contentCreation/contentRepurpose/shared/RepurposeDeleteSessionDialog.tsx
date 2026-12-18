'use client';

import * as React from 'react';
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

export type RepurposeDeleteSessionDialogProps = {
  open: boolean;
  sessionLabel: string | null;
  sourceType: 'documents' | 'web' | 'notes';
  onClose: () => void;
  onConfirm: () => void;
  confirmLoading?: boolean;
  zIndex?: number;
};

export function RepurposeDeleteSessionDialog({
  open,
  sessionLabel,
  sourceType,
  onClose,
  onConfirm,
  confirmLoading = false,
  zIndex,
}: RepurposeDeleteSessionDialogProps) {
  const sourceNoun =
    sourceType === 'web'
      ? 'web analysis'
      : sourceType === 'notes'
        ? 'notes analysis'
        : 'document analysis';

  return (
    <Dialog
      open={open}
      onClose={confirmLoading ? undefined : onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby="repurpose-delete-session-title"
      sx={zIndex != null ? { zIndex } : undefined}
      slotProps={
        zIndex != null
          ? {
              backdrop: { sx: { zIndex: zIndex - 1 } },
              paper: { sx: { zIndex } },
            }
          : undefined
      }
    >
      <DialogTitle id="repurpose-delete-session-title" sx={{ pr: 6 }}>
        Delete {sourceNoun}?
        <IconButton
          aria-label="Close dialog"
          onClick={onClose}
          disabled={confirmLoading}
          sx={{ position: 'absolute', right: 8, top: 8 }}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          This permanently removes the session, analysis, and chat history. This cannot be undone.
        </Typography>
        {sessionLabel ? (
          <Typography variant="body1" fontWeight={600} color="text.primary" noWrap title={sessionLabel}>
            {sessionLabel}
          </Typography>
        ) : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit" disabled={confirmLoading}>
          Cancel
        </Button>
        <Button variant="contained" color="error" onClick={onConfirm} disabled={confirmLoading}>
          {confirmLoading ? 'Deleting…' : 'Delete'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
