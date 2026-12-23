'use client';

import * as React from 'react';
import type { ContentRepurposeSourceId } from '../contentRepurposeRoutes';
import { FileTextIcon, GlobeIcon, LayersIcon, NotebookPenIcon, SparklesIcon } from 'lucide-react';
import { YouTubeIcon } from '@/components/icons/brand-icons';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const ACCENT_BY_SOURCE: Record<ContentRepurposeSourceId, string> = {
  documents: '#8B5CF6',
  'web-content': '#3B82F6',
  youtube: '#F43F5E',
  notes: '#F59E0B',
  'multi-source': '#6366F1',
};

const ICON_BY_SOURCE: Record<ContentRepurposeSourceId, React.ReactNode> = {
  documents: <FileTextIcon className="size-5" />,
  'web-content': <GlobeIcon className="size-5" />,
  youtube: <YouTubeIcon className="size-5" />,
  notes: <NotebookPenIcon className="size-5" />,
  'multi-source': <LayersIcon className="size-5" />,
};

export type ContentRepurposeSourceCardProps = {
  sourceId: ContentRepurposeSourceId;
  title: string;
  description: string;
  tags: string[];
  premium?: boolean;
  onClick: () => void;
};

export function ContentRepurposeSourceCard({
  sourceId,
  title,
  description,
  tags,
  premium,
  onClick,
}: ContentRepurposeSourceCardProps) {
  const accent = ACCENT_BY_SOURCE[sourceId];
  const icon = ICON_BY_SOURCE[sourceId];

  return (
    <Card
      className="h-full gap-0 py-0 transition-shadow hover:shadow-md hover:ring-(--card-accent)"
      style={{ '--card-accent': accent } as React.CSSProperties}
    >
      <button
        type="button"
        className="block w-full cursor-pointer text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 h-full"
        onClick={onClick}
      >
        <div className="p-4 flex flex-row items-start gap-3 last:pb-4">
          <div
            className="shrink-0 w-10 h-10 rounded-lg flex items-center justify-center [&_svg]:text-2xl"
            style={{
              backgroundColor: `color-mix(in oklab, ${accent} 10%, transparent)`,
              color: accent,
            }}
          >
            {icon}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex gap-2 items-start mb-1">
              <h3 className="text-sm font-medium flex-1 min-w-0">{title}</h3>
              {premium ? (
                <div
                  className="shrink-0 flex items-center gap-0.5 px-1.5 py-0.5 rounded-md"
                  style={{
                    backgroundColor: `color-mix(in oklab, ${accent} 10%, transparent)`,
                    color: accent,
                  }}
                >
                  <SparklesIcon className="size-3" />
                  <span className="font-semibold text-xs leading-none">PREMIUM</span>
                </div>
              ) : null}
            </div>

            <span
              className={cn('text-xs text-muted-foreground block', tags.length ? 'mb-2' : 'mb-0')}
            >
              {description}
            </span>

            {tags.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {tags.map((tag) => (
                  <Badge
                    variant="secondary"
                    className="font-medium border"
                    style={{
                      backgroundColor: `color-mix(in oklab, ${accent} 8%, transparent)`,
                      color: accent,
                      borderColor: `color-mix(in oklab, ${accent} 15%, transparent)`,
                    }}
                    key={tag}
                  >
                    {tag}
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </button>
    </Card>
  );
}

/** Icon box for workflow placeholder pages (matches hub card accent). */
export function ContentRepurposeSourceIcon({
  sourceId,
  size = 40,
}: {
  sourceId: ContentRepurposeSourceId;
  size?: number;
}) {
  const accent = ACCENT_BY_SOURCE[sourceId];
  const icon = ICON_BY_SOURCE[sourceId];

  return (
    <div
      className="shrink-0 rounded-lg flex items-center justify-center"
      style={{
        width: size,
        height: size,
        backgroundColor: `color-mix(in oklab, ${accent} 10%, transparent)`,
        color: accent,
      }}
    >
      {icon}
    </div>
  );
}
