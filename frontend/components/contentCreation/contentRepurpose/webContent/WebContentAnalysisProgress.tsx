'use client';

import * as React from 'react';
import { Box, Paper, Typography } from '@mui/material';
import { Globe, Layers, Lightbulb, Network, Scissors, Download } from 'lucide-react';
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
import type { WebAnalysisStepId, WebAnalysisStepState } from './webContentTypes';

const STEP_ICONS: Record<WebAnalysisStepId, typeof Globe> = {
  fetching: Download,
  extracting: Scissors,
  structuring: Layers,
  themes: Globe,
  insights: Lightbulb,
  knowledge: Network,
};

export type WebContentAnalysisProgressProps = {
  steps: WebAnalysisStepState[];
  urlCount: number;
  progressLabel?: string | null;
};

export function WebContentAnalysisProgress({
  steps,
  urlCount,
  progressLabel,
}: WebContentAnalysisProgressProps) {
  const tokenScope = useNaplincAiTokenScope();

  return (
    <Box className={tokenScope} sx={{ maxWidth: 640 }}>
      <Paper variant="outlined" sx={{ p: { xs: 2.5, sm: 3 }, borderRadius: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, mb: 3 }}>
          <Loader size={32} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 0.5 }}>
              Building your web content intelligence layer
            </Typography>
            <Shimmer className="text-sm text-muted-foreground">
              {progressLabel ??
                `Analyzing ${urlCount} page${urlCount === 1 ? '' : 's'}…`}
            </Shimmer>
          </Box>
        </Box>

        <ChainOfThought defaultOpen>
          <ChainOfThoughtHeader>Web page analysis</ChainOfThoughtHeader>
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
      <RepurposeAnalyzeAsyncNotice subjectLabel="web pages" />
    </Box>
  );
}
