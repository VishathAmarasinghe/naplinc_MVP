'use client';

import {
  Dashboard as DashboardIcon,
  Draw as DrawIcon,
  EditCalendar as EditCalendarIcon,
  Settings as SettingsIcon,
  PostAdd as PostAddIcon,
  Autorenew as AutorenewIcon,
  ViewCarousel as ViewCarouselIcon,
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
    title: 'CONTENT PLANNING',
    items: [
      {
        id: 'content-planning-home',
        title: 'Content Planning',
        icon: <EditCalendarIcon />,
        path: '/content-planning',
        matchChildPaths: true,
      },
    ],
  },
  {
    id: 'content-creation',
    title: 'CONTENT CREATION',
    items: [
      {
        id: 'post-generation',
        title: 'Post Generation',
        icon: <PostAddIcon />,
        path: '/content-creation/post-generation',
        matchChildPaths: true,
      },
      {
        id: 'content-repurpose',
        title: 'Content Repurpose',
        icon: <AutorenewIcon />,
        path: '/content-creation/content-repurpose',
      },
      {
        id: 'carousel-maker',
        title: 'Carousel Maker',
        icon: <ViewCarouselIcon />,
        path: '/content-creation/carousel-maker',
      },
      {
        id: 'naplinc-studio',
        title: 'Naplinc Studio',
        icon: <DrawIcon />,
        path: '/content-creation/naplinc-studio',
      },
    ],
  },
];

