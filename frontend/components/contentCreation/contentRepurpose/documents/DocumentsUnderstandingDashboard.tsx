'use client';

import * as React from 'react';
import type { DocumentUnderstanding, PostBrief } from './documentsTypes';
import type { UnderstandingPoint } from '../shared/understandingPoints';
import { formatPointForBrief } from '../shared/understandingPoints';
import { isTextInBrief } from './postBriefHelpers';
import { PlusIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type DocumentsUnderstandingDashboardProps = {
  understanding: DocumentUnderstanding;
  brief: PostBrief;
  onAddToBrief: (kind: 'theme' | 'insight' | 'angle', text: string, sourceLabel: string) => void;
};

function InsightSection({
  title,
  items,
  accentClassName,
  kind,
  brief,
  onAddToBrief,
}: {
  title: string;
  items: UnderstandingPoint[];
  accentClassName: string;
  kind: 'theme' | 'insight' | 'angle';
  brief: PostBrief;
  onAddToBrief: DocumentsUnderstandingDashboardProps['onAddToBrief'];
}) {
  return (
    <div className="border bg-card text-card-foreground p-4 rounded-xl h-full">
      <div className="flex items-center justify-between mb-3">
        <span className={cn('text-xs font-semibold uppercase', accentClassName)}>{title}</span>
        <PlusIcon className="size-4 text-muted-foreground/70" aria-hidden />
      </div>
      <div className="flex flex-col gap-3">
        {items.map((item) => {
          const briefText = formatPointForBrief(item);
          const inBrief =
            kind === 'angle'
              ? brief?.direction?.trim() === briefText.trim()
              : isTextInBrief(brief, briefText);
          return (
            <div className="p-3 rounded-lg border bg-background" key={`${kind}-${item.topic}`}>
              <h6 className="text-sm font-medium mb-1">{item.topic}</h6>
              {item.description ? (
                <p className="text-sm text-muted-foreground leading-relaxed mb-2">
                  {item.description}
                </p>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                className="min-w-0"
                disabled={inBrief}
                onClick={() => onAddToBrief(kind, briefText, title)}
              >
                {inBrief ? 'In brief' : 'Add to brief →'}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DocumentsUnderstandingDashboard({
  understanding,
  brief,
  onAddToBrief,
}: DocumentsUnderstandingDashboardProps) {
  return (
    <div className="grid grid-cols-1 @3xl/page:grid-cols-3 gap-4">
      <InsightSection
        title="Key themes"
        items={understanding.themes}
        accentClassName="text-primary"
        kind="theme"
        brief={brief}
        onAddToBrief={onAddToBrief}
      />
      <InsightSection
        title="Key insights"
        items={understanding.insights}
        accentClassName="text-warning"
        kind="insight"
        brief={brief}
        onAddToBrief={onAddToBrief}
      />
      <InsightSection
        title="Content angles"
        items={understanding.angles}
        accentClassName="text-info"
        kind="angle"
        brief={brief}
        onAddToBrief={onAddToBrief}
      />
    </div>
  );
}
