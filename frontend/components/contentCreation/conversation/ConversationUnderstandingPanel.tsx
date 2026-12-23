'use client';

import type { ConversationDevelopedSummary } from './types';
import { ArrowLeftIcon, ArrowRightIcon, SparklesIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

export type ConversationUnderstandingPanelProps = {
  summary: ConversationDevelopedSummary;
  loading?: boolean;
  onContinueChatting: () => void;
  onGeneratePost: () => void;
};

export function ConversationUnderstandingPanel({
  summary,
  loading,
  onContinueChatting,
  onGeneratePost,
}: ConversationUnderstandingPanelProps) {
  return (
    <div className="flex-1 flex items-center justify-center p-4 sm:p-8 overflow-auto bg-background/50">
      <div className="border bg-card text-card-foreground w-full max-w-160 p-5 sm:p-7 rounded-xl border-primary/15">
        <div className="flex gap-3 items-start mb-5">
          <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-primary/10 text-primary">
            <SparklesIcon className="size-5" />
          </div>
          <div>
            <h5 className="text-xl tracking-tight font-medium">
              Here&apos;s what we&apos;ve developed together
            </h5>
            <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
              Confirm this direction, keep chatting, or generate your LinkedIn draft.
            </p>
          </div>
        </div>

        <p className="text-sm mb-5 leading-relaxed">{summary.overview}</p>

        <ul className="flex flex-col gap-2.5 m-0 pl-0 list-none mb-6">
          {summary.points.map((point, i) => (
            <li className="flex gap-2.5 items-start" key={i}>
              <div className="w-1.5 h-1.5 rounded-full bg-primary mt-2 shrink-0" />
              <p className="text-sm leading-relaxed">{point}</p>
            </li>
          ))}
        </ul>

        <div className="flex flex-col sm:flex-row gap-3">
          <Button variant="outline" onClick={onContinueChatting} disabled={loading}>
            <ArrowLeftIcon data-icon="inline-start" />
            Continue chatting
          </Button>
          <Button size="lg" onClick={onGeneratePost} disabled={loading}>
            Generate post <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </div>
      </div>
    </div>
  );
}
