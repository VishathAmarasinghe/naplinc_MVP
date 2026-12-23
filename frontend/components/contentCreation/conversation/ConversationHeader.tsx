'use client';

import { IDEATION_CHAT_PRODUCT } from './conversationConstants';
import { MessageSquareIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export type ConversationHeaderProps = {
  readinessScore: number;
  generationReady: boolean;
};

export function ConversationHeader({ readinessScore, generationReady }: ConversationHeaderProps) {
  const pct = Math.round(readinessScore * 100);

  return (
    <div className="px-4 sm:px-6 py-4 border-b bg-card/80 backdrop-blur-sm">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-primary/10 text-primary shrink-0">
          <MessageSquareIcon className="size-4" />
        </div>
        <div className="flex-1 min-w-0">
          <h6 className="text-lg tracking-tight font-medium leading-tight">
            {IDEATION_CHAT_PRODUCT.title}
          </h6>
          <p className="text-sm text-muted-foreground mt-0.5 leading-relaxed">
            {IDEATION_CHAT_PRODUCT.tagline}
          </p>
        </div>
        <Badge
          variant={generationReady ? 'secondary' : 'outline'}
          className={cn(generationReady && 'bg-success/10 text-success')}
        >
          {generationReady ? 'Ready to draft' : `${pct}% context`}
        </Badge>
      </div>
    </div>
  );
}
