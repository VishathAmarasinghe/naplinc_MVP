'use client';
import { WandSparklesIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export type ConversationReadyBarProps = {
  generationReady: boolean;
  readinessScore: number;
  disabled?: boolean;
  onGenerateDraft: () => void;
};

export function ConversationReadyBar({
  generationReady,
  readinessScore,
  disabled,
  onGenerateDraft,
}: ConversationReadyBarProps) {
  return (
    <div
      className={cn(
        'px-4 sm:px-6 py-3 border-t flex items-center justify-between gap-4 flex-wrap',
        generationReady ? 'bg-success/6' : 'bg-card/90',
      )}
    >
      <p className="text-sm text-muted-foreground flex-1 min-w-50">
        {generationReady
          ? 'Nappy has enough context to draft a strong post.'
          : `Keep chatting — context is at ${Math.round(readinessScore * 100)}%. Draft unlocks when your idea is clear enough.`}
      </p>
      <Button
        className="shrink-0"
        disabled={!generationReady || disabled}
        onClick={onGenerateDraft}
      >
        <WandSparklesIcon data-icon="inline-start" />
        Generate draft
      </Button>
    </div>
  );
}
