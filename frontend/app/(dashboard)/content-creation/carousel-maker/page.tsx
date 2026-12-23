'use client';

import { usePathname } from 'next/navigation';
import LayoutWrapper from '../../../layout-wrapper';
import { ContentHeader } from '@/components/ContentHeader';
import { sampleMenuData } from '@/components/Sidebar/sampleData';
import { getActiveIdsFromPath } from '@/utils/routing';
import { DashboardPageBox } from '@/components/layout/DashboardPageBox';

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
          breadcrumbs={[{ id: 'home', label: 'Home', path: '/' }]}
        />
        <p className="text-sm text-muted-foreground mt-3">
          Carousel Maker functionality goes here.
        </p>
      </DashboardPageBox>
    </LayoutWrapper>
  );
}
