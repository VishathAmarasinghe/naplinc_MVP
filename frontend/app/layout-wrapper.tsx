'use client';

import { Box, Toolbar } from '@mui/material';
import { Sidebar } from '../components/Sidebar';
import { Topbar } from '../components/Topbar';
import { sampleMenuData } from '../components/Sidebar/sampleData';
import { SIDEBAR_DIMENSIONS, SIDEBAR_WIDTHS, TOPBAR_HEIGHT } from '../constants';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getActiveIdsFromPath, navigateToMenuItem } from '../utils/routing';

import { useAppDispatch, useAppSelector } from '../store/hooks';
import { getMe, logout, selectAuth, switchWorkspace } from '../store/slices/auth';
import type { TeamOption } from '../components/Topbar/types';
import { CircularProgress } from '@mui/material';
import { emitToast } from '@/utils/toastEvents';
import { LayoutChromeProvider, useLayoutChrome } from '@/contexts/LayoutChromeContext';

interface LayoutWrapperProps {
  children: React.ReactNode;
}

const STUDIO_URL = (process.env.NEXT_PUBLIC_STUDIO_URL || '').trim();

function LayoutShell({ children }: LayoutWrapperProps) {
  const { hideChrome } = useLayoutChrome();
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { user, loading, isAuthenticated, authInitialized } = useAppSelector(selectAuth);
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);

  // Initialize session (HttpOnly cookie from API domain)
  useEffect(() => {
    dispatch(getMe());
  }, [dispatch]);

  // Invalid or expired session (Cookie Present But /Auth/Me Failed)
  useEffect(() => {
    if (authInitialized && !isAuthenticated) {
      dispatch(logout());
      router.replace('/signin');
    }
  }, [authInitialized, isAuthenticated, dispatch, router]);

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
      if (foundItem.item.id === 'naplinc-studio' && !foundItem.subItem) {
        if (!STUDIO_URL) {
          emitToast('Set NEXT_PUBLIC_STUDIO_URL to open Naplinc Studio.', 'warning');
          router.push('/content-creation/naplinc-studio');
          return;
        }

        const newTab = window.open(STUDIO_URL, '_blank', 'noopener,noreferrer');
        if (!newTab) {
          emitToast('Popup blocked. Please allow popups and try again.', 'warning');
        }
        return;
      }
      navigateToMenuItem(router, foundItem.item, foundItem.subItem);
    }
  };

  const handleSidebarOpenChange = (open: boolean) => {
    setSidebarOpen(open);
  };

  const handleLogout = async () => {
    await dispatch(logout());
    router.replace('/signin');
  };

  const teams = useMemo<TeamOption[]>(() => {
    const w = user?.workspaces;
    if (!Array.isArray(w) || w.length === 0) return [];
    return w.map((ws: { id: string; name: string; plan?: string; imageUrl?: string | null }) => ({
      id: ws.id,
      name: ws.name,
      plan: ws.plan || 'Free',
      imageUrl: ws.imageUrl ?? undefined,
    }));
  }, [user?.workspaces]);

  const currentTeam = useMemo<TeamOption>(() => {
    if (teams.length === 0) {
      return { id: '-', name: 'Workspace', plan: 'Free' };
    }
    const id = user?.activeWorkspaceId;
    const found = id ? teams.find((t) => t.id === id) : undefined;
    return found ?? teams[0];
  }, [teams, user?.activeWorkspaceId]);

  const handleTeamChange = useCallback(
    (teamId: string) => {
      if (!teamId || teamId === user?.activeWorkspaceId) return;
      void dispatch(switchWorkspace(teamId));
    },
    [dispatch, user?.activeWorkspaceId]
  );

  const handleAddWorkspaceFromTopbar = useCallback(() => {
    router.push('/settings/workspace/workspace-profile');
  }, [router]);

  if (loading && !isAuthenticated) {
    return (
      <Box sx={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', height: '100vh', width: '100%', overflow: 'hidden' }}>
      {!hideChrome ? (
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
      ) : null}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          flexShrink: hideChrome ? 1 : undefined,
          width: hideChrome ? '100%' : undefined,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          alignSelf: hideChrome ? 'stretch' : undefined,
          backgroundColor: 'background.default',
        }}
      >
        {!hideChrome ? (
        <Topbar
          sidebarOpen={sidebarOpen}
          sidebarWidth={SIDEBAR_WIDTHS.EXPANDED}
          sidebarCollapsedWidth={SIDEBAR_WIDTHS.COLLAPSED}
          team={currentTeam}
          teams={teams}
          onTeamChange={teams.length > 1 ? handleTeamChange : undefined}
          onAddWorkspace={handleAddWorkspaceFromTopbar}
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
            name: user?.name || 'User',
            avatar: user?.imageUrl || undefined,
            email: user?.email || '',
          }}
          onLogout={handleLogout}
        />
        ) : null}
        {!hideChrome ? (
          <Toolbar
            disableGutters
            sx={{
              minHeight: TOPBAR_HEIGHT.DEFAULT,
              height: TOPBAR_HEIGHT.DEFAULT,
            }}
          />
        ) : null}
        <Box
          sx={{
            flex: 1,
            minHeight: 0,
            width: hideChrome ? '100%' : undefined,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: hideChrome ? 'stretch' : undefined,
            overflow: hideChrome ? 'auto' : 'hidden',
          }}
        >
          {children}
        </Box>
      </Box>
    </Box>
  );
}

export default function LayoutWrapper({ children }: LayoutWrapperProps) {
  return (
    <LayoutChromeProvider>
      <LayoutShell>{children}</LayoutShell>
    </LayoutChromeProvider>
  );
}

