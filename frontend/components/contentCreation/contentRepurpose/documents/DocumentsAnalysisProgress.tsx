'use client';

import * as React from 'react';
import { Box, Paper, Typography } from '@mui/material';
import { FileSearch, Layers, Lightbulb, Network, Scissors } from 'lucide-react';
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
  ChainOfThoughtStep,
} from '@/components/ai/chain-of-thought';
import { Loader } from '@/components/ai/loader';
import { Shimmer } from '@/components/ai/shimmer';
import { useNaplincAiTokenScope } from '@/components/contentCreation/conversation/useNaplincAiTokenScope';
import { RepurposeAnalyzeAsyncNotice } from '../shared/RepurposeAnalyzeAsyncNotice';
import type { AnalysisStepId, AnalysisStepState } from './documentsTypes';

const STEP_ICONS: Record<AnalysisStepId, typeof FileSearch> = {
  processing: FileSearch,
  chunking: Scissors,
  themes: Layers,
  insights: Lightbulb,
  knowledge: Network,
};

export type DocumentsAnalysisProgressProps = {
  steps: AnalysisStepState[];
  fileCount: number;
  /** Per-file ReAct analysis progress from SSE detail */
  fileProgressLabel?: string | null;
};

export function DocumentsAnalysisProgress({
  steps,
  fileCount,
  fileProgressLabel,
}: DocumentsAnalysisProgressProps) {
  const tokenScope = useNaplincAiTokenScope();

  return (
    <Box className={tokenScope} sx={{ maxWidth: 640 }}>
      <Paper variant="outlined" sx={{ p: { xs: 2.5, sm: 3 }, borderRadius: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, mb: 3 }}>
          <Loader size={32} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 0.5 }}>
              Building your content intelligence layer
            </Typography>
            <Shimmer className="text-sm text-muted-foreground">
              {fileProgressLabel ??
                `Analyzing ${fileCount} document${fileCount === 1 ? '' : 's'}…`}
            </Shimmer>
          </Box>
        </Box>

        <ChainOfThought defaultOpen>
          <ChainOfThoughtHeader>Document analysis</ChainOfThoughtHeader>
          <ChainOfThoughtContent>
            {steps.map((step) => {
              const Icon = STEP_ICONS[step.id];
              return (
                <ChainOfThoughtStep
                  key={step.id}
                  icon={Icon}
                  label={step.label}
                  description={step.description}
                  status={step.status}
                />
              );
            })}
          </ChainOfThoughtContent>
        </ChainOfThought>
      </Paper>
      <RepurposeAnalyzeAsyncNotice subjectLabel="documents" />
    </Box>
  );
}
