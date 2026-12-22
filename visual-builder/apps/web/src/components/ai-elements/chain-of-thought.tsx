import type { LucideIcon } from 'lucide-react';
import { BrainIcon, ChevronDownIcon, DotIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { createContext, memo, useContext, useMemo } from 'react';
import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useControllableState } from '@/hooks/useControllableState';
import { cn } from '@/lib/utils';

/**
 * AI Elements Chain of Thought (elements.ai-sdk.dev/components/chain-of-thought): an agent's steps as a folded timeline,
 * with a label, a description, and pictures between them. Adapted to Base UI's collapsible.
 */
type ChainOfThoughtContextValue = { isOpen: boolean; setIsOpen: (open: boolean) => void };
const ChainOfThoughtContext = createContext<ChainOfThoughtContextValue | null>(null);

const useChainOfThought = () => {
  const context = useContext(ChainOfThoughtContext);
  if (!context) throw new Error('ChainOfThought components must be used within ChainOfThought');
  return context;
};

export type ChainOfThoughtProps = ComponentProps<'div'> & { open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void };

export const ChainOfThought = memo(({ className, open, defaultOpen = false, onOpenChange, children, ...props }: ChainOfThoughtProps) => {
  const [isOpen, setIsOpen] = useControllableState({ prop: open, defaultProp: defaultOpen, onChange: onOpenChange });
  const value = useMemo(() => ({ isOpen, setIsOpen }), [isOpen, setIsOpen]);
  return (
    <ChainOfThoughtContext.Provider value={value}>
      <div className={cn('not-prose w-full space-y-2', className)} {...props}>{children}</div>
    </ChainOfThoughtContext.Provider>
  );
});

export type ChainOfThoughtHeaderProps = ComponentProps<typeof CollapsibleTrigger> & { icon?: LucideIcon };

export const ChainOfThoughtHeader = memo(({ className, children, icon: Icon = BrainIcon, ...props }: ChainOfThoughtHeaderProps) => {
  const { isOpen, setIsOpen } = useChainOfThought();
  return (
    <Collapsible open={isOpen} onOpenChange={(o) => setIsOpen(o)}>
      <CollapsibleTrigger className={cn('flex w-full items-center gap-2 text-left text-sm text-muted-foreground transition-colors hover:text-foreground', className)} {...props}>
        <Icon className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">{children ?? 'Chain of Thought'}</span>
        <ChevronDownIcon className={cn('size-4 shrink-0 transition-transform', isOpen ? 'rotate-180' : 'rotate-0')} aria-hidden />
      </CollapsibleTrigger>
    </Collapsible>
  );
});

export type ChainOfThoughtStepProps = ComponentProps<'div'> & {
  icon?: LucideIcon; label: ReactNode; description?: ReactNode; status?: 'complete' | 'active' | 'pending';
};

const stepStatusStyles = { active: 'text-foreground', complete: 'text-muted-foreground', pending: 'text-muted-foreground/50' };

export const ChainOfThoughtStep = memo(({ className, icon: Icon = DotIcon, label, description, status = 'complete', children, ...props }: ChainOfThoughtStepProps) => (
  <div className={cn('flex gap-2 text-sm animate-in fade-in-0 slide-in-from-top-2', stepStatusStyles[status], className)} {...props}>
    <div className="relative mt-0.5">
      <Icon className="size-4" aria-hidden />
      <div className="absolute top-6 bottom-0 left-1/2 -mx-px w-px bg-border" />
    </div>
    <div className="min-w-0 flex-1 space-y-1.5 overflow-hidden pb-1">
      <div>{label}</div>
      {description && <div className="text-xs text-muted-foreground">{description}</div>}
      {children}
    </div>
  </div>
));

export type ChainOfThoughtSearchResultsProps = ComponentProps<'div'>;
export const ChainOfThoughtSearchResults = memo(({ className, ...props }: ChainOfThoughtSearchResultsProps) => (
  <div className={cn('flex flex-wrap items-center gap-2', className)} {...props} />
));

export type ChainOfThoughtSearchResultProps = ComponentProps<typeof Badge>;
export const ChainOfThoughtSearchResult = memo(({ className, children, ...props }: ChainOfThoughtSearchResultProps) => (
  <Badge className={cn('gap-1 px-2 py-0.5 text-xs font-normal', className)} variant="secondary" {...props}>{children}</Badge>
));

export type ChainOfThoughtContentProps = ComponentProps<typeof CollapsibleContent>;

export const ChainOfThoughtContent = memo(({ className, children, ...props }: ChainOfThoughtContentProps) => {
  const { isOpen } = useChainOfThought();
  return (
    <Collapsible open={isOpen}>
      <CollapsibleContent className={cn('mt-2 space-y-3 outline-none data-[open]:animate-in data-[open]:fade-in-0', className)} {...props}>{children}</CollapsibleContent>
    </Collapsible>
  );
});

export type ChainOfThoughtImageProps = ComponentProps<'div'> & { caption?: string };

export const ChainOfThoughtImage = memo(({ className, children, caption, ...props }: ChainOfThoughtImageProps) => (
  <div className={cn('mt-1 space-y-1', className)} {...props}>
    <div className="relative flex max-h-[22rem] items-center justify-center overflow-hidden rounded-lg bg-muted p-2">{children}</div>
    {caption && <p className="text-xs text-muted-foreground">{caption}</p>}
  </div>
));

ChainOfThought.displayName = 'ChainOfThought';
ChainOfThoughtHeader.displayName = 'ChainOfThoughtHeader';
ChainOfThoughtStep.displayName = 'ChainOfThoughtStep';
ChainOfThoughtSearchResults.displayName = 'ChainOfThoughtSearchResults';
ChainOfThoughtSearchResult.displayName = 'ChainOfThoughtSearchResult';
ChainOfThoughtContent.displayName = 'ChainOfThoughtContent';
ChainOfThoughtImage.displayName = 'ChainOfThoughtImage';
