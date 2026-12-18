'use client';

import { DocumentsAnalysisProgress } from '../documents/DocumentsAnalysisProgress';
import type { AnalysisStepState } from '../documents/documentsTypes';

export type NotesAnalysisProgressProps = {
  steps: AnalysisStepState[];
  noteCount: number;
  progressLabel?: string | null;
};

export function NotesAnalysisProgress({
  steps,
  noteCount,
  progressLabel,
}: NotesAnalysisProgressProps) {
  return (
    <DocumentsAnalysisProgress
      steps={steps}
      fileCount={noteCount}
      fileProgressLabel={progressLabel}
    />
  );
}
