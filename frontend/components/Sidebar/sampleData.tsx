'use client';

import { MenuSection } from './types';
import {
  CalendarPlusIcon,
  ClipboardCheckIcon,
  Columns3Icon,
  FilePlusIcon,
  FilesIcon,
  GalleryHorizontalEndIcon,
  LayoutDashboardIcon,
  PenLineIcon,
  PenToolIcon,
  RefreshCwIcon,
  SettingsIcon,
} from 'lucide-react';

/** What clients have in the sidebar. */
const CLIENT_ITEMS = ['approvals', 'posts-list', 'settings'];

/** The menu for this person, with the number of posts that wait for them. */
export function menuFor(isClient: boolean, waiting: number): MenuSection[] {
  return sampleMenuData.flatMap((section) => {
    const items = section.items
      .filter((item) => !isClient || CLIENT_ITEMS.includes(item.id))
      .map((item) => (item.id === 'approvals' && waiting ? { ...item, badge: waiting } : item));
    return items.length ? [{ ...section, items }] : [];
  });
}

export const sampleMenuData: MenuSection[] = [
  {
    id: 'posts',
    title: 'Posts',
    items: [
      {
        id: 'write-post',
        title: 'Write post',
        icon: <PenLineIcon />,
        path: '/posts/new',
      },
      {
        id: 'posts-list',
        title: 'Posts',
        icon: <FilesIcon />,
        path: '/posts',
        matchChildPaths: true,
      },
      {
        id: 'board',
        title: 'Board',
        icon: <Columns3Icon />,
        path: '/board',
      },
      {
        id: 'approvals',
        title: 'Waiting for me',
        icon: <ClipboardCheckIcon />,
        path: '/approvals',
      },
    ],
  },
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
