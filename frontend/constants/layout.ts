import type { Theme } from '@mui/material/styles';

/**
 * Layout constants for the dashboard template
 * Centralized configuration for sidebar and topbar dimensions
 */

/** Stacking order for the repurpose session history drawer (above fixed topbar). */
export function contentRepurposeHistoryDrawerZIndex(theme: Theme): number {
  return theme.zIndex.modal;
}

export const SIDEBAR_WIDTHS = {
  /** Width of the sidebar when expanded (in pixels) */
  EXPANDED: 220,
  /** Width of the sidebar when collapsed (in pixels) */
  COLLAPSED: 72,
} as const;

export const TOPBAR_HEIGHT = {
  /** Height of the topbar (in pixels) */
  DEFAULT: 56,
} as const;

/** Horizontal / bottom padding for dashboard pages with ContentHeader. */
export const DASHBOARD_PAGE_PADDING_X = {
  xs: 2,
  sm: 2.5,
  md: 3,
} as const;

/** Reduced top padding — space below the fixed topbar is already reserved by Toolbar. */
export const DASHBOARD_PAGE_PADDING_TOP = {
  xs: 1,
  sm: 1.25,
  md: 1.5,
} as const;

export const DASHBOARD_PAGE_PADDING_BOTTOM = DASHBOARD_PAGE_PADDING_X;

/** Standard page shell padding (tighter top gap under topbar / breadcrumbs). */
export const dashboardPagePaddingSx = {
  pt: DASHBOARD_PAGE_PADDING_TOP,
  px: DASHBOARD_PAGE_PADDING_X,
  pb: DASHBOARD_PAGE_PADDING_BOTTOM,
} as const;

/** Gap between ContentHeader and main page content. */
export const dashboardContentBelowHeaderSx = {
  mt: 1,
} as const;

export const TOPBAR_DIMENSIONS = {
  /** Horizontal padding of the topbar toolbar */
  PADDING_X: 2.25,
  /** Team icon size (width and height in pixels) */
  TEAM_ICON_SIZE: 28,
  /** Team icon inner box size (width and height in pixels) */
  TEAM_ICON_INNER_SIZE: 18,
  /** Team icon inner box nested size (width and height in pixels) */
  TEAM_ICON_INNER_NESTED_SIZE: 10,
  /** Team name text font size */
  TEAM_NAME_FONT_SIZE: '0.9rem',
  /** Plan chip height (in pixels) */
  PLAN_CHIP_HEIGHT: 18,
  /** Plan chip font size */
  PLAN_CHIP_FONT_SIZE: '0.7rem',
  /** Plan chip label padding (spacing units) */
  PLAN_CHIP_PADDING: 0.875,
  /** Search button gap (spacing units) */
  SEARCH_BUTTON_GAP: 0.75,
  /** Search button padding (spacing units) */
  SEARCH_BUTTON_PADDING: { vertical: 0.5, horizontal: 1.25 },
  /** Search icon size (in pixels) */
  SEARCH_ICON_SIZE: 16,
  /** Search shortcut chip height (in pixels) */
  SEARCH_CHIP_HEIGHT: 18,
  /** Search shortcut chip font size */
  SEARCH_CHIP_FONT_SIZE: '0.65rem',
  /** Search shortcut chip padding (spacing units) */
  SEARCH_CHIP_PADDING: 0.625,
  /** Language button size (width and height in pixels) */
  LANGUAGE_BUTTON_SIZE: 32,
  /** Language icon size (in pixels) */
  LANGUAGE_ICON_SIZE: 18,
  /** Notification button size (width and height in pixels) */
  NOTIFICATION_BUTTON_SIZE: 32,
  /** Notification icon size (in pixels) */
  NOTIFICATION_ICON_SIZE: 18,
  /** Notification badge min width (in pixels) */
  NOTIFICATION_BADGE_MIN_WIDTH: 14,
  /** Notification badge height (in pixels) */
  NOTIFICATION_BADGE_HEIGHT: 14,
  /** Notification badge font size */
  NOTIFICATION_BADGE_FONT_SIZE: '0.6rem',
  /** Notification badge padding (spacing units) */
  NOTIFICATION_BADGE_PADDING: 3,
  /** Profile avatar size (width and height in pixels) */
  PROFILE_AVATAR_SIZE: 32,
  /** Profile avatar border width (in pixels) */
  PROFILE_AVATAR_BORDER: 1.5,
  /** Dropdown arrow icon size (in pixels) */
  DROPDOWN_ICON_SIZE: 18,
} as const;

export const SIDEBAR_DIMENSIONS = {
  /** Sidebar header height (uses TOPBAR_HEIGHT.DEFAULT) */
  HEADER_HEIGHT: TOPBAR_HEIGHT.DEFAULT,
  /** Sidebar header padding (spacing units) */
  HEADER_PADDING: { vertical: 1, horizontal: 2 },
  /** Logo container size (width and height in pixels) */
  LOGO_SIZE: 20,
  /** Logo font size */
  LOGO_FONT_SIZE: '1.25rem',
} as const;

/**
 * Type for sidebar width values
 */
export type SidebarWidth = typeof SIDEBAR_WIDTHS[keyof typeof SIDEBAR_WIDTHS];

/**
 * Get the sidebar width based on open state
 * @param isOpen - Whether the sidebar is open
 * @returns The width in pixels
 */
export const getSidebarWidth = (isOpen: boolean): number => {
  return isOpen ? SIDEBAR_WIDTHS.EXPANDED : SIDEBAR_WIDTHS.COLLAPSED;
};

