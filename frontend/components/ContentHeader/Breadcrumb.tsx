'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { BreadcrumbItem } from './types';
import {
  Breadcrumb as BreadcrumbRoot,
  BreadcrumbItem as BreadcrumbListItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  onItemClick?: (item: BreadcrumbItem) => void;
}

export const Breadcrumb: React.FC<BreadcrumbProps> = ({ items, onItemClick }) => {
  const router = useRouter();

  const handleClick = (event: React.MouseEvent, item: BreadcrumbItem) => {
    event.preventDefault();

    // If path exists, use Next.js router for navigation
    if (item.path) {
      router.push(item.path);
      return;
    }

    // Fallback to onClick handler if provided
    if (item.onClick) {
      item.onClick();
      return;
    }

    // Fallback to callback if provided
    if (onItemClick) {
      onItemClick(item);
    }
  };

  if (items.length === 0) {
    return null;
  }

  return (
    <BreadcrumbRoot>
      <BreadcrumbList>
        {items.map((item, index) => {
          const isLast = index === items.length - 1;

          return (
            <React.Fragment key={item.id}>
              <BreadcrumbListItem className="max-w-50">
                {isLast ? (
                  <BreadcrumbPage className="truncate">{item.label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink
                    className="truncate"
                    render={<button type="button" onClick={(e) => handleClick(e, item)} />}
                  >
                    {item.label}
                  </BreadcrumbLink>
                )}
              </BreadcrumbListItem>
              {isLast ? null : <BreadcrumbSeparator />}
            </React.Fragment>
          );
        })}
      </BreadcrumbList>
    </BreadcrumbRoot>
  );
};
