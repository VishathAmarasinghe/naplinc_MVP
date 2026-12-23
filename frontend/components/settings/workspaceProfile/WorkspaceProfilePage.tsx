'use client';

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
import { PlusIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';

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
    [workspaces, currentWorkspace],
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
    [formMode, formTarget, dispatch, showSuccess, showError, closeForm],
  );

  const requestDelete = useCallback(
    (workspace: WorkspaceSummary) => {
      if (workspaces.length <= 1) {
        showError('You must keep at least one workspace.');
        return;
      }
      setDeleteTarget(workspace);
    },
    [workspaces.length, showError],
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
      <div>
        <h6 className="text-lg tracking-tight font-semibold mb-1">Workspace Profile</h6>
        <p className="text-sm text-muted-foreground">
          No workspaces are available for this account yet. Sign out and sign in again, or contact
          support if this persists.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col items-start justify-between gap-4 mb-6 @xl/section:flex-row">
        <div className="min-w-0">
          <h6 className="text-lg tracking-tight font-semibold mb-1">Workspace Profile</h6>
          <p className="text-sm text-muted-foreground">
            Manage your workspaces, branding, and ownership. Changes are saved to your account.
          </p>
        </div>
        <Button className="shrink-0" onClick={openCreate}>
          <PlusIcon data-icon="inline-start" />
          Add Workspace
        </Button>
      </div>

      <div className="flex flex-col gap-6">
        <CurrentWorkspaceDetails
          workspace={currentWorkspace}
          canDelete={canDeleteAny}
          onEdit={() => openEdit(currentWorkspace)}
          onDelete={() => requestDelete(currentWorkspace)}
        />

        {otherWorkspaces.length > 0 ? (
          <>
            <Separator />
            <div>
              <h6 className="text-base font-semibold mb-4">Other Workspaces</h6>
              <div className="grid gap-4 grid-cols-1 @2xl/section:grid-cols-2 @5xl/section:grid-cols-3 @min-[100rem]/section:grid-cols-4">
                {otherWorkspaces.map((ws) => (
                  <WorkspaceCard
                    key={ws.id}
                    workspace={ws}
                    canDelete={canDeleteAny}
                    onEdit={() => openEdit(ws)}
                    onDelete={() => requestDelete(ws)}
                  />
                ))}
              </div>
            </div>
          </>
        ) : null}
      </div>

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
    </div>
  );
}
