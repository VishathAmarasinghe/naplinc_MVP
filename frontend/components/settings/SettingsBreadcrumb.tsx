'use client';
import { ChevronRightIcon } from 'lucide-react';

export interface SettingsBreadcrumbProps {
  currentLabel: string;
}

/**
 * Settings page heading: primary title "Settings" with a compact current-section label (e.g. My Profile).
 */
export function SettingsBreadcrumb({ currentLabel }: SettingsBreadcrumbProps) {
  return (
    <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-2">
      <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
      <div className="inline-flex items-center gap-1 min-w-0" aria-current="page">
        <ChevronRightIcon className="size-4.5 text-muted-foreground shrink-0" />
        <p className="text-sm font-medium text-muted-foreground overflow-hidden text-ellipsis whitespace-nowrap">
          {currentLabel}
        </p>
      </div>
    </header>
  );
}
