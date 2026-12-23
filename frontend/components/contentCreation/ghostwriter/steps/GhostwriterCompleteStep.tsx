'use client';

import * as React from 'react';
import { CircleCheckIcon, ExternalLinkIcon, RotateCcwIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
export type GhostwriterCompleteStepProps = {
  draft: string;
  onStartOver: () => void;
  onOpenEditor?: () => void;
};

export function GhostwriterCompleteStep({
  draft,
  onStartOver,
  onOpenEditor,
}: GhostwriterCompleteStepProps) {
  return (
    <div>
      <div className="flex gap-3 items-center mb-4">
        <CircleCheckIcon className="size-8 text-primary" />
        <h2 className="text-xl tracking-tight font-medium">Your draft is ready</h2>
      </div>
      <p className="text-sm text-muted-foreground mb-6 leading-relaxed">
        Continue in the editor to refine formatting, preview on LinkedIn, and publish.
      </p>

      <div className="border text-card-foreground p-5 rounded-xl mb-6 max-h-90 overflow-auto border-primary/12 bg-background/50">
        <pre className="text-sm whitespace-pre-wrap leading-relaxed m-0">{draft}</pre>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <Button size="lg" onClick={onOpenEditor} disabled={!onOpenEditor}>
          Open in editor <ExternalLinkIcon data-icon="inline-end" />
        </Button>
        <Button variant="outline" onClick={onStartOver}>
          <RotateCcwIcon data-icon="inline-start" />
          Start over
        </Button>
      </div>
    </div>
  );
}
