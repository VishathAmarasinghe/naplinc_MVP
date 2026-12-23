'use client';

import * as React from 'react';
import { CircleCheckIcon, ListPlusIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export type AddToBriefIconButtonProps = {
  inBrief: boolean;
  onClick: () => void;
  disabled?: boolean;
  size?: 'small' | 'medium';
};

export function AddToBriefIconButton({
  inBrief,
  onClick,
  disabled,
  size = 'small',
}: AddToBriefIconButtonProps) {
  const label = inBrief ? 'Added to post brief' : 'Add to post brief';

  return (
    <Tooltip disabled={!label}>
      <TooltipTrigger
        render={
          <span>
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0"
              aria-label={label}
              disabled={disabled || inBrief}
              onClick={(e) => {
                e.stopPropagation();
                onClick();
              }}
            >
              {inBrief ? (
                <CircleCheckIcon className={cn('', size === 'small' ? '' : '')} />
              ) : (
                <ListPlusIcon className={cn('', size === 'small' ? '' : '')} />
              )}
            </Button>
          </span>
        }
      />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
