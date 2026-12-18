'use client';

import * as React from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  MenuItem,
  Select,
  Stack,
  Step,
  StepLabel,
  Stepper,
  TextField,
  Typography,
} from '@mui/material';
import type { ManualContentPlanPostInput } from '@/services/contentPlanningApi';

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

  const canContinue = step === 0 ? draft.title.trim().length > 0 && draft.goal.trim().length > 0 : true;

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
    if (draft.design_visual_style.trim()) designSpec.visual_style = draft.design_visual_style.trim();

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
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="lg" PaperProps={{ sx: { minHeight: { md: '78vh' } } }}>
      <DialogTitle>Add new post</DialogTitle>
      <DialogContent dividers sx={{ overflowY: 'auto' }}>
        <Stack spacing={2}>
          <Stepper activeStep={step} alternativeLabel>
            {steps.map((label) => (
              <Step key={label}>
                <StepLabel>{label}</StepLabel>
              </Step>
            ))}
          </Stepper>

          {step === 0 ? (
            <Stack spacing={1.25}>
              <Typography variant="subtitle2" fontWeight={700}>Plan overview</Typography>
              <TextField
                label="Title"
                required
                fullWidth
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
              <FormControl size="small" fullWidth>
                <Select
                  value={draft.type}
                  onChange={(e) => setDraft((p) => ({ ...p, type: e.target.value as ManualContentPlanPostInput['type'] }))}
                >
                  <MenuItem value="text">Text</MenuItem>
                  <MenuItem value="carousel">Carousel</MenuItem>
                  <MenuItem value="question">Question</MenuItem>
                </Select>
              </FormControl>
              <TextField
                label="Pillar (defaults to Title)"
                fullWidth
                value={draft.pillar}
                onChange={(e) => setDraft((p) => ({ ...p, pillar: e.target.value }))}
              />
              <TextField label="Narrative phase" fullWidth value={draft.narrative_phase} onChange={(e) => setDraft((p) => ({ ...p, narrative_phase: e.target.value }))} />
              <TextField
                label="Goal"
                required
                fullWidth
                value={draft.goal}
                onChange={(e) => setDraft((p) => ({ ...p, goal: e.target.value }))}
              />
              <TextField label="Target pain point" fullWidth multiline minRows={2} value={draft.target_pain_point} onChange={(e) => setDraft((p) => ({ ...p, target_pain_point: e.target.value }))} />
              <TextField label="Angle" fullWidth multiline minRows={2} value={draft.angle} onChange={(e) => setDraft((p) => ({ ...p, angle: e.target.value }))} />
              <TextField label="Hook" fullWidth multiline minRows={2} value={draft.hook} onChange={(e) => setDraft((p) => ({ ...p, hook: e.target.value }))} />
              <TextField label="Hook variations (one per line)" fullWidth multiline minRows={3} value={draft.hook_variations_text} onChange={(e) => setDraft((p) => ({ ...p, hook_variations_text: e.target.value }))} />
            </Stack>
          ) : null}

          {step === 1 ? (
            <Stack spacing={1.25}>
              <Typography variant="subtitle2" fontWeight={700}>Content outline</Typography>
              <TextField label="Introduction" fullWidth multiline minRows={2} value={draft.outline_intro} onChange={(e) => setDraft((p) => ({ ...p, outline_intro: e.target.value }))} />
              <TextField label="Benefits" fullWidth multiline minRows={2} value={draft.outline_benefits} onChange={(e) => setDraft((p) => ({ ...p, outline_benefits: e.target.value }))} />
              <TextField label="Conclusion" fullWidth multiline minRows={2} value={draft.outline_conclusion} onChange={(e) => setDraft((p) => ({ ...p, outline_conclusion: e.target.value }))} />
              <TextField label="Key points (one per line)" fullWidth multiline minRows={3} value={draft.key_points_text} onChange={(e) => setDraft((p) => ({ ...p, key_points_text: e.target.value }))} />
              <TextField label="Supporting ideas (one per line)" fullWidth multiline minRows={3} value={draft.supporting_ideas_text} onChange={(e) => setDraft((p) => ({ ...p, supporting_ideas_text: e.target.value }))} />
            </Stack>
          ) : null}

          {step === 2 ? (
            <Stack spacing={1.25}>
              <Typography variant="subtitle2" fontWeight={700}>Format-specific plan</Typography>
              <TextField label="Line pattern (one per line)" fullWidth multiline minRows={3} value={draft.line_pattern_text} onChange={(e) => setDraft((p) => ({ ...p, line_pattern_text: e.target.value }))} />
              <TextField label="Writing style" fullWidth value={draft.writing_style} onChange={(e) => setDraft((p) => ({ ...p, writing_style: e.target.value }))} />
              <TextField label="Formatting rules (one per line)" fullWidth multiline minRows={3} value={draft.formatting_rules_text} onChange={(e) => setDraft((p) => ({ ...p, formatting_rules_text: e.target.value }))} />
              <Typography variant="subtitle2" fontWeight={700} sx={{ pt: 0.5 }}>Design direction</Typography>
              <TextField label="Layout" fullWidth value={draft.design_layout} onChange={(e) => setDraft((p) => ({ ...p, design_layout: e.target.value }))} />
              <TextField label="Typography" fullWidth value={draft.design_typography} onChange={(e) => setDraft((p) => ({ ...p, design_typography: e.target.value }))} />
              <TextField label="Visual style" fullWidth value={draft.design_visual_style} onChange={(e) => setDraft((p) => ({ ...p, design_visual_style: e.target.value }))} />
            </Stack>
          ) : null}

          {step === 3 ? (
            <Stack spacing={1.25}>
              <Typography variant="subtitle2" fontWeight={700}>Other details</Typography>
              <TextField label="Call to action" fullWidth multiline minRows={2} value={draft.cta} onChange={(e) => setDraft((p) => ({ ...p, cta: e.target.value }))} />
              <TextField label="Why this format" fullWidth multiline minRows={2} value={draft.why_this_format} onChange={(e) => setDraft((p) => ({ ...p, why_this_format: e.target.value }))} />
              <TextField label="Description" fullWidth multiline minRows={3} value={draft.description} onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))} />
            </Stack>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
          Back
        </Button>
        {step < steps.length - 1 ? (
          <Button variant="contained" onClick={() => setStep((s) => Math.min(steps.length - 1, s + 1))} disabled={!canContinue}>
            Next
          </Button>
        ) : (
          <Button variant="contained" onClick={onSubmit} disabled={!draft.title.trim() || !draft.goal.trim()}>
            Add post
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
