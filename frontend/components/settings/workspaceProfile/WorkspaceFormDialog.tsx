'use client';

import AddPhotoAlternateOutlinedIcon from '@mui/icons-material/AddPhotoAlternateOutlined';
import CloseIcon from '@mui/icons-material/Close';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import {
  Avatar,
  Badge,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { useEffect, useId, useRef, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { APIService } from '@/services/api';
import { WORKSPACE_IMAGE_MAX_BYTES, workspaceService } from '@/services/workspaceService';
import type { WorkspaceSummary } from './workspaceProfile.types';

export type WorkspaceFormMode = 'create' | 'edit';

export interface WorkspaceFormSubmitPayload {
  name: string;
  imageUrl: string | null;
}

export interface WorkspaceFormDialogProps {
  open: boolean;
  mode: WorkspaceFormMode;
  initialWorkspace: WorkspaceSummary | null;
  ownerLabel: string;
  onClose: () => void;
  onSubmit: (payload: WorkspaceFormSubmitPayload) => void | Promise<void>;
  /** Disables actions while a create/update request is in flight. */
  submitDisabled?: boolean;
}

function isServerImageUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  if (url.startsWith('data:') || url.startsWith('blob:')) return false;
  return true;
}

interface WorkspaceFormBodyProps {
  mode: WorkspaceFormMode;
  initialWorkspace: WorkspaceSummary | null;
  ownerLabel: string;
  onClose: () => void;
  onSubmit: (payload: WorkspaceFormSubmitPayload) => void | Promise<void>;
  submitDisabled: boolean;
}

function WorkspaceFormBody({
  mode,
  initialWorkspace,
  ownerLabel,
  onClose,
  onSubmit,
  submitDisabled,
}: WorkspaceFormBodyProps) {
  const theme = useTheme();
  const { showError } = useToast();
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const localPreviewRef = useRef<string | null>(null);

  const [name, setName] = useState(() => initialWorkspace?.name ?? '');
  const [initialRemoteImageUrl] = useState(() =>
    isServerImageUrl(initialWorkspace?.imageUrl ?? null) ? initialWorkspace!.imageUrl! : null
  );
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [photoRemoved, setPhotoRemoved] = useState(false);

  const revokeLocalPreview = () => {
    if (localPreviewRef.current) {
      URL.revokeObjectURL(localPreviewRef.current);
      localPreviewRef.current = null;
    }
  };

  useEffect(() => {
    return () => revokeLocalPreview();
  }, []);

  const previewSrc = !photoRemoved ? localPreviewUrl ?? initialRemoteImageUrl : null;

  const handleFile = (file: File | null) => {
    if (!file || !file.type.startsWith('image/')) {
      return;
    }
    if (!/^image\/(jpeg|png|gif|webp)$/i.test(file.type)) {
      showError('Only JPEG, PNG, GIF, or WebP images are allowed.');
      return;
    }
    if (file.size > WORKSPACE_IMAGE_MAX_BYTES) {
      showError(`Images must be ${WORKSPACE_IMAGE_MAX_BYTES / (1024 * 1024)} MB or smaller.`);
      return;
    }
    revokeLocalPreview();
    const url = URL.createObjectURL(file);
    localPreviewRef.current = url;
    setLocalPreviewUrl(url);
    setPendingFile(file);
    setPhotoRemoved(false);
  };

  const handleClearPhoto = () => {
    revokeLocalPreview();
    setLocalPreviewUrl(null);
    setPendingFile(null);
    setPhotoRemoved(true);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      return;
    }

    let imageUrl: string | null = null;
    if (!photoRemoved) {
      if (pendingFile) {
        try {
          const { imageUrl: uploaded } = await workspaceService.uploadWorkspaceImage(pendingFile);
          imageUrl = uploaded;
        } catch (e: unknown) {
          showError(APIService.getErrorMessage(e));
          return;
        }
      } else {
        imageUrl = initialRemoteImageUrl;
      }
    }

    await onSubmit({ name: trimmedName, imageUrl });
  };

  const title = mode === 'create' ? 'Add Workspace' : 'Edit Workspace';

  return (
    <>
      <DialogTitle id="workspace-form-title" sx={{ pr: 6 }}>
        {title}
        <IconButton
          aria-label="Close dialog"
          onClick={onClose}
          sx={{ position: 'absolute', right: 8, top: 8 }}
        >
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={3} sx={{ pt: 1 }}>
          <Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1, fontWeight: 600 }}>
              Workspace Photo
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
              JPEG, PNG, GIF, or WebP. Maximum {WORKSPACE_IMAGE_MAX_BYTES / (1024 * 1024)} MB. Files are stored on the
              server; only the URL is saved to your workspace.
            </Typography>
            <Badge
              overlap="rectangular"
              invisible={!previewSrc}
              anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
              sx={{
                '& .MuiBadge-badge': {
                  right: 10,
                  top: 10,
                  height: 'auto',
                  minWidth: 0,
                  padding: 0,
                  borderRadius: '50%',
                  backgroundColor: 'transparent',
                },
              }}
              badgeContent={
                <IconButton
                  size="small"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleClearPhoto();
                  }}
                  aria-label="Remove workspace photo"
                  sx={{
                    width: 28,
                    height: 28,
                    bgcolor: 'background.paper',
                    color: 'error.main',
                    border: (t) => `1px solid ${t.palette.divider}`,
                    boxShadow: 1,
                    '&:hover': {
                      bgcolor: 'error.main',
                      color: 'error.contrastText',
                      borderColor: 'error.main',
                    },
                  }}
                >
                  <DeleteOutlineIcon sx={{ fontSize: 17 }} />
                </IconButton>
              }
            >
              <Box sx={{ position: 'relative', width: 112, height: 112 }}>
                <input
                  ref={fileInputRef}
                  id={fileInputId}
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  hidden
                  onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
                />
                <Avatar
                  src={previewSrc ?? undefined}
                  sx={{
                    width: '100%',
                    height: '100%',
                    borderRadius: 2,
                    border: (t) => `1px solid ${t.palette.divider}`,
                    '&:hover': {
                      cursor: 'pointer',
                      backgroundColor: alpha(theme.palette.common.black, 0.4),
                    },
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                >
                  {name.trim().charAt(0).toUpperCase() || <AddPhotoAlternateOutlinedIcon />}
                </Avatar>
              </Box>
            </Badge>
          </Box>

          <TextField
            label="Workspace Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            fullWidth
            autoFocus
          />

          {mode === 'edit' && initialWorkspace ? (
            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5, fontWeight: 600 }}>
                Workspace Id
              </Typography>
              <Typography
                variant="body2"
                sx={{
                  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, monospace',
                  fontSize: '0.8125rem',
                  wordBreak: 'break-all',
                  color: 'text.primary',
                  fontWeight: 500,
                }}
              >
                {initialWorkspace.id}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
                This Id is permanent and used by the system to reference your workspace.
              </Typography>
            </Box>
          ) : (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: -1 }}>
              A unique workspace Id will be assigned automatically when you create this workspace.
            </Typography>
          )}

          <Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5, fontWeight: 600 }}>
              Owner
            </Typography>
            <Typography variant="body2" color="text.primary">
              {ownerLabel}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
              {mode === 'create'
                ? 'You are the workspace owner. You can invite members after the workspace is created.'
                : 'Owner can transfer ownership from the Members section when available.'}
            </Typography>
          </Box>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} color="inherit" disabled={submitDisabled}>
          Cancel
        </Button>
        <Button
          variant="contained"
          onClick={() => {
            void handleSubmit();
          }}
          disabled={!name.trim() || submitDisabled}
        >
          {mode === 'create' ? 'Create Workspace' : 'Save Changes'}
        </Button>
      </DialogActions>
    </>
  );
}

export function WorkspaceFormDialog({
  open,
  mode,
  initialWorkspace,
  ownerLabel,
  onClose,
  onSubmit,
  submitDisabled = false,
}: WorkspaceFormDialogProps) {
  const bodyKey = `${mode}-${initialWorkspace?.id ?? 'create'}`;

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="workspace-form-title">
      {open ? (
        <WorkspaceFormBody
          key={bodyKey}
          mode={mode}
          initialWorkspace={initialWorkspace}
          ownerLabel={ownerLabel}
          onClose={onClose}
          onSubmit={onSubmit}
          submitDisabled={submitDisabled}
        />
      ) : null}
    </Dialog>
  );
}
