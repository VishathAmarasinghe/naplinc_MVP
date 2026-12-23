'use client';

import * as React from 'react';
import { PostTemplateSharedSettingsPanel } from '../PostTemplateSharedSettings';
import { PostTemplateSettingLabel } from '../PostTemplateSettingLabel';
import { TemplateGradientTextarea } from '../TemplateGradientTextarea';
import type { PostTemplateSharedSettings } from '../types';
import type { RecentLearningFormState } from './recentLearningTypes';
import type { RecentLearningValidation } from './recentLearningValidation';
import { SparklesIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

const LEARNED_PROMPT = 'What changed in your thinking? Share the insight in your own words.';
const LEARNED_EXAMPLE = `I used to think more features meant more retention. After talking to 12 churned users, I learned they left because onboarding never showed the core workflow — not because we lacked bells and whistles.`;

export type RecentLearningFormProps = {
  form: RecentLearningFormState;
  settings: PostTemplateSharedSettings;
  validation: RecentLearningValidation;
  onFormChange: (next: RecentLearningFormState) => void;
  onSettingsChange: (next: PostTemplateSharedSettings) => void;
  onGenerate: () => void;
  generateDisabled: boolean;
  historyPanel?: React.ReactNode;
};

export function RecentLearningForm({
  form,
  settings,
  validation,
  onFormChange,
  onSettingsChange,
  onGenerate,
  generateDisabled,
  historyPanel,
}: RecentLearningFormProps) {
  const patch = (partial: Partial<RecentLearningFormState>) => {
    onFormChange({ ...form, ...partial });
  };

  const settingsPanel = (
    <PostTemplateSharedSettingsPanel value={settings} onChange={onSettingsChange} />
  );

  return (
    <div className="w-full">
      <div className="flex flex-col gap-2 mb-5 items-start text-left w-full">
        <h1 className="text-xl tracking-tight font-medium">Share Your Recent Learning</h1>
        <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
          Turn something you just learned into a story-driven LinkedIn post.
        </p>
      </div>

      <div className="w-full">
        <div className="flex flex-col @4xl/page:flex-row gap-6 @6xl/page:gap-8 @4xl/page:items-start w-full">
          <div className="grid min-w-0 flex-1 grid-cols-1 gap-6 @min-[100rem]/page:grid-cols-2">
            <TemplateGradientTextarea
              sectionTitle="What You Learned"
              value={form.whatYouLearned}
              onChange={(v) => patch({ whatYouLearned: v })}
              prompt={LEARNED_PROMPT}
              example={LEARNED_EXAMPLE}
              ariaLabel="What you learned"
              minHeight={220}
              error={Boolean(validation.errors.whatYouLearned)}
              helperText={
                validation.errors.whatYouLearned ||
                'Lead with the insight — we will shape it into a story → lesson post.'
              }
            />

            <div className="rounded-xl border bg-card text-card-foreground p-4 sm:p-5 shadow-none">
              <p className="text-xs mb-3 font-semibold uppercase text-left">How You Learned It</p>
              <PostTemplateSettingLabel>Context</PostTemplateSettingLabel>
              <Field data-invalid={Boolean(validation.errors.howYouLearnedIt)}>
                <Input
                  aria-invalid={Boolean(validation.errors.howYouLearnedIt)}
                  placeholder="e.g. User interviews, a course, a failed launch, a mentor conversation"
                  value={form.howYouLearnedIt}
                  onChange={(e) => patch({ howYouLearnedIt: e.target.value })}
                />
                <FieldError>{validation.errors.howYouLearnedIt}</FieldError>
              </Field>
            </div>

            <div className="rounded-xl border bg-card text-card-foreground p-4 sm:p-5 shadow-none">
              <h6 className="text-base font-medium mb-4 text-left">Optional Details</h6>
              <div className="flex flex-col gap-4">
                <div>
                  <PostTemplateSettingLabel>Why it matters</PostTemplateSettingLabel>
                  <Field data-invalid={Boolean(validation.errors.whyItMatters)}>
                    <Textarea
                      rows={2}
                      aria-invalid={Boolean(validation.errors.whyItMatters)}
                      placeholder="Why should your audience care?"
                      value={form.whyItMatters}
                      onChange={(e) => patch({ whyItMatters: e.target.value })}
                    />
                    <FieldError>{validation.errors.whyItMatters}</FieldError>
                  </Field>
                </div>
                <div>
                  <PostTemplateSettingLabel>Advice for others</PostTemplateSettingLabel>
                  <Field data-invalid={Boolean(validation.errors.adviceForReader)}>
                    <Textarea
                      rows={2}
                      aria-invalid={Boolean(validation.errors.adviceForReader)}
                      placeholder="One practical takeaway they can apply"
                      value={form.adviceForReader}
                      onChange={(e) => patch({ adviceForReader: e.target.value })}
                    />
                    <FieldError>{validation.errors.adviceForReader}</FieldError>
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
