import { ReactNode } from 'react';

export interface NotificationItem {
  id: string;
  count?: number;
  onClick?: () => void;
}

export interface TeamOption {
  id: string;
  name: string;
  /** Billing or workspace plan label from the API (e.g. Free, Pro). */
  plan?: string;
  /** Workspace photo URL from the API (optional). */
  imageUrl?: string | null;
  /** When set, overrides `imageUrl` and the default workspace icon. */
  icon?: ReactNode;
}

export interface TopbarProps {
  team?: TeamOption;
  onTeamChange?: (teamId: string) => void;
  teams?: TeamOption[];
  /** When set, the workspace menu includes "Add Workspace" and calls this (e.g. navigate to workspace profile). */
  onAddWorkspace?: () => void;
  searchPlaceholder?: string;
  searchShortcut?: string;
  onSearchClick?: () => void;
  language?: string;
  onLanguageChange?: (language: string) => void;
  languages?: Array<{ code: string; name: string; flag?: ReactNode }>;
  notifications?: NotificationItem[];
  onNotificationClick?: (id: string) => void;
  profile?: {
    name?: string;
    avatar?: string;
    email?: string;
    /** @deprecated Use profile menu / onLogout instead */
    onClick?: () => void;
  };
  /** Called when the user chooses Log Out from the profile menu */
  onLogout?: () => void;
  sidebarOpen?: boolean;
  sidebarWidth?: number;
  sidebarCollapsedWidth?: number;
}

