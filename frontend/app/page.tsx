'use client';

import { ContentHeader } from '../components/ContentHeader';
import { sampleMenuData } from '../components/Sidebar/sampleData';
import { usePathname } from 'next/navigation';
import { getActiveIdsFromPath } from '../utils/routing';
import LayoutWrapper from './layout-wrapper';
import { DashboardPageBox } from '@/components/layout/DashboardPageBox';

export default function Home() {
  const pathname = usePathname();

  // Get active IDs from current pathname
  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(sampleMenuData, pathname);

  return (
    <LayoutWrapper>
      <DashboardPageBox>
        <ContentHeader
          sections={sampleMenuData}
          activeItemId={activeItemId}
          activeSubItemId={activeSubItemId}
          homeLabel="Home"
          homePath="/"
        />

        {/* Main Content Area */}
        <div className="mt-3 rounded-xl border bg-card p-6 text-sm">
          <h2 className="text-lg font-semibold tracking-tight">Dashboard Home</h2>
          <p>Current Path: {pathname}</p>
          <p>Active Item: {activeItemId || 'None'}</p>
          {activeSubItemId && <p>Active Sub Item: {activeSubItemId}</p>}
          <p className="mt-4 text-sm text-muted-foreground">
            Navigate using the sidebar menu to see routing in action.
          </p>
        </div>
      </DashboardPageBox>
    </LayoutWrapper>
  );
}
