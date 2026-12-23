import * as React from 'react';
import { cn } from '@/lib/utils';

export type PageTitleProps = {
  title: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
};

/** Page heading with its subtitle sitting directly underneath. */
export function PageTitle({ title, description, className }: PageTitleProps) {
  return (
    <div className={cn('text-left', className)}>
      <h1 className="text-xl leading-7 font-semibold tracking-tight">{title}</h1>
      {description ? (
        <p className="max-w-180 text-sm leading-5 text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}
