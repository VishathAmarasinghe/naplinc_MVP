'use client';

import { ThemeToggle } from '@/components/app-shell/theme-toggle';

interface AppHeaderProps {
  title?: string;
  actions?: React.ReactNode;
}

export function AppHeader({ title = 'Carousel Maker', actions }: AppHeaderProps) {
  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card px-4">
      <h1 className="text-base font-semibold tracking-tight text-foreground">{title}</h1>
      <div className="flex items-center gap-2">
        <ThemeToggle />
        {actions}
      </div>
    </header>
  );
}
