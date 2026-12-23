'use client';

import * as React from 'react';
import { nanoid } from 'nanoid';
import { emitToast } from '@/utils/toastEvents';
import { NOTES_MAX_COUNT, NOTES_MIN_CHARS } from './notesConstants';
import type { NotesInputItem } from './notesTypes';
import { NotesNoteCard } from './NotesNoteCard';
import { PlusIcon, SparklesIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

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
    <div className="flex flex-col gap-6 w-full max-w-full md:max-w-[min(880px,calc(100vw_-_160px))] lg:max-w-[min(960px,calc(100vw_-_200px))] xl:max-w-[min(1080px,calc(100vw_-_220px))]">
      {latestSessionSlot}

      <form className="rounded-xl shadow-none" noValidate>
        <div className="flex flex-col gap-4">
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
        </div>

        <div className="mt-4 flex flex-wrap gap-3 items-center justify-end">
          <span className="text-xs text-muted-foreground">
            {notes.length} / {NOTES_MAX_COUNT} notes
          </span>
          <Button variant="outline" size="sm" onClick={addNote} disabled={analyzing || atLimit}>
            <PlusIcon data-icon="inline-start" />
            Add another note
          </Button>
        </div>
      </form>

      <div>
        <Button size="lg" className="min-w-55 mb-4" disabled={!canAnalyze} onClick={onAnalyze}>
          <SparklesIcon data-icon="inline-start" />
          {analyzing
            ? 'Analyzing…'
            : `Analyze ${validNotes.length} note${validNotes.length === 1 ? '' : 's'}`}
        </Button>
      </div>
    </div>
  );
}
