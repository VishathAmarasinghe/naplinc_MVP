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
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import type { ConversationDevelopedSummary } from './types';

export type ConversationUnderstandingPanelProps = {
  summary: ConversationDevelopedSummary;
  loading?: boolean;
  onContinueChatting: () => void;
  onGeneratePost: () => void;
};

export function ConversationUnderstandingPanel({
  summary,
  loading,
  onContinueChatting,
  onGeneratePost,
}: ConversationUnderstandingPanelProps) {
  const theme = useTheme();

  return (
    <Box
      sx={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: { xs: 2, sm: 4 },
        overflow: 'auto',
        bgcolor: alpha(theme.palette.background.default, 0.5),
      }}
    >
      <Paper
        variant="outlined"
        sx={{
          width: '100%',
          maxWidth: 640,
          p: { xs: 2.5, sm: 3.5 },
          borderRadius: 2,
          borderColor: alpha(theme.palette.primary.main, 0.15),
        }}
      >
        <Stack direction="row" spacing={1.5} alignItems="flex-start" sx={{ mb: 2.5 }}>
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
            }}
          >
            <AutoAwesomeOutlinedIcon />
          </Box>
          <Box>
            <Typography variant="h5" sx={{ fontWeight: 600, letterSpacing: '-0.02em' }}>
              Here&apos;s what we&apos;ve developed together
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, lineHeight: 1.6 }}>
              Confirm this direction, keep chatting, or generate your LinkedIn draft.
            </Typography>
          </Box>
        </Stack>

        <Typography variant="body1" sx={{ mb: 2.5, lineHeight: 1.75 }}>
          {summary.overview}
        </Typography>

        <Stack spacing={1.25} component="ul" sx={{ m: 0, pl: 0, listStyle: 'none', mb: 3 }}>
          {summary.points.map((point, i) => (
            <Box
              component="li"
              key={i}
              sx={{
                display: 'flex',
                gap: 1.25,
                alignItems: 'flex-start',
              }}
            >
              <Box
                sx={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  bgcolor: 'primary.main',
                  mt: 1,
                  flexShrink: 0,
                }}
              />
              <Typography variant="body2" sx={{ lineHeight: 1.65 }}>
                {point}
              </Typography>
            </Box>
          ))}
        </Stack>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          <Button
            variant="outlined"
            startIcon={<ArrowBackRoundedIcon />}
            onClick={onContinueChatting}
            disabled={loading}
            sx={{ textTransform: 'none' }}
          >
            Continue chatting
          </Button>
          <Button
            variant="contained"
            size="large"
            endIcon={<ArrowForwardRoundedIcon />}
            onClick={onGeneratePost}
            disabled={loading}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            Generate post
          </Button>
        </Stack>
      </Paper>
    </Box>
  );
}
