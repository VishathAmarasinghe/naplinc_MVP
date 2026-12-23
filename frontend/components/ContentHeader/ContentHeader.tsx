'use client';

import React from 'react';
import { ContentHeaderProps } from './types';
import { Breadcrumb } from './Breadcrumb';
import { buildBreadcrumbs, getPageTitle } from './utils';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';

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
  const router = useRouter();

  // Build breadcrumbs
  const autoBreadcrumbs = React.useMemo(
    () => buildBreadcrumbs(sections, activeItemId, activeSubItemId, homeLabel, homePath),
    [sections, activeItemId, activeSubItemId, homeLabel, homePath],
  );

  const finalBreadcrumbs = breadcrumbs || autoBreadcrumbs;

  // Get page title
  const pageTitle = React.useMemo(
    () => getPageTitle(sections, activeItemId, activeSubItemId, title),
    [sections, activeItemId, activeSubItemId, title],
  );

  // Handle breadcrumb click
  const handleBreadcrumbClick = (breadcrumbItem: {
    id: string;
    label: string;
    path?: string;
    onClick?: () => void;
  }) => {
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
        .find(
          (menuItem) =>
            menuItem.id === breadcrumbItem.id ||
            menuItem.subItems?.some((sub) => sub.id === breadcrumbItem.id),
        );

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
    <header className={cn('flex flex-col gap-0.5', showTitle || description ? 'mb-2' : 'mb-1')}>
      {showBreadcrumb && finalBreadcrumbs.length > 0 && (
        <Breadcrumb items={finalBreadcrumbs} onItemClick={handleBreadcrumbClick} />
      )}

      {showTitle && <h1 className="text-xl font-semibold tracking-tight">{pageTitle}</h1>}
      {description ? (
        <p className="text-muted-foreground text-sm max-w-180">{description}</p>
      ) : null}
    </header>
  );
};
