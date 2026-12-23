'use client';

import { usePathname } from 'next/navigation';
import { useMemo } from 'react';
import { getSettingsNavMeta } from './settingsNavConfig';
import { SettingsBreadcrumb } from './SettingsBreadcrumb';
import { SettingsSubNav } from './SettingsSubNav';

export function SettingsLayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const meta = useMemo(() => getSettingsNavMeta(pathname), [pathname]);
  const currentLabel = meta?.currentLabel ?? 'General';

  return (
    <div className="flex-1 min-h-0 flex flex-col page-gutter pt-3 pb-4 lg:pb-6 overflow-hidden">
      <SettingsBreadcrumb currentLabel={currentLabel} />
      <div className="flex min-h-0 flex-1 flex-col items-stretch overflow-hidden rounded-xl border bg-card @4xl/page:flex-row">
        <SettingsSubNav />
        <section className="@container/section flex-1 min-w-0 min-h-0 overflow-auto p-4 @4xl/page:p-6">
          {children}
        </section>
      </div>
    </div>
  );
}
