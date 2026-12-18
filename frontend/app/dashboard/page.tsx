'use client';

import { Box } from '@mui/material';
import { ContentHeader } from '@/components/ContentHeader';
import { sampleMenuData } from '@/components/Sidebar/sampleData';
import { usePathname } from 'next/navigation';
import { getActiveIdsFromPath } from '@/utils/routing';
import LayoutWrapper from '../layout-wrapper';
import { DashboardPageBox } from '@/components/layout/DashboardPageBox';
import { dashboardContentBelowHeaderSx } from '@/constants/layout';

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
        <Box
          sx={{
            ...dashboardContentBelowHeaderSx,
            backgroundColor: 'background.paper',
            borderRadius: 2,
            p: 3,
            boxShadow: 1,
          }}
        >
          <h2>Dashboard</h2>
          <p>Welcome To Your Naplinc Workspace.</p>
        </Box>
      </DashboardPageBox>
    </LayoutWrapper>
  );
}
