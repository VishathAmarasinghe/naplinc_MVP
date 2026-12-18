/**
 * Routing utilities for connecting menu items to Next.js routes
 */

import { MenuSection, MenuItem, MenuSubItem } from '../components/Sidebar/types';

/**
 * Get the route path for a menu item
 * @param item - Menu item
 * @param subItem - Optional sub-item
 * @returns Route path string
 */
export const getRoutePath = (item: MenuItem, subItem?: MenuSubItem): string => {
  if (subItem && subItem.path) {
    return subItem.path;
  }
  return item.path || `/${item.id}`;
};

/**
 * Find menu item and sub-item by route path
 * @param sections - Menu sections
 * @param pathname - Current pathname from Next.js router
 * @returns Object with found item and sub-item, or null
 */
export const findMenuItemByPath = (
  sections: MenuSection[],
  pathname: string
): { item: MenuItem; subItem?: MenuSubItem; section: MenuSection } | null => {
  // Normalize pathname (remove trailing slash, handle root)
  const normalizedPath = pathname === '/' ? '/app' : pathname.replace(/\/$/, '');

  for (const section of sections) {
    for (const item of section.items) {
      // Check sub-items first (more specific than parent path matches)
      if (item.subItems) {
        for (const subItem of item.subItems) {
          if (subItem.path && normalizedPath === subItem.path) {
            return { item, subItem, section };
          }
        }
      }

      // Exact item path
      if (item.path && normalizedPath === item.path) {
        return { item, section };
      }

      if (item.matchPaths?.some((p) => normalizedPath === p.replace(/\/$/, ''))) {
        return { item, section };
      }
    }
  }

  // Longest-prefix match for items that own nested routes (e.g. `/settings/...`)
  let best:
    | { item: MenuItem; section: MenuSection; prefixLen: number }
    | null = null;

  for (const section of sections) {
    for (const item of section.items) {
      if (!item.matchChildPaths || !item.path) {
        continue;
      }
      const base = item.path.replace(/\/$/, '');
      const np = normalizedPath;
      if (np === base || np.startsWith(`${base}/`)) {
        const prefixLen = base.length;
        if (!best || prefixLen > best.prefixLen) {
          best = { item, section, prefixLen };
        }
      }
    }
  }

  if (best) {
    const { item, section } = best;
    return { item, section };
  }

  return null;
};

/**
 * Get active item IDs from pathname
 * @param sections - Menu sections
 * @param pathname - Current pathname from Next.js router
 * @returns Object with activeItemId and activeSubItemId
 */
export const getActiveIdsFromPath = (
  sections: MenuSection[],
  pathname: string
): { activeItemId?: string; activeSubItemId?: string } => {
  const result = findMenuItemByPath(sections, pathname);
  
  if (!result) {
    return {};
  }

  return {
    activeItemId: result.item.id,
    activeSubItemId: result.subItem?.id,
  };
};

/**
 * Navigate to a menu item route
 * @param router - Next.js router instance
 * @param item - Menu item
 * @param subItem - Optional sub-item
 */
export const navigateToMenuItem = (
  router: { push: (path: string) => void },
  item: MenuItem,
  subItem?: MenuSubItem
): void => {
  const path = getRoutePath(item, subItem);
  router.push(path);
};

