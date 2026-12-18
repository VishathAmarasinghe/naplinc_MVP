'use client';

import * as React from 'react';
import {
  Box,
  Button,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Paper,
  Stack,
  Typography,
  useTheme,
} from '@mui/material';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import LanguageOutlinedIcon from '@mui/icons-material/LanguageOutlined';
import { nanoid } from 'nanoid';
import { emitToast } from '@/utils/toastEvents';
import { WEB_CONTENT_MAX_URLS } from './webContentConstants';
import type { WebUrlItem } from './webContentTypes';
import {
  isDuplicateWebUrl,
  validateWebContentUrl,
} from './webUrlValidation';
import { WebContentUrlInputSection } from './WebContentUrlInputSection';

export type WebContentUrlPhaseProps = {
  urls: WebUrlItem[];
  analyzing: boolean;
  onUrlsChange: (urls: WebUrlItem[]) => void;
  onAnalyze: () => void;
  latestSessionSlot?: React.ReactNode;
};

export function WebContentUrlPhase({
  urls,
  analyzing,
  onUrlsChange,
  onAnalyze,
  latestSessionSlot,
}: WebContentUrlPhaseProps) {
  const theme = useTheme();
  const [draft, setDraft] = React.useState('');
  const [fieldError, setFieldError] = React.useState<string | null>(null);

  const tryAddUrl = () => {
    setFieldError(null);
    const result = validateWebContentUrl(draft);
    if (!result.ok) {
      setFieldError(result.message);
      return;
    }
    if (urls.length >= WEB_CONTENT_MAX_URLS) {
      emitToast(`You can add up to ${WEB_CONTENT_MAX_URLS} URLs.`, 'warning');
      return;
    }
    if (isDuplicateWebUrl(urls, result.normalizedUrl)) {
      setFieldError('This URL is already in your list.');
      return;
    }
    onUrlsChange([
      ...urls,
      {
        id: nanoid(),
        url: result.normalizedUrl,
        hostname: result.hostname,
      },
    ]);
    setDraft('');
  };

  const removeUrl = (id: string) => {
    onUrlsChange(urls.filter((u) => u.id !== id));
  };

  const canAnalyze = urls.length > 0 && !analyzing;
  const atUrlLimit = urls.length >= WEB_CONTENT_MAX_URLS;

  return (
    <Stack spacing={3} sx={{ maxWidth: 720 }}>
      {latestSessionSlot}

      <WebContentUrlInputSection
        draft={draft}
        onDraftChange={setDraft}
        onAddUrl={tryAddUrl}
        fieldError={fieldError}
        onClearError={() => setFieldError(null)}
        disabled={analyzing}
        atUrlLimit={atUrlLimit}
      />

      {urls.length > 0 ? (
        <Paper variant="outlined" sx={{ borderRadius: 1.5, overflow: 'hidden' }}>
          <Box sx={{ px: 2, py: 1.25, borderBottom: `1px solid ${theme.palette.divider}` }}>
            <Typography
              variant="caption"
              fontWeight={700}
              sx={{ letterSpacing: '0.06em', textTransform: 'uppercase' }}
            >
              Pages to analyze ({urls.length}/{WEB_CONTENT_MAX_URLS})
            </Typography>
          </Box>
          <List dense disablePadding>
            {urls.map((item) => (
              <ListItem
                key={item.id}
                secondaryAction={
                  <IconButton
                    edge="end"
                    size="small"
                    aria-label={`Remove ${item.hostname}`}
                    onClick={() => removeUrl(item.id)}
                    disabled={analyzing}
                  >
                    <DeleteOutlineIcon fontSize="small" />
                  </IconButton>
                }
                sx={{ px: 2, alignItems: 'flex-start' }}
              >
                <LanguageOutlinedIcon
                  sx={{ mr: 1.5, color: 'primary.main', fontSize: 20, mt: 0.35 }}
                />
                <ListItemText
                  primary={item.hostname}
                  secondary={item.url}
                  primaryTypographyProps={{ variant: 'body2', fontWeight: 600 }}
                  secondaryTypographyProps={{
                    variant: 'caption',
                    sx: { wordBreak: 'break-all' },
                  }}
                />
              </ListItem>
            ))}
          </List>
        </Paper>
      ) : null}

      <Box>
        <Button
          variant="contained"
          size="large"
          startIcon={<AutoAwesomeOutlinedIcon />}
          disabled={!canAnalyze}
          onClick={onAnalyze}
          sx={{ minWidth: 200, mb: 2 }}
        >
          {analyzing ? 'Analyzing…' : 'Analyze Web Pages'}
        </Button>
      </Box>
    </Stack>
  );
}
