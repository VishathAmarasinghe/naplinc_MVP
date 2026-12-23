'use client';

import * as React from 'react';
import type { DocumentGenerateSettings, PostBrief } from './webContentTypes';
import { DocumentsGeneratePanel } from '../documents/DocumentsGeneratePanel';
import { ArrowLeftIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type WebContentGenerateStepProps = {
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
};

export function WebContentGenerateStep({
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
}: WebContentGenerateStepProps) {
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
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Back to web content intelligence"
            onClick={onBack}
          >
            <ArrowLeftIcon />
          </Button>
        ) : (
          <Button variant="ghost" onClick={onBack}>
            <ArrowLeftIcon data-icon="inline-start" />
            Back to web content intelligence
          </Button>
        )}
      </div>

      <h1 className={cn('mb-1 font-semibold tracking-tight', fullscreen ? 'text-base' : 'text-xl')}>
        Generate LinkedIn post
      </h1>
      <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
        Your brief and instruction are on the left. Use Generate there after adjusting settings on
        the right.
      </p>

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
