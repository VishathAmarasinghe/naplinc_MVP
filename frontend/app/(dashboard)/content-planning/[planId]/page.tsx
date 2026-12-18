'use client';

import { Box } from '@mui/material';
import { useParams, usePathname } from 'next/navigation';
import LayoutWrapper from '../../../layout-wrapper';
import { ContentHeader } from '@/components/ContentHeader';
import { sampleMenuData } from '@/components/Sidebar/sampleData';
import { getActiveIdsFromPath } from '@/utils/routing';
import { PlanDetailView } from '../components/PlanDetailView';
import { DashboardPageBox } from '@/components/layout/DashboardPageBox';

export default function ContentPlanDetailPage() {
  const pathname = usePathname();
  const params = useParams<{ planId: string }>();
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
          showTitle={false}
          breadcrumbs={[
            { id: 'home', label: 'Home', path: '/' },
            { id: 'content-planning-home', label: 'Content Planning', path: '/content-planning' },
            { id: 'content-planning-detail', label: 'Plan Detail' },
          ]}
        />
        <PlanDetailView planId={params.planId} />
      </DashboardPageBox>
    </LayoutWrapper>
  );
}
