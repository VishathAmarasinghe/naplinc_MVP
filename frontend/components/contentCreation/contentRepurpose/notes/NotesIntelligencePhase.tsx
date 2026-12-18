'use client';

import type {
  DocumentChatMessage,
  DocumentUnderstanding,
  PostBrief,
  PostBriefItemKind,
} from './notesTypes';
import type { DocumentsChatSendOptions } from '../documents/DocumentsChatPanel';
import { RepurposeIntelligencePhase } from '../shared/RepurposeIntelligencePhase';
import type { SessionFileParseIssue } from '../shared/RepurposeIntelligencePhase';

export type NotesIntelligencePhaseProps = {
  understanding: DocumentUnderstanding;
  noteCount: number;
  failedNotes?: SessionFileParseIssue[];
  showOrientation?: boolean;
  onDismissOrientation?: () => void;
  brief: PostBrief;
  noteDraft: string;
  onNoteDraftChange: (value: string) => void;
  onAddToBrief: (kind: PostBriefItemKind, text: string, sourceLabel: string) => void;
  onAddNoteToBrief: () => void;
  onRemoveBriefItem: (id: string) => void;
  onClearBriefDirection: () => void;
  onContinueToGenerate: () => void;
  onStartOver: () => void;
  chatMessages: DocumentChatMessage[];
  chatLoading: boolean;
  onChatSend: (text: string, options?: DocumentsChatSendOptions) => void;
  onAddChatToBrief: (text: string, sourceLabel: string) => void;
  fullscreen?: boolean;
};

export function NotesIntelligencePhase(props: NotesIntelligencePhaseProps) {
  const {
    noteCount,
    failedNotes,
    ...rest
  } = props;

  return (
    <RepurposeIntelligencePhase
      sourceType="notes"
      sourceCount={noteCount}
      failedFiles={failedNotes}
      {...rest}
    />
  );
}
