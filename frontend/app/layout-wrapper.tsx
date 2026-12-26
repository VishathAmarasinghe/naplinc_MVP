'use client';

import { AppSidebar } from '../components/Sidebar';
import { Topbar } from '../components/Topbar';
import { menuFor, sampleMenuData } from '../components/Sidebar/sampleData';
import { useWaitingCount } from '../components/posts/approval/useWaitingCount';
import { useWorkspaceRole } from '../components/posts/PostsList';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getActiveIdsFromPath, navigateToMenuItem } from '../utils/routing';

import { useAppDispatch, useAppSelector } from '../store/hooks';
import { getMe, logout, selectAuth, switchWorkspace } from '../store/slices/auth';
import type { TeamOption } from '../components/Topbar/types';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { Spinner } from '@/components/ui/spinner';
import { useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utils';
import { signInPath } from '@/lib/postLoginRedirect';
import { emitToast } from '@/utils/toastEvents';
import { LayoutChromeProvider, useLayoutChrome } from '@/contexts/LayoutChromeContext';

interface LayoutWrapperProps {
  children: React.ReactNode;
}

const STUDIO_URL = (process.env.NEXT_PUBLIC_STUDIO_URL || '').trim();

/** Full sidebar on wide screens, icon rail below. A manual toggle holds until the screen changes. */
function useResponsiveSidebar() {
  const isWide = useMediaQuery('(min-width: 72rem)', true);
  const [choice, setChoice] = useState<{ isWide: boolean; open: boolean } | null>(null);
  const open = choice?.isWide === isWide ? choice.open : isWide;
  return [open, (next: boolean) => setChoice({ isWide, open: next })] as const;
}

function LayoutShell({ children }: LayoutWrapperProps) {
  const { hideChrome } = useLayoutChrome();
  const [sidebarOpen, setSidebarOpen] = useResponsiveSidebar();
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { user, loading, isAuthenticated, authInitialized } = useAppSelector(selectAuth);

  const { workspaceId, isClient } = useWorkspaceRole();
  const waiting = useWaitingCount(workspaceId);
  const sections = useMemo(() => menuFor(isClient, waiting), [isClient, waiting]);

  // Initialize session (HttpOnly cookie from API domain)
  useEffect(() => {
    dispatch(getMe());
  }, [dispatch]);

  // Invalid or expired session (Cookie Present But /Auth/Me Failed)
  useEffect(() => {
    if (authInitialized && !isAuthenticated) {
      dispatch(logout());
      router.replace(signInPath(window.location.pathname, window.location.search));
    }
  }, [authInitialized, isAuthenticated, dispatch, router]);

  // Get active IDs from current pathname
  const { activeItemId, activeSubItemId } = getActiveIdsFromPath(sampleMenuData, pathname);

  const handleItemClick = (itemId: string, subItemId?: string) => {
    // Find the menu item
    let foundItem: { item: any; subItem?: any } | null = null;

    for (const section of sampleMenuData) {
      const item = section.items.find((i) => i.id === itemId);
      if (item) {
        const subItem = subItemId ? item.subItems?.find((sub) => sub.id === subItemId) : undefined;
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
    [dispatch, user?.activeWorkspaceId],
  );

  const handleAddWorkspaceFromTopbar = useCallback(() => {
    router.push('/settings/workspace/workspace-profile');
  }, [router]);

  if (loading && !isAuthenticated) {
    return (
      <div className="flex h-svh items-center justify-center">
        <Spinner className="size-8 text-primary" />
      </div>
    );
  }

  // Immersive flows hide the sidebar and top bar. `children` must keep the same place in the
  // tree either way: moving it would remount the page and drop a running generation.
  return (
    <SidebarProvider
      open={sidebarOpen}
      onOpenChange={setSidebarOpen}
      className="h-svh min-h-0 overflow-hidden"
      style={{ '--sidebar-width': '14rem' } as React.CSSProperties}
    >
      {!hideChrome ? (
        <AppSidebar
          sections={sections}
          activeItemId={activeItemId}
          activeSubItemId={activeSubItemId}
          onItemClick={handleItemClick}
          user={{
            name: user?.name || 'User',
            email: user?.email || '',
            avatar: user?.imageUrl || undefined,
          }}
          onLogout={handleLogout}
        />
      ) : null}
      <SidebarInset className="min-h-0 min-w-0 overflow-hidden">
        {!hideChrome ? (
          <Topbar
            team={currentTeam}
            teams={teams}
            onTeamChange={teams.length > 1 ? handleTeamChange : undefined}
            onAddWorkspace={handleAddWorkspaceFromTopbar}
            language="en"
          />
        ) : null}
        <div
          className={cn(
            '@container/page flex min-h-0 min-w-0 flex-1 flex-col',
            hideChrome ? 'overflow-auto' : 'overflow-hidden',
          )}
        >
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

export default function LayoutWrapper({ children }: LayoutWrapperProps) {
  return (
    <LayoutChromeProvider>
      <LayoutShell>{children}</LayoutShell>
    </LayoutChromeProvider>
  );
}
