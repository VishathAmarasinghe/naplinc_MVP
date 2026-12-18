'use client';

import * as React from 'react';
import { Box, Button, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import { nanoid } from 'nanoid';
import { emitToast } from '@/utils/toastEvents';
import {
  NOTES_MAX_COUNT,
  NOTES_MIN_CHARS,
} from './notesConstants';
import type { NotesInputItem } from './notesTypes';
import { NotesNoteCard } from './NotesNoteCard';

export type NotesInputPhaseProps = {
  notes: NotesInputItem[];
  analyzing: boolean;
  onNotesChange: (notes: NotesInputItem[]) => void;
  onAnalyze: () => void;
  latestSessionSlot?: React.ReactNode;
};

function createEmptyNote(): NotesInputItem {
  return { id: nanoid(), title: '', body: '' };
}

export function NotesInputPhase({
  notes,
  analyzing,
  onNotesChange,
  onAnalyze,
  latestSessionSlot,
}: NotesInputPhaseProps) {
  const validNotes = notes.filter((n) => n.body.trim().length >= NOTES_MIN_CHARS);
  const canAnalyze = validNotes.length > 0 && !analyzing;
  const atLimit = notes.length >= NOTES_MAX_COUNT;

  const updateNote = (id: string, patch: Partial<NotesInputItem>) => {
    onNotesChange(notes.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  };

  const removeNote = (id: string) => {
    if (notes.length <= 1) {
      emitToast('Keep at least one note card.', 'info');
      return;
    }
    onNotesChange(notes.filter((n) => n.id !== id));
  };

  const addNote = () => {
    if (atLimit) {
      emitToast(`You can add up to ${NOTES_MAX_COUNT} notes.`, 'warning');
      return;
    }
    onNotesChange([...notes, createEmptyNote()]);
  };

  return (
    <Stack
      spacing={3}
      sx={{
        width: '100%',
        maxWidth: {
          xs: '100%',
          md: 'min(880px, calc(100vw - 160px))',
          lg: 'min(960px, calc(100vw - 200px))',
          xl: 'min(1080px, calc(100vw - 220px))',
        },
      }}
    >
      {latestSessionSlot}

      <Box
        component="form"
        noValidate
        sx={{
          // p: { xs: 2, sm: 2.5 },
          borderRadius: 1.5,
          boxShadow: 'none',
        }}
      >
        <Stack spacing={2}>
          {notes.map((note, index) => (
            <NotesNoteCard
              key={note.id}
              note={note}
              index={index}
              canRemove={notes.length > 1}
              disabled={analyzing}
              onChange={(patch) => updateNote(note.id, patch)}
              onRemove={() => removeNote(note.id)}
            />
          ))}
        </Stack>

        <Box sx={{ mt: 2, display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center', justifyContent: "flex-end" }}>
        <Typography variant="caption" color="text.secondary">
            {notes.length} / {NOTES_MAX_COUNT} notes
          </Typography>
          <Button
            variant="outlined"
            startIcon={<AddIcon />}
            onClick={addNote}
            size="small"
            disabled={analyzing || atLimit}
            sx={{ textTransform: 'none' }}
          >
            Add another note
          </Button>
         
        </Box>
      </Box>

      <Box>
        <Button
          variant="contained"
          size="large"
          startIcon={<AutoAwesomeOutlinedIcon />}
          disabled={!canAnalyze}
          onClick={onAnalyze}
          sx={{ minWidth: 220, mb: 2 }}
        >
          {analyzing ? 'Analyzing…' : `Analyze ${validNotes.length} note${validNotes.length === 1 ? '' : 's'}`}
        </Button>
      </Box>
    </Stack>
  );
}
