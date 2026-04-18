import { MenuSection, MenuItem, MenuSubItem } from '../Sidebar/types';
import { BreadcrumbItem } from './types';
import { getRoutePath } from '../../utils/routing';

/**
 * Find a menu item by ID across all sections
 */
export const findMenuItem = (
  sections: MenuSection[],
  itemId: string
): { item: MenuItem; section: MenuSection } | null => {
  for (const section of sections) {
    const item = section.items.find((i) => i.id === itemId);
    if (item) {
      return { item, section };
    }
  }
  return null;
};

/**
 * Find a sub-item by ID within a menu item
 */
export const findSubItem = (
  item: MenuItem,
  subItemId: string
): MenuSubItem | null => {
  return item.subItems?.find((sub) => sub.id === subItemId) || null;
};

/**
 * Build breadcrumb items from menu structure
 */
export const buildBreadcrumbs = (
  sections: MenuSection[],
  activeItemId?: string,
  activeSubItemId?: string,
  homeLabel: string = 'Home',
  homePath?: string
): BreadcrumbItem[] => {
  const breadcrumbs: BreadcrumbItem[] = [];

  // Add home breadcrumb
  if (homePath) {
    breadcrumbs.push({
      id: 'home',
      label: homeLabel,
      path: homePath,
    });
  } else {
    breadcrumbs.push({
      id: 'home',
      label: homeLabel,
    });
  }

  // If no active item, return just home
  if (!activeItemId) {
    return breadcrumbs;
  }

  // Find the active menu item
  const menuItemResult = findMenuItem(sections, activeItemId);
  if (!menuItemResult) {
    return breadcrumbs;
  }

  const { item, section } = menuItemResult;

  // Add section title (optional - you might want to skip this)
  // breadcrumbs.push({
  //   id: section.id,
  //   label: section.title,
  // });

  // Add menu item
  breadcrumbs.push({
    id: item.id,
    label: item.title,
    path: item.path || `/${item.id}`,
  });

  // Add sub-item if exists
  if (activeSubItemId) {
    const subItem = findSubItem(item, activeSubItemId);
    if (subItem) {
      breadcrumbs.push({
        id: subItem.id,
        label: subItem.title,
        path: subItem.path || getRoutePath(item, subItem),
      });
    }
  }

  return breadcrumbs;
};

/**
 * Get page title from menu structure or custom title
 */
export const getPageTitle = (
  sections: MenuSection[],
  activeItemId?: string,
  activeSubItemId?: string,
  customTitle?: string
): string => {
  // Return custom title if provided
  if (customTitle) {
    return customTitle;
  }

  // If no active item, return default
  if (!activeItemId) {
    return 'Dashboard';
  }

  // Find the active menu item
  const menuItemResult = findMenuItem(sections, activeItemId);
  if (!menuItemResult) {
    return 'Dashboard';
  }

  const { item } = menuItemResult;

  // If there's a sub-item, use sub-item title
  if (activeSubItemId) {
    const subItem = findSubItem(item, activeSubItemId);
    if (subItem) {
      return subItem.title;
    }
  }

  // Otherwise use menu item title
  return item.title;
};

