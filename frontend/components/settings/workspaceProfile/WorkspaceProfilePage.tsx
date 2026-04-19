'use client';

import AddIcon from '@mui/icons-material/Add';
import { Box, Button, Divider, Stack, Typography } from '@mui/material';
import { useCallback, useMemo, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { APIService } from '@/services/api';
import type { WorkspaceSummaryDto } from '@/services/workspaceService';
import { workspaceService } from '@/services/workspaceService';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { getMe, selectAuth } from '@/store/slices/auth';
import { CurrentWorkspaceDetails } from './CurrentWorkspaceDetails';
import { DeleteWorkspaceDialog } from './DeleteWorkspaceDialog';
import type { WorkspaceFormSubmitPayload } from './WorkspaceFormDialog';
import { WorkspaceFormDialog, type WorkspaceFormMode } from './WorkspaceFormDialog';
import { WorkspaceCard } from './WorkspaceCard';
import type { WorkspaceSummary } from './workspaceProfile.types';

function mapDtoToSummary(ws: WorkspaceSummaryDto, memberDisplayName: string): WorkspaceSummary {
  const ownerLine =
    ws.roleKey === 'OWNER'
      ? memberDisplayName.trim()
        ? `${memberDisplayName.trim()} (Owner)`
        : 'You (Owner)'
      : `${ws.role}`;

  return {
    id: ws.id,
    name: ws.name,
    imageUrl: ws.imageUrl ?? null,
    ownerDisplayName: ownerLine,
    memberCount: typeof ws.memberCount === 'number' ? ws.memberCount : 1,
    createdAtLabel: ws.createdAtLabel ?? '—',
  };
}

export function WorkspaceProfilePage() {
  const dispatch = useAppDispatch();
  const { user } = useAppSelector(selectAuth);
  const { showSuccess, showError } = useToast();

  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<WorkspaceFormMode>('create');
  const [formTarget, setFormTarget] = useState<WorkspaceSummary | null>(null);
  const [formBusy, setFormBusy] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<WorkspaceSummary | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const memberDisplayName = useMemo(() => {
    const name = user?.name?.trim();
    if (name) return name;
    const email = user?.email?.trim();
    if (email) return email.split('@')[0] || '';
    return '';
  }, [user?.name, user?.email]);

  const workspaces = useMemo(() => {
    const w = user?.workspaces as WorkspaceSummaryDto[] | undefined;
    if (!w?.length) return [];
    return w.map((x) => mapDtoToSummary(x, memberDisplayName));
  }, [user?.workspaces, memberDisplayName]);

  const currentWorkspace = useMemo(() => {
    const id = user?.activeWorkspaceId;
    const hit = workspaces.find((w) => w.id === id);
    return hit ?? workspaces[0] ?? null;
  }, [workspaces, user?.activeWorkspaceId]);

  const otherWorkspaces = useMemo(
    () => (currentWorkspace ? workspaces.filter((w) => w.id !== currentWorkspace.id) : []),
    [workspaces, currentWorkspace]
  );

  const canDeleteAny = workspaces.length > 1;

  const openCreate = useCallback(() => {
    setFormMode('create');
    setFormTarget(null);
    setFormOpen(true);
  }, []);

  const openEdit = useCallback((workspace: WorkspaceSummary) => {
    setFormMode('edit');
    setFormTarget(workspace);
    setFormOpen(true);
  }, []);

  const closeForm = useCallback(() => {
    setFormOpen(false);
    setFormTarget(null);
  }, []);

  const handleFormSubmit = useCallback(
    async (payload: WorkspaceFormSubmitPayload) => {
      setFormBusy(true);
      try {
        if (formMode === 'create') {
          await workspaceService.createWorkspace({
            name: payload.name,
            imageUrl: payload.imageUrl ?? null,
          });
        } else if (formTarget) {
          await workspaceService.updateWorkspace(formTarget.id, {
            name: payload.name,
            imageUrl: payload.imageUrl ?? null,
          });
        }
        await dispatch(getMe()).unwrap();
        showSuccess(formMode === 'create' ? 'Workspace created.' : 'Workspace updated.');
        closeForm();
      } catch (e: unknown) {
        showError(APIService.getErrorMessage(e));
      } finally {
        setFormBusy(false);
      }
    },
    [formMode, formTarget, dispatch, showSuccess, showError, closeForm]
  );

  const requestDelete = useCallback(
    (workspace: WorkspaceSummary) => {
      if (workspaces.length <= 1) {
        showError('You must keep at least one workspace.');
        return;
      }
      setDeleteTarget(workspace);
    },
    [workspaces.length, showError]
  );

  const closeDelete = useCallback(() => setDeleteTarget(null), []);

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) {
      return;
    }
    if (workspaces.length <= 1) {
      showError('You must keep at least one workspace.');
      closeDelete();
      return;
    }
    setDeleteBusy(true);
    try {
      await workspaceService.deleteWorkspace(deleteTarget.id);
      await dispatch(getMe()).unwrap();
      showSuccess('Workspace deleted.');
      closeDelete();
    } catch (e: unknown) {
      showError(APIService.getErrorMessage(e));
    } finally {
      setDeleteBusy(false);
    }
  }, [deleteTarget, workspaces.length, dispatch, showSuccess, showError, closeDelete]);

  if (!currentWorkspace) {
    return (
      <Box>
        <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
          Workspace Profile
        </Typography>
        <Typography variant="body2" color="text.secondary">
          No workspaces are available for this account yet. Sign out and sign in again, or contact support if this
          persists.
        </Typography>
      </Box>
    );
  }

  return (
    <Box>
      <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={2} sx={{ mb: 3 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>
            Workspace Profile
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Manage your workspaces, branding, and ownership. Changes are saved to your account.
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate} sx={{ flexShrink: 0 }}>
          Add Workspace
        </Button>
      </Stack>

      <Stack spacing={3}>
        <CurrentWorkspaceDetails
          workspace={currentWorkspace}
          canDelete={canDeleteAny}
          onEdit={() => openEdit(currentWorkspace)}
          onDelete={() => requestDelete(currentWorkspace)}
        />

        {otherWorkspaces.length > 0 ? (
          <>
            <Divider />
            <Box>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
                Other Workspaces
              </Typography>
              <Box
                sx={{
                  display: 'grid',
                  gap: 2,
                  gridTemplateColumns: {
                    xs: '1fr',
                    sm: 'repeat(2, minmax(0, 1fr))',
                    lg: 'repeat(3, minmax(0, 1fr))',
                  },
                }}
              >
                {otherWorkspaces.map((ws) => (
                  <WorkspaceCard
                    key={ws.id}
                    workspace={ws}
                    canDelete={canDeleteAny}
                    onEdit={() => openEdit(ws)}
                    onDelete={() => requestDelete(ws)}
                  />
                ))}
              </Box>
            </Box>
          </>
        ) : null}
      </Stack>

      <WorkspaceFormDialog
        open={formOpen}
        mode={formMode}
        initialWorkspace={formMode === 'edit' ? formTarget : null}
        ownerLabel={memberDisplayName ? `${memberDisplayName} (Owner)` : 'You (Owner)'}
        onClose={closeForm}
        onSubmit={handleFormSubmit}
        submitDisabled={formBusy}
      />

      <DeleteWorkspaceDialog
        open={Boolean(deleteTarget)}
        workspace={deleteTarget}
        onClose={closeDelete}
        onConfirm={() => {
          void confirmDelete();
        }}
        confirmLoading={deleteBusy}
      />
    </Box>
  );
}
