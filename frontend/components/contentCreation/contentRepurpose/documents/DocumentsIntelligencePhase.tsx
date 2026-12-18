'use client';

import type {
  DocumentChatMessage,
  DocumentUnderstanding,
  PostBrief,
} from './documentsTypes';
import type { PostBriefItemKind } from './documentsTypes';
import type { DocumentsChatSendOptions } from './DocumentsChatPanel';
import {
  RepurposeIntelligencePhase,
  type SessionFileParseIssue,
} from '../shared/RepurposeIntelligencePhase';

export type { SessionFileParseIssue };

export type DocumentsIntelligencePhaseProps = {
  understanding: DocumentUnderstanding;
  fileCount: number;
  failedFiles?: SessionFileParseIssue[];
  showOrientation: boolean;
  onDismissOrientation: () => void;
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

export function DocumentsIntelligencePhase(props: DocumentsIntelligencePhaseProps) {
  const { fileCount, ...rest } = props;
  return (
    <RepurposeIntelligencePhase
      sourceType="documents"
      sourceCount={fileCount}
      {...rest}
    />
  );
}
