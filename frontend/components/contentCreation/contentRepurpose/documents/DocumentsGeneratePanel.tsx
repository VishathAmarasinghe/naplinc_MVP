'use client';

import * as React from 'react';
import type { DocumentGenerateSettings, PostBrief } from './documentsTypes';
import { DocumentsGenerateSettingsFields } from './DocumentsGenerateSettingsFields';
import { RepurposeGenerateBriefSummary } from '../shared/RepurposeGenerateBriefSummary';
import { SparklesIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

export type DocumentsGeneratePanelProps = {
  instruction: string;
  intent: string;
  settings: DocumentGenerateSettings;
  onInstructionChange: (value: string) => void;
  onIntentChange: (value: string) => void;
  onSettingsChange: (settings: DocumentGenerateSettings) => void;
  onGenerate: () => void;
  generateDisabled?: boolean;
  generateLabel?: string;
  brief?: PostBrief;
  /** Left content + right settings on large screens. */
  splitLayout?: boolean;
};

export function DocumentsGeneratePanel({
  instruction,
  intent,
  settings,
  onInstructionChange,
  onIntentChange,
  onSettingsChange,
  onGenerate,
  generateDisabled = false,
  generateLabel = 'Generate Post',
  brief,
  splitLayout = false,
}: DocumentsGeneratePanelProps) {
  const generateButton = (
    <div className="shrink-0">
      <Button
        size="lg"
        className="min-w-50"
        disabled={generateDisabled || !instruction.trim()}
        onClick={onGenerate}
      >
        <SparklesIcon data-icon="inline-start" />
        {generateLabel}
      </Button>
    </div>
  );

  const instructionBlock = (
    <div className="border text-card-foreground p-5 sm:p-6 rounded-xl bg-card">
      <h6 className="text-base font-medium mb-4 text-left">Your instruction</h6>
      <Textarea
        rows={splitLayout ? 8 : 4}
        placeholder="e.g. Write a LinkedIn post about key insights for founders"
        value={instruction}
        onChange={(e) => onInstructionChange(e.target.value)}
      />
    </div>
  );

  const settingsBlock = (
    <DocumentsGenerateSettingsFields
      intent={intent}
      settings={settings}
      onIntentChange={onIntentChange}
      onSettingsChange={onSettingsChange}
    />
  );

  if (!splitLayout) {
    return (
      <div className="flex flex-col gap-6">
        {brief ? <RepurposeGenerateBriefSummary brief={brief} /> : null}
        {instructionBlock}
        {generateButton}
        {settingsBlock}
      </div>
    );
  }

  return (
    <div className="flex flex-col @4xl/page:flex-row gap-6 @4xl/page:items-start w-full">
      <div className="flex-1 min-w-0 flex flex-col gap-6">
        {brief ? <RepurposeGenerateBriefSummary brief={brief} /> : null}
        {instructionBlock}
        {generateButton}
      </div>

      <div className="w-full @4xl/page:w-80 @6xl/page:w-100 @min-[100rem]/page:w-120 shrink-0 @4xl/page:sticky @4xl/page:top-6 @4xl/page:self-start">
        {settingsBlock}
      </div>
    </div>
  );
}
