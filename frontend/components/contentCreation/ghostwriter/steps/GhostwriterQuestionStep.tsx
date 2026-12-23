'use client';

import * as React from 'react';
import { MAX_GHOSTWRITER_QUESTIONS } from '../ghostwriterConstants';
import { GhostwriterAiPrompt } from '../GhostwriterAiPrompt';
import { GhostwriterAnswerCards, type AnswerCardItem } from '../GhostwriterAnswerCards';
import type { GhostwriterQuestion } from '../types';
import { ArrowRightIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

export type GhostwriterQuestionStepProps = {
  question: GhostwriterQuestion;
  questionNumber: number;
  totalCap?: number;
  onSubmit: (value: string | string[]) => void;
  disabled?: boolean;
};

export function GhostwriterQuestionStep({
  question,
  questionNumber,
  totalCap = MAX_GHOSTWRITER_QUESTIONS,
  onSubmit,
  disabled,
}: GhostwriterQuestionStepProps) {
  const [textValue, setTextValue] = React.useState('');
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [selectedLabels, setSelectedLabels] = React.useState<string[]>([]);
  const [customMode, setCustomMode] = React.useState(false);

  React.useEffect(() => {
    setTextValue('');
    setSelectedIds([]);
    setSelectedLabels([]);
    setCustomMode(false);
  }, [question.id]);

  const meta = `Question ${questionNumber} of up to ${totalCap}`;

  const handleCardToggle = (item: AnswerCardItem) => {
    const hasStructuredOptions = !!question.options?.length;

    if (question.inputType === 'multi_select') {
      if (hasStructuredOptions) {
        setSelectedIds((prev) =>
          prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id],
        );
      } else {
        setSelectedLabels((prev) =>
          prev.includes(item.label) ? prev.filter((l) => l !== item.label) : [...prev, item.label],
        );
      }
      return;
    }

    if (hasStructuredOptions) {
      setSelectedIds([item.id]);
      setCustomMode(false);
    } else {
      setSelectedLabels([item.label]);
      setTextValue(item.label);
    }
  };

  const resolveSubmitValue = (): string | string[] | null => {
    switch (question.inputType) {
      case 'text':
        return textValue.trim() || null;
      case 'text_with_suggestions': {
        const combined = textValue.trim() || selectedLabels[0]?.trim();
        return combined || null;
      }
      case 'single_select': {
        if (customMode || question.allowCustomInput) {
          const custom = textValue.trim();
          if (custom) return custom;
        }
        if (selectedIds.length && question.options) {
          const opt = question.options.find((o) => o.id === selectedIds[0]);
          return opt?.label ?? null;
        }
        return selectedLabels[0] ?? null;
      }
      case 'multi_select': {
        if (question.options?.length) {
          const labels = question.options
            .filter((o) => selectedIds.includes(o.id))
            .map((o) => o.label);
          return labels.length ? labels : null;
        }
        return selectedLabels.length ? selectedLabels : null;
      }
      default:
        return null;
    }
  };

  const handleContinue = () => {
    const value = resolveSubmitValue();
    if (!value) return;
    onSubmit(value);
  };

  const canSubmit = !!resolveSubmitValue();
  const showTextArea =
    question.inputType === 'text' ||
    question.inputType === 'text_with_suggestions' ||
    (question.inputType === 'single_select' && (customMode || question.allowCustomInput));

  const showCards =
    question.inputType === 'text_with_suggestions' ||
    question.inputType === 'single_select' ||
    question.inputType === 'multi_select';

  return (
    <div>
      <GhostwriterAiPrompt meta={meta}>{question.prompt}</GhostwriterAiPrompt>

      <div className="flex flex-col gap-5">
        {showCards ? (
          <GhostwriterAnswerCards
            options={question.options}
            suggestions={question.suggestions}
            selectedIds={selectedIds}
            selectedLabels={selectedLabels}
            onToggle={handleCardToggle}
            disabled={disabled}
          />
        ) : null}

        {question.inputType === 'single_select' && question.allowCustomInput ? (
          <Button
            variant="ghost"
            size="sm"
            className="self-start"
            onClick={() => {
              setCustomMode((v) => !v);
              setSelectedIds([]);
              setSelectedLabels([]);
            }}
          >
            {customMode ? 'Choose from options above' : 'Type a custom answer instead'}
          </Button>
        ) : null}

        {showTextArea ? (
          <div>
            {question.inputType === 'text_with_suggestions' &&
            (question.suggestions?.length ?? 0) > 0 ? (
              <span className="text-xs text-muted-foreground block mb-2">
                Or type your own answer
              </span>
            ) : null}
            <Textarea
              rows={4}
              value={textValue}
              onChange={(e) => setTextValue(e.target.value)}
              placeholder={question.placeholder ?? 'Your answer…'}
              disabled={disabled}
            />
          </div>
        ) : null}

        <div>
          <Button
            size="lg"
            className="min-w-40"
            onClick={handleContinue}
            disabled={!canSubmit || disabled}
          >
            Continue <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </div>
      </div>
    </div>
  );
}
