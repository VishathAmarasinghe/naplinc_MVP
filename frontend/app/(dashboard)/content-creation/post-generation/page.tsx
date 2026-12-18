'use client';

import { Box } from '@mui/material';
import { usePathname } from 'next/navigation';
import LayoutWrapper from '../../../layout-wrapper';
import { ContentHeader } from '@/components/ContentHeader';
import { DashboardPageBox } from '@/components/layout/DashboardPageBox';
import { dashboardContentBelowHeaderSx } from '@/constants/layout';
import { sampleMenuData } from '@/components/Sidebar/sampleData';
import { getActiveIdsFromPath } from '@/utils/routing';
import { PostGenerationView } from '@/components/contentCreation';

export default function PostGenerationPage() {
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
          homePath="/"
          showTitle={true}
          title="Post Generation"
          breadcrumbs={[
            { id: 'home', label: 'Home', path: '/' },
            { id: 'content-creation', label: 'Content Creation', path: '/content-creation' },
          ]}
        />
        <Box sx={dashboardContentBelowHeaderSx}>
          <PostGenerationView />
        </Box>
      </DashboardPageBox>
    </LayoutWrapper>
  );
}
