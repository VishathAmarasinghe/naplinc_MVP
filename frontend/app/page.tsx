'use client';

import { Box } from '@mui/material';
import { ContentHeader } from '../components/ContentHeader';
import { sampleMenuData } from '../components/Sidebar/sampleData';
import { usePathname } from 'next/navigation';
import { getActiveIdsFromPath } from '../utils/routing';
import LayoutWrapper from './layout-wrapper';

export default function Home() {
  const pathname = usePathname();
  
  // Get active IDs from current pathname
  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(
    sampleMenuData,
    pathname
  );

  return (
    <LayoutWrapper>
      <Box
        sx={{
          flexGrow: 1,
          p: 3,
          overflow: 'auto',
        }}
      >
        {/* Content Header with Breadcrumb and Title */}
        <ContentHeader
          sections={sampleMenuData}
          activeItemId={activeItemId}
          activeSubItemId={activeSubItemId}
          homeLabel="Home"
          homePath="/"
        />

        {/* Main Content Area */}
        <Box
          sx={{
            backgroundColor: 'background.paper',
            borderRadius: 2,
            p: 3,
            boxShadow: 1,
          }}
        >
          <h2>Dashboard Home</h2>
          <p>Current Path: {pathname}</p>
          <p>Active Item: {activeItemId || 'None'}</p>
          {activeSubItemId && <p>Active Sub Item: {activeSubItemId}</p>}
          <p style={{ marginTop: '1rem', color: '#666' }}>
            Navigate using the sidebar menu to see routing in action.
          </p>
        </Box>
      </Box>
    </LayoutWrapper>
  );
}
