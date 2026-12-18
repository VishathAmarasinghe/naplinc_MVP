'use client';

import * as React from 'react';
import {
  Box,
  IconButton,
  Paper,
  TextField,
  Typography,
  alpha,
  useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { NOTES_BODY_PLACEHOLDER, NOTES_MAX_CHARS } from './notesConstants';
import type { NotesInputItem } from './notesTypes';

export type NotesNoteCardProps = {
  note: NotesInputItem;
  index: number;
  canRemove: boolean;
  disabled?: boolean;
  onChange: (patch: Partial<NotesInputItem>) => void;
  onRemove: () => void;
};

export function NotesNoteCard({
  note,
  index,
  canRemove,
  disabled = false,
  onChange,
  onRemove,
}: NotesNoteCardProps) {
  const theme = useTheme();
  const showPlaceholder = !note.body.trim();

  return (
    <Paper
      variant="outlined"
      sx={{
        p: { xs: 2, sm: 2.25 },
        borderRadius: 1.5,
        bgcolor: 'background.paper',
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 1,
          mb: 1.5,
        }}
      >
        <Typography
          variant="caption"
          component="p"
          sx={{
            fontWeight: 700,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: 'text.secondary',
          }}
        >
          Note {index + 1}
        </Typography>
        {canRemove ? (
          <IconButton
            size="small"
            aria-label={`Remove note ${index + 1}`}
            onClick={onRemove}
            disabled={disabled}
            sx={{ mt: -0.5, mr: -0.5 }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        ) : null}
      </Box>

      <TextField
        fullWidth
        size="small"
        label="Title (optional)"
        placeholder="e.g. Product brainstorm, Q1 meeting notes"
        value={note.title}
        onChange={(e) => onChange({ title: e.target.value })}
        disabled={disabled}
        sx={{ mb: 1.5 }}
      />

      <Box
        sx={{
          position: 'relative',
          borderRadius: 1,
          border: `1px solid ${alpha(theme.palette.primary.main, 0.1)}`,
          background: `linear-gradient(165deg, ${alpha(theme.palette.primary.main, 0.06)} 0%, ${alpha(theme.palette.primary.light, 0.03)} 42%, ${theme.palette.background.paper} 100%)`,
          minHeight: 160,
          transition: 'border-color 0.2s ease',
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
              top: 14,
              pointerEvents: 'none',
              lineHeight: 1.65,
              fontSize: '0.95rem',
              textAlign: 'left',
            }}
          >
            {NOTES_BODY_PLACEHOLDER}
          </Typography>
        ) : null}
        <Box
          component="textarea"
          value={note.body}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
            onChange({ body: e.target.value.slice(0, NOTES_MAX_CHARS) })
          }
          disabled={disabled}
          aria-label={`Note ${index + 1} content`}
          placeholder={showPlaceholder ? undefined : NOTES_BODY_PLACEHOLDER}
          sx={{
            position: 'relative',
            zIndex: 1,
            display: 'block',
            width: '100%',
            minHeight: 160,
            maxHeight: 360,
            p: 2,
            border: 'none',
            outline: 'none',
            resize: 'vertical',
            bgcolor: 'transparent',
            color: 'text.primary',
            fontFamily: theme.typography.fontFamily,
            fontSize: '0.95rem',
            lineHeight: 1.65,
          }}
        />
      </Box>

      <Typography
        variant="caption"
        color="text.secondary"
        sx={{ mt: 0.75, display: 'block', textAlign: 'right' }}
      >
        {note.body.length.toLocaleString()} / {NOTES_MAX_CHARS.toLocaleString()}
      </Typography>
    </Paper>
  );
}
