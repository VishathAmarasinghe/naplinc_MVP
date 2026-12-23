'use client';

import * as React from 'react';
import type { PostGenerationTemplateMethodId } from '../postGenerationRoutes';
import { PostGenerationTemplateIllustration } from './PostGenerationTemplateIllustrations';
import { Card } from '@/components/ui/card';

export type PostGenerationTemplateCardProps = {
  templateId: PostGenerationTemplateMethodId;
  title: string;
  description: string;
  onClick: () => void;
};

export function PostGenerationTemplateCard({
  templateId,
  title,
  description,
  onClick,
}: PostGenerationTemplateCardProps) {
  return (
    <Card className="h-full gap-0 py-0 transition-shadow hover:shadow-md hover:ring-primary/40">
      <button
        type="button"
        className="w-full cursor-pointer text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 flex-1 flex flex-col items-stretch justify-start"
        onClick={onClick}
      >
        <div className="relative w-full aspect-[2.2_/_1] min-h-24 max-h-30 overflow-hidden shrink-0">
          <PostGenerationTemplateIllustration
            templateId={templateId}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="flex-1 flex flex-col items-start text-left p-3 gap-1">
          <h3 className="font-semibold text-sm text-foreground">{title}</h3>

          <span className="text-muted-foreground flex-1 text-xs line-clamp-2 overflow-hidden">
            {description}
          </span>
        </div>
      </button>
    </Card>
  );
}
