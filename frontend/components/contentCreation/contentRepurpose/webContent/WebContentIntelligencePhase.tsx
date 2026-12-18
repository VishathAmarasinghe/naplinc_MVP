'use client';

import type {
  DocumentChatMessage,
  DocumentUnderstanding,
  PostBrief,
} from './webContentTypes';
import type { PostBriefItemKind } from '../documents/documentsTypes';
import type { DocumentsChatSendOptions } from '../documents/DocumentsChatPanel';
import { RepurposeIntelligencePhase } from '../shared/RepurposeIntelligencePhase';

export type WebContentIntelligencePhaseProps = {
  understanding: DocumentUnderstanding;
  urlCount: number;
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

export function WebContentIntelligencePhase({
  urlCount,
  ...rest
}: WebContentIntelligencePhaseProps) {
  return (
    <RepurposeIntelligencePhase
      sourceType="web"
      sourceCount={urlCount}
      {...rest}
    />
  );
}
