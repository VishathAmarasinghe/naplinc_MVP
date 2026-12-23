'use client';

import * as React from 'react';
import { PostTemplateSharedSettingsPanel } from '../PostTemplateSharedSettings';
import { PostTemplateSettingLabel } from '../PostTemplateSettingLabel';
import { TemplateGradientTextarea } from '../TemplateGradientTextarea';
import type { PostTemplateSharedSettings } from '../types';
import type { ToolLoveFormState } from './toolLoveTypes';
import type { ToolLoveValidation } from './toolLoveValidation';
import { SparklesIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

const HOW_USE_PROMPT = 'Walk through how you use this tool in your workflow.';
const HOW_USE_EXAMPLE = `I use Notion AI inside our weekly planning doc:
• Summarize customer interview notes into themes
• Turn themes into experiment ideas
• Draft LinkedIn hooks from winning experiments

It saves me ~2 hours every Monday.`;

export type ToolLoveFormProps = {
  form: ToolLoveFormState;
  settings: PostTemplateSharedSettings;
  validation: ToolLoveValidation;
  onFormChange: (next: ToolLoveFormState) => void;
  onSettingsChange: (next: PostTemplateSharedSettings) => void;
  onGenerate: () => void;
  generateDisabled: boolean;
  historyPanel?: React.ReactNode;
};

export function ToolLoveForm({
  form,
  settings,
  validation,
  onFormChange,
  onSettingsChange,
  onGenerate,
  generateDisabled,
  historyPanel,
}: ToolLoveFormProps) {
  const patch = (partial: Partial<ToolLoveFormState>) => {
    onFormChange({ ...form, ...partial });
  };

  const settingsPanel = (
    <PostTemplateSharedSettingsPanel value={settings} onChange={onSettingsChange} />
  );

  return (
    <div className="w-full">
      <div className="flex flex-col gap-2 mb-5 items-start text-left w-full">
        <h1 className="text-xl tracking-tight font-medium">Share A Tool You Love</h1>
        <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
          Explain why a tool is useful and how you use it in a practical LinkedIn post.
        </p>
      </div>

      <div className="w-full">
        <div className="flex flex-col @4xl/page:flex-row gap-6 @6xl/page:gap-8 @4xl/page:items-start w-full">
          <div className="grid min-w-0 flex-1 grid-cols-1 gap-6 @min-[100rem]/page:grid-cols-2">
            <div className="rounded-xl border bg-card text-card-foreground p-4 sm:p-5 shadow-none">
              <p className="text-xs mb-3 font-semibold uppercase text-left">Tool Details</p>
              <div className="flex flex-col gap-4">
                <div>
                  <PostTemplateSettingLabel>Tool name</PostTemplateSettingLabel>
                  <Field data-invalid={Boolean(validation.errors.toolName)}>
                    <Input
                      aria-invalid={Boolean(validation.errors.toolName)}
                      placeholder="e.g. Notion, Figma, Cursor"
                      value={form.toolName}
                      onChange={(e) => patch({ toolName: e.target.value })}
                    />
                    <FieldError>{validation.errors.toolName}</FieldError>
                  </Field>
                </div>
                <div>
                  <PostTemplateSettingLabel>What it does</PostTemplateSettingLabel>
                  <Field data-invalid={Boolean(validation.errors.whatItDoes)}>
                    <Textarea
                      rows={2}
                      aria-invalid={Boolean(validation.errors.whatItDoes)}
                      placeholder="One or two sentences on the core value"
                      value={form.whatItDoes}
                      onChange={(e) => patch({ whatItDoes: e.target.value })}
                    />
                    <FieldError>{validation.errors.whatItDoes}</FieldError>
                  </Field>
                </div>
              </div>
            </div>

            <TemplateGradientTextarea
              sectionTitle="How You Use It"
              value={form.howYouUseIt}
              onChange={(v) => patch({ howYouUseIt: v })}
              prompt={HOW_USE_PROMPT}
              example={HOW_USE_EXAMPLE}
              ariaLabel="How you use it"
              minHeight={220}
              error={Boolean(validation.errors.howYouUseIt)}
              helperText={
                validation.errors.howYouUseIt ||
                'Be specific — workflows, use cases, or bullet points work well.'
              }
            />

            <div className="rounded-xl border bg-card text-card-foreground p-4 sm:p-5 shadow-none">
              <h6 className="text-base font-medium mb-4 text-left">Optional Details</h6>
              <div className="flex flex-col gap-4">
                <div>
                  <PostTemplateSettingLabel>Who should try it</PostTemplateSettingLabel>
                  <Field data-invalid={Boolean(validation.errors.whoShouldTryIt)}>
                    <Input
                      aria-invalid={Boolean(validation.errors.whoShouldTryIt)}
                      placeholder="e.g. Solo founders juggling content and product"
                      value={form.whoShouldTryIt}
                      onChange={(e) => patch({ whoShouldTryIt: e.target.value })}
                    />
                    <FieldError>{validation.errors.whoShouldTryIt}</FieldError>
                  </Field>
                </div>
                <div>
                  <PostTemplateSettingLabel>Honest limitation</PostTemplateSettingLabel>
                  <Field data-invalid={Boolean(validation.errors.limitation)}>
                    <Input
                      aria-invalid={Boolean(validation.errors.limitation)}
                      placeholder="e.g. Steeper learning curve for non-technical teams"
                      value={form.limitation}
                      onChange={(e) => patch({ limitation: e.target.value })}
                    />
                    <FieldError>{validation.errors.limitation}</FieldError>
                  </Field>
                </div>
                <div>
                  <PostTemplateSettingLabel>Call to action</PostTemplateSettingLabel>
                  <Field data-invalid={Boolean(validation.errors.cta)}>
                    <Input
                      aria-invalid={Boolean(validation.errors.cta)}
                      placeholder="e.g. What tool could you not live without?"
                      value={form.cta}
                      onChange={(e) => patch({ cta: e.target.value })}
                    />
                    <FieldError>{validation.errors.cta}</FieldError>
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
