'use client';

import * as React from 'react';
import {
  Box,
  List,
  ListItemButton,
  ListItemText,
  Paper,
  Skeleton,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import type { Theme } from '@mui/material/styles';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import type { PostGenerationRunListItemDTO } from '@/services/postGenerationTypes';
import { postGenerationService } from '@/services/postGenerationService';
import { emitToast } from '@/utils/toastEvents';
import { APIService } from '@/services/api';
import { formatGenerationHistoryStamp } from './postGenerationHistoryUtils';

export type PostGenerationHistoryPanelProps = {
  workspaceId: string;
  /** Bump to refetch runs from the API. */
  refreshToken: number;
  onReadyOpenPreview?: (runId: string) => void;
};

export function PostGenerationHistoryPanel({
  workspaceId,
  refreshToken,
  onReadyOpenPreview,
}: PostGenerationHistoryPanelProps) {
  const theme = useTheme();
  const [loading, setLoading] = React.useState(true);
  const [runs, setRuns] = React.useState<PostGenerationRunListItemDTO[]>([]);

  React.useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const { runs: next } = await postGenerationService.listRuns(workspaceId, { limit: 30 });
        if (!cancelled) setRuns(next);
      } catch (e: unknown) {
        if (!cancelled) emitToast(APIService.getErrorMessage(e), 'error');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, refreshToken]);

  return (
    <Paper
      elevation={0}
      variant="outlined"
      sx={{
        borderRadius: 2,
        borderColor: alpha(theme.palette.divider, theme.palette.mode === 'dark' ? 0.5 : 0.85),
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: alpha(theme.palette.action.hover, 0.02),
      }}
    >
      <Box
        sx={{
          px: 2,
          py: 1.5,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-start',
          gap: 1,
          borderBottom: `1px solid ${alpha(theme.palette.divider, 0.08)}`,
        }}
      >
        <HistoryRoundedIcon sx={{ fontSize: 18, opacity: 0.55 }} />
        <Typography variant="subtitle2" sx={{ fontWeight: 600, letterSpacing: '0.04em', fontSize: '0.72rem', textAlign: 'left' }}>
          Generation history
        </Typography>
        {/* <Typography
          variant="caption"
          sx={{
            ml: 'auto',
            color: 'text.secondary',
            fontSize: '0.68rem',
            letterSpacing: 0.02,
          }}
        >
          Opens editor + preview
        </Typography> */}
      </Box>

      <Box sx={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
        {loading ? (
          <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 1.75 }}>
            <Skeleton variant="rounded" height={58} sx={{ borderRadius: 1 }} />
            <Skeleton variant="rounded" height={58} sx={{ borderRadius: 1 }} />
            <Skeleton variant="rounded" height={58} sx={{ borderRadius: 1 }} />
          </Box>
        ) : runs.length === 0 ? (
          <Typography variant="body2" sx={{ px: 2.5, py: 4, color: 'text.secondary', textAlign: 'left', lineHeight: 1.7 }}>
            No saved generations yet. Each time you generate a finished post it appears here.
          </Typography>
        ) : (
          <List disablePadding dense sx={{ py: 1 }}>
            {runs.map((item, index) => {
              const subtitle =
                item.status === 'FAILED' && item.errorPreview
                  ? item.errorPreview
                  : item.headline || item.snippet;
              const disabled = item.status === 'RUNNING' || item.status === 'PENDING' || !item.canOpenPreview;
              const statusLabel =
                item.status === 'FAILED'
                  ? 'Failed'
                  : item.status === 'RUNNING' || item.status === 'PENDING'
                    ? 'In progress'
                    : null;

              return (
                <React.Fragment key={item.id}>
                  {index > 0 ? (
                    <Box sx={{ px: 2 }}>
                      <Box sx={(t) => ({ height: '1px', bgcolor: alpha(t.palette.divider, 0.12) })} />
                    </Box>
                  ) : null}
                  <ListItemButton
                    disabled={disabled}
                    onClick={() => {
                      if (item.canOpenPreview && onReadyOpenPreview) onReadyOpenPreview(item.id);
                      else if (!item.canOpenPreview && item.status === 'FAILED') {
                        emitToast('This generation did not finish, so there is nothing to preview.', 'info');
                      }
                    }}
                    sx={{
                      px: 2,
                      py: 1.35,
                      alignItems: 'flex-start',
                      borderRadius: 0,
                      transition: 'background-color 120ms ease',
                      '&:hover': {
                        bgcolor: alpha(theme.palette.primary.main, 0.045),
                      },
                      '&.Mui-disabled': { opacity: 0.72 },
                    }}
                  >
                    <ListItemText
                      primary={
                        <StackedHistoryTitle
                          title={subtitle}
                          when={formatGenerationHistoryStamp(item.updatedAt)}
                          statusLabel={statusLabel}
                          theme={theme}
                        />
                      }
                      sx={{ my: 0, textAlign: 'left' }}
                      primaryTypographyProps={{ style: { textAlign: 'left' } }}
                    />
                    <ChevronRightRoundedIcon sx={{ mt: 0.25, fontSize: 20, opacity: item.canOpenPreview ? 0.35 : 0.15 }} />
                  </ListItemButton>
                </React.Fragment>
              );
            })}
          </List>
        )}
      </Box>
    </Paper>
  );
}

function StackedHistoryTitle({
  title,
  when,
  statusLabel,
  theme,
}: {
  title: string;
  when: string;
  statusLabel: string | null;
  theme: Theme;
}) {
  return (
    <Box sx={{ overflow: 'hidden', pr: 0.25, textAlign: 'left' }}>
      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, flexWrap: 'wrap', mb: 0.35, justifyContent: 'flex-start' }}>
        <Typography
          variant="caption"
          component="span"
          sx={{
            color: 'text.secondary',
            fontSize: '0.68rem',
            fontVariantNumeric: 'tabular-nums',
            letterSpacing: 0.02,
            textAlign: 'left',
          }}
        >
          {when}
        </Typography>
        {statusLabel ? (
          <Typography
            variant="caption"
            component="span"
            sx={{
              fontSize: '0.65rem',
              textTransform: 'uppercase',
              letterSpacing: 0.06,
              color: statusLabel === 'Failed' ? 'error.main' : 'warning.main',
              fontWeight: 600,
              textAlign: 'left',
            }}
          >
            {statusLabel}
          </Typography>
        ) : null}
      </Box>
      <Typography
        variant="body2"
        sx={{
          fontWeight: statusLabel === 'Failed' ? 500 : 600,
          lineHeight: 1.42,
          color: statusLabel === 'Failed' ? alpha(theme.palette.text.secondary, 0.95) : 'text.primary',
          display: '-webkit-box',
          WebkitLineClamp: 3,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
          textAlign: 'left',
        }}
      >
        {title}
      </Typography>
    </Box>
  );
}
