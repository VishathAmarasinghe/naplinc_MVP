'use client';

import React from 'react';
import { Box, Typography, Breadcrumbs as MuiBreadcrumbs, Link } from '@mui/material';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import { useRouter } from 'next/navigation';
import { BreadcrumbItem } from './types';
import { useTheme } from '@mui/material/styles';

interface BreadcrumbProps {
  items: BreadcrumbItem[];
  onItemClick?: (item: BreadcrumbItem) => void;
}

export const Breadcrumb: React.FC<BreadcrumbProps> = ({ items, onItemClick }) => {
  const theme = useTheme();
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
    <MuiBreadcrumbs
      separator={<NavigateNextIcon fontSize="small" sx={{ color: theme.palette.text.secondary }} />}
      aria-label="breadcrumb"
      sx={{
        py: 0,
        '& .MuiBreadcrumbs-ol': {
          flexWrap: 'nowrap',
          alignItems: 'center',
        },
        '& .MuiBreadcrumbs-li': {
          maxWidth: '200px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        },
      }}
    >
      {items.map((item, index) => {
        const isLast = index === items.length - 1;

        if (isLast) {
          return (
            <Typography
              key={item.id}
              color="text.primary"
              sx={{
                fontSize: '0.875rem',
                fontWeight: 500,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {item.label}
            </Typography>
          );
        }

        return (
          <Link
            key={item.id}
            component="button"
            variant="body2"
            onClick={(e) => handleClick(e, item)}
            sx={{
              color: theme.palette.text.secondary,
              fontSize: '0.875rem',
              textDecoration: 'none',
              cursor: 'pointer',
              '&:hover': {
                textDecoration: 'underline',
                color: theme.palette.primary.main,
              },
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {item.label}
          </Link>
        );
      })}
    </MuiBreadcrumbs>
  );
};

