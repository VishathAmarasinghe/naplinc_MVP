'use client';

import * as React from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  IconButton,
  Stack,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import type {
  DocumentChatMessage,
  DocumentUnderstanding,
  PostBrief,
} from '../documents/documentsTypes';
import type { PostBriefItemKind } from '../documents/documentsTypes';
import { RepurposeIntelligenceHero, type RepurposeIntelligenceSource } from './RepurposeIntelligenceHero';
import { DocumentsUnderstandingDashboard } from '../documents/DocumentsUnderstandingDashboard';
import { DocumentsChatPanel } from '../documents/DocumentsChatPanel';
import type { DocumentsChatSendOptions } from '../documents/DocumentsChatPanel';
import { DocumentsPostBriefSidebar } from '../documents/DocumentsPostBriefSidebar';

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
      'Review themes and insights below, add items to your live post brief on the right, then generate your LinkedIn post.',
  },
  web: {
    title: 'Web content intelligence',
    subtitle:
      'Explore insights from your pages, refine your brief, and generate a LinkedIn post.',
    sourceCountLabel: (n) => `${n} page${n === 1 ? '' : 's'}`,
    startOverChip: 'Analyze different URLs',
    startOverButton: 'Change URLs',
    backAria: 'Analyze different URLs',
    orientation:
      'Review themes and insights below, add items to your live post brief on the right, then generate your LinkedIn post.',
  },
  notes: {
    title: 'Notes intelligence',
    subtitle:
      'Explore insights from your notes, refine your brief, and generate a LinkedIn post.',
    sourceCountLabel: (n) => `${n} note${n === 1 ? '' : 's'}`,
    startOverChip: 'Add different notes',
    startOverButton: 'Change notes',
    backAria: 'Add different notes',
    orientation:
      'Review themes and insights below, add items to your live post brief on the right, then generate your LinkedIn post.',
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
        <Alert severity="info" sx={{ mb: 2 }} onClose={onDismissOrientation}>
          {copy.orientation}
        </Alert>
      ) : null}
      {failedFiles.length > 0 ? (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {failedFiles.length === 1
            ? `1 file could not be parsed and was excluded from analysis: ${failedFiles[0]!.filename}`
            : `${failedFiles.length} files could not be parsed and were excluded from analysis.`}
          {failedFiles.some((f) => f.parseError) ? (
            <Typography component="span" variant="body2" display="block" sx={{ mt: 0.5 }}>
              {failedFiles
                .filter((f) => f.parseError)
                .map((f) => `${f.filename}: ${f.parseError}`)
                .join(' · ')}
            </Typography>
          ) : null}
        </Alert>
      ) : null}
    </>
  );

  const leftColumn = (
    <Box
      sx={{
        flex: '1 1 0%',
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 3,
        ...(fullscreen ? { pr: 0.5 } : {}),
      }}
    >
      <RepurposeIntelligenceHero
        sourceType={sourceType}
        understanding={understanding}
        sourceCount={sourceCount}
        onScrollToBrief={scrollToBrief}
        onScrollToChat={scrollToChat}
        onViewSources={onStartOver}
      />

      <Box
        ref={chatRef}
        sx={{
          display: 'flex',
          flexDirection: 'column',
          ...(fullscreen
            ? {
                minHeight: { xs: 420, sm: 480, lg: 560 },
              }
            : {}),
        }}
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
      </Box>

      <DocumentsUnderstandingDashboard
        understanding={understanding}
        brief={brief}
        onAddToBrief={onAddToBrief}
      />
    </Box>
  );

  const mainColumns = (
    <Box
      sx={{
        display: 'flex',
        flexDirection: { xs: 'column', lg: 'row' },
        gap: 3,
        alignItems: { lg: 'flex-start' },
      }}
    >
      {leftColumn}

      <Box
        ref={briefRef}
        sx={{
          width: { xs: '100%', lg: 360, xl: 400 },
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          ...(fullscreen
            ? {
                position: { lg: 'sticky' },
                top: { lg: 0 },
                alignSelf: { lg: 'flex-start' },
                maxHeight: { lg: 'calc(100vh - 48px)' },
              }
            : {}),
        }}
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
      </Box>
    </Box>
  );

  if (!fullscreen) {
    return (
      <Box sx={{ width: '100%', maxWidth: '100%' }}>
        <Stack
          direction="row"
          alignItems="flex-start"
          justifyContent="space-between"
          spacing={2}
          sx={{ mb: 2 }}
        >
          <Box>
            <Typography variant="h5" component="h1" fontWeight={600} sx={{ letterSpacing: '-0.02em' }}>
              {copy.title}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, lineHeight: 1.6 }}>
              {copy.subtitle}
            </Typography>
          </Box>
          <Chip
            label={copy.sourceCountLabel(sourceCount)}
            size="small"
            variant="outlined"
            sx={{ flexShrink: 0, display: { xs: 'none', sm: 'flex' } }}
          />
        </Stack>
        {alertsBlock}
        <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mb: 2.5 }}>
          <Chip label={copy.startOverChip} onClick={onStartOver} variant="outlined" size="small" />
        </Stack>
        {mainColumns}
      </Box>
    );
  }

  return (
    <Box
      sx={{
        width: '100%',
        minHeight: '100%',
        display: 'flex',
        flexDirection: 'column',
        p: { xs: 2, sm: 3 },
        pb: { xs: 4, sm: 5 },
        boxSizing: 'border-box',
      }}
    >
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={1}
        sx={{ mb: 2 }}
      >
        <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0 }}>
          <IconButton
            size="small"
            aria-label={copy.backAria}
            onClick={onStartOver}
            sx={{ flexShrink: 0 }}
          >
            <ArrowBackIcon fontSize="small" />
          </IconButton>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" fontWeight={700} noWrap>
              {copy.title}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap>
              {copy.sourceCountLabel(sourceCount)} analyzed
            </Typography>
          </Box>
        </Stack>
        <Button
          size="small"
          variant="outlined"
          onClick={onStartOver}
          sx={{ flexShrink: 0, textTransform: 'none' }}
        >
          {copy.startOverButton}
        </Button>
      </Stack>

      {alertsBlock}

      {mainColumns}
    </Box>
  );
}
