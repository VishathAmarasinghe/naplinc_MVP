'use client';

import * as React from 'react';
import { PostTemplateSharedSettingsPanel } from '../PostTemplateSharedSettings';
import { TemplateGradientTextarea } from '../TemplateGradientTextarea';
import { PostTemplateSettingLabel } from '../PostTemplateSettingLabel';
import type { PostTemplateSharedSettings } from '../types';
import type { BookLearningsFormState } from './bookLearningsTypes';
import type { BookLearningsValidation } from './bookLearningsValidation';
import { SparklesIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

const TAKEAWAYS_PROMPT = 'List 2–5 lessons from the book (one per line).';
const TAKEAWAYS_EXAMPLE = `• Small habits compound — 1% better each day adds up
• Focus on identity ("become a reader") not outcomes alone
• Environment design beats relying on willpower`;

export type BookLearningsFormProps = {
  form: BookLearningsFormState;
  settings: PostTemplateSharedSettings;
  validation: BookLearningsValidation;
  onFormChange: (next: BookLearningsFormState) => void;
  onSettingsChange: (next: PostTemplateSharedSettings) => void;
  onGenerate: () => void;
  generateDisabled: boolean;
  historyPanel?: React.ReactNode;
};

export function BookLearningsForm({
  form,
  settings,
  validation,
  onFormChange,
  onSettingsChange,
  onGenerate,
  generateDisabled,
  historyPanel,
}: BookLearningsFormProps) {
  const patch = (partial: Partial<BookLearningsFormState>) => {
    onFormChange({ ...form, ...partial });
  };

  return (
    <div className="w-full">
      <div className="flex flex-col gap-2 mb-5 items-start text-left w-full">
        <h1 className="text-xl tracking-tight font-medium">Share Your Learnings From A Book</h1>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Turn book insights into a structured LinkedIn post — not a summary essay.
        </p>
      </div>

      <div className="w-full">
        <div className="flex flex-col @4xl/page:flex-row gap-6 @6xl/page:gap-8 @4xl/page:items-start w-full">
          <div className="grid min-w-0 flex-1 grid-cols-1 gap-6 @min-[100rem]/page:grid-cols-2">
            <div className="rounded-xl border bg-card text-card-foreground p-4 sm:p-5 shadow-none">
              <p className="text-xs mb-3 font-semibold uppercase text-left">Book Details</p>
              <div className="flex flex-col gap-4">
                <div>
                  <PostTemplateSettingLabel>Book title</PostTemplateSettingLabel>
                  <Field data-invalid={Boolean(validation.errors.bookTitle)}>
                    <Input
                      aria-invalid={Boolean(validation.errors.bookTitle)}
                      placeholder="e.g. Atomic Habits"
                      value={form.bookTitle}
                      onChange={(e) => patch({ bookTitle: e.target.value })}
                    />
                    <FieldError>{validation.errors.bookTitle}</FieldError>
                  </Field>
                </div>
                <div>
                  <PostTemplateSettingLabel>Author</PostTemplateSettingLabel>
                  <Field data-invalid={Boolean(validation.errors.author)}>
                    <Input
                      aria-invalid={Boolean(validation.errors.author)}
                      placeholder="e.g. James Clear"
                      value={form.author}
                      onChange={(e) => patch({ author: e.target.value })}
                    />
                    <FieldError>{validation.errors.author}</FieldError>
                  </Field>
                </div>
              </div>
            </div>

            <TemplateGradientTextarea
              sectionTitle="Key Takeaways"
              prompt={TAKEAWAYS_PROMPT}
              example={TAKEAWAYS_EXAMPLE}
              ariaLabel="Key takeaways"
              value={form.keyTakeaways}
              onChange={(v) => patch({ keyTakeaways: v })}
              error={Boolean(validation.errors.keyTakeaways)}
              helperText={
                validation.errors.keyTakeaways ||
                'Aim for 2–5 takeaways we can shape into a scannable post.'
              }
            />

            <div className="rounded-xl border bg-card text-card-foreground p-4 sm:p-5 shadow-none">
              <h6 className="text-base font-medium mb-4 text-left">Optional Details</h6>
              <div className="flex flex-col gap-4">
                <div>
                  <PostTemplateSettingLabel>Who is this for?</PostTemplateSettingLabel>
                  <Input
                    placeholder="e.g. Product leaders exploring better habits"
                    value={form.whoItsFor}
                    onChange={(e) => patch({ whoItsFor: e.target.value })}
                  />
                </div>
                <div>
                  <PostTemplateSettingLabel>Favorite quote</PostTemplateSettingLabel>
                  <Input
                    placeholder="A line worth including in the post"
                    value={form.favoriteQuote}
                    onChange={(e) => patch({ favoriteQuote: e.target.value })}
                  />
                </div>
                <div>
                  <PostTemplateSettingLabel>Your angle</PostTemplateSettingLabel>
                  <Textarea
                    rows={2}
                    placeholder="Why you recommend it or how you applied it"
                    value={form.personalAngle}
                    onChange={(e) => patch({ personalAngle: e.target.value })}
                  />
                </div>
                <div>
                  <PostTemplateSettingLabel>Call to action</PostTemplateSettingLabel>
                  <Input
                    placeholder="e.g. What book changed your thinking?"
                    value={form.cta}
                    onChange={(e) => patch({ cta: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className="border text-card-foreground p-5 sm:p-6 rounded-xl bg-card block @4xl/page:hidden">
              <h6 className="text-base font-medium mb-5 text-left">Generation Settings</h6>
              <PostTemplateSharedSettingsPanel value={settings} onChange={onSettingsChange} />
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
              <PostTemplateSharedSettingsPanel value={settings} onChange={onSettingsChange} />
            </div>
            {historyPanel}
          </div>
        </div>
      </div>
    </div>
  );
}
