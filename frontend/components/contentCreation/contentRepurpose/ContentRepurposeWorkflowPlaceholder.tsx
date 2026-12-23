'use client';

import * as React from 'react';
import type { ContentRepurposeSourceConfig } from '../contentRepurposeRoutes';
import { ContentRepurposeSourceIcon } from './ContentRepurposeSourceCard';

export type ContentRepurposeWorkflowPlaceholderProps = {
  source: ContentRepurposeSourceConfig;
};

export function ContentRepurposeWorkflowPlaceholder({
  source,
}: ContentRepurposeWorkflowPlaceholderProps) {
  return (
    <div className="max-w-180 mx-auto">
      <div className="border bg-card text-card-foreground rounded-xl shadow-none p-5 sm:p-6">
        <div className="flex gap-4 items-center mb-4">
          <ContentRepurposeSourceIcon sourceId={source.id} size={48} />
          <p className="text-sm text-muted-foreground leading-relaxed">
            This workflow is coming soon.
          </p>
        </div>
        <div className="py-4 px-4 rounded-lg bg-primary/6 border border-dashed border-primary/20">
          <p className="text-sm text-muted-foreground leading-relaxed">
            This workflow is coming next: source input, AI extraction, transformation intent, and
            draft generation — then the LinkedIn editor preview.
          </p>
        </div>
      </div>
    </div>
  );
}
