'use client';

import * as React from 'react';
import { NOTES_BODY_PLACEHOLDER, NOTES_MAX_CHARS } from './notesConstants';
import type { NotesInputItem } from './notesTypes';
import { XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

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
  const showPlaceholder = !note.body.trim();

  return (
    <div className="border text-card-foreground p-4 sm:p-4.5 rounded-xl bg-card">
      <div className="flex items-start justify-between gap-2 mb-3">
        <p className="text-xs font-semibold uppercase text-muted-foreground">Note {index + 1}</p>
        {canRemove ? (
          <Button
            variant="ghost"
            size="icon-sm"
            className="-mt-1 -mr-1"
            aria-label={`Remove note ${index + 1}`}
            onClick={onRemove}
            disabled={disabled}
          >
            <XIcon />
          </Button>
        ) : null}
      </div>

      <Field className="mb-3">
        <FieldLabel htmlFor="title-optional">Title (optional)</FieldLabel>
        <Input
          id="title-optional"
          placeholder="e.g. Product brainstorm, Q1 meeting notes"
          value={note.title}
          onChange={(e) => onChange({ title: e.target.value })}
          disabled={disabled}
        />
      </Field>

      <div className="grid rounded-lg border border-primary/10 bg-primary/5 min-h-40">
        {showPlaceholder ? (
          <p className="text-muted-foreground pointer-events-none col-start-1 row-start-1 px-4 py-3.5 text-base text-left">
            {NOTES_BODY_PLACEHOLDER}
          </p>
        ) : null}
        <textarea
          className="z-1 col-start-1 row-start-1 block size-full min-h-40 max-h-90 p-4 border-0 outline-none resize-y bg-transparent text-foreground text-base leading-relaxed"
          value={note.body}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
            onChange({ body: e.target.value.slice(0, NOTES_MAX_CHARS) })
          }
          disabled={disabled}
          aria-label={`Note ${index + 1} content`}
          placeholder={showPlaceholder ? undefined : NOTES_BODY_PLACEHOLDER}
        />
      </div>

      <span className="text-xs text-muted-foreground mt-1.5 block text-right">
        {note.body.length.toLocaleString()} / {NOTES_MAX_CHARS.toLocaleString()}
      </span>
    </div>
  );
}
