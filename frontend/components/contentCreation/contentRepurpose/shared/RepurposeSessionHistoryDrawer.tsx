'use client';

import * as React from 'react';
import {
  Box,
  Drawer,
  IconButton,
  Stack,
  Typography,
  useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import HistoryIcon from '@mui/icons-material/History';
import type { ContentRepurposeSessionOverviewItem } from '@/services/contentRepurposeApi';
import { contentRepurposeHistoryDrawerZIndex } from '@/constants/layout';
import { RepurposeDeleteSessionDialog } from './RepurposeDeleteSessionDialog';
import { RepurposeSessionRow, sessionDisplayLine } from './repurposeSessionRow';

const DRAWER_WIDTH = 400;

export type RepurposeSessionHistoryDrawerProps = {
  open: boolean;
  onClose: () => void;
  sourceType: 'documents' | 'web' | 'notes';
  sessions: ContentRepurposeSessionOverviewItem[];
  onOpenSession: (sessionId: string, status: string) => void;
  onDeleteSession: (sessionId: string) => Promise<void>;
  deletingSessionId?: string | null;
};

function drawerTitle(sourceType: 'documents' | 'web' | 'notes'): string {
  if (sourceType === 'web') return 'Previous web analyses';
  if (sourceType === 'notes') return 'Previous note analyses';
  return 'Previous document analyses';
}

export function RepurposeSessionHistoryDrawer({
  open,
  onClose,
  sourceType,
  sessions,
  onOpenSession,
  onDeleteSession,
  deletingSessionId = null,
}: RepurposeSessionHistoryDrawerProps) {
  const theme = useTheme();
  const drawerZIndex = contentRepurposeHistoryDrawerZIndex(theme);
  const dialogZIndex = drawerZIndex + 2;

  const [pendingDelete, setPendingDelete] = React.useState<ContentRepurposeSessionOverviewItem | null>(
    null
  );
  const [confirmLoading, setConfirmLoading] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      setPendingDelete(null);
      setConfirmLoading(false);
    }
  }, [open]);

  const handleOpen = (session: ContentRepurposeSessionOverviewItem) => {
    onOpenSession(session.id, session.status);
    onClose();
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setConfirmLoading(true);
    try {
      await onDeleteSession(pendingDelete.id);
      setPendingDelete(null);
    } finally {
      setConfirmLoading(false);
    }
  };

  return (
    <>
      <Drawer
        anchor="right"
        open={open}
        onClose={onClose}
        sx={{ zIndex: drawerZIndex }}
        slotProps={{
          root: {
            sx: { zIndex: drawerZIndex },
          },
          backdrop: {
            sx: { zIndex: drawerZIndex - 1 },
          },
          paper: {
            sx: {
              width: { xs: '100%', sm: DRAWER_WIDTH },
              maxWidth: '100vw',
              zIndex: drawerZIndex,
              top: 0,
              height: '100%',
              borderLeft: '1px solid',
              borderColor: 'divider',
            },
          },
        }}
      >
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            height: '100%',
            minHeight: 0,
          }}
        >
          <Box
            sx={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1,
              px: 2,
              py: 1.5,
              borderBottom: '1px solid',
              borderColor: 'divider',
              flexShrink: 0,
            }}
          >
            <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0 }}>
              <HistoryIcon fontSize="small" color="action" aria-hidden />
              <Typography variant="subtitle1" fontWeight={600} noWrap>
                {drawerTitle(sourceType)}
              </Typography>
            </Stack>
            <IconButton
              size="small"
              onClick={onClose}
              aria-label="Close history"
              sx={{ flexShrink: 0 }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Box>

          <Box
            sx={{
              flex: 1,
              overflowY: 'auto',
              px: 1,
              py: 1,
            }}
          >
            {sessions.length === 0 ? (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ px: 1.5, py: 3, textAlign: 'center' }}
              >
                No previous analyses yet.
              </Typography>
            ) : (
              <Stack
                spacing={0.25}
                divider={<Box sx={{ borderBottom: '1px solid', borderColor: 'divider', mx: 1 }} />}
              >
                {sessions.map((session) => (
                  <RepurposeSessionRow
                    key={session.id}
                    session={session}
                    sourceType={sourceType}
                    showDate
                    showTooltip={false}
                    showDeleteOnHover
                    deleteDisabled={confirmLoading || deletingSessionId === session.id}
                    onOpen={() => handleOpen(session)}
                    onDelete={() => setPendingDelete(session)}
                  />
                ))}
              </Stack>
            )}
          </Box>
        </Box>
      </Drawer>

      <RepurposeDeleteSessionDialog
        open={pendingDelete != null}
        sessionLabel={
          pendingDelete ? sessionDisplayLine(pendingDelete, sourceType) : null
        }
        sourceType={sourceType}
        onClose={() => {
          if (!confirmLoading) setPendingDelete(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
        confirmLoading={confirmLoading}
        zIndex={dialogZIndex}
      />
    </>
  );
}

/** Compact control to open the history drawer from the input phase. */
export type RepurposeHistoryTriggerProps = {
  count: number;
  onClick: () => void;
  disabled?: boolean;
};

export function RepurposeHistoryTrigger({ count, onClick, disabled }: RepurposeHistoryTriggerProps) {
  if (count <= 0) return null;

  return (
    <Box
      component="button"
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={`Open history, ${count} previous ${count === 1 ? 'analysis' : 'analyses'}`}
      sx={{
        display: 'inline-flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 0.25,
        flexShrink: 0,
        minWidth: 56,
        py: 0.75,
        px: 1,
        border: '1px solid',
        borderColor: 'divider',
        borderRadius: 1,
        bgcolor: 'background.paper',
        cursor: disabled ? 'default' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        transition: 'border-color 0.15s ease, background-color 0.15s ease',
        '&:hover': disabled
          ? undefined
          : {
              bgcolor: 'action.hover',
              borderColor: 'primary.light',
            },
        '&:focus-visible': {
          outline: '2px solid',
          outlineColor: 'primary.main',
          outlineOffset: 2,
        },
      }}
    >
      <HistoryIcon sx={{ fontSize: 20, color: 'text.secondary' }} />
      <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1, fontSize: '0.65rem' }}>
        History
      </Typography>
      <Typography variant="caption" fontWeight={600} sx={{ lineHeight: 1, fontSize: '0.7rem' }}>
        {count}
      </Typography>
    </Box>
  );
}
