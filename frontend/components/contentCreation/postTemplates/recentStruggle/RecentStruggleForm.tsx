'use client';

import * as React from 'react';
import { PostTemplateSharedSettingsPanel } from '../PostTemplateSharedSettings';
import { PostTemplateSettingLabel } from '../PostTemplateSettingLabel';
import { TemplateGradientTextarea } from '../TemplateGradientTextarea';
import type { PostTemplateSharedSettings } from '../types';
import type { RecentStruggleFormState } from './recentStruggleTypes';
import type { RecentStruggleValidation } from './recentStruggleValidation';
import { SparklesIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, FieldError } from '@/components/ui/field';
import { Textarea } from '@/components/ui/textarea';

const STRUGGLE_PROMPT = 'What happened? Be honest — setbacks make the best stories.';
const STRUGGLE_EXAMPLE = `We spent six weeks building a feature nobody asked for.

I was convinced more options would increase activation. Usage flatlined. Support tickets went up. The team was exhausted.

The hard part wasn't the failure — it was admitting I'd optimized for my idea, not customer pain.`;

export type RecentStruggleFormProps = {
  form: RecentStruggleFormState;
  settings: PostTemplateSharedSettings;
  validation: RecentStruggleValidation;
  onFormChange: (next: RecentStruggleFormState) => void;
  onSettingsChange: (next: PostTemplateSharedSettings) => void;
  onGenerate: () => void;
  generateDisabled: boolean;
  historyPanel?: React.ReactNode;
};

export function RecentStruggleForm({
  form,
  settings,
  validation,
  onFormChange,
  onSettingsChange,
  onGenerate,
  generateDisabled,
  historyPanel,
}: RecentStruggleFormProps) {
  const patch = (partial: Partial<RecentStruggleFormState>) => {
    onFormChange({ ...form, ...partial });
  };

  const settingsPanel = (
    <PostTemplateSharedSettingsPanel value={settings} onChange={onSettingsChange} />
  );

  return (
    <div className="w-full">
      <div className="flex flex-col gap-2 mb-5 items-start text-left w-full">
        <h1 className="text-xl tracking-tight font-medium">Share A Recent Struggle</h1>
        <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
          Turn a challenge or failure into an honest, story-driven LinkedIn post.
        </p>
      </div>

      <div className="w-full">
        <div className="flex flex-col @4xl/page:flex-row gap-6 @6xl/page:gap-8 @4xl/page:items-start w-full">
          <div className="grid min-w-0 flex-1 grid-cols-1 gap-6 @min-[100rem]/page:grid-cols-2">
            <TemplateGradientTextarea
              sectionTitle="What Went Wrong"
              value={form.struggle}
              onChange={(v) => patch({ struggle: v })}
              prompt={STRUGGLE_PROMPT}
              example={STRUGGLE_EXAMPLE}
              ariaLabel="What went wrong"
              minHeight={220}
              error={Boolean(validation.errors.struggle)}
              helperText={
                validation.errors.struggle ||
                'Set the scene — context, stakes, and what did not go as planned.'
              }
            />

            <div className="rounded-xl border bg-card text-card-foreground p-4 sm:p-5 shadow-none">
              <p className="text-xs mb-3 font-semibold uppercase text-left">What You Learned</p>
              <PostTemplateSettingLabel>Lesson or takeaway</PostTemplateSettingLabel>
              <Field data-invalid={Boolean(validation.errors.whatYouLearned)}>
                <Textarea
                  rows={3}
                  aria-invalid={Boolean(validation.errors.whatYouLearned)}
                  placeholder="What would you do differently? What insight came from this?"
                  value={form.whatYouLearned}
                  onChange={(e) => patch({ whatYouLearned: e.target.value })}
                />
                <FieldError>{validation.errors.whatYouLearned}</FieldError>
              </Field>
            </div>

            <div className="rounded-xl border bg-card text-card-foreground p-4 sm:p-5 shadow-none">
              <h6 className="text-base font-medium mb-4 text-left">Optional Details</h6>
              <div className="flex flex-col gap-4">
                <div>
                  <PostTemplateSettingLabel>Before / after</PostTemplateSettingLabel>
                  <Field data-invalid={Boolean(validation.errors.beforeAfter)}>
                    <Textarea
                      rows={2}
                      aria-invalid={Boolean(validation.errors.beforeAfter)}
                      placeholder="How things changed once you applied the lesson"
                      value={form.beforeAfter}
                      onChange={(e) => patch({ beforeAfter: e.target.value })}
                    />
                    <FieldError>{validation.errors.beforeAfter}</FieldError>
                  </Field>
                </div>
                <div>
                  <PostTemplateSettingLabel>Advice for others</PostTemplateSettingLabel>
                  <Field data-invalid={Boolean(validation.errors.advice)}>
                    <Textarea
                      rows={2}
                      aria-invalid={Boolean(validation.errors.advice)}
                      placeholder="One thing you'd tell someone facing something similar"
                      value={form.advice}
                      onChange={(e) => patch({ advice: e.target.value })}
                    />
                    <FieldError>{validation.errors.advice}</FieldError>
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
