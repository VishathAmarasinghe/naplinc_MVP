'use client';

import * as React from 'react';
import {
  Box,
  Button,
  Divider,
  IconButton,
  Paper,
  Stack,
  TextField,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import { Loader } from '@/components/ai/loader';
import { Shimmer } from '@/components/ai/shimmer';
import type { GhostwriterUnderstandingSummary } from '../types';

export type GhostwriterSummaryStepProps = {
  summary: GhostwriterUnderstandingSummary | null;
  loading?: boolean;
  onEditSummary: (summary: GhostwriterUnderstandingSummary) => void;
  onRegenerate?: () => void;
  onContinue: () => void;
  onBack: () => void;
};

type EditTarget =
  | { kind: 'overview' }
  | { kind: 'section'; index: number };

export function GhostwriterSummaryStep({
  summary,
  loading,
  onEditSummary,
  onRegenerate,
  onContinue,
  onBack,
}: GhostwriterSummaryStepProps) {
  const theme = useTheme();
  const [editTarget, setEditTarget] = React.useState<EditTarget | null>(null);

  const patchSummary = (patch: Partial<GhostwriterUnderstandingSummary>) => {
    if (!summary) return;
    onEditSummary({ ...summary, ...patch });
  };

  const patchSection = (index: number, detail: string) => {
    if (!summary) return;
    const sections = [...summary.sections];
    sections[index] = { ...sections[index], detail };
    onEditSummary({ ...summary, sections });
  };

  const patchOverview = (overallSummary: string) => {
    if (!summary) return;
    onEditSummary({ ...summary, overallSummary });
  };

  return (
    <Box>
      <Stack direction="row" spacing={1.5} alignItems="flex-start" sx={{ mb: 3 }}>
        <Box
          sx={{
            width: 40,
            height: 40,
            borderRadius: 1.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: alpha(theme.palette.primary.main, 0.1),
            color: 'primary.main',
            flexShrink: 0,
          }}
        >
          {loading ? <Loader size={24} /> : <AutoAwesomeOutlinedIcon />}
        </Box>
        <Box>
          <Typography variant="h5" component="h2" sx={{ fontWeight: 600, letterSpacing: '-0.02em' }}>
            Here&apos;s what I understood
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, lineHeight: 1.6 }}>
            Review the full brief below. Edit any section before we generate your LinkedIn draft.
          </Typography>
        </Box>
      </Stack>

      {loading ? (
        <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2, mb: 3 }}>
          <Shimmer className="text-sm">Building your post brief from your answers…</Shimmer>
        </Paper>
      ) : (
        <Stack spacing={2} sx={{ mb: 3 }}>
          {summary?.overallSummary ? (
            <Paper
              variant="outlined"
              sx={{
                p: { xs: 2, sm: 2.5 },
                borderRadius: 2,
                borderColor: alpha(theme.palette.primary.main, 0.2),
                background: `linear-gradient(180deg, ${alpha(theme.palette.primary.main, 0.06)} 0%, ${theme.palette.background.paper} 100%)`,
              }}
            >
              <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={1}>
                <Typography
                  variant="overline"
                  sx={{ color: 'primary.main', fontWeight: 700, letterSpacing: '0.08em' }}
                >
                  Overview
                </Typography>
                <IconButton
                  size="small"
                  aria-label="Edit overview"
                  onClick={() => setEditTarget({ kind: 'overview' })}
                >
                  <EditOutlinedIcon fontSize="small" />
                </IconButton>
              </Stack>
              {editTarget?.kind === 'overview' ? (
                <TextField
                  size="small"
                  fullWidth
                  multiline
                  minRows={3}
                  value={summary.overallSummary}
                  onChange={(e) => patchOverview(e.target.value)}
                  onBlur={() => setEditTarget(null)}
                  autoFocus
                  sx={{ mt: 1 }}
                />
              ) : (
                <Typography variant="body1" sx={{ mt: 1, lineHeight: 1.75, whiteSpace: 'pre-wrap' }}>
                  {summary.overallSummary}
                </Typography>
              )}
            </Paper>
          ) : null}

          {(summary?.sections ?? []).map((section, index) => (
            <Paper
              key={`${section.title}-${index}`}
              variant="outlined"
              sx={{
                p: { xs: 2, sm: 2.5 },
                borderRadius: 2,
                borderColor: 'divider',
              }}
            >
              <Stack direction="row" alignItems="flex-start" justifyContent="space-between" spacing={1}>
                <Typography variant="subtitle2" sx={{ fontWeight: 600, letterSpacing: '-0.01em' }}>
                  {section.title}
                </Typography>
                <IconButton
                  size="small"
                  aria-label={`Edit ${section.title}`}
                  onClick={() => setEditTarget({ kind: 'section', index })}
                >
                  <EditOutlinedIcon fontSize="small" />
                </IconButton>
              </Stack>
              {editTarget?.kind === 'section' && editTarget.index === index ? (
                <TextField
                  size="small"
                  fullWidth
                  multiline
                  minRows={4}
                  value={section.detail}
                  onChange={(e) => patchSection(index, e.target.value)}
                  onBlur={() => setEditTarget(null)}
                  autoFocus
                  sx={{ mt: 1.5 }}
                />
              ) : (
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mt: 1.25, lineHeight: 1.75, whiteSpace: 'pre-wrap' }}
                >
                  {section.detail}
                </Typography>
              )}
            </Paper>
          ))}
        </Stack>
      )}

      {!loading && summary?.sections.length ? (
        <>
          <Divider sx={{ mb: 2 }} />
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2 }}>
            {summary.sections.length} sections captured from your interview
          </Typography>
        </>
      ) : null}

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} flexWrap="wrap">
        <Button variant="outlined" onClick={onBack} disabled={loading} sx={{ textTransform: 'none' }}>
          Back to questions
        </Button>
        {onRegenerate ? (
          <Button
            variant="outlined"
            onClick={onRegenerate}
            disabled={loading}
            sx={{ textTransform: 'none' }}
          >
            Regenerate brief
          </Button>
        ) : null}
        <Button
          variant="contained"
          size="large"
          endIcon={<ArrowForwardRoundedIcon />}
          onClick={onContinue}
          disabled={loading || !summary?.sections.length}
          sx={{ textTransform: 'none', fontWeight: 600 }}
        >
          Generate post
        </Button>
      </Stack>
    </Box>
  );
}
