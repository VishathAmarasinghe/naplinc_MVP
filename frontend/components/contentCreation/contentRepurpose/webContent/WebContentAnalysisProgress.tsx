'use client';

import * as React from 'react';
import { Globe, Layers, Lightbulb, Network, Scissors, Download } from 'lucide-react';
import {
  ChainOfThought,
  ChainOfThoughtContent,
  ChainOfThoughtHeader,
  ChainOfThoughtStep,
} from '@/components/ai/chain-of-thought';
import { Loader } from '@/components/ai/loader';
import { Shimmer } from '@/components/ai/shimmer';
import { RepurposeAnalyzeAsyncNotice } from '../shared/RepurposeAnalyzeAsyncNotice';
import type { WebAnalysisStepId, WebAnalysisStepState } from './webContentTypes';
import { cn } from '@/lib/utils';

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
  return (
    <div className={cn('max-w-160')}>
      <div className="border bg-card text-card-foreground p-5 sm:p-6 rounded-xl">
        <div className="flex items-start gap-4 mb-6">
          <Loader size={32} />
          <div className="flex-1 min-w-0">
            <h6 className="text-base font-medium mb-1">
              Building your web content intelligence layer
            </h6>
            <Shimmer className="text-sm text-muted-foreground">
              {progressLabel ?? `Analyzing ${urlCount} page${urlCount === 1 ? '' : 's'}…`}
            </Shimmer>
          </div>
        </div>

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
      </div>
      <RepurposeAnalyzeAsyncNotice subjectLabel="web pages" />
    </div>
  );
}
