'use client';

import * as React from 'react';
import type { DocumentGenerateSettings, PostBrief } from './documentsTypes';
import { DocumentsGeneratePanel } from './DocumentsGeneratePanel';
import { ArrowLeftIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type DocumentsGenerateStepProps = {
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
  backLabel?: string;
  pageSubtitle?: string;
};

export function DocumentsGenerateStep({
  brief,
  instruction,
  intent,
  settings,
  onBack,
  onInstructionChange,
  onIntentChange,
  onSettingsChange,
  onGenerate,
  fullscreen = false,
  backLabel = 'Back to document intelligence',
  pageSubtitle = 'Your post brief is on the left. Adjust settings on the right, then generate.',
}: DocumentsGenerateStepProps) {
  return (
    <div
      className={cn(
        fullscreen
          ? 'w-full max-w-full block p-4 sm:p-6 pb-8 sm:pb-10'
          : 'w-full max-w-full md:max-w-[min(1180px,calc(100vw_-_160px))] mx-0 lg:mx-auto',
      )}
    >
      <div className="flex gap-2 items-center mb-4 shrink-0">
        {fullscreen ? (
          <Button variant="ghost" size="icon-sm" aria-label={backLabel} onClick={onBack}>
            <ArrowLeftIcon />
          </Button>
        ) : (
          <Button variant="ghost" onClick={onBack}>
            <ArrowLeftIcon data-icon="inline-start" />
            {backLabel}
          </Button>
        )}
      </div>

      <h1 className={cn('mb-1 font-semibold tracking-tight', fullscreen ? 'text-base' : 'text-xl')}>
        Generate LinkedIn post
      </h1>
      <p className="text-sm text-muted-foreground mb-6 leading-relaxed">{pageSubtitle}</p>

      <DocumentsGeneratePanel
        brief={brief}
        instruction={instruction}
        intent={intent}
        settings={settings}
        onInstructionChange={onInstructionChange}
        onIntentChange={onIntentChange}
        onSettingsChange={onSettingsChange}
        onGenerate={onGenerate}
        splitLayout={fullscreen}
      />
    </div>
  );
}
