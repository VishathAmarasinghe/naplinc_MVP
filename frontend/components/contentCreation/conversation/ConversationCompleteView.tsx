'use client';

import {
  Box,
  Button,
  Paper,
  Stack,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import EditNoteRoundedIcon from '@mui/icons-material/EditNoteRounded';
import { emitToast } from '@/utils/toastEvents';

export type ConversationCompleteViewProps = {
  draft: string;
  onStartOver: () => void;
  onOpenEditor?: () => void;
};

export function ConversationCompleteView({
  draft,
  onStartOver,
  onOpenEditor,
}: ConversationCompleteViewProps) {
  const theme = useTheme();

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draft);
      emitToast('Draft copied to clipboard.', 'success');
    } catch {
      emitToast('Could not copy draft.', 'error');
    }
  };

  return (
    <Box
      sx={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: { xs: 2, sm: 4 },
        overflow: 'auto',
      }}
    >
      <Paper
        variant="outlined"
        sx={{
          width: '100%',
          maxWidth: 720,
          p: { xs: 2.5, sm: 3 },
          borderRadius: 2,
        }}
      >
        <Typography variant="h5" sx={{ fontWeight: 600, letterSpacing: '-0.02em', mb: 0.5 }}>
          Your draft is ready
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5, lineHeight: 1.6 }}>
          Review below, then open in the editor for quality scoring and polish.
        </Typography>

        <Paper
          variant="outlined"
          sx={{
            p: 2,
            mb: 2.5,
            borderRadius: 1.5,
            bgcolor: alpha(theme.palette.background.default, 0.5),
            maxHeight: 320,
            overflow: 'auto',
          }}
        >
          <Typography
            component="pre"
            sx={{
              m: 0,
              whiteSpace: 'pre-wrap',
              fontFamily: 'inherit',
              fontSize: '0.9375rem',
              lineHeight: 1.7,
            }}
          >
            {draft}
          </Typography>
        </Paper>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} flexWrap="wrap">
          {onOpenEditor ? (
            <Button
              variant="contained"
              startIcon={<EditNoteRoundedIcon />}
              onClick={onOpenEditor}
              sx={{ textTransform: 'none', fontWeight: 600 }}
            >
              Open in editor
            </Button>
          ) : null}
          <Button
            variant="outlined"
            startIcon={<ContentCopyRoundedIcon />}
            onClick={handleCopy}
            sx={{ textTransform: 'none' }}
          >
            Copy draft
          </Button>
          <Button
            variant="text"
            startIcon={<RefreshRoundedIcon />}
            onClick={onStartOver}
            sx={{ textTransform: 'none' }}
          >
            Start new chat
          </Button>
        </Stack>

        {!onOpenEditor ? (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
            Editor handoff will connect when the conversation API is live.
          </Typography>
        ) : null}
      </Paper>
    </Box>
  );
}
