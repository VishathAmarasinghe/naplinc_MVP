import * as React from 'react';
import { cn } from '@/lib/utils';

/** Standard scrollable page container for dashboard routes using ContentHeader. */
export function DashboardPageBox({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn('min-h-0 grow overflow-auto px-4 pt-3 pb-4 lg:px-6 lg:pb-6', className)}
      {...props}
    />
  );
}
