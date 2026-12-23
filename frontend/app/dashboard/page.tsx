'use client';

import { ContentHeader } from '@/components/ContentHeader';
import { sampleMenuData } from '@/components/Sidebar/sampleData';
import { usePathname } from 'next/navigation';
import { getActiveIdsFromPath } from '@/utils/routing';
import LayoutWrapper from '../layout-wrapper';
import { DashboardPageBox } from '@/components/layout/DashboardPageBox';

export default function DashboardPage() {
  const pathname = usePathname();
  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(sampleMenuData, pathname);

  return (
    <LayoutWrapper>
      <DashboardPageBox>
        <ContentHeader
          sections={sampleMenuData}
          activeItemId={activeItemId}
          activeSubItemId={activeSubItemId}
          homeLabel="Home"
          homePath="/dashboard"
        />
        <div className="mt-3 rounded-xl border bg-card p-6 text-sm">
          <h2 className="text-lg font-semibold tracking-tight">Dashboard</h2>
          <p>Welcome To Your Naplinc Workspace.</p>
        </div>
      </DashboardPageBox>
    </LayoutWrapper>
  );
}
