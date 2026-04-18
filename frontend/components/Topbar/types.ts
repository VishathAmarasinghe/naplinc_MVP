import { ReactNode } from 'react';

export interface NotificationItem {
  id: string;
  count?: number;
  onClick?: () => void;
}

export interface TeamOption {
  id: string;
  name: string;
  plan?: 'Free' | 'Pro' | 'Enterprise';
  icon?: ReactNode;
}

export interface TopbarProps {
  team?: TeamOption;
  onTeamChange?: (teamId: string) => void;
  teams?: TeamOption[];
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
    onClick?: () => void;
  };
  sidebarOpen?: boolean;
  sidebarWidth?: number;
  sidebarCollapsedWidth?: number;
}

