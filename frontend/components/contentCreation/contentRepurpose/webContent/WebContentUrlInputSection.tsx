'use client';

import * as React from 'react';
import {
  Box,
  Button,
  Paper,
  Stack,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import AddLinkOutlinedIcon from '@mui/icons-material/AddLinkOutlined';
import {
  WEB_CONTENT_EXAMPLE_HINTS,
  WEB_CONTENT_MAX_URLS,
  WEB_CONTENT_URL_GUIDANCE,
  WEB_CONTENT_URL_PLACEHOLDER,
} from './webContentConstants';

export type WebContentUrlInputSectionProps = {
  draft: string;
  onDraftChange: (value: string) => void;
  onAddUrl: () => void;
  fieldError: string | null;
  onClearError: () => void;
  disabled?: boolean;
  atUrlLimit?: boolean;
};

export function WebContentUrlInputSection({
  draft,
  onDraftChange,
  onAddUrl,
  fieldError,
  onClearError,
  disabled = false,
  atUrlLimit = false,
}: WebContentUrlInputSectionProps) {
  const theme = useTheme();
  const inputDisabled = disabled || atUrlLimit;
  const showPlaceholder = !draft.trim();

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onAddUrl();
    }
  };

  return (
    <Paper
      variant="outlined"
      sx={{
        p: { xs: 2, sm: 2.5 },
        boxShadow: 'none',
      }}
    >
      <Typography
        variant="caption"
        component="p"
        sx={{
          mb: 1.5,
          fontWeight: 700,
          letterSpacing: '0.1em',
          textTransform: 'uppercase',
          textAlign: 'left',
        }}
      >
        Page URL
      </Typography>

      <Typography
        variant="body2"
        color="text.secondary"
        sx={{
          mb: 2,
          lineHeight: 1.65,
          fontSize: '0.9rem',
          textAlign: 'left',
          px: 0.25,
        }}
      >
        {WEB_CONTENT_URL_GUIDANCE}
      </Typography>

      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        alignItems={{ xs: 'stretch', sm: 'flex-start' }}
        sx={{ mb: fieldError ? 0.75 : 2 }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box
            sx={{
              position: 'relative',
              borderRadius: 1,
              border: `1px solid ${
                fieldError
                  ? theme.palette.error.main
                  : alpha(theme.palette.primary.main, 0.1)
              }`,
              background: `linear-gradient(165deg, ${alpha(theme.palette.primary.main, 0.06)} 0%, ${alpha(theme.palette.primary.light, 0.03)} 42%, ${theme.palette.background.paper} 100%)`,
              minHeight: 52,
              display: 'flex',
              alignItems: 'center',
              transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
            }}
          >
            {showPlaceholder ? (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{
                  position: 'absolute',
                  left: 16,
                  right: 16,
                  pointerEvents: 'none',
                  lineHeight: 1.5,
                  fontSize: '0.95rem',
                  textAlign: 'left',
                }}
                noWrap
              >
                {WEB_CONTENT_URL_PLACEHOLDER}
              </Typography>
            ) : null}
            <Box
              component="input"
              type="url"
              value={draft}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                onDraftChange(e.target.value);
                if (fieldError) onClearError();
              }}
              onKeyDown={handleKeyDown}
              disabled={inputDisabled}
              aria-label="Page URL"
              aria-invalid={Boolean(fieldError)}
              placeholder={showPlaceholder ? undefined : WEB_CONTENT_URL_PLACEHOLDER}
              sx={{
                position: 'relative',
                zIndex: 1,
                display: 'block',
                width: '100%',
                minHeight: 52,
                px: 2,
                py: 1.5,
                border: 'none',
                outline: 'none',
                bgcolor: 'transparent',
                color: 'text.primary',
                fontFamily: theme.typography.fontFamily,
                fontSize: '0.95rem',
                lineHeight: 1.5,
              }}
            />
          </Box>
          {fieldError ? (
            <Typography variant="caption" color="error" sx={{ mt: 0.75, display: 'block', textAlign: 'left' }}>
              {fieldError}
            </Typography>
          ) : null}
        </Box>

        <Button
          variant="outlined"
          startIcon={<AddLinkOutlinedIcon />}
          onClick={onAddUrl}
          disabled={inputDisabled || !draft.trim()}
          sx={{
            flexShrink: 0,
            textTransform: 'none',
            alignSelf: { xs: 'stretch', sm: 'flex-start' },
            minHeight: 52,
            whiteSpace: 'nowrap',
          }}
        >
          Add URL
        </Button>
      </Stack>

      <Box>
        <Typography variant="caption" color="text.secondary" fontWeight={600}>
          Examples
        </Typography>
        <Stack direction="row" flexWrap="wrap" gap={0.75} sx={{ mt: 0.75 }}>
          {WEB_CONTENT_EXAMPLE_HINTS.map((hint) => (
            <Typography
              key={hint}
              component="button"
              type="button"
              variant="caption"
              disabled={inputDisabled}
              onClick={() => {
                if (!inputDisabled) onDraftChange(hint);
              }}
              sx={{
                border: 'none',
                cursor: inputDisabled ? 'default' : 'pointer',
                bgcolor: alpha(theme.palette.primary.main, 0.06),
                color: 'primary.main',
                px: 1,
                py: 0.35,
                borderRadius: 1,
                fontFamily: 'inherit',
                opacity: inputDisabled ? 0.5 : 1,
                '&:hover': inputDisabled
                  ? undefined
                  : { bgcolor: alpha(theme.palette.primary.main, 0.12) },
              }}
            >
              {hint.replace(/^https:\/\//, '')}
            </Typography>
          ))}
        </Stack>
        <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
          Up to {WEB_CONTENT_MAX_URLS} URLs per analysis
        </Typography>
      </Box>
    </Paper>
  );
}
