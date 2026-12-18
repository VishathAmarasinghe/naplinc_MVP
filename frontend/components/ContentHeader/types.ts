import { MenuSection } from '../Sidebar/types';

export interface BreadcrumbItem {
  id: string;
  label: string;
  path?: string;
  onClick?: () => void;
}

export interface ContentHeaderProps {
  /** Menu sections data for building breadcrumbs */
  sections: MenuSection[];
  /** Active item ID */
  activeItemId?: string;
  /** Active sub-item ID */
  activeSubItemId?: string;
  /** Custom page title (overrides menu item title) */
  title?: string;
  /** Custom description */
  description?: string;
  /** Custom breadcrumb items (overrides auto-generated breadcrumbs) */
  breadcrumbs?: BreadcrumbItem[];
  /** Show breadcrumb section */
  showBreadcrumb?: boolean;
  /** Show title section */
  showTitle?: boolean;
  /** Callback when breadcrumb item is clicked */
  onBreadcrumbClick?: (itemId: string, subItemId?: string) => void;
  /** Home label for breadcrumb */
  homeLabel?: string;
  /** Home path/ID */
  homePath?: string;
}

