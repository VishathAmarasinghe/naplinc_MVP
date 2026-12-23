'use client';

import * as React from 'react';
import { SparklesIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

const STEPS = [
  { n: 1, label: 'Review what AI found in your documents' },
  { n: 2, label: 'Chat or add notes — send items to your post brief' },
  { n: 3, label: 'Continue to generate your LinkedIn post' },
];

export type DocumentsOrientationBannerProps = {
  onDismiss: () => void;
};

export function DocumentsOrientationBanner({ onDismiss }: DocumentsOrientationBannerProps) {
  return (
    <div className="border text-card-foreground p-4 mb-6 rounded-xl relative bg-primary/4 border-primary/20">
      <Button
        variant="ghost"
        size="icon-sm"
        className="absolute top-2 right-2"
        aria-label="Dismiss guide"
        onClick={onDismiss}
      >
        <XIcon />
      </Button>

      <div className="flex gap-3 items-start pr-8">
        <SparklesIcon className="size-5 text-primary mt-0.5" />
        <div>
          <h6 className="text-sm font-medium mb-1">Document intelligence ready</h6>
          <p className="text-sm text-muted-foreground leading-relaxed mb-3">
            We analyzed your files and found themes, insights, and angles. Explore on the left, then
            add what matters into your <strong>post brief</strong> on the right. When you are ready,
            generate your LinkedIn post.
          </p>
          <div className="flex flex-col gap-1.5">
            {STEPS.map((step) => (
              <span className="text-xs text-muted-foreground" key={step.n}>
                <span className="font-semibold text-primary mr-2">{step.n}.</span>
                {step.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
