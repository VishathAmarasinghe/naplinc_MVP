'use client';

import React from 'react';
import { Box, Typography } from '@mui/material';
import { ContentHeaderProps } from './types';
import { Breadcrumb } from './Breadcrumb';
import { buildBreadcrumbs, getPageTitle } from './utils';
import { useTheme } from '@mui/material/styles';
import { useRouter } from 'next/navigation';

export const ContentHeader: React.FC<ContentHeaderProps> = ({
  sections,
  activeItemId,
  activeSubItemId,
  title,
  description,
  breadcrumbs,
  showBreadcrumb = true,
  showTitle = true,
  onBreadcrumbClick,
  homeLabel = 'Home',
  homePath,
}) => {
  const theme = useTheme();
  const router = useRouter();

  // Build breadcrumbs
  const autoBreadcrumbs = React.useMemo(
    () => buildBreadcrumbs(sections, activeItemId, activeSubItemId, homeLabel, homePath),
    [sections, activeItemId, activeSubItemId, homeLabel, homePath]
  );

  const finalBreadcrumbs = breadcrumbs || autoBreadcrumbs;

  // Get page title
  const pageTitle = React.useMemo(
    () => getPageTitle(sections, activeItemId, activeSubItemId, title),
    [sections, activeItemId, activeSubItemId, title]
  );

  // Handle breadcrumb click
  const handleBreadcrumbClick = (breadcrumbItem: { id: string; label: string; path?: string; onClick?: () => void }) => {
    if (breadcrumbItem.onClick) {
      breadcrumbItem.onClick();
      return;
    }

    // If path exists, use Next.js router for navigation
    if (breadcrumbItem.path) {
      router.push(breadcrumbItem.path);
      return;
    }

    // Fallback to callback if provided
    if (onBreadcrumbClick) {
      // Try to determine if it's a sub-item by checking if the item ID matches a sub-item
      const menuItemResult = sections
        .flatMap((s) => s.items)
        .find((menuItem) => menuItem.id === breadcrumbItem.id || menuItem.subItems?.some((sub) => sub.id === breadcrumbItem.id));

      if (menuItemResult?.subItems?.some((sub) => sub.id === breadcrumbItem.id)) {
        onBreadcrumbClick(menuItemResult.id, breadcrumbItem.id);
      } else {
        onBreadcrumbClick(breadcrumbItem.id);
      }
    }
  };

  // Don't render if both are hidden
  if (!showBreadcrumb && !showTitle) {
    return null;
  }

  return (
    <Box
      component="header"
      sx={{
        mb: showTitle || description ? 1 : 0.5,
        display: 'flex',
        flexDirection: 'column',
        gap: 0.25,
      }}
    >
      {showBreadcrumb && finalBreadcrumbs.length > 0 && (
        <Breadcrumb items={finalBreadcrumbs} onItemClick={handleBreadcrumbClick} />
      )}

      {showTitle && (
        <Typography
          variant="h4"
          component="h1"
          sx={{
            fontWeight: 600,
            color: theme.palette.text.primary,
            fontSize: {
              xs: '1.375rem',
              sm: '1.5rem',
              md: '1.25rem',
              lg: '1.3125rem',
            },
            lineHeight: 1.25,
            mt: showBreadcrumb && finalBreadcrumbs.length > 0 ? 0.25 : 0,
          }}
        >
          {pageTitle}
        </Typography>
      )}
      {description ? (
        <Typography
          variant="body1"
          color="text.secondary"
          sx={{
            lineHeight: 1.55,
            fontSize: '0.8375rem',
            maxWidth: 720,
            mt: showTitle ? 0 : showBreadcrumb && finalBreadcrumbs.length > 0 ? 0.25 : 0,
          }}
        >
          {description}
        </Typography>
      ) : null}
    </Box>
  );
};

