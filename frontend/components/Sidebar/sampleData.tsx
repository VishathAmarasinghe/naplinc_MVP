'use client';

import { MenuSection } from './types';
import {
  CalendarPlusIcon,
  FilePlusIcon,
  GalleryHorizontalEndIcon,
  LayoutDashboardIcon,
  PenToolIcon,
  RefreshCwIcon,
  SettingsIcon,
} from 'lucide-react';

export const sampleMenuData: MenuSection[] = [
  {
    id: 'overview',
    title: 'Overview',
    items: [
      {
        id: 'app',
        title: 'App',
        icon: <LayoutDashboardIcon />,
        path: '/app',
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
    id: 'content-planning',
    title: 'Content Planning',
    items: [
      {
        id: 'content-planning-home',
        title: 'Content Planning',
        icon: <CalendarPlusIcon />,
        path: '/content-planning',
        matchChildPaths: true,
      },
    ],
  },
  {
    id: 'content-creation',
    title: 'Content Creation',
    items: [
      {
        id: 'post-generation',
        title: 'Post Generation',
        icon: <FilePlusIcon />,
        path: '/content-creation/post-generation',
        matchChildPaths: true,
      },
      {
        id: 'content-repurpose',
        title: 'Content Repurpose',
        icon: <RefreshCwIcon />,
        path: '/content-creation/content-repurpose',
      },
      {
        id: 'carousel-maker',
        title: 'Carousel Maker',
        icon: <GalleryHorizontalEndIcon />,
        path: '/content-creation/carousel-maker',
      },
      {
        id: 'naplinc-studio',
        title: 'Naplinc Studio',
        icon: <PenToolIcon />,
        path: '/content-creation/naplinc-studio',
      },
    ],
  },
];
