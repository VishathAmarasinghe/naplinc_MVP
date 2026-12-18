'use client';

import { Box, Typography } from '@mui/material';
import { usePathname } from 'next/navigation';
import LayoutWrapper from '../../../layout-wrapper';
import { ContentHeader } from '@/components/ContentHeader';
import { sampleMenuData } from '@/components/Sidebar/sampleData';
import { getActiveIdsFromPath } from '@/utils/routing';
import { DashboardPageBox } from '@/components/layout/DashboardPageBox';
import { dashboardContentBelowHeaderSx } from '@/constants/layout';

export default function CarouselMakerPage() {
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
          showTitle
          title="Carousel Maker"
          description="Create LinkedIn carousels from your content."
          breadcrumbs={[
            { id: 'home', label: 'Home', path: '/' },
          ]}
        />
        <Typography variant="body1" color="text.secondary" sx={dashboardContentBelowHeaderSx}>
          Carousel Maker functionality goes here.
        </Typography>
      </DashboardPageBox>
    </LayoutWrapper>
  );
}
