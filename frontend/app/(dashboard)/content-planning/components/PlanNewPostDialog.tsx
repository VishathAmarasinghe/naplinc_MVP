'use client';

import * as React from 'react';
import type { ManualContentPlanPostInput } from '@/services/contentPlanningApi';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { OptionSelect } from '@/components/ui/option-select';
import { Stepper } from '@/components/ui/stepper';
import { Textarea } from '@/components/ui/textarea';

const POST_TYPE_OPTIONS = [
  { value: 'text' as const, label: 'Text' },
  { value: 'carousel' as const, label: 'Carousel' },
  { value: 'question' as const, label: 'Question' },
];

type NewPostDialogDraft = {
  title: string;
  type: ManualContentPlanPostInput['type'];
  pillar: string;
  narrative_phase: string;
  goal: string;
  target_pain_point: string;
  angle: string;
  hook: string;
  hook_variations_text: string;
  outline_intro: string;
  outline_benefits: string;
  outline_conclusion: string;
  key_points_text: string;
  supporting_ideas_text: string;
  line_pattern_text: string;
  writing_style: string;
  formatting_rules_text: string;
  design_layout: string;
  design_typography: string;
  design_visual_style: string;
  cta: string;
  why_this_format: string;
  description: string;
};

function parseLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function makeDefaultDraft(nextIndex: number): NewPostDialogDraft {
  return {
    title: `Post ${nextIndex}`,
    type: 'text',
    pillar: '',
    narrative_phase: '',
    goal: '',
    target_pain_point: '',
    angle: '',
    hook: '',
    hook_variations_text: '',
    outline_intro: '',
    outline_benefits: '',
    outline_conclusion: '',
    key_points_text: '',
    supporting_ideas_text: '',
    line_pattern_text: '',
    writing_style: '',
    formatting_rules_text: '',
    design_layout: '',
    design_typography: '',
    design_visual_style: '',
    cta: '',
    why_this_format: '',
    description: '',
  };
}

export function NewPostDialog({
  open,
  nextIndex,
  onClose,
  onAdd,
}: {
  open: boolean;
  nextIndex: number;
  onClose: () => void;
  onAdd: (post: ManualContentPlanPostInput) => void;
}) {
  const [step, setStep] = React.useState(0);
  const [draft, setDraft] = React.useState<NewPostDialogDraft>(() => makeDefaultDraft(nextIndex));

  const steps = ['Plan overview', 'Content outline', 'Format & design', 'Other details'] as const;

  React.useEffect(() => {
    if (!open) return;
    setStep(0);
    setDraft(makeDefaultDraft(nextIndex));
  }, [open, nextIndex]);

  const canContinue =
    step === 0 ? draft.title.trim().length > 0 && draft.goal.trim().length > 0 : true;

  const onSubmit = () => {
    const hookVariations = parseLines(draft.hook_variations_text);
    const keyPoints = parseLines(draft.key_points_text);
    const supportingIdeas = parseLines(draft.supporting_ideas_text);
    const linePattern = parseLines(draft.line_pattern_text);
    const formattingRules = parseLines(draft.formatting_rules_text);
    const contentOutline = [
      { section: 'Introduction', details: draft.outline_intro.trim() },
      { section: 'Benefits', details: draft.outline_benefits.trim() },
      { section: 'Conclusion', details: draft.outline_conclusion.trim() },
    ].filter((x) => x.details);

    const formatText: Record<string, unknown> = {};
    if (linePattern.length) formatText.line_pattern = linePattern;
    if (draft.writing_style.trim()) formatText.writing_style = draft.writing_style.trim();
    if (formattingRules.length) formatText.formatting_rules = formattingRules;
    const formatSpec = Object.keys(formatText).length ? { text: formatText } : undefined;

    const designSpec: Record<string, unknown> = {};
    if (draft.design_layout.trim()) designSpec.layout = draft.design_layout.trim();
    if (draft.design_typography.trim()) designSpec.typography = draft.design_typography.trim();
    if (draft.design_visual_style.trim())
      designSpec.visual_style = draft.design_visual_style.trim();

    onAdd({
      title: draft.title.trim() || `Post ${nextIndex}`,
      type: draft.type ?? 'text',
      pillar: draft.pillar.trim() || draft.title.trim() || `Post ${nextIndex}`,
      narrative_phase: draft.narrative_phase.trim(),
      goal: draft.goal.trim(),
      target_pain_point: draft.target_pain_point.trim(),
      angle: draft.angle.trim(),
      hook: draft.hook.trim(),
      hook_variations: hookVariations,
      content_outline: contentOutline,
      key_points: keyPoints,
      supporting_ideas: supportingIdeas,
      format_spec: formatSpec,
      design_spec: Object.keys(designSpec).length ? designSpec : undefined,
      cta: draft.cta.trim(),
      why_this_format: draft.why_this_format.trim(),
      description: draft.description.trim(),
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Add new post</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-4">
            <Stepper steps={steps} activeStep={step} />

            {step === 0 ? (
              <div className="flex flex-col gap-2.5">
                <h6 className="text-sm font-semibold">Plan overview</h6>
                <Field>
                  <FieldLabel htmlFor="title">Title</FieldLabel>
                  <Input
                    id="title"
                    required
                    value={draft.title}
                    onChange={(e) =>
                      setDraft((p) => {
                        const nextTitle = e.target.value;
                        return {
                          ...p,
                          title: nextTitle,
                          // Keep pillar in sync unless user already customized it.
                          pillar: !p.pillar.trim() || p.pillar === p.title ? nextTitle : p.pillar,
                        };
                      })
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="post-type">Type</FieldLabel>
                  <OptionSelect
                    id="post-type"
                    className="w-full"
                    options={POST_TYPE_OPTIONS}
                    value={draft.type ?? 'text'}
                    onValueChange={(type) => setDraft((p) => ({ ...p, type }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="pillar-defaults-to-title">
                    Pillar (defaults to Title)
                  </FieldLabel>
                  <Input
                    id="pillar-defaults-to-title"
                    value={draft.pillar}
                    onChange={(e) => setDraft((p) => ({ ...p, pillar: e.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="narrative-phase">Narrative phase</FieldLabel>
                  <Input
                    id="narrative-phase"
                    value={draft.narrative_phase}
                    onChange={(e) => setDraft((p) => ({ ...p, narrative_phase: e.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="goal">Goal</FieldLabel>
                  <Input
                    id="goal"
                    required
                    value={draft.goal}
                    onChange={(e) => setDraft((p) => ({ ...p, goal: e.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="target-pain-point">Target pain point</FieldLabel>
                  <Textarea
                    id="target-pain-point"
                    rows={2}
                    value={draft.target_pain_point}
                    onChange={(e) => setDraft((p) => ({ ...p, target_pain_point: e.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="angle">Angle</FieldLabel>
                  <Textarea
                    id="angle"
                    rows={2}
                    value={draft.angle}
                    onChange={(e) => setDraft((p) => ({ ...p, angle: e.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="hook">Hook</FieldLabel>
                  <Textarea
                    id="hook"
                    rows={2}
                    value={draft.hook}
                    onChange={(e) => setDraft((p) => ({ ...p, hook: e.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="hook-variations-one-per-line">
                    Hook variations (one per line)
                  </FieldLabel>
                  <Textarea
                    id="hook-variations-one-per-line"
                    rows={3}
                    value={draft.hook_variations_text}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, hook_variations_text: e.target.value }))
                    }
                  />
                </Field>
              </div>
            ) : null}

            {step === 1 ? (
              <div className="flex flex-col gap-2.5">
                <h6 className="text-sm font-semibold">Content outline</h6>
                <Field>
                  <FieldLabel htmlFor="introduction">Introduction</FieldLabel>
                  <Textarea
                    id="introduction"
                    rows={2}
                    value={draft.outline_intro}
                    onChange={(e) => setDraft((p) => ({ ...p, outline_intro: e.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="benefits">Benefits</FieldLabel>
                  <Textarea
                    id="benefits"
                    rows={2}
                    value={draft.outline_benefits}
                    onChange={(e) => setDraft((p) => ({ ...p, outline_benefits: e.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="conclusion">Conclusion</FieldLabel>
                  <Textarea
                    id="conclusion"
                    rows={2}
                    value={draft.outline_conclusion}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, outline_conclusion: e.target.value }))
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="key-points-one-per-line">
                    Key points (one per line)
                  </FieldLabel>
                  <Textarea
                    id="key-points-one-per-line"
                    rows={3}
                    value={draft.key_points_text}
                    onChange={(e) => setDraft((p) => ({ ...p, key_points_text: e.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="supporting-ideas-one-per-line">
                    Supporting ideas (one per line)
                  </FieldLabel>
                  <Textarea
                    id="supporting-ideas-one-per-line"
                    rows={3}
                    value={draft.supporting_ideas_text}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, supporting_ideas_text: e.target.value }))
                    }
                  />
                </Field>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="flex flex-col gap-2.5">
                <h6 className="text-sm font-semibold">Format-specific plan</h6>
                <Field>
                  <FieldLabel htmlFor="line-pattern-one-per-line">
                    Line pattern (one per line)
                  </FieldLabel>
                  <Textarea
                    id="line-pattern-one-per-line"
                    rows={3}
                    value={draft.line_pattern_text}
                    onChange={(e) => setDraft((p) => ({ ...p, line_pattern_text: e.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="writing-style">Writing style</FieldLabel>
                  <Input
                    id="writing-style"
                    value={draft.writing_style}
                    onChange={(e) => setDraft((p) => ({ ...p, writing_style: e.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="formatting-rules-one-per-line">
                    Formatting rules (one per line)
                  </FieldLabel>
                  <Textarea
                    id="formatting-rules-one-per-line"
                    rows={3}
                    value={draft.formatting_rules_text}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, formatting_rules_text: e.target.value }))
                    }
                  />
                </Field>
                <h6 className="text-sm font-semibold pt-1">Design direction</h6>
                <Field>
                  <FieldLabel htmlFor="layout">Layout</FieldLabel>
                  <Input
                    id="layout"
                    value={draft.design_layout}
                    onChange={(e) => setDraft((p) => ({ ...p, design_layout: e.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="typography">Typography</FieldLabel>
                  <Input
                    id="typography"
                    value={draft.design_typography}
                    onChange={(e) => setDraft((p) => ({ ...p, design_typography: e.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="visual-style">Visual style</FieldLabel>
                  <Input
                    id="visual-style"
                    value={draft.design_visual_style}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, design_visual_style: e.target.value }))
                    }
                  />
                </Field>
              </div>
            ) : null}

            {step === 3 ? (
              <div className="flex flex-col gap-2.5">
                <h6 className="text-sm font-semibold">Other details</h6>
                <Field>
                  <FieldLabel htmlFor="call-to-action">Call to action</FieldLabel>
                  <Textarea
                    id="call-to-action"
                    rows={2}
                    value={draft.cta}
                    onChange={(e) => setDraft((p) => ({ ...p, cta: e.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="why-this-format">Why this format</FieldLabel>
                  <Textarea
                    id="why-this-format"
                    rows={2}
                    value={draft.why_this_format}
                    onChange={(e) => setDraft((p) => ({ ...p, why_this_format: e.target.value }))}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="description">Description</FieldLabel>
                  <Textarea
                    id="description"
                    rows={3}
                    value={draft.description}
                    onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
                  />
                </Field>
              </div>
            ) : null}
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="ghost"
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            disabled={step === 0}
          >
            Back
          </Button>
          {step < steps.length - 1 ? (
            <Button
              onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))}
              disabled={!canContinue}
            >
              Next
            </Button>
          ) : (
            <Button onClick={onSubmit} disabled={!draft.title.trim() || !draft.goal.trim()}>
              Add post
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
