'use client';

import * as React from 'react';
import type { PostBrief } from './documentsTypes';
import { briefHasContent, briefItemCount, briefPreviewLine } from './postBriefHelpers';
import { ArrowRightIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

export type DocumentsPostBriefSidebarProps = {
  brief: PostBrief;
  noteDraft: string;
  onNoteDraftChange: (value: string) => void;
  onAddNote: () => void;
  onRemoveItem: (id: string) => void;
  onClearDirection: () => void;
  onContinue: () => void;
  /** Fill parent column height (intelligence layout). */
  stretch?: boolean;
};

export function DocumentsPostBriefSidebar({
  brief,
  noteDraft,
  onNoteDraftChange,
  onAddNote,
  onRemoveItem,
  onClearDirection,
  onContinue,
  stretch = false,
}: DocumentsPostBriefSidebarProps) {
  const count = briefItemCount(brief);
  const canContinue = briefHasContent(brief);
  const preview = briefPreviewLine(brief);
  const progressValue = Math.min(100, (count / 5) * 100);

  const handleNoteKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onAddNote();
    }
  };

  return (
    <div
      className={cn(
        'border bg-card text-card-foreground rounded-xl flex flex-col overflow-hidden',
        stretch ? '@4xl/page:h-[calc(100vh_-_48px)]' : '@4xl/page:h-[calc(100vh_-_200px)]',
        stretch ? 'min-h-90 @4xl/page:min-h-120' : 'min-h-auto @4xl/page:min-h-130',
        stretch ? '@4xl/page:max-h-[calc(100vh_-_48px)]' : '@4xl/page:max-h-[calc(100vh_-_200px)]',
        stretch ? '@4xl/page:sticky' : '@4xl/page:sticky',
        stretch ? '@4xl/page:top-0' : '@4xl/page:top-4',
      )}
    >
      <div className="px-4 py-3.5 border-b">
        <div className="flex gap-2 items-center justify-between">
          <h6 className="text-sm font-semibold">Live post brief</h6>
          <span className="text-xs text-muted-foreground font-medium">
            {count} {count === 1 ? 'insight' : 'insights'} selected
          </span>
        </div>
        <Progress value={progressValue} className="mt-2.5 mb-1" />
        <span className="text-xs text-muted-foreground block">
          Items here will be used when you generate your LinkedIn post.
        </span>
      </div>

      <div className="flex-1 overflow-auto px-4 py-3">
        {!canContinue ? (
          <div className="py-4 px-3 mb-4 rounded-lg border border-dashed bg-muted/50">
            <span className="text-xs text-muted-foreground leading-relaxed">
              Nothing added yet. Use the brief icon on insights, angles, or chat replies, or type a
              note below.
            </span>
          </div>
        ) : null}

        {brief.direction ? (
          <div className="mb-4">
            <span className="text-xs font-semibold uppercase text-muted-foreground mb-2 block">
              Direction
            </span>
            <div className="flex items-start gap-1 rounded-lg border bg-card p-2">
              <p className="min-w-0 flex-1 text-sm">{brief.direction}</p>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Remove direction"
                onClick={onClearDirection}
              >
                <XIcon />
              </Button>
            </div>
          </div>
        ) : null}

        {brief.items.length > 0 ? (
          <div className="mb-4">
            <span className="text-xs font-semibold uppercase text-muted-foreground mb-2 block">
              Insights & ideas
            </span>
            <div className="flex flex-col gap-2">
              {brief.items.map((item) => (
                <div className="flex items-start gap-1 p-2 rounded-lg border bg-card" key={item.id}>
                  <div className="flex-1 min-w-0">
                    <span className="text-xs text-primary font-medium block">
                      {item.sourceLabel}
                    </span>
                    <p className="text-sm">{item.text}</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Remove from brief"
                    onClick={() => onRemoveItem(item.id)}
                  >
                    <XIcon />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <Separator className="my-3" />

        <span className="text-xs font-semibold uppercase text-muted-foreground mb-2 block">
          Your note
        </span>
        <Textarea
          rows={2}
          placeholder="Audience, tone, angle, or anything else for the post…"
          value={noteDraft}
          onChange={(e) => onNoteDraftChange(e.target.value)}
          onKeyDown={handleNoteKeyDown}
        />
        <Button
          variant="outline"
          size="sm"
          className="mt-2"
          onClick={onAddNote}
          disabled={!noteDraft.trim()}
        >
          Add note to brief
        </Button>
      </div>

      <div className="px-4 py-4 border-t bg-card/98">
        {preview ? (
          <span className="text-xs text-muted-foreground block mb-3">{preview}</span>
        ) : null}
        <Button size="lg" className="w-full" disabled={!canContinue} onClick={onContinue}>
          Generate LinkedIn post <ArrowRightIcon data-icon="inline-end" />
        </Button>
        {!canContinue ? (
          <span className="text-xs text-muted-foreground block mt-2 text-center">
            Add at least one item to continue
          </span>
        ) : null}
      </div>
    </div>
  );
}
