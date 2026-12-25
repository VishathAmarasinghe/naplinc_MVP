'use client';

import { BrainIcon, ChevronDownIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { createContext, memo, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useControllableState } from '@/lib/carousel/chat/use-controllable';
import { cn } from '@/lib/utils';
import { Shimmer } from './shimmer';

/**
 * AI Elements Reasoning (elements.ai-sdk.dev/components/reasoning): a model's thinking, folded. Opens while it streams and
 * closes when it ends. Adapted: the content is plain text (our agents' thinking summaries) instead of Streamdown markdown.
 */
type ReasoningContextValue = { isStreaming: boolean; isOpen: boolean; setIsOpen: (open: boolean) => void; duration: number | undefined };
const ReasoningContext = createContext<ReasoningContextValue | null>(null);

export const useReasoning = () => {
  const context = useContext(ReasoningContext);
  if (!context) throw new Error('Reasoning components must be used within Reasoning');
  return context;
};

export type ReasoningProps = Omit<ComponentProps<typeof Collapsible>, 'open' | 'defaultOpen' | 'onOpenChange'> & {
  isStreaming?: boolean; open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void; duration?: number;
};

const AUTO_CLOSE_DELAY = 1000;

export const Reasoning = memo(({ className, isStreaming = false, open, defaultOpen, onOpenChange, duration: durationProp, children, ...props }: ReasoningProps) => {
  const explicitlyClosed = defaultOpen === false;
  const [isOpen, setIsOpen] = useControllableState<boolean>({ prop: open, defaultProp: defaultOpen ?? isStreaming, onChange: onOpenChange });
  const [duration, setDuration] = useControllableState<number | undefined>({ prop: durationProp, defaultProp: undefined });
  const everStreamed = useRef(isStreaming);
  const [autoClosed, setAutoClosed] = useState(false);
  const startedAt = useRef<number | null>(null);

  useEffect(() => {
    if (isStreaming) {
      everStreamed.current = true;
      startedAt.current ??= Date.now();
    } else if (startedAt.current !== null) {
      setDuration(Math.ceil((Date.now() - startedAt.current) / 1000));
      startedAt.current = null;
    }
  }, [isStreaming, setDuration]);
  useEffect(() => { if (isStreaming && !isOpen && !explicitlyClosed) setIsOpen(true); }, [isStreaming, isOpen, setIsOpen, explicitlyClosed]);
  useEffect(() => {
    if (!everStreamed.current || isStreaming || !isOpen || autoClosed) return;
    const t = setTimeout(() => { setIsOpen(false); setAutoClosed(true); }, AUTO_CLOSE_DELAY);
    return () => clearTimeout(t);
  }, [isStreaming, isOpen, setIsOpen, autoClosed]);

  const value = useMemo(() => ({ duration, isOpen, isStreaming, setIsOpen }), [duration, isOpen, isStreaming, setIsOpen]);
  return (
    <ReasoningContext.Provider value={value}>
      <Collapsible className={cn('not-prose', className)} open={isOpen} onOpenChange={(o) => setIsOpen(o)} {...props}>{children}</Collapsible>
    </ReasoningContext.Provider>
  );
});

export type ReasoningTriggerProps = ComponentProps<typeof CollapsibleTrigger> & { getThinkingMessage?: (isStreaming: boolean, duration?: number) => ReactNode };

const defaultThinkingMessage = (isStreaming: boolean, duration?: number) => {
  if (isStreaming || duration === 0) return <Shimmer duration={1}>Thinking...</Shimmer>;
  if (duration === undefined) return <p>Thought for a few seconds</p>;
  return <p>Thought for {duration} seconds</p>;
};

export const ReasoningTrigger = memo(({ className, children, getThinkingMessage = defaultThinkingMessage, ...props }: ReasoningTriggerProps) => {
  const { isStreaming, isOpen, duration } = useReasoning();
  return (
    <CollapsibleTrigger className={cn('flex w-full items-center gap-2 text-xs text-muted-foreground transition-colors hover:text-foreground', className)} {...props}>
      {children ?? (
        <>
          <BrainIcon className="size-3.5" aria-hidden />
          {getThinkingMessage(isStreaming, duration)}
          <ChevronDownIcon className={cn('size-3.5 transition-transform', isOpen ? 'rotate-180' : 'rotate-0')} aria-hidden />
        </>
      )}
    </CollapsibleTrigger>
  );
});

export type ReasoningContentProps = ComponentProps<typeof CollapsibleContent> & { children: string };

export const ReasoningContent = memo(({ className, children, ...props }: ReasoningContentProps) => (
  <CollapsibleContent className={cn('mt-2 text-xs text-muted-foreground outline-none data-[open]:animate-in data-[open]:fade-in-0', className)} {...props}>
    <p className="whitespace-pre-wrap">{children}</p>
  </CollapsibleContent>
));

Reasoning.displayName = 'Reasoning';
ReasoningTrigger.displayName = 'ReasoningTrigger';
ReasoningContent.displayName = 'ReasoningContent';
