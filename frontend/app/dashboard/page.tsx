'use client';

import { Box } from '@mui/material';
import { ContentHeader } from '@/components/ContentHeader';
import { sampleMenuData } from '@/components/Sidebar/sampleData';
import { usePathname } from 'next/navigation';
import { getActiveIdsFromPath } from '@/utils/routing';
import LayoutWrapper from '../layout-wrapper';

export default function DashboardPage() {
  const pathname = usePathname();
  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(sampleMenuData, pathname);

  return (
    <LayoutWrapper>
      <Box
        sx={{
          flexGrow: 1,
          p: 3,
          overflow: 'auto',
        }}
      >
        <ContentHeader
          sections={sampleMenuData}
          activeItemId={activeItemId}
          activeSubItemId={activeSubItemId}
          homeLabel="Home"
          homePath="/dashboard"
        />
        <Box
          sx={{
            backgroundColor: 'background.paper',
            borderRadius: 2,
            p: 3,
            boxShadow: 1,
          }}
        >
          <h2>Dashboard</h2>
          <p>Welcome To Your Naplinc Workspace.</p>
        </Box>
      </Box>
    </LayoutWrapper>
  );
}
