'use client';

import * as React from 'react';
import type {
  DocumentChatMessage,
  DocumentUnderstanding,
  PostBrief,
} from '../documents/documentsTypes';
import type { PostBriefItemKind } from '../documents/documentsTypes';
import {
  RepurposeIntelligenceHero,
  type RepurposeIntelligenceSource,
} from './RepurposeIntelligenceHero';
import { DocumentsUnderstandingDashboard } from '../documents/DocumentsUnderstandingDashboard';
import { DocumentsChatPanel } from '../documents/DocumentsChatPanel';
import type { DocumentsChatSendOptions } from '../documents/DocumentsChatPanel';
import { DocumentsPostBriefSidebar } from '../documents/DocumentsPostBriefSidebar';
import { ArrowLeftIcon, InfoIcon, TriangleAlertIcon, XIcon } from 'lucide-react';
import { Alert, AlertAction, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type SessionFileParseIssue = {
  filename: string;
  parseError: string | null;
};

const PHASE_COPY: Record<
  RepurposeIntelligenceSource,
  {
    title: string;
    subtitle: string;
    sourceCountLabel: (n: number) => string;
    startOverChip: string;
    startOverButton: string;
    backAria: string;
    orientation?: string;
  }
> = {
  documents: {
    title: 'Document intelligence',
    subtitle:
      'Explore AI insights, chat with your documents, and build your post brief before generating.',
    sourceCountLabel: (n) => `${n} document${n === 1 ? '' : 's'}`,
    startOverChip: 'Upload different documents',
    startOverButton: 'Upload different',
    backAria: 'Upload different documents',
    orientation:
      'Review themes and insights below, add items to your live post brief, then generate your LinkedIn post.',
  },
  web: {
    title: 'Web content intelligence',
    subtitle: 'Explore insights from your pages, refine your brief, and generate a LinkedIn post.',
    sourceCountLabel: (n) => `${n} page${n === 1 ? '' : 's'}`,
    startOverChip: 'Analyze different URLs',
    startOverButton: 'Change URLs',
    backAria: 'Analyze different URLs',
    orientation:
      'Review themes and insights below, add items to your live post brief, then generate your LinkedIn post.',
  },
  notes: {
    title: 'Notes intelligence',
    subtitle: 'Explore insights from your notes, refine your brief, and generate a LinkedIn post.',
    sourceCountLabel: (n) => `${n} note${n === 1 ? '' : 's'}`,
    startOverChip: 'Add different notes',
    startOverButton: 'Change notes',
    backAria: 'Add different notes',
    orientation:
      'Review themes and insights below, add items to your live post brief, then generate your LinkedIn post.',
  },
};

export type RepurposeIntelligencePhaseProps = {
  sourceType: RepurposeIntelligenceSource;
  understanding: DocumentUnderstanding;
  sourceCount: number;
  failedFiles?: SessionFileParseIssue[];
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

export function RepurposeIntelligencePhase({
  sourceType,
  understanding,
  sourceCount,
  failedFiles = [],
  showOrientation = false,
  onDismissOrientation,
  brief,
  noteDraft,
  onNoteDraftChange,
  onAddToBrief,
  onAddNoteToBrief,
  onRemoveBriefItem,
  onClearBriefDirection,
  onContinueToGenerate,
  onStartOver,
  chatMessages,
  chatLoading,
  onChatSend,
  onAddChatToBrief,
  fullscreen = false,
}: RepurposeIntelligencePhaseProps) {
  const copy = PHASE_COPY[sourceType];
  const briefRef = React.useRef<HTMLDivElement>(null);
  const chatRef = React.useRef<HTMLDivElement>(null);

  const scrollToBrief = () => {
    briefRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToChat = () => {
    chatRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const alertsBlock = (
    <>
      {showOrientation && copy.orientation && onDismissOrientation ? (
        <Alert variant="info" className="mb-4">
          <InfoIcon />
          <AlertDescription>{copy.orientation}</AlertDescription>
          <AlertAction>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Dismiss"
              onClick={onDismissOrientation}
            >
              <XIcon />
            </Button>
          </AlertAction>
        </Alert>
      ) : null}
      {failedFiles.length > 0 ? (
        <Alert variant="warning" className="mb-4">
          <TriangleAlertIcon />
          <AlertDescription>
            {failedFiles.length === 1
              ? `1 file could not be parsed and was excluded from analysis: ${failedFiles[0]!.filename}`
              : `${failedFiles.length} files could not be parsed and were excluded from analysis.`}
            {failedFiles.some((f) => f.parseError) ? (
              <span className="text-sm block mt-1">
                {failedFiles
                  .filter((f) => f.parseError)
                  .map((f) => `${f.filename}: ${f.parseError}`)
                  .join(' · ')}
              </span>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
    </>
  );

  const leftColumn = (
    <div className={cn('flex-1 min-w-0 flex flex-col gap-6', fullscreen && 'pr-1')}>
      <RepurposeIntelligenceHero
        sourceType={sourceType}
        understanding={understanding}
        sourceCount={sourceCount}
        onScrollToBrief={scrollToBrief}
        onScrollToChat={scrollToChat}
        onViewSources={onStartOver}
      />

      <div
        className={cn('flex flex-col', fullscreen && 'min-h-105 sm:min-h-120 @4xl/page:min-h-140')}
        ref={chatRef}
      >
        <DocumentsChatPanel
          messages={chatMessages}
          isAssistantTyping={chatLoading}
          brief={brief}
          onSend={onChatSend}
          onAddToBrief={onAddChatToBrief}
          fillHeight={fullscreen}
          sourceType={sourceType}
        />
      </div>

      <DocumentsUnderstandingDashboard
        understanding={understanding}
        brief={brief}
        onAddToBrief={onAddToBrief}
      />
    </div>
  );

  const mainColumns = (
    <div className="flex flex-col @4xl/page:flex-row gap-6 @4xl/page:items-start">
      {leftColumn}

      <div
        className={cn(
          'w-full @4xl/page:w-80 @6xl/page:w-100 @min-[100rem]/page:w-120 shrink-0 flex flex-col',
          fullscreen &&
            '@4xl/page:sticky @4xl/page:top-0 @4xl/page:self-start @4xl/page:max-h-[calc(100vh_-_48px)]',
        )}
        ref={briefRef}
      >
        <DocumentsPostBriefSidebar
          brief={brief}
          noteDraft={noteDraft}
          onNoteDraftChange={onNoteDraftChange}
          onAddNote={onAddNoteToBrief}
          onRemoveItem={onRemoveBriefItem}
          onClearDirection={onClearBriefDirection}
          onContinue={onContinueToGenerate}
          stretch={fullscreen}
        />
      </div>
    </div>
  );

  if (!fullscreen) {
    return (
      <div className="w-full max-w-full">
        <div className="flex gap-4 items-start justify-between mb-4">
          <div>
            <h1 className="text-xl tracking-tight font-medium">{copy.title}</h1>
            <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{copy.subtitle}</p>
          </div>
          <Badge variant="outline" className="shrink-0 hidden sm:flex">
            {copy.sourceCountLabel(sourceCount)}
          </Badge>
        </div>
        {alertsBlock}
        <div className="flex flex-wrap gap-2 mb-5">
          <Badge variant="outline" render={<button type="button" onClick={onStartOver} />}>
            {copy.startOverChip}
          </Badge>
        </div>
        {mainColumns}
      </div>
    );
  }

  return (
    <div className="page-gutter w-full min-h-full flex flex-col py-4 sm:py-6 pb-8 sm:pb-10">
      <div className="flex gap-2 items-center justify-between mb-4">
        <div className="flex gap-2 items-center min-w-0">
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            aria-label={copy.backAria}
            onClick={onStartOver}
          >
            <ArrowLeftIcon />
          </Button>
          <div className="min-w-0">
            <h6 className="text-base truncate font-semibold">{copy.title}</h6>
            <span className="text-xs truncate text-muted-foreground">
              {copy.sourceCountLabel(sourceCount)} analyzed
            </span>
          </div>
        </div>
        <Button variant="outline" size="sm" className="shrink-0" onClick={onStartOver}>
          {copy.startOverButton}
        </Button>
      </div>

      {alertsBlock}

      {mainColumns}
    </div>
  );
}
