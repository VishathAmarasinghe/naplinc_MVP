'use client';

import { ChevronDown } from 'lucide-react';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { cn } from '@/lib/utils';

interface SidebarSectionProps {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
  className?: string;
}

export function SidebarSection({
  title,
  defaultOpen = true,
  children,
  className,
}: SidebarSectionProps) {
  return (
    <Collapsible defaultOpen={defaultOpen} className={cn('border-b border-border', className)}>
      <CollapsibleTrigger className="group flex w-full items-center justify-between py-3 text-xs font-semibold tracking-wide text-muted-foreground hover:text-primary data-panel-open:text-primary">
        {title}
        <ChevronDown className="size-4 transition-transform [[data-panel-open]_&]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-4 pb-4">{children}</CollapsibleContent>
    </Collapsible>
  );
}
