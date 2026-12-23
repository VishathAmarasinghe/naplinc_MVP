import { ReactNode } from 'react';

export interface NotificationItem {
  id: 'notifications' | 'people' | 'flower';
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
  onNotificationClick?: (id: NotificationItem['id']) => void;
}
