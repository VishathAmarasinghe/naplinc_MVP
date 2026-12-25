'use client';

import type { ComponentProps, ReactNode } from 'react';
import { createContext, memo, useContext } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * AI Elements Confirmation (ui.shadcn.com/docs/ai-elements/base/confirmation): the agent stops and asks the user before
 * it goes on. While the request is open it shows its actions; once answered it shows what was chosen. Adapted: our own
 * three states instead of the AI SDK's tool approval parts, so a card of the run (a question, the words, a stopped run)
 * can sit in the conversation as the agent's request.
 */
export type ConfirmationState = 'requested' | 'accepted' | 'rejected';

const ConfirmationContext = createContext<ConfirmationState>('requested');

export type ConfirmationProps = ComponentProps<'section'> & { state?: ConfirmationState };

export const Confirmation = memo(({ className, state = 'requested', ...props }: ConfirmationProps) => (
  <ConfirmationContext.Provider value={state}>
    <section data-slot="confirmation" data-state={state}
      className={cn('not-prose flex w-full flex-col gap-2 rounded-lg border px-3 py-2.5 text-sm data-[state=requested]:border-amber-500/40 data-[state=requested]:bg-amber-500/5', className)}
      {...props} />
  </ConfirmationContext.Provider>
));

export type ConfirmationTitleProps = ComponentProps<'div'> & { icon?: ReactNode };

export const ConfirmationTitle = memo(({ className, icon, children, ...props }: ConfirmationTitleProps) => (
  <div className={cn('flex items-center gap-2 font-medium text-foreground', className)} {...props}>
    {icon && <span className="text-amber-600 [&_svg]:size-4" aria-hidden>{icon}</span>}
    <span className="min-w-0 flex-1">{children}</span>
  </div>
));

export const ConfirmationDescription = memo(({ className, ...props }: ComponentProps<'p'>) => (
  <p className={cn('text-xs text-muted-foreground', className)} {...props} />
));

/** Shown only while the request is open. */
export const ConfirmationRequest = ({ children }: { children: ReactNode }) => (useContext(ConfirmationContext) === 'requested' ? <>{children}</> : null);
/** Shown once the user accepted. */
export const ConfirmationAccepted = ({ children }: { children: ReactNode }) => (useContext(ConfirmationContext) === 'accepted' ? <>{children}</> : null);
/** Shown once the user declined. */
export const ConfirmationRejected = ({ children }: { children: ReactNode }) => (useContext(ConfirmationContext) === 'rejected' ? <>{children}</> : null);

export const ConfirmationActions = memo(({ className, ...props }: ComponentProps<'div'>) => (
  <div className={cn('flex flex-wrap items-center gap-2', className)} {...props} />
));

export type ConfirmationActionProps = ComponentProps<typeof Button>;

export const ConfirmationAction = memo(({ size = 'sm', type = 'button', ...props }: ConfirmationActionProps) => <Button size={size} type={type} {...props} />);

Confirmation.displayName = 'Confirmation';
ConfirmationTitle.displayName = 'ConfirmationTitle';
ConfirmationDescription.displayName = 'ConfirmationDescription';
ConfirmationActions.displayName = 'ConfirmationActions';
ConfirmationAction.displayName = 'ConfirmationAction';
