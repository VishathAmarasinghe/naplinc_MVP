'use client';

import { Box } from '@mui/material';
import { usePathname } from 'next/navigation';
import LayoutWrapper from '../../layout-wrapper';
import { ContentHeader } from '@/components/ContentHeader';
import { sampleMenuData } from '@/components/Sidebar/sampleData';
import { getActiveIdsFromPath } from '@/utils/routing';
import { ContentPlanningListView } from './components/ContentPlanningListView';

export default function ContentPlanningPage() {
  const pathname = usePathname();
  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(sampleMenuData, pathname);

  return (
    <LayoutWrapper>
      <Box sx={{ flexGrow: 1, p: { xs: 2, sm: 3 }, overflow: 'auto' }}>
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
          ]}
        />
        <ContentPlanningListView />
      </Box>
    </LayoutWrapper>
  );
}
