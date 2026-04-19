'use client';

import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { Avatar, Box, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import type { WorkspaceSummary } from './workspaceProfile.types';

function DetailBlock({ label, value, monospace }: { label: string; value: string; monospace?: boolean }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5, fontWeight: 500 }}>
        {label}
      </Typography>
      <Typography
        variant="body1"
        sx={{
          fontWeight: 500,
          color: 'text.primary',
          wordBreak: 'break-word',
          ...(monospace
            ? { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, monospace', fontSize: '0.87rem' }
            : {}),
        }}
      >
        {value}
      </Typography>
    </Box>
  );
}

export interface CurrentWorkspaceDetailsProps {
  workspace: WorkspaceSummary;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

export function CurrentWorkspaceDetails({ workspace, canDelete, onEdit, onDelete }: CurrentWorkspaceDetailsProps) {
  return (
    <Box>
      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 2 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700, color: 'text.primary' }}>
          Current Workspace
        </Typography>
        <Stack direction="row" spacing={0.5}>
          <Tooltip title="Edit workspace">
            <IconButton aria-label="Edit current workspace" onClick={onEdit} size="small" color="default">
              <EditOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title={canDelete ? 'Delete workspace' : 'You need at least one workspace'}>
            <span>
              <IconButton
                aria-label="Delete current workspace"
                onClick={onDelete}
                size="small"
                color="error"
                disabled={!canDelete}
              >
                <DeleteOutlineIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </Stack>
      </Stack>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} alignItems={{ xs: 'flex-start', sm: 'flex-start' }}>
        <Avatar
          src={workspace.imageUrl ?? undefined}
          alt=""
          variant="rounded"
          sx={{ width: 112, height: 112, borderRadius: 2, flexShrink: 0 }}
        >
          {workspace.name.charAt(0).toUpperCase()}
        </Avatar>
        <Stack spacing={2.5} sx={{ flex: 1, minWidth: 0, width: '100%' }}>
          <DetailBlock label="Workspace Name" value={workspace.name} />
          <DetailBlock label="Workspace Id" value={workspace.id} monospace />
          <DetailBlock label="Owner" value={workspace.ownerDisplayName} />
          <DetailBlock label="Members" value={`${workspace.memberCount} Members`} />
          <DetailBlock label="Created" value={workspace.createdAtLabel} />
        </Stack>
      </Stack>
    </Box>
  );
}
