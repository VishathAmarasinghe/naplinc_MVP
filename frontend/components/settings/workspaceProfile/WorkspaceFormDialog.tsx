'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useToast } from '@/contexts/ToastContext';
import { APIService } from '@/services/api';
import { WORKSPACE_IMAGE_MAX_BYTES, workspaceService } from '@/services/workspaceService';
import type { WorkspaceSummary } from './workspaceProfile.types';
import { ImagePlusIcon, Trash2Icon } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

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
  const { showError } = useToast();
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const localPreviewRef = useRef<string | null>(null);

  const [name, setName] = useState(() => initialWorkspace?.name ?? '');
  const [initialRemoteImageUrl] = useState(() =>
    isServerImageUrl(initialWorkspace?.imageUrl ?? null) ? initialWorkspace!.imageUrl! : null,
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

  const previewSrc = !photoRemoved ? (localPreviewUrl ?? initialRemoteImageUrl) : null;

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
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-6 pt-2">
          <div>
            <span className="text-xs text-muted-foreground block mb-2 font-medium">
              Workspace Photo
            </span>
            <span className="text-xs text-muted-foreground block mb-2">
              JPEG, PNG, GIF, or WebP. Maximum {WORKSPACE_IMAGE_MAX_BYTES / (1024 * 1024)} MB. Files
              are stored on the server; only the URL is saved to your workspace.
            </span>
            <div className="relative w-fit">
              <input
                ref={fileInputRef}
                id={fileInputId}
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp"
                hidden
                onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
              />
              <button
                type="button"
                className="block rounded-xl outline-none hover:opacity-80 focus-visible:ring-3 focus-visible:ring-ring/50"
                aria-label={previewSrc ? 'Change workspace photo' : 'Upload workspace photo'}
                onClick={() => fileInputRef.current?.click()}
              >
                <Avatar className="size-28 rounded-xl after:rounded-xl">
                  <AvatarImage src={previewSrc ?? undefined} alt="" className="rounded-xl" />
                  <AvatarFallback className="rounded-xl text-3xl">
                    {name.trim().charAt(0).toUpperCase() || <ImagePlusIcon className="size-6" />}
                  </AvatarFallback>
                </Avatar>
              </button>
              {previewSrc ? (
                <Button
                  variant="secondary"
                  size="icon-sm"
                  className="absolute top-1.5 right-1.5"
                  onClick={handleClearPhoto}
                  aria-label="Remove workspace photo"
                >
                  <Trash2Icon />
                </Button>
              ) : null}
            </div>
          </div>

          <Field>
            <FieldLabel htmlFor="workspace-name">Workspace Name</FieldLabel>
            <Input
              id="workspace-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoFocus
            />
          </Field>

          {mode === 'edit' && initialWorkspace ? (
            <div>
              <span className="text-xs text-muted-foreground block mb-1 font-medium">
                Workspace Id
              </span>
              <p className="font-mono text-sm break-all text-foreground font-medium">
                {initialWorkspace.id}
              </p>
              <span className="text-xs text-muted-foreground block mt-1.5">
                This Id is permanent and used by the system to reference your workspace.
              </span>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground block -mt-2">
              A unique workspace Id will be assigned automatically when you create this workspace.
            </span>
          )}

          <div>
            <span className="text-xs text-muted-foreground block mb-1 font-medium">Owner</span>
            <p className="text-sm text-foreground">{ownerLabel}</p>
            <span className="text-xs text-muted-foreground block mt-1">
              {mode === 'create'
                ? 'You are the workspace owner. You can invite members after the workspace is created.'
                : 'Owner can transfer ownership from the Members section when available.'}
            </span>
          </div>
        </div>
      </div>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose} disabled={submitDisabled}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            void handleSubmit();
          }}
          disabled={!name.trim() || submitDisabled}
        >
          {mode === 'create' ? 'Create Workspace' : 'Save Changes'}
        </Button>
      </DialogFooter>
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
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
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
      </DialogContent>
    </Dialog>
  );
}
