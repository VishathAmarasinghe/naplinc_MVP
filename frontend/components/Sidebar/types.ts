import { ReactNode } from 'react';

export interface MenuSubItem {
  id: string;
  title: string;
  path?: string;
  icon?: ReactNode;
}

export interface MenuItem {
  id: string;
  title: string;
  icon: ReactNode;
  path?: string;
  /**
   * When true, any pathname equal to `path` or starting with `path + '/'`
   * highlights this item (for nested routes such as `/settings/...`).
   */
  matchChildPaths?: boolean;
  /** Additional pathnames that highlight this item (e.g. related routes outside `path`). */
  matchPaths?: string[];
  subItems?: MenuSubItem[];
  badge?: string | number;
  badgeColor?: 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning';
}

export interface MenuSection {
  id: string;
  title: string;
  items: MenuItem[];
}

export interface SidebarProps {
  sections: MenuSection[];
  activeItemId?: string;
  activeSubItemId?: string;
  onItemClick?: (itemId: string, subItemId?: string) => void;
  /** Logo mark (image or icon). When the sidebar is expanded, `brandName` is shown beside it. */
  logo?: ReactNode;
  /** Shown next to the logo when the sidebar is expanded. */
  brandName?: string;
  collapsedWidth?: number;
  expandedWidth?: number;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

