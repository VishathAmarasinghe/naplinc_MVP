'use client';

import * as React from 'react';
import type { DocumentUnderstanding } from './documentsTypes';
import { FileTextIcon, MessageSquareIcon, SparklesIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export type DocumentsIntelligenceHeroProps = {
  understanding: DocumentUnderstanding;
  fileCount: number;
  onScrollToBrief: () => void;
  onScrollToChat: () => void;
  onViewDocuments: () => void;
};

export function DocumentsIntelligenceHero({
  understanding,
  fileCount,
  onScrollToBrief,
  onScrollToChat,
  onViewDocuments,
}: DocumentsIntelligenceHeroProps) {
  return (
    <div className="p-4 sm:p-5 rounded-xl border bg-card">
      <Badge
        variant="secondary"
        className="mb-3 font-medium bg-success/12 text-success border border-success/35"
      >
        <div className="w-1.5 h-1.5 rounded-full bg-success" />
        AI understanding completed
      </Badge>

      <h2 className="text-xl tracking-tight font-semibold leading-tight mb-2">
        Turn research documents into strategic LinkedIn content
      </h2>

      <p className="text-sm text-muted-foreground leading-relaxed mb-4 max-w-160">
        {understanding.summary}
      </p>

      <div className="flex flex-col sm:flex-row gap-2 flex-wrap">
        <Button size="sm" onClick={onScrollToBrief}>
          <SparklesIcon data-icon="inline-start" />
          Build post brief
        </Button>
        <Button variant="outline" size="sm" onClick={onViewDocuments}>
          <FileTextIcon data-icon="inline-start" />
          View source documents ({fileCount})
        </Button>
        <Button variant="outline" size="sm" onClick={onScrollToChat}>
          <MessageSquareIcon data-icon="inline-start" />
          Chat with your documents
        </Button>
      </div>
    </div>
  );
}
