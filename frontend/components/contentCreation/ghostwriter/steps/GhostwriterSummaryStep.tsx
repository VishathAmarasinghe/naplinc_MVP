'use client';

import * as React from 'react';
import { Loader } from '@/components/ai/loader';
import { Shimmer } from '@/components/ai/shimmer';
import type { GhostwriterUnderstandingSummary } from '../types';
import { ArrowRightIcon, PencilIcon, SparklesIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';

export type GhostwriterSummaryStepProps = {
  summary: GhostwriterUnderstandingSummary | null;
  loading?: boolean;
  onEditSummary: (summary: GhostwriterUnderstandingSummary) => void;
  onRegenerate?: () => void;
  onContinue: () => void;
  onBack: () => void;
};

type EditTarget = { kind: 'overview' } | { kind: 'section'; index: number };

export function GhostwriterSummaryStep({
  summary,
  loading,
  onEditSummary,
  onRegenerate,
  onContinue,
  onBack,
}: GhostwriterSummaryStepProps) {
  const [editTarget, setEditTarget] = React.useState<EditTarget | null>(null);

  const patchSummary = (patch: Partial<GhostwriterUnderstandingSummary>) => {
    if (!summary) return;
    onEditSummary({ ...summary, ...patch });
  };

  const patchSection = (index: number, detail: string) => {
    if (!summary) return;
    const sections = [...summary.sections];
    sections[index] = { ...sections[index], detail };
    onEditSummary({ ...summary, sections });
  };

  const patchOverview = (overallSummary: string) => {
    if (!summary) return;
    onEditSummary({ ...summary, overallSummary });
  };

  return (
    <div>
      <div className="flex gap-3 items-start mb-6">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-primary/10 text-primary shrink-0">
          {loading ? <Loader size={24} /> : <SparklesIcon className="size-5" />}
        </div>
        <div>
          <h2 className="text-xl tracking-tight font-medium">Here&apos;s what I understood</h2>
          <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
            Review the full brief below. Edit any section before we generate your LinkedIn draft.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="border bg-card text-card-foreground p-5 rounded-xl mb-6">
          <Shimmer className="text-sm">Building your post brief from your answers…</Shimmer>
        </div>
      ) : (
        <div className="flex flex-col gap-4 mb-6">
          {summary?.overallSummary ? (
            <div className="border text-card-foreground p-4 sm:p-5 rounded-xl border-primary/20 bg-primary/5">
              <div className="flex gap-2 items-start justify-between">
                <span className="text-xs tracking-wide uppercase text-primary font-semibold">
                  Overview
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Edit overview"
                  onClick={() => setEditTarget({ kind: 'overview' })}
                >
                  <PencilIcon />
                </Button>
              </div>
              {editTarget?.kind === 'overview' ? (
                <Textarea
                  rows={3}
                  className="mt-2"
                  value={summary.overallSummary}
                  onChange={(e) => patchOverview(e.target.value)}
                  onBlur={() => setEditTarget(null)}
                  autoFocus
                />
              ) : (
                <p className="text-sm mt-2 leading-relaxed whitespace-pre-wrap">
                  {summary.overallSummary}
                </p>
              )}
            </div>
          ) : null}

          {(summary?.sections ?? []).map((section, index) => (
            <div
              className="border bg-card text-card-foreground p-4 sm:p-5 rounded-xl"
              key={`${section.title}-${index}`}
            >
              <div className="flex gap-2 items-start justify-between">
                <h6 className="text-sm font-medium">{section.title}</h6>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Edit ${section.title}`}
                  onClick={() => setEditTarget({ kind: 'section', index })}
                >
                  <PencilIcon />
                </Button>
              </div>
              {editTarget?.kind === 'section' && editTarget.index === index ? (
                <Textarea
                  rows={4}
                  className="mt-3"
                  value={section.detail}
                  onChange={(e) => patchSection(index, e.target.value)}
                  onBlur={() => setEditTarget(null)}
                  autoFocus
                />
              ) : (
                <p className="text-sm text-muted-foreground mt-2.5 leading-relaxed whitespace-pre-wrap">
                  {section.detail}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {!loading && summary?.sections.length ? (
        <>
          <Separator className="mb-4" />
          <span className="text-xs text-muted-foreground block mb-4">
            {summary.sections.length} sections captured from your interview
          </span>
        </>
      ) : null}

      <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
        <Button variant="outline" onClick={onBack} disabled={loading}>
          Back to questions
        </Button>
        {onRegenerate ? (
          <Button variant="outline" onClick={onRegenerate} disabled={loading}>
            Regenerate brief
          </Button>
        ) : null}
        <Button size="lg" onClick={onContinue} disabled={loading || !summary?.sections.length}>
          Generate post <ArrowRightIcon data-icon="inline-end" />
        </Button>
      </div>
    </div>
  );
}
