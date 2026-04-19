'use client';

import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import {
  Avatar,
  Box,
  Card,
  CardContent,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import type { WorkspaceSummary } from './workspaceProfile.types';

export interface WorkspaceCardProps {
  workspace: WorkspaceSummary;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

export function WorkspaceCard({ workspace, canDelete, onEdit, onDelete }: WorkspaceCardProps) {
  return (
    <Card
      variant="outlined"
      sx={{
        height: '100%',
        borderRadius: 2,
        transition: (theme) => theme.transitions.create(['box-shadow', 'border-color']),
        '&:hover': {
          boxShadow: 2,
          borderColor: 'divider',
        },
      }}
    >
      <CardContent sx={{ p: 2.5, '&:last-child': { pb: 2.5 } }}>
        <Stack direction="row" spacing={2} alignItems="flex-start">
          <Avatar
            src={workspace.imageUrl ?? undefined}
            variant="rounded"
            sx={{ width: 56, height: 56, borderRadius: 1.5, flexShrink: 0 }}
          >
            {workspace.name.charAt(0).toUpperCase()}
          </Avatar>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Stack direction="row" alignItems="flex-start" justifyContent="space-between" gap={1}>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="subtitle2" fontWeight={700} noWrap title={workspace.name}>
                  {workspace.name}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  sx={{
                    display: 'block',
                    mt: 0.25,
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, monospace',
                    wordBreak: 'break-all',
                  }}
                  title={workspace.id}
                >
                  Workspace Id: {workspace.id}
                </Typography>
              </Box>
              <Stack direction="row" spacing={0.25}>
                <Tooltip title="Edit workspace">
                  <IconButton aria-label={`Edit ${workspace.name}`} size="small" onClick={onEdit}>
                    <EditOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
                <Tooltip title={canDelete ? 'Delete workspace' : 'You need at least one workspace'}>
                  <span>
                    <IconButton
                      aria-label={`Delete ${workspace.name}`}
                      size="small"
                      color="error"
                      onClick={onDelete}
                      disabled={!canDelete}
                    >
                      <DeleteOutlineIcon fontSize="small" />
                    </IconButton>
                  </span>
                </Tooltip>
              </Stack>
            </Stack>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
              Owner: {workspace.ownerDisplayName}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Members: {workspace.memberCount} · Created {workspace.createdAtLabel}
            </Typography>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}
