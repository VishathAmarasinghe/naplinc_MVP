'use client';

import type { DocumentGenerateSettings, PostBrief } from './notesTypes';
import { DocumentsGenerateStep } from '../documents/DocumentsGenerateStep';

export type NotesGenerateStepProps = {
  brief: PostBrief;
  instruction: string;
  intent: string;
  settings: DocumentGenerateSettings;
  onBack: () => void;
  onInstructionChange: (value: string) => void;
  onIntentChange: (value: string) => void;
  onSettingsChange: (settings: DocumentGenerateSettings) => void;
  onGenerate: () => void;
  fullscreen?: boolean;
};

export function NotesGenerateStep({
  onBack,
  fullscreen,
  ...rest
}: NotesGenerateStepProps) {
  return (
    <DocumentsGenerateStep
      {...rest}
      fullscreen={fullscreen}
      onBack={onBack}
      backLabel="Back to notes intelligence"
      pageSubtitle="Your brief and instruction are on the left. Adjust settings on the right, then generate."
    />
  );
}
