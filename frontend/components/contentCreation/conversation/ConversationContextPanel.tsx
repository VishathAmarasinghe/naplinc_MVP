'use client';

import {
  Box,
  Collapse,
  IconButton,
  LinearProgress,
  Paper,
  Stack,
  Typography,
  alpha,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import type { ConversationExtractedContext } from './types';

export type ConversationContextPanelProps = {
  context: ConversationExtractedContext;
  readinessScore: number;
  collapsed: boolean;
  onToggleCollapsed: () => void;
};

function ContextField({
  label,
  value,
  emptyHint,
}: {
  label: string;
  value: string | null;
  emptyHint: string;
}) {
  const theme = useTheme();
  const hasValue = Boolean(value?.trim());

  return (
    <Box>
      <Typography
        variant="caption"
        sx={{
          fontWeight: 600,
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
          color: 'text.secondary',
          display: 'block',
          mb: 0.5,
        }}
      >
        {label}
      </Typography>
      <Typography
        variant="body2"
        sx={{
          lineHeight: 1.6,
          color: hasValue ? 'text.primary' : 'text.disabled',
          fontStyle: hasValue ? 'normal' : 'italic',
        }}
      >
        {hasValue ? value : emptyHint}
      </Typography>
    </Box>
  );
}

export function ConversationContextPanel({
  context,
  readinessScore,
  collapsed,
  onToggleCollapsed,
}: ConversationContextPanelProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const panelBody = (
    <Stack spacing={2.5} sx={{ p: 2 }}>
      <Box>
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
          <Stack direction="row" spacing={0.75} alignItems="center">
            <AutoAwesomeOutlinedIcon sx={{ fontSize: 18, color: 'primary.main' }} />
            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
              Live context
            </Typography>
          </Stack>
          <Typography variant="caption" color="text.secondary">
            {Math.round(readinessScore * 100)}%
          </Typography>
        </Stack>
        <LinearProgress
          variant="determinate"
          value={readinessScore * 100}
          sx={{
            height: 4,
            borderRadius: 2,
            bgcolor: alpha(theme.palette.primary.main, 0.08),
          }}
        />
      </Box>

      <ContextField label="Topic" value={context.topic} emptyHint="Emerges as you talk…" />
      <ContextField label="Audience" value={context.audience} emptyHint="Who should care?" />
      <ContextField label="Main insight" value={context.mainInsight} emptyHint="Your core lesson…" />
      <ContextField label="Tone" value={context.tone} emptyHint="How it should sound…" />

      <Box>
        <Typography
          variant="caption"
          sx={{
            fontWeight: 600,
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            color: 'text.secondary',
            display: 'block',
            mb: 0.75,
          }}
        >
          Hook ideas
        </Typography>
        {context.hookIdeas.length ? (
          <Stack spacing={0.75}>
            {context.hookIdeas.map((hook) => (
              <Paper
                key={hook}
                variant="outlined"
                sx={{
                  px: 1.25,
                  py: 1,
                  borderRadius: 1.5,
                  bgcolor: alpha(theme.palette.primary.main, 0.03),
                  borderColor: alpha(theme.palette.primary.main, 0.12),
                }}
              >
                <Typography variant="body2" sx={{ lineHeight: 1.55, fontSize: '0.8125rem' }}>
                  {hook}
                </Typography>
              </Paper>
            ))}
          </Stack>
        ) : (
          <Typography variant="body2" color="text.disabled" sx={{ fontStyle: 'italic' }}>
            Strong openers will appear here…
          </Typography>
        )}
      </Box>
    </Stack>
  );

  if (isMobile) {
    return (
      <Box
        sx={{
          borderTop: `1px solid ${theme.palette.divider}`,
          bgcolor: alpha(theme.palette.background.paper, 0.6),
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            px: 2,
            py: 1,
          }}
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
            Live context
          </Typography>
          <IconButton size="small" onClick={onToggleCollapsed} aria-label="Toggle context panel">
            {collapsed ? <ChevronRightRoundedIcon /> : <ChevronLeftRoundedIcon />}
          </IconButton>
        </Box>
        <Collapse in={!collapsed}>{panelBody}</Collapse>
      </Box>
    );
  }

  return (
    <Paper
      elevation={0}
      variant="outlined"
      sx={{
        width: collapsed ? 48 : 300,
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        borderRadius: 0,
        borderTop: 'none',
        borderBottom: 'none',
        borderRight: 'none',
        transition: 'width 0.2s ease',
        overflow: 'hidden',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'flex-end',
          p: 0.5,
          borderBottom: collapsed ? 'none' : `1px solid ${theme.palette.divider}`,
        }}
      >
        <IconButton size="small" onClick={onToggleCollapsed} aria-label="Toggle context panel">
          {collapsed ? <ChevronLeftRoundedIcon /> : <ChevronRightRoundedIcon />}
        </IconButton>
      </Box>
      {!collapsed ? (
        <Box sx={{ flex: 1, overflow: 'auto' }}>{panelBody}</Box>
      ) : (
        <Box
          sx={{
            flex: 1,
            writingMode: 'vertical-rl',
            textAlign: 'center',
            py: 2,
            color: 'text.secondary',
            fontSize: '0.75rem',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
          }}
        >
          Context
        </Box>
      )}
    </Paper>
  );
}
