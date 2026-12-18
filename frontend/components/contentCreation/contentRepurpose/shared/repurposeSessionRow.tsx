'use client';

import * as React from 'react';
import { Box, IconButton, Tooltip, Typography } from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import type { ContentRepurposeSessionOverviewItem } from '@/services/contentRepurposeApi';
import { Loader } from '@/components/ai';

export function stepLabel(step: string | null): string {
  if (!step) return 'Starting…';
  const labels: Record<string, string> = {
    processing: 'Processing',
    chunking: 'Chunking',
    themes: 'Themes',
    insights: 'Insights',
    knowledge: 'Knowledge',
  };
  return labels[step] ?? step;
}

export function sessionDisplayLine(
  session: ContentRepurposeSessionOverviewItem,
  sourceType: 'documents' | 'web' | 'notes'
): string {
  const primary = session.previewLabel ?? session.label;
  if ((sourceType === 'web' || sourceType === 'notes') && session.fileCount > 1) {
    return `${primary} · +${session.fileCount - 1} more`;
  }
  return primary;
}

export function sessionStatusText(session: ContentRepurposeSessionOverviewItem): string {
  if (session.status === 'ANALYZING') {
    return stepLabel(session.analysisStep);
  }
  if (session.status === 'READY') {
    return 'Analysis complete';
  }
  return session.status;
}

function formatSessionDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  });
}

function handleRowKeyDown(e: React.KeyboardEvent, onOpen: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    onOpen();
  }
}

function SessionStatusIcon({ session }: { session: ContentRepurposeSessionOverviewItem }) {
  if (session.status === 'ANALYZING') {
    return <Loader size={16} className="animate-spin text-primary" />;
  }
  if (session.status === 'READY') {
    return (
      <CheckCircleOutlineIcon sx={{ fontSize: 20, color: 'primary.main' }} aria-hidden />
    );
  }
  return null;
}

export type RepurposeSessionRowProps = {
  session: ContentRepurposeSessionOverviewItem;
  sourceType: 'documents' | 'web' | 'notes';
  onOpen: () => void;
  bordered?: boolean;
  showDate?: boolean;
  /** Hover tooltip on the row (off in history drawer). */
  showTooltip?: boolean;
  /** Show delete control on row hover (history drawer). */
  showDeleteOnHover?: boolean;
  onDelete?: () => void;
  deleteDisabled?: boolean;
};

export function RepurposeSessionRow({
  session,
  sourceType,
  onOpen,
  bordered,
  showDate,
  showTooltip = true,
  showDeleteOnHover = false,
  onDelete,
  deleteDisabled = false,
}: RepurposeSessionRowProps) {
  const isRunning = session.status === 'ANALYZING';
  const actionLabel = isRunning ? 'View live pipeline' : 'Open intelligence';
  const dateLabel = showDate ? formatSessionDate(session.updatedAt) : null;
  const displayLine = sessionDisplayLine(session, sourceType);
  const statusLine = sessionStatusText(session);

  const rowBody = (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.25,
        minWidth: 0,
        width: '100%',
        position: 'relative',
        ...(showDeleteOnHover
          ? {
              '& .repurpose-row-delete': {
                opacity: 0,
                pointerEvents: 'none',
                transition: 'opacity 0.15s ease',
              },
              '&:hover .repurpose-row-delete, &:focus-within .repurpose-row-delete': {
                opacity: 1,
                pointerEvents: 'auto',
              },
            }
          : {}),
      }}
    >
      <Box
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(e) => handleRowKeyDown(e, onOpen)}
        aria-label={
          showTooltip
            ? `${displayLine}. ${statusLine}. ${actionLabel}`
            : `${displayLine}. ${statusLine}`
        }
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1.25,
          flex: 1,
          minWidth: 0,
          py: bordered ? 1.85 : 1.25,
          px: bordered ? 1.55 : 1.25,
          pr: showDeleteOnHover ? 5 : bordered ? 1.55 : 1.25,
          cursor: 'pointer',
          borderRadius: bordered ? 1 : 1,
          textAlign: 'left',
          border: bordered ? '1px solid' : 'none',
          borderColor: bordered ? 'divider' : 'transparent',
          bgcolor: bordered ? 'background.paper' : 'transparent',
          transition: 'background-color 0.15s ease, border-color 0.15s ease',
          '&:hover': {
            bgcolor: 'action.hover',
            borderColor: bordered ? 'primary.light' : 'transparent',
          },
          '&:focus-visible': {
            outline: '2px solid',
            outlineColor: 'primary.main',
            outlineOffset: 2,
          },
        }}
      >
        <Box
          sx={{
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 22,
          }}
        >
          <SessionStatusIcon session={session} />
        </Box>

        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            variant="body2"
            noWrap
            sx={{ fontWeight: 500, lineHeight: 1.35 }}
            title={session.previewUrl ?? session.previewLabel ?? session.label}
          >
            {displayLine}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.3 }}>
            {statusLine}
            {dateLabel ? ` · ${dateLabel}` : ''}
          </Typography>
        </Box>
      </Box>

      {showDeleteOnHover && onDelete ? (
        <IconButton
          className="repurpose-row-delete"
          size="small"
          aria-label={`Delete ${displayLine}`}
          disabled={deleteDisabled}
          onClick={(e) => {
            e.stopPropagation();
            onDelete();
          }}
          sx={{
            position: 'absolute',
            right: bordered ? 10 : 6,
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'text.secondary',
            '&:hover': { color: 'error.main', bgcolor: 'action.hover' },
          }}
        >
          <DeleteOutlineIcon fontSize="small" />
        </IconButton>
      ) : null}
    </Box>
  );

  if (!showTooltip) {
    return <Box sx={{ display: 'block', width: '100%', minWidth: 0 }}>{rowBody}</Box>;
  }

  return (
    <Tooltip title={actionLabel} placement="top">
      <Box component="span" sx={{ display: 'block', width: '100%', minWidth: 0 }}>
        {rowBody}
      </Box>
    </Tooltip>
  );
}
