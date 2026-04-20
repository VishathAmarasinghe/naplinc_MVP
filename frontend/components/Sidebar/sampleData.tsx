'use client';

import {
  Dashboard as DashboardIcon,
  ShoppingBag as ShoppingBagIcon,
  TrendingUp as TrendingUpIcon,
  AccountBalance as AccountBalanceIcon,
  FlightTakeoff as FlightTakeoffIcon,
  Description as DescriptionIcon,
  PlayCircle as PlayCircleIcon,
  AutoAwesome as AutoAwesomeIcon,
  Settings as SettingsIcon,
} from '@mui/icons-material';
import { MenuSection } from './types';

export const sampleMenuData: MenuSection[] = [
  {
    id: 'overview',
    title: 'OVERVIEW',
    items: [
      {
        id: 'app',
        title: 'App',
        icon: <DashboardIcon />,
        path: '/app',
      },
      {
        id: 'ecommerce',
        title: 'Ecommerce',
        icon: <ShoppingBagIcon />,
        path: '/ecommerce',
      },
      {
        id: 'analytics',
        title: 'Analytics',
        icon: <TrendingUpIcon />,
        path: '/analytics',
      },
      {
        id: 'banking',
        title: 'Banking',
        icon: <AccountBalanceIcon />,
        path: '/banking',
      },
      {
        id: 'booking',
        title: 'Booking',
        icon: <FlightTakeoffIcon />,
        path: '/booking',
      },
      {
        id: 'file',
        title: 'File',
        icon: <DescriptionIcon />,
        path: '/file',
      },
      {
        id: 'course',
        title: 'Course',
        icon: <PlayCircleIcon />,
        path: '/course',
      },
      {
        id: 'settings',
        title: 'Settings',
        icon: <SettingsIcon />,
        path: '/settings',
        matchChildPaths: true,
      },
    ],
  },
  {
    id: 'content-creation',
    title: 'CONTENT CREATION',
    items: [
      {
        id: 'post-studio',
        title: 'Post Studio',
        icon: <AutoAwesomeIcon />,
        path: '/content-creation',
        matchChildPaths: true,
        subItems: [
          {
            id: 'text-post-generation',
            title: 'Text Post Generation',
            path: '/content-creation/text-post',
          },
        ],
      },
    ],
  },
];

