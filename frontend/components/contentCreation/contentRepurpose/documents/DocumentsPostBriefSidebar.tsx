'use client';

import * as React from 'react';
import {
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  LinearProgress,
  Paper,
  Stack,
  TextField,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import type { PostBrief } from './documentsTypes';
import { briefHasContent, briefItemCount, briefPreviewLine } from './postBriefHelpers';
import { POST_TEMPLATE_INPUT_SX } from '@/components/contentCreation/postTemplates/postTemplateFormStyles';

export type DocumentsPostBriefSidebarProps = {
  brief: PostBrief;
  noteDraft: string;
  onNoteDraftChange: (value: string) => void;
  onAddNote: () => void;
  onRemoveItem: (id: string) => void;
  onClearDirection: () => void;
  onContinue: () => void;
  /** Fill parent column height (intelligence layout). */
  stretch?: boolean;
};

export function DocumentsPostBriefSidebar({
  brief,
  noteDraft,
  onNoteDraftChange,
  onAddNote,
  onRemoveItem,
  onClearDirection,
  onContinue,
  stretch = false,
}: DocumentsPostBriefSidebarProps) {
  const theme = useTheme();
  const count = briefItemCount(brief);
  const canContinue = briefHasContent(brief);
  const preview = briefPreviewLine(brief);
  const progressValue = Math.min(100, (count / 5) * 100);

  const handleNoteKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onAddNote();
    }
  };

  return (
    <Paper
      variant="outlined"
      sx={{
        borderRadius: 1.5,
        display: 'flex',
        flexDirection: 'column',
        flex: stretch ? undefined : undefined,
        height: stretch ? { lg: 'calc(100vh - 48px)' } : { md: 'calc(100vh - 200px)' },
        minHeight: stretch ? { xs: 360, lg: 480 } : { xs: 'auto', md: 520 },
        maxHeight: stretch ? { lg: 'calc(100vh - 48px)' } : { md: 'calc(100vh - 200px)' },
        overflow: 'hidden',
        position: stretch ? { lg: 'sticky' } : { md: 'sticky' },
        top: stretch ? { lg: 0 } : { md: 16 },
      }}
    >
      <Box sx={{ px: 2, py: 1.75, borderBottom: `1px solid ${theme.palette.divider}` }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          <Typography variant="subtitle2" fontWeight={700}>
            Live post brief
          </Typography>
          <Typography variant="caption" color="text.secondary" fontWeight={600}>
            {count} {count === 1 ? 'insight' : 'insights'} selected
          </Typography>
        </Stack>
        <LinearProgress
          variant="determinate"
          value={progressValue}
          sx={{
            mt: 1.25,
            mb: 0.5,
            height: 4,
            borderRadius: 2,
            bgcolor: alpha(theme.palette.primary.main, 0.12),
          }}
        />
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.45 }}>
          Items here will be used when you generate your LinkedIn post.
        </Typography>
      </Box>

      <Box sx={{ flex: 1, overflow: 'auto', px: 2, py: 1.5 }}>
        {!canContinue ? (
          <Box
            sx={{
              py: 2,
              px: 1.5,
              mb: 2,
              borderRadius: 1,
              bgcolor: alpha(theme.palette.error.main, 0.10),
              border: `1px dashed ${theme.palette.divider}`,
            }}
          >
            <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.55 }}>
              Nothing added yet. Use the brief icon on insights, angles, or chat replies, or type a
              note below.
            </Typography>
          </Box>
        ) : null}

        {brief.direction ? (
          <Box sx={{ mb: 2 }}>
            <Typography
              variant="caption"
              fontWeight={700}
              sx={{ letterSpacing: '0.06em', textTransform: 'uppercase', color: 'text.secondary', mb: 1, display: 'block' }}
            >
              Direction
            </Typography>
            <Chip
              label={brief.direction}
              onDelete={onClearDirection}
              sx={{ height: 'auto', py: 0.75, '& .MuiChip-label': { whiteSpace: 'normal', lineHeight: 1.4 } }}
            />
          </Box>
        ) : null}

        {brief.items.length > 0 ? (
          <Box sx={{ mb: 2 }}>
            <Typography
              variant="caption"
              fontWeight={700}
              sx={{ letterSpacing: '0.06em', textTransform: 'uppercase', color: 'text.secondary', mb: 1, display: 'block' }}
            >
              Insights & ideas
            </Typography>
            <Stack spacing={1}>
              {brief.items.map((item) => (
                <Box
                  key={item.id}
                  sx={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 0.5,
                    p: 1,
                    borderRadius: 1,
                    border: `1px solid ${theme.palette.divider}`,
                    bgcolor: 'background.paper',
                  }}
                >
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="caption" color="primary.main" sx={{ fontWeight: 600, display: 'block' }}>
                      {item.sourceLabel}
                    </Typography>
                    <Typography variant="body2" sx={{ lineHeight: 1.45, fontSize: '0.8125rem' }}>
                      {item.text}
                    </Typography>
                  </Box>
                  <IconButton size="small" aria-label="Remove from brief" onClick={() => onRemoveItem(item.id)}>
                    <CloseIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Box>
              ))}
            </Stack>
          </Box>
        ) : null}

        <Divider sx={{ my: 1.5 }} />

        <Typography
          variant="caption"
          fontWeight={700}
          sx={{ letterSpacing: '0.06em', textTransform: 'uppercase', color: 'text.secondary', mb: 1, display: 'block' }}
        >
          Your note
        </Typography>
        <TextField
          fullWidth
          multiline
          minRows={2}
          maxRows={4}
          size="small"
          placeholder="Audience, tone, angle, or anything else for the post…"
          value={noteDraft}
          onChange={(e) => onNoteDraftChange(e.target.value)}
          onKeyDown={handleNoteKeyDown}
          sx={POST_TEMPLATE_INPUT_SX}
        />
        <Button size="small" variant="outlined" onClick={onAddNote} disabled={!noteDraft.trim()} sx={{ mt: 1 }}>
          Add note to brief
        </Button>
      </Box>

      <Box
        sx={{
          px: 2,
          py: 2,
          borderTop: `1px solid ${theme.palette.divider}`,
          bgcolor: alpha(theme.palette.background.paper, 0.98),
        }}
      >
        {preview ? (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5, lineHeight: 1.45 }}>
            {preview}
          </Typography>
        ) : null}
        <Button
          fullWidth
          variant="contained"
          size="large"
          color="inherit"
          endIcon={<ArrowForwardIcon />}
          disabled={!canContinue}
          onClick={onContinue}
          sx={{
            bgcolor: 'grey.900',
            color: 'common.white',
            '&:hover': { bgcolor: 'grey.800' },
            '&.Mui-disabled': { bgcolor: 'action.disabledBackground', color: 'action.disabled' },
          }}
        >
          Generate LinkedIn post
        </Button>
        {!canContinue ? (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, textAlign: 'center' }}>
            Add at least one item to continue
          </Typography>
        ) : null}
      </Box>
    </Paper>
  );
}
