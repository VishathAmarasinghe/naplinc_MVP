'use client';

import { Box, Toolbar } from '@mui/material';
import { Sidebar } from '../components/Sidebar';
import { Topbar } from '../components/Topbar';
import { sampleMenuData } from '../components/Sidebar/sampleData';
import { SIDEBAR_DIMENSIONS, SIDEBAR_WIDTHS } from '../constants';
import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getActiveIdsFromPath, navigateToMenuItem } from '../utils/routing';

interface LayoutWrapperProps {
  children: React.ReactNode;
}

export default function LayoutWrapper({ children }: LayoutWrapperProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);

  // Get active IDs from current pathname
  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(
    sampleMenuData,
    pathname
  );

  const handleItemClick = (itemId: string, subItemId?: string) => {
    // Find the menu item
    let foundItem: { item: any; subItem?: any } | null = null;

    for (const section of sampleMenuData) {
      const item = section.items.find((i) => i.id === itemId);
      if (item) {
        const subItem = subItemId
          ? item.subItems?.find((sub) => sub.id === subItemId)
          : undefined;
        foundItem = { item, subItem };
        break;
      }
    }

    if (foundItem) {
      navigateToMenuItem(router, foundItem.item, foundItem.subItem);
    }
  };

  const handleSidebarOpenChange = (open: boolean) => {
    setSidebarOpen(open);
  };

  return (
    <Box sx={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar
        sections={sampleMenuData}
        activeItemId={activeItemId}
        activeSubItemId={activeSubItemId}
        onItemClick={handleItemClick}
        open={sidebarOpen}
        onOpenChange={handleSidebarOpenChange}
        logo={
          <Box
            component="img"
            src="/og-image.png"
            alt="Naplinc"
            sx={{
              width: SIDEBAR_DIMENSIONS.LOGO_SIZE,
              height: SIDEBAR_DIMENSIONS.LOGO_SIZE,
              objectFit: 'contain',
              display: 'block',
            }}
          />
        }
      />
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: 'background.default',
        }}
      >
        <Topbar
          sidebarOpen={sidebarOpen}
          sidebarWidth={SIDEBAR_WIDTHS.EXPANDED}
          sidebarCollapsedWidth={SIDEBAR_WIDTHS.COLLAPSED}
          team={{
            id: 'team1',
            name: 'Team 1',
            plan: 'Free',
          }}
          teams={[
            { id: 'team1', name: 'Team 1', plan: 'Free' },
            { id: 'team2', name: 'Team 2', plan: 'Pro' },
            { id: 'team3', name: 'Team 3', plan: 'Enterprise' },
          ]}
          searchPlaceholder="Search"
          searchShortcut="⌘K"
          language="en"
          languages={[
            { code: 'en', name: 'English', flag: <span>🇬🇧</span> },
            { code: 'es', name: 'Spanish', flag: <span>🇪🇸</span> },
            { code: 'fr', name: 'French', flag: <span>🇫🇷</span> },
          ]}
          notifications={[
            { id: 'notifications', count: 3 },
            { id: 'people', count: 5 },
            { id: 'flower', count: 2 },
          ]}
          profile={{
            name: 'John Doe',
            avatar: undefined,
            email: 'john.doe@example.com',
          }}
        />
        <Toolbar />
        {children}
      </Box>
    </Box>
  );
}

