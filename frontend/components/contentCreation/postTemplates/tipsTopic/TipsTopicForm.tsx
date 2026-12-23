'use client';

import * as React from 'react';
import { PostTemplateSharedSettingsPanel } from '../PostTemplateSharedSettings';
import { PostTemplateSettingLabel } from '../PostTemplateSettingLabel';
import { TemplateGradientTextarea } from '../TemplateGradientTextarea';
import type { PostTemplateSharedSettings } from '../types';
import { TIPS_TOPIC_AUDIENCE_LEVELS, type TipsTopicFormState } from './tipsTopicTypes';
import type { TipsTopicValidation } from './tipsTopicValidation';
import { SparklesIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { OptionSelect } from '@/components/ui/option-select';

const AUDIENCE_LEVEL_OPTIONS = [
  { value: 'none' as const, label: 'None' },
  ...TIPS_TOPIC_AUDIENCE_LEVELS,
];

const TIPS_PROMPT = 'List your tips — one per line. Numbered lists work best.';
const TIPS_EXAMPLE = `1. Start with the outcome, not the tool — define what "good" looks like before you optimize.
2. Batch similar tasks into one block instead of switching contexts all day.
3. Review your week every Friday: what moved the needle vs. what felt busy?`;

export type TipsTopicFormProps = {
  form: TipsTopicFormState;
  settings: PostTemplateSharedSettings;
  validation: TipsTopicValidation;
  onFormChange: (next: TipsTopicFormState) => void;
  onSettingsChange: (next: PostTemplateSharedSettings) => void;
  onGenerate: () => void;
  generateDisabled: boolean;
  historyPanel?: React.ReactNode;
};

export function TipsTopicForm({
  form,
  settings,
  validation,
  onFormChange,
  onSettingsChange,
  onGenerate,
  generateDisabled,
  historyPanel,
}: TipsTopicFormProps) {
  const patch = (partial: Partial<TipsTopicFormState>) => {
    onFormChange({ ...form, ...partial });
  };

  const settingsPanel = (
    <PostTemplateSharedSettingsPanel value={settings} onChange={onSettingsChange} />
  );

  return (
    <div className="w-full">
      <div className="flex flex-col gap-2 mb-5 items-start text-left w-full">
        <h1 className="text-xl tracking-tight font-medium">Share Tips On A Topic</h1>
        <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
          Turn practical advice into a scannable, value-driven LinkedIn post.
        </p>
      </div>

      <div className="w-full">
        <div className="flex flex-col @4xl/page:flex-row gap-6 @6xl/page:gap-8 @4xl/page:items-start w-full">
          <div className="grid min-w-0 flex-1 grid-cols-1 gap-6 @min-[100rem]/page:grid-cols-2">
            <div className="rounded-xl border bg-card text-card-foreground p-4 sm:p-5 shadow-none">
              <p className="text-xs mb-3 font-semibold uppercase text-left">Topic</p>
              <PostTemplateSettingLabel>What are your tips about?</PostTemplateSettingLabel>
              <Field data-invalid={Boolean(validation.errors.topic)}>
                <Input
                  aria-invalid={Boolean(validation.errors.topic)}
                  placeholder="e.g. Remote team productivity, LinkedIn hooks, onboarding new hires"
                  value={form.topic}
                  onChange={(e) => patch({ topic: e.target.value })}
                />
                <FieldError>{validation.errors.topic}</FieldError>
              </Field>
            </div>

            <TemplateGradientTextarea
              sectionTitle="Your Tips"
              value={form.tips}
              onChange={(v) => patch({ tips: v })}
              prompt={TIPS_PROMPT}
              example={TIPS_EXAMPLE}
              ariaLabel="Your tips"
              minHeight={240}
              error={Boolean(validation.errors.tips)}
              helperText={
                validation.errors.tips ||
                'At least 3 tips, one per line — numbered or bulleted lists work well.'
              }
            />

            <div className="rounded-xl border bg-card text-card-foreground p-4 sm:p-5 shadow-none">
              <h6 className="text-base font-medium mb-4 text-left">Optional Details</h6>
              <div className="flex flex-col gap-4">
                <div>
                  <PostTemplateSettingLabel>Audience level</PostTemplateSettingLabel>
                  <OptionSelect
                    aria-label="Audience level"
                    className="w-full"
                    placeholder="Select level (optional)"
                    options={AUDIENCE_LEVEL_OPTIONS}
                    value={form.audienceLevel}
                    onValueChange={(level) =>
                      patch({ audienceLevel: level === 'none' ? '' : level })
                    }
                  />
                </div>
                <div>
                  <PostTemplateSettingLabel>Common mistake to avoid</PostTemplateSettingLabel>
                  <Field data-invalid={Boolean(validation.errors.mistakeToAvoid)}>
                    <Input
                      aria-invalid={Boolean(validation.errors.mistakeToAvoid)}
                      placeholder="e.g. Optimizing tools before clarifying the workflow"
                      value={form.mistakeToAvoid}
                      onChange={(e) => patch({ mistakeToAvoid: e.target.value })}
                    />
                    <FieldError>{validation.errors.mistakeToAvoid}</FieldError>
                  </Field>
                </div>
              </div>
            </div>

            <div className="border text-card-foreground p-5 sm:p-6 rounded-xl bg-card block @4xl/page:hidden">
              <h6 className="text-base font-medium mb-5 text-left">Generation Settings</h6>
              {settingsPanel}
            </div>

            <div className="col-span-full">
              <Button
                size="lg"
                className="min-w-50 mb-4"
                disabled={generateDisabled}
                onClick={onGenerate}
              >
                <SparklesIcon data-icon="inline-start" />
                Generate Post
              </Button>
            </div>

            {historyPanel ? <div className="block @4xl/page:hidden">{historyPanel}</div> : null}
          </div>

          <div className="flex-col gap-6 w-full @4xl/page:w-80 @6xl/page:w-95 @min-[100rem]/page:w-110 shrink-0 hidden @4xl/page:flex sticky top-4 self-start max-h-[calc(100svh-6rem)] overflow-auto">
            <div className="border text-card-foreground p-5 sm:p-6 rounded-xl bg-card">
              <h6 className="text-base font-medium mb-5 text-left">Generation Settings</h6>
              {settingsPanel}
            </div>
            {historyPanel}
          </div>
        </div>
      </div>
    </div>
  );
}
