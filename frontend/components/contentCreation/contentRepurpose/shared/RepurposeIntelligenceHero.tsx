'use client';

import * as React from 'react';
import type { DocumentUnderstanding } from '../documents/documentsTypes';
import {
  FileTextIcon,
  GlobeIcon,
  MessageSquareIcon,
  SparklesIcon,
  StickyNoteIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export type RepurposeIntelligenceSource = 'documents' | 'web' | 'notes';

const HERO_COPY: Record<
  RepurposeIntelligenceSource,
  {
    headline: string;
    viewSourcesLabel: (count: number) => string;
    chatLabel: string;
  }
> = {
  documents: {
    headline: 'Turn research documents into strategic LinkedIn content',
    viewSourcesLabel: (n) => `View source documents (${n})`,
    chatLabel: 'Chat with your documents',
  },
  web: {
    headline: 'Turn web content into strategic LinkedIn posts',
    viewSourcesLabel: (n) => `View source pages (${n})`,
    chatLabel: 'Chat with your pages',
  },
  notes: {
    headline: 'Turn rough notes into strategic LinkedIn posts',
    viewSourcesLabel: (n) => `View source notes (${n})`,
    chatLabel: 'Chat with your notes',
  },
};

export type RepurposeIntelligenceHeroProps = {
  sourceType: RepurposeIntelligenceSource;
  understanding: DocumentUnderstanding;
  sourceCount: number;
  onScrollToBrief: () => void;
  onScrollToChat: () => void;
  onViewSources: () => void;
};

export function RepurposeIntelligenceHero({
  sourceType,
  understanding,
  sourceCount,
  onScrollToBrief,
  onScrollToChat,
  onViewSources,
}: RepurposeIntelligenceHeroProps) {
  const copy = HERO_COPY[sourceType];
  const SourceIcon =
    sourceType === 'web' ? GlobeIcon : sourceType === 'notes' ? StickyNoteIcon : FileTextIcon;

  return (
    <div className="p-4 sm:p-5 rounded-xl border bg-card">
      <Badge
        variant="secondary"
        className="mb-3 font-medium bg-success/12 text-success border border-success/35"
      >
        <div className="w-1.5 h-1.5 rounded-full bg-success" />
        AI understanding completed
      </Badge>

      <h2 className="text-xl tracking-tight font-semibold leading-tight mb-2">{copy.headline}</h2>

      <p className="text-sm text-muted-foreground leading-relaxed mb-4 max-w-160">
        {understanding.summary}
      </p>

      <div className="flex flex-col sm:flex-row gap-2 flex-wrap">
        <Button size="sm" onClick={onScrollToBrief}>
          <SparklesIcon data-icon="inline-start" />
          Build post brief
        </Button>
        <Button variant="outline" size="sm" onClick={onViewSources}>
          <SourceIcon data-icon="inline-start" />
          {copy.viewSourcesLabel(sourceCount)}
        </Button>
        <Button variant="outline" size="sm" onClick={onScrollToChat}>
          <MessageSquareIcon data-icon="inline-start" />
          {copy.chatLabel}
        </Button>
      </div>
    </div>
  );
}
